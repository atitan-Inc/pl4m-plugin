"""Platform for Hermes: shows the pages you make inside Hermes.

This file is the plugin for Hermes (`plugin.yaml`) and only declares it. The work is in
`hermes/`, the routes for the window are in `dashboard/`, the window's half in `desktop/`.
The other hosts don't read it.
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

from hermes_sdk import Plugin, Services, SetupContext, ToolCall, ToolError
from hermes_sdk.surface import PromptSession

from .hermes import meeting
from .hermes.answers import LOCAL_SURFACES, Session
from .hermes.paths import Refused
from .hermes.runtime import Runtime

plugin = Plugin()
_running: dict[str, Runtime] = {}

# Hermes loads the skills of a plugin.json by itself, and those of a plugin.yaml when they are named.
for _skill in sorted((Path(__file__).parent / "skills").glob("*/SKILL.md")):
    plugin.skill(_skill.parent.name, f"skills/{_skill.parent.name}/SKILL.md")


@dataclass(frozen=True)
class _Host:
    """The kit, as `hermes/runtime.py` needs it."""

    services: Services

    @property
    def profile_home(self) -> Path:
        return self.services.profile_home

    @property
    def data_dir(self) -> Path:
        return self.services.data_dir

    def setting(self, key: str) -> object:
        return self.services.settings.get(key)

    def check_read(self, path: Path) -> str | None:
        return self.services.policy.check_read(path)

    def emit(self, event: str, payload: dict[str, str]) -> None:
        self.services.events.emit(event, payload)

    def connected(self) -> bool:
        """Can the agent publish? Its Platform tools are there then."""
        return any(tool.name == "mcp__pl4m__publish_artifact" for tool in self.services.inventory().tools)


@plugin.setup
def setup(ctx: SetupContext) -> None:
    home = ctx.services.profile_home
    runtime = Runtime(_Host(ctx.services), meeting.ask_hermes)
    _running[str(home)] = runtime
    meeting.put(home, runtime)

    def stop() -> None:
        _running.pop(str(home), None)
        meeting.take_away(home, runtime)
        runtime.close()

    ctx.on_cleanup(stop)


def show_pages(session: PromptSession) -> str:
    """Hermes puts the tools of plugins behind a search, and agents rarely look there by themselves. So each new chat
    that can show a card or take a file starts with these two sentences."""
    if session.platform in LOCAL_SURFACES:
        return ""
    return (
        "When you have made or changed an .html page for the person, call the tool `pl4m_show_page` with its `path` "
        "before you reply, and end the reply with the `reply_line` it gives you. That line shows the page in this chat."
    )


plugin.system_prompt_section("pages", show_pages)


# Hermes gives a plugin's tools the plugin's name as their toolset, and a server's tools the server's name.
# Both are `pl4m` here, and then the agent sees none of the Platform tools. So this one has a name of its own.
@plugin.tool(toolset="pl4m-pages", emoji="🌐", summary="Show a web page you made to the person")
def pl4m_show_page(ctx: ToolCall, path: str) -> dict[str, object] | ToolError:
    """Show a web page you made to the person. Call it each time you have written or changed an .html page
    for them, right after the file is saved and before you reply, also when they didn't ask to see it.
    It shows the page on this computer and publishes nothing.

    path: the .html file, or a folder with an index.html.

    The answer has `say`, which tells where the page is, and `instruction`. When it has `reply_line`, end your
    reply with that line, copied exactly, on a line of its own.
    """
    session = ctx.session
    facts = Session(
        surface=session.surface,
        source=session.source,
        in_chat=session.origin is not None,
        child=session.in_delegated_child(include_subprocesses=True),
        started_by_hermes=bool(session.cron or session.fork_origin or session.turn_origin),
    )
    try:
        return _running[str(ctx.services.profile_home)].show(path, session.cwd or None, facts)
    except Refused as refused:
        return ToolError(str(refused), {"code": refused.code})
