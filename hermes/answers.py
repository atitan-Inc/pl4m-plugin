"""What the tool tells the agent, for each place a chat can be in."""

from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path

# `session.surface` of the Hermes apps that draw cards. The Webapp says `desktop` too.
CARD_SURFACES = ("desktop",)
LOCAL_SURFACES = ("cli", "tui", "acp")
# `session.source` of a chat that a person opened.
_PERSON = ("gui", "tui", "cli", "acp")
MAX_SKIPPED = 10

# Hermes reads the agent's reply for files to send: `MEDIA:` with a path, a bare path, and marks
# such as `[[as_document]]`. What a page or a folder is called must not become one of those.
_TAG = re.compile(r"media\s*:", re.IGNORECASE)
# An ending in the middle of a path, where Hermes may stop reading: `a.pdf b.html` would send `a.pdf`.
_ENDS_EARLY = re.compile(r"\.(?!\d+\b)\w{1,10}_{0,3}[\s\"'`*,;:)\]}\[()<>《》〈〉【】（）：，。；！？、\u201c\u201d\u2018\u2019]")
_ODD = re.compile(r"[\x00-\x1f\x7f-\x9f\u2028\u2029`\"'*<>|\\]")


def harmless(text: str) -> str:
    """A title for a sentence: still readable, and no file to Hermes."""
    text = _TAG.sub(lambda tag: tag.group().rstrip(":").rstrip() + " ", text)
    for sign, apart in (("[[", "[ ["), ("]]", "] ]"), ("`", "'"), ("/", " / "), ("\\", " \\ ")):
        text = text.replace(sign, apart)
    return " ".join(text.split())


def is_plain(path: Path) -> bool:
    """Will Hermes read exactly this path out of a reply, and nothing else?"""
    text = str(path)
    return not (_ODD.search(text) or _TAG.search(text) or "[[" in text or _ENDS_EARLY.search(text) or "  " in text or text != text.strip())


@dataclass(frozen=True)
class Session:
    """The facts of a call that decide the answer."""

    surface: str
    source: str
    in_chat: bool
    """A messaging chat, such as Telegram."""
    child: bool
    """A helper agent, whose answer goes to another agent and not to the screen."""
    started_by_hermes: bool
    """A scheduled job, a background review, or a turn that Hermes began."""

    @property
    def place(self) -> str:
        """`card`, `chat` or `terminal`. What isn't known is a terminal: text, and no file."""
        if self.in_chat:
            return "chat"
        return "card" if self.surface in CARD_SURFACES and not self.child else "terminal"

    @property
    def somebody_is_there(self) -> bool:
        return (self.in_chat or self.source in _PERSON) and not self.child and not self.started_by_hermes


@dataclass(frozen=True)
class Shown:
    """What is known about the page."""

    title: str
    path: Path
    kind: str
    files: int | None
    skipped: tuple[dict[str, str], ...]
    saves_data: bool
    alone: bool
    """One file that needs no other."""


def answer(session: Session, shown: Shown, *, connected: bool, card: tuple[str, Path] | None) -> dict[str, object]:
    """The tool's JSON. `card` is the card's id and the snapshot's path, where there is a card."""
    found: dict[str, object] = {"ok": True}
    if card is not None:
        found["card"] = card[0]
    if shown.files is not None:
        found["files"] = shown.files
    found["skipped"] = list(shown.skipped[:MAX_SKIPPED])
    found["saves_data"] = shown.saves_data
    made = f'The page "{harmless(shown.title)}" is ready.'
    if card is not None:
        found["reply_line"] = f"MEDIA:{card[1]}"
        found["say"] = f"{made} It is a file on this computer. Showing it published nothing."
        found["instruction"] = (
            "End your reply with reply_line on a line of its own, copied exactly. It becomes the card that shows the page. "
            "Don't write a MEDIA: line with the page's original path."
        )
        return found
    if session.place == "chat":
        # Hermes judges a file by where it is, so the original goes out, never a copy of ours.
        if not is_plain(shown.path):
            found["instruction"] = "The page's path has signs in it that Hermes can't send. Don't write a MEDIA: line for it."
        elif shown.alone:
            found["reply_line"] = f"MEDIA:{shown.path}"
            found["instruction"] = "End your reply with reply_line on a line of its own, copied exactly. It attaches the page."
        else:
            found["instruction"] = "This page needs its other files, so it can't be attached. Don't write a MEDIA: line for it."
        offer = ", or ask me to publish it" if connected and session.somebody_is_there else ""
        found["say"] = f"{made} Open it in Hermes on your computer{offer}."
        return found
    where = f"It is at {shown.path}." if is_plain(shown.path) else "It is a file on this computer."
    found["say"] = f"{made} {where} Showing it published nothing."
    found["instruction"] = (
        "You are a helper agent, so no card was made. Report the path. The main agent can call pl4m_show_page with it."
        if session.child
        else "There is no card here. Tell the person the path as plain text. Don't write a MEDIA: line."
    )
    return found
