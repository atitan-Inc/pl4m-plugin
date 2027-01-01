"""A stand-in for `pl4m preview --stdio`: it replays what the real one answered (`recorded.json`).

    python3 fake_viewer.py MODE preview --stdio

`ok` behaves. Every other mode goes wrong in one way. The `ok` viewer also takes two
commands that the real one doesn't have, so that the tests can make things happen.
"""

import json
import os
import signal
import subprocess
import sys
import threading
import time
from pathlib import Path

RECORDED = json.loads(Path(__file__).with_name("recorded.json").read_text())
writing = threading.Lock()


def say(message: object) -> None:
    with writing:
        sys.stdout.write((message if isinstance(message, str) else json.dumps(message)) + "\n")
        sys.stdout.flush()


def watch(path: str, page: str, closed: set[str]) -> None:
    """`changed` when the file does."""
    before = os.stat(path).st_mtime_ns
    while page not in closed:
        time.sleep(0.01)
        if os.stat(path).st_mtime_ns != before:
            before = os.stat(path).st_mtime_ns
            say({"type": "changed", "page": page, "hash": "sha256:0"})


def serve(**more: object) -> None:
    say({**RECORDED["ready"], "future": "a field nobody knows yet", **more})
    names: dict[str, str] = {}
    closed: set[str] = set()
    for line in sys.stdin:
        command = json.loads(line)
        number, do, page = command["id"], command["do"], command.get("page", "")
        if do == "die":
            os._exit(1)
        if do == "hang":
            continue
        if do == "flood":  # More than a pipe holds, and a line over the limit in the middle.
            for _ in range(200):
                say({"type": "later", "filler": "x" * 10_000})
            say("x" * (4 * 1024 * 1024 + 10))
            say("not json")
            say({"id": number, "ok": True})
            continue
        if do == "nested":
            say("[" * 200_000)
            say({"id": number, "ok": True})
            continue
        if do == "say-changed":
            say({"type": "changed", "page": "p_x"})
            say({"id": number, "ok": True})
            continue
        if do == "facts":
            say({"id": number, "ok": True, "cwd": os.getcwd(), "env": dict(os.environ), "args": sys.argv[2:], "pid": os.getpid()})
            continue
        if do == "open":
            if "/slow/" in command["path"]:
                time.sleep(0.5)
            name = os.path.basename(command["path"])
            # A snapshot and a page with any other name are one plain file.
            found = RECORDED.get(f"open {name}") or RECORDED["open one.html"]
            if found.get("page"):
                names[found["page"]] = name if f"open {name}" in RECORDED else "one.html"
                closed.discard(found["page"])
                if os.path.isfile(command["path"]):
                    threading.Thread(target=watch, args=(command["path"], found["page"], closed), daemon=True).start()
        elif do == "probe":
            found = RECORDED["probe"]
            names[found["page"]] = "probe"
        elif do == "close" and page in names:
            closed.add(page)
            del names[page]
            found = RECORDED["close"]
        elif do in ("status", "inline") and page in names:
            found = RECORDED[f"{do} {names[page]}"]
            if names[page] == "probe" and os.environ.get("TMPDIR", "").endswith("window-loads-it"):
                found = {**found, "requested": True}
        else:
            found = RECORDED["closed" if do in ("status", "inline", "close") else "unknown"]
        say({**found, "id": number})


def wrapper(mode: str) -> None:
    """A script around the real program, as version managers put one. The stubborn one doesn't end when its
    child does."""
    if mode == "deaf-to-term":
        signal.signal(signal.SIGTERM, signal.SIG_IGN)
    subprocess.run([sys.executable, __file__, "ok", *sys.argv[2:]])
    time.sleep(600 if mode != "ok" else 0)


def leaves_an_heir() -> None:
    """Something it started, in a session of its own, keeps its stdout open."""
    heir = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(600)"], start_new_session=True, stdin=subprocess.DEVNULL)
    serve(heir=heir.pid)


MODES = {
    "ok": serve,
    "wrapper-of-a-stubborn-one": lambda: subprocess.run([sys.executable, __file__, "stubborn", *sys.argv[2:]]),
    "stubborn": lambda: (serve(), time.sleep(600)),
    "newer": lambda: serve(cli="9.9.9"),
    "deaf": lambda: (say(RECORDED["ready"]), time.sleep(600)),
    "noisy": lambda: ([print("x" * 1000, file=sys.stderr) for _ in range(500)], serve()),
    "wrapper": lambda: wrapper("ok"),
    "wrapper-stubborn": lambda: wrapper("deaf-to-term"),
    "leaves-a-heir": leaves_an_heir,
    "exits": lambda: sys.exit(2),
    "crashes": lambda: sys.exit(1),
    "killed": lambda: os.kill(os.getpid(), signal.SIGKILL),
    "no-node": lambda: sys.exit(127),
    # The release before `--stdio`, in a folder with a site in it: it doesn't end with its stdin.
    "old": lambda: (say("http://127.0.0.1:4321/"), time.sleep(600)),
    "nested": lambda: (say("[" * 200_000), time.sleep(600)),
    "silent": lambda: time.sleep(600),
    "protocol-0": lambda: (say({**RECORDED["ready"], "protocol": 0}), time.sleep(600)),
    "protocol-2": lambda: (say({**RECORDED["ready"], "protocol": 2}), sys.stdin.read()),
    "protocol-3": lambda: (say({**RECORDED["ready"], "protocol": 3}), time.sleep(600)),
}

if __name__ == "__main__":
    MODES[sys.argv[1]]()
