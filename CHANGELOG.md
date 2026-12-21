# Changelog

## 0.2.1 (unreleased)

Audit fixes: shorter skills, same rules, three corrections verified against
hosty source.

- **Corrected**: version history is full on Standard too (hosty migration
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

The site workspace, now that hosty ships it.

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
  `/about`: on hosty a root-absolute `href` refuses the mount with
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
  marketplace `pl4m`: `/plugin marketplace add tylew/pl4m-plugin`, then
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
