"""Finding the command-line tool, and what it gets to see."""

import os
import unittest
from pathlib import Path
from unittest import mock

from support import TempCase

from hermes import find_cli as module
from hermes.find_cli import environment, find_cli, usual_folders


class Finding(TempCase):
    def setUp(self) -> None:
        super().setUp()
        self.home = self.folder / "home"
        # Only folders of this test, whatever is installed here.
        usual = mock.patch.object(module, "usual_folders", lambda home: tuple(f for f in usual_folders(home) if f.is_relative_to(self.folder)))
        usual.start()
        self.addCleanup(usual.stop)

    def tool(self, folder: str, mode: int = 0o755) -> Path:
        file = self.page(f"{folder}/pl4m", "#!/bin/sh\n")
        file.chmod(mode)
        return file

    def find(self, setting: object = None, path: str = "") -> tuple[Path | None, str]:
        found = find_cli(setting, {"PATH": path}, self.home)
        return found.file, found.where

    def test_the_order(self) -> None:
        usual = self.tool("home/.npm-global/bin")
        self.assertEqual(self.find(), (usual, "usual"))
        on_path = self.tool("on-path")
        self.assertEqual(self.find(path=str(on_path.parent)), (on_path, "path"))
        chosen = self.tool("chosen")
        self.assertEqual(self.find(str(chosen), str(on_path.parent)), (chosen, "setting"))

    def test_a_wrong_setting_is_not_replaced_by_another_copy(self) -> None:
        self.tool("home/.npm-global/bin")
        for wrong in ("/gone/pl4m", "relative/pl4m", str(self.tool("no-run", 0o644))):
            self.assertEqual(self.find(wrong), (None, "setting"))

    def test_a_relative_entry_in_path_is_not_used(self) -> None:
        self.tool("here")
        before = os.getcwd()
        os.chdir(self.folder)
        self.addCleanup(os.chdir, before)
        self.assertEqual(self.find(path="here:.")[0], None)

    def test_the_newest_node_of_nvm(self) -> None:
        for version in ("v9.9.9", "v22.1.0", "v20.0.0"):
            self.tool(f"home/.nvm/versions/node/{version}/bin")
        self.assertIn("v22.1.0", str(self.find()[0]))

    def test_it_says_where_it_looked(self) -> None:
        (self.home / ".local/bin").mkdir(parents=True)
        found = find_cli(None, {"PATH": "/a:/b"}, self.home)
        self.assertIsNone(found.file)
        self.assertEqual(found.looked, ("/a", "/b", str(self.home / ".local/bin")))

    def test_a_small_environment_without_a_key(self) -> None:
        env = {"PATH": "/a", "HOME": "/h", "PL4M_TOKEN": "secret", "OPENAI_API_KEY": "secret", "HERMES_HOME": "/x", "LANG": "C"}
        found = environment(Path("/tools/pl4m"), env, self.home)
        self.assertEqual(set(found), {"PATH", "HOME", "LANG"})
        # `node` is beside the tool, and a short PATH doesn't have it.
        self.assertEqual(found["PATH"].split(os.pathsep)[:2], ["/tools", "/a"])
        (self.home / ".local/bin").mkdir(parents=True)
        self.assertIn(str(self.home / ".local/bin"), environment(Path("/tools/pl4m"), env, self.home)["PATH"])


if __name__ == "__main__":
    unittest.main()
