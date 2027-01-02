"""Which pages are open in the viewer, and who shows them.

The viewer doesn't count, so closing is ours. A card or a panel that shows a page is a
holder: it says so every minute. A page that nobody has claimed for three minutes is
closed. A panel that closes lets go at once.

`turn` is held while a page is opened and noted, and while it is decided and closed. Without
it, a page that one window has just been given could be closed for another that left.
"""

from __future__ import annotations

import threading
import time
from collections.abc import Callable
from dataclasses import dataclass, field

UNCLAIMED_SECONDS = 180.0
# A browser tab can't say that it is still there.
BROWSER_SECONDS = 12 * 60 * 60.0
BROWSER = "browser"


@dataclass
class _Open:
    last: float
    """When somebody claimed it last, or when it was opened."""
    holders: dict[str, float] = field(default_factory=dict)
    """Each holder, and until when its claim counts."""


class OpenPages:
    def __init__(self, close: Callable[[str], None], now: Callable[[], float] = time.monotonic) -> None:
        self._close = close
        self._now = now
        self.turn = threading.RLock()
        self._lock = threading.Lock()
        self._pages: dict[str, _Open] = {}

    def opened(self, page: str, holder: str | None = None) -> None:
        """The viewer serves this page. Without a holder it has three minutes to get one."""
        with self._lock:
            self._pages.setdefault(page, _Open(self._now()))
            self._claim(page, holder)

    def claim(self, page: str, holder: str) -> bool:
        """The holder still shows the page. `False` when it was closed meanwhile: open it again."""
        with self._lock:
            if page not in self._pages:
                return False
            self._claim(page, holder)
            return True

    def _claim(self, page: str, holder: str | None) -> None:
        now = self._now()
        self._pages[page].last = now
        if holder is not None:
            self._pages[page].holders[holder] = now + (BROWSER_SECONDS if holder == BROWSER else UNCLAIMED_SECONDS)

    def release(self, page: str, holder: str) -> None:
        """The holder is gone. The last one closes the page."""
        with self.turn:
            with self._lock:
                found = self._pages.get(page)
                if found is None or found.holders.pop(holder, None) is None or found.holders:
                    return
                del self._pages[page]
            self._close(page)

    def sweep(self) -> int:
        """Closes what nobody claims. Returns how many pages are still open."""
        with self.turn:
            with self._lock:
                now = self._now()
                stale = []
                for page, found in self._pages.items():
                    found.holders = {holder: until for holder, until in found.holders.items() if until > now}
                    if not found.holders and now - found.last >= UNCLAIMED_SECONDS:
                        stale.append(page)
                for page in stale:
                    del self._pages[page]
                left = len(self._pages)
            for page in stale:
                self._close(page)
        return left

    def lost(self, page: str) -> None:
        """The viewer doesn't have it any more."""
        with self._lock:
            self._pages.pop(page, None)

    def forget(self) -> None:
        """The viewer is gone, and its pages with it."""
        with self._lock:
            self._pages.clear()
