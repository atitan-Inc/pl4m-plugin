---
name: pl4m-links
description: Build a polished link-in-bio page (a Linktree-style page, but fully configurable) from a conversation, publish it with Platform (pl4m), and put it on the user's pl4m site (every person has one, on Free too) once they confirm. Use when the user wants a link page, link in bio, "linktree", profile/landing page with links, socials and buttons, a creator/business/portfolio card page, or wants to add, remove or reorder links on one they already have. Renders from one links.json (JSON Schema included) with four templates (minimal, creator, business, portfolio), themes, scheduled and pinned links, product, booking, FAQ, countdown, latest-post, hours and map blocks, and optional per-link click counts.
---

# Link pages with pl4m

You build the page from **one config file, `links.json`**. The script in this
skill turns it into **one self-contained `index.html`**, which you publish as
a single HTML artifact. "Add my new podcast" is then a one-line edit, a
rebuild and a republish to the same artifact.

Read the `pl4m` skill too if it is loaded. Its rules apply here: **private by
default, ask before anything goes public, no secrets in the page.**

## Files

Templates are in `templates/{minimal,creator,business,portfolio}/`
(`links.json` plus the `index.html` it builds to). Copy a `links.json`, don't
edit it in place. The contract is `reference/links.schema.json` (draft-07);
[reference/blocks.md](reference/blocks.md) shows every block type,
[reference/theming.md](reference/theming.md) colours, backgrounds, fonts,
button styles, layouts and custom CSS/JS, and
[reference/storage.md](reference/storage.md) click counting. The scripts
(Node 18+, no dependencies; paths relative to this skill's directory,
`${CLAUDE_SKILL_DIR}` in Claude Code):

- `node scripts/build.mjs links.json [-o index.html] [--check]` — validates,
  warns, renders.
- `node scripts/latest-post.mjs <feed-url>` — prints a `post` block from an
  RSS/Atom feed.

## The flow

1. **Interview briefly.** Ask for: name and one-line tagline, a photo or logo
   (URL, or a file you can turn into a data URI), the links in order of
   importance, social accounts, and the feel (pick a template: **minimal**
   writer/personal, **creator** with avatar, socials, media, merch, **business**
   with hours, map, booking, contact, **portfolio** with a work grid). If they give
   an existing Linktree or profile URL **and ask you to**, read it and draft
   from it. Don't invent their links, handles, prices or opening hours. Leave a
   block out rather than fake it.
2. **Draft `links.json`** in a working folder (e.g. `./pl4m-links/links.json`)
   from the closest template. Don't add a `$schema` key: `build.mjs`
   validates against the bundled schema itself, and a relative `$schema`
   path breaks when the file is copied out of the skill. Give every
   clickable block a short stable `id` (click counts and edits key on it).
3. **Build and check**:
   `node ${CLAUDE_SKILL_DIR}/scripts/build.mjs pl4m-links/links.json`.
   It refuses an invalid config with the path of each problem, and **warns**
   about contrast below WCAG AA (4.5:1), schedules that have ended, and image
   backgrounds without an overlay. Fix the warnings unless the user chooses
   otherwise.
4. **Preview locally** before publishing: open `pl4m-links/index.html` in a
   browser for the user, or describe/screenshot it if you can. Iterate on the
   config, never on the HTML.
5. **Publish privately**:
   `pl4m publish pl4m-links/index.html --title "<page.title>"` (the page is on
   disk, so it goes through the CLI: `pl4m` skill §7). Keep the artifact id it
   prints (write it into the working folder, e.g.
   `pl4m-links/.pl4m-artifact`, so a later edit republishes to the same
   artifact). Where `list_orgs` reports `releases_on_publish: false`, viewers
   don't see it yet: preview with `get_preview_url(artifact_id, version_id)` (the
   version id is in the CLI's `release it with: pl4m release <id> <version-id>`
   line), then
   `release_version` once the user is happy. Give the user the one link
   (`url`) to look at.
6. **Mounting on the site** follows the `pl4m` skill §6: read `list_orgs`
   (if `may_enable_site` is false, **stop at the one link** — run
   `plan_mount` only to read `refusal.code` for why), then `plan_mount`,
   show the user the plan, and mount only after an explicit yes. On Free the
   site's address is a word the user picks plus an ending Platform adds: show
   the exact address first. The L-specific choices:
   - Mount at `/links/` unless the user wants the page at `/`. The built-in
     index answers at `/` by default; a route mounted there wins over it, so
     to keep the index, use `/links` or move the index with
     `configure_index` (send every field).
   - After mounting, set `page.url` to the page's `address` in `list_site`,
     rebuild, and republish, so the canonical/og:url tags are right.
7. **Hand over**: print the public URL (or the one link if not mounted), the
   artifact id, where `links.json` lives, and how to update ("tell me what to
   change; I'll edit links.json, rebuild and republish to the same artifact.
   The URL doesn't change").

### Updating later

Edit `links.json` → `build.mjs` →
`pl4m publish pl4m-links/index.html <artifact-id>`.
No re-mount is needed: the site serves whatever version is live. If the
working folder is gone, the published page carries its config in
`<script id="pl4m-links-config" type="application/json">`, so recover
`links.json` from that (the user can paste the page source, or you fetch the
public URL if it's mounted).

### When the page is already on the user's site

If the page is mounted, or the user is editing several pages of their site,
use the site workspace from the `pl4m` skill (§7):

1. `pl4m pull --site` brings every mounted page into `./pl4m-site/<folder>/`
   and records the live version each came from in `pl4m.site.json`.
2. Edit `links.json`, rebuild into that page's folder
   (`build.mjs links.json -o pl4m-site/<folder>/index.html`), and preview
   with `pl4m preview` (`http://127.0.0.1:4321/`, routed like the site,
   local only).
3. Run `pl4m check pl4m-site/<folder> --path <mount-path>` and show the
   user the result.
4. Compare `get_site_manifest`'s `live_version_id` for that path with
   `pl4m.site.json`. If they differ, someone changed the page since you
   pulled: ask before you publish over it. Then republish to the same
   artifact. Where `list_orgs` reports `releases_on_publish: true`,
   publishing a mounted page makes it live straight away, which is why
   step 3 comes first.

`links.json` is still the source. The published `index.html` carries it in
`<script id="pl4m-links-config">`, so a pulled folder is enough to recover
it.

## Linking from the page

Two different rules apply, and they don't conflict:

- **Link blocks in `links.json` take absolute URLs only.** The schema allows
  `https:`, `http:`, `mailto:`, `tel:` and `sms:`, and refuses anything else
  — `javascript:` and relative paths included. So a link block that points
  at a sibling page on the same site uses that page's full
  `address` from `list_site` (with the trailing slash) — which
  exists only once that page is **mounted**. Before the mount, leave the
  block out and add it after, rather than guessing the URL. Never use an
  artifact host (`<code>.pl4m.site`) or an `app.pl4m.com/a/<code>` link for
  a mounted page: those are private addresses that ask visitors to sign in,
  and the link check flags them (`CODE_HOST_LINK`, `PRIVATE_LINK`).
- **Hand-written HTML** (`custom.js`, a custom block, any markup outside
  `links.json`) follows the `pl4m` skill's relative-link rule: at `/` write
  `about/`, at `/links/` write `../about/`, **never `/about`** — a
  root-absolute `href` refuses the mount with `ABSOLUTE_ASSET_PATH` (only
  `href="/"` itself is exempt).
- External links open in a new tab: `build.mjs` adds `target="_blank"
  rel="noopener noreferrer"` to every http(s) link. It does that because the
  app view frames the page without letting it navigate the top window, so a
  same-tab link to another site would try to load inside the frame.

## What the platform allows (and what it means for the page)

pl4m serves every page with a strict CSP. The templates are built around it:

- **No third-party iframes** (`frame-src 'self'`): YouTube, Spotify and
  Maps can't be embedded as players. `embed` and `map` blocks are rich cards
  that open the content on its own site (YouTube thumbnails are filled in
  automatically). Don't promise an inline player.
- **No form posts** (`form-action 'none'`) and **no fetch to arbitrary
  sites** (`connect-src` is the page's own origin plus a handful of script CDNs
  such as cdnjs, jsdelivr and unpkg: not a feed host, not a newsletter
  provider): the `contact` block opens the visitor's mail app;
  `subscribe` links to the user's newsletter provider; a `post` block is
  captured at build time (`latest-post.mjs`), so refreshing it means a rebuild
  and a republish.
- **Images from any https host**, `data:` URIs, and **Google Fonts** are fine.
  Prefer an https image URL the user owns. A data URI works but counts toward
  the 16 MiB single-file limit and makes every edit re-upload the image.
- **Click counts** (`analytics.clicks: true`) are off by default. Read
  [reference/storage.md](reference/storage.md) and explain the trade-offs
  (one-link only, owner must widen "Saved data", counts are public and
  approximate) **before** turning them on.

## Quality bar

Mobile-first, fast, accessible: the build warns on contrast — fix the
colours, don't silence it — and five great links beat twenty-five.
