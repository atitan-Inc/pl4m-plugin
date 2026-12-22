# Changelog

## 0.3.0 (unreleased)

Eight new skills: a shared design foundation and seven page types built on
it.

- **`pl4m-style`** (the foundation): CSS custom-property tokens in three
  layers (`@layer pl4m-base, pl4m-theme, pl4m-user` — the user block wins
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
- **`pl4m-deck`**: dependency-free scroll-snap deck — works with JS off,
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
- **`pl4m-proposal`**: decision docs for teams — proposal (TL;DR + the ask
  first, options table with the do-nothing row, risks with mitigations,
  decision log), one-pager, roadmap (Now/Next/Later), retro/postmortem,
  status update. Owners and dates on everything; prints as the one-pager.
- **`pl4m-report`**: data reports — takeaway headline, KPI tiles, inline
  SVG line/bar charts drawn from JSON embedded in the page (zero-based
  bars, direct labels, theme-token colours), the data table from the same
  JSON, an as-of stamp. Snapshot by design: the CSP has no live data path.
- Tooling: `tools/build-examples.mjs` assembles each skill's
  `templates/*.src.html` (inline markers) into committed example pages;
  `tools/render-examples.mjs` renders them all in headless Chromium under
  pl4m's real CSP — screenshots to `docs/examples/`, fails on any CSP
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
  `20270309000100`, 2026-12-19) — the old "Standard keeps the last 10" was
  stale. Drafts (`releases_on_publish: false`) are Pro **and Team**.
- **Added**: ask the audience question (just them / specific people /
  public) once before publishing; write relative links from the first
  draft, not just before a mount; the MCP-only edit path for a published
  single-file page (`download_version` → edit → `publish_artifact`), which
  needs no CLI; "my team" disambiguation (named emails vs `org_id`); the
  `share` tool grants view only — roles change in the app's Share dialog;
  a plan is for the first mount or a move — a republish of an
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
  hand-written HTML linking rules are now stated as two separate rules —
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
