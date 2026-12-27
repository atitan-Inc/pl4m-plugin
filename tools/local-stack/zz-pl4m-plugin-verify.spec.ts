/**
 * pl4m-plugin PR #1 verification: the pl4m-links skill end to end on a local
 * pl4m-app stack. NOT part of pl4m-app; tools/local-stack/drive-slot.sh copies it
 * into a throwaway pl4m-app worktree and removes it again.
 *
 * NO entitlement overrides (review r1: `allowSite()` hid that sites are paid).
 *
 *   1. FREE owner (the stack's default tier, untouched): the skill's Free path.
 *      list_orgs says may_enable_site=false; publish; the one link; storage
 *      click counts on the one link; the skill STOPS at the one link, and a
 *      mount attempt is refused with QUOTA_EXCEEDED (as is claiming a handle).
 *   2. STANDARD owner (PAID PATH, labelled): tier set through
 *      public.pl4m_set_owner_tier, the audited function
 *      scripts/admin/set-tier.sh uses -- the real plan mechanism, not a
 *      per-flag override. Claim a handle, mount at "/", the site path serves
 *      with no credential, and claude.use("db") is null there.
 */
import { spawnSync } from "node:child_process";
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { expect, test, type APIRequestContext, type Browser } from "@playwright/test";

import { claimHandle, fetchSite, post, put } from "../src/api.ts";
import { makeAccount, mintPat, setPlan, type TestAccount } from "../src/db.ts";
import { HttpMcp } from "../src/mcp.ts";
import { syncNewVersions } from "../src/r2-sync.ts";
import { API_ORIGIN, artifactHost, CONTENT_ORIGIN, DASHBOARD_ORIGIN, siteHost, uniqueHandle } from "../src/stack.ts";

test.describe.configure({ mode: "serial" });

const PLUGIN = process.env.PL4M_PLUGIN_DIR!;
const OUT = process.env.VERIFY_OUT!;
mkdirSync(OUT, { recursive: true });
const LOG = join(OUT, "verify.log");
writeFileSync(LOG, "");
function log(line: string): void {
  console.log(line);
  appendFileSync(LOG, `${line}\n`);
}
const short = (v: unknown) => JSON.stringify(v);
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
const redact = (s: string) => s.replace(UUID, "<uuid>");

function buildCreator(): string {
  const built = join(OUT, "index.html");
  const b = spawnSync("node", [join(PLUGIN, "skills/pl4m-links/scripts/build.mjs"), join(PLUGIN, "skills/pl4m-links/templates/creator/links.json"), "-o", built], { encoding: "utf8" });
  log(`$ node build.mjs templates/creator/links.json -o index.html  (exit ${b.status})\n${(b.stdout + b.stderr).trim().replace(PLUGIN, "<plugin>").replace(OUT, "<out>")}`);
  expect(b.status).toBe(0);
  return readFileSync(built, "utf8");
}

function storeHeaders(code: string, pass: string): Record<string, string> {
  const host = artifactHost(code);
  return { host, accept: "application/json", origin: `http://${host}`, "sec-fetch-site": "same-origin", "sec-fetch-dest": "empty", cookie: `__Host-pl4m_vt=${pass}` };
}
async function readClicks(request: APIRequestContext, code: string): Promise<Record<string, number>> {
  const t = await post(request, `/v1/artifacts/by-code/${code}/frame-token`, null, {});
  expect(t.status(), await t.text()).toBe(200);
  const pass = ((await t.json()) as { token: string }).token;
  const r = await request.get(`${CONTENT_ORIGIN}/_pl4m/db/read?path=clicks&id=verify`, { headers: storeHeaders(code, pass), failOnStatusCode: false, maxRedirects: 0 });
  const body = (await r.json()) as { docs?: { path: string; data: { n: number } }[] };
  return Object.fromEntries((body.docs ?? []).map((d) => [d.path.split("/").pop()!, d.data.n]));
}

async function ownerWithMcp(label: string, tier: string | null): Promise<{ account: TestAccount; token: string; mcp: HttpMcp }> {
  const account = await makeAccount(label);
  if (tier !== null) await setPlan(account.ownerId, tier); // pl4m_set_owner_tier: the real, audited plan change
  const token = await mintPat(account);
  const mcp = new HttpMcp(token);
  await mcp.initialize();
  return { account, token, mcp };
}

async function publishAndOpenUp(request: APIRequestContext, mcp: HttpMcp, token: string, html: string) {
  const p = (await mcp.call("publish_artifact", { content: html, title: "Juno Park — music, videos, merch" })) as Record<string, any>;
  // v1.2.0: no `code` in the result; `url` is `<app>/a/<code>`.
  p.code = new URL(p.url).pathname.split("/").pop();
  log(`publish_artifact -> ok=${p.ok} version_id=${p.version_id} code=${p.code} released=${p.released} taken_down=${p.taken_down} url=${p.url} warnings=${short((p.warnings ?? []).map((w: any) => w.code))}`);
  expect(p.ok, short(p)).toBe(true);
  await syncNewVersions();
  const link = (await mcp.call("get_preview_url", { artifact_id: p.artifact_id, version_id: p.version_id })) as any;
  log(`get_preview_url(version_id) -> ok=${link.ok} expires_at=${link.expires_at}; get_artifact url -> ${((await mcp.call("get_artifact", { artifact_id: p.artifact_id })) as any).url}`);
  expect(link.ok, short(link)).toBe(true);
  const ga = await put(request, `/v1/artifacts/${p.artifact_id}/general-access`, token, { access: "anyone_with_link" });
  log(`PUT .../general-access {access: anyone_with_link} -> ${ga.status()} ${await ga.text()}`);
  return p;
}

async function visitOneLink(browser: Browser, code: string, label: string, popups: { n: number }) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.route((url) => !/localhost|127\.0\.0\.1/.test(url.hostname), (route) => route.abort());
  ctx.on("page", async (opened) => { if (await opened.opener()) { popups.n++; await opened.close(); } });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${DASHBOARD_ORIGIN}/a/${code}`);
  const frame = page.frameLocator('[data-testid="app-view-frame"]');
  await expect(frame.locator("h1")).toHaveText("Juno Park", { timeout: 20_000 });
  await page.waitForTimeout(2500);
  const toggleVisible = await frame.locator(".stats-toggle").isVisible();
  for (let i = 0; i < 3; i++) await frame.locator('[data-link-id="neon-static"]').click();
  await frame.locator('[data-link-id="tee"]').click();
  await page.waitForTimeout(1500);
  log(`${label}: one link rendered in the app view frame (signed out); Link stats toggle visible=${toggleVisible}; clicked neon-static x3, tee x1 (new-tab popups: ${popups.n}); page errors=${errors.length}`);
  return { ctx, page, frame };
}

test("FREE owner: publish, one link, click counts; the skill stops at the one link and a mount is refused", async ({ request, browser }) => {
  test.setTimeout(180_000);
  log("=== 1. FREE owner (stack default tier, no overrides) ===");
  const html = buildCreator();
  const { account, token, mcp } = await ownerWithMcp("pl4mfree", null);
  const tools = await mcp.tools();
  log(`tools/list (${tools.length}): ${tools.join(", ")}`);
  const orgs = (await mcp.call("list_orgs", {})) as any;
  const me = orgs.owners[0];
  log(`list_orgs -> releases_on_publish=${me.releases_on_publish} may_claim_handle=${me.may_claim_handle} may_enable_site=${me.may_enable_site}`);
  expect(me.may_enable_site).toBe(false);
  log("skill (pl4m §4, pl4m-links step 6): may_enable_site=false -> stop at the one link; a public site address needs Standard or higher");

  const p = await publishAndOpenUp(request, mcp, token, html);
  const settings0 = await request.get(`${API_ORIGIN}/v1/artifacts/${p.artifact_id}/db-settings`, { headers: { authorization: `Bearer ${token}` } });
  log(`GET .../db-settings -> ${settings0.status()} ${await settings0.text()}`);

  const popups = { n: 0 };
  const v1 = await visitOneLink(browser, p.code, "visitor, Saved data at default", popups);
  await v1.ctx.close();
  log(`store read clicks/* at the default level -> ${short(await readClicks(request, p.code))}`);
  const widen = await put(request, `/v1/artifacts/${p.artifact_id}/db-settings`, token, { write_level: "link" });
  log(`PUT .../db-settings {write_level: link} -> ${widen.status()} ${await widen.text()}`);
  const v2 = await visitOneLink(browser, p.code, "visitor, Saved data = link", popups);
  await v2.frame.locator(".stats-toggle").click();
  await v2.page.waitForTimeout(1500);
  const badges = await v2.frame.locator(".pl4m-count").evaluateAll((els) => Object.fromEntries(els.map((b) => [b.parentElement!.getAttribute("data-link-id"), Number(b.textContent)])));
  log(`visitor presses "Link stats" -> badges ${short(badges)}`);
  await v2.frame.locator('[data-link-id="neon-static"]').scrollIntoViewIfNeeded();
  await v2.frame.locator("body").evaluate(() => window.scrollBy(0, -120));
  await v2.page.waitForTimeout(300);
  await v2.page.screenshot({ path: join(OUT, "verify-one-link-stats.png") });
  await v2.ctx.close();
  const counts = await readClicks(request, p.code);
  log(`store read clicks/* (independent of the page) -> ${short(counts)}`);
  expect(counts).toEqual({ "neon-static": 3, tee: 1 });

  // What happens if an agent ignores the skill and tries anyway:
  const site = (await mcp.call("list_site", {})) as any;
  log(`list_site -> site.url=${site.site?.url ?? null}`);
  const mount = (await mcp.call("mount_artifact", { artifact_id: p.artifact_id, path: "/" })) as any;
  log(`mount_artifact(path="/") on Free -> ok=${mount.ok} ${short(mount.errors?.[0] ?? mount)}`);
  expect(mount.ok).toBe(false);
  expect(mount.errors[0].code).toBe("QUOTA_EXCEEDED");
  const claim = await put(request, `/v1/owners/${account.ownerId}/handle`, token, { handle: uniqueHandle("juno") });
  const claimBody = await claim.text();
  log(`PUT /v1/owners/<uuid>/handle on Free -> ${claim.status()} ${redact(claimBody)}`);
  expect(claim.status()).toBe(402);
  expect(JSON.parse(claimBody).errors[0].code).toBe("QUOTA_EXCEEDED");
});

test("STANDARD owner (PAID PATH, tier via pl4m_set_owner_tier): mount, the site serves, and claude.use(\"db\") is null there", async ({ request, browser }) => {
  test.setTimeout(180_000);
  log("=== 2. STANDARD owner -- PAID PATH (tier set with public.pl4m_set_owner_tier, the audited plan change; no per-flag override) ===");
  const html = buildCreator();
  const { account, token, mcp } = await ownerWithMcp("pl4mstd", "standard");
  const me = ((await mcp.call("list_orgs", {})) as any).owners[0];
  log(`list_orgs -> releases_on_publish=${me.releases_on_publish} may_claim_handle=${me.may_claim_handle} may_enable_site=${me.may_enable_site}`);
  expect(me.may_enable_site).toBe(true);
  const p = await publishAndOpenUp(request, mcp, token, html);
  const widen = await put(request, `/v1/artifacts/${p.artifact_id}/db-settings`, token, { write_level: "link" });
  log(`PUT .../db-settings {write_level: link} -> ${widen.status()}`);

  const site0 = (await mcp.call("list_site", {})) as any;
  log(`list_site (before handle) -> site.url=${site0.site?.url ?? null} routes=${short(site0.routes ?? [])} index=${short(site0.site?.index ?? null)}`);
  const handle = await claimHandle(request, token, account.ownerId, uniqueHandle("juno"));
  const site1 = (await mcp.call("list_site", {})) as any;
  log(`claimed handle; list_site -> site.url=${site1.site?.url} audience=${site1.site?.audience} index=${short(site1.site?.index ?? null)}`);
  const mount = (await mcp.call("mount_artifact", { artifact_id: p.artifact_id, path: "/" })) as any;
  log(`mount_artifact(path="/") on Standard -> ok=${mount.ok} path=${mount.path} artifact_id=${mount.artifact_id}`);
  expect(mount.ok, short(mount)).toBe(true);

  const served = await fetchSite(request, siteHost(handle), "/");
  const body = await served.text();
  log(`GET http://<handle>.localhost/ (no credential) -> ${served.status()}; generator tag: ${body.includes('content="pl4m-links 1"')}; shim tag: ${/claude-[0-9A-F]{8}\.js/.test(body)}`);
  log(`  content-security-policy: ${served.headers()["content-security-policy"]}`);
  expect(served.status()).toBe(200);

  const before = await readClicks(request, p.code);
  const anon = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true });
  await anon.route((url) => !/localhost|127\.0\.0\.1/.test(url.hostname), (route) => route.abort());
  const sp = await anon.newPage();
  const siteErrors: string[] = [];
  sp.on("pageerror", (e) => siteErrors.push(e.message));
  await sp.goto(`${new URL(CONTENT_ORIGIN).protocol}//${siteHost(handle)}/`);
  await expect(sp.locator("h1")).toHaveText("Juno Park");
  const dbOnSite = await sp.evaluate(async () => {
    const c = (window as any).claude;
    if (!c || typeof c.use !== "function") return "no claude global";
    const db = await Promise.race([c.use("db"), new Promise((r) => setTimeout(() => r("timeout"), 70_000))]);
    return db === null ? "null" : typeof db;
  });
  const siteToggle = await sp.locator(".stats-toggle").isVisible();
  log(`browser on the site path: claude.use("db") -> ${dbOnSite}; Link stats toggle visible=${siteToggle}; page errors=${siteErrors.length}`);
  expect(dbOnSite).toBe("null");
  for (let i = 0; i < 2; i++) await sp.locator('[data-link-id="tee"]').click();
  await sp.waitForTimeout(1000);
  await sp.evaluate(() => window.scrollTo(0, 0));
  await sp.waitForTimeout(300);
  await sp.screenshot({ path: join(OUT, "verify-site-phone.png") });
  const after = await readClicks(request, p.code);
  log(`store before/after 2 clicks on the SITE page -> ${short(before)} / ${short(after)} (unchanged = not counted on a site path)`);
  expect(after).toEqual(before);
  await anon.close();
});
