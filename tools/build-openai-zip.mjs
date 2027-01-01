// Builds the ChatGPT plugin-directory ZIP from openai/ plus the single-sourced
// assets and LICENSE. Output is deterministic: sorted entries, fixed mtime,
// fixed compression level, so two builds give the same sha256.
// Usage: node tools/build-openai-zip.mjs [outDir]   (default: dist/)
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { zipSync } from "fflate";

const root = new URL("..", import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p));

// Source path (repo-relative) -> path inside the ZIP.
const MAP = {
  "openai/plugin.json": "plugin.json",
  "openai/mcp.json": "mcp.json",
  "openai/skills/get-started/SKILL.md": "skills/get-started/SKILL.md",
  "LICENSE": "LICENSE",
  "assets/logo.png": "assets/logo.png",
  "assets/icon-512.png": "assets/icon.png",
  "assets/mark-dark.svg": "assets/logo-dark.svg",
};

export function buildPackage() {
  const version = JSON.parse(read(".claude-plugin/plugin.json").toString("utf8")).version;
  const files = {};
  for (const [src, dest] of Object.entries(MAP)) files[dest] = new Uint8Array(read(src));
  // Rewrite only the top-level "version" so the rest stays byte-identical.
  const text = Buffer.from(files["plugin.json"]).toString("utf8");
  const next = text.replace(/^(\s{2}"version":\s*)"[^"]*"/m, `$1"${version}"`);
  if (JSON.parse(next).version !== version) throw new Error("could not rewrite plugin.json version");
  files["plugin.json"] = new Uint8Array(Buffer.from(next, "utf8"));
  const sorted = Object.fromEntries(Object.keys(files).sort().map((k) => [k, [files[k], { level: 9, mtime: new Date(2026, 0, 1, 12, 0, 0) }]]));
  const zip = zipSync(sorted);
  return { version, files, zip, sha256: createHash("sha256").update(zip).digest("hex") };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const outDir = process.argv[2] ? join(process.cwd(), process.argv[2]) : join(root, "dist");
  const { version, files, zip, sha256 } = buildPackage();
  mkdirSync(outDir, { recursive: true });
  const out = join(outDir, `pl4m-openai-plugin-${version}.zip`);
  writeFileSync(out, zip);
  for (const k of Object.keys(files).sort()) console.log(`  ${String(files[k].length).padStart(7)}  ${k}`);
  console.log(`${out}\nsha256 ${sha256}`);
}
