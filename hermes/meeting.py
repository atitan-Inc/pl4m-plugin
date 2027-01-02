"""Where the tool's half and the routes' half meet.

Hermes imports `__init__.py` and `dashboard/plugin_api.py` separately, so they don't share
objects by themselves. The one place both know is a plain module in `sys.modules`. In it are
a runtime for each profile's folder, which the routes use, and the routes' answer to where
Hermes keeps its folders, which the tool uses. `plugin_api.py` has the same names, because it
can't import this file.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path
from types import ModuleType

from .folders import HermesFolders
from .runtime import Runtime

NAME = "pl4m_hermes_meeting"


def _place() -> dict[str, object]:
    return sys.modules.setdefault(NAME, ModuleType(NAME)).__dict__


def _runtimes() -> dict[str, Runtime]:
    return _place().setdefault("runtimes", {})  # type: ignore[return-value]


def ask_hermes(profile_home: Path) -> HermesFolders | None:
    """Hermes' own answer, or `None` where the routes aren't loaded, as in a kanban worker."""
    ask = _place().get("folders")
    if not callable(ask):
        return None
    root, open_folders = ask(profile_home)
    return HermesFolders(root, open_folders)


def put(profile_home: Path, runtime: Runtime) -> None:
    _runtimes()[os.path.realpath(profile_home)] = runtime


def take_away(profile_home: Path, runtime: Runtime) -> None:
    """Only this one: after an update the new runtime may be there already."""
    key = os.path.realpath(profile_home)
    if _runtimes().get(key) is runtime:
        del _runtimes()[key]
