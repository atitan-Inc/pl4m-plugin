# Contributing

Fixes and new ideas are welcome. For a security problem, follow
[SECURITY.md](SECURITY.md) instead of opening an issue or a pull request.

## Files in this repo

| Path | What it is |
|---|---|
| `skills/` | The skills, one folder each: a `SKILL.md`, plus `reference/`, `templates/`, `assets/` or `scripts/` where needed |
| `.claude-plugin/plugin.json` | The Claude Code plugin manifest |
| `.claude-plugin/marketplace.json` | The marketplace listing that `/plugin marketplace add` reads |
| `.mcp.json` | The `pl4m` MCP server entry, `https://app.pl4m.com/mcp`. Claude Code loads it as part of the plugin; you don't copy it anywhere. You sign in with OAuth on first use, so no token or key lives in this repo or in your config |
| `.cursor-plugin/plugin.json` | The Cursor plugin manifest. It loads `skills/` and `mcp.json`. Use it or a hand-written `~/.cursor/mcp.json` entry, never both |
| `plugin.json` | The [Agent Plugins](https://agent-plugins.org) manifest, which Hermes reads. Never add a `plugin.yaml` next to it: Hermes would read that instead and not load the server |
| `mcp.json` | The same server entry, for Hermes and the Cursor plugin. Hermes needs its `$schema` and `type` |
| `gemini-extension.json` | The Gemini CLI extension manifest, with the same server entry. Gemini CLI finds `skills/` by itself |
| `orca-plugin.json` | The Orca plugin manifest, with the same server entry. Orca plugins cannot carry skills yet |
| `.clawhubignore` | What to leave out of a ClawHub package. OpenClaw itself reads `.cursor-plugin/plugin.json` |
| `openai/` | The OpenAI plugin directory package: its manifest, `mcp.json` and the `get-started` skill. See [RELEASING.md](RELEASING.md#openai-plugin-directory) |
| `server.json` | The MCP Registry listing for the same remote server. Not something you install |
| `llms-install.md` | Install steps for Cline and other agents |
| `tools/` | The checks and build scripts below |
| `docs/examples/`, `docs/screenshots/` | Rendered examples, written by the scripts below |
| `docs/cli/` | Pictures for the [`@pl4m/cli`](https://www.npmjs.com/package/@pl4m/cli) page on npm |

## Set up and check

```sh
claude plugin validate .                 # manifests, skills, MCP config
npm install                              # dev-only: ajv, playwright-core
npm run build-templates                  # links.json -> index.html for each template
npm run validate                         # manifests, templates + fixtures, skill drift (tools, links, CLI), inlined-copy drift
npm run check-emails                     # contact emails are on pl4m.site
npm run build-examples                   # .src.html -> .html, site templates -> dist/
npm run render-examples                  # every example under pl4m's CSP -> docs/examples/
npm run screenshots                      # headless Chromium under pl4m's CSP -> docs/screenshots/
```

The plugin itself has no dependencies; `package.json` is only for these checks.

`render-examples` and `screenshots` need a Chromium that Playwright can find, or
`CHROMIUM=/path/to/chrome-headless-shell`. They rewrite the committed images, and
small rendering differences are normal, so commit only the images your change
affects. CI runs `npm run validate` and `npm run check-emails` only.

## How the pieces fit

- **Manifests.** Each host reads its own file. `tools/check-manifests.mjs` (part
  of `npm run validate`) keeps their name, version, description and server
  address the same, and checks that a release bumps every version.
- **Skills and the MCP server.** `tools/check-skills.mjs` (part of
  `npm run validate`) keeps every tool the skills cite in step with the MCP
  server.
- **Examples.** Most skills have a working example in `templates/*.html`, built
  from the `.src.html` next to it by `npm run build-examples`. Edit the
  `.src.html`, never the built file. `npm run render-examples` then renders it
  under the content security policy (CSP) that pl4m serves pages with.
- **Styles.** `skills/pl4m-style/` holds the shared CSS in three `@layer`s: base,
  then theme, then user overrides. Later layers win. The themes are `paper`,
  `studio`, `terminal` and `keynote`.

## Open a pull request

1. Branch from `main` and make your change.
2. Run `npm run validate`, `npm run check-emails` and `claude plugin validate .`.
3. Open a pull request against `main` with a
   [Conventional Commit](https://www.conventionalcommits.org) title, such as
   `fix(pl4m-links): escape link titles` or `docs: clarify the install steps`.
   The title becomes the commit message and decides the next version, and CI
   checks it. [RELEASING.md](RELEASING.md) explains why.

Leave version numbers and `CHANGELOG.md` alone: the release process updates them.
