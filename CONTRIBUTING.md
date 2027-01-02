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
| `plugin.yaml`, `__init__.py` | The Hermes plugin, for Hermes 1.1.2 or newer: its manifest, and what it declares. Hermes reads `plugin.yaml` instead of `plugin.json`, and doesn't load the server in `mcp.json` then. The person connects it with one click |
| `hermes/` | The Hermes plugin's Python half: which files may be shown, the cards, and the viewer process |
| `dashboard/` | Its routes for the window, and the only place that may import more of Hermes than `hermes_sdk` |
| `desktop/plugin.js` | Its window half: the card, the side panel and the settings page. Hermes loads this file as it is, so there is no build, and it has to be one file |
| `tests/` | Tests for these, for Python and for the window half |
| `plugin.json` | The [Agent Plugins](https://agent-plugins.org) manifest, for other hosts that read that format |
| `mcp.json` | The same server entry, for those hosts and the Cursor plugin. They need its `$schema` and `type` |
| `gemini-extension.json` | The Gemini CLI extension manifest, with the same server entry. Gemini CLI finds `skills/` by itself |
| `orca-plugin.json` | The Orca plugin manifest, with the same server entry. Orca plugins cannot carry skills yet |
| `.clawhubignore` | What to leave out of a ClawHub package. OpenClaw itself reads `.cursor-plugin/plugin.json` |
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
npm run test-hermes                      # the Hermes plugin's Python half, Python 3.11 or newer
npm run test-window                      # the Hermes plugin's window half
npm run build-examples                   # .src.html -> .html, site templates -> dist/
npm run render-examples                  # every example under pl4m's CSP -> docs/examples/
npm run screenshots                      # headless Chromium under pl4m's CSP -> docs/screenshots/
```

The plugin itself has no dependencies; `package.json` is only for these checks.

`render-examples` and `screenshots` need a Chromium that Playwright can find, or
`CHROMIUM=/path/to/chrome-headless-shell`. They rewrite the committed images, and
small rendering differences are normal, so commit only the images your change
affects. CI doesn't run those two.

## How the pieces fit

- **Manifests.** Each host reads its own file. `tools/check-manifests.mjs` (part
  of `npm run validate`) keeps their name, version, description and server
  address the same, and checks that a release bumps every version. In `plugin.yaml`
  the version has a comment behind it that release-please needs.
- **Skills and the MCP server.** `tools/check-skills.mjs` (part of
  `npm run validate`) keeps every tool the skills cite in step with the MCP
  server.
- **The Hermes plugin.** The tool and the routes meet in `hermes/runtime.py`. It
  starts `pl4m preview --stdio`, the viewer in `@pl4m/cli`, and keeps it running. The
  tests use `tests/hermes/fake_viewer.py`, which replays what a real one answered.
  `PL4M_CLI=/path/to/pl4m python3 tests/hermes/test_viewer.py Protocol` runs the same
  tests against a real one, and `tests/hermes/record.py` records again. To try it in
  Hermes, link this folder into `~/.hermes/plugins/pl4m`. Check it with
  `hermes plugins validate . --require-sdk` and `hermes plugins doctor .`. Two
  warnings are known: it asks Hermes for the folders of its kanban boards, and the
  plugin kit has no call for that.
- **The page shell.** `hermes/page-shell.html` is the outer page that `@pl4m/cli`
  was released with, unchanged, and carries our page policy.
  `node tools/check-page-shell.mjs <folder>` compares it with a release.
- **Examples.** Most skills have a working example in `templates/*.html`, built
  from the `.src.html` next to it by `npm run build-examples`. Edit the
  `.src.html`, never the built file. `npm run render-examples` then renders it
  under the content security policy (CSP) that pl4m serves pages with.
- **Styles.** `skills/pl4m-style/` holds the shared CSS in three `@layer`s: base,
  then theme, then user overrides. Later layers win. The themes are `paper`,
  `studio`, `terminal` and `keynote`.

## Open a pull request

1. Branch from `main` and make your change.
2. Run `npm run validate`, `npm run check-emails` and `claude plugin validate .`,
   and the two test commands if you changed the Hermes plugin.
3. Open a pull request against `main` with a
   [Conventional Commit](https://www.conventionalcommits.org) title, such as
   `fix(pl4m-links): escape link titles` or `docs: clarify the install steps`.
   The title becomes the commit message and decides the next version, and CI
   checks it. [RELEASING.md](RELEASING.md) explains why.

Leave version numbers and `CHANGELOG.md` alone: the release process updates them.
