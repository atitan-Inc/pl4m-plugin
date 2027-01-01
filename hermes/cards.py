"""The cards on disk: one folder for each time a page was shown.

    cards/<id>/card.json          what the card is about: the real path, the title, when
    cards/<id>/<name>.html        the snapshot: the page as it was then

The window sends a card's id, never a path. Snapshots are cleaned up, the small
`card.json` stays, so an old card still opens the real file.
"""

from __future__ import annotations

import json
import os
import re
import secrets
import shutil
import stat
import threading
import time
from collections.abc import Callable
from dataclasses import asdict, dataclass
from pathlib import Path

from .pages import OnePage

CARD_ID = re.compile(r"c_[0-9a-f]{32}")
CARD_FILE = "card.json"
MAX_AGE_SECONDS = 30 * 24 * 60 * 60
MAX_TOTAL_BYTES = 200 * 1024 * 1024
# A folder that was being written when Hermes stopped. Nobody writes one for an hour.
_UNFINISHED_SECONDS = 60 * 60
_UNFINISHED = re.compile(r"new-[0-9a-f]{32}")
_MAX_CARD_BYTES = 64 * 1024
_LATEST = 1e11
_TOO_BIG_PAGE = b"<!doctype html>\n<title>Page preview</title>\n<p>This page is too big for a copy. Open it from its own folder.</p>\n"


@dataclass(frozen=True)
class Card:
    id: str
    path: str
    kind: str
    title: str
    made: float
    chat: str | None
    """The chat's folder then: the page may be shown from there."""
    snapshot: str | None
    """The snapshot's file name. `None` when the page was too big to copy."""


class Cards:
    def __init__(self, folder: Path, now: Callable[[], float] = time.time) -> None:
        self._folder = folder
        self._now = now
        self._lock = threading.Lock()
        self._known: dict[str, Card | None] = {}

    # --- writing ---------------------------------------------------------------

    def make(self, *, path: Path, kind: str, title: str, chat: str | None, page: OnePage | None) -> tuple[Card, Path]:
        """A new card, and the file that its `MEDIA:` line names. `page` is `None` when it is too big to copy."""
        self._ready()
        code = secrets.token_hex(16)
        name = f"{_plain_name(path)}.html"
        card = Card(f"c_{code}", str(path), kind, title, self._now(), chat, name if page else None)
        # Under another name until it is whole, so that nobody finds half a card.
        unfinished = self._folder / f"new-{code}"
        unfinished.mkdir(mode=0o700)
        try:
            _write(unfinished / name, page.data if page else _TOO_BIG_PAGE)
            if page:
                # An old page stays old: Hermes' strict delivery looks at the date.
                os.utime(unfinished / name, ns=(page.modified_ns, page.modified_ns))
            _write(unfinished / CARD_FILE, json.dumps(asdict(card), ensure_ascii=False).encode())
            final = self._folder / card.id
            unfinished.rename(final)
        except BaseException:
            shutil.rmtree(unfinished, ignore_errors=True)
            raise
        return card, final / name

    def _ready(self) -> None:
        self._folder.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        try:
            self._folder.mkdir(mode=0o700)
        except FileExistsError:
            pass
        if not self._is_ours():
            raise OSError("the cards folder is a link or not a folder")
        os.chmod(self._folder, 0o700)

    def _is_ours(self) -> bool:
        return _is_folder(self._folder)

    # --- reading ---------------------------------------------------------------

    def get(self, card_id: object) -> Card | None:
        """The card, or `None` when the id isn't one, or its folder is gone or broken."""
        if not isinstance(card_id, str) or not CARD_ID.fullmatch(card_id) or not self._is_ours():
            return None
        folder = self._folder / card_id
        if not _is_folder(folder):
            return None
        return _read_card(folder)

    def snapshot(self, card: Card) -> Path | None:
        """The snapshot's file while it is there."""
        if card.snapshot is None:
            return None
        file = self._folder / card.id / card.snapshot
        try:
            return file if stat.S_ISREG(file.lstat().st_mode) else None
        except OSError:
            return None

    def newest_for(self, path: str) -> str | None:
        """The id of the last card for this page."""
        same = [(card.made, card.id) for card in self._all() if card.path == path]
        return max(same)[1] if same else None

    def _all(self) -> list[Card]:
        """Every card there is now. Another Hermes process may have made some. A card never changes, so each
        is read once."""
        with self._lock:
            folders = self._folders(CARD_ID)
            self._known = {one.name: self._known[one.name] if one.name in self._known else _read_card(one) for one in folders}
            return [card for card in self._known.values() if card is not None]

    def _folders(self, name: re.Pattern[str]) -> list[Path]:
        if not self._is_ours():
            return []
        try:
            with os.scandir(self._folder) as entries:
                return [Path(one.path) for one in entries if name.fullmatch(one.name) and one.is_dir(follow_symlinks=False)]
        except OSError:
            return []

    # --- cleaning up -------------------------------------------------------------

    def clean_up(self) -> int:
        """Deletes snapshots after 30 days, and the oldest while all of them pass 200 MB. Returns how many.

        Only files that a card names, in folders with a card's name, are deleted. Links are never followed:
        a link is not a snapshot, and deleting a name never touches what it points at.
        """
        kept: list[tuple[float, int, Path]] = []
        deleted = 0
        for card in self._all():
            file = self.snapshot(card)
            if file is None:
                continue
            if self._now() - card.made > MAX_AGE_SECONDS:
                deleted += _delete(file)
                continue
            try:
                kept.append((card.made, file.lstat().st_size, file))
            except OSError:
                continue  # Gone in between.
        total = sum(size for _, size, _ in kept)
        for _, size, file in sorted(kept):
            if total <= MAX_TOTAL_BYTES:
                break
            deleted += _delete(file)
            total -= size
        for folder in self._folders(_UNFINISHED):
            try:
                old = self._now() - folder.lstat().st_mtime > _UNFINISHED_SECONDS
            except OSError:
                continue
            if old:
                shutil.rmtree(folder, ignore_errors=True)
        return deleted


def _is_folder(path: Path) -> bool:
    """A real folder, not a link to one."""
    try:
        return stat.S_ISDIR(path.lstat().st_mode)
    except OSError:
        return False


def _delete(file: Path) -> int:
    try:
        file.unlink()
    except OSError:
        return 0
    return 1


def _write(file: Path, data: bytes) -> None:
    descriptor = os.open(file, os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_BINARY", 0), 0o600)
    with os.fdopen(descriptor, "wb") as out:
        out.write(data)


def _read_card(folder: Path) -> Card | None:
    file = folder / CARD_FILE
    try:
        if not stat.S_ISREG(file.lstat().st_mode) or file.lstat().st_size > _MAX_CARD_BYTES:
            return None
        found = json.loads(file.read_bytes())
        card = Card(**{name: found[name] for name in Card.__dataclass_fields__})
    except (OSError, ValueError, KeyError, TypeError, RecursionError):
        return None
    texts = (card.path, card.kind, card.title)
    # A number that is a time. Not NaN, which is no number to compare with, and nothing that JSON can't send on.
    dated = isinstance(card.made, (int, float)) and not isinstance(card.made, bool) and 0 <= card.made < _LATEST
    whole = dated and all(_is_text(text) for text in texts)
    optional = all(text is None or _is_text(text) for text in (card.chat, card.snapshot))
    # The name is joined to a path and deleted: nothing but a name that `make` gives.
    named = card.snapshot is None or (isinstance(card.snapshot, str) and re.fullmatch(r"[A-Za-z0-9_-]{1,60}\.html", card.snapshot))
    return card if whole and optional and named and card.id == folder.name else None


def _is_text(value: object) -> bool:
    """A lone surrogate is a string that nothing can send on."""
    try:
        return isinstance(value, str) and value.encode() is not None
    except UnicodeEncodeError:
        return False


def _plain_name(path: Path) -> str:
    """A file name without spaces or signs: a `MEDIA:` line ends at some of them."""
    name = path.stem if path.suffix else path.name
    return re.sub(r"[^A-Za-z0-9_-]+", "-", name).strip("-_")[:60] or "page"
