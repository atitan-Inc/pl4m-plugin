"""Where Hermes keeps things, as `paths.Places`.

The kit tells the profile's home and the chat's folder. It has no call for the
scratch folder or for the kanban boards. `dashboard/plugin_api.py`, the one file
that may import more of Hermes than the kit, asks for those and leaves the answer
in `meeting.py`. It isn't loaded in a kanban worker. There Hermes'
own environment names the worker's board, and the folder for temporary files.
"""

from __future__ import annotations

import os
import sys
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from pathlib import Path

from .paths import Places, below_folder

BOARD_VARIABLE = "HERMES_KANBAN_WORKSPACES_ROOT"
# macOS: the folder for temporary files of this user. Python has no name for it.
_DARWIN_USER_TEMP_DIR = 65537


@dataclass(frozen=True)
class HermesFolders:
    """What Hermes itself answered."""

    root: Path
    open: tuple[Path, ...]


def root_of(profile_home: Path) -> Path:
    """The folder that holds every profile: a named profile is `<root>/profiles/<name>`."""
    return profile_home.parent.parent if profile_home.parent.name.casefold() == "profiles" else profile_home


def find_places(
    profile_home: Path,
    chat: str | None,
    ask_hermes: Callable[[Path], HermesFolders | None],
    env: Mapping[str, str] = os.environ,
) -> Places:
    try:
        answer = ask_hermes(profile_home)
    except Exception:  # noqa: BLE001 -- an internal call of Hermes that moved. The rest still works.
        answer = None
    roots = {root_of(profile_home), root_of(Path(os.path.realpath(profile_home)))}
    if answer is not None:
        roots.add(answer.root)
    homes = [profile_home, *roots]
    for root in roots:
        homes += _children(root / "profiles")
    if root_of(profile_home) != profile_home:
        homes += _children(profile_home.parent)
    return Places(
        user_home=Path(os.path.expanduser("~")),
        chat=Path(chat) if chat and os.path.isabs(chat) else None,
        temps=system_temps(),
        homes=tuple(dict.fromkeys(homes)),
        open=(*(answer.open if answer is not None else ()), *_from_environment(profile_home, env)),
    )


def _from_environment(profile_home: Path, env: Mapping[str, str]) -> tuple[Path, ...]:
    found = []
    if board := env.get(BOARD_VARIABLE, "").strip():
        found.append(Path(board))
    # Hermes points TMPDIR at the scratch folder of the profile it runs for. Anywhere else it
    # is the person's own setting, and the ordinary rules decide.
    temp = env.get("TMPDIR", "").strip()
    if temp and below_folder(Path(os.path.realpath(temp)), profile_home / "cache"):
        found.append(Path(temp))
    return tuple(path for path in found if path.is_absolute())


def _children(folder: Path) -> list[Path]:
    try:
        return [child for child in folder.iterdir() if child.is_dir()]
    except OSError:
        return []


def system_temps() -> tuple[Path, ...]:
    """The system's folders for temporary files. Not `tempfile`: Hermes points that at its scratch folder."""
    found = []
    if sys.platform == "darwin":
        try:
            found.append(os.confstr(_DARWIN_USER_TEMP_DIR))
        except (OSError, ValueError):
            pass
    found.append(os.environ.get("TEMP") if sys.platform == "win32" else "/tmp")
    return tuple(Path(path) for path in found if path)
