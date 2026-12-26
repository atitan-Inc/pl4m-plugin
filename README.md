[![CI](https://github.com/atitan-Inc/pl4m-plugin/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/atitan-Inc/pl4m-plugin/actions/workflows/ci.yml) [![release](https://img.shields.io/github/v/release/atitan-Inc/pl4m-plugin)](https://github.com/atitan-Inc/pl4m-plugin/releases) [![npm @pl4m/cli](https://img.shields.io/npm/v/@pl4m/cli)](https://www.npmjs.com/package/@pl4m/cli)

# pl4m-plugin

The **Platform (pl4m)** plugin for Claude Code and other agents: the pl4m MCP
server, plus skills that teach an agent to use it well. Owned by aTitan Inc.
Docs at https://docs.pl4m.com.

[Docs](https://docs.pl4m.com) · [Website](https://pl4m.com) · [Changelog](CHANGELOG.md) · [Releasing](RELEASING.md)

| | |
|---|---|
| `.mcp.json` | the `pl4m` MCP server: `https://app.pl4m.com/mcp`. You sign in with OAuth when first used. **No token or key lives in this repo, or in your config** |
| `skills/pl4m/` | the core skill, in mechanics: check what exists before publishing (a new version, never a duplicate), every publish titled and tagged, organising unasked, draft vs release and rollback, sharing (private by default; the one step that makes something public), renaming and moving, multi-page dists. Depth lives in `reference/` (publishing, versions, sharing, sites, organising, storage, CLI, errors, the site workspace). `tools/check-skills.mjs` keeps every tool it cites in step with the MCP server |
| `skills/pl4m-links/` | build a link-in-bio page ("Linktree, but more configurable") from one `links.json`, publish it, and (on Standard or Pro, which include a site) mount it on your site when you confirm. Four templates, a JSON Schema, a no-dependency build script |
| `skills/pl4m-style/` | the shared design foundation: CSS tokens in three `@layer`s (base → theme → user overrides), four contrast-checked themes (`paper`, `studio`, `terminal`, `keynote`), fluid type/space scales, layout primitives, the accessibility and anti-slop checklists |
| `skills/pl4m-page/` | single pages: landing, personal, event/invite (with the `.ics` and no-forms RSVP patterns), announcement, blog post |
| `skills/pl4m-deck/` | presentations: dependency-free scroll-snap slides, keyboard nav, overview, speaker notes, prints to PDF; pitch, technical-review and status-update presets |
| `skills/pl4m-diagram/` | diagrams as hand-laid inline SVG, with a rough.js hand-drawn variant |
| `skills/pl4m-drawing/` | watercolor and sketch: an SVG watercolor filter, the Hobbs layered wash, rough.js + perfect-freehand (vendored, MIT), all seeded |
| `skills/pl4m-doc/` | long-form docs: runbooks, ADRs, specs, how-tos, with contents, copyable code and a print path |
| `skills/pl4m-proposal/` | team decision docs: proposals, one-pagers, roadmaps, retros, status updates: the ask first, owners and dates on everything, a decision log |
| `skills/pl4m-report/` | data reports: KPI tiles and charts (via `pl4m-chart`) drawn from JSON embedded in the page, with the data table from the same JSON |
| `skills/pl4m-chart/` | zero-dependency SVG charts (line, area, bar, donut, sparkline) in one module that pages inline verbatim; theme-token colours, a text alternative with the numbers, an optional data table |
| `skills/pl4m-spec/` | technical and product specs: decision first, goals and non-goals, design with inline SVG diagrams, alternatives, gated rollout, open questions, under a contents list with anchors |
| `skills/pl4m-site/` | multi-page static sites: a zero-dependency build script for shared nav and footer, relative links only, a 404 and a sitemap, published as one directory |
| `skills/pl4m-explainer/` | scrolling watercolor explainers from the drawing primitives, readable with JS off, gentle reveals that respect reduced motion |
| `skills/pl4m-generative/` | seeded generative art: flow fields, noise, meshes, patterns, data art in SVG and Canvas, reproducible from a seed in the URL, PNG/SVG export |

Every skill's `templates/*.html` is a working example, built from the
`.src.html` next to it by `node tools/build-examples.mjs` and rendered
under pl4m's real CSP by `node tools/render-examples.mjs` (screenshots in
`docs/examples/`).

## Install in Claude Code

```
/plugin marketplace add atitan-Inc/pl4m-plugin
/plugin install pl4m@pl4m
```

or from a shell:

```sh
claude plugin marketplace add atitan-Inc/pl4m-plugin
claude plugin install pl4m@pl4m
```

On Claude Code 2.1.275 or later it's one step:
`/plugin install pl4m --marketplace atitan-Inc/pl4m-plugin`.

Then run `/mcp`, pick **pl4m**, and sign in. Ask for something like "publish
this page to pl4m" or "make me a link-in-bio page". The skills load on their own.

## Other agents (same URL, no key)

The server is a standard remote MCP server (Streamable HTTP) that discovers
OAuth from the server itself. Point any MCP client at the same URL:

- **Cursor**: the entry lands in `~/.cursor/mcp.json`:
  ```json
  { "mcpServers": { "pl4m": { "url": "https://app.pl4m.com/mcp" } } }
  ```
  then sign in from Cursor's MCP settings.

  Or install this repo as a Cursor plugin: `.cursor-plugin/plugin.json` is its
  manifest, and it loads the skills from `skills/` and the server from
  `mcp.json` (the same `https://app.pl4m.com/mcp` entry). Use **either** the
  plugin **or** the `~/.cursor/mcp.json` entry, not both, or Cursor runs two
  copies of the server. (`server.json` is the MCP Registry listing for the
  same remote server, not something you install.)
- **VS Code**: an HTTP server (Streamable HTTP):
  ```json
  { "servers": { "pl4m": { "type": "http", "url": "https://app.pl4m.com/mcp" } } }
  ```
- **claude.ai / Claude Desktop / Cowork**: add a custom connector with the URL
  `https://app.pl4m.com/mcp`. On Team and Enterprise an owner adds it once for
  the organisation.
- **ChatGPT**: Plugins → **+** → *Add custom MCP server* (desktop: Settings →
  MCP servers, type Streamable HTTP), name `pl4m`, the URL above, and sign-in
  method **OAuth**. On ChatGPT web this is a Business / Enterprise / Edu feature.
- **Codex**: `url = "https://app.pl4m.com/mcp"` under the server in `~/.codex/config.toml`.
- **Gemini CLI**: `gemini mcp add --transport http pl4m https://app.pl4m.com/mcp`
  (`httpUrl`, not `url`; it writes to the project's settings unless you pass a scope).
- **Anything else**: a remote/HTTP MCP server at `https://app.pl4m.com/mcp`.

The Platform app's **Connect agents** page generates the exact snippet for
each client. The skills are plain Markdown (`skills/*/SKILL.md` plus their
`reference/` files), so any agent that reads instructions can use them: copy
the folder into its skills or instructions directory.

## Without MCP: the CLI

```sh
npx @pl4m/cli login --token     # paste a personal API token on stdin
npx @pl4m/cli publish dist/
```

The CLI publishes built directories, which a remote MCP server can't read from
your disk.

## Developing this plugin

```sh
claude plugin validate .                 # manifests, skills, MCP config
npm install                              # dev-only: ajv, playwright-core
npm run build-templates                  # links.json -> index.html for each template
npm run validate                         # templates + fixtures, skill drift (tools, links, CLI), inlined-copy drift
npm run build-examples                   # .src.html -> .html, site templates -> dist/
npm run render-examples                  # every example under pl4m's CSP -> docs/examples/
npm run screenshots                      # headless Chromium under pl4m's CSP -> docs/screenshots/
```

The plugin itself has no dependencies; `package.json` is only for these checks.

| minimal | creator | business | portfolio |
|---|---|---|---|
| ![](docs/screenshots/minimal-phone.png) | ![](docs/screenshots/creator-phone.png) | ![](docs/screenshots/business-phone.png) | ![](docs/screenshots/portfolio-phone.png) |

## OpenAI plugin directory

The ChatGPT plugin-directory package is built from `openai/` (plus the shared
logo assets and `LICENSE`):

```sh
npm run build-openai-zip     # dist/pl4m-openai-plugin-<version>.zip, reproducible
npm run validate-openai      # builds in memory, checks OpenAI's limits, runs the negative fixtures
node tools/validate-openai-package.mjs dist/pl4m-openai-plugin-<version>.zip   # check a built ZIP
```

The ZIP is uploaded by hand (Tyler does this) in the OpenAI dashboard. The
review details and test cases in `openai/plugin.json` are the source of truth for
the submission. OpenAI's own skill scan, MCP scan and domain verification can
only run on their side.

## Privacy

The plugin sends nothing anywhere by itself. It connects your agent to the
`pl4m` MCP server, Platform's own service at `app.pl4m.com`, and Platform's
terms and privacy policy apply to what you publish there.
