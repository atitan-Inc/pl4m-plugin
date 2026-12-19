# Changelog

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
