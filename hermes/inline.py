"""A page as a `data:` address, for a window that can't reach the viewer, or when there is none.

`page-shell.html` is the outer page that the Platform command-line tool was released
with: our page policy, and a frame that holds the page. `tools/check-page-shell.mjs`
compares it with a given release. The steps are the same in both programs:

1. the page's bytes to text, as UTF-8 with U+FFFD for what is not UTF-8;
2. one leading U+FEFF dropped;
3. `&` to `&amp;`, then `"` to `&quot;`;
4. that in place of `PLACEHOLDER`, which is in the shell once;
5. `PREFIX` and the base64 of the UTF-8 bytes.
"""

from __future__ import annotations

import base64
from pathlib import Path

PLACEHOLDER = "%PL4M_PAGE%"
PREFIX = "data:text/html;charset=utf-8;base64,"
# The whole address. One byte more is a blank frame in Hermes Desktop.
MAX_ADDRESS_BYTES = 2_097_152
_BYTE_ORDER_MARK = "\N{ZERO WIDTH NO-BREAK SPACE}"
SHELL_FILE = Path(__file__).with_name("page-shell.html")
# The release of the command-line tool that SHELL_FILE is from.
SHELL_CLI = (0, 4, 2)


def own_shell() -> str:
    return SHELL_FILE.read_text(encoding="utf-8")


def data_address(shell: str, page: bytes) -> str | None:
    """The address, or `None` when it would be too long to show."""
    # Never fits: saves the work for a huge file.
    if len(page) > MAX_ADDRESS_BYTES:
        return None
    text = page.decode("utf-8", "replace").removeprefix(_BYTE_ORDER_MARK)
    escaped = text.replace("&", "&amp;").replace('"', "&quot;")
    before, _, after = shell.partition(PLACEHOLDER)
    address = PREFIX + base64.b64encode(f"{before}{escaped}{after}".encode()).decode("ascii")
    return address if len(address) <= MAX_ADDRESS_BYTES else None


def compare_shells(cli_file: Path, cli_version: str) -> str | None:
    """`"cli"` or `"plugin"`, whichever is older, when the two outer pages differ. `None` when they don't,
    or when the tool's can't be found."""
    try:
        theirs = cli_file.with_name(SHELL_FILE.name).read_bytes()
    except OSError:
        return None
    if theirs == SHELL_FILE.read_bytes():
        return None
    return "cli" if version_of(cli_version) < SHELL_CLI else "plugin"


def version_of(text: object) -> tuple[int, int, int]:
    """`"0.6.0"` as numbers. Zeros for what isn't a version."""
    parts = str(text).split("-")[0].split(".")
    numbers = [int(part) for part in parts if part.isascii() and part.isdigit()]
    return (numbers[0], numbers[1], numbers[2]) if len(numbers) == len(parts) == 3 else (0, 0, 0)
