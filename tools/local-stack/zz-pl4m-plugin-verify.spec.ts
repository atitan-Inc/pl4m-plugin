/**
 * pl4m-plugin PR #1 verification: the pl4m-links skill end to end on a local
 * stack. NOT part of hosty; lives only in a throwaway worktree.
 *
 * Flow (what the skill tells an agent to do):
 *   build.mjs -> publish_artifact over the real HTTP /mcp -> get_preview_url
 *   (the one link) -> visitor opens it signed out -> clicks (before and after
 *   the owner widens Saved data) -> counts read back -> list_site ->
 *   mount_artifact -> the site path serves, and claude.use("db") is null there.
 */
import { spawnSync } from "node:child_process";
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { expect, test, type APIRequestContext } from "@playwright/test";

import { claimHandle, fetchSite, post, put } from "../src/api.ts";
import { allowSite, makeAccount, mintPat } from "../src/db.ts";
import { HttpMcp } from "../src/mcp.ts";
import { syncNewVersions } from "../src/r2-sync.ts";
import { artifactHost, CONTENT_ORIGIN, DASHBOARD_ORIGIN, siteHost, uniqueHandle } from "../src/stack.ts";

const PLUGIN = process.env.PL4M_PLUGIN_DIR!;
const OUT = process.env.VERIFY_OUT!;
mkdirSync(OUT, { recursive: true });
const LOG = join(OUT, "verify.log");
writeFileSync(LOG, "");
function log(line: string): void {
  console.log(line);
  appendFileSync(LOG, `${line}\n`);
}
const short = (v: unknown) => JSON.stringify(v, (k, x) => (k === "content" ? "<html…>" : x));

function storeHeaders(code: string, pass: string): Record<string, string> {
  const host = artifactHost(code);
  return { host, accept: "application/json", origin: `http://${host}`, "sec-fetch-site": "same-origin", "sec-fetch-dest": "empty", cookie: `__Host-hosty_vt=${pass}` };
}
async function framePass(request: APIRequestContext, code: string): Promise<string> {
  const response = await post(request, `/v1/artifacts/by-code/${code}/frame-token`, null, {});
  expect(response.status(), await response.text()).toBe(200);
  return ((await response.json()) as { token: string }).token;
}
async function readClicks(request: APIRequestContext, code: string): Promise<Record<string, number>> {
  const pass = await framePass(request, code);
  const r = await request.get(`${CONTENT_ORIGIN}/_pl4m/db/read?path=${encodeURIComponent("clicks")}&id=verify`, {
    headers: storeHeaders(code, pass), failOnStatusCode: false, maxRedirects: 0,
  });
  const body = (await r.json()) as { docs?: { path: string; data: { n: number } }[] };
  return Object.fromEntries((body.docs ?? []).map((d) => [d.path.split("/").pop()!, d.data.n]));
}

test("pl4m-links: build, publish via MCP, count clicks on the one link, mount, null store on the site", async ({ request, browser }) => {
  test.setTimeout(240_000);

  // 1. build the creator template (click counting on) exactly as the skill says
  const built = join(OUT, "index.html");
  const b = spawnSync("node", [join(PLUGIN, "skills/pl4m-links/scripts/build.mjs"), join(PLUGIN, "skills/pl4m-links/templates/creator/links.json"), "-o", built], { encoding: "utf8" });
  log(`$ node build.mjs templates/creator/links.json -o index.html  (exit ${b.status})\n${(b.stdout + b.stderr).trim().replace(PLUGIN, "<plugin>").replace(OUT, "<out>")}`);
  expect(b.status).toBe(0);
  const html = readFileSync(built, "utf8");

  // 2. an owner on the stack's default plan, allowed a site; a throwaway PAT
  const account = await makeAccount("pl4mlinks");
  await allowSite(account.ownerId);
  const token = await mintPat(account);
  const mcp = new HttpMcp(token);
  await mcp.initialize();
  const tools = await mcp.tools();
  log(`tools/list (${tools.length}): ${tools.join(", ")}`);

  const orgs = await mcp.call("list_orgs", {});
  log(`list_orgs -> ${short(orgs)}`);

  // 3. publish_artifact(content=…), privately
  const pub = await mcp.call("publish_artifact", { content: html, title: "Juno Park — music, videos, merch" });
  const p = (pub ?? {}) as Record<string, any>;
  log(`publish_artifact -> ok=${p.ok} artifact_id=${p.artifact_id} code=${p.code} released=${p.released} taken_down=${p.taken_down} url=${p.url} warnings=${short((p.warnings ?? []).map((w: any) => w.code))}`);
  expect(p.ok, short(pub)).toBe(true);
  await syncNewVersions();

  // 4. the one link
  const link = await mcp.call("get_preview_url", { artifact_id: p.artifact_id });
  const oneLink = (link as any)?.url as string;
  log(`get_preview_url -> ${oneLink}`);
  expect(oneLink).toContain(`/a/${p.code}`);

  // 5. a signed-out visitor, before anything is opened up: refused
  const visitorCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await visitorCtx.route((url) => !/localhost|127\.0\.0\.1/.test(url.hostname), (route) => route.abort());
  // External links open in a new tab (target=_blank); close those popups, keep our own pages.
  let popups = 0;
  visitorCtx.on("page", async (opened) => { if (await opened.opener()) { popups++; await opened.close(); } });
  const v0 = await visitorCtx.newPage();
  await v0.goto(oneLink.replace(/^https?:\/\/[^/]+/, DASHBOARD_ORIGIN));
  await v0.waitForTimeout(2500);
  const restrictedFrames = await v0.locator('[data-testid="app-view-frame"]').count();
  log(`visitor opens the one link while Restricted -> artifact frame present: ${restrictedFrames > 0}`);
  await v0.close();

  // 6. owner sets general access (no MCP tool: the Share dialog's API)
  const ga = await put(request, `/v1/artifacts/${p.artifact_id}/general-access`, token, { access: "anyone_with_link" });
  log(`PUT /v1/artifacts/{id}/general-access {access: anyone_with_link} -> ${ga.status()} ${await ga.text()}`);
  const settings0 = await request.get(`${process.env.API_ORIGIN}/v1/artifacts/${p.artifact_id}/db-settings`, { headers: { authorization: `Bearer ${token}` } });
  log(`GET  /v1/artifacts/{id}/db-settings -> ${settings0.status()} ${await settings0.text()}`);

  async function visit(label: string) {
    const page = await visitorCtx.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(`${DASHBOARD_ORIGIN}/a/${p.code}`);
    const frame = page.frameLocator('[data-testid="app-view-frame"]');
    await expect(frame.locator("h1")).toHaveText("Juno Park", { timeout: 20_000 });
    // wait for the store handshake (the stats toggle is revealed only when db is non-null)
    await page.waitForTimeout(2500);
    const toggleVisible = await frame.locator(".stats-toggle").isVisible();
    for (let i = 0; i < 3; i++) await frame.locator('[data-link-id="neon-static"]').click();
    await frame.locator('[data-link-id="tee"]').click();
    await page.waitForTimeout(1500);
    log(`${label}: page rendered (new-tab popups so far: ${popups}) in the app view frame; Link stats toggle visible=${toggleVisible}; clicked neon-static x3, tee x1; page errors=${errors.length}`);
    return { page, frame, toggleVisible };
  }

  // 7. default Saved data (editors): visitor clicks must NOT be stored
  const before = await visit("visitor, Saved data at default");
  await before.page.close();
  const countsDefault = await readClicks(request, p.code);
  log(`store read clicks/* after visitor clicks at the default level -> ${JSON.stringify(countsDefault)}`);

  // 8. owner widens Saved data to `link` (no MCP tool: the Share dialog's API)
  const widen = await put(request, `/v1/artifacts/${p.artifact_id}/db-settings`, token, { write_level: "link" });
  log(`PUT /v1/artifacts/{id}/db-settings {write_level: link} -> ${widen.status()} ${await widen.text()}`);

  const after = await visit("visitor, Saved data = link");
  await after.frame.locator(".stats-toggle").click();
  await after.page.waitForTimeout(1500);
  const badges = await after.frame.locator(".pl4m-count").evaluateAll((els) =>
    Object.fromEntries(els.map((b) => [b.parentElement!.getAttribute("data-link-id"), Number(b.textContent)])),
  );
  log(`visitor presses "Link stats" -> badges ${JSON.stringify(badges)}`);
  await after.frame.locator('[data-link-id="neon-static"]').scrollIntoViewIfNeeded();
  await after.frame.locator("body").evaluate(() => window.scrollBy(0, -120));
  await after.page.waitForTimeout(300);
  await after.page.screenshot({ path: join(OUT, "verify-one-link-stats.png") });
  await after.page.close();
  const countsWidened = await readClicks(request, p.code);
  log(`store read clicks/* (independent of the page) -> ${JSON.stringify(countsWidened)}`);

  // 9. mount: list_site first, claim a handle, mount at "/", list again
  const site0 = await mcp.call("list_site", {});
  log(`list_site (before handle) -> site.url=${(site0 as any)?.site?.url ?? null} routes=${short((site0 as any)?.routes ?? [])} index=${short((site0 as any)?.site?.index ?? null)}`);
  const handle = await claimHandle(request, token, account.ownerId, uniqueHandle("juno"));
  const site1 = await mcp.call("list_site", {});
  log(`claimed handle '${handle}'; list_site -> site.url=${(site1 as any)?.site?.url} audience=${(site1 as any)?.site?.audience} index=${short((site1 as any)?.site?.index ?? null)}`);
  const mount = await mcp.call("mount_artifact", { artifact_id: p.artifact_id, path: "/" });
  log(`mount_artifact(path="/") -> ${short(mount)}`);
  expect((mount as any)?.ok, short(mount)).toBe(true);
  const site2 = await mcp.call("list_site", {});
  log(`list_site (after) -> routes=${short(((site2 as any)?.routes ?? []).map((r: any) => ({ path: r.path, artifact_id: r.artifact_id })))}`);

  const served = await fetchSite(request, siteHost(handle), "/");
  const body = await served.text();
  log(`GET http://${siteHost(handle)}/ (no credential) -> ${served.status()}, content-security-policy: ${served.headers()["content-security-policy"]}`);
  log(`  served page has the pl4m-links generator tag: ${body.includes('name="generator" content="pl4m-links 1"')}; shim tag present: ${/claude-[0-9A-F]{8}\.js/.test(body)}`);
  expect(served.status()).toBe(200);

  // 10. the site path in a real browser: does claude.use("db") resolve null?
  const anon = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true });
  await anon.route((url) => !/localhost|127\.0\.0\.1/.test(url.hostname), (route) => route.abort());
  const sp = await anon.newPage();
  const siteErrors: string[] = [];
  sp.on("pageerror", (e) => siteErrors.push(e.message));
  const siteUrl = `${new URL(CONTENT_ORIGIN).protocol}//${siteHost(handle)}/`;
  await sp.goto(siteUrl);
  await expect(sp.locator("h1")).toHaveText("Juno Park");
  const dbOnSite = await sp.evaluate(async () => {
    const c = (window as any).claude;
    if (!c || typeof c.use !== "function") return "no claude global";
    const db = await Promise.race([c.use("db"), new Promise((r) => setTimeout(() => r("timeout"), 70_000))]);
    return db === null ? "null" : typeof db;
  });
  const siteToggle = await sp.locator(".stats-toggle").isVisible();
  log(`browser at ${siteUrl}: claude.use("db") -> ${dbOnSite}; Link stats toggle visible=${siteToggle}; page errors=${siteErrors.length}`);
  for (let i = 0; i < 2; i++) await sp.locator('[data-link-id="tee"]').click();
  await sp.waitForTimeout(1000);
  await sp.evaluate(() => window.scrollTo(0, 0));
  await sp.waitForTimeout(300);
  await sp.screenshot({ path: join(OUT, "verify-site-phone.png"), fullPage: false });
  const countsAfterSite = await readClicks(request, p.code);
  log(`store read after 2 clicks on the SITE page -> ${JSON.stringify(countsAfterSite)} (unchanged = not counted on a site path)`);
  await anon.close();
  await visitorCtx.close();
});
