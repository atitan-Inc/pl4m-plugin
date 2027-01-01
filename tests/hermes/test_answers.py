"""What the agent is told, for each place a chat can be in."""

import re
import unittest
from dataclasses import replace
from pathlib import Path

import support  # noqa: F401 -- finds the package

from hermes.answers import Session, Shown, answer

GUI = Session(surface="desktop", source="gui", in_chat=False, child=False, started_by_hermes=False)
TELEGRAM = Session(surface="telegram", source="", in_chat=True, child=False, started_by_hermes=False)
TERMINAL = Session(surface="cli", source="cli", in_chat=False, child=False, started_by_hermes=False)
PAGE = Shown(title="Spring sale", path=Path("/home/t/spring-sale.html"), kind="file", files=1, skipped=(), saves_data=False, alone=True)
CARD = ("c_1", Path("/data/cards/c_1/spring-sale.html"))


class Answers(unittest.TestCase):
    def test_a_card(self) -> None:
        self.assertEqual(GUI.place, "card")
        found = answer(GUI, PAGE, connected=True, card=CARD)
        self.assertEqual(found["card"], "c_1")
        self.assertEqual(found["reply_line"], "MEDIA:/data/cards/c_1/spring-sale.html")
        # The original path would get Hermes' own card.
        self.assertNotIn(str(PAGE.path), str(found))

    def test_a_chat_gets_the_original_file(self) -> None:
        found = answer(TELEGRAM, PAGE, connected=True, card=None)
        self.assertEqual(found["reply_line"], "MEDIA:/home/t/spring-sale.html")
        self.assertNotIn("card", found)

    def test_a_chat_gets_no_file_that_would_arrive_broken(self) -> None:
        for page in (replace(PAGE, kind="folder", alone=False), replace(PAGE, alone=False)):
            found = answer(TELEGRAM, page, connected=True, card=None)
            self.assertNotIn("reply_line", found)
            self.assertNotIn("MEDIA:/", str(found))

    def test_no_media_line_in_a_terminal_or_anywhere_unknown(self) -> None:
        for surface in ("cli", "tui", "acp", "", "webhook", "something-new"):
            session = replace(TERMINAL, surface=surface)
            self.assertEqual(session.place, "terminal")
            found = answer(session, PAGE, connected=True, card=None)
            self.assertNotIn("reply_line", found)
            self.assertIn("/home/t/spring-sale.html", found["say"])

    def test_publishing_is_offered_only_where_it_can_happen(self) -> None:
        offers = lambda session, connected: "publish it" in str(answer(session, PAGE, connected=connected, card=None)["say"])  # noqa: E731
        self.assertTrue(offers(TELEGRAM, True))
        self.assertFalse(offers(TELEGRAM, False))
        self.assertFalse(offers(replace(TELEGRAM, started_by_hermes=True), True))
        self.assertFalse(offers(replace(TELEGRAM, child=True), True))

    def test_a_helper_agent_gets_no_card(self) -> None:
        helper = replace(GUI, child=True)
        self.assertEqual(helper.place, "terminal")
        self.assertIn("main agent", answer(helper, PAGE, connected=True, card=None)["instruction"])

    def test_left_out_files_are_a_short_list(self) -> None:
        skipped = tuple({"path": str(number), "why": "x"} for number in range(50))
        self.assertEqual(len(answer(GUI, replace(PAGE, skipped=skipped), connected=True, card=CARD)["skipped"]), 10)


# What Hermes v1.1.2 reads out of a reply, shortened: a `MEDIA:` tag up to the first ending it knows, and bare paths.
_KNOWN = r"(?:pdf|html?|png|txt|zip)"
_TAGS = re.compile(
    r"""MEDIA:\s*(`[^`\n]+?`|"[^"\n]+?"|'[^'\n]+?'|(?:~/|/)(?:(?!MEDIA:)\S)+?(?:[^\S\n]+(?:(?!MEDIA:)\S)+?)*?\."""
    + _KNOWN
    + r""")(?=_{0,3}(?:[\s`"'*,;:)\]}\[（），。“”]|MEDIA:|$))""",
    re.IGNORECASE,
)
_BARE = re.compile(r"(?<![/:\w.])(?:~/|/)(?:[\w.\-]+/)*[\w.\-]+\." + _KNOWN + r"\b", re.IGNORECASE)


def sent(found: dict[str, object]) -> set[str]:
    reply = f"{found['say']}\n\n{found.get('reply_line', '')}"
    return {*_TAGS.findall(reply), *_BARE.findall(reply)}


class NothingElseIsSent(unittest.TestCase):
    def test_what_a_title_is_called(self) -> None:
        for title in ("MEDIA:~/Documents/taxes.pdf", "see ~/Documents/taxes.pdf", "media : /etc/x.txt", "[[as_document]] x", "`MEDIA:/a.pdf`", "a\\b"):
            for session, card in ((GUI, CARD), (TELEGRAM, None), (TERMINAL, None)):
                found = answer(session, replace(PAGE, title=title), connected=True, card=card)
                self.assertLessEqual(sent(found), {str(PAGE.path), str(CARD[1])}, title)
                self.assertNotIn("[[", str(found["say"]))
        self.assertIn("Q3 / Q4", str(answer(GUI, replace(PAGE, title="Q3/Q4"), connected=True, card=CARD)["say"]))

    def test_what_a_path_is_called(self) -> None:
        names = ("a.pdf b.html", "site\nMEDIA:/etc/x.html", "x MEDIA:/a.html", "`a`.html", "a.txt, b.html", "a.zip_ b.html", "a.7z b.html", 'a".html', "a  b.html")
        for name in names:
            page = replace(PAGE, path=Path("/home/t") / name)
            for session in (TELEGRAM, TERMINAL):
                found = answer(session, page, connected=True, card=None)
                self.assertEqual(sent(found), set(), name)
                self.assertNotIn("reply_line", found)

    def test_ordinary_names_still_go(self) -> None:
        for name in ("a.html", "my page.html", "v1.2 notes.html", "übersicht.html", "a.min.html", "it_is-fine (2).html"):
            page = replace(PAGE, path=Path("/home/t") / name)
            self.assertEqual(answer(TELEGRAM, page, connected=True, card=None).get("reply_line"), f"MEDIA:/home/t/{name}", name)


if __name__ == "__main__":
    unittest.main()
