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
import { join, basename } from "node:path";
import { homedir } from "node:os";

const root = new URL("..", import.meta.url).pathname;
const out = join(root, "docs/examples");
mkdirSync(out, { recursive: true });
const filter = process.argv[2];

const pages = {};
for (const skill of readdirSync(join(root, "skills"))) {
  const tdir = join(root, "skills", skill, "templates");
  if (!existsSync(tdir)) continue;
  for (const f of readdirSync(tdir)) {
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

const server = createServer((req, res) => {
  const name = req.url.split("/")[1];
  if (!pages[name]) return res.writeHead(404).end();
  res.writeHead(200, { "content-type": "text/html; charset=utf-8", "content-security-policy": CSP });
  res.end(readFileSync(pages[name]));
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

async function open(context, name) {
  const page = await context.newPage();
  const issues = [];
  page.on("console", (m) => { if (m.type() === "error") issues.push(`console: ${m.text()}`); });
  page.on("pageerror", (e) => issues.push(`pageerror: ${e.message}`));
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) => console.error(`CSP violation: ${e.violatedDirective} ${e.blockedURI}`));
  });
  await page.goto(`${base}/${name}/`, { waitUntil: "networkidle" });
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
}

await browser.close();
server.close();
if (problems.length) {
  console.log(`\nFAILED:\n${problems.join("\n")}`);
  process.exit(1);
}
console.log("\nall examples rendered under the pl4m CSP with no violations or page errors");
