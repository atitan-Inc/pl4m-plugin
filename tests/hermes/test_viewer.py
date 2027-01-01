"""The viewer's client, against the fake. With `PL4M_CLI=/path/to/pl4m`, `Protocol` runs against the real one."""

import os
import signal
import threading
import time
import unittest
from unittest import mock

from support import LONG, REAL, Events, TempCase, fake, gone

from hermes import viewer as module
from hermes.viewer import Viewer, ViewerError, ViewerKeeper


class ViewerCase(TempCase):
    def setUp(self) -> None:
        super().setUp()
        self.changed = Events()
        self.late = Events()
        self.work = self.folder / "work"
        self.work.mkdir()

    def start(self, mode: str = "ok", command: list[str] | None = None, start_seconds: float = LONG) -> Viewer:
        env = {"PATH": os.environ.get("PATH", ""), "HOME": str(self.folder)}
        viewer = Viewer(command or fake(mode), env=env, folder=self.work, on_changed=self.changed, on_late=self.late)
        self.addCleanup(viewer.close)
        viewer.wait_ready(start_seconds)
        return viewer

    def fails(self, code: str, call: object, *args: object, **fields: object) -> ViewerError:
        with self.assertRaises(ViewerError) as caught:
            call(*args, **fields)  # type: ignore[operator]
        self.assertEqual(caught.exception.code, code)
        return caught.exception


class Protocol(ViewerCase):
    """What the real one and the fake both do."""

    def start(self, mode: str = "ok", command: list[str] | None = None, start_seconds: float = LONG) -> Viewer:
        return super().start(command=[REAL, "preview", "--stdio"] if REAL else None)

    def test_a_page_from_open_to_close(self) -> None:
        viewer = self.start()
        self.assertLessEqual({"open", "inline", "probe"}, set(viewer.features))
        opened = viewer.ask("open", LONG, path=str(self.page("one.html", "<title>One</title><h1>one</h1>")))
        self.assertRegex(str(opened["url"]), r"^http://[a-z0-9]{26}\.localhost:\d+/_pl4m/frame$")
        self.assertRegex(str(opened["page"]), r"^p_[0-9a-f]{16}$")
        self.assertEqual((opened["files"], opened["skipped"], opened["saves_data"]), (1, [], False))
        self.assertIs(viewer.ask("status", LONG, page=opened["page"])["requested"], False)
        self.assertRegex(str(viewer.ask("inline", LONG, page=opened["page"])["url"]), r"^data:text/html;charset=utf-8;base64,")
        viewer.ask("close", LONG, page=opened["page"])
        self.fails("NOT_FOUND", viewer.ask, "status", LONG, page=opened["page"])

    def test_refusals(self) -> None:
        viewer = self.start()
        self.page("react.jsx")
        self.page("site/index.html", "<script src=a.js></script>")
        self.page("site/a.js")
        self.page("site/.env")
        self.fails("NEEDS_BUILD", viewer.ask, "open", LONG, path=str(self.folder / "react.jsx"))
        self.fails("NOT_FOUND", viewer.ask, "open", LONG, path=str(self.folder / "gone.html"))
        self.fails("UNKNOWN_COMMAND", viewer.ask, "nothing", LONG)
        site = viewer.ask("open", LONG, path=str(self.folder / "site"))
        self.assertEqual(site["skipped"][0]["path"], ".env")
        self.fails("NEEDS_FILES", viewer.ask, "inline", LONG, page=site["page"])

    def test_a_change_is_told(self) -> None:
        viewer = self.start()
        file = self.page("one.html", "<title>One</title>")
        page = viewer.ask("open", LONG, path=str(file))["page"]
        file.write_text("<title>Two</title>")
        self.changed.wait_for(lambda seen: (page,) in seen)

    def test_a_probe(self) -> None:
        viewer = self.start()
        probe = viewer.ask("probe", LONG)
        self.assertRegex(str(probe["url"]), r"^http://[a-z0-9]{26}\.localhost:\d+/")
        self.assertIs(viewer.ask("status", LONG, page=probe["page"])["requested"], False)

    def test_it_ends_when_its_stdin_closes(self) -> None:
        viewer = self.start()
        viewer.close()
        self.assertTrue(gone(viewer.pid))
        self.fails("VIEWER_STOPPED", viewer.ask, "probe", LONG)


class Process(ViewerCase):
    def test_what_the_tool_gets(self) -> None:
        with mock.patch.dict(os.environ, {"PL4M_TOKEN": "secret"}):
            facts = self.start().ask("facts", LONG)
        self.assertEqual(facts["cwd"], str(self.work))
        self.assertEqual(facts["args"], ["preview", "--stdio"])
        self.assertNotIn("PL4M_TOKEN", facts["env"])

    def test_anything_but_ready_is_too_old_and_ends(self) -> None:
        for mode in ("exits", "old", "protocol-0", "nested"):
            started = []
            popen = module.subprocess.Popen
            with mock.patch.object(module.subprocess, "Popen", side_effect=lambda *a, **k: started.append(popen(*a, **k)) or started[-1]):
                self.fails("CLI_OLD", self.start, mode)
            self.assertIsNotNone(started[0].returncode, mode)

    def test_silence_is_slow_and_ends(self) -> None:
        self.fails("CLI_SLOW", self.start, "silent", start_seconds=0.3)

    def test_newer_tools(self) -> None:
        self.assertTrue(self.start("protocol-2").alive)
        self.fails("PLUGIN_OLD", self.start, "protocol-3")

    def test_a_tool_that_cannot_run(self) -> None:
        self.fails("CLI_BROKEN", self.start, "no-node")
        self.fails("CLI_BROKEN", self.start, "crashes")
        self.fails("VIEWER_STOPPED", self.start, "killed")
        self.fails("CLI_BROKEN", self.start, command=[str(self.folder / "missing")])

    def test_unknown_lines_and_lines_over_the_limit_are_passed_over(self) -> None:
        viewer = self.start()
        self.assertIs(viewer.ask("flood", LONG)["ok"], True)
        self.assertTrue(viewer.alive)

    def test_a_command_over_the_limit_is_not_sent(self) -> None:
        viewer = self.start()
        self.fails("BAD_LINE", viewer.ask, "open", LONG, path="x" * module.MAX_LINE_BYTES)
        self.assertTrue(viewer.alive)

    def test_an_answer_that_never_comes(self) -> None:
        viewer = self.start()
        self.fails("SLOW", viewer.ask, "hang", 0.1)
        self.assertEqual(viewer._waiting, {})
        viewer.ask("probe", LONG)

    def test_when_it_dies_those_who_wait_hear_it_at_once(self) -> None:
        viewer = self.start()
        heard = Events()

        def wait() -> None:
            try:
                viewer.ask("hang", LONG * 10)
            except ViewerError as error:
                heard(error.code)

        for _ in range(3):
            threading.Thread(target=wait, daemon=True).start()
        deadline = time.monotonic() + LONG
        while len(viewer._waiting) < 3 and time.monotonic() < deadline:
            time.sleep(0.005)
        self.fails("VIEWER_STOPPED", viewer.ask, "die", LONG)
        heard.wait_for(lambda seen: seen == [("VIEWER_STOPPED",)] * 3)

    def test_a_viewer_that_stops_reading_holds_nobody_up(self) -> None:
        """More than its stdin holds, and it never looks at it."""
        viewer = self.start("deaf")
        before = time.monotonic()
        for _ in range(2):
            self.fails("SLOW", viewer.ask, "open", 0.2, path="x" * 3_000_000)
        with mock.patch.object(module, "ANSWER_SECONDS", 0.2):
            self.assertFalse(viewer.answers())
        viewer.close()
        self.assertTrue(gone(viewer.pid))
        self.assertLess(time.monotonic() - before, LONG)

    def test_what_a_wrapper_started_ends_too(self) -> None:
        for mode in ("wrapper", "wrapper-stubborn"):
            viewer = self.start(mode)
            inner = int(viewer.ask("facts", LONG)["pid"])
            self.assertNotEqual(inner, viewer.pid)
            viewer.close()
            self.until(lambda inner=inner: gone(inner))
            self.assertTrue(gone(viewer.pid), mode)

    def test_a_child_that_does_not_end_by_itself_is_ended(self) -> None:
        def closed(viewer: Viewer) -> None:
            viewer.close()

        def wrapper_died(viewer: Viewer) -> None:
            os.kill(viewer.pid, signal.SIGKILL)

        for end in (closed, wrapper_died):
            with self.subTest(end.__name__):
                viewer = self.start("wrapper-of-a-stubborn-one")
                inner = int(viewer.ask("facts", LONG)["pid"])
                self.addCleanup(lambda inner=inner: gone(inner) or os.kill(inner, signal.SIGKILL))
                self.assertNotEqual(inner, viewer.pid)
                end(viewer)
                self.until(lambda inner=inner: gone(inner), 10.0)

    def test_the_end_of_the_process_counts_not_the_end_of_its_output(self) -> None:
        viewer = self.start("leaves-a-heir")
        heir = int(viewer.ready["heir"])
        self.addCleanup(lambda: gone(heir) or os.kill(heir, 9))
        self.fails("VIEWER_STOPPED", viewer.ask, "die", LONG)
        self.assertFalse(viewer.alive)
        self.assertFalse(gone(heir))

    def until(self, wanted: object, seconds: float = LONG) -> None:
        deadline = time.monotonic() + seconds
        while not wanted():  # type: ignore[operator]
            self.assertLess(time.monotonic(), deadline)
            time.sleep(0.01)

    def test_a_strange_line_or_a_listener_that_fails_ends_nothing(self) -> None:
        viewer = self.start()
        self.assertIs(viewer.ask("nested", LONG)["ok"], True)
        viewer._on_changed = lambda page: 1 / 0
        self.assertIs(viewer.ask("say-changed", LONG)["ok"], True)
        self.assertTrue(viewer.alive)

    def test_a_page_that_opens_too_late_is_told(self) -> None:
        viewer = self.start()
        self.fails("SLOW", viewer.ask, "open", 0.1, path="/slow/one.html")
        self.late.wait_for(lambda seen: len(seen) == 1)

    def test_a_path_that_is_no_text_is_refused_at_once(self) -> None:
        self.fails("NOT_FOUND", self.start().ask, "open", LONG, path="/a\udc80.html")

    def test_what_it_writes_to_stderr_is_read(self) -> None:
        viewer = self.start("noisy")
        viewer.ask("probe", LONG)
        self.until(lambda: len(viewer.errors) == 20)


class Keeper(ViewerCase):
    def setUp(self) -> None:
        super().setUp()
        self.time = 1000.0
        self.starts = 0
        self.mode = "ok"

        def start() -> Viewer:
            self.starts += 1
            env = {"PATH": os.environ.get("PATH", ""), "HOME": str(self.folder)}
            return Viewer(fake(self.mode), env=env, folder=self.work, on_changed=self.changed)

        self.keeper = ViewerKeeper(start, now=lambda: self.time, start_seconds=LONG)
        self.addCleanup(self.keeper.close)

    def kill(self) -> None:
        self.fails("VIEWER_STOPPED", self.keeper.get().ask, "die", LONG)

    def test_two_first_uses_at_once_start_one(self) -> None:
        found = Events()
        together = threading.Barrier(8)
        for _ in range(8):
            threading.Thread(target=lambda: (together.wait(), found(self.keeper.get().pid)), daemon=True).start()
        found.wait_for(lambda seen: len(seen) == 8)
        self.assertEqual((self.starts, len(set(found.seen))), (1, 1))

    def test_nothing_runs_before_the_first_use(self) -> None:
        self.assertIsNone(self.keeper.running())
        self.assertEqual(self.starts, 0)

    def test_the_next_use_starts_a_new_one_but_not_in_a_loop(self) -> None:
        for _ in range(3):
            self.kill()
        self.fails("VIEWER_STOPPED", self.keeper.get)
        self.assertEqual(self.starts, 3)
        self.time += module.STARTS_WITHIN_SECONDS
        self.assertTrue(self.keeper.get().alive)

    def test_an_old_tool_is_not_started_again_until_somebody_looks_again(self) -> None:
        self.mode = "exits"
        for _ in range(3):
            self.fails("CLI_OLD", self.keeper.get)
        self.assertEqual(self.starts, 1)
        self.mode = "ok"
        self.keeper.check_again()
        self.assertTrue(self.keeper.get().alive)

    def test_a_tool_that_does_not_start_is_tried_three_times_a_minute(self) -> None:
        self.mode = "crashes"
        for _ in range(5):
            self.fails("CLI_BROKEN", self.keeper.get)
        self.assertEqual(self.starts, 3)

    def test_a_slow_start_is_tried_again_after_a_minute(self) -> None:
        self.mode = "silent"
        self.keeper._start_seconds = 0.3
        for _ in range(3):
            self.fails("CLI_SLOW", self.keeper.get)
        self.assertEqual(self.starts, 1)
        self.mode, self.keeper._start_seconds = "ok", LONG
        self.time += module.STARTS_WITHIN_SECONDS
        self.assertTrue(self.keeper.get().alive)

    def test_a_frozen_viewer_is_replaced(self) -> None:
        first = self.keeper.get()
        with mock.patch.object(module, "ANSWER_SECONDS", LONG):
            self.assertFalse(self.keeper.replace_frozen())
        os.kill(first.pid, signal.SIGSTOP)
        with mock.patch.object(module, "ANSWER_SECONDS", 0.3):
            self.assertTrue(self.keeper.replace_frozen())
        self.assertTrue(gone(first.pid))
        self.assertNotEqual(self.keeper.get().pid, first.pid)

    def test_closing_does_not_wait_for_a_start(self) -> None:
        self.mode = "silent"
        heard = Events()

        def get() -> None:
            try:
                self.keeper.get()
            except ViewerError as error:
                heard(error.code)

        threading.Thread(target=get, daemon=True).start()
        deadline = time.monotonic() + LONG
        while self.keeper._starting is None and time.monotonic() < deadline:
            time.sleep(0.005)
        before = time.monotonic()
        self.keeper.close()
        self.assertLess(time.monotonic() - before, LONG / 2)
        heard.wait_for(lambda seen: bool(seen))

    def test_closed_for_good(self) -> None:
        pid = self.keeper.get().pid
        self.keeper.close()
        self.assertTrue(gone(pid))
        self.fails("VIEWER_STOPPED", self.keeper.get)


if __name__ == "__main__":
    unittest.main()
