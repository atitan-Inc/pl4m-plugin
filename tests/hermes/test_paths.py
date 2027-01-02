"""Which files may be shown: every row of the rules, without Hermes."""

import os
import sys
import unittest
from pathlib import Path

from support import TempCase

from hermes.paths import Places, Refused, judge


class Rules(TempCase):
    """A user's home with Hermes' root in it under a name without a dot, so that no dot rule helps."""

    def setUp(self) -> None:
        super().setUp()
        self.home = self.folder / "home"
        self.root = self.home / "hermes-root"
        self.scratch = self.root / "cache/scratch"
        self.board = self.root / "kanban/workspaces"
        self.named_board = self.root / "kanban/boards/team-b/workspaces"
        self.temp = self.folder / "temp"
        self.project = self.folder / "project"
        for folder in (self.scratch, self.board, self.named_board, self.temp, self.project, self.root / "profiles/planner"):
            folder.mkdir(parents=True)

    def places(self, chat: Path | None = None, homes: tuple[Path, ...] = (), open_: tuple[Path, ...] | None = None) -> Places:
        return Places(
            user_home=self.home,
            chat=chat,
            temps=(self.temp,),
            homes=(self.root, *homes),
            open=(self.scratch, self.board, self.named_board) if open_ is None else open_,
        )

    def write(self, path: Path) -> Path:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text("<title>One</title>")
        return path

    def shown(self, path: Path, **places: object) -> Path:
        return judge(str(path), self.places(**places), lambda real: None).path

    def refused(self, path: Path | str, code: str = "REFUSED", **places: object) -> str:
        with self.assertRaises(Refused) as caught:
            judge(str(path), self.places(**places), lambda real: None)
        self.assertEqual(caught.exception.code, code)
        self.assertRegex(str(caught.exception), r"^[A-Z].*\.$")
        return str(caught.exception)

    # where a page may be

    def test_home_temp_and_the_chats_folder(self) -> None:
        for path in (self.home / "site/a.html", self.temp / "a.html"):
            self.assertEqual(self.shown(self.write(path)), path)
        outside = self.write(self.project / "a.html")
        self.assertEqual(self.shown(outside, chat=self.project), outside)
        self.assertIn("home folder", self.refused(outside))

    def test_a_disk_root_as_the_chats_folder_opens_nothing(self) -> None:
        self.refused(self.write(self.project / "a.html"), chat=Path("/"))

    def test_scratch_and_every_boards_workspaces(self) -> None:
        for folder in (self.scratch, self.board / "t_1", self.named_board / "t_2"):
            path = self.write(folder / "deep/a.html")
            self.assertEqual(self.shown(path), path)

    def test_the_folders_themselves_are_not_pages(self) -> None:
        for folder in (self.scratch, self.board):
            self.write(folder / "index.html")
            self.refused(folder)

    # Hermes' home

    def test_hermes_home_is_refused(self) -> None:
        for path in (self.root / "a.html", self.root / "profiles/planner/a.html", self.root / "kanban/a.html", self.root / "cache/a.html"):
            self.assertIn("Copy it", self.refused(self.write(path)))

    def test_hermes_home_as_the_chats_folder_or_in_it_is_refused(self) -> None:
        path = self.write(self.root / "notes/a.html")
        for chat in (self.root, self.root / "notes", self.home, self.folder):
            self.refused(path, chat=chat)

    def test_a_profile_that_is_a_link_is_refused_where_it_really_is(self) -> None:
        real = self.write(self.home / "elsewhere/a.html")
        self.shown(real)
        self.refused(real, homes=(self.home / "elsewhere",))
        link = self.root / "profiles/linked"
        link.symlink_to(self.home / "elsewhere")
        self.refused(real, homes=(link,))

    def test_a_link_into_hermes_home_is_refused(self) -> None:
        self.write(self.root / "a.html")
        (self.home / "file.html").symlink_to(self.root / "a.html")
        (self.home / "folder").symlink_to(self.root)
        self.refused(self.home / "file.html")
        self.refused(self.home / "folder/a.html")

    def test_hermes_home_through_a_link_to_it(self) -> None:
        link = self.folder / "link-to-root"
        link.symlink_to(self.root)
        path = self.write(self.root / "a.html")
        places = Places(self.home, None, (), (link,), ())
        with self.assertRaises(Refused):
            judge(str(path), places, lambda real: None)

    def test_another_spelling_of_hermes_home_is_refused(self) -> None:
        self.write(self.root / "a.html")
        other = self.home / "HERMES-ROOT/a.html"
        if not other.exists():
            self.skipTest("this disk tells upper and lower case apart")
        self.refused(other)

    def test_an_open_folder_that_holds_hermes_home_opens_nothing(self) -> None:
        self.refused(self.write(self.root / "a.html"), open_=(self.home,))

    def test_a_folder_that_holds_hermes_home_is_not_a_page(self) -> None:
        self.write(self.home / "all/index.html")
        (self.home / "all/inner").mkdir()
        self.assertIn("Hermes' own folder", self.refused(self.home / "all", homes=(self.home / "all/inner",)))

    # dot folders

    def test_dot_folders_anywhere_are_refused(self) -> None:
        for path in (self.home / ".ssh/x.html", self.home / "a/.b/c/x.html", self.home / ".x.html", self.temp / ".t/x.html"):
            self.assertIn("dot", self.refused(self.write(path)))

    def test_dot_folders_below_the_open_folders_are_refused(self) -> None:
        for folder in (self.scratch, self.board / "t_1", self.named_board / "t_2"):
            self.assertIn("dot", self.refused(self.write(folder / ".git/x.html")))

    def test_a_dot_folder_above_an_open_folder_counts_for_nothing(self) -> None:
        scratch = self.home / ".hermes/cache/scratch"
        path = self.write(scratch / "a.html")
        places = Places(self.home, None, (), (self.home / ".hermes",), (scratch,))
        self.assertEqual(judge(str(path), places, lambda real: None).path, path)

    def test_a_chats_folder_with_a_dot_is_refused(self) -> None:
        self.refused(self.write(self.project / ".ssh/x.html"), chat=self.project / ".ssh")

    def test_worktrees_are_allowed(self) -> None:
        path = self.write(self.home / "repo/.worktrees/feat/a.html")
        self.assertEqual(self.shown(path), path)

    def test_a_link_into_a_dot_folder_is_refused(self) -> None:
        self.write(self.home / ".ssh/x.html")
        (self.home / "x.html").symlink_to(self.home / ".ssh/x.html")
        self.refused(self.home / "x.html")

    # what a page is

    def test_only_pages(self) -> None:
        self.write(self.home / "notes.txt")
        self.refused(self.home / "notes.txt", "NOT_A_PAGE")
        self.write(self.home / "app.jsx")
        self.refused(self.home / "app.jsx", "NEEDS_BUILD")
        (self.home / "empty").mkdir()
        self.assertIn("index.html", self.refused(self.home / "empty", "NOT_A_PAGE"))
        self.refused(self.home / "gone.html", "NOT_FOUND")
        for given in ("", "  ", "a\0b.html"):
            self.refused(given, "NOT_FOUND")
        for name in ("A.HTML", "a.htm"):
            self.shown(self.write(self.home / name))

    def test_not_a_regular_file(self) -> None:
        if not hasattr(os, "mkfifo"):
            self.skipTest("no pipes here")
        os.mkfifo(self.home / "pipe.html")
        self.refused(self.home / "pipe.html", "NOT_A_PAGE")

    def test_a_missing_file_says_nothing_about_places_that_are_refused(self) -> None:
        self.write(self.home / ".ssh/there.html")
        self.assertEqual(self.refused(self.home / ".ssh/there.html"), self.refused(self.home / ".ssh/missing.html"))

    def test_a_folder(self) -> None:
        self.write(self.home / "site/index.html")
        page = judge(str(self.home / "site"), self.places(), lambda real: None)
        self.assertEqual((page.kind, page.entry), ("folder", self.home / "site/index.html"))

    def test_home_and_the_disk_are_not_pages(self) -> None:
        self.write(self.home / "index.html")
        places = Places(self.home, None, (), (), ())
        with self.assertRaises(Refused) as caught:
            judge(str(self.home), places, lambda real: None)
        self.assertIn("home folder", str(caught.exception))

    def test_an_index_that_is_a_link_out_of_its_folder_is_refused(self) -> None:
        self.write(self.home / ".ssh/x.html")
        (self.home / "site").mkdir()
        (self.home / "site/index.html").symlink_to(self.home / ".ssh/x.html")
        self.refused(self.home / "site")
        (self.home / "inside").mkdir()
        self.write(self.home / "inside/real.html")
        (self.home / "inside/index.html").symlink_to("real.html")
        self.shown(self.home / "inside")

    def test_a_dot_folder_behind_an_index_that_is_a_link(self) -> None:
        self.write(self.home / "site/.private/x.html")
        (self.home / "site/index.html").symlink_to(".private/x.html")
        self.refused(self.home / "site")

    def test_an_index_that_is_no_regular_file(self) -> None:
        if not hasattr(os, "mkfifo"):
            self.skipTest("no pipes here")
        (self.home / "site").mkdir()
        os.mkfifo(self.home / "site/index.html")
        self.refused(self.home / "site", "NOT_A_PAGE")

    def test_a_folder_above_the_home_folder_is_not_a_page(self) -> None:
        self.write(self.folder / "index.html")
        places = Places(self.home, self.folder, (), (), ())
        with self.assertRaises(Refused):
            judge(str(self.folder), places, lambda real: None)

    def test_a_home_that_is_the_disk_or_nothing_allows_nothing(self) -> None:
        path = self.write(self.project / "a.html")
        for home in ("/", "", "."):
            with self.assertRaises(Refused):
                judge(str(path), Places(Path(home), None, (), (), ()), lambda real: None)

    # the path itself

    def test_home_sign_and_relative_paths(self) -> None:
        path = self.write(self.home / "a.html")
        self.assertEqual(judge("~/a.html", self.places(), lambda real: None).path, path)
        self.assertEqual(judge("a.html", self.places(chat=self.home), lambda real: None).path, path)
        self.refused("a.html", "NOT_FOUND")

    def test_hermes_own_read_rule_decides_too(self) -> None:
        path = self.write(self.home / "a.html")
        asked: list[Path] = []
        link = self.home / "link.html"
        link.symlink_to(path)
        with self.assertRaises(Refused) as caught:
            judge(str(link), self.places(), lambda real: asked.append(real) or "no reading")
        self.assertIn("no reading", str(caught.exception))
        self.assertEqual(asked, [path])

    def test_hermes_read_rule_is_asked_about_a_folders_index_too(self) -> None:
        self.write(self.home / "site/real.html")
        (self.home / "site/index.html").symlink_to("real.html")
        with self.assertRaises(Refused):
            judge(str(self.home / "site"), self.places(), lambda real: "no" if real.name == "real.html" else None)


if __name__ == "__main__":
    sys.exit(unittest.main())
