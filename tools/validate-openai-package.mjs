// Validator for the OpenAI plugin directory package (a folder or the built ZIP).
// Limits come from https://developers.openai.com/plugins/deploy/submission (read 2026-12-25) and
// https://developers.openai.com/plugins/deploy/submission-errors (read 2026-12-25). Where they differ, the
// stricter one is used: root `description` is 1024 (submission-errors: "`description` must be 1,024
// characters or fewer"); `interface.longDescription` is 4000 on both pages.
// Tool names in test cases are checked against the keys of `current` in tools/mcp-tools.json (a snapshot of the hosted server's tools/list).
// Schemas in tools/schemas/ are vendored from https://agent-plugins.org/schemas/1.0.0/{plugin,mcp}.schema.json (fetched 2026-12-25).
// It cannot run OpenAI's own checks (skill scan, domain verification, MCP scan, tool scan).
// Usage:
//   node tools/validate-openai-package.mjs <dir-or-zip>   validate one package
//   node tools/validate-openai-package.mjs                build in memory, validate, then run the negative fixtures
import { readFileSync, existsSync, statSync, readdirSync, mkdtempSync, mkdirSync, writeFileSync, cpSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";
import { unzipSync } from "fflate";
import { buildPackage } from "./build-openai-zip.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));

export function validatePackage(root) {
  const results = [];
  const ok = (name, detail = "") => results.push({ pass: true, name, detail });
  const bad = (name, detail = "") => results.push({ pass: false, name, detail });
  const check = (cond, name, detail = "") => (cond ? ok(name, detail) : bad(name, detail));

  const readJson = (p) => JSON.parse(readFileSync(join(root, p), "utf8"));

  // ---- schemas from agent-plugins.org (vendored copies in tools/schemas/)
  const schemaDir = join(here, "schemas");
  for (const [file, schemaFile] of [["plugin.json", "agent-plugins-plugin.schema.json"], ["mcp.json", "agent-plugins-mcp.schema.json"]]) {
    try {
      const ajv = new Ajv2020({ strict: false, allErrors: true });
      const schema = JSON.parse(readFileSync(join(schemaDir, schemaFile), "utf8"));
      const validate = ajv.compile(schema);
      // The published mcp schema sets additionalProperties:false on a server, so it rejects the
      // `extensions["com.openai"].auth` block that OpenAI's own docs require in mcp.json (their
      // example fails their schema the same way). The docs win; strip `extensions` and validate the rest.
      const doc = readJson(file);
      if (file === "mcp.json") for (const s of Object.values(doc.mcpServers ?? {})) delete s.extensions;
      const valid = validate(doc);
      check(valid, `${file} validates against agent-plugins.org 1.0.0 schema${file === "mcp.json" ? " (extensions stripped, see comment)" : ""}`, valid ? "" : JSON.stringify(validate.errors));
    } catch (e) { bad(`${file} schema check`, String(e)); }
  }

  const plugin = readJson("plugin.json");
  const mcp = readJson("mcp.json");
  const oa = plugin.extensions?.["com.openai"] ?? {};
  const ui = oa.interface ?? {};

  // ---- identity
  check(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(plugin.name) && plugin.name.length <= 64, "name: lowercase, hyphens, <=64", plugin.name);
  check(/^\d+\.\d+\.\d+$/.test(plugin.version ?? ""), "version is semver", plugin.version);
  check([...(plugin.description ?? "")].length <= 1024, "description <=1024 (submission-errors)", String([...(plugin.description ?? "")].length));
  check((plugin.author?.name ?? "").length <= 120 && (plugin.author?.email ?? "").length <= 320 && /^https:\/\//.test(plugin.author?.url ?? ""), "author fields within limits, https url");
  // One contact address: the Claude manifest is the source, and openai/plugin.json must match it.
  const contact = JSON.parse(readFileSync(new URL("../.claude-plugin/plugin.json", import.meta.url), "utf8")).author?.email;
  check(!!contact && plugin.author?.email === contact, "author.email matches .claude-plugin/plugin.json", `${plugin.author?.email} / ${contact}`);
  check(!plugin.homepage || /^https:\/\//.test(plugin.homepage) && plugin.homepage.length <= 2048, "homepage https");
  check((plugin.keywords ?? []).length <= 25, "keywords <=25", String((plugin.keywords ?? []).length));

  // ---- listing
  const len = (s) => [...(s ?? "")].length;
  check(len(ui.displayName) > 0 && len(ui.displayName) <= 30, "displayName 1..30", `${len(ui.displayName)}`);
  check(len(ui.shortDescription) > 0 && len(ui.shortDescription) <= 30, "shortDescription 1..30", `${len(ui.shortDescription)}`);
  check(len(ui.longDescription) > 0 && len(ui.longDescription) <= 4000, "longDescription 1..4000", `${len(ui.longDescription)}`);
  check(len(ui.developerName) > 0 && len(ui.developerName) <= 80, "developerName 1..80", ui.developerName);
  // submission-errors, plugin_category_unknown: the only values accepted.
  const CATEGORIES = ["Productivity", "Creativity", "Developer Tools", "Business & Operations", "Data & Analytics", "Communication", "Education & Research", "Security", "Finance", "Healthcare", "Travel", "Entertainment", "Other"];
  check(CATEGORIES.includes(ui.category), "category is one of OpenAI's categories", ui.category);
  check((ui.capabilities ?? []).length <= 20 && (ui.capabilities ?? []).every((c) => len(c) <= 120), "capabilities <=20 x <=120");
  for (const k of ["websiteURL", "supportURL", "privacyPolicyURL", "termsOfServiceURL"]) {
    const v = ui[k] ?? "";
    check(/^https:\/\/[^/@\s]+(\/|$)/.test(v) && v.length <= 1024, `${k} https, no credentials, <=1024`, v);
  }
  const dp = Array.isArray(ui.defaultPrompt) ? ui.defaultPrompt : [ui.defaultPrompt].filter(Boolean);
  check(dp.length <= 3 && dp.every((p) => len(p) <= 128) && new Set(dp).size === dp.length, "defaultPrompt <=3, each <=128, unique", dp.map(len).join(","));
  check(dp.every((p) => !/@\w/.test(p)), "defaultPrompt has no @mentions");
  // submission-errors, starter prompts: "Each prompt must be non-empty, unique ..., one line".
  check(dp.every((p) => typeof p === "string" && p.trim().length > 0 && !/[\r\n]/.test(p)), "defaultPrompt entries non-empty, one line");

  // ---- colours: WCAG contrast
  const lum = (hex) => {
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  if (ui.brandColor) { const c = contrast(ui.brandColor, "#FFFFFF"); check(/^#[0-9A-Fa-f]{6}$/.test(ui.brandColor) && c >= 2, "brandColor #RRGGBB, >=2:1 on white", c.toFixed(2)); }
  if (ui.brandColorDark) { const c = contrast(ui.brandColorDark, "#212121"); check(/^#[0-9A-Fa-f]{6}$/.test(ui.brandColorDark) && c >= 2, "brandColorDark #RRGGBB, >=2:1 on #212121", c.toFixed(2)); }

  // ---- icons
  function pngSize(buf) { return buf.readUInt32BE(0) === 0x89504e47 ? [buf.readUInt32BE(16), buf.readUInt32BE(20)] : null; }
  function svgSquare(text) {
    const vb = text.match(/viewBox="([^"]+)"/)?.[1]?.trim().split(/[\s,]+/).map(Number);
    const w = parseFloat(text.match(/<svg[^>]*\swidth="([\d.]+)/)?.[1]); const h = parseFloat(text.match(/<svg[^>]*\sheight="([\d.]+)/)?.[1]);
    if (vb && vb.length === 4) return Math.abs(vb[2] - vb[3]) < 0.01 && vb[2] >= 48 ? [vb[2], vb[3]] : null;
    return w && h && w === h && w >= 48 ? [w, h] : null;
  }
  for (const k of ["logo", "logoDark", "composerIcon", "composerIconDark"]) {
    if (!ui[k]) continue;
    const rel = ui[k];
    if (!/^\.\//.test(rel)) { bad(`${k} path starts with ./`, rel); continue; }
    const p = join(root, rel);
    if (!existsSync(p)) { bad(`${k} file exists`, rel); continue; }
    const size = statSync(p).size;
    const buf = readFileSync(p);
    let dims = null;
    if (/\.png$/i.test(rel)) dims = pngSize(buf);
    else if (/\.svg$/i.test(rel)) dims = svgSquare(buf.toString("utf8"));
    else bad(`${k} format PNG/JPEG/WebP/SVG`, rel);
    const sq = dims && dims[0] === dims[1] && dims[0] >= 48 && (/\.svg$/i.test(rel) || dims[0] <= 4096);
    check(!!sq && size <= 5 * 1024 * 1024, `${k} square, >=48px, raster <=4096, <=5MiB`, `${rel} ${dims?.join("x")} ${size}B`);
  }
  check(!!ui.logo, "primary logo present (needed to submit)");

  // ---- skills
  const skillsDir = join(root, "skills");
  const skillNames = existsSync(skillsDir) ? readdirSync(skillsDir).filter((d) => existsSync(join(skillsDir, d, "SKILL.md"))) : [];
  for (const d of skillNames) {
    const t = readFileSync(join(skillsDir, d, "SKILL.md"), "utf8");
    const fm = t.match(/^---\n([\s\S]*?)\n---/);
    const name = fm?.[1].match(/^name:\s*(.+)$/m)?.[1]?.trim();
    const desc = fm?.[1].match(/^description:\s*(.+)$/m)?.[1]?.trim();
    check(!!fm && !!name && !!desc && name === d, `skill ${d}: frontmatter has name (matches folder) and description`, `${name ?? "-"} / ${(desc ?? "").length} chars`);
  }
  if (oa.onboardingSkill) check(/^\.\//.test(oa.onboardingSkill) && existsSync(join(root, oa.onboardingSkill)), "onboardingSkill points at an included SKILL.md", oa.onboardingSkill);

  // ---- MCP
  const servers = Object.entries(mcp.mcpServers ?? {});
  check(servers.length === 1, "exactly one remote MCP server", servers.map(([n]) => n).join(","));
  for (const [n, s] of servers) {
    check(/^https:\/\//.test(s.url ?? "") && !/localhost|127\.0\.0\.1/.test(s.url), `${n}: public https url`, s.url);
    check(!s.headers || Object.keys(s.headers).length === 0, `${n}: no headers (public submissions reject non-empty headers)`);
    const a = s.extensions?.["com.openai"]?.auth;
    check(!!a && ["none", "oauth", "mixed"].includes(a.type), `${n}: auth.type set`, a?.type);
    // Every Platform tool needs a signed-in account, so the server is protected: submission says
    // "Don't set auth.type to \"none\" for a protected server", and "mixed" means some tools work signed out.
    check(a?.type === "oauth", `${n}: auth.type is oauth (protected server)`, a?.type);
    if (a && a.type !== "none") {
      check(/^https:\/\//.test(a.authorizationUrl ?? "") && /^https:\/\//.test(a.tokenUrl ?? ""), `${n}: authorizationUrl and tokenUrl are https`);
      // submission: "All OAuth endpoints must use HTTPS". The resource is the server's own URL, also https.
      check(/^https:\/\/[^/@\s]+(\/|$)/.test(a.resource ?? ""), `${n}: auth.resource is https`, a.resource);
      check(["provided", "dcr", "cimd"].includes(a.client?.mode), `${n}: client.mode`, a.client?.mode);
      if (a.client?.mode === "dcr") check(/^https:\/\//.test(a.registrationUrl ?? "") && Object.keys(a.client).length === 1, `${n}: dcr has registrationUrl and only mode in client`);
    }
  }

  // ---- review
  const tc = oa.review?.test_cases;
  check((tc?.positive ?? []).length === 5, "exactly 5 positive test cases", String(tc?.positive?.length));
  check((tc?.negative ?? []).length === 3, "exactly 3 negative test cases", String(tc?.negative?.length));
  for (const [i, c] of (tc?.positive ?? []).entries()) check(c.description && c.prompt && c.tools_triggered && c.expected_behavior && c.description.length <= 4000, `positive[${i}] has description, prompt, tools_triggered, expected_behavior`);
  const known = Object.keys(JSON.parse(readFileSync(join(here, "mcp-tools.json"), "utf8")).current);
  for (const [i, c] of (tc?.positive ?? []).entries()) {
    const names = String(c.tools_triggered ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    const unknown = names.filter((x) => !known.includes(x));
    check(names.length > 0 && unknown.length === 0, `positive[${i}] tools_triggered names only server tools`, unknown.join(","));
  }
  for (const [i, c] of (tc?.negative ?? []).entries()) check(c.description && c.prompt, `negative[${i}] has description and prompt`);
  check(typeof oa.review?.commerce === "boolean", "review.commerce declared");
  ok("NOTE review.demo_recording_url", oa.review?.demo_recording_url ? "set" : "not set in the ZIP: required before submit, enter it in the dashboard (Review details) once the video is hosted");
  check(!!oa.publication?.release_notes, "publication.release_notes present");
  check(!("test_credentials" in (oa.review ?? {})) && !("reviewer_instructions" in (oa.review ?? {})), "no test_credentials / reviewer_instructions in package");
  check(!oa.hooks && !oa.apps, "no lifecycle hooks or app references");

  // ---- secrets scan over all text files
  const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
  const secretRe = /(pl4m_pat_[A-Za-z0-9]{8,}|sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}|BEGIN [A-Z ]*PRIVATE KEY|client_secret"\s*:\s*"[^"]+|AKIA[0-9A-Z]{16})/;
  let hit = null;
  for (const f of walk(root)) { if (/\.(png|jpe?g|webp)$/i.test(f)) continue; if (secretRe.test(readFileSync(f, "utf8"))) hit = f; }
  check(!hit, "no secrets matched in any text file", hit ?? "");

  return results;
}

function unpack(zipBytes, dir) {
  for (const [name, data] of Object.entries(unzipSync(zipBytes))) {
    if (name.endsWith("/")) continue;
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), data);
  }
}

const report = (results) => {
  let fail = 0;
  for (const r of results) { if (!r.pass) fail++; console.log(`${r.pass ? "PASS" : "FAIL"}  ${r.name}${r.detail ? "  [" + r.detail + "]" : ""}`); }
  console.log(`\n${results.length - fail}/${results.length} checks passed`);
  return fail;
};

// Set a slash path ("a/b/c"; keys such as com.openai contain dots) on obj; used by the fixtures.
const setPath = (obj, path, value) => {
  const keys = path.split("/");
  const last = keys.pop();
  const target = keys.reduce((o, k) => o[k], obj);
  if (value === null) delete target[last]; else target[last] = value;
};

function runFixtures(pristineDir) {
  const fdir = join(here, "fixtures", "openai");
  let failed = 0;
  for (const f of readdirSync(fdir).filter((n) => n.endsWith(".json")).sort()) {
    const fx = JSON.parse(readFileSync(join(fdir, f), "utf8"));
    const tmp = mkdtempSync(join(tmpdir(), "openai-fixture-"));
    try {
      cpSync(pristineDir, tmp, { recursive: true });
      for (const [file, edits] of Object.entries(fx.set ?? {})) {
        const doc = JSON.parse(readFileSync(join(tmp, file), "utf8"));
        for (const [p, v] of Object.entries(edits)) setPath(doc, p, v);
        writeFileSync(join(tmp, file), JSON.stringify(doc, null, 2));
      }
      for (const [dest, src] of Object.entries(fx.copy ?? {})) {
        mkdirSync(dirname(join(tmp, dest)), { recursive: true });
        cpSync(join(fdir, src), join(tmp, dest));
      }
      const failing = validatePackage(tmp).filter((r) => !r.pass);
      const hit = failing.find((r) => r.name.includes(fx.expect));
      const pass = !!hit && failing.length === 1;
      if (!pass) failed++;
      console.log(`${pass ? "PASS" : "FAIL"}  tools/fixtures/openai/${f}: expected only "${fx.expect}" to fail; failed: ${failing.map((r) => r.name).join(" | ") || "nothing"}`);
    } finally { rmSync(tmp, { recursive: true, force: true }); }
  }
  return failed;
}

const arg = process.argv[2];
if (import.meta.url === `file://${process.argv[1]}`) {
  const tmp = mkdtempSync(join(tmpdir(), "openai-pkg-"));
  try {
    let dir = arg;
    if (!arg) { unpack(buildPackage().zip, tmp); dir = tmp; }
    else if (statSync(arg).isFile()) { unpack(new Uint8Array(readFileSync(arg)), tmp); dir = tmp; }
    let fail = report(validatePackage(dir));
    if (!arg) {
      // release-please bumps openai/plugin.json with the other manifests; catch it drifting from the release version.
      const src = JSON.parse(readFileSync(new URL("../openai/plugin.json", import.meta.url), "utf8")).version;
      const rel = JSON.parse(readFileSync(new URL("../.claude-plugin/plugin.json", import.meta.url), "utf8")).version;
      console.log(`${src === rel ? "PASS" : "FAIL"}  openai/plugin.json version matches .claude-plugin/plugin.json  [${src} / ${rel}]`);
      if (src !== rel) fail++;
    }
    if (!arg) { console.log("\nNegative fixtures (each must fail with its specific message):"); fail += runFixtures(dir); }
    process.exit(fail ? 1 : 0);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}
