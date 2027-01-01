"""Finds the `pl4m` command-line tool. We never install it.

A gateway that starts at login has a short PATH, so the usual folders for npm and
Homebrew are looked in too.
"""

from __future__ import annotations

import os
import shutil
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path

NAME = "pl4m"
INSTALL_COMMAND = "npm install -g @pl4m/cli"


@dataclass(frozen=True)
class Search:
    """`file` is the tool, or `None`. `where` says how it was found, or where we looked last."""

    file: Path | None
    where: str  # "setting", "path" or "usual"
    looked: tuple[str, ...]


def usual_folders(home: Path) -> tuple[Path, ...]:
    """Where `npm install -g` and the version managers put programs."""
    folders = [
        Path("/opt/homebrew/bin"),
        Path("/usr/local/bin"),
        home / ".npm-global/bin",
        home / ".npm-packages/bin",
        home / ".local/bin",
        home / ".volta/bin",
        home / "Library/pnpm",
        home / ".local/share/pnpm",
        home / ".bun/bin",
        home / ".asdf/shims",
        home / ".local/share/mise/shims",
        home / "AppData/Roaming/npm",
    ]
    versions = home / ".nvm/versions/node"
    try:
        found = sorted(versions.iterdir(), key=_version, reverse=True)
    except OSError:
        found = []
    return (*folders, *(version / "bin" for version in found))


def _version(folder: Path) -> tuple[int, ...]:
    return tuple(int(part) if part.isdigit() else 0 for part in folder.name.lstrip("v").split("."))


def find_cli(setting: object, env: Mapping[str, str], home: Path) -> Search:
    """First the path in the plugin's settings, then PATH, then the usual folders."""
    if isinstance(setting, str) and setting.strip():
        # Somebody chose this one. Another copy in its place would be a surprise.
        chosen = Path(os.path.expanduser(setting.strip()))
        works = chosen.is_absolute() and chosen.is_file() and os.access(chosen, os.X_OK)
        return Search(chosen if works else None, "setting", (str(chosen),))
    # A relative entry would mean the folder Hermes happens to run in.
    on_path = [one for one in env.get("PATH", "").split(os.pathsep) if os.path.isabs(one)]
    if found := shutil.which(NAME, path=os.pathsep.join(on_path)) if on_path else None:
        return Search(Path(found), "path", tuple(on_path))
    usual = [str(folder) for folder in usual_folders(home) if folder.is_dir()]
    if found := shutil.which(NAME, path=os.pathsep.join(usual)) if usual else None:
        return Search(Path(found), "usual", tuple(usual))
    return Search(None, "usual", tuple(dict.fromkeys((*on_path, *usual))))


def environment(cli: Path, env: Mapping[str, str], home: Path) -> dict[str, str]:
    """What the tool gets to see: little, and never a Platform key.

    Its folder comes first in PATH, because the tool is a script that looks for `node`
    there, and npm puts the two side by side.
    """
    keep = ("HOME", "USER", "LOGNAME", "LANG", "LC_ALL", "LC_CTYPE", "TMPDIR", "TEMP", "TMP", "SYSTEMROOT", "USERPROFILE", "APPDATA", "LOCALAPPDATA", "PATHEXT")
    small = {name: env[name] for name in keep if name in env}
    on_path = [one for one in env.get("PATH", "").split(os.pathsep) if os.path.isabs(one)]
    folders = (str(cli.parent), *on_path, *(str(folder) for folder in usual_folders(home) if folder.is_dir()))
    small["PATH"] = os.pathsep.join(dict.fromkeys(folders))
    return small
