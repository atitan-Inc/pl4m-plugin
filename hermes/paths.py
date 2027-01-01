"""Which files `pl4m_show_page` may show.

The path comes from the agent, so it is a claim. `judge` resolves it, links
included, and answers with the real path or with the reason it may not be shown.
It asks Hermes nothing: the folders are passed in (`folders.py` finds them).

Folders are compared by identity (device and inode), not by text. On a Mac
`~/.hermes` and `~/.HERMES` are one folder with two spellings.
"""

from __future__ import annotations

import os
import stat
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

PAGE_SUFFIXES = (".html", ".htm")
SOURCE_SUFFIXES = (".jsx", ".tsx")
ENTRY = "index.html"
# The one folder with a dot that agents work in: git worktrees.
ALLOWED_DOT_FOLDER = ".worktrees"


@dataclass(frozen=True)
class Places:
    """Where a page may be, and where not.

    `homes` are Hermes' root and every profile's folder: refused. `open` are the
    folders in there that agents work in: the scratch folder and the kanban
    boards' workspaces.
    """

    user_home: Path
    chat: Path | None
    temps: tuple[Path, ...]
    homes: tuple[Path, ...]
    open: tuple[Path, ...]


@dataclass(frozen=True)
class Page:
    """A path that may be shown, without links. `entry` is the file it starts with: a folder's index.html."""

    path: Path
    kind: str  # "file" or "folder"
    entry: Path


class Refused(Exception):
    """The page may not be shown. `code` is for the screen, the message is for the agent."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


def judge(given: str, places: Places, check_read: Callable[[Path], str | None]) -> Page:
    """The real page behind `given`, or `Refused`."""
    real = _resolve(given, places)
    _check_place(real, places)
    if reason := check_read(real):
        raise Refused("REFUSED", f"Hermes doesn't allow reading this file: {reason}")
    page = _as_page(real)
    if page.kind == "folder":
        _check_folder(real, places)
        if reason := check_read(page.entry):
            raise Refused("REFUSED", f"Hermes doesn't allow reading this folder's index.html: {reason}")
    return page


def _resolve(given: str, places: Places) -> Path:
    if not isinstance(given, str) or not given.strip() or "\0" in given:
        raise Refused("NOT_FOUND", "Give the path of an .html file, or of a folder with an index.html.")
    text = given
    if text == "~" or text.startswith("~/"):
        text = str(places.user_home) + text[1:]
    path = Path(text)
    if not path.is_absolute():
        if places.chat is None:
            raise Refused("NOT_FOUND", "Give the whole path, from the top of the disk.")
        path = places.chat / path
    try:
        return Path(os.path.realpath(path))
    except (OSError, ValueError) as error:
        raise Refused("NOT_FOUND", "This path can't be read.") from error


def _check_place(real: Path, places: Places) -> None:
    """Raises unless `real` is somewhere a page may be. Says nothing about whether it exists."""
    homes = [folder for folder in places.homes if _identity(folder)]
    for folder in places.open:
        # A folder that holds Hermes' home would open all of it.
        if any(is_within(home, folder) for home in homes):
            continue
        below = below_folder(real, folder)
        if below:
            _check_dots(below)
            return
    if any(is_within(real, home) for home in homes):
        raise Refused(
            "REFUSED",
            "This is in Hermes' own folder, where pages aren't shown from. "
            "Copy it to a folder outside Hermes' home first.",
        )
    _check_dots(real.parts[1:])
    allowed = [folder for folder in (places.user_home, places.chat, *places.temps) if folder is not None]
    # A whole disk, as an empty or wrong HOME gives it, allows nothing.
    if not any(is_within(real, folder) for folder in allowed if folder.is_absolute() and not _is_disk_root(folder)):
        raise Refused(
            "REFUSED",
            "Pages are shown from the home folder, this chat's folder and the temporary folder only. "
            "Copy it to one of those first.",
        )


def _check_dots(parts: tuple[str, ...]) -> None:
    for part in parts:
        if part.startswith(".") and part != ALLOWED_DOT_FOLDER:
            raise Refused(
                "REFUSED",
                "Pages in hidden folders, whose names start with a dot, aren't shown. Copy it to an ordinary folder first.",
            )


def _as_page(real: Path) -> Page:
    try:
        mode = real.stat().st_mode
    except (OSError, ValueError) as error:
        raise Refused("NOT_FOUND", "There is no file or folder at this path.") from error
    if stat.S_ISDIR(mode):
        entry = Path(os.path.realpath(real / ENTRY))
        if not entry.is_file():
            raise Refused("NOT_A_PAGE", "This folder has no index.html. Give the path of the .html file.")
        below = below_folder(entry, real)
        if not below:
            raise Refused("REFUSED", "This folder's index.html is a link to somewhere else. Give the path of the page itself.")
        _check_dots(below)
        return Page(real, "folder", entry)
    suffix = real.suffix.lower()
    if suffix in SOURCE_SUFFIXES:
        raise Refused(
            "NEEDS_BUILD",
            "A React page (.jsx) has to be published before it can be shown. An .html page can be shown right away.",
        )
    if not stat.S_ISREG(mode) or suffix not in PAGE_SUFFIXES:
        raise Refused("NOT_A_PAGE", "Only an .html file, or a folder with an index.html, can be shown.")
    return Page(real, "file", real)


def _check_folder(real: Path, places: Places) -> None:
    """A folder is served whole, so it may not be, or hold, anything that is refused by itself."""
    if _is_disk_root(real) or is_within(places.user_home, real):
        raise Refused("REFUSED", "A home folder, one that holds it, or a whole disk can't be shown. Give the folder of the page.")
    if any(is_within(home, real) for home in places.homes if _identity(home)):
        raise Refused("REFUSED", "This folder holds Hermes' own folder. Give the folder of the page.")


# --- folders by identity -----------------------------------------------------


def _identity(path: Path) -> tuple[int, int] | None:
    try:
        found = os.stat(path)
    except (OSError, ValueError):
        return None
    return found.st_dev, found.st_ino


def _is_disk_root(path: Path) -> bool:
    real = Path(os.path.realpath(path))
    return real == real.parent


def below_folder(path: Path, folder: Path) -> tuple[str, ...] | None:
    """The part of `path` below `folder`: `()` for the folder itself, `None` when it isn't in there.

    `path` is resolved already; its end may be missing. `folder` can be a link.
    """
    wanted = _identity(folder)
    if wanted is None:
        return None
    parts = path.parts
    for count, parent in enumerate((path, *path.parents)):
        if _identity(parent) == wanted:
            return parts[len(parts) - count :] if count else ()
    return None


def is_within(path: Path, folder: Path) -> bool:
    """Is `path` the folder, or in it?"""
    return below_folder(Path(os.path.realpath(path)), folder) is not None
