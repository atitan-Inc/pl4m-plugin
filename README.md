[![CI](https://github.com/atitan-Inc/pl4m-plugin/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/atitan-Inc/pl4m-plugin/actions/workflows/ci.yml) [![npm @pl4m/cli](https://img.shields.io/npm/v/@pl4m/cli)](https://www.npmjs.com/package/@pl4m/cli) [![Listed on mcpservers.org](https://mcpservers.org/badge.svg)](https://mcpservers.org/servers/atitan-inc/pl4m-plugin)

# Platform for agents

Give your agent instantly deployable webpages.

Ask your agent for a page, an app or a dashboard, and it publishes to a real
URL. Every update is kept as a new version (the Free plan keeps the current one
and the one before it), and you choose who can open it. This plugin is the
Platform (pl4m) MCP server plus skills that teach your agent to build and
publish well.

[Docs](https://docs.pl4m.com) · [Website](https://pl4m.com) · [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md)

<img src="docs/screenshots/portfolio-desktop.png" width="600" alt="Example page: a designer's dark portfolio with name, bio and social links, a grid of six colorful project tiles, a CV download and a button to book an intro call">

## Install

There is no API key to paste. You sign in through the browser.

### Claude Code

```
/plugin marketplace add atitan-Inc/pl4m-plugin
/plugin install pl4m@pl4m
```

Then run `/mcp`, pick **pl4m**, and sign in. If the install summary asks for
it, run `/reload-plugins` first.

On Claude Code 2.1.275 or later, installing is one step:
`/plugin install pl4m --marketplace atitan-Inc/pl4m-plugin`. From a shell, use
`claude plugin marketplace add atitan-Inc/pl4m-plugin`, then
`claude plugin install pl4m@pl4m`.

### Other agents

Every client uses the same address: `https://app.pl4m.com/mcp`.

- **Grok Build (formerly Cursor)**: add this to `~/.cursor/mcp.json`, then sign
  in from **Customize** in the sidebar:
  ```json
  { "mcpServers": { "pl4m": { "url": "https://app.pl4m.com/mcp" } } }
  ```
  Or install this repo as a Cursor plugin, which adds the skills too. Use
  **either** the plugin **or** the `mcp.json` entry, not both, or Cursor runs
  two copies of the server.
- **Grok Build TUI**: `grok mcp add --transport http pl4m https://app.pl4m.com/mcp`,
  then `grok mcp login pl4m`.
- **VS Code**: run **MCP: Add Server** from the Command Palette, choose **HTTP**,
  enter the address and the ID `pl4m`, then select **Global** and **Copilot
  Global**. Choose **Authenticate** when VS Code offers it.
- **Claude app (claude.ai, Claude Desktop, Cowork)**: open
  [Connectors](https://claude.ai/customize/connectors), click **+ Add**, then
  **Add custom connector**, and paste the address. Keep **OAuth**, and choose
  **Automatic registration (DCR)** if asked. On Team and Enterprise, an owner
  adds it once for the organization, then each member connects.
- **ChatGPT** (web; Business, Enterprise and Edu): open
  [Plugins](https://chatgpt.com/plugins), click **+**, then **Add custom MCP
  server**. Enter the address, choose **OAuth**, and select **Create as a
  plugin**. An admin may need to do this for you.
- **ChatGPT desktop app**: Settings, **MCP servers**, **Add server**,
  **Streamable HTTP**, the address, **Save**, **Restart**, then **Authenticate**.
- **Codex**: `codex mcp add pl4m --url https://app.pl4m.com/mcp`, then
  `codex mcp login pl4m`.
- **Gemini CLI**: `gemini mcp add --transport http --scope user pl4m https://app.pl4m.com/mcp`,
  then `/mcp auth pl4m` inside Gemini CLI.
- **Anything else**: add a remote MCP server (Streamable HTTP, OAuth) at the
  address above. Cline steps are in [llms-install.md](llms-install.md).

These connect the server only, apart from the Cursor plugin. The skills are plain
Markdown, so any agent that reads instructions can use them: copy the folders
from [`skills/`](skills/) into its skills or instructions directory.

Longer version, per client: https://pl4m.com/connect.md and https://docs.pl4m.com/connect

### Without MCP

The CLI publishes a built folder from your disk. Create a token under
[Connect agents](https://app.pl4m.com/settings/agents) in the Platform app, then:

```sh
npx @pl4m/cli login --token     # paste the token when it waits for input
npx @pl4m/cli publish dist/
```

## Try it

| Ask your agent | What you get |
|---|---|
| "Publish this page to pl4m" | A link to the page. Ask for a change and the same link gets a new version |
| "Make me a link-in-bio page from these links" | A finished page with your links and socials, at its own link |
| "Turn these notes into a slide deck and publish it" | A deck that opens in the browser, at a link you can present from |

New pages are private until you share them. Until then, the link opens only for
you. In a Team, a new page your agent publishes lands in your Drafts, which only
you can see.

## Skills

Your agent picks the right one from what you ask for.

| Skill | What it does |
|---|---|
| [`pl4m`](skills/pl4m/) | Publish, update, share, roll back and organize your pages |
| [`pl4m-links`](skills/pl4m-links/) | Build a link-in-bio page |
| [`pl4m-page`](skills/pl4m-page/) | Make a landing page, personal page, event invite or blog post |
| [`pl4m-site`](skills/pl4m-site/) | Build a small website or blog with several pages |
| [`pl4m-deck`](skills/pl4m-deck/) | Make a slide deck that prints to PDF |
| [`pl4m-doc`](skills/pl4m-doc/) | Write a guide, how-to, runbook or decision record |
| [`pl4m-spec`](skills/pl4m-spec/) | Write a technical or product spec |
| [`pl4m-proposal`](skills/pl4m-proposal/) | Write a proposal, one-pager, roadmap, retro or status update |
| [`pl4m-report`](skills/pl4m-report/) | Turn a CSV or metrics into a report with charts |
| [`pl4m-chart`](skills/pl4m-chart/) | Add line, area, bar, donut and sparkline charts to a page |
| [`pl4m-diagram`](skills/pl4m-diagram/) | Draw a flowchart, architecture or sequence diagram |
| [`pl4m-drawing`](skills/pl4m-drawing/) | Make watercolor and hand-sketched illustrations |
| [`pl4m-explainer`](skills/pl4m-explainer/) | Explain how something works, step by step, with pictures |
| [`pl4m-generative`](skills/pl4m-generative/) | Create generative art and patterns you can export as PNG or SVG |
| [`pl4m-style`](skills/pl4m-style/) | Change the colors, fonts and theme of any page |

Working on the plugin itself? See [CONTRIBUTING.md](CONTRIBUTING.md).

## Privacy

The plugin sends nothing anywhere by itself. It connects your agent to the
`pl4m` MCP server, Platform's own service at `app.pl4m.com`, and Platform's
terms and privacy policy apply to what you publish there.
