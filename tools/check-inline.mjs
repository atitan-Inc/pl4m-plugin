// Keep every inlined copy honest. Part of `npm run validate`.
//
//   1. Every committed skills/*/templates/<name>.html is byte-identical to a
//      fresh inline of its <name>.src.html (tools/inline.mjs). A stale build,
//      or a hand edit to a built page, fails here.
//   2. Every copy of a shared module (today: pl4m-chart) in any committed
//      .html under skills/ is byte-identical to the canonical file. A page
//      that pasted chart.js and then "fixed" it fails here, built or not.
//   3. Every multi-page site template (templates/<dir>/site.json) rebuilds to
//      exactly the committed dist/, and its build reports no problems.
//
// Then the same checks run on tools/fixtures/inline-drift/, which is broken on
// purpose (a built page whose chart.js copy was edited): checks 1 and 2 must
// both report it, or this script fails. That proves the checks can fail.
import { readFileSync, readdirSync, statSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { join, relative } from "node:path";
import { tmpdir } from "node:os";
import { inline, MODULES, copiesOf, root } from "./inline.mjs";

function htmlFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (name === "node_modules") continue;
    if (statSync(p).isDirectory()) out.push(...htmlFiles(p));
    else if (name.endsWith(".html") && !name.endsWith(".src.html")) out.push(p);
  }
  return out;
}

function treeFiles(dir, base = dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...treeFiles(p, base));
    else out.push(relative(base, p));
  }
  return out.sort();
}

export function checkBuilt(dir) {
  const problems = [];
  for (const f of htmlFiles(dir)) {
    const src = f.replace(/\.html$/, ".src.html");
    if (!existsSync(src)) continue;
    const want = inline(readFileSync(src, "utf8"));
    if (readFileSync(f, "utf8") !== want) problems.push(`${relative(root, f)}: differs from a fresh build of ${relative(root, src)} (run node tools/build-examples.mjs; never edit a built page)`);
  }
  return problems;
}

export function checkCopies(dir) {
  const problems = [];
  let copies = 0;
  for (const mod of MODULES) {
    const canonical = readFileSync(join(root, mod.file), "utf8").trimEnd();
    for (const f of htmlFiles(dir)) {
      for (const c of copiesOf(readFileSync(f, "utf8"), mod)) {
        copies++;
        if (c.text !== canonical) {
          const a = c.text.split("\n"), b = canonical.split("\n");
          const line = a.findIndex((l, i) => l !== b[i]);
          problems.push(`${relative(root, f)}: copy of ${mod.name} differs from ${mod.file} (first at line ${line + 1} of the module${c.truncated ? ", and it has no end line" : ""})`);
        }
      }
    }
  }
  return { problems, copies };
}

export async function checkSites() {
  const problems = [];
  const { buildSite } = await import("../skills/pl4m-site/scripts/build-site.mjs");
  for (const skill of readdirSync(join(root, "skills"))) {
    const tdir = join(root, "skills", skill, "templates");
    if (!existsSync(tdir)) continue;
    for (const d of readdirSync(tdir)) {
      const dir = join(tdir, d);
      if (!existsSync(join(dir, "site.json"))) continue;
      const tmp = mkdtempSync(join(tmpdir(), "pl4m-site-"));
      try {
        const r = buildSite(dir, tmp);
        problems.push(...r.problems.map((p) => `${relative(root, dir)}: ${p}`));
        const dist = join(dir, "dist");
        const a = existsSync(dist) ? treeFiles(dist) : [], b = treeFiles(tmp);
        if (a.join() !== b.join()) problems.push(`${relative(root, dir)}/dist: file list differs from a fresh build`);
        else for (const f of b) if (readFileSync(join(dist, f), "utf8") !== readFileSync(join(tmp, f), "utf8")) problems.push(`${relative(root, dir)}/dist/${f}: differs from a fresh build`);
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    }
  }
  return problems;
}

let failed = false;
const report = (label, problems, extra = "") => {
  console.log(`${problems.length ? "FAIL" : "PASS"}  ${label}${extra}`);
  for (const p of problems) console.log(`        ${p}`);
  if (problems.length) failed = true;
};

const skills = join(root, "skills");
report("built pages match their .src.html", checkBuilt(skills));
const copies = checkCopies(skills);
report("shared-module copies match the canonical file", copies.problems, ` (${copies.copies} copies of ${MODULES.map((m) => m.name).join(", ")})`);
report("site templates rebuild to their committed dist/", await checkSites());

const fixture = join(root, "tools/fixtures/inline-drift");
const fb = checkBuilt(fixture), fc = checkCopies(fixture).problems;
for (const [label, probs] of [["built-page check", fb], ["module-copy check", fc]]) {
  const ok = probs.length > 0;
  console.log(`${ok ? "PASS" : "FAIL"}  fixture rejected by ${label} (${probs.length} problem${probs.length === 1 ? "" : "s"}, expected ≥ 1)`);
  for (const p of probs) console.log(`        ${p}`);
  if (!ok) failed = true;
}

console.log(failed ? "\ncheck-inline failed" : "\ncheck-inline passed");
process.exit(failed ? 1 : 0);
