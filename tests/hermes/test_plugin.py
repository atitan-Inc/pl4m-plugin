"""What Hermes sees: the declarations, the routes, and how the two halves meet."""

import inspect
import json
import re
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

import stand_ins
from support import ROOT, TempCase

stand_ins.install()
plugin_module = stand_ins.load("hermes_plugins_pl4m", "__init__.py")
api = stand_ins.load("hermes_dashboard_plugin_pl4m", "dashboard/plugin_api.py")
meeting = sys.modules["hermes_plugins_pl4m.hermes.meeting"]
paths = sys.modules["hermes_plugins_pl4m.hermes.paths"]

CARD, PAGE, WINDOW, HOLDER = "c_" + "0" * 32, "p_" + "0" * 16, "w_" + "0" * 32, "h_" + "0" * 32


class PluginCase(TempCase):
    def setUp(self) -> None:
        super().setUp()
        self.addCleanup(sys.modules.pop, meeting.NAME, None)
        self.cleanups: list[object] = []
        self.services = self.services_at(self.folder / "hermes-root")

    def services_at(self, home: Path) -> SimpleNamespace:
        home.mkdir(parents=True)
        return SimpleNamespace(
            profile_home=home,
            data_dir=home / "plugin-data/pl4m",
            settings=SimpleNamespace(get=lambda key: "/gone/pl4m"),
            policy=SimpleNamespace(check_read=lambda path: None),
            events=SimpleNamespace(emit=lambda event, payload: True),
            inventory=lambda: SimpleNamespace(tools=[]),
        )

    def start(self, services: SimpleNamespace | None = None) -> None:
        plugin_module.plugin.start(SimpleNamespace(services=services or self.services, on_cleanup=self.cleanups.append))

    def routes(self, services: SimpleNamespace | None = None) -> dict[tuple[str, str], object]:
        return api.dashboard_backend.build_router(SimpleNamespace(services=services or self.services)).routes

    def call(self, path: str, **session: object) -> object:
        facts = {"surface": "desktop", "source": "gui", "origin": None, "cwd": "", "cron": None, "fork_origin": "", "turn_origin": None}
        facts |= {"in_delegated_child": lambda include_subprocesses: False, **session}
        return plugin_module.plugin.tools["pl4m_show_page"](SimpleNamespace(services=self.services, session=SimpleNamespace(**facts)), path)


class Declarations(unittest.TestCase):
    def test_every_skill_is_declared(self) -> None:
        folders = {file.parent.name for file in (ROOT / "skills").glob("*/SKILL.md")}
        self.assertGreater(len(folders), 5)
        self.assertEqual(plugin_module.plugin.skills, {name: f"skills/{name}/SKILL.md" for name in folders})

    def test_the_tool_takes_a_path_only(self) -> None:
        tool = plugin_module.plugin.tools["pl4m_show_page"]
        self.assertEqual(list(inspect.signature(tool).parameters), ["ctx", "path"])
        self.assertIn("  - pl4m_show_page\n", (ROOT / "plugin.yaml").read_text())
        # Hermes lists a tool with its first sentence, cut at 60 characters.
        self.assertLessEqual(len(tool.__doc__.split(". ")[0]), 60)

    def test_the_tool_does_not_hide_the_servers_tools(self) -> None:
        """A toolset with the server's name does, and the agent can't publish any more."""
        self.assertEqual(plugin_module.plugin.toolsets, ["pl4m-pages"])

    def test_the_agent_is_told_where_a_page_can_appear(self) -> None:
        told = lambda platform: plugin_module.plugin.sections["pages"](SimpleNamespace(platform=platform))  # noqa: E731
        for platform in ("desktop", "telegram"):
            self.assertIn("pl4m_show_page", told(platform))
        for platform in ("cli", "tui", "acp"):
            self.assertEqual(told(platform), "")

    def test_the_halves_have_one_name(self) -> None:
        self.assertEqual(json.loads((ROOT / "dashboard/manifest.json").read_text())["name"], "pl4m")
        self.assertRegex((ROOT / "plugin.yaml").read_text(), r"(?m)^name: pl4m$")
        self.assertRegex((ROOT / "desktop/plugin.js").read_text(), r"(?m)^  id: 'pl4m',$")
        self.assertEqual(api.MEETING, meeting.NAME)


class Tool(PluginCase):
    def test_it_shows_a_page(self) -> None:
        self.start()
        with mock.patch.dict("os.environ", {"HOME": str(self.folder)}):
            found = self.call(str(self.page("one.html")))
        self.assertTrue(found["ok"])
        self.assertIn(str(self.services.data_dir), found["reply_line"])

    def test_a_refusal_is_a_sentence(self) -> None:
        self.start()
        found = self.call("/gone.txt")
        self.assertIsInstance(found, stand_ins.ToolError)
        self.assertRegex(found.message, r"\.$")

    def test_the_sessions_facts(self) -> None:
        seen = []
        runtime = SimpleNamespace(show=lambda path, chat, session: seen.append((chat, session)))
        with mock.patch.dict(plugin_module._running, {str(self.services.profile_home): runtime}):
            self.call("x", cwd="/work", origin=object(), turn_origin="kanban_wake")
            self.call("x", in_delegated_child=lambda include_subprocesses: include_subprocesses)
        self.assertEqual((seen[0][0], seen[0][1].in_chat, seen[0][1].started_by_hermes, seen[0][1].child), ("/work", True, True, False))
        self.assertEqual((seen[1][0], seen[1][1].in_chat, seen[1][1].started_by_hermes, seen[1][1].child), (None, False, False, True))


class Meeting(PluginCase):
    def test_the_routes_find_the_runtime_of_their_profile(self) -> None:
        other = self.services_at(self.folder / "hermes-root/profiles/planner")
        self.start()
        with self.assertRaises(stand_ins.HTTPException) as caught:
            self.routes(other)["GET", "/status"]()
        self.assertEqual(caught.exception.status_code, 503)
        self.assertEqual(self.routes()["GET", "/status"]()["tool"], "CLI_MISSING")

    def test_an_update_leaves_the_new_runtime(self) -> None:
        self.start()
        self.start()
        [old, new] = self.cleanups
        old()
        self.assertEqual(self.routes()["GET", "/status"]()["tool"], "CLI_MISSING")
        new()
        with self.assertRaises(stand_ins.HTTPException):
            self.routes()["GET", "/status"]()

    def test_the_tool_learns_hermes_folders_from_the_routes(self) -> None:
        home = self.services.profile_home
        self.assertIsNone(meeting.ask_hermes(home))
        with mock.patch.object(api, "hermes_folders", lambda home: (home, (home / "cache/scratch",))):
            self.routes()
        found = meeting.ask_hermes(home)
        self.assertEqual((found.root, found.open), (home, (home / "cache/scratch",)))


class HermesFolders(PluginCase):
    """`hermes_folders` on stand-ins for the three modules of Hermes that it asks."""

    def ask(self, **boards: object) -> tuple[Path, tuple[Path, ...]]:
        home = Path("/root/profiles/planner")
        modules = {
            "hermes_constants": SimpleNamespace(get_default_hermes_root=lambda home: Path("/root"), get_scratch_dir=lambda home, prune: home / "scratch"),
            "hermes_cli": SimpleNamespace(),
            "hermes_cli.kanban_db": SimpleNamespace(workspaces_root=lambda slug: Path("/boards") / slug),
            "hermes_cli.kanban_db_boards": SimpleNamespace(**boards),
        }
        with mock.patch.dict(sys.modules, modules):
            return api.hermes_folders(home)

    def test_scratch_and_every_board(self) -> None:
        root, folders = self.ask(list_boards=lambda: [{"slug": "default"}, {"slug": "team-b"}])
        self.assertEqual(root, Path("/root"))
        self.assertEqual(folders, (Path("/root/profiles/planner/scratch"), Path("/boards/default"), Path("/boards/team-b")))

    def test_without_the_boards_call_scratch_is_still_known(self) -> None:
        self.assertEqual(self.ask(), (Path("/root"), (Path("/root/profiles/planner/scratch"),)))


class Routes(PluginCase):
    def test_what_came_in_is_checked_before_anything_else(self) -> None:
        """No runtime is there, so a route that got past the check would say 503."""
        good = {"card": CARD, "page": PAGE, "window": WINDOW}
        bodies = {"/cards/{card}/open": {"window": WINDOW, "holder": HOLDER}, "/pages/{page}/browser": {"window": WINDOW}}
        runtime = mock.MagicMock()
        meeting.put(self.services.profile_home, runtime)
        checked = 0
        for (_, path), route in self.routes().items():
            ids = {name: good[name] for name in re.findall(r"{(\w+)}", path)}
            body = bodies.get(path, {"holder": HOLDER}) if "body" in inspect.signature(route).parameters else None
            calls = [({**ids, name: wrong}, body) for name in ids for wrong in ("../../etc/passwd", ids[name] + "\n", ids[name].upper(), "")]
            calls += [(ids, {**body, name: wrong}) for name in body or () for wrong in ("x", None, 7, ["a"])]
            for given, sent in calls:
                with self.assertRaises(stand_ins.HTTPException) as caught:
                    route(**given, **({} if sent is None else {"body": sent}))
                self.assertEqual(caught.exception.status_code, 400, (path, given, sent))
                checked += 1
            route(**ids, **({} if body is None else {"body": body}))
        self.assertGreater(checked, 40)
        self.assertEqual({call[0] for call in runtime.method_calls}, {"status", "start_probe", "settle_probe", "card", "open", "here", "release", "browser_address"})

    def test_no_route_takes_a_path(self) -> None:
        for (_, path), route in self.routes().items():
            self.assertNotIn("path", inspect.signature(route).parameters, path)

    def test_no_route_runs_on_the_event_loop(self) -> None:
        for (_, path), route in self.routes().items():
            self.assertFalse(inspect.iscoroutinefunction(route), path)


if __name__ == "__main__":
    unittest.main()
