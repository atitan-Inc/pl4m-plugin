"""One profile's plugin at work: the tool and the routes both come here."""

from __future__ import annotations

import os
import re
import subprocess
import threading
import time
from collections.abc import Callable
from pathlib import Path
from typing import Protocol
from urllib.parse import urlsplit, urlunsplit

from . import inline, pages
from .answers import Session, Shown, answer
from .cards import Card, Cards
from .find_cli import INSTALL_COMMAND, Search, environment, find_cli
from .folders import HermesFolders, find_places
from .opened import BROWSER, OpenPages
from .paths import Page, Refused, judge
from .viewer import ARGUMENTS, Viewer, ViewerError, ViewerKeeper

OPEN_SECONDS = 60.0
ASK_SECONDS = 20.0
PROBE_SECONDS = 3.0
SWEEP_SECONDS = 30.0
MAX_WINDOWS = 200
SETTING_CLI = "cli_path"
# Codes of a viewer that isn't there. A single page still shows without one.
NO_VIEWER = ("CLI_MISSING", "CLI_OLD", "CLI_BROKEN", "CLI_SLOW", "PLUGIN_OLD", "VIEWER_STOPPED")


class Host(Protocol):
    """What we need from Hermes. `__init__.py` makes one from the kit, the tests have their own."""

    @property
    def profile_home(self) -> Path: ...
    @property
    def data_dir(self) -> Path: ...
    def setting(self, key: str) -> object: ...
    def check_read(self, path: Path) -> str | None: ...
    def emit(self, event: str, payload: dict[str, str]) -> None: ...
    def connected(self) -> bool: ...


class Runtime:
    def __init__(
        self,
        host: Host,
        ask_hermes: Callable[[Path], HermesFolders | None] = lambda home: None,
        start_viewer: Callable[..., Viewer] = Viewer,
    ) -> None:
        self._host = host
        self._ask_hermes = ask_hermes
        self._start_viewer = start_viewer
        self.cards = Cards(host.data_dir / "cards")
        self.keeper = ViewerKeeper(self._start)
        self.opened = OpenPages(self._close_page)
        self._seen_cli: object = None
        self._local: dict[str, None] = {}
        """Windows that loaded the address of the same-computer check, oldest first."""
        self._stop = threading.Event()
        self._sweeper: threading.Thread | None = None
        self._lock = threading.Lock()

    # --- the tool ------------------------------------------------------------------

    def show(self, path: str, chat: str | None, session: Session) -> dict[str, object]:
        """`pl4m_show_page`. Raises `Refused`."""
        page = self._judge(path.strip(), chat)
        try:
            copy = pages.read_page(page.entry)
        except pages.TooBig:
            copy = None
        except OSError as error:
            raise Refused("NOT_FOUND", "This page can't be read, or it changed in this moment. Try again.") from error
        data = copy.data if copy else b""
        title = pages.title_of(data, page.entry)
        files, skipped, saves = (1 if page.kind == "file" else None), (), pages.saves_data(data)
        card = None
        if session.place == "card":
            # Only where a window will show it. Elsewhere nothing needs the viewer.
            if found := self._facts(page):
                files, skipped, saves = found
            try:
                made, snapshot = self.cards.make(path=page.path, kind=page.kind, title=title, chat=chat, page=copy)
            except OSError as error:
                raise Refused("INTERNAL", "The page is fine, but its card could not be saved. The disk may be full.") from error
            card = (made.id, snapshot)
            self._emit("card_made", {"card": made.id})
            try:
                self.cards.clean_up()
            except OSError:
                pass  # The next card tries again. This one is made.
        shown = Shown(
            title=title,
            path=page.path,
            kind=page.kind,
            files=files,
            skipped=skipped,
            saves_data=saves,
            alone=page.kind == "file" and copy is not None and not pages.needs_other_files(data),
        )
        return answer(session, shown, connected=self._host.connected(), card=card)

    def _emit(self, event: str, payload: dict[str, str]) -> None:
        try:
            self._host.emit(event, payload)
        except Exception:  # noqa: BLE001 -- a window that isn't told looks again by itself.
            pass

    def _facts(self, page: Page) -> tuple[int, tuple[dict[str, str], ...], bool] | None:
        try:
            found = self._open_in_viewer(page.path, None)
        except ViewerError:
            return None
        return _number(found.get("files")), _skipped(found.get("skipped")), found.get("saves_data") is True

    def _judge(self, path: str, chat: str | None) -> Page:
        places = find_places(self._host.profile_home, chat, self._ask_hermes)
        return judge(path, places, self._host.check_read)

    # --- the viewer ------------------------------------------------------------------

    def _search(self) -> Search:
        return find_cli(self._host.setting(SETTING_CLI), os.environ, Path(os.path.expanduser("~")))

    def _start(self) -> Viewer:
        search = self._search()
        if search.file is None:
            raise ViewerError("CLI_MISSING")
        # Empty and its own: an old tool would take a folder's pages for its work.
        folder = self._host.data_dir / "viewer"
        folder.mkdir(mode=0o700, parents=True, exist_ok=True)
        self.opened.forget()
        return self._start_viewer(
            [str(search.file), *ARGUMENTS],
            env=environment(search.file, os.environ, Path(os.path.expanduser("~"))),
            folder=folder,
            on_changed=lambda page: self._emit("page_changed", {"page": page}),
            # An answer that came too late: its page gets three minutes to be wanted after all.
            on_late=self.opened.opened,
        )

    def _viewer(self) -> Viewer:
        """The viewer. A tool that was installed or updated meanwhile gets a new chance."""
        if self.keeper.running() is None:
            file = self._search().file
            try:
                found = file.resolve().stat() if file else None
                seen = (file, found.st_mtime_ns, found.st_size) if found else None
            except OSError:
                seen = None
            if seen != self._seen_cli:
                self._seen_cli = seen
                self.keeper.check_again()
        return self.keeper.get()

    def _open_in_viewer(self, path: Path, holder: str | None) -> dict[str, object]:
        viewer = self._viewer()
        self._keep_sweeping()
        try:
            with self.opened.turn:
                found = viewer.ask("open", OPEN_SECONDS, path=str(path))
                self.opened.opened(str(found.get("page")), holder)
        except ViewerError as error:
            if error.code == "SLOW":
                self.keeper.replace_frozen()
            raise
        return found

    def _close_page(self, page: str) -> None:
        viewer = self.keeper.running()
        if viewer is None:
            return
        try:
            viewer.ask("close", ASK_SECONDS, page=page)
        except ViewerError:
            pass  # It is closed, or the viewer is gone.

    def _keep_sweeping(self) -> None:
        with self._lock:
            if self._sweeper is None and not self._stop.is_set():
                self._sweeper = threading.Thread(target=self._sweep, name="pl4m-pages", daemon=True)
                self._sweeper.start()

    def _sweep(self) -> None:
        while not self._stop.wait(SWEEP_SECONDS):
            self.opened.sweep()

    def close(self) -> None:
        """The plugin is unloaded, or Hermes stops."""
        self._stop.set()
        self.keeper.close()

    # --- is the window on this computer? -----------------------------------------------

    def start_probe(self, window: str) -> dict[str, object]:
        """An address for the window to load. `settle_probe` says if it did."""
        try:
            viewer = self._viewer()
            if "probe" not in viewer.features:
                return {"why": "NO_PROBE"}
            found = viewer.ask("probe", PROBE_SECONDS)
        except ViewerError as error:
            # Without a viewer there is no address, and the page comes another way.
            return {"why": error.code}
        return {"probe": found.get("page"), "url": found.get("url")}

    def settle_probe(self, window: str, probe: str) -> dict[str, object]:
        """Waits three seconds at most for the window to load the address.

        `local` is `True` when it did and `False` when nobody asked for it. The window knows whether its frame
        tried at all. `None` is no answer: the viewer ended, or was too slow to ask.
        """
        ends = time.monotonic() + PROBE_SECONDS
        viewer = self.keeper.running()
        local: bool | None = None
        try:
            while viewer is not None and (left := ends - time.monotonic()) > 0:
                local = viewer.ask("status", left, page=probe).get("requested") is True
                if local or self._stop.wait(0.1):
                    break
        except ViewerError:
            local = None
        if local:
            with self._lock:
                self._local.pop(window, None)
                self._local[window] = None
                while len(self._local) > MAX_WINDOWS:
                    self._local.pop(next(iter(self._local)))
        return {"local": local}

    # --- cards and the panel ---------------------------------------------------------------

    def card(self, card_id: str) -> dict[str, object]:
        """What the card says before anything is opened."""
        card = self.cards.get(card_id)
        if card is None:
            return {"state": "gone"}
        return {"state": "card", "title": card.title, "made": card.made, "newest": self.cards.newest_for(card.path) == card.id}

    def open(self, card_id: str, window: str, holder: str, elsewhere: bool = False) -> dict[str, object]:
        """The page of a card, ready for the window's frame, or the notice to show in its place.

        `elsewhere` is the window saying that it tried to load the address of the check and couldn't.
        """
        card = self.cards.get(card_id)
        if card is None:
            return {"state": "notice", "notice": "CLEANED_UP"}
        found: dict[str, object] = {"title": card.title, "path": _display(Path(card.path)), "local": window in self._local}
        try:
            # Again at each open: a link, or the folder behind it, can have changed since.
            page = self._judge(card.path, card.chat)
        except Refused as refused:
            if refused.code != "NOT_FOUND":
                return {**found, "state": "notice", "notice": refused.code}
            snapshot = self.cards.snapshot(card)
            if snapshot is None:
                return {**found, "state": "notice", "notice": "CLEANED_UP"}
            snapshot = snapshot.resolve()
            page, found["original_gone"] = Page(snapshot, "file", snapshot), True
        return {**found, **self._ready_for_frame(page, window, holder, elsewhere)}

    def _ready_for_frame(self, page: Page, window: str, holder: str, elsewhere: bool) -> dict[str, object]:
        try:
            self._viewer()
            if window not in self._local and not elsewhere:
                # Nobody asked this window yet, or Hermes was restarted since.
                return {"state": "probe"}
            opened = self._open_in_viewer(page.path, holder)
        except ViewerError as error:
            if error.code in NO_VIEWER:
                return self._without_viewer(page, error.code)
            return {"state": "notice", "notice": error.code}
        found = {
            "page": opened.get("page"),
            "saves_data": opened.get("saves_data") is True,
            "skipped": list(_skipped(opened.get("skipped"))),
            "skipped_count": _number(opened.get("skipped_count")),
        }
        if window in self._local:
            return {**found, "state": "page", "url": opened.get("url")}
        return {**found, **self._inline(str(opened.get("page")))}

    def _inline(self, page: str) -> dict[str, object]:
        viewer = self.keeper.running()
        if viewer is None:
            return {"state": "notice", "notice": "VIEWER_STOPPED"}
        try:
            return {"state": "page", "url": viewer.ask("inline", OPEN_SECONDS, page=page).get("url")}
        except ViewerError as error:
            return {"state": "notice", "notice": error.code}

    def _without_viewer(self, page: Page, code: str) -> dict[str, object]:
        """One self-contained page, from our own copy of the outer page."""
        found: dict[str, object] = {"tool": code}
        try:
            data = pages.read_page(page.entry, inline.MAX_ADDRESS_BYTES).data
        except pages.TooBig:
            return {**found, "state": "notice", "notice": "TOO_BIG"}
        except OSError:
            return {**found, "state": "notice", "notice": "NOT_FOUND"}
        if page.kind == "folder" and pages.needs_other_files(data):
            return {**found, "state": "notice", "notice": "NEEDS_FILES"}
        url = inline.data_address(inline.own_shell(), data)
        if url is None:
            return {**found, "state": "notice", "notice": "TOO_BIG"}
        return {**found, "state": "page", "url": url, "saves_data": pages.saves_data(data)}

    def here(self, page: str, holder: str) -> dict[str, object]:
        """The holder still shows the page."""
        viewer = self.keeper.running()
        if viewer is None or not self.opened.claim(page, holder):
            return {"open": False}
        try:
            viewer.ask("status", ASK_SECONDS, page=page)
        except ViewerError as error:
            if error.code in ("NOT_FOUND", "VIEWER_STOPPED"):
                self.opened.lost(page)
                return {"open": False}
        return {"open": True}

    def release(self, page: str, holder: str) -> dict[str, object]:
        self.opened.release(page, holder)
        return {"ok": True}

    def browser_address(self, page: str, window: str) -> dict[str, object]:
        """The page's own address, for a browser on this computer. There it can save data."""
        viewer = self.keeper.running()
        if viewer is None or window not in self._local or not self.opened.claim(page, BROWSER):
            return {"url": None}
        try:
            address = urlsplit(str(viewer.ask("status", OPEN_SECONDS, page=page).get("url")))
        except ViewerError:
            return {"url": None}
        return {"url": urlunsplit((address.scheme, address.netloc, "/", "", ""))}

    # --- the settings page --------------------------------------------------------------------

    def status(self, again: bool = False) -> dict[str, object]:
        """The command-line tool: which one, and whether it works. Starts it if need be.

        `again` ends the viewer that runs, also a healthy one: after an update it is still the old release. The
        tool's file doesn't tell, because the shims of version managers stay the same.
        """
        if again:
            self.keeper.start_over()
        search = self._search()
        found: dict[str, object] = {
            "install": INSTALL_COMMAND,
            "file": str(search.file) if search.file else None,
            "where": search.where,
            "looked": [_display(Path(one)) for one in search.looked],
        }
        if search.file is None:
            # A viewer from before may still run. Its pages stay, and only the tool is missing.
            return {**found, "tool": "CLI_MISSING", "version": ""}
        try:
            viewer = self._viewer()
        except ViewerError as error:
            old = error.code == "CLI_OLD"
            return {**found, "tool": error.code, "version": self._old_version(search.file) if old else ""}
        version = str(viewer.ready.get("cli") or "")[:40]
        older = inline.compare_shells(search.file.resolve(), version)
        return {**found, "tool": {"cli": "CLI_BEHIND", "plugin": "PLUGIN_BEHIND", None: "OK"}[older], "version": version}

    def _old_version(self, cli: Path) -> str:
        """An old tool doesn't say `ready`, so it has to be asked."""
        home = Path(os.path.expanduser("~"))
        try:
            found = subprocess.run(  # noqa: S603 -- a list of arguments, no shell
                [str(cli), "--version"],
                capture_output=True,
                cwd=self._host.data_dir / "viewer",
                env=environment(cli, os.environ, home),
                stdin=subprocess.DEVNULL,
                timeout=ASK_SECONDS,
                check=False,
            )
        except (OSError, subprocess.TimeoutExpired):
            return ""
        version = re.search(rb"\d+\.\d+\.\d+", found.stdout)
        return version.group().decode() if version else ""


def _display(path: Path) -> str:
    """`~/site/page.html`, as people write it."""
    home = os.path.expanduser("~")
    text = str(path)
    return "~" + text[len(home) :] if text.startswith(home + os.sep) else text


def _number(value: object) -> int:
    return value if isinstance(value, int) else 0


def _skipped(value: object) -> tuple[dict[str, str], ...]:
    """Names of files: text from somebody's disk, so one short line each."""
    if not isinstance(value, list):
        return ()
    rows = [one for one in value if isinstance(one, dict)]
    return tuple({"path": pages.one_line(str(one.get("path")), 200), "why": pages.one_line(str(one.get("why")), 200)} for one in rows[:100])
