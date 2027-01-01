// The Hermes plugin shows a page without the command-line tool inside `hermes/page-shell.html`,
// which carries our page policy. It is the `page-shell.html` of a release of @pl4m/cli, unchanged.
//
// Usage: node tools/check-page-shell.mjs <folder of a @pl4m/cli build, or an unpacked package>
//
// When they differ, this says what to copy and which two lines to change with it.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ours = fileURLToPath(new URL("../hermes/page-shell.html", import.meta.url));
const [folder] = process.argv.slice(2);
const theirs = folder && ["page-shell.html", "dist/page-shell.html", "package/dist/page-shell.html"].map((file) => join(folder, file)).find(existsSync);
if (!theirs) {
  console.error(folder ? `FAIL  no page-shell.html in ${folder}. A release before \`pl4m preview --stdio\` has none.` : "usage: node tools/check-page-shell.mjs <folder of a @pl4m/cli build>");
  process.exit(2);
}
const sha = (file) => createHash("sha256").update(readFileSync(file)).digest("hex");
if (sha(ours) === sha(theirs)) console.log(`PASS  hermes/page-shell.html is the one in ${folder}`);
else {
  console.error(`FAIL  hermes/page-shell.html is not the one in ${folder}.
      Copy ${theirs} over it, then change
      - SHELL_CLI in hermes/inline.py to that release's version
      - the hash in tests/hermes/test_pages.py to ${sha(theirs)}`);
  process.exit(1);
}
