// Keep skills/pl4m from drifting away from the MCP server it teaches.
//
//   1. skills/pl4m/SKILL.md is at most 1,500 words (counted like `wc -w`).
//   2. Every `tool_name(` cited in skills/pl4m/**/*.md is a tool in
//      tools/mcp-tools.json (current or planned), and every `name=` argument
//      written inside such a call is one that tool takes.
//   3. A planned tool, or a planned argument of a current tool, appears only
//      on a line that also says "when available". An argument only the local
//      stdio server takes (`stdio_only`) appears only on a line that says
//      "stdio": `current` is the hosted schema.
//   4. Every relative link inside skills/pl4m resolves, and so does its
//      #anchor when it names a heading in a Markdown file.
//   5. Every `pl4m <command> --flag` cited is in `pl4m --help`
//      (tools/pl4m-cli-help.txt, captured from the installed CLI).
//
// Checks 2 (snake_case names only), 4 and 5 also run on every other skill.
//
// Then the same checks run on tools/fixtures/skills-drift/, which is broken
// on purpose: each check must report at least one problem there, or this
// script fails. That proves the checks can fail.
//
// Zero dependencies: node:fs and node:path only.
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, dirname, relative, resolve } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const tools = JSON.parse(readFileSync(join(root, "tools/mcp-tools.json"), "utf8"));
const MAX_WORDS = 1500;
const MARKER = /when available/i;
const STDIO = /stdio/i;

function mdFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...mdFiles(p));
    else if (name.endsWith(".md")) out.push(p);
  }
  return out.sort();
}

export const wordCount = (text) => text.split(/\s+/).filter(Boolean).length;

// GitHub's heading slug, close enough for the headings we write: lowercase,
// drop everything but letters, digits, spaces, '-' and '_', spaces to '-'.
const slug = (heading) =>
  heading.trim().toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, "").replace(/ /g, "-");

function anchorsOf(file) {
  const seen = new Map();
  const out = new Set();
  let fence = false;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    if (/^\s*```/.test(line)) fence = !fence;
    const m = !fence && /^#{1,6}\s+(.*)$/.exec(line);
    if (!m) continue;
    const base = slug(m[1]);
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    out.add(n ? `${base}-${n}` : base);
  }
  return out;
}

export function checkTools(files, base, { strict = true, list = tools } = {}) {
  const current = list.current;
  const planned = new Set(list.planned);
  const notTools = new Set(list.not_tools);
  const plannedArgs = list.planned_args ?? {};
  const stdioOnly = list.stdio_only ?? {};
  const problems = [];
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    const lineOf = (index) => text.slice(0, index).split("\n").length;
    const lineText = (n) => text.split("\n")[n - 1];
    const where = (index) => `${relative(base, file)}:${lineOf(index)}`;

    // `name(args…)` inside one code span. Args may wrap onto the next line.
    for (const m of text.matchAll(/`([a-z][a-z0-9_]*)\(([^`]*)`/g)) {
      const [, name, args] = m;
      if (notTools.has(name)) continue;
      const marked = MARKER.test(lineText(lineOf(m.index)));
      if (planned.has(name)) {
        if (!marked) problems.push(`${where(m.index)}: planned tool \`${name}\` on a line without "when available"`);
        continue;
      }
      if (!(name in current)) {
        // Outside the core skill, `getStroke(` or `rough.svg(` are library
        // calls, not MCP tools: only snake_case names are taken as tool claims.
        if (!strict && !name.includes("_")) continue;
        problems.push(`${where(m.index)}: \`${name}(\` is not a tool in tools/mcp-tools.json`);
        continue;
      }
      // Keyword arguments only (`x=`), and only outside quoted strings.
      const bare = args.replace(/"[^"]*"|'[^']*'/g, '""');
      for (const a of bare.matchAll(/([a-z_][a-z0-9_]*)\s*=/g)) {
        const arg = a[1];
        if (current[name].includes(arg)) continue;
        if ((stdioOnly[name] ?? []).includes(arg)) {
          if (!STDIO.test(lineText(lineOf(m.index)))) problems.push(`${where(m.index)}: stdio-only argument \`${name}(${arg}=)\` on a line without "stdio"`);
          continue;
        }
        if ((plannedArgs[name] ?? []).includes(arg)) {
          if (!marked) problems.push(`${where(m.index)}: planned argument \`${name}(${arg}=)\` on a line without "when available"`);
        } else {
          problems.push(`${where(m.index)}: \`${name}\` takes no argument \`${arg}\``);
        }
      }
    }

    // A planned tool named without a call, e.g. `list_folders`.
    for (const m of text.matchAll(/`([a-z][a-z0-9_]*)`/g)) {
      if (planned.has(m[1]) && !MARKER.test(lineText(lineOf(m.index)))) {
        problems.push(`${where(m.index)}: planned tool \`${m[1]}\` on a line without "when available"`);
      }
    }
  }
  return problems;
}

export function checkLinks(files, base) {
  const problems = [];
  for (const file of files) {
    const text = readFileSync(file, "utf8").replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]*`/g, "");
    for (const m of text.matchAll(/\]\(([^)\s]+)\)/g)) {
      const href = m[1];
      if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith("//")) continue; // external
      const [path, anchor] = href.split("#");
      const target = path ? resolve(dirname(file), path) : file;
      if (!existsSync(target)) {
        problems.push(`${relative(base, file)}: link \`${href}\` → ${relative(base, target)} does not exist`);
        continue;
      }
      if (anchor && target.endsWith(".md") && !anchorsOf(target).has(anchor)) {
        problems.push(`${relative(base, file)}: link \`${href}\` → no heading #${anchor} in ${relative(base, target)}`);
      }
    }
  }
  return problems;
}

// Every `pl4m <command> … --flag` cited in a code span or fenced block must
// be a command and flags that `pl4m --help` lists (snapshot in
// tools/pl4m-cli-help.txt, from the installed CLI).
const help = readFileSync(join(root, "tools/pl4m-cli-help.txt"), "utf8");
const helpCommands = new Set([...help.matchAll(/^\s+pl4m ([a-z]+)(?: ([a-z|]+))?/gm)].flatMap(([, a, b]) => [a, ...(b ? b.split("|").map((x) => `${a} ${x}`) : [])]));
const helpFlags = new Set([...help.matchAll(/--[a-z][a-z-]*/g)].map((m) => m[0]));
export function checkCli(files, base) {
  const problems = [];
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    const fenced = [...text.matchAll(/```[^\n]*\n([\s\S]*?)```/g)].map((m) => m[1]).join("\n");
    const spans = [...text.replace(/```[\s\S]*?```/g, "").matchAll(/`(pl4m [^`]+)`/g), ...fenced.matchAll(/^\s*\$?\s*(pl4m [^\n]+)$/gm)];
    for (const m of spans) {
      const cmd = m[1].replace(/\s#.*$/, "").replace(/\s+/g, " "); // a code span may wrap
      const words = cmd.split(/\s+/);
      const sub = words[1];
      if (!sub || sub.startsWith("-") || /[^a-z]/.test(sub)) continue; // `pl4m --help`, `pl4m-style`
      const two = `${sub} ${words[2]}`;
      if (!helpCommands.has(sub) && !helpCommands.has(two)) problems.push(`${relative(base, file)}: \`pl4m ${sub}\` is not a command in pl4m --help`);
      if (sub === "site" && !helpCommands.has(two)) problems.push(`${relative(base, file)}: \`pl4m ${two}\` is not a command in pl4m --help`);
      for (const f of cmd.matchAll(/--[a-z][a-z-]*/g)) if (!helpFlags.has(f[0])) problems.push(`${relative(base, file)}: flag \`${f[0]}\` (in \`${cmd.trim()}\`) is not in pl4m --help`);
    }
  }
  return problems;
}

export function checkWords(skillFile, base, max = MAX_WORDS) {
  const n = wordCount(readFileSync(skillFile, "utf8"));
  return { n, problems: n > max ? [`${relative(base, skillFile)}: ${n} words, over the ${max}-word limit`] : [] };
}

function run(dir, maxWords, list = tools) {
  const files = mdFiles(dir);
  const words = checkWords(join(dir, "SKILL.md"), root, maxWords);
  return { files, words, tools: checkTools(files, root, { list }), links: checkLinks(files, root), cli: checkCli(files, root) };
}

let failed = false;

// The real skill: every check must be clean.
const real = run(join(root, "skills/pl4m"), MAX_WORDS);
for (const [label, problems] of [["words", real.words.problems], ["tools", real.tools], ["links", real.links], ["cli", real.cli]]) {
  console.log(`${problems.length ? "FAIL" : "PASS"}  skills/pl4m ${label}${label === "words" ? ` (${real.words.n} / ${MAX_WORDS})` : ""}`);
  for (const p of problems) console.log(`        ${p}`);
  if (problems.length) failed = true;
}
console.log(`      ${real.files.length} files, ${Object.keys(tools.current).length} current tools from ${tools.source.repo}@${tools.source.commit}`);

// Every other skill: tool names it cites, its links and anchors, its CLI.
const others = readdirSync(join(root, "skills")).filter((d) => d !== "pl4m" && existsSync(join(root, "skills", d, "SKILL.md")));
const otherFiles = others.flatMap((d) => mdFiles(join(root, "skills", d)));
for (const [label, problems] of [
  ["tools", checkTools(otherFiles, root, { strict: false })],
  ["links", checkLinks(otherFiles, root)],
  ["cli", checkCli(otherFiles, root)],
]) {
  console.log(`${problems.length ? "FAIL" : "PASS"}  other skills ${label} (${others.length} skills, ${otherFiles.length} files)`);
  for (const p of problems) console.log(`        ${p}`);
  if (problems.length) failed = true;
}

// The broken fixture: every check must catch something. Its SKILL.md is
// short, so the word check runs with a limit it is known to exceed. The real
// list may have nothing planned, so the fixture adds placeholder planned
// names (tools/fixtures/skills-drift/planned.json) to keep the
// "when available" check tested.
const fixturePlanned = JSON.parse(readFileSync(join(root, "tools/fixtures/skills-drift/planned.json"), "utf8"));
const fixtureList = {
  ...tools,
  planned: [...tools.planned, ...fixturePlanned.planned],
  planned_args: { ...tools.planned_args, ...fixturePlanned.planned_args },
};
const fixture = run(join(root, "tools/fixtures/skills-drift"), 20, fixtureList);
for (const [label, problems] of [["words", fixture.words.problems], ["tools", fixture.tools], ["links", fixture.links], ["cli", fixture.cli]]) {
  const ok = problems.length > 0;
  console.log(`${ok ? "PASS" : "FAIL"}  fixture rejected by ${label} (${problems.length} problem${problems.length === 1 ? "" : "s"}, expected ≥ 1)`);
  if (!ok) failed = true;
}
// Each deliberate mistake in the fixture, by kind, must be among them.
const expected = [
  /`publish_artefact\(` is not a tool/,
  /`share` takes no argument `public`/,
  /`get_artifact` takes no argument `title`/,
  /planned tool `example_planned_tool` on a line without/,
  /planned tool `example_listed_tool` on a line without/,
  /planned argument `publish_artifact\(example_arg=\)` on a line without/,
  /stdio-only argument `publish_artifact\(file_path=\)` on a line without "stdio"/,
  /missing\.md does not exist/,
  /no heading #no-such-heading/,
  /flag `--description`/,
  /`pl4m deploy` is not a command/,
];
const all = [...fixture.tools, ...fixture.links, ...fixture.cli];
for (const re of expected) {
  const hit = all.some((p) => re.test(p));
  if (!hit) {
    console.log(`FAIL  fixture: expected a problem matching ${re}`);
    failed = true;
  }
}
const allowed = ["update_artifact", "list_artifacts", "move_artifact"]; // used correctly in the fixture
if (all.filter((p) => p.includes("stdio-only argument")).length !== 1) {
  console.log("FAIL  fixture: expected exactly one stdio-only problem (the stdio-marked line is correct)");
  failed = true;
}
for (const name of allowed) {
  if (all.some((p) => p.includes(`\`${name}`))) {
    console.log(`FAIL  fixture: a correct use of \`${name}\` was flagged`);
    failed = true;
  }
}

console.log(failed ? "\ncheck-skills failed" : "\ncheck-skills passed");
process.exit(failed ? 1 : 0);
