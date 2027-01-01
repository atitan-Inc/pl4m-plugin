"""The routes for the window, under `/api/plugins/pl4m/`.

Thin on purpose: check what came in, and call the runtime. A route takes a card's id, never
a path. They are ordinary functions, not `async`, so Hermes runs each on a thread of its own
and a page that takes a minute to open holds nothing up.

This file is also where Hermes is asked for folders that its plugin kit has no call for.
Hermes loads it by itself and allows more imports here than in the rest of the plugin.
"""

from __future__ import annotations

import os
import re
import sys
from pathlib import Path
from types import ModuleType
from typing import Any

from fastapi import APIRouter, HTTPException
from hermes_sdk.services import DashboardServices

MEETING = "pl4m_hermes_meeting"  # As in hermes/meeting.py.

CARD = re.compile(r"c_[0-9a-f]{32}")
PAGE = re.compile(r"p_[0-9a-f]{16}")
WINDOW = re.compile(r"w_[0-9a-f]{32}")
HOLDER = re.compile(r"h_[0-9a-f]{32}")


def hermes_folders(profile_home: Path) -> tuple[Path, tuple[Path, ...]]:
    """Hermes' root, and the folders in it that agents work in."""
    from hermes_constants import get_default_hermes_root, get_scratch_dir

    try:
        from hermes_cli.kanban_db import workspaces_root
        from hermes_cli.kanban_db_boards import list_boards

        boards = [workspaces_root(board["slug"]) for board in list_boards()]
    except Exception:  # noqa: BLE001 -- not a documented call, so it can move. Then the boards' pages are refused.
        boards = []
    return get_default_hermes_root(home=profile_home), (get_scratch_dir(profile_home, prune=False), *boards)


def _checked(value: Any, shape: re.Pattern[str]) -> str:
    if not isinstance(value, str) or not shape.fullmatch(value):
        raise HTTPException(status_code=400, detail="This isn't an id.")
    return value


class Backend:
    def build_router(self, dash: DashboardServices) -> APIRouter:
        router = APIRouter()
        meeting = sys.modules.setdefault(MEETING, ModuleType(MEETING)).__dict__
        meeting["folders"] = hermes_folders

        def runtime() -> Any:
            """The tool's own runtime, for the profile of this request."""
            found = meeting.get("runtimes", {}).get(os.path.realpath(dash.services.profile_home))
            if found is None:
                raise HTTPException(status_code=503, detail="The Platform plugin is starting.")
            return found

        @router.get("/status")
        def status() -> dict[str, Any]:
            return runtime().status()

        @router.post("/check-again")
        def check_again() -> dict[str, Any]:
            return runtime().status(again=True)

        @router.post("/windows/{window}/probe")
        def probe(window: str) -> dict[str, Any]:
            return runtime().start_probe(_checked(window, WINDOW))

        @router.post("/windows/{window}/probe/{page}")
        def settle(window: str, page: str) -> dict[str, Any]:
            return runtime().settle_probe(_checked(window, WINDOW), _checked(page, PAGE))

        @router.get("/cards/{card}")
        def card(card: str) -> dict[str, Any]:
            return runtime().card(_checked(card, CARD))

        @router.post("/cards/{card}/open")
        def open_card(card: str, body: dict[str, Any]) -> dict[str, Any]:
            ids = _checked(card, CARD), _checked(body.get("window"), WINDOW), _checked(body.get("holder"), HOLDER)
            return runtime().open(*ids, elsewhere=body.get("elsewhere") is True)

        @router.post("/pages/{page}/here")
        def here(page: str, body: dict[str, Any]) -> dict[str, Any]:
            return runtime().here(_checked(page, PAGE), _checked(body.get("holder"), HOLDER))

        @router.post("/pages/{page}/release")
        def release(page: str, body: dict[str, Any]) -> dict[str, Any]:
            return runtime().release(_checked(page, PAGE), _checked(body.get("holder"), HOLDER))

        @router.post("/pages/{page}/browser")
        def browser(page: str, body: dict[str, Any]) -> dict[str, Any]:
            return runtime().browser_address(_checked(page, PAGE), _checked(body.get("window"), WINDOW))

        return router


dashboard_backend = Backend()
