# Changelog

## [0.6.0](https://github.com/atitan-Inc/pl4m-plugin/compare/v0.5.1...v0.6.0) (2027-01-01)


### Features

* install in Hermes, Orca, Gemini CLI and OpenClaw ([#25](https://github.com/atitan-Inc/pl4m-plugin/issues/25)) ([58a3a72](https://github.com/atitan-Inc/pl4m-plugin/commit/58a3a72345a4d3414b79bca9edffffb1a031b9c1))


### Bug Fixes

* reply comments no longer email; check mcp.json $schema exactly ([#28](https://github.com/atitan-Inc/pl4m-plugin/issues/28)) ([49add8b](https://github.com/atitan-Inc/pl4m-plugin/commit/49add8b7da395746178df0a95507715b5d80939e))
* **skills:** a member's folder has their name, or "Member" ([#30](https://github.com/atitan-Inc/pl4m-plugin/issues/30)) ([78b7dda](https://github.com/atitan-Inc/pl4m-plugin/commit/78b7dda65ffa9ed47f2613a6379961998a2cc443))
* **skills:** a missing permission can be allowed: look for allow_url ([#15](https://github.com/atitan-Inc/pl4m-plugin/issues/15)) ([1175e15](https://github.com/atitan-Inc/pl4m-plugin/commit/1175e152226e98e5824432e61902058a0d56f680))
* **skills:** a single existing file goes through the CLI, not publish_artifact ([#29](https://github.com/atitan-Inc/pl4m-plugin/issues/29)) ([956c989](https://github.com/atitan-Inc/pl4m-plugin/commit/956c989b7af5cf9c592288041ecb0386b54bff56))
* **skills:** give people a site's address, not site.url ([#27](https://github.com/atitan-Inc/pl4m-plugin/issues/27)) ([50a5165](https://github.com/atitan-Inc/pl4m-plugin/commit/50a5165084b51662aabf8f8b46d849e0370c6988))
* **skills:** list the 7 newer live tools and drop "no tool adds a domain" ([#26](https://github.com/atitan-Inc/pl4m-plugin/issues/26)) ([35ad7c5](https://github.com/atitan-Inc/pl4m-plugin/commit/35ad7c519b5feaa44d997f7a2bfeb6220cdddc6e))
* **skills:** match the v1.2.0 tool surface ([#14](https://github.com/atitan-Inc/pl4m-plugin/issues/14)) ([6ff398e](https://github.com/atitan-Inc/pl4m-plugin/commit/6ff398e6963736cea3c8870069554ad90a4e01a9))
* **skills:** say pl4m can't collect emails; cli reference checked against CLI 0.4.1 ([#31](https://github.com/atitan-Inc/pl4m-plugin/issues/31)) ([4a9aa96](https://github.com/atitan-Inc/pl4m-plugin/commit/4a9aa967d6b935f48cfe7b5b24e444fec7255a46))

## 0.5.1

Shipped from main before tagging began; the baseline `v0.5.1` release is cut
from this entry (see RELEASING.md). Later entries are written by release-please.

Marketplace packaging. No skill changes.

- Add the MIT `LICENSE` file and `"license": "MIT"` to `.claude-plugin/plugin.json`.
- Add `.cursor-plugin/plugin.json` and a root `mcp.json` for the Cursor Marketplace, both pointing at `https://app.pl4m.com/mcp`.
- Add `server.json` for the Official MCP Registry (`io.github.atitan-Inc/pl4m`).
- Add logo and icon files under `assets/`.
- Replace em dashes in `README.md` and `CHANGELOG.md`.

## 0.5.0

Five new skills, a shared chart module, deck presets, and checks that keep
inlined copies from drifting.

- **`pl4m-chart`** (new): `assets/chart.js`, a zero-dependency SVG chart
  module (line, area, bar horizontal or vertical, donut, sparkline, plus
  `table` and a `render` helper that draws at the element's real width and
  redraws on resize). Colours are `pl4m-style` tokens (`--chart-1…5`
  overridable), so dark mode and print need no redraw; zero baselines;
  direct labels instead of legends; emphasised series solid, others dashed;
  `<title>`/`<desc>` with every value; optional data table. Pure string
  output, so it also prerenders in Node for JS-off pages.
- **`pl4m-report`** and **`pl4m-deck`** now draw their charts with it
  (the report's two hand-rolled charts were extracted; the deck's slide 7
  too). A page "imports" the module by inlining the canonical file
  verbatim.
- **`tools/check-inline.mjs`** (new, in `npm run validate`): every built
  example matches a fresh build of its `.src.html`; every copy of
  `chart.js` or `gen.js` in any committed page is byte-identical to the
  canonical file; every site template rebuilds to its committed `dist/`. A
  drifted fixture (`tools/fixtures/inline-drift/`) must be rejected.
  `tools/inline.mjs` is now the one inliner `build-examples.mjs` uses.
- **`pl4m-spec`** (new): technical/product spec page: decision needed first,
  summary, problem, goals and non-goals, design with inline SVG
  architecture and sequence diagrams (readable on a phone in a labelled
  sideways-scroll region), data model, alternatives, gated rollout, open
  questions with owners, decision log; sticky contents and heading anchors.
  `pl4m-doc` now routes specs and RFCs to it.
- **`pl4m-site`** (new): multi-page static sites. `scripts/build-site.mjs`
  (zero dependencies) fills one layout per page with relative
  `{{root}}` links, inlines CSS per page, writes `sitemap.xml`, and fails on
  root-absolute links, links that don't resolve and missing trailing
  slashes. The example has home, about, a notes index, a post and a
  standalone 404 (to mount at `/404`: inside a mount, pl4m serves the
  mount's `index.html` for unknown paths, read from the serve Worker).
- **`pl4m-explainer`** (new): scrolling watercolor explainer from
  `pl4m-drawing`'s filter, rough.js and perfect-freehand (no new
  dependencies, no web fonts). Readable with JS off, reveal-on-scroll via
  IntersectionObserver only when motion is welcome, no scroll hijacking;
  every pattern cited in `reference/research.md`.
- **`pl4m-generative`** (new): `assets/gen.js` (mulberry32, 2D simplex
  noise after Gustavson, seed in the URL hash, PNG/SVG export through Blob
  URLs) and five pieces: flow field (Canvas), noise field, soft mesh,
  Truchet tiles and a data rose (SVG). Deterministic per seed; sources in
  `reference/sources.md`.
- **`pl4m-deck`**: three presets (pitch, technical review, status update)
  in `reference/presets.md`, a new `metrics` layout (numbers with
  sparklines), and `example-deck-status.html`. Already covered before this
  release: the nine layouts and a one-line pitch arc; there were no presets.
- **`tools/render-examples.mjs`**: serves multi-page dists as directories
  and follows every relative link; fails on failed requests and HTTP
  errors; checks 390px pages for horizontal overflow; explainer JS-off,
  reduced-motion and scroll-reveal checks; generative same-seed hashes
  (motion on and off), different-seed change, and real export downloads.
- **`tools/check-skills.mjs`**: tool-name, link and anchor checks now run on
  every skill, and every `pl4m` command and flag cited is checked against
  `pl4m --help` (`tools/pl4m-cli-help.txt`, CLI 0.2.0). The fixture gained
  a bad flag and a bad command, both of which must be caught.
- The core `pl4m` skill is unchanged: it has no list of the other skills to
  add to.

## 0.4.0

The core `pl4m` skill, rewritten around mechanics: what the agent must do
every time, with the tool and argument names the MCP server actually has.

- **`skills/pl4m/SKILL.md`** is 1,248 words (was 3,105): an "Every time"
  checklist, then seven numbered mechanics. **Check what exists before
  publishing** (`list_artifacts`, by title and `tag`) and publish a new
  version instead of a duplicate; every publish has a real title, 1–3 tags
  reused from `list_tags`, and a one-line description in
  `<meta name="description">`; organise unasked (tags now, folders when
  available; team workspaces' reserved member folders); draft vs release from
  `releases_on_publish`, describe each version, roll back rather than
  re-upload, `download_version` before editing what you didn't make; sharing
  by person, org, "anyone with the link" (app only) or a site mount (public,
  dry run first); rename with `get_artifact(title=…, slug=…)` (it writes),
  never re-publish to move or rename; multi-page dists through the CLI with
  relative links and `pl4m check`.
- Steps that depend on tools the server doesn't have yet (folders,
  `move_artifact`, `update_artifact`, folder shares, `description` and
  `folder` on publish) are marked **(when available)**, and the skill tells
  the agent to say plainly that they aren't reachable yet.
- Depth moved, not lost, into `skills/pl4m/reference/`: `publishing.md`,
  `versions.md`, `sharing.md`, `sites.md`, `organising.md`, `storage.md`,
  `cli.md` (new), beside `errors.md` and `site-workspace.md` (now
  cross-linked to them instead of to SKILL.md sections).
- Corrected: `title`/`slug` on `publish_artifact` apply only when the publish
  creates the artifact; on a new version they are ignored. The CLI table now
  includes `pl4m tag` / `pl4m tags`.
- **`tools/check-skills.mjs`** (zero dependencies, part of
  `npm run validate`): SKILL.md ≤ 1,500 words; every `` `tool(` `` cited in
  `skills/pl4m/**/*.md` is in `tools/mcp-tools.json` (current tools with
  their argument names, read from pl4m-app `cf48b119`, plus the planned
  ones), every `name=` argument is one the tool takes, planned names appear
  only on a "when available" line, and every relative link and `#anchor`
  resolves. A deliberately broken fixture (`tools/fixtures/skills-drift/`)
  must be rejected by every check, or the script fails.

## 0.3.0 (unreleased)

Eight new skills: a shared design foundation and seven page types built on
it.

- **`pl4m-style`** (the foundation): CSS custom-property tokens in three
  layers (`@layer pl4m-base, pl4m-theme, pl4m-user`: the user block wins
  regardless of specificity), four themes with light **and** dark schemes,
  every text pair contrast-checked ≥ 4.5:1 (`paper`, `studio`, `terminal`,
  `keynote`), Utopia-style fluid type (`--step--1…5`) and space
  (`--space-3xs…2xl`) scales, Every-Layout-style primitives reimplemented
  from scratch (`.stack`, `.center`, `.cluster`, `.sidebar`, `.switcher`,
  `.grid`, `.cover`, `.frame`), a small component set, print CSS, and the
  plan step + accessibility + anti-slop checklists. User overrides via the
  `pl4m-user` style block or an optional `pl4m.style.md`.
- **`pl4m-page`**: landing / personal / event / announcement / blog-post
  recipes; the event example shows the `data:text/calendar` + `download`
  add-to-calendar trick and the no-forms RSVP pattern
  (`form-action 'none'`).
- **`pl4m-deck`**: dependency-free scroll-snap deck that works with JS off,
  keyboard nav + overview grid + speaker notes + `#sN` deep links with it,
  prints one slide per page to PDF. Nine named layouts.
- **`pl4m-diagram`**: hand-laid inline SVG on a grid (shapes carry roles,
  colour never alone, text alternative required), plus the rough.js
  hand-drawn variant of the same coordinates.
- **`pl4m-drawing`**: watercolor SVG filter (turbulence + grain + pooled
  rim), Hobbs' layered-wash method reimplemented, rough.js
  4.6.6 and perfect-freehand 1.2.2 **vendored** (both MIT, license headers
  kept) so pages inline them with no CDN at view time, seeded RNG
  everywhere, and a render-and-look rule.
- **`pl4m-doc`**: runbook / ADR / spec / how-to / API-notes templates with
  sticky contents, anchored headings, copyable code, callouts, print path.
- **`pl4m-proposal`**: decision docs for teams: proposal (TL;DR + the ask
  first, options table with the do-nothing row, risks with mitigations,
  decision log), one-pager, roadmap (Now/Next/Later), retro/postmortem,
  status update. Owners and dates on everything; prints as the one-pager.
- **`pl4m-report`**: data reports: takeaway headline, KPI tiles, inline
  SVG line/bar charts drawn from JSON embedded in the page (zero-based
  bars, direct labels, theme-token colours), the data table from the same
  JSON, an as-of stamp. Snapshot by design: the CSP has no live data path.
- Tooling: `tools/build-examples.mjs` assembles each skill's
  `templates/*.src.html` (inline markers) into committed example pages;
  `tools/render-examples.mjs` renders them all in headless Chromium under
  pl4m's real CSP, with screenshots to `docs/examples/`, fails on any CSP
  violation, console error, missing alt/label or extra `h1`; the deck also
  gets keyboard-nav, overview and PDF checks. All examples pass; every
  screenshot was reviewed by eye.
- CSP facts verified against pl4m-app `workers/serve/src/headers.ts`: script
  CDNs cdnjs/jsdelivr/tailwind/jquery/unpkg + Google Fonts allowed;
  `img-src` any https; `frame-src 'self'`; `form-action 'none'`;
  `connect-src` self + CDNs only. The skills prefer inline/vendored code
  over CDNs anyway.
## 0.2.1 (unreleased)

Audit fixes: shorter skills, same rules, three corrections verified against
the pl4m-app source.

- **Corrected**: version history is full on Standard too (pl4m-app migration
  `20270309000100`, 2026-12-19); the old "Standard keeps the last 10" was
  stale. Drafts (`releases_on_publish: false`) are Pro **and Team**.
- **Added**: ask the audience question (just them / specific people /
  public) once before publishing; write relative links from the first
  draft, not just before a mount; the MCP-only edit path for a published
  single-file page (`download_version` → edit → `publish_artifact`), which
  needs no CLI; "my team" disambiguation (named emails vs `org_id`); the
  `share` tool grants view only; roles change in the app's Share dialog;
  a plan is for the first mount or a move; a republish of an
  already-mounted page needs only the link check (plus the user's OK where
  publishes release immediately).
- **Cut without losing rules**: the "Don'ts" restatement, duplicated
  size/plan numbers (quota hints carry them), the storage limit table, the
  CLI section's repeat of the site workspace, `site-workspace.md`'s copies
  of the relative-link and compare-then-publish rules (one home each), and
  most of the pl4m-links platform/quality boilerplate.
- **pl4m-links**: templates no longer carry a `$schema` key (its relative
  path broke as soon as `links.json` was copied out of the skill; the build
  script validates against the bundled schema itself). Link blocks vs
  hand-written HTML linking rules are now stated as two separate rules:
  blocks take absolute `https:` URLs (of **mounted** pages); relative paths
  apply to hand-written markup. Step 6 now points at the `pl4m` skill §4
  instead of re-stating the mount flow.

## 0.2.0 (unreleased)

The site workspace, now that the platform ships it.

- Skill `pl4m`: the workflow **pull → edit locally → preview → check →
  (compare) publish → confirm → mount/move/release**, using the real tools
  and commands: `pl4m pull --site` (`./pl4m-site/` + `pl4m.site.json`),
  `pl4m preview`, `pl4m check` / `check_site_links`, `plan_mount`,
  `move_route(dry_run=true)`, `get_site_manifest`, `download_version`.
  The agent runs a plan or a check before every mount, move or release and
  shows the user the result; it compares live version ids before
  publishing and never `--force`s a pull without asking.
- New `skills/pl4m/reference/site-workspace.md`: the pull table, what the
  preview does and doesn't emulate, every dry-run conflict kind, the
  link-check codes, and index pages (`configure_index`).
- Linking between pages is **relative** (`about/`, `../about/`), not
  `/about`: on the platform a root-absolute `href` refuses the mount with
  `ABSOLUTE_ASSET_PATH`. Both skills say so and say how to fix it.
- `reference/errors.md`: the link-check finding codes (`BROKEN_LINK`,
  `MISSING_ASSET`, `MISSING_ANCHOR`, `CODE_HOST_LINK`, `PRIVATE_LINK`),
  `RATE_LIMITED` for link checks, and `ABSOLUTE_ASSET_PATH` on page links.
- Sites follow `site.audience` (`public` / `org_members`), not the account
  type. Teams are created by a paid Team checkout in the app (the old "no
  plan can create an org" was stale).
- When `may_enable_site` is false, the skills run `plan_mount` and read
  `refusal.code`: `EMAIL_UNVERIFIED` means confirm your email, and anything
  else means upgrade. (`list_orgs`' `tier` is the stored plan and never
  `unverified`, so it can't tell the two apart.)
- Page URLs are given and linked with their trailing slash. Custom domains:
  5 on Pro and 20 on Team.
- Skill `pl4m-links`: dry-run before the mount, and the site workspace for a
  page that is already on the site. The `TODO(site-workspace)` markers are
  gone.

## 0.1.0 (unreleased)

First version.

- Claude Code plugin `pl4m` (display name Platform) and a one-plugin
  marketplace `pl4m`: `/plugin marketplace add atitan-Inc/pl4m-plugin`, then
  `/plugin install pl4m@pl4m`.
- `.mcp.json`: the `pl4m` server at `https://app.pl4m.com/mcp` (OAuth, no
  token in any file).
- Skill `pl4m`: publishing shapes, draft vs release, rollback, sharing and
  general access, sites and mounting (public, so confirm first), the built-in
  index, site-relative linking, artifact storage, result codes and limits,
  the CLI fallback.
- Skill `pl4m-links`: link-in-bio pages from `links.json` (JSON Schema
  draft-07), `build.mjs` (validate + contrast/schedule checks + render, no
  dependencies), `latest-post.mjs` (RSS/Atom → `post` block), templates
  `minimal`, `creator`, `business`, `portfolio`, and optional click counting
  via artifact storage.
- Review r1: sites (handle + mounting) are Standard/Pro, so both skills read
  `may_enable_site` from `list_orgs` and stop at the one link on Free; rollback
  depth by plan (Free 2, Standard 10, Pro all); `RATE_LIMITED` per-minute vs
  hourly; `TOO_LARGE` vs `QUOTA_EXCEEDED`; CLI refuses (not trims) >50 MiB.
- Coming soon, marked `TODO(site-workspace)` in both skills: the site
  workspace (pull, local preview with site routing, link/conflict checks),
  waiting on the server side.
