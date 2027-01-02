"""What the plugin can tell about one page by itself, without the command-line tool."""

from __future__ import annotations

import os
import re
import stat
import unicodedata
from dataclasses import dataclass
from html.parser import HTMLParser
from pathlib import Path

MAX_TITLE = 80
# A bigger page isn't copied, sent or searched. It can still be shown from its own place.
MAX_PAGE_BYTES = 20 * 1024 * 1024
# Where a <title> is looked for.
_HEAD_BYTES = 256 * 1024


class TooBig(Exception):
    """The file is over the limit."""


@dataclass(frozen=True)
class OnePage:
    data: bytes
    modified_ns: int


def read_page(path: Path, limit: int = MAX_PAGE_BYTES) -> OnePage:
    """The bytes of a regular file and its date, from one open descriptor.

    `path` is resolved already, so a link in it was put there since: refused, before and after the reading.
    """
    flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0) | getattr(os, "O_BINARY", 0)
    descriptor = os.open(path, flags)
    with os.fdopen(descriptor, "rb") as file:
        found = os.fstat(file.fileno())
        if not stat.S_ISREG(found.st_mode):
            raise OSError("not a regular file")
        data = file.read(limit + 1)
        if len(data) > limit:
            raise TooBig
        now = os.stat(path)
        # A folder on the way that became a link in between gives the bytes of a file that no rule ever saw.
        if os.path.realpath(path) != str(path) or (now.st_dev, now.st_ino) != (found.st_dev, found.st_ino):
            raise OSError("the file was swapped while it was read")
        return OnePage(data, found.st_mtime_ns)


def one_line(text: str, limit: int = MAX_TITLE) -> str:
    """Somebody else's text as one short line, without the characters that reorder or hide text."""
    kept = "".join(" " if c.isspace() else c for c in text if c.isspace() or unicodedata.category(c) not in ("Cc", "Cf", "Cs", "Co", "Cn"))
    line = " ".join(kept.split())
    return line if len(line) <= limit else line[: limit - 1].rstrip() + "…"


def title_of(data: bytes, path: Path) -> str:
    """The page's own <title>, or the name of its file or folder."""
    reader = _Title()
    try:
        reader.feed(data[:_HEAD_BYTES].decode("utf-8", "replace"))
    except Exception:  # noqa: BLE001 -- a page can hold anything. Its name does then.
        pass
    name = path.parent.name if path.name.lower() in ("index.html", "index.htm") else path.stem
    return one_line("".join(reader.found)) or one_line(name) or "Page"


class _Title(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.found: list[str] = []
        self._in_title = False
        self._done = False

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        self._in_title = tag == "title" and not self._done

    def handle_endtag(self, tag: str) -> None:
        if tag == "title" and self._in_title:
            self._in_title, self._done = False, True

    def handle_data(self, data: str) -> None:
        if self._in_title:
            self.found.append(data)


# --- does it need other files? -------------------------------------------------

_SOURCES = {
    "img": ("src", "srcset"),
    "script": ("src",),
    "source": ("src", "srcset"),
    "video": ("src", "poster"),
    "audio": ("src",),
    "track": ("src",),
    "iframe": ("src",),
    "embed": ("src",),
    "object": ("data",),
    "input": ("src",),
    "image": ("href", "xlink:href"),
}
_LINKS = {"stylesheet", "icon", "preload", "modulepreload", "manifest"}
_CSS_FILE = re.compile(r"""(?:url\(\s*["']?|@import\s+["'])([^"')\s]+)""", re.IGNORECASE)
# A bare name in an import is a package, and in a `fetch` a file beside the page.
_JS_FILE = re.compile(r"""(?:\bfrom\s{0,20}|\bimport\s{0,20}\(?\s{0,20})["'](\.{0,2}/[^"']{1,500})["']""")
_JS_FETCH = re.compile(r"""\bfetch\(\s{0,20}["']([^"']{1,500})["']""")
_ELSEWHERE = re.compile(r"(?:[a-z][a-z0-9+.-]*:|//|#)", re.IGNORECASE)


def needs_other_files(data: bytes) -> bool:
    """Does the page name a file beside it? A file sent by itself to a chat would then arrive broken."""
    reader = _Files()
    try:
        reader.feed(data.decode("utf-8", "replace"))
    except Exception:  # noqa: BLE001 -- a page can hold anything. What was found so far counts.
        pass
    return reader.found


class _Files(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.found = False
        self._inside = ""

    def _look(self, address: str | None) -> None:
        address = (address or "").strip()
        if address and not _ELSEWHERE.match(address):
            self.found = True

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        self._inside = tag
        given = dict(attrs)
        for name in _SOURCES.get(tag, ()):
            value = given.get(name)
            if name == "srcset":
                for one in (value or "").split(", "):
                    self._look(one.strip().split(" ")[0])
            else:
                self._look(value)
        if tag == "link" and _LINKS & set((given.get("rel") or "").lower().split()):
            self._look(given.get("href"))
        self._css(given.get("style") or "")

    def handle_startendtag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        self.handle_starttag(tag, attrs)
        self._inside = ""

    def handle_endtag(self, tag: str) -> None:
        self._inside = ""

    def handle_data(self, data: str) -> None:
        if self._inside == "style":
            self._css(data)
        elif self._inside == "script":
            self.found = self.found or _JS_FILE.search(data) is not None
            for address in _JS_FETCH.findall(data):
                self._look(address)

    def _css(self, text: str) -> None:
        for address in _CSS_FILE.findall(text):
            self._look(address)


# --- does it save data? ----------------------------------------------------------

# The names of what doesn't work in a frame without an origin. The command-line tool looks for
# more spellings. This is for a page that is shown without it.
_SAVES = re.compile(
    r"\b(?:localStorage|sessionStorage|indexedDB|cookieStore|caches|Worker|SharedWorker|serviceWorker"
    r"|document\s{0,20}\.\s{0,20}cookie|claude\s{0,20}\.\s{0,20}use|window\s{0,20}\.\s{0,20}storage)\b",
    re.ASCII,
)


def saves_data(data: bytes) -> bool:
    return _SAVES.search(data.decode("latin-1").replace("\0", "")) is not None
