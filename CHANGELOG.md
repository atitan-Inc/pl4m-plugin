# Changelog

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
