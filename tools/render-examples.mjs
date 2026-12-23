// Render every built example page (skills/*/templates/*.html, built by
// build-examples.mjs from the .src.html next to it) in headless Chromium,
// served over loopback WITH the content CSP pl4m's serve Worker sends — so a
// page that would break on pl4m breaks here. Screenshots land in
// docs/examples/. Fails on any CSP violation, console error or page error.
//
// Per-example scenarios exercise what a static screenshot misses: the deck's
// keyboard nav, overview and PDF print; the drawing page's seeded SVG.
//
//   CHROMIUM=/path/to/chrome-headless-shell node tools/render-examples.mjs [name-filter]
import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { readFileSync, readdirSync, existsSync, mkdirSync, statSync } from "node:fs";
import { join, basename, extname, relative } from "node:path";
import { homedir } from "node:os";
import { createHash } from "node:crypto";

const root = new URL("..", import.meta.url).pathname;
const out = join(root, "docs/examples");
mkdirSync(out, { recursive: true });
const filter = process.argv[2];

const pages = {};
const sites = {}; // multi-page: skills/*/templates/<dir>/dist, served as a directory
for (const skill of readdirSync(join(root, "skills"))) {
  const tdir = join(root, "skills", skill, "templates");
  if (!existsSync(tdir)) continue;
  for (const f of readdirSync(tdir)) {
    if (existsSync(join(tdir, f, "dist"))) {
      if (!filter || f.includes(filter)) sites[f] = join(tdir, f, "dist");
      continue;
    }
    if (!f.endsWith(".html") || f.endsWith(".src.html")) continue;
    const name = basename(f, ".html");
    if (filter && !name.includes(filter)) continue;
    pages[name] = join(tdir, f);
  }
}

// The site-page policy: pl4m-app workers/serve/src/headers.ts buildCsp() minus
// frame-ancestors (a site route carries none). Third-party script CDNs and
// the runtime origin are omitted: these pages must load no third-party
// script, so leaving them out only makes the check stricter.
const CSP = [
  "default-src 'none'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "connect-src 'self'",
  "img-src 'self' data: blob: https:",
  "media-src 'self' data: blob: https:",
  "font-src 'self' data: https://fonts.gstatic.com",
  "worker-src 'self' blob:",
  "frame-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

const TYPES = { ".html": "text/html; charset=utf-8", ".xml": "application/xml", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".png": "image/png" };
const server = createServer((req, res) => {
  const [, name, ...rest] = decodeURIComponent(req.url.split("?")[0]).split("/");
  const headers = (file) => ({ "content-type": TYPES[extname(file)] || "application/octet-stream", "content-security-policy": CSP });
  if (pages[name]) {
    res.writeHead(200, headers(pages[name]));
    return res.end(readFileSync(pages[name]));
  }
  if (sites[name]) {
    let file = join(sites[name], ...rest);
    if (!file.startsWith(sites[name])) return res.writeHead(400).end();
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
    if (!existsSync(file)) return res.writeHead(404).end();
    res.writeHead(200, headers(file));
    return res.end(readFileSync(file));
  }
  res.writeHead(404).end();
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;

function findChromium() {
  if (process.env.CHROMIUM) return process.env.CHROMIUM;
  const cache = join(homedir(), "Library/Caches/ms-playwright");
  const dirs = existsSync(cache) ? readdirSync(cache).filter((d) => d.startsWith("chromium_headless_shell-")).sort().reverse() : [];
  for (const d of dirs) {
    const p = join(cache, d, "chrome-headless-shell-mac-arm64/chrome-headless-shell");
    if (existsSync(p)) return p;
  }
  return undefined;
}
const browser = await chromium.launch({ executablePath: findChromium(), headless: true });
const problems = [];

async function open(context, name, path = "") {
  const page = await context.newPage();
  const issues = [];
  page.on("console", (m) => { if (m.type() === "error") issues.push(`console: ${m.text()}`); });
  page.on("pageerror", (e) => issues.push(`pageerror: ${e.message}`));
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) => console.error(`CSP violation: ${e.violatedDirective} ${e.blockedURI}`));
  });
  page.on("requestfailed", (r) => issues.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));
  page.on("response", (r) => { if (r.status() >= 400) issues.push(`HTTP ${r.status()}: ${r.url()}`); });
  await page.goto(`${base}/${name}/${path}`, { waitUntil: "networkidle" });
  return { page, issues };
}

const a11yCheck = (page) => page.evaluate(() => ({
  imgsWithoutAlt: [...document.images].filter((i) => !i.hasAttribute("alt")).length,
  unnamedLinks: [...document.querySelectorAll("a")].filter((a) => !(a.textContent.trim() || a.getAttribute("aria-label"))).length,
  h1s: document.querySelectorAll("h1").length,
  svgNoLabel: [...document.querySelectorAll("svg[role=img]")].filter((s) => !(s.getAttribute("aria-label") || s.getAttribute("aria-labelledby"))).length,
}));

const VIEWPORTS = {
  desktop: { viewport: { width: 1280, height: 800 } },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};

for (const [name] of Object.entries(pages)) {
  for (const [vp, opts] of Object.entries(VIEWPORTS)) {
    const context = await browser.newContext({ ...opts, reducedMotion: "reduce" });
    const { page, issues } = await open(context, name);
    const real = issues.filter((i) => !/fonts\.(googleapis|gstatic)\.com.*net::/.test(i));
    await page.screenshot({ path: join(out, `${name}-${vp}.png`), fullPage: !name.includes("deck") });
    const a11y = await a11yCheck(page);
    // a page that inlines pl4m-chart must have drawn real charts with it
    if (readFileSync(pages[name], "utf8").includes("/*! pl4m-chart ")) {
      const charts = await page.evaluate(() => [...document.querySelectorAll("svg.pc-svg")].map((s) => s.querySelectorAll("path, rect").length));
      if (vp === "desktop") console.log(`${name.padEnd(22)} charts  -> ${charts.length} pl4m-chart SVGs, marks per chart: ${charts.join(",")}`);
      if (!charts.length || charts.some((n) => n === 0)) problems.push(`${name}/${vp}: pl4m-chart drew nothing (${JSON.stringify(charts)})`);
    }
    if (vp === "phone" && !name.includes("deck")) {
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (over > 0) problems.push(`${name}/phone: ${over}px horizontal overflow at 390px`);
    }
    console.log(`${name.padEnd(22)} ${vp.padEnd(7)} -> docs/examples/${name}-${vp}.png  issues=${real.length} a11y=${JSON.stringify(a11y)}`);
    for (const i of real) problems.push(`${name}/${vp}: ${i}`);
    if (a11y.imgsWithoutAlt || a11y.unnamedLinks || a11y.h1s !== 1 || a11y.svgNoLabel) {
      problems.push(`${name}/${vp}: accessibility ${JSON.stringify(a11y)}`);
    }
    await context.close();
  }

  // deck: keyboard nav, a mid-deck slide, overview, and the printed PDF
  if (name.includes("deck")) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const { page, issues } = await open(context, name);
    for (let i = 0; i < 4; i++) { await page.keyboard.press("ArrowRight"); await page.waitForTimeout(150); }
    await page.waitForFunction(() => {
      const t = document.querySelector(".slide:nth-of-type(5)")?.getBoundingClientRect().top;
      return typeof t === "number" && Math.abs(t) < 4;
    });
    await page.screenshot({ path: join(out, `${name}-slide5.png`) });
    const hash = await page.evaluate(() => location.hash);
    await page.keyboard.press("o");
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(out, `${name}-overview.png`) });
    await page.keyboard.press("Escape");
    await page.pdf({ path: join(out, `${name}.pdf`), width: "1280px", height: "720px", printBackground: true });
    const pdfKiB = (statSync(join(out, `${name}.pdf`)).size / 1024).toFixed(0);
    console.log(`${name.padEnd(22)} deck    -> slide5 ${hash}, overview, ${name}.pdf (${pdfKiB} KiB)`);
    if (!/^#s/.test(hash)) problems.push(`${name}: keyboard nav did not update the hash (${hash})`);
    for (const i of issues.filter((x) => !/fonts\./.test(x))) problems.push(`${name}/nav: ${i}`);
    await context.close();
  }

  // generative: same seed -> byte-identical SVG and canvas pixels (fresh
  // contexts, motion on and off); another seed -> different; exports download.
  if (name.includes("generative")) {
    const sha = (t) => createHash("sha256").update(t).digest("hex").slice(0, 16);
    const hashes = async (seed, motion) => {
      const context = await browser.newContext({ ...VIEWPORTS.desktop, reducedMotion: motion });
      const { page, issues } = await open(context, name, `#seed=${seed}`);
      await page.waitForFunction(() => document.getElementById("flow").dataset.done === "true");
      const raw = await page.evaluate(() => ({
        shown: document.getElementById("seed-out").value,
        ...Object.fromEntries(["field", "mesh", "truchet", "rose"].map((id) => [id, document.getElementById(id).outerHTML])),
        flow: document.getElementById("flow").toDataURL("image/png"),
      }));
      await context.close();
      for (const i of issues) problems.push(`${name}/seed ${seed}: ${i}`);
      return Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, k === "shown" ? v : sha(v)]));
    };
    const a = await hashes(4242, "reduce"), b = await hashes(4242, "no-preference"), c = await hashes(4243, "reduce");
    const pieces = ["flow", "field", "mesh", "truchet", "rose"];
    for (const k of pieces) console.log(`${name.padEnd(22)} seed    -> ${k.padEnd(8)} 4242/reduce ${a[k]}  4242/motion ${b[k]}  4243 ${c[k]}`);
    if (a.shown !== "4242") problems.push(`${name}: seed not shown in the UI (${a.shown})`);
    for (const k of pieces) {
      if (a[k] !== b[k]) problems.push(`${name}: ${k} differs between two loads of the same seed`);
      if (k !== "rose" && a[k] === c[k]) problems.push(`${name}: ${k} did not change with the seed`);
    }
    // exports: one SVG and one PNG (from SVG) and the canvas PNG
    const context = await browser.newContext({ ...VIEWPORTS.desktop, reducedMotion: "reduce", acceptDownloads: true });
    const { page } = await open(context, name, "#seed=4242");
    for (const sel of ['[data-export="truchet"][data-as="svg"]', '[data-export="truchet"][data-as="png"]', '[data-export="flow"][data-as="png"]']) {
      const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 5000 }), page.click(sel)]);
      const buf = readFileSync(await dl.path());
      const ok = dl.suggestedFilename().includes("seed-4242") && (sel.includes("svg") ? buf.toString("utf8").includes("<svg") : buf.subarray(1, 4).toString() === "PNG");
      console.log(`${name.padEnd(22)} export  -> ${dl.suggestedFilename()} ${buf.length} bytes ${ok ? "ok" : "BAD"}`);
      if (!ok) problems.push(`${name}: export ${sel} produced ${dl.suggestedFilename()}`);
    }
    await context.close();
  }

  // explainer: readable with JS off; no hiding under reduced motion; with
  // motion, steps start hidden and every one is revealed by scrolling alone.
  if (name.includes("explainer")) {
    const state = (page) => page.evaluate(() => ({
      revealOn: document.documentElement.classList.contains("reveal-on"),
      steps: [...document.querySelectorAll(".reveal")].map((el) => +getComputedStyle(el).opacity),
      rough: document.querySelectorAll("svg[data-rough]").length,
    }));
    // 1. JavaScript off
    let context = await browser.newContext({ ...VIEWPORTS.phone, javaScriptEnabled: false });
    let { page } = await open(context, name);
    let st = await state(page);
    await page.screenshot({ path: join(out, `${name}-nojs-phone.png`), fullPage: true });
    const text = await page.evaluate(() => [...document.querySelectorAll(".step h2")].filter((h) => h.getBoundingClientRect().height > 0).length);
    console.log(`${name.padEnd(22)} js-off  -> revealOn=${st.revealOn} opacities=${st.steps.join(",")} headingsVisible=${text} rough=${st.rough}`);
    if (st.revealOn || st.steps.some((o) => o !== 1) || text !== st.steps.length) problems.push(`${name}: not fully readable with JS off ${JSON.stringify(st)}`);
    await context.close();
    // 2. reduced motion: nothing hidden, nothing animated, before any scroll
    context = await browser.newContext({ ...VIEWPORTS.desktop, reducedMotion: "reduce" });
    ({ page } = await open(context, name));
    st = await state(page);
    console.log(`${name.padEnd(22)} reduce  -> revealOn=${st.revealOn} opacities=${st.steps.join(",")} rough=${st.rough}`);
    if (st.revealOn || st.steps.some((o) => o !== 1) || st.rough !== 4 /* steps 1, 2, 3 and 5 carry rough.js arrows */) problems.push(`${name}: reduced motion still hides or lacks ink ${JSON.stringify(st)}`);
    await context.close();
    // 3. motion allowed: below-the-fold steps hidden at load, all shown after scrolling
    context = await browser.newContext({ ...VIEWPORTS.desktop, reducedMotion: "no-preference" });
    ({ page } = await open(context, name));
    const before = await state(page);
    const H = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y <= H; y += 300) { await page.mouse.wheel(0, 300); await page.waitForTimeout(80); }
    await page.waitForTimeout(1200);
    const after = await state(page);
    console.log(`${name.padEnd(22)} motion  -> revealOn=${before.revealOn} before=${before.steps.join(",")} after=${after.steps.join(",")}`);
    if (!before.revealOn || !before.steps.some((o) => o < 1) || after.steps.some((o) => o !== 1)) problems.push(`${name}: scroll reveal did not hide-then-show ${JSON.stringify({ before, after })}`);
    await context.close();
  }
}

// multi-page sites: screenshot the home page and one deep page, then visit
// every page in the dist at both sizes and follow every relative link.
for (const [name, dist] of Object.entries(sites)) {
  const htmlPages = [];
  const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (f.endsWith(".html")) htmlPages.push(relative(dist, p)); } };
  walk(dist);
  // deepest index page = the post
  const deep = htmlPages.filter((p) => p.endsWith("index.html")).sort((a, b) => b.split("/").length - a.split("/").length)[0];
  for (const [vp, opts] of Object.entries(VIEWPORTS)) {
    const context = await browser.newContext({ ...opts, reducedMotion: "reduce" });
    for (const rel of htmlPages) {
      const path = rel.replace(/index\.html$/, "");
      const { page, issues } = await open(context, name, path);
      const a11y = await a11yCheck(page);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (rel === "index.html") await page.screenshot({ path: join(out, `${name}-${vp}.png`), fullPage: true });
      if (rel === deep) await page.screenshot({ path: join(out, `${name}-post-${vp}.png`), fullPage: true });
      const links = await page.evaluate(() => [...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href")).filter((h) => !/^(#|[a-z]+:|\/\/)/i.test(h)));
      let broken = 0;
      for (const h of links) {
        if (h === "/") continue; // the standalone 404's link to the site root
        const r = await page.request.get(new URL(h, page.url()).href);
        if (r.status() !== 200) { broken++; problems.push(`${name}/${rel}: link ${h} -> ${r.status()}`); }
      }
      console.log(`${name.padEnd(22)} ${vp.padEnd(7)} /${path.padEnd(20)} issues=${issues.length} links=${links.length} broken=${broken} a11y=${JSON.stringify(a11y)}`);
      for (const i of issues) problems.push(`${name}/${rel}/${vp}: ${i}`);
      if (vp === "phone" && over > 0) problems.push(`${name}/${rel}: ${over}px horizontal overflow at 390px`);
      if (a11y.imgsWithoutAlt || a11y.unnamedLinks || a11y.h1s !== 1 || a11y.svgNoLabel) problems.push(`${name}/${rel}/${vp}: accessibility ${JSON.stringify(a11y)}`);
      await page.close();
    }
    await context.close();
  }
}

await browser.close();
server.close();
if (problems.length) {
  console.log(`\nFAILED:\n${problems.join("\n")}`);
  process.exit(1);
}
console.log("\nall examples rendered under the pl4m CSP with no violations or page errors");
