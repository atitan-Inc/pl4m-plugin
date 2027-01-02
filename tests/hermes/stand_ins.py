"""Stand-ins for the two packages that only Hermes has: its plugin kit and FastAPI.

Only what `__init__.py` and `dashboard/plugin_api.py` use. Whether the kit really looks like
this is checked by `hermes plugins validate`, not here.
"""

from __future__ import annotations

import importlib.util
import sys
from dataclasses import dataclass, field
from types import ModuleType

from support import ROOT


class Plugin:
    def __init__(self) -> None:
        self.skills: dict[str, str] = {}
        self.tools: dict[str, object] = {}
        self.toolsets: list[str] = []
        self.start: object = None
        self.sections: dict[str, object] = {}

    def system_prompt_section(self, name: str, content: object) -> None:
        self.sections[name] = content

    def skill(self, name: str, path: str) -> None:
        self.skills[name] = path

    def setup(self, function: object) -> object:
        self.start = function
        return function

    def tool(self, toolset: str = "", **_: object) -> object:
        self.toolsets.append(toolset or "the plugin's name")
        return lambda function: self.tools.setdefault(function.__name__, function)


@dataclass(frozen=True)
class ToolError:
    message: str
    details: dict[str, str] = field(default_factory=dict)


class HTTPException(Exception):
    def __init__(self, status_code: int, detail: str) -> None:
        super().__init__(detail)
        self.status_code = status_code


class APIRouter:
    def __init__(self) -> None:
        self.routes: dict[tuple[str, str], object] = {}

    def _add(self, method: str, path: str) -> object:
        return lambda function: self.routes.setdefault((method, path), function)

    def get(self, path: str) -> object:
        return self._add("GET", path)

    def post(self, path: str) -> object:
        return self._add("POST", path)


def install() -> None:
    kit, services, fastapi = ModuleType("hermes_sdk"), ModuleType("hermes_sdk.services"), ModuleType("fastapi")
    surface = ModuleType("hermes_sdk.surface")
    for module, names in (
        (kit, {"Plugin": Plugin, "ToolError": ToolError, "Services": object, "SetupContext": object, "ToolCall": object}),
        (surface, {"PromptSession": object}),
        (services, {"DashboardServices": object}),
        (fastapi, {"APIRouter": APIRouter, "HTTPException": HTTPException}),
    ):
        vars(module).update(names)
        sys.modules[module.__name__] = module


def load(name: str, file: str) -> ModuleType:
    """One of the plugin's files the way Hermes imports it: by its path, under a name of Hermes' own."""
    package = [str(ROOT)] if file == "__init__.py" else None
    spec = importlib.util.spec_from_file_location(name, ROOT / file, submodule_search_locations=package)
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module
