// Render the README gallery: one crop per example, docs/gallery/<name>.<type>,
// each exactly 1280x800 and under 150 KB. Same setup as render-examples.mjs:
// headless Chromium over loopback WITH pl4m's content CSP, and any CSP
// violation, console error or page error fails the run.
//
// Format: PNG where Chromium's own (lossless) PNG fits under the limit, else
// JPEG at the quality in the table. Chromium does both, so this needs no image
// library. The type is fixed per page, not picked at run time, because README.md
// links to the file names. An image over the limit fails the run.
//
// The clock is fixed and motion is reduced, so a rerun gives the same pictures
// (the link-in-bio page has a countdown).
//
//   CHROMIUM=/path/to/chrome-headless-shell node tools/gallery.mjs [name-filter]
import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { readFileSync, readdirSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";

const WIDTH = 1280, HEIGHT = 800, MAX_BYTES = 150_000;
const NOW = new Date("2026-12-15T12:00:00Z");

// In README grid order. `y` is how far the page is scrolled: chosen by eye so
// no line of text is cut at the top or bottom edge. Look at the output again
// after changing a page. `quality` makes it a JPEG; without it, a PNG.
const PAGES = [
  { name: "link-in-bio", src: "pl4m-links/templates/creator/index.html", y: 50, quality: 85 },
  { name: "slide-deck", src: "pl4m-deck/templates/example-deck.html", y: 0 },
  { name: "generative-art", src: "pl4m-generative/templates/example-generative.html", y: 376, quality: 70, ready: () => document.getElementById("flow").dataset.done === "true" },
  { name: "data-report", src: "pl4m-report/templates/example-report.html", y: 213 },
  { name: "illustrated-explainer", src: "pl4m-explainer/templates/example-explainer.html", y: 443, quality: 80 },
  { name: "portfolio", src: "pl4m-links/templates/portfolio/index.html", y: 168, quality: 85 },
  { name: "small-business", src: "pl4m-links/templates/business/index.html", y: 37, quality: 85 },
  { name: "event-invite", src: "pl4m-page/templates/example-event.html", y: 15 },
  { name: "small-website", src: "pl4m-site/templates/example-site/dist/index.html", y: 0 },
];

const root = new URL("..", import.meta.url).pathname;
const out = join(root, "docs/gallery");
mkdirSync(out, { recursive: true });
const filter = process.argv[2];

// The site-page policy, as in render-examples.mjs (see the notes there).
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
  const hit = PAGES.find((p) => req.url === `/${p.name}/`);
  if (!hit) return res.writeHead(404).end();
  res.writeHead(200, { "content-type": "text/html; charset=utf-8", "content-security-policy": CSP });
  res.end(readFileSync(join(root, "skills", hit.src)));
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
  return undefined; // let playwright-core try its own default
}
// The flags make rasterizing deterministic: without them, a rerun moves a few
// pixels in the gradient pages.
const browser = await chromium.launch({ executablePath: findChromium(), headless: true, args: ["--run-all-compositor-stages-before-draw", "--disable-partial-raster", "--num-raster-threads=1"] });
const problems = [];

for (const { name, y, quality, ready } of PAGES.filter((p) => !filter || p.name.includes(filter))) {
  const context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1, reducedMotion: "reduce" });
  await context.clock.setFixedTime(NOW);
  const page = await context.newPage();
  const issues = [];
  page.on("console", (m) => { if (m.type() === "error") issues.push(`console: ${m.text()}`); });
  page.on("pageerror", (e) => issues.push(`pageerror: ${e.message}`));
  // The pages use Google Fonts: a crop in fallback fonts is a failure too.
  page.on("requestfailed", (r) => issues.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));
  page.on("response", (r) => { if (r.status() >= 400) issues.push(`HTTP ${r.status()}: ${r.url()}`); });
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) => console.error(`CSP violation: ${e.violatedDirective} ${e.blockedURI}`));
  });
  await page.goto(`${base}/${name}/`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  if (ready) await page.waitForFunction(ready);
  const at = await page.evaluate((top) => { scrollTo({ top, behavior: "instant" }); return Math.round(scrollY); }, y);
  if (at !== y) issues.push(`scrolled to ${at}, not ${y}: the page is shorter than the table expects`);
  await page.waitForTimeout(300); // a frame or two after the scroll

  const type = quality ? "jpeg" : "png";
  const buf = await page.screenshot({ type, quality });
  const file = `${name}.${quality ? "jpg" : "png"}`;
  if (buf.length >= MAX_BYTES) issues.push(`${buf.length} bytes, the limit is ${MAX_BYTES}`);
  writeFileSync(join(out, file), buf);
  console.log(`${name.padEnd(22)} y=${String(y).padEnd(5)} -> docs/gallery/${file}  ${buf.length} bytes  issues=${issues.length}`);
  for (const i of issues) problems.push(`${name}: ${i}`);
  await context.close();
}

await browser.close();
server.close();
if (problems.length) {
  console.log(`\nFAILED:\n${problems.join("\n")}`);
  process.exit(1);
}
console.log("\ngallery rendered under the pl4m CSP with no violations or page errors");
