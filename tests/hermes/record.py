"""Writes `recorded.json`: what a real viewer answers, for `fake_viewer.py`.

    python3 tests/hermes/record.py /path/to/pl4m

Addresses, ports and ids are the recording's own. Nothing in the tests looks at their values.
"""

import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path


def main() -> None:
    with tempfile.TemporaryDirectory() as home:
        folder = Path(os.path.realpath(home))
        work, pages = folder / "work", folder / "pages"
        work.mkdir()
        (pages / "site").mkdir(parents=True)
        (pages / "one.html").write_text("<title>One</title><h1>one</h1>")
        (pages / "data.html").write_text("<script>localStorage.x = 1</script>")
        (pages / "react.jsx").write_text("export default () => null")
        (pages / "site/index.html").write_text("<script src=a.js></script>")
        (pages / "site/a.js").write_text("1")
        (pages / "site/.env").write_text("SECRET=1")
        (pages / "big.html").write_text("x" * 2_000_000)
        viewer = subprocess.Popen(
            [sys.argv[1], "preview", "--stdio"],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            cwd=work,
            env={"HOME": str(folder), "PATH": os.environ["PATH"]},
        )
        recorded = {"ready": json.loads(viewer.stdout.readline())}

        def ask(name: str, **command: str) -> dict:
            viewer.stdin.write(json.dumps({"id": 1, **command}).encode() + b"\n")
            viewer.stdin.flush()
            found = json.loads(viewer.stdout.readline())
            del found["id"]
            # A refusal can quote the path.
            recorded[name] = json.loads(json.dumps(found).replace(str(pages), "/pages"))
            return found

        for name in ("one.html", "data.html", "react.jsx", "site", "big.html", "gone.html"):
            page = ask(f"open {name}", do="open", path=str(pages / name)).get("page")
            if page:
                ask(f"status {name}", do="status", page=page)
                ask(f"inline {name}", do="inline", page=page)
                ask("close", do="close", page=page)
        ask("closed", do="status", page="p_0000000000000000")
        probe = ask("probe", do="probe")["page"]
        ask("status probe", do="status", page=probe)
        ask("unknown", do="nothing")
        viewer.stdin.close()
        viewer.wait(10)
    Path(__file__).with_name("recorded.json").write_text(json.dumps(recorded, indent=2) + "\n")


if __name__ == "__main__":
    main()
