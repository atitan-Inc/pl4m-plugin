"""Where Hermes keeps things: with its own answer, and without."""

import unittest
from pathlib import Path

from support import TempCase

from hermes.folders import BOARD_VARIABLE, HermesFolders, find_places, root_of, system_temps


class Folders(TempCase):
    def setUp(self) -> None:
        super().setUp()
        self.root = self.folder / "hermes-root"
        self.planner = self.root / "profiles/planner"
        (self.root / "profiles/writer").mkdir(parents=True)
        self.planner.mkdir()

    def test_the_root_of_a_named_profile(self) -> None:
        self.assertEqual(root_of(self.planner), self.root)
        self.assertEqual(root_of(self.root), self.root)

    def test_every_profile_is_refused_from_any_profile(self) -> None:
        for home in (self.root, self.planner):
            homes = find_places(home, None, lambda home: None, {}).homes
            self.assertLessEqual({self.root, self.planner, self.root / "profiles/writer"}, set(homes))

    def test_a_profile_home_that_is_a_link(self) -> None:
        link = self.folder / "link"
        link.symlink_to(self.planner)
        self.assertIn(self.root, find_places(link, None, lambda home: None, {}).homes)

    def test_profiles_in_another_case_and_linked_ones(self) -> None:
        home = self.folder / "other/Profiles/planner"
        home.mkdir(parents=True)
        (home.parent / "writer").symlink_to(self.writer_elsewhere())
        places = find_places(home, None, lambda home: None, {})
        self.assertLessEqual({self.folder / "other", home.parent / "writer"}, set(places.homes))

    def writer_elsewhere(self) -> Path:
        folder = self.folder / "elsewhere"
        folder.mkdir()
        return folder

    def test_hermes_answer_is_used(self) -> None:
        other = self.folder / "other-root"
        answer = HermesFolders(other, (self.root / "cache/scratch", self.root / "kanban/workspaces"))
        places = find_places(self.root, None, lambda home: answer, {})
        self.assertEqual(places.open, answer.open)
        # Both roots: a wrong answer may close more, never less.
        self.assertLessEqual({other, self.root}, set(places.homes))

    def test_without_an_answer_the_environment_names_the_workers_board(self) -> None:
        def fails(home: Path) -> HermesFolders:
            raise ImportError("moved")

        board = self.root / "kanban/boards/team-b/workspaces"
        for ask in (fails, lambda home: None):
            self.assertEqual(find_places(self.root, None, ask, {BOARD_VARIABLE: str(board)}).open, (board,))
            self.assertEqual(find_places(self.root, None, ask, {}).open, ())
            self.assertEqual(find_places(self.root, None, ask, {BOARD_VARIABLE: "relative"}).open, ())

    def test_without_an_answer_tmpdir_is_scratch_only_inside_this_profiles_cache(self) -> None:
        scratch = self.planner / "cache/scratch"
        scratch.mkdir(parents=True)
        none = lambda home: None  # noqa: E731
        self.assertEqual(find_places(self.planner, None, none, {"TMPDIR": str(scratch)}).open, (scratch,))
        for other in (self.root, self.planner, self.planner / "cache", self.folder):
            self.assertEqual(find_places(self.planner, None, none, {"TMPDIR": str(other)}).open, ())
        # Another profile's scratch folder is another profile's.
        self.assertEqual(find_places(self.root / "profiles/writer", None, none, {"TMPDIR": str(scratch)}).open, ())

    def test_the_chats_folder(self) -> None:
        self.assertEqual(find_places(self.root, "/work", lambda home: None, {}).chat, Path("/work"))
        for nothing in (None, "", "relative"):
            self.assertIsNone(find_places(self.root, nothing, lambda home: None, {}).chat)

    def test_the_systems_temporary_folder(self) -> None:
        self.assertTrue(system_temps())
        self.assertTrue(all(folder.is_absolute() for folder in system_temps()))


if __name__ == "__main__":
    unittest.main()
