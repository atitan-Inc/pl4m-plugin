"""The cards on disk: what is written, what survives, what is cleaned up."""

import json
import os
import stat
import threading
import unittest
from pathlib import Path

from support import TempCase

from hermes import cards as module
from hermes.cards import Card, Cards
from hermes.pages import OnePage

DAY = 24 * 60 * 60


class CardsCase(TempCase):
    def setUp(self) -> None:
        super().setUp()
        self.time = 1_000_000.0
        self.cards = self.again()

    def again(self) -> Cards:
        """As after a restart."""
        return Cards(self.folder / "data/cards", now=lambda: self.time)

    def make(self, path: str = "/home/t/spring sale!.html", data: bytes | None = b"<h1>x</h1>") -> tuple[Card, Path]:
        page = None if data is None else OnePage(data, 5_000_000_000)
        return self.cards.make(path=Path(path), kind="file", title="Spring", chat="/work", page=page)

    def test_a_card_and_its_snapshot(self) -> None:
        card, snapshot = self.make()
        self.assertEqual(snapshot, self.folder / "data/cards" / card.id / "spring-sale.html")
        self.assertEqual(snapshot.read_bytes(), b"<h1>x</h1>")
        self.assertEqual(self.again().get(card.id), card)
        self.assertEqual(self.cards.snapshot(card), snapshot)

    def test_only_the_owner_can_read_them(self) -> None:
        card, snapshot = self.make()
        mode = lambda path: stat.S_IMODE(path.stat().st_mode)  # noqa: E731
        self.assertEqual({mode(snapshot), mode(snapshot.with_name("card.json"))}, {0o600})
        self.assertEqual({mode(snapshot.parent), mode(snapshot.parent.parent)}, {0o700})

    def test_an_old_page_stays_old(self) -> None:
        self.assertEqual(self.make()[1].stat().st_mtime, 5.0)

    def test_a_page_too_big_to_copy_still_has_a_card(self) -> None:
        card, file = self.make(data=None)
        self.assertIsNone(card.snapshot)
        self.assertIsNone(self.cards.snapshot(card))
        self.assertIn(b"too big", file.read_bytes())

    def test_names_that_would_end_a_media_line(self) -> None:
        for name, wanted in (("a b\nc).html", "a-b-c"), ("日本.html", "page"), ("x" * 200 + ".html", "x" * 60)):
            self.assertEqual(self.make(f"/home/{name}")[1].name, f"{wanted}.html")

    def test_ids(self) -> None:
        card, _ = self.make()
        for wrong in (None, 7, "", "../x", card.id + "/", card.id.upper(), card.id + "\n", "c_" + "0" * 32):
            self.assertIsNone(self.cards.get(wrong), wrong)

    def test_a_broken_card_breaks_no_other(self) -> None:
        card, _ = self.make()
        folder = self.folder / "data/cards"
        whole = json.loads((folder / card.id / "card.json").read_text())
        for index, text in enumerate(("", "{", "[]", "{}", json.dumps({**whole, "snapshot": "../../x"}), json.dumps({**whole, "made": "x"}), json.dumps(whole), "[" * 20_000, json.dumps({**whole, "title": "x" * 70_000}))):
            other = folder / f"c_{index:032x}"
            other.mkdir()
            (other / "card.json").write_text(text)
            self.assertIsNone(self.cards.get(other.name), text)
        # Only what a card says about itself is wrong here. The id is its folder's.
        names = [{"snapshot": name} for name in ("../../precious.html", "/etc/hosts", 7)]
        times = [{"made": made} for made in (10**400, float("nan"), float("inf"), -1, True)]
        for index, change in enumerate((*names, *times, {"title": "\udc80"})):
            other = folder / f"c_{index + 50:032x}"
            other.mkdir()
            (other / "card.json").write_text(json.dumps({**whole, "id": other.name, **change}))
            self.assertIsNone(self.cards.get(other.name), change)
        (folder / f"c_{'a' * 32}").mkdir()
        (folder / f"c_{'b' * 32}").write_text("a file")
        self.assertEqual(self.again().newest_for(card.path), card.id)
        self.assertEqual(self.cards.clean_up(), 0)

    def test_a_tampered_card_deletes_nothing_outside(self) -> None:
        precious = self.page("precious.html")
        card, _ = self.make()
        file = self.folder / "data/cards" / card.id / "card.json"
        file.write_text(json.dumps({**json.loads(file.read_text()), "snapshot": "../../../precious.html"}))
        self.time += 365 * DAY
        self.again().clean_up()
        self.assertTrue(precious.exists())

    def test_links_in_place_of_a_card(self) -> None:
        card, _ = self.make()
        folder = self.folder / "data/cards"
        (folder / card.id).rename(self.folder / "moved")
        (folder / card.id).symlink_to(self.folder / "moved")
        self.assertIsNone(self.again().get(card.id))
        other, _ = self.make()
        file = folder / other.id / "card.json"
        file.rename(self.folder / "card.json")
        file.symlink_to(self.folder / "card.json")
        self.assertIsNone(self.again().get(other.id))

    def test_the_newest_card_from_many_threads_and_from_another_process(self) -> None:
        made = []
        for _ in range(30):
            made.append(self.make("/a.html")[0].id)
            self.time += 1
        cards, answers = self.again(), []
        together = threading.Barrier(8)
        threads = [threading.Thread(target=lambda: (together.wait(), answers.append(cards.newest_for("/a.html")))) for _ in range(8)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()
        self.assertEqual(set(answers), {made[-1]})
        # `self.cards` writes, and `cards` is another process.
        self.assertEqual(cards.newest_for("/a.html"), made[-1])
        self.time += 1
        latest = self.make("/a.html")[0].id
        self.assertEqual(cards.newest_for("/a.html"), latest)

    def test_a_card_that_could_not_be_finished_is_not_there(self) -> None:
        def full(*_: object) -> None:
            raise OSError("no space left")

        write, module._write = module._write, full
        try:
            with self.assertRaises(OSError):
                self.make()
        finally:
            module._write = write
        self.assertEqual(list((self.folder / "data/cards").iterdir()), [])

    def test_the_newest_card_of_a_page(self) -> None:
        first, _ = self.make("/a.html")
        self.time += 1
        other, _ = self.make("/b.html")
        second, _ = self.make("/a.html")
        for cards in (self.cards, self.again()):
            self.assertEqual(cards.newest_for("/a.html"), second.id)
            self.assertEqual(cards.newest_for("/b.html"), other.id)
            self.assertIsNone(cards.newest_for("/c.html"))
        self.time += 1
        self.cards.newest_for("/a.html")
        self.assertEqual(self.cards.newest_for("/a.html"), second.id)
        third, _ = self.make("/a.html")
        self.assertEqual(self.cards.newest_for("/a.html"), third.id)
        self.assertNotEqual(first.id, third.id)

    # cleaning up

    def test_a_snapshot_goes_after_30_days_and_the_card_stays(self) -> None:
        old, old_file = self.make()
        self.time += DAY
        new, new_file = self.make()
        self.time += 29 * DAY + 1
        self.assertEqual(self.cards.clean_up(), 1)
        self.assertFalse(old_file.exists())
        self.assertTrue(new_file.exists())
        self.assertEqual(self.cards.get(old.id), old)
        self.assertIsNone(self.cards.snapshot(old))

    def test_the_oldest_go_first_when_there_are_too_many(self) -> None:
        limit, module.MAX_TOTAL_BYTES = module.MAX_TOTAL_BYTES, 250
        try:
            files = []
            for _ in range(4):
                files.append(self.make(data=b"x" * 100)[1])
                self.time += 1
            self.assertEqual(self.cards.clean_up(), 2)
            self.assertEqual([file.exists() for file in files], [False, False, True, True])
        finally:
            module.MAX_TOTAL_BYTES = limit
        self.assertEqual(module.MAX_TOTAL_BYTES, 200 * 1024 * 1024)

    def test_cleaning_up_never_leaves_the_folder(self) -> None:
        cards = self.folder / "data/cards"
        # Another cards folder, whole, that links lead to.
        elsewhere = Cards(self.folder / "other", now=lambda: self.time)
        _, precious = elsewhere.make(path=Path("/keep.html"), kind="file", title="Keep", chat=None, page=OnePage(b"x", 0))
        card, file = self.make()
        # The snapshot became a link, a card's folder is one, and so is an unfinished one.
        file.unlink()
        file.symlink_to(precious)
        (cards / precious.parent.name).symlink_to(precious.parent)
        (cards / f"new-{'a' * 32}").symlink_to(precious.parent)
        (cards / "something-else").mkdir()
        self.page("data/cards/something-else/keep.html")
        self.time += 365 * DAY
        self.assertEqual(self.cards.clean_up(), 0)
        self.assertTrue(precious.exists())
        self.assertTrue((cards / "something-else/keep.html").exists())
        self.assertIsNone(self.cards.snapshot(card))

    def test_a_cards_folder_that_is_a_link_is_not_used(self) -> None:
        elsewhere = self.folder / "elsewhere"
        elsewhere.mkdir()
        (self.folder / "data").mkdir()
        (self.folder / "data/cards").symlink_to(elsewhere)
        with self.assertRaises(OSError):
            self.make()
        self.assertEqual(self.cards.clean_up(), 0)
        self.assertEqual(list(elsewhere.iterdir()), [])

    def test_what_a_crash_left_goes_after_an_hour(self) -> None:
        self.make()
        left = self.folder / f"data/cards/new-{'c' * 32}"
        left.mkdir()
        os.utime(left, (self.time, self.time))
        self.time += 60
        self.cards.clean_up()
        self.assertTrue(left.exists())
        self.time += 60 * 60
        self.cards.clean_up()
        self.assertFalse(left.exists())


if __name__ == "__main__":
    unittest.main()
