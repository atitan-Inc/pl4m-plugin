"""The viewer: `pl4m preview --stdio`, one process for each Hermes profile.

One JSON object per line, commands on its stdin and answers on its stdout. It
ends by itself when its stdin closes, so a crashed gateway leaves nothing behind.

`Viewer` is one process. `ViewerKeeper` starts one on first use, and another when
that one died.
"""

from __future__ import annotations

import json
import os
import signal
import subprocess
import threading
import time
from collections import deque
from collections.abc import Callable, Iterator, Mapping, Sequence
from concurrent.futures import Future
from concurrent.futures import TimeoutError as Late
from pathlib import Path
from queue import SimpleQueue
from typing import IO

# The protocol we speak. The tool speaks its own and the one before.
PROTOCOL = 1
MAX_LINE_BYTES = 4 * 1024 * 1024
ARGUMENTS = ("preview", "--stdio")
# An old tool ends or prints something else at once. This is for a busy computer.
START_SECONDS = 30.0
STOP_SECONDS = 3.0
# How long a healthy viewer may take for its quickest answer.
ANSWER_SECONDS = 5.0
# Three starts in a minute, and then a pause: no loop with a tool that keeps dying.
MAX_STARTS = 3
STARTS_WITHIN_SECONDS = 60.0


class ViewerError(Exception):
    """A command that didn't work. `code` is the viewer's own, or one of ours:
    `CLI_OLD`, `CLI_BROKEN`, `CLI_SLOW`, `PLUGIN_OLD`, `VIEWER_STOPPED`, `SLOW`."""

    def __init__(self, code: str, message: str = "") -> None:
        super().__init__(message or code)
        self.code = code


class Viewer:
    """One process. `wait_ready` returns when it said `ready`, or raises `ViewerError`.

    Nobody who asks touches its pipes: one thread writes, one reads, one waits for the end. So a
    viewer that no longer reads, or whose output something else holds open, blocks none of them.
    """

    def __init__(
        self,
        command: Sequence[str],
        *,
        env: Mapping[str, str],
        folder: Path,
        on_changed: Callable[[str], None],
        on_late: Callable[[str], None] = lambda page: None,
    ) -> None:
        self._on_changed = on_changed
        self._on_late = on_late
        self._lock = threading.Lock()
        self._waiting: dict[int, Future[dict[str, object]]] = {}
        self._late: set[int] = set()
        self._next_id = 0
        self._dead = False
        self._ready: Future[dict[str, object]] = Future()
        self._to_write: SimpleQueue[bytes | None] = SimpleQueue()
        self.ready: dict[str, object] = {}
        self.errors: deque[str] = deque(maxlen=20)
        try:
            self._process = subprocess.Popen(  # noqa: S603 -- a list of arguments, no shell
                list(command),
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                cwd=folder,
                env=dict(env),
                # A group of its own, so that what a wrapper script started ends with it.
                start_new_session=True,
            )
        except OSError as error:
            raise ViewerError("CLI_BROKEN", str(error)) from error
        self._reader = self._thread(self._read)
        for work in (self._read_errors, self._write, self._watch):
            self._thread(work)

    def _thread(self, work: Callable[[], None]) -> threading.Thread:
        thread = threading.Thread(target=work, name=f"pl4m-viewer{work.__name__}", daemon=True)
        thread.start()
        return thread

    def wait_ready(self, seconds: float = START_SECONDS) -> None:
        try:
            first = self._ready.result(seconds)
            protocol = first.get("protocol")
            if first.get("type") != "ready" or not isinstance(protocol, int) or protocol < PROTOCOL:
                raise ViewerError("CLI_OLD", "its first line isn't `ready`")
            if protocol > PROTOCOL + 1:
                raise ViewerError("PLUGIN_OLD", f"it speaks protocol {protocol}")
        except Late:
            self.close()
            raise ViewerError("CLI_SLOW", "it said nothing") from None
        except ViewerError:
            self.close()
            raise
        self.ready = first

    # --- asking ------------------------------------------------------------------

    @property
    def pid(self) -> int:
        return self._process.pid

    @property
    def alive(self) -> bool:
        # Asked of the process itself: `_dead` comes a moment later, when its last words are read.
        return not self._dead and self._process.poll() is None

    @property
    def features(self) -> tuple[str, ...]:
        found = self.ready.get("features")
        return tuple(one for one in found if isinstance(one, str)) if isinstance(found, list) else ()

    def ask(self, command: str, timeout: float, **fields: object) -> dict[str, object]:
        """One command and its answer. Raises `ViewerError` for a refusal, a dead viewer, or none in time."""
        answer: Future[dict[str, object]] = Future()
        with self._lock:
            self._next_id += 1
            number = self._next_id
        try:
            line = json.dumps({"id": number, "do": command, **fields}, ensure_ascii=False).encode() + b"\n"
        except UnicodeEncodeError:
            raise ViewerError("NOT_FOUND", "this path isn't text") from None
        if len(line) > MAX_LINE_BYTES:
            raise ViewerError("BAD_LINE", "the command is too long")
        with self._lock:
            if self._dead:
                raise ViewerError("VIEWER_STOPPED")
            self._waiting[number] = answer
        self._to_write.put(line)
        try:
            found = answer.result(timeout)
        except Late:
            with self._lock:
                self._waiting.pop(number, None)
                if command == "open":
                    self._late.add(number)
            raise ViewerError("SLOW") from None
        if found.get("ok") is not True:
            raise ViewerError(str(found.get("code") or "INTERNAL"), str(found.get("message") or ""))
        return found

    def answers(self) -> bool:
        """Does it still react? A `probe` goes ahead of a big page that is being opened."""
        try:
            self.ask("probe", ANSWER_SECONDS)
        except ViewerError as error:
            return error.code not in ("SLOW", "VIEWER_STOPPED")
        return True

    # --- its pipes -----------------------------------------------------------------

    def _write(self) -> None:
        stdin = self._process.stdin
        while (line := self._to_write.get()) is not None:
            try:
                stdin.write(line)  # type: ignore[union-attr]
                stdin.flush()  # type: ignore[union-attr]
            except (OSError, ValueError):
                break
        _shut(stdin)

    def _read(self) -> None:
        """Every line, for as long as it lives: what isn't read would pile up in its memory."""
        try:
            for line in _lines(self._process.stdout):  # type: ignore[arg-type]
                try:
                    self._take(line)
                except Exception:  # noqa: BLE001 -- one line, or one listener. The next line is another.
                    continue
        except (OSError, ValueError):
            pass
        finally:
            _shut(self._process.stdout)

    def _take(self, line: bytes | None) -> None:
        try:
            message = json.loads(line) if line is not None else None
        except (ValueError, RecursionError):
            message = None
        if not isinstance(message, dict):
            message = {}
        if not self._ready.done():
            self._ready.set_result(message)
            return
        number, page = message.get("id"), message.get("page")
        if message.get("type") == "changed" and isinstance(page, str):
            self._on_changed(page)
        elif isinstance(number, int):
            with self._lock:
                answer = self._waiting.pop(number, None)
                late = number in self._late
                self._late.discard(number)
            if answer is not None:
                answer.set_result(message)
            elif late and isinstance(page, str):
                self._on_late(page)

    def _read_errors(self) -> None:
        try:
            for line in self._process.stderr:  # type: ignore[union-attr]
                self.errors.append(line.decode("utf-8", "replace").strip()[:500])
        except (OSError, ValueError):
            pass
        finally:
            _shut(self._process.stderr)

    def _watch(self) -> None:
        """The process ending is what counts. Something it started may hold its output open for longer."""
        code = self._process.wait()
        self._signal("SIGKILL")
        # What it said last is still on the way.
        self._reader.join(1.0)
        with self._lock:
            self._dead = True
            waiting, self._waiting = list(self._waiting.values()), {}
        for answer in waiting:
            answer.set_exception(ViewerError("VIEWER_STOPPED"))
        if not self._ready.done():
            # 2 is how the releases before `--stdio` refuse it. Below 0 somebody ended it with a signal. Anything
            # else is a tool that doesn't work here, such as 127 when `node` isn't found.
            reason = "CLI_OLD" if code == 2 else "VIEWER_STOPPED" if code < 0 else "CLI_BROKEN"
            self._ready.set_exception(ViewerError(reason, "it ended at once"))
        self._to_write.put(None)

    # --- ending ------------------------------------------------------------------

    def close(self) -> None:
        """Ends the process and everything it started, and waits until it is gone."""
        with self._lock:
            self._dead = True
        self._to_write.put(None)  # Its stdin closes, and it ends by itself.
        for name in (None, "SIGTERM", "SIGKILL"):
            if name is not None:
                self._signal(name)
            try:
                self._process.wait(STOP_SECONDS)
                return
            except subprocess.TimeoutExpired:
                continue

    def _signal(self, name: str) -> None:
        try:
            if hasattr(os, "killpg"):
                os.killpg(self._process.pid, getattr(signal, name))
            else:
                self._process.kill()
        except (ProcessLookupError, PermissionError):
            pass  # Nobody is left in the group.


def _shut(stream: IO[bytes] | None) -> None:
    try:
        if stream is not None:
            stream.close()
    except OSError:
        pass  # What was left to write has nobody to read it.


def _lines(stream: IO[bytes]) -> Iterator[bytes | None]:
    """Each line, or `None` for one over the limit, which isn't kept."""
    while True:
        line = stream.readline(MAX_LINE_BYTES + 1)
        if not line:
            return
        if line.endswith(b"\n") or len(line) <= MAX_LINE_BYTES:
            yield line
            continue
        while line and not line.endswith(b"\n"):
            line = stream.readline(MAX_LINE_BYTES)
        yield None


class ViewerKeeper:
    """Starts a viewer when one is needed. Two first uses at once get the same one."""

    def __init__(
        self,
        start: Callable[[], Viewer],
        now: Callable[[], float] = time.monotonic,
        start_seconds: float = START_SECONDS,
    ) -> None:
        self._start = start
        self._now = now
        self._start_seconds = start_seconds
        self._lock = threading.Lock()
        self._viewer: Viewer | None = None
        self._starting: Viewer | None = None
        self._starts: deque[float] = deque(maxlen=MAX_STARTS)
        self._failed: ViewerError | None = None
        self._wait_until = 0.0
        self._why = "VIEWER_STOPPED"
        self._closed = False

    def get(self) -> Viewer:
        """The running viewer, started if need be. Waits for another thread that is starting it."""
        with self._lock:
            if self._viewer is not None and self._viewer.alive and not self._closed:
                return self._viewer
            if self._failed is not None:
                raise ViewerError(self._failed.code, str(self._failed))
            now = self._now()
            if now < self._wait_until:
                raise ViewerError("CLI_SLOW", "it said nothing a moment ago")
            if self._closed or (len(self._starts) == MAX_STARTS and now - self._starts[0] < STARTS_WITHIN_SECONDS):
                raise ViewerError(self._why, "it stopped several times in a minute")
            self._starts.append(now)
            self._end()
            try:
                self._starting = self._start()
                if self._closed:
                    self._starting.close()
                self._starting.wait_ready(self._start_seconds)
            except ViewerError as error:
                self._why = error.code
                if error.code == "CLI_SLOW":
                    # A busy computer, perhaps. Later it may be quick.
                    self._wait_until = self._now() + STARTS_WITHIN_SECONDS
                elif error.code not in ("VIEWER_STOPPED", "CLI_BROKEN"):
                    # It said so itself, or isn't there: the same tool would again. `check_again` forgets this.
                    self._failed = error
                raise
            finally:
                found, self._starting = self._starting, None
            self._viewer, self._why = found, "VIEWER_STOPPED"
            return found

    def running(self) -> Viewer | None:
        """The viewer if there is one. Never starts one."""
        viewer = self._viewer
        return viewer if viewer is not None and viewer.alive else None

    def check_again(self) -> None:
        """Forgets an old, slow or missing tool, so that the next use looks again."""
        with self._lock:
            self._forget()

    def start_over(self) -> None:
        """The same, and ends the viewer that runs. The next use starts the tool that is there now."""
        with self._lock:
            self._end()
            self._forget()

    def _forget(self) -> None:
        self._failed = None
        self._wait_until = 0.0
        self._starts.clear()

    def replace_frozen(self) -> bool:
        """Ends a viewer that no longer reacts. The next use starts another."""
        viewer = self.running()
        if viewer is None or viewer.answers():
            return False
        viewer.close()
        return True

    def close(self) -> None:
        # Before the lock: a start that waits for its first line holds it.
        self._closed = True
        if (starting := self._starting) is not None:
            starting.close()
        with self._lock:
            self._end()

    def _end(self) -> None:
        if self._viewer is not None:
            self._viewer.close()
            self._viewer = None
