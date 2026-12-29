// Public contact emails are on pl4m.site: info@pl4m.site for general contact,
// security@pl4m.site for vulnerability reports. This fails when any tracked
// file has an email address on the company domain or on the pl4m .com domain.
// Web addresses on those domains are fine. There is no allow-list: nothing in
// this repo needs one. The pattern below does not match its own source.
// Usage: npm run check-emails
import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
// %40 is "@" inside a URL, such as a mailto: link.
const BANNED = /(?:@|%40)(?:atitan\.tech|pl4m\.com)\b/i;

const files = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" }).split("\0").filter(Boolean);
let checked = 0;
let bad = 0;
for (const file of files) {
  const path = join(root, file);
  // Skips a file deleted but not committed yet, and a link to a folder.
  if (!statSync(path, { throwIfNoEntry: false })?.isFile()) continue;
  const bytes = readFileSync(path);
  if (bytes.includes(0)) continue; // binary
  checked++;
  for (const [i, line] of bytes.toString("utf8").split("\n").entries()) {
    const at = line.search(BANNED);
    if (at < 0) continue;
    bad++;
    console.error(`FAIL  ${file}:${i + 1}: ${line.slice(Math.max(0, at - 40), at + 40).trim()}`);
  }
}
if (bad) {
  console.error(`\n${bad} line(s) with a wrong contact email. Use info@pl4m.site, or security@pl4m.site for security reports.`);
  process.exit(1);
}
if (!checked) {
  console.error("FAIL  no tracked text files were checked");
  process.exit(1);
}
console.log(`contact emails OK (${checked} tracked text files)`);
