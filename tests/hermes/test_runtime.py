"""The tool and the routes together, on the fake viewer and a stand-in for Hermes."""

import os
import stat
import threading
import time
import unittest
from pathlib import Path
from unittest import mock

from support import LONG, Events, TempCase, fake, gone

from hermes import inline, runtime as module, viewer as viewer_module
from hermes.answers import Session
from hermes.folders import HermesFolders
from hermes.paths import Refused
from hermes.runtime import Runtime
from hermes.viewer import Viewer, ViewerError

GUI = Session(surface="desktop", source="gui", in_chat=False, child=False, started_by_hermes=False)
TELEGRAM = Session(surface="telegram", source="", in_chat=True, child=False, started_by_hermes=False)
WINDOW, OTHER = "w_" + "1" * 32, "w_" + "2" * 32
HOLDER = "h_" + "1" * 32


class Host:
    def __init__(self, folder: Path) -> None:
        self.profile_home = folder / "home/.hermes"
        self.data_dir = self.profile_home / "plugin-data/pl4m"
        self.events: list[tuple[str, dict[str, str]]] = []
        self.cli: str | None = None
        self.blocked: str | None = None

    def setting(self, key: str) -> object:
        return self.cli

    def check_read(self, path: Path) -> str | None:
        return self.blocked

    def emit(self, event: str, payload: dict[str, str]) -> None:
        self.events.append((event, payload))

    def connected(self) -> bool:
        return True


class RuntimeCase(TempCase):
    def setUp(self) -> None:
        super().setUp()
        self.host = Host(self.folder)
        self.host.profile_home.mkdir(parents=True)
        home = mock.patch.dict(os.environ, {"HOME": str(self.folder / "home"), "PL4M_TOKEN": "secret"})
        home.start()
        self.addCleanup(home.stop)
        self.mode = "ok"
        self.starts: list[dict[str, object]] = []
        self.loads_probe = True
        self.install()
        self.runtime = self.restart()

    def install(self) -> None:
        """A tool to find. What runs in its place is the fake."""
        tool = self.page("tools/pl4m", "#!/bin/sh\n")
        tool.chmod(0o755)
        self.host.cli = str(tool)

    def restart(self) -> Runtime:
        def start(command: list[str], **options: object) -> Viewer:
            self.starts.append({"command": command, **options})
            env = {**options.pop("env"), "TMPDIR": "/window-loads-it" if self.loads_probe else "/"}  # type: ignore[dict-item]
            return Viewer(fake(self.mode), env=env, **options)  # type: ignore[arg-type]

        runtime = Runtime(self.host, lambda home: HermesFolders(home, (home / "cache/scratch",)), start)
        self.addCleanup(runtime.close)
        return runtime

    def one(self, name: str = "one.html", text: str = "<title>One</title><h1>one</h1>") -> Path:
        return self.page(f"home/site/{name}", text)

    def card(self, path: Path) -> str:
        return str(self.runtime.show(str(path), None, GUI)["card"])

    def probe(self, window: str = WINDOW) -> bool:
        found = self.runtime.start_probe(window)
        return self.runtime.settle_probe(window, str(found["probe"]))["local"] is True

    def open(self, card: str, window: str = WINDOW, elsewhere: bool = False) -> dict[str, object]:
        return self.runtime.open(card, window, HOLDER, elsewhere)


class Showing(RuntimeCase):
    def test_a_card_in_a_window(self) -> None:
        page = self.one()
        found = self.runtime.show(str(page), None, GUI)
        self.assertEqual((found["ok"], found["files"], found["skipped"]), (True, 1, []))
        snapshot = Path(str(found["reply_line"]).removeprefix("MEDIA:"))
        self.assertEqual(snapshot.read_bytes(), page.read_bytes())
        self.assertTrue(snapshot.is_relative_to(self.host.data_dir / "cards" / str(found["card"])))
        self.assertEqual(self.host.events, [("card_made", {"card": found["card"]})])

    def test_a_chat_gets_no_snapshot_and_starts_no_viewer(self) -> None:
        page = self.one()
        self.assertEqual(self.runtime.show(str(page), None, TELEGRAM)["reply_line"], f"MEDIA:{page}")
        self.assertFalse((self.host.data_dir / "cards").exists())
        self.assertEqual(self.starts, [])

    def test_a_chat_gets_a_sentence_for_a_folder_or_a_page_with_files(self) -> None:
        folder = self.page("home/site/index.html", "<title>x</title>").parent
        beside = self.one("beside.html", "<img src=a.png>")
        for path in (folder, beside):
            self.assertNotIn("reply_line", self.runtime.show(str(path), None, TELEGRAM))

    def test_the_rules_hold(self) -> None:
        with self.assertRaises(Refused):
            self.runtime.show(str(self.page("home/.hermes/x.html")), None, GUI)
        scratch = self.page("home/.hermes/cache/scratch/x.html")
        self.assertTrue(self.runtime.show(str(scratch), None, GUI)["ok"])
        self.host.blocked = "no"
        with self.assertRaises(Refused):
            self.runtime.show(str(self.one()), None, GUI)

    def test_without_the_tool_there_is_still_a_card(self) -> None:
        self.host.cli = "/gone/pl4m"
        found = self.runtime.show(str(self.one("a.html", "<script>localStorage.x=1</script>")), None, GUI)
        self.assertEqual((found["files"], found["saves_data"]), (1, True))
        self.assertIn("card", found)


    def test_a_folder_swapped_while_the_page_is_read(self) -> None:
        """Judged as an ordinary page, and then the folder is a link to a private one."""
        page = self.page("home/work/a.html", "fine")
        self.page("home/.ssh/a.html", "private")
        read = module.pages.read_page

        def swapped(path: Path, *limit: int) -> object:
            page.parent.rename(self.folder / "home/away")
            page.parent.symlink_to(self.folder / "home/.ssh")
            return read(path, *limit)

        with mock.patch.object(module.pages, "read_page", swapped), self.assertRaises(Refused):
            self.runtime.show(str(page), None, GUI)
        self.assertFalse((self.host.data_dir / "cards").exists())

    def test_trouble_around_a_card(self) -> None:
        page = str(self.one())
        with mock.patch.object(self.runtime.cards, "clean_up", side_effect=OSError("disk")) as cleaned:
            self.assertTrue(self.runtime.show(page, None, GUI)["ok"])
        cleaned.assert_called_once()
        with mock.patch.object(self.host, "emit", side_effect=RuntimeError("gone")):
            self.assertTrue(self.runtime.show(page, None, GUI)["ok"])
        with mock.patch.object(self.runtime.cards, "make", side_effect=OSError("full")), self.assertRaisesRegex(Refused, "disk"):
            self.runtime.show(page, None, GUI)


class Process(RuntimeCase):
    def test_how_the_viewer_is_started(self) -> None:
        self.card(self.one())
        self.card(self.one("two.html"))
        [start] = self.starts
        self.assertEqual(start["command"], [self.host.cli, "preview", "--stdio"])
        folder = Path(str(start["folder"]))
        self.assertEqual(folder, self.host.data_dir / "viewer")
        self.assertEqual(list(folder.iterdir()), [])
        self.assertEqual(stat.S_IMODE(folder.stat().st_mode), 0o700)

    def test_what_an_old_tool_is_asked_with(self) -> None:
        tool = Path(str(self.host.cli))
        tool.write_text('#!/bin/sh\necho "1.2.3 [${PL4M_TOKEN:-none}] $*" > "$HOME/asked"; echo 1.2.3\n')
        self.mode = "exits"
        self.assertEqual(self.runtime.status()["version"], "1.2.3")
        self.assertEqual((self.folder / "home/asked").read_text(), "1.2.3 [none] --version\n")

    def test_a_new_viewer_starts_without_the_old_ones_pages(self) -> None:
        card = self.card(self.one())
        self.probe()
        page = str(self.open(card)["page"])
        self.runtime.keeper.get().close()
        self.runtime.keeper.get()
        self.assertEqual(self.runtime.opened._pages, {})
        self.assertEqual(self.runtime.here(page, HOLDER), {"open": False})

    def test_unclaimed_pages_are_closed_by_themselves_until_the_plugin_ends(self) -> None:
        swept = Events()
        with mock.patch.object(module, "SWEEP_SECONDS", 0.01), mock.patch.object(self.runtime.opened, "sweep", lambda: swept("sweep")):
            self.card(self.one())
            swept.wait_for(lambda seen: len(seen) > 2)
            self.runtime.close()
            self.runtime._sweeper.join(LONG)
        self.assertFalse(self.runtime._sweeper.is_alive())

    def test_it_ends_with_the_plugin(self) -> None:
        self.card(self.one())
        pid = self.runtime.keeper.get().pid
        self.runtime.close()
        self.assertTrue(gone(pid))

    def test_a_tool_that_is_installed_later_is_found_without_a_restart(self) -> None:
        tool = Path(str(self.host.cli))
        tool.rename(tool.with_name("away"))
        self.assertEqual(self.runtime.status()["tool"], "CLI_MISSING")
        self.assertEqual(self.runtime.status()["tool"], "CLI_MISSING")
        tool.with_name("away").rename(tool)
        self.assertEqual(self.runtime.status()["tool"], "OK")

    def test_an_old_tool_that_is_updated_is_tried_again(self) -> None:
        self.mode = "exits"
        self.assertEqual(self.runtime.status()["tool"], "CLI_OLD")
        self.assertEqual(self.runtime.status()["tool"], "CLI_OLD")
        self.assertEqual(len(self.starts), 1)
        self.mode = "ok"
        self.assertEqual(self.runtime.status()["tool"], "CLI_OLD")
        Path(str(self.host.cli)).write_text("#!/bin/sh\n# a new release\n")
        self.assertEqual(self.runtime.status()["tool"], "OK")

    def test_check_again(self) -> None:
        self.mode = "exits"
        self.runtime.status()
        self.mode = "ok"
        self.assertEqual(self.runtime.status(again=True)["tool"], "OK")

    def test_check_again_after_an_update_runs_the_new_release(self) -> None:
        """The viewer is healthy and the file is the same, as with the shim of a version manager."""
        self.assertEqual(self.runtime.status()["version"], "0.4.2")
        before = self.runtime.keeper.get().pid
        self.mode = "newer"
        self.assertEqual(self.runtime.status()["version"], "0.4.2")
        found = self.runtime.status(again=True)
        self.assertEqual((found["tool"], found["version"]), ("OK", "9.9.9"))
        self.assertTrue(gone(before))

    def test_a_tool_that_is_gone_is_never_ok(self) -> None:
        card = self.card(self.one())
        self.probe()
        page = str(self.open(card)["page"])
        before = self.runtime.keeper.get().pid
        self.host.cli = "/gone/pl4m"
        found = self.runtime.status()
        self.assertEqual((found["tool"], found["file"]), ("CLI_MISSING", None))
        # Only said: who looks at a page keeps it.
        self.assertEqual(self.runtime.here(page, HOLDER), {"open": True})
        self.assertEqual(self.runtime.status(again=True)["tool"], "CLI_MISSING")
        self.assertTrue(gone(before))
        self.assertIsNone(self.runtime.keeper.running())

    def test_a_page_that_opens_while_somebody_checks_again_gets_an_answer(self) -> None:
        """The viewer ends with the page half opened, so that opening gets no answer from it."""
        card = self.card(self.one())
        self.probe()
        asked, answers = Events(), Events()
        ask = Viewer.ask

        def told(viewer: Viewer, command: str, timeout: float, **fields: object) -> dict[str, object]:
            if command == "open":
                asked("open")
                command = "hang"
            return ask(viewer, command, timeout, **fields)

        def opening() -> None:
            try:
                answers(self.open(card)["state"])
            except BaseException as error:  # noqa: BLE001 -- which one is the test's message
                answers(error)

        with mock.patch.object(Viewer, "ask", told):
            threading.Thread(target=opening, daemon=True).start()
            asked.wait_for(bool)
            self.runtime.status(again=True)
            answers.wait_for(bool)
        self.assertEqual(answers.seen, [("page",)])

    def test_a_page_that_opened_too_late_is_closed_when_nobody_wants_it(self) -> None:
        slow = self.page("home/slow/one.html")
        with mock.patch.object(module, "OPEN_SECONDS", 0.1), mock.patch.object(viewer_module, "ANSWER_SECONDS", LONG):
            self.card(slow)
        deadline = time.monotonic() + 10
        while not self.runtime.opened._pages and time.monotonic() < deadline:
            time.sleep(0.01)
        [page] = self.runtime.opened._pages
        viewer = self.runtime.keeper.get()
        viewer.ask("status", LONG, page=page)
        later = time.monotonic() + 1000
        self.runtime.opened._now = lambda: later
        self.runtime.opened.sweep()
        with self.assertRaisesRegex(ViewerError, "not open"):
            viewer.ask("status", LONG, page=page)

    def test_the_status_names_an_old_tools_version_and_a_different_outer_page(self) -> None:
        tool = Path(str(self.host.cli))
        tool.write_text("#!/bin/sh\necho 0.4.1\n")
        self.mode = "exits"
        self.assertEqual(self.runtime.status()["version"], "0.4.1")
        self.mode = "ok"
        self.assertEqual(self.runtime.status(again=True)["tool"], "OK")
        tool.with_name("page-shell.html").write_text("another")
        self.assertEqual(self.runtime.status()["tool"], "PLUGIN_BEHIND")

    def test_a_change_reaches_the_window_as_an_id_only(self) -> None:
        page = self.one()
        card = self.card(page)
        self.probe()
        opened = self.open(card)["page"]
        self.runtime.keeper.get()._on_changed(opened)
        self.assertEqual(self.host.events[-1], ("page_changed", {"page": opened}))


class Opening(RuntimeCase):
    def test_on_this_computer(self) -> None:
        card = self.card(self.one())
        self.assertTrue(self.probe())
        found = self.open(card)
        self.assertEqual((found["state"], found["local"], found["title"], found["path"]), ("page", True, "One", "~/site/one.html"))
        self.assertRegex(str(found["url"]), r"^http://.*\.localhost:\d+/_pl4m/frame$")

    def test_from_another_computer(self) -> None:
        self.loads_probe = False
        card = self.card(self.one())
        with mock.patch.object(module, "PROBE_SECONDS", 0.5):
            self.assertFalse(self.probe())
        # The gateway can't tell a window that couldn't from one that didn't try. The window says which.
        self.assertEqual(self.open(card)["state"], "probe")
        found = self.open(card, elsewhere=True)
        self.assertEqual((found["state"], found["local"]), ("page", False))
        self.assertTrue(str(found["url"]).startswith("data:text/html"))
        self.assertEqual(self.runtime.browser_address(str(found["page"]), WINDOW), {"url": None})

    def test_before_the_question_is_answered_neither(self) -> None:
        card = self.card(self.one())
        self.assertEqual(self.open(card)["state"], "probe")
        self.assertNotIn("url", self.open(card))
        self.probe()
        self.assertEqual(self.open(card, OTHER)["state"], "probe")

    def test_notices_for_another_computer(self) -> None:
        self.loads_probe = False
        cards = [self.card(self.one("big.html")), self.card(self.page("home/other/site/index.html").parent)]
        self.assertEqual([self.open(card, elsewhere=True)["notice"] for card in cards], ["TOO_BIG", "NEEDS_FILES"])

    def test_the_check_has_one_deadline_and_no_answer_is_not_no(self) -> None:
        self.card(self.one())
        found = self.runtime.start_probe(WINDOW)
        ask = Viewer.ask

        def slow(viewer: Viewer, command: str, timeout: float, **fields: object) -> dict[str, object]:
            if command != "status":
                return ask(viewer, command, timeout, **fields)
            time.sleep(timeout)
            raise ViewerError("SLOW")

        before = time.monotonic()
        with mock.patch.object(Viewer, "ask", slow), mock.patch.object(module, "PROBE_SECONDS", 0.5):
            self.assertEqual(self.runtime.settle_probe(WINDOW, str(found["probe"])), {"local": None})
        self.assertLess(time.monotonic() - before, LONG / 2)
        self.runtime.keeper.get().close()
        self.assertEqual(self.runtime.settle_probe(WINDOW, str(found["probe"])), {"local": None})

    def test_only_so_many_windows_are_remembered(self) -> None:
        with mock.patch.object(module, "MAX_WINDOWS", 2):
            for number in range(3):
                self.probe(f"w_{number:032x}")
        self.assertEqual(list(self.runtime._local), [f"w_{number:032x}" for number in (1, 2)])

    def test_the_rules_run_again_at_each_open(self) -> None:
        folder = self.page("home/work/a.html").parent
        link = self.folder / "home/link"
        card = self.card(folder / "a.html")
        self.probe()
        self.assertEqual(self.open(card)["state"], "page")
        # The folder is moved away, and a link to a private one takes its place.
        secret = self.page("home/.ssh/a.html").parent
        folder.rename(self.folder / "home/moved")
        folder.symlink_to(secret)
        found = self.open(card)
        self.assertEqual((found["state"], found["notice"]), ("notice", "REFUSED"))
        self.assertNotIn("url", found)
        self.assertFalse(link.exists())

    def test_the_viewer_gets_the_resolved_path(self) -> None:
        page = self.one()
        link = self.folder / "home/link.html"
        link.symlink_to(page)
        asked = []
        ask = Viewer.ask
        with mock.patch.object(Viewer, "ask", lambda self, command, timeout, **fields: asked.append(fields.get("path")) or ask(self, command, timeout, **fields)):
            self.card(link)
        self.assertIn(str(page), asked)
        self.assertNotIn(str(link), asked)

    def test_when_the_original_is_gone_the_snapshot_shows(self) -> None:
        page = self.one()
        card = self.card(page)
        page.unlink()
        self.probe()
        found = self.open(card)
        self.assertEqual((found["state"], found["original_gone"], found["path"]), ("page", True, "~/site/one.html"))

    def test_when_both_are_gone(self) -> None:
        page = self.one()
        card = self.card(page)
        snapshot = self.runtime.cards.snapshot(self.runtime.cards.get(card))
        snapshot.unlink()
        self.probe()
        self.assertEqual(self.open(card)["state"], "page")
        page.unlink()
        self.assertEqual(self.open(card)["notice"], "CLEANED_UP")
        self.assertEqual(self.open("c_" + "0" * 32)["notice"], "CLEANED_UP")
        self.assertEqual(self.runtime.card("c_" + "0" * 32), {"state": "gone"})

    def test_a_card_survives_a_restart(self) -> None:
        card = self.card(self.one())
        self.runtime.close()
        self.runtime = self.restart()
        self.assertEqual(self.runtime.card(card)["title"], "One")
        self.assertEqual(self.open(card)["state"], "probe")
        self.probe()
        self.assertEqual(self.open(card)["state"], "page")

    def test_older_cards(self) -> None:
        page = self.one()
        first, second = self.card(page), self.card(page)
        self.assertEqual([self.runtime.card(card)["newest"] for card in (first, second)], [False, True])


class WithoutTheTool(RuntimeCase):
    def setUp(self) -> None:
        super().setUp()
        self.host.cli = "/gone/pl4m"

    def test_one_page_shows_through_our_own_copy(self) -> None:
        page = self.one()
        card = self.card(page)
        self.assertEqual(self.runtime.start_probe(WINDOW), {"why": "CLI_MISSING"})
        found = self.open(card)
        self.assertEqual((found["state"], found["tool"]), ("page", "CLI_MISSING"))
        self.assertEqual(found["url"], inline.data_address(inline.own_shell(), page.read_bytes()))

    def test_what_needs_the_tool(self) -> None:
        folder = self.page("home/site/index.html", "<script src=a.js></script>").parent
        big = self.one("big.html", "x" * 1_700_000)
        huge = self.one("huge.html", "x" * 3_000_000)
        self.assertEqual([self.open(self.card(path))["notice"] for path in (folder, big, huge)], ["NEEDS_FILES", "TOO_BIG", "TOO_BIG"])

    def test_an_old_tool_leaves_no_process(self) -> None:
        self.install()
        self.mode = "old"
        found = self.open(self.card(self.one()))
        self.assertEqual((found["state"], found["tool"]), ("page", "CLI_OLD"))
        self.assertIsNone(self.runtime.keeper.running())


class Claiming(RuntimeCase):
    def test_a_window_that_slept_opens_its_page_again(self) -> None:
        card = self.card(self.one())
        self.probe()
        page = str(self.open(card)["page"])
        self.assertEqual(self.runtime.here(page, HOLDER), {"open": True})
        self.runtime.release(page, HOLDER)
        self.assertEqual(self.runtime.here(page, HOLDER), {"open": False})
        self.assertEqual(self.open(card)["state"], "page")

    def test_a_page_the_viewer_lost_is_not_vouched_for(self) -> None:
        card = self.card(self.one())
        self.probe()
        page = str(self.open(card)["page"])
        self.runtime.keeper.get().ask("close", LONG, page=page)
        self.assertEqual(self.runtime.here(page, HOLDER), {"open": False})

    def test_one_window_leaves_while_another_opens(self) -> None:
        """The second is answered, and only then the first lets go: the page must stay."""
        card = self.card(self.one())
        self.probe()
        page = str(self.open(card)["page"])
        ask, released = Viewer.ask, Events()

        def leave() -> None:
            self.runtime.release(page, HOLDER)
            released("done")

        def answered(viewer: Viewer, command: str, timeout: float, **fields: object) -> dict[str, object]:
            found = ask(viewer, command, timeout, **fields)
            if command == "open":
                threading.Thread(target=leave, daemon=True).start()
                time.sleep(0.2)
            return found

        with mock.patch.object(Viewer, "ask", answered):
            self.runtime.open(card, WINDOW, "h_" + "2" * 32)
            released.wait_for(bool)
        self.assertEqual(self.runtime.here(page, "h_" + "2" * 32), {"open": True})

    def test_closing_reaches_the_viewer(self) -> None:
        card = self.card(self.one())
        self.probe()
        page = str(self.open(card)["page"])
        self.runtime.release(page, HOLDER)
        with self.assertRaisesRegex(Exception, "not open"):
            self.runtime.keeper.get().ask("status", LONG, page=page)

    def test_the_browser_gets_the_pages_own_address(self) -> None:
        card = self.card(self.one())
        self.probe()
        page = str(self.open(card)["page"])
        self.assertRegex(str(self.runtime.browser_address(page, WINDOW)["url"]), r"^http://[a-z0-9]+\.localhost:\d+/$")
        self.assertEqual(self.runtime.browser_address(page, OTHER), {"url": None})
        # The panel closes, and the tab still works.
        self.runtime.release(page, HOLDER)
        self.assertTrue(self.runtime.here(page, HOLDER)["open"])


if __name__ == "__main__":
    unittest.main()
