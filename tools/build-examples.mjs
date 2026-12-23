// Assemble the committed example pages for the pl4m-style family of skills.
//
// A `skills/<skill>/templates/<name>.src.html` holds inline markers (see
// tools/inline.mjs); this writes `<name>.html` next to the source. The sources
// stay the single copy of every asset; the built pages are what an agent
// reads, what render-examples.mjs screenshots, and what a user can publish
// as-is. A `templates/<dir>/site.json` is a multi-page site: it is built with
// skills/pl4m-site/scripts/build-site.mjs into `<dir>/dist/`.
//
// tools/check-inline.mjs (part of `npm run validate`) fails when a committed
// page differs from what this would write.
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { inline, root } from "./inline.mjs";

export function sources() {
  const srcs = [], sites = [];
  for (const skill of readdirSync(join(root, "skills"))) {
    const tdir = join(root, "skills", skill, "templates");
    if (!existsSync(tdir)) continue;
    for (const f of readdirSync(tdir)) {
      if (f.endsWith(".src.html")) srcs.push(join(tdir, f));
      else if (existsSync(join(tdir, f, "site.json"))) sites.push(join(tdir, f));
    }
  }
  return { srcs, sites };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let failed = false;
  const { srcs, sites } = sources();
  for (const src of srcs) {
    const missing = [];
    const html = inline(readFileSync(src, "utf8"), { missing });
    for (const m of missing) { console.error(`${src}: missing ${m}`); failed = true; }
    const out = src.replace(/\.src\.html$/, ".html");
    writeFileSync(out, html);
    console.log(`${src.slice(root.length)} -> ${out.slice(root.length)} (${(html.length / 1024).toFixed(1)} KiB)`);
  }
  const { buildSite } = sites.length ? await import("../skills/pl4m-site/scripts/build-site.mjs") : {};
  for (const dir of sites) {
    const r = buildSite(dir, join(dir, "dist"));
    for (const p of r.problems) { console.error(`${dir.slice(root.length)}: ${p}`); failed = true; }
    console.log(`${dir.slice(root.length)} -> ${dir.slice(root.length)}/dist (${r.files.length} files)`);
  }
  if (failed) process.exit(1);
}
