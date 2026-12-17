// Validate every template's links.json against reference/links.schema.json
// with Ajv (an independent JSON Schema implementation), and cross-check that
// build.mjs's own validator agrees -- including on deliberately broken
// fixtures, which both must reject.
import Ajv from "ajv";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { validate as buildValidate, semanticChecks } from "../skills/pl4m-links/scripts/build.mjs";

const root = new URL("..", import.meta.url).pathname;
const schema = JSON.parse(readFileSync(join(root, "skills/pl4m-links/reference/links.schema.json"), "utf8"));
const ajv = new Ajv({ allErrors: true, strict: false });
const ajvValidate = ajv.compile(schema);

const cases = [
  ...readdirSync(join(root, "skills/pl4m-links/templates")).map((t) => ({ file: `skills/pl4m-links/templates/${t}/links.json`, expect: "valid" })),
  ...readdirSync(join(root, "tools/fixtures")).filter((f) => f.endsWith(".json")).map((f) => ({ file: `tools/fixtures/${f}`, expect: "invalid" })),
];
let failed = 0;
for (const { file, expect } of cases) {
  const data = JSON.parse(readFileSync(join(root, file), "utf8"));
  const ajvOk = ajvValidate(data);
  const ours = buildValidate(schema, data);
  const semantic = ours.length ? { errors: [], warnings: [] } : semanticChecks(data);
  const oursOk = ours.length === 0 && semantic.errors.length === 0;
  const verdict = ajvOk && oursOk ? "valid" : "invalid";
  const agree = expect === "invalid" ? !oursOk : ajvOk === oursOk;
  const pass = verdict === expect && agree;
  if (!pass) failed++;
  console.log(`${pass ? "PASS" : "FAIL"}  ${file}: ajv=${ajvOk ? "valid" : "invalid"} build.mjs=${oursOk ? "valid" : "invalid"} (expected ${expect})`);
  if (!ajvOk) console.log(`        ajv: ${ajvValidate.errors.slice(0, 2).map((e) => `${e.instancePath || "/"} ${e.message}`).join("; ")}`);
  if (!oursOk) console.log(`        build.mjs: ${[...ours, ...semantic.errors].slice(0, 2).join("; ")}`);
  for (const w of semantic.warnings) console.log(`        warning: ${w}`);
}
console.log(failed ? `\n${failed} case(s) failed` : `\nall ${cases.length} cases passed`);
process.exit(failed ? 1 : 0);
