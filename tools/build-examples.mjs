// Assemble the committed example pages for the pl4m-style family of skills.
//
// A `skills/<skill>/templates/<name>.src.html` holds inline markers:
//   <style>/*inline:skills/pl4m-style/assets/base.css*/</style>
//   <script>//inline:skills/pl4m-deck/assets/deck.js</script>
// This replaces each marker with the file's contents (paths relative to the
// repo root) and writes `<name>.html` next to the source. The sources stay
// the single copy of every asset; the built pages are what an agent reads,
// what render-examples.mjs screenshots, and what a user can publish as-is.
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const srcs = [];
for (const skill of readdirSync(join(root, "skills"))) {
  const tdir = join(root, "skills", skill, "templates");
  if (!existsSync(tdir)) continue;
  for (const f of readdirSync(tdir)) if (f.endsWith(".src.html")) srcs.push(join(tdir, f));
}

let failed = false;
for (const src of srcs) {
  let html = readFileSync(src, "utf8");
  html = html.replace(/\/\*inline:([^*]+)\*\/|\/\/inline:([^\s<]+)/g, (m, css, js) => {
    const rel = (css || js).trim();
    const file = join(root, rel);
    if (!existsSync(file)) {
      console.error(`${src}: missing ${rel}`);
      failed = true;
      return m;
    }
    return readFileSync(file, "utf8");
  });
  const out = src.replace(/\.src\.html$/, ".html");
  writeFileSync(out, html);
  console.log(`${src.slice(root.length)} -> ${out.slice(root.length)} (${(html.length / 1024).toFixed(1)} KiB)`);
}
if (failed) process.exit(1);
