#!/usr/bin/env node
// pl4m-site build: shared header, nav and footer for a multi-page static site,
// with zero dependencies (node:fs and node:path only).
//
//   node build-site.mjs <site-dir> [out-dir]      (out-dir defaults to <site-dir>/dist)
//
// <site-dir>/site.json names the pages, the layout and the CSS; see
// ../templates/example-site/site.json. For every page it fills layout.html:
//   {{lang}} {{title}} {{description}} {{site}} {{css}} {{nav}} {{content}} {{root}}
// where {{root}} is the page's relative way back to the site root ("./",
// "../", "../../"), so every link stays RELATIVE and the dist works at any
// mount path. Then it writes sitemap.xml (absolute URLs, from site.json "url")
// and checks the output: no root-absolute href/src (pl4m refuses to mount
// those), and every relative link to a page or file resolves inside the dist.
// Deterministic: same input, same bytes (no dates from the clock).
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, statSync } from "node:fs";
import { join, dirname, resolve, relative, posix } from "node:path";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const fill = (tpl, vars) => tpl.replace(/\{\{(\w+)\}\}/g, (m, k) => (k in vars ? vars[k] : m));

export function buildSite(siteDir, outDir = join(siteDir, "dist")) {
  const cfg = JSON.parse(readFileSync(join(siteDir, "site.json"), "utf8"));
  const read = (p) => readFileSync(join(siteDir, p), "utf8");
  const layouts = {};
  const layoutOf = (page) => (layouts[page.layout || cfg.layout || "layout.html"] ??= read(page.layout || cfg.layout || "layout.html"));
  const css = (cfg.styles || []).map(read).join("\n");
  const problems = [];
  const files = [];
  rmSync(outDir, { recursive: true, force: true });

  for (const page of cfg.pages) {
    // path "" is the home page; "about/" a folder page; "404.html" a file.
    const isFile = page.path.endsWith(".html");
    const outRel = isFile ? page.path : posix.join(page.path, "index.html");
    const depth = outRel.split("/").length - 1;
    const root = depth ? "../".repeat(depth) : "./";
    const nav = page.standalone ? "" : cfg.pages
      .filter((p) => p.nav)
      .map((p) => {
        const here = p.path === page.path || (p.path && page.path.startsWith(p.path));
        return `<a href="${root}${p.path}"${p.path === page.path ? ' aria-current="page"' : here ? ' aria-current="true"' : ""}>${esc(p.nav)}</a>`;
      })
      .join("\n        ");
    const vars = {
      // The home page's title is the site's name; others read "Page · Site".
      lang: cfg.lang || "en", site: esc(cfg.title), description: esc(page.description || ""),
      title: page.title === cfg.title ? esc(page.title) : `${esc(page.title)} · ${esc(cfg.title)}`,
      css, nav, root,
    };
    vars.content = fill(read(page.src), vars);
    const html = fill(layoutOf(page), vars);
    const out = join(outDir, outRel);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, html);
    files.push(outRel);
  }

  if (cfg.url) {
    const base = cfg.url.endsWith("/") ? cfg.url : `${cfg.url}/`;
    const urls = cfg.pages.filter((p) => !p.standalone && !p.path.endsWith(".html"))
      .map((p) => `  <url><loc>${esc(base + p.path)}</loc>${p.updated || cfg.updated ? `<lastmod>${p.updated || cfg.updated}</lastmod>` : ""}</url>`);
    writeFileSync(join(outDir, "sitemap.xml"),
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`);
    files.push("sitemap.xml");
  } else {
    problems.push('site.json has no "url": sitemap.xml needs absolute URLs, so it was not written');
  }

  // Check every href/src in the output.
  for (const f of files.filter((x) => x.endsWith(".html"))) {
    const page = cfg.pages.find((p) => (p.path.endsWith(".html") ? p.path : posix.join(p.path, "index.html")) === f);
    const html = readFileSync(join(outDir, f), "utf8");
    for (const m of html.matchAll(/\s(?:href|src)="([^"]*)"/g)) {
      const href = m[1];
      if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith("//") || href.startsWith("#")) continue;
      if (page?.standalone && href !== "/") {
        // A standalone page (the 404) is served at whatever path was missing,
        // so a relative link on it resolves somewhere different every time.
        problems.push(`${f}: standalone page has link "${href}": use href="/" only, and inline everything`);
        continue;
      }
      if (href.startsWith("/")) {
        // `href="/"` exactly is the one root link a mount allows; only a
        // standalone page (the 404, mounted at /404/) should need it.
        if (href === "/" && page?.standalone) continue;
        problems.push(`${f}: root-absolute link "${href}" (pl4m refuses to mount it: make it relative)`);
        continue;
      }
      const path = href.split(/[?#]/)[0];
      if (!path) continue;
      let target = resolve(dirname(join(outDir, f)), path);
      if (existsSync(target) && statSync(target).isDirectory()) target = join(target, "index.html");
      if (!existsSync(target) || !target.startsWith(resolve(outDir))) {
        problems.push(`${f}: link "${href}" -> ${relative(outDir, target)} is not in the site`);
      } else if (path && !path.endsWith("/") && !/\.[a-z0-9]+$/i.test(path)) {
        problems.push(`${f}: link "${href}" has no trailing slash (relative links on the target page would resolve from the wrong folder)`);
      }
    }
  }
  return { files, problems };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [siteDir, outDir] = process.argv.slice(2);
  if (!siteDir) {
    console.error("usage: node build-site.mjs <site-dir> [out-dir]");
    process.exit(2);
  }
  const r = buildSite(resolve(siteDir), outDir ? resolve(outDir) : undefined);
  for (const f of r.files) console.log(f);
  for (const p of r.problems) console.error(`problem: ${p}`);
  process.exit(r.problems.length ? 1 : 0);
}
