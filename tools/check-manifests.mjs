// Keep the plugin's manifests saying the same thing. Each host reads its own.
//
//   1. Every manifest has the same name, version and description, and the same
//      server name and URL.
//      mcp.json also keeps the server type that Agent Plugins hosts such as
//      Hermes need, and its $schema is exactly the one the Agent Plugins
//      schema requires (MCP_SCHEMA below).
//   2. release-please-config.json bumps every manifest that has a version, and
//      names no file or field that does not exist.
//   3. plugin.yaml, which Hermes reads instead of plugin.json, has the same
//      name, version and description, needs the Hermes that the plugin is built
//      for, and has the line that release-please finds its version by. The
//      window's half and its routes use the same name.
//   4. Every skill's description is valid YAML without quotes. Hermes and other
//      strict parsers refuse a plain value with ": " or " #" in it.
//
// server.json is the MCP Registry listing, not a plugin manifest. Its version
// follows the live MCP server, its name is the registry's, and the registry
// limits its description to 100 characters. So only its server URL and its
// shape are checked, and release-please must not bump it.
//
// Then the same checks run on copies that are broken on purpose, one fault
// each. Every fault must be reported, or this script fails. That proves the
// checks can fail.
//
// Usage: node tools/check-manifests.mjs [folder]   (default: this repo)
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repo = fileURLToPath(new URL("..", import.meta.url));
const NAME = "pl4m";
const URL_ = "https://app.pl4m.com/mcp";
const REGISTRY_NAME = "io.github.atitan-Inc/pl4m";
const SOURCE = ".claude-plugin/plugin.json"; // the others are compared with this one
const RELEASE_CONFIG = "release-please-config.json";
const MCP_SCHEMA = "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json"; // the $schema in mcp.json
const MCP_TYPE = "streamable-http"; // the server type in mcp.json
const HERMES = "plugin.yaml";
const HERMES_NEEDS = ">=1.1.2"; // the release that hermes/ and desktop/ are tested with
const HERMES_ROUTES = "dashboard/manifest.json";
const HERMES_WINDOW = "desktop/plugin.js";
const SEMVER = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;

const server = (key) => (m) => Object.entries(m.mcpServers ?? {}).map(([name, s]) => [name, s[key]]);
// What each file must hold. `servers` returns [name, url] pairs, `types`
// returns [name, type] pairs.
const MANIFESTS = {
  [SOURCE]: { name: (m) => m.name, version: true, descriptions: (m) => [m.description] },
  ".claude-plugin/marketplace.json": {
    name: (m) => (m.plugins?.length === 1 && m.plugins[0].name === m.name ? m.name : undefined),
    descriptions: (m) => [m.description, m.plugins?.[0]?.description],
  },
  ".cursor-plugin/plugin.json": { name: (m) => m.name, version: true, descriptions: (m) => [m.description] },
  "plugin.json": { name: (m) => m.name, version: true, descriptions: (m) => [m.description] },
  "orca-plugin.json": {
    name: (m) => m.id,
    version: true,
    descriptions: (m) => [m.description],
    servers: (m) => (m.contributes?.mcpServers ?? []).map((s) => [s.name, s.url]),
  },
  "gemini-extension.json": { name: (m) => m.name, version: true, descriptions: (m) => [m.description], servers: server("url") },
  "mcp.json": { schema: true, servers: server("url"), types: server("type") },
  ".mcp.json": { servers: server("url") },
};
// These have a version that is not the plugin's.
const OTHER_VERSIONS = new Set(["server.json", "package-lock.json"]);
const SKIP_DIRS = new Set(["node_modules", ".git", ".worktrees", "tools", "docs", "assets", "skills"]);

/** JSON files in the root and one folder down that have a version. */
function versioned(root) {
  const dirs = ["", ...readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory() && !SKIP_DIRS.has(d.name)).map((d) => `${d.name}/`)];
  return dirs
    .flatMap((dir) => readdirSync(join(root, dir)).filter((f) => f.endsWith(".json")).map((f) => dir + f))
    .filter((f) => !OTHER_VERSIONS.has(f) && typeof JSON.parse(readFileSync(join(root, f), "utf8")).version === "string");
}

export function checkManifests(root) {
  const problems = [];
  const read = (file) => {
    if (!existsSync(join(root, file))) return void problems.push(`${file}: missing`);
    try {
      return JSON.parse(readFileSync(join(root, file), "utf8"));
    } catch (e) {
      problems.push(`${file}: not JSON: ${e.message}`);
    }
  };
  const same = (file, what, got, want) => {
    if (got !== want) problems.push(`${file}: ${what} is ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
  };

  const source = read(SOURCE);
  if (!source) return problems;
  if (!SEMVER.test(source.version)) problems.push(`${SOURCE}: version ${JSON.stringify(source.version)} is not x.y.z`);
  if (!source.description) problems.push(`${SOURCE}: no description`);

  // 1. The manifests agree.
  for (const [file, spec] of Object.entries(MANIFESTS)) {
    const m = read(file);
    if (!m) continue;
    if (spec.name) same(file, "name", spec.name(m), NAME);
    if (spec.version) same(file, "version", m.version, source.version);
    for (const d of spec.descriptions?.(m) ?? []) same(file, "description", d, source.description);
    if (spec.servers) same(file, "MCP servers", JSON.stringify(spec.servers(m)), JSON.stringify([[NAME, URL_]]));
    if (spec.schema) same(file, "$schema", m.$schema, MCP_SCHEMA);
    for (const [name, type] of spec.types?.(m) ?? []) same(file, `type of server ${name}`, type, MCP_TYPE);
  }
  const registry = read("server.json");
  if (registry) {
    same("server.json", "name", registry.name, REGISTRY_NAME);
    same("server.json", "remote URLs", JSON.stringify(registry.remotes?.map((r) => r.url)), JSON.stringify([URL_]));
    if (!SEMVER.test(registry.version)) problems.push(`server.json: version ${JSON.stringify(registry.version)} is not x.y.z`);
    if (!(registry.description?.length <= 100)) problems.push("server.json: the MCP Registry takes a description of at most 100 characters");
  }

  // 2. release-please bumps every version.
  const released = read(".release-please-manifest.json");
  if (released) same(".release-please-manifest.json", 'version of "."', released["."], source.version);
  const extra = read(RELEASE_CONFIG)?.packages?.["."]?.["extra-files"] ?? [];
  const bumped = new Set(extra.filter((e) => (e.type === "json" && e.jsonpath === "$.version") || (e.type === "generic" && e.path === HERMES)).map((e) => e.path));
  const withVersion = [...versioned(root), ...(existsSync(join(root, HERMES)) ? [HERMES] : [])];
  for (const file of withVersion) {
    if (!bumped.has(file)) problems.push(`${RELEASE_CONFIG}: extra-files does not bump the version in ${file}, so a release would leave it behind`);
    if (!MANIFESTS[file] && file !== HERMES) same(file, "version", JSON.parse(readFileSync(join(root, file), "utf8")).version, source.version);
  }
  for (const e of extra) {
    const path = e.path ?? e;
    if (path === "server.json") problems.push(`${RELEASE_CONFIG}: server.json must not be bumped: its version follows the MCP server, not the plugin`);
    else if (!bumped.has(path) || !withVersion.includes(path)) problems.push(`${RELEASE_CONFIG}: extra-files entry ${path} does not name a version that exists`);
  }

  // 3. The Hermes plugin. Its plugin.yaml is ours to write, so a few plain lines are enough to read it.
  if (!existsSync(join(root, HERMES))) problems.push(`${HERMES}: missing. Hermes would install the package without the card and the panel`);
  else {
    const text = readFileSync(join(root, HERMES), "utf8");
    const value = (key) => new RegExp(`^${key}: (?:"(.*?)"|(.*?))(?: +#.*)?$`, "m").exec(text)?.slice(1).find((v) => v !== undefined);
    same(HERMES, "name", value("name"), NAME);
    same(HERMES, "version", value("version"), source.version);
    same(HERMES, "description", value("description"), source.description);
    same(HERMES, "requires_hermes", value("requires_hermes"), HERMES_NEEDS);
    // release-please's "generic" updater changes only lines with this mark, and says nothing when there is none.
    if (!/^version: \S+ +# x-release-please-version$/m.test(text)) problems.push(`${HERMES}: the version line has no "# x-release-please-version", so a release would leave it behind`);
  }
  const routes = read(HERMES_ROUTES);
  if (routes) same(HERMES_ROUTES, "name", routes.name, NAME);
  const window_ = existsSync(join(root, HERMES_WINDOW)) ? readFileSync(join(root, HERMES_WINDOW), "utf8") : "";
  same(HERMES_WINDOW, "id", /^export default \{\n {2}id: '([^']*)'/m.exec(window_)?.[1], NAME);

  // 4. Skill descriptions are plain YAML.
  for (const skill of readdirSync(join(root, "skills"))) {
    const file = `skills/${skill}/SKILL.md`;
    if (!existsSync(join(root, file))) continue;
    const value = /^---\n[\s\S]*?^description: *(.*)$/m.exec(readFileSync(join(root, file), "utf8"))?.[1];
    if (!value) problems.push(`${file}: no description on one line`);
    else if (!/^["']/.test(value) && /: | #|:$/.test(value)) problems.push(`${file}: the description has ": " or " #" in it, which is not valid YAML without quotes`);
  }
  return problems;
}

/** Copies the checked files, breaks one thing, and returns what is reported. */
function problemsWhenBroken(breakIt) {
  const dir = mkdtempSync(join(tmpdir(), "pl4m-manifests-"));
  try {
    for (const f of [...Object.keys(MANIFESTS), "server.json", RELEASE_CONFIG, ".release-please-manifest.json", "skills/pl4m/SKILL.md", HERMES, HERMES_ROUTES, HERMES_WINDOW]) {
      mkdirSync(dirname(join(dir, f)), { recursive: true });
      cpSync(join(repo, f), join(dir, f));
    }
    breakIt({
      edit(file, change) {
        const m = JSON.parse(readFileSync(join(dir, file), "utf8"));
        change(m);
        writeFileSync(join(dir, file), JSON.stringify(m));
      },
      replace(file, from, to) {
        const text = readFileSync(join(dir, file), "utf8");
        if (!text.includes(from)) throw new Error(`self-test: ${file} has no ${from}`);
        writeFileSync(join(dir, file), text.replace(from, to));
      },
      write(file, text) {
        mkdirSync(dirname(join(dir, file)), { recursive: true });
        writeFileSync(join(dir, file), text);
      },
      remove: (file) => rmSync(join(dir, file)),
    });
    return checkManifests(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const extraFiles = (c) => c.packages["."]["extra-files"];
// [what is broken, how, the file the problem must name]
const FAULTS = [
  ...Object.entries(MANIFESTS).flatMap(([file, spec]) => [
    [`${file} is missing`, (t) => t.remove(file), file],
    ...(spec.version && file !== SOURCE ? [[`${file} has another version`, (t) => t.edit(file, (m) => (m.version = "9.9.9")), file]] : []),
    ...(spec.descriptions && file !== SOURCE ? [[`${file} has another description`, (t) => t.edit(file, (m) => (m.description += " More.")), file]] : []),
    ...(spec.name ? [[`${file} has another name`, (t) => t.edit(file, (m) => (m[file === "orca-plugin.json" ? "id" : "name"] = "other")), file]] : []),
    ...(spec.version ? [[`release-please does not bump ${file}`, (t) => t.edit(RELEASE_CONFIG, (c) => extraFiles(c).splice(extraFiles(c).findIndex((e) => e.path === file), 1)), RELEASE_CONFIG]] : []),
  ]),
  ["mcp.json has another URL", (t) => t.edit("mcp.json", (m) => (m.mcpServers[NAME].url += "/")), "mcp.json"],
  ["mcp.json has no $schema", (t) => t.edit("mcp.json", (m) => delete m.$schema), "mcp.json"],
  ["mcp.json has another $schema", (t) => t.edit("mcp.json", (m) => (m.$schema = "https://example.com/x.json")), "mcp.json"],
  ["mcp.json has no server type", (t) => t.edit("mcp.json", (m) => delete m.mcpServers[NAME].type), "mcp.json"],
  [".mcp.json has another server name", (t) => t.edit(".mcp.json", (m) => (m.mcpServers = { other: m.mcpServers[NAME] })), ".mcp.json"],
  ["orca-plugin.json has another URL", (t) => t.edit("orca-plugin.json", (m) => (m.contributes.mcpServers[0].url += "/")), "orca-plugin.json"],
  ["gemini-extension.json has another URL", (t) => t.edit("gemini-extension.json", (m) => (m.mcpServers[NAME].url += "/")), "gemini-extension.json"],
  ["the marketplace entry has another description", (t) => t.edit(".claude-plugin/marketplace.json", (m) => (m.plugins[0].description = "Other")), ".claude-plugin/marketplace.json"],
  ["server.json has another URL", (t) => t.edit("server.json", (m) => (m.remotes[0].url += "/")), "server.json"],
  ["release-please bumps server.json", (t) => t.edit(RELEASE_CONFIG, (c) => extraFiles(c).push({ type: "json", path: "server.json", jsonpath: "$.version" })), RELEASE_CONFIG],
  ["release-please names a file that is gone", (t) => t.edit(RELEASE_CONFIG, (c) => extraFiles(c).push({ type: "json", path: "gone.json", jsonpath: "$.version" })), RELEASE_CONFIG],
  [".release-please-manifest.json has another version", (t) => t.edit(".release-please-manifest.json", (m) => (m["."] = "9.9.9")), ".release-please-manifest.json"],
  ["a new manifest is not in release-please", (t) => t.write(".new-plugin/plugin.json", '{"version":"0.0.1"}'), RELEASE_CONFIG],
  ["plugin.yaml is missing", (t) => t.remove(HERMES), HERMES],
  ["plugin.yaml has another name", (t) => t.replace(HERMES, "name: pl4m", "name: other"), HERMES],
  ["plugin.yaml has another version", (t) => t.replace(HERMES, /^version: \S+/m.exec(readFileSync(join(repo, HERMES), "utf8"))[0], "version: 9.9.9"), HERMES],
  ["plugin.yaml has another description", (t) => t.replace(HERMES, "description: ", "description: More. "), HERMES],
  ["plugin.yaml asks for another Hermes", (t) => t.replace(HERMES, HERMES_NEEDS, ">=1.0.0"), HERMES],
  ["release-please can't find the version in plugin.yaml", (t) => t.replace(HERMES, "# x-release-please-version", ""), HERMES],
  ["release-please does not bump plugin.yaml", (t) => t.edit(RELEASE_CONFIG, (c) => extraFiles(c).splice(extraFiles(c).findIndex((e) => e.path === HERMES), 1)), RELEASE_CONFIG],
  ["the routes for Hermes' window have another name", (t) => t.edit(HERMES_ROUTES, (m) => (m.name = "other")), HERMES_ROUTES],
  ["the half for Hermes' window has another id", (t) => t.replace(HERMES_WINDOW, "id: 'pl4m'", "id: 'other'"), HERMES_WINDOW],
  ["a skill description is not valid YAML", (t) => t.write("skills/pl4m/SKILL.md", "---\nname: pl4m\ndescription: One thing: another\n---\n"), "skills/pl4m/SKILL.md"],
];

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const target = process.argv[2] ? resolve(process.argv[2]) : repo;
  const problems = checkManifests(target);
  for (const p of problems) console.error(`FAIL  ${p}`);
  let missed = 0;
  for (const [what, breakIt, file] of FAULTS) {
    if (problemsWhenBroken(breakIt).some((p) => p.startsWith(`${file}:`))) continue;
    missed++;
    console.error(`FAIL  self-test: nothing was reported when ${what}`);
  }
  if (problems.length || missed) process.exit(1);
  console.log(`PASS  manifests agree (${Object.keys(MANIFESTS).length} files, plugin.yaml, and server.json's URL); ${FAULTS.length} broken copies were all reported`);
}
