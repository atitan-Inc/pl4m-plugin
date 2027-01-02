[![CI](https://github.com/atitan-Inc/pl4m-plugin/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/atitan-Inc/pl4m-plugin/actions/workflows/ci.yml) [![npm @pl4m/cli](https://img.shields.io/npm/v/@pl4m/cli)](https://www.npmjs.com/package/@pl4m/cli) [![Listed on mcpservers.org](https://mcpservers.org/badge.svg)](https://mcpservers.org/servers/atitan-inc/pl4m-plugin)

# Platform for agents

Give your agent instantly deployable webpages.

Ask your agent for a page, an app or a dashboard, and it publishes to a real
URL. Every update is kept as a new version (the Free plan keeps the current one
and the one before it), and you choose who can open it. This plugin is the
Platform (pl4m) MCP server plus skills that teach your agent to build and
publish well.

[Docs](https://docs.pl4m.com) · [Website](https://pl4m.com) · [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md)

## Made with the skills in this plugin

<table>
  <tr>
    <td width="33%" valign="top"><a href="skills/pl4m-links/"><img src="docs/gallery/link-in-bio.jpg" width="280" alt="A musician's link-in-bio page on a purple gradient: round avatar, social icons, a button to listen to the new single, a tour countdown and a video"></a><br><a href="skills/pl4m-links/">Link in bio, musician</a></td>
    <td width="33%" valign="top"><a href="skills/pl4m-deck/"><img src="docs/gallery/slide-deck.png" width="280" alt="The dark title slide of a deck, with the title Why the garden survived the frost in large cream letters"></a><br><a href="skills/pl4m-deck/">Slide deck</a></td>
    <td width="33%" valign="top"><a href="skills/pl4m-generative/"><img src="docs/gallery/generative-art.jpg" width="280" alt="Generative art: hundreds of thin red, blue, green and gold strokes flowing together into branching curves on cream paper"></a><br><a href="skills/pl4m-generative/">Generative art</a></td>
  </tr>
  <tr>
    <td width="33%" valign="top"><a href="skills/pl4m-report/"><img src="docs/gallery/data-report.png" width="280" alt="A report on seed lending: four key numbers above a line chart that compares each month of 2026 with 2025"></a><br><a href="skills/pl4m-report/">Data report</a></td>
    <td width="33%" valign="top"><a href="skills/pl4m-explainer/"><img src="docs/gallery/illustrated-explainer.jpg" width="280" alt="Two steps of an explainer about frost, each with a watercolor picture: the sun warming the soil by day, and heat rising from the soil at night"></a><br><a href="skills/pl4m-explainer/">Illustrated explainer</a></td>
    <td width="33%" valign="top"><a href="skills/pl4m-links/"><img src="docs/gallery/portfolio.jpg" width="280" alt="A designer's dark portfolio page: name, short bio and social links above a grid of six colorful project tiles"></a><br><a href="skills/pl4m-links/">Portfolio, designer</a></td>
  </tr>
  <tr>
    <td width="33%" valign="top"><a href="skills/pl4m-links/"><img src="docs/gallery/small-business.jpg" width="280" alt="A bakery page in warm browns: logo and description, buttons to pre-order and book catering, opening hours, address and two products"></a><br><a href="skills/pl4m-links/">Small business page</a></td>
    <td width="33%" valign="top"><a href="skills/pl4m-page/"><img src="docs/gallery/event-invite.png" width="280" alt="An invite to a winter seed swap: date, title, a short description, and buttons to RSVP by email or add it to a calendar"></a><br><a href="skills/pl4m-page/">Event invite</a></td>
    <td width="33%" valign="top"><a href="skills/pl4m-site/"><img src="docs/gallery/small-website.png" width="280" alt="The home page of a seed library website: a menu, a large headline, and three cards titled Borrow, Return and Learn"></a><br><a href="skills/pl4m-site/">Small website</a></td>
  </tr>
</table>

These are examples you can ask for. The people and places in them are invented.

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

### Hermes

With Hermes 1.1.2 or newer, this plugin also shows your pages inside Hermes: a
card in the chat, and the page beside it in a side panel that reloads as the page
changes. It works in Hermes Desktop and the Webapp.

```
hermes plugins install atitan-Inc/pl4m-plugin --enable
npm install -g @pl4m/cli
```

Then, in Hermes:

1. **Turn on the screen.** Hermes has two switches for a plugin. `--enable` was the
   first. The second is in **Hermes Market → Plugins** (**Capabilities → Plugins** in
   the classic look): turn on **Platform**.
2. **Connect Platform.** Open **Settings → Plugins → Platform** and press
   **Connect Platform**. Your browser opens, and you sign in there. Without a
   window, use `hermes mcp add pl4m --url https://app.pl4m.com/mcp --auth oauth`.

Ask for a page, and it appears in the chat. It is on your computer only, until you
ask Hermes to publish it.

The second command installs the Platform command-line tool, which the plugin uses
to show pages. Without it you still see pages that are one file. The plugin starts
it in the background, and never installs or updates it. If Hermes asks about "Node
dependencies" while it installs the plugin, answer no: they are for working on this
repo.

**Updating from 0.6 or older.** The new version needs Hermes 1.1.2: run
`hermes update` first. An older Hermes keeps the version it has. After the update
Hermes can't publish until you press **Connect Platform** once. You don't have to
sign in again.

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
- **Gemini CLI**: `gemini extensions install https://github.com/atitan-Inc/pl4m-plugin`,
  then `/mcp auth pl4m` inside Gemini CLI. Adds the skills too.
- **OpenClaw**: the first command adds the skills, the other two connect the
  server and sign you in:
  ```sh
  openclaw plugins install pl4m --marketplace atitan-Inc/pl4m-plugin
  openclaw mcp set pl4m '{"url":"https://app.pl4m.com/mcp","transport":"streamable-http","auth":"oauth"}'
  openclaw mcp login pl4m
  ```
- **Factory Droid**: `droid plugin marketplace add https://github.com/atitan-Inc/pl4m-plugin`,
  then `droid plugin install pl4m@pl4m-plugin` and `droid mcp auth pl4m`.
  Installs the skills too.
- **OpenCode**: `opencode mcp add pl4m --url https://app.pl4m.com/mcp --global`,
  then `opencode mcp auth pl4m`.
- **T3 Code** (documented, not run: this follows
  [its docs](https://github.com/pingdotgg/t3code/blob/main/docs/user/tools.md)):
  add the server in **Settings**, **Tools**, or put this in
  `~/.t3/userdata/settings.json`, then choose **Sign in** when T3 Code offers it:
  ```json
  { "mcpServers": { "pl4m": { "url": "https://app.pl4m.com/mcp" } } }
  ```
- **Anything else**: add a remote MCP server (Streamable HTTP, OAuth) at the
  address above. Cline steps are in [llms-install.md](llms-install.md).

Unless a line says it adds the skills, it connects the server only. The skills are plain
Markdown, so any agent that reads instructions can use them: copy the folders
from [`skills/`](skills/) into its skills or instructions directory.

Longer version, per client: https://pl4m.com/connect.md and https://docs.pl4m.com/connect

### Without MCP

The CLI publishes a file or a built folder from your disk. `login` opens Platform in
your browser: check the account and press **Allow**. Only to use an API key you made
yourself, run `login --token` instead and paste the key.

```sh
npx @pl4m/cli login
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
| [`pl4m-links`](skills/pl4m-links/) | Build a link-in-bio page · [see an example](docs/screenshots/creator-desktop.png) |
| [`pl4m-page`](skills/pl4m-page/) | Make a landing page, personal page, event invite or blog post · [see an example](docs/examples/example-event-desktop.png) |
| [`pl4m-site`](skills/pl4m-site/) | Build a small website or blog with several pages · [see an example](docs/examples/example-site-desktop.png) |
| [`pl4m-deck`](skills/pl4m-deck/) | Make a slide deck that prints to PDF · [see an example](docs/examples/example-deck-desktop.png) |
| [`pl4m-doc`](skills/pl4m-doc/) | Write a guide, how-to, runbook or decision record · [see an example](docs/examples/example-doc-desktop.png) |
| [`pl4m-spec`](skills/pl4m-spec/) | Write a technical or product spec · [see an example](docs/examples/example-spec-desktop.png) |
| [`pl4m-proposal`](skills/pl4m-proposal/) | Write a proposal, one-pager, roadmap, retro or status update · [see an example](docs/examples/example-proposal-desktop.png) |
| [`pl4m-report`](skills/pl4m-report/) | Turn a CSV or metrics into a report with charts · [see an example](docs/examples/example-report-desktop.png) |
| [`pl4m-chart`](skills/pl4m-chart/) | Add line, area, bar, donut and sparkline charts to a page · [see an example](docs/examples/example-chart-desktop.png) |
| [`pl4m-diagram`](skills/pl4m-diagram/) | Draw a flowchart, architecture or sequence diagram · [see an example](docs/examples/example-diagram-desktop.png) |
| [`pl4m-drawing`](skills/pl4m-drawing/) | Make watercolor and hand-sketched illustrations · [see an example](docs/examples/example-drawing-desktop.png) |
| [`pl4m-explainer`](skills/pl4m-explainer/) | Explain how something works, step by step, with pictures · [see an example](docs/examples/example-explainer-desktop.png) |
| [`pl4m-generative`](skills/pl4m-generative/) | Create generative art and patterns you can export as PNG or SVG · [see an example](docs/examples/example-generative-desktop.png) |
| [`pl4m-style`](skills/pl4m-style/) | Change the colors, fonts and theme of any page |

Working on the plugin itself? See [CONTRIBUTING.md](CONTRIBUTING.md).

## Privacy

The plugin sends nothing anywhere by itself. It connects your agent to the
`pl4m` MCP server, Platform's own service at `app.pl4m.com`, and Platform's
[terms](https://pl4m.com/terms) and [privacy policy](https://pl4m.com/privacy)
apply to what you publish there. You need a Platform account. When you sign in,
your agent's app stores the access token, not this plugin.

Some things to know before you use it:

- **Scripts on your computer.** Some skills include small Node.js scripts that
  your agent may run on your computer to build pages. You can read their source
  in [`skills/`](skills/).
- **Feeds.** One of them, `latest-post.mjs`, fetches the feed URL you give it.
  That is a network call to that third-party address.
- **Emails.** Sharing a page with people sends them an email.
- **Public pages.** Putting a page on a site can make it public to anyone on
  the internet.
