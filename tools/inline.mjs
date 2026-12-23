// The one inliner. A `.src.html` holds markers:
//   <style>/*inline:skills/pl4m-style/assets/base.css*/</style>
//   <script>//inline:skills/pl4m-chart/assets/chart.js</script>
// Each is replaced with that file's contents (paths relative to the repo
// root). build-examples.mjs writes the result next to the source;
// check-inline.mjs rebuilds in memory and compares, so a committed page can't
// drift from the assets it was built from.
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

export const root = new URL("..", import.meta.url).pathname;
const MARKER = /\/\*inline:([^*]+)\*\/|\/\/inline:([^\s<]+)/g;

export function inline(html, { base = root, missing = [] } = {}) {
  return html.replace(MARKER, (m, css, js) => {
    const rel = (css || js).trim();
    const file = join(base, rel);
    if (!existsSync(file)) {
      missing.push(rel);
      return m;
    }
    return readFileSync(file, "utf8");
  });
}

// Every copy of a canonical module inside a page: from its banner to its end
// line. Add a row here for each shared module.
export const MODULES = [
  { name: "pl4m-chart", file: "skills/pl4m-chart/assets/chart.js", begin: "/*! pl4m-chart ", end: "/* end pl4m-chart */" },
  { name: "pl4m-generative gen.js", file: "skills/pl4m-generative/assets/gen.js", begin: "/*! pl4m-generative gen.js ", end: "/* end pl4m-generative gen.js */" },
];

export function copiesOf(html, mod) {
  const out = [];
  let i = 0;
  while ((i = html.indexOf(mod.begin, i)) !== -1) {
    const j = html.indexOf(mod.end, i);
    if (j === -1) { out.push({ at: i, text: html.slice(i), truncated: true }); break; }
    out.push({ at: i, text: html.slice(i, j + mod.end.length) });
    i = j + mod.end.length;
  }
  return out;
}
