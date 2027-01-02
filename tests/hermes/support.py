"""What the tests share: the package's path, folders to work in, and the programs they start."""

from __future__ import annotations

import os
import sys
import tempfile
import threading
import unittest
from collections.abc import Callable
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

FAKE = Path(__file__).with_name("fake_viewer.py")
# A real command-line tool. `PL4M_CLI=/path/to/pl4m` runs the tests of the protocol against it.
REAL = os.environ.get("PL4M_CLI")
# For what should never happen. Nothing waits this long unless it is broken.
LONG = 60.0


def fake(mode: str = "ok") -> list[str]:
    return [sys.executable, str(FAKE), mode, "preview", "--stdio"]


class TempCase(unittest.TestCase):
    """`self.folder` is an empty folder without links in its path."""

    def setUp(self) -> None:
        held = tempfile.TemporaryDirectory()
        self.addCleanup(held.cleanup)
        self.folder = Path(os.path.realpath(held.name))

    def page(self, name: str, text: str = "<title>One</title>") -> Path:
        file = self.folder / name
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(text, encoding="utf-8")
        return file


class Events:
    """Collects calls from other threads, and waits for one."""

    def __init__(self) -> None:
        self.seen: list[tuple] = []
        self._new = threading.Condition()

    def __call__(self, *event: object) -> None:
        with self._new:
            self.seen.append(event)
            self._new.notify_all()

    def wait_for(self, wanted: Callable[[list[tuple]], bool]) -> None:
        with self._new:
            if not self._new.wait_for(lambda: wanted(self.seen), LONG):
                raise AssertionError(f"never happened; seen: {self.seen}")


def gone(pid: int) -> bool:
    """Has this process ended? A child of ours was waited for already."""
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return True
    return False
