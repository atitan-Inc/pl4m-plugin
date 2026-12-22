// Render every template in headless Chromium (playwright-core, a throwaway
// profile, nothing installed into a real browser) at desktop and phone sizes,
// served over loopback WITH the content CSP pl4m's serve Worker sends
// (pl4m-app origin/main workers/serve/src/headers.ts, buildCsp), so a page that
// would break on pl4m breaks here. Fails on any CSP violation or page error.
//
// Then exercises click counting twice: with a stand-in for the store
// `claude.use("db")` returns on an artifact host, and with `null`, which is
// what it returns on a site path / draft host (runtime/src/shim/install.ts).
//
//   CHROMIUM=/path/to/chrome-headless-shell node tools/screenshots.mjs
import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { readFileSync, readdirSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";

const root = new URL("..", import.meta.url).pathname;
const tdir = join(root, "skills/pl4m-links/templates");
const out = join(root, "docs/screenshots");
mkdirSync(out, { recursive: true });

// The site-page policy: buildCsp() minus frame-ancestors (a site route carries
// none). SCRIPT_CDNS and the runtime origin are omitted from script/style/
// connect/font-src: these pages load no third-party script, so leaving them
// out only makes the check stricter. (The real header, read off a local
// stack's site route, is in docs/verification/local-stack-run.log.)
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
  const file = join(tdir, name, "index.html");
  if (!name || !existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { "content-type": "text/html; charset=utf-8", "content-security-policy": CSP });
  res.end(readFileSync(file));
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
const browser = await chromium.launch({ executablePath: findChromium(), headless: true });
const VIEWPORTS = { desktop: { width: 1280, height: 900, deviceScaleFactor: 1 }, phone: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true } };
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

const templates = readdirSync(tdir).filter((t) => existsSync(join(tdir, t, "index.html")));
for (const name of templates) {
  for (const [vp, opts] of Object.entries(VIEWPORTS)) {
    const context = await browser.newContext({ viewport: { width: opts.width, height: opts.height }, deviceScaleFactor: opts.deviceScaleFactor, isMobile: opts.isMobile, hasTouch: opts.hasTouch, reducedMotion: "reduce" });
    const { page, issues } = await open(context, name);
    // Fonts load from Google; ignore a failure to reach it but not a CSP block.
    const real = issues.filter((i) => !/fonts\.(googleapis|gstatic)\.com.*net::/.test(i));
    const file = join(out, `${name}-${vp}.png`);
    await page.screenshot({ path: file, fullPage: true });
    const a11y = await page.evaluate(() => ({
      imgsWithoutAlt: [...document.images].filter((i) => !i.hasAttribute("alt")).length,
      // accessible name: text, aria-label, or the alt of an image inside it
      unnamedLinks: [...document.querySelectorAll("a")].filter((a) => !(a.textContent.trim() || a.getAttribute("aria-label") || [...a.querySelectorAll("img")].some((i) => i.alt.trim()))).length,
      smallTargets: [...document.querySelectorAll("a.btn, a.social, a.chip, button")].filter((el) => { const r = el.getBoundingClientRect(); return r.width && (r.height < 36 || r.width < 36); }).length,
    }));
    console.log(`${name.padEnd(10)} ${vp.padEnd(7)} -> docs/screenshots/${name}-${vp}.png  issues=${real.length} imgs-without-alt=${a11y.imgsWithoutAlt} unnamed-links=${a11y.unnamedLinks} small-targets=${a11y.smallTargets}`);
    for (const i of real) problems.push(`${name}/${vp}: ${i}`);
    if (a11y.imgsWithoutAlt || a11y.unnamedLinks) problems.push(`${name}/${vp}: accessibility ${JSON.stringify(a11y)}`);
    await context.close();
  }
}

// --- click counting, against a stand-in store --------------------------------
for (const mode of ["store", "null"]) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.addInitScript((mode) => {
    const docs = new Map();
    const snap = (id, data) => ({ id, exists: data !== undefined, data: () => data });
    const db = {
      doc: (path) => ({ get: async () => snap(path.split("/").pop(), docs.get(path)), set: async (d) => void docs.set(path, d) }),
      collection: (c) => ({ get: async () => ({ docs: [...docs].filter(([p]) => p.startsWith(c + "/")).map(([p, d]) => snap(p.split("/").pop(), d)) }) }),
    };
    window.claude = { use: async (name) => (name === "db" && mode === "store" ? db : null) };
  }, mode);
  // Stop clicks from navigating anywhere; we only want the counting.
  await context.route(/^(?!http:\/\/127\.0\.0\.1)/, (route) => route.abort());
  const { page, issues } = await open(context, "creator");
  await page.evaluate(() => document.querySelectorAll("a[data-link-id]").forEach((a) => a.removeAttribute("target")));
  await page.evaluate(() => document.addEventListener("click", (e) => e.preventDefault()));
  for (let i = 0; i < 3; i++) await page.click('[data-link-id="neon-static"]');
  await page.click('[data-link-id="tee"]');
  await page.waitForTimeout(200);
  const toggleVisible = await page.isVisible(".stats-toggle");
  let counts = null;
  if (toggleVisible) {
    await page.click(".stats-toggle");
    await page.waitForTimeout(200);
    counts = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll(".pl4m-count")].map((b) => [b.parentElement.getAttribute("data-link-id"), Number(b.textContent)])));
    await page.screenshot({ path: join(out, "creator-stats.png"), clip: { x: 0, y: 0, width: 1280, height: 900 } });
  }
  console.log(`clicks (${mode === "store" ? "claude.use(\"db\") -> store" : "claude.use(\"db\") -> null, as on a site path"}): stats toggle visible=${toggleVisible} counts=${JSON.stringify(counts)} page issues=${issues.filter((x) => !/net::ERR_FAILED/.test(x)).length}`);
  if (mode === "store" && JSON.stringify(counts) !== JSON.stringify({ "neon-static": 3, tee: 1 })) problems.push(`click counting: got ${JSON.stringify(counts)}`);
  if (mode === "null" && toggleVisible) problems.push("click counting: stats toggle shown with no store");
  // ERR_FAILED is this test's own route.abort() of every non-loopback request.
  for (const i of issues.filter((x) => !/net::ERR_FAILED/.test(x))) problems.push(`clicks/${mode}: ${i}`);
  await context.close();
}

await browser.close();
server.close();
if (problems.length) {
  console.log(`\nFAILED:\n${problems.join("\n")}`);
  process.exit(1);
}
console.log("\nall templates rendered under the pl4m CSP with no violations or page errors");
