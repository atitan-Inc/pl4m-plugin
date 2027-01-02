// The text about connecting from a chat is the same, byte for byte, in three
// repositories: here, in pl4m-site's public/connect.md (its
// tests/agent-files.spec.ts has this hash too) and in pl4m-docs'
// content/docs/connect/from-a-chat.mdx. Change all of them or none.
// Usage: node tools/check-connect-text.mjs (part of `npm run validate`)
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const SHA256 = "4632179ae4d621dc4fac7875d0c61afaaef6b1eab72402a5b386bc0b3f528815";
const FILE = "skills/pl4m/reference/connecting.md";

const page = readFileSync(new URL(`../${FILE}`, import.meta.url), "utf8");
const find = (from) => /^\*\*Connect\.\*\*[\s\S]*?unless asked\.$/m.exec(from)?.[0] ?? "";
const same = (from) => createHash("sha256").update(find(from)).digest("hex") === SHA256;

// And the check can fail: one changed word must not pass.
if (!same(page) || same(page.replace("never a group", "or a group"))) {
  console.error(`FAIL  ${FILE}: the text about connecting is not the one pl4m.com/connect.md has`);
  process.exit(1);
}
console.log("PASS  the text about connecting from a chat");
