---
name: pl4m-links
description: Build a polished link-in-bio page (a Linktree-style page, but fully configurable) from a conversation, publish it with Platform (pl4m), and, on a plan with a site (Standard or Pro), put it on the user's pl4m site once they confirm. Use when the user wants a link page, link in bio, "linktree", profile/landing page with links, socials and buttons, a creator/business/portfolio card page, or wants to add, remove or reorder links on one they already have. Renders from one links.json (JSON Schema included) with four templates (minimal, creator, business, portfolio), themes, scheduled and pinned links, product, booking, FAQ, countdown, latest-post, hours and map blocks, and optional per-link click counts.
---

# Link pages with pl4m

You build the page from **one config file, `links.json`**. The script in this
skill turns it into **one self-contained `index.html`**, which you publish as
a single HTML artifact. "Add my new podcast" is then a one-line edit, a
rebuild and a republish to the same artifact.

Read the `pl4m` skill too if it is loaded. Its rules apply here: **private by
default, ask before anything goes public, no secrets in the page.**

## Files

| | |
|---|---|
| `templates/{minimal,creator,business,portfolio}/links.json` | starting configs. Copy one, don't edit in place |
| `templates/*/index.html` | what each builds to (for reference and screenshots) |
| `scripts/build.mjs` | `node build.mjs links.json [-o index.html] [--check]`: validates, warns, renders. Node 18+, no dependencies |
| `scripts/latest-post.mjs` | `node latest-post.mjs <feed-url>`: prints a `post` block from an RSS/Atom feed |
| `reference/links.schema.json` | the JSON Schema (draft-07). The contract |
| [reference/blocks.md](reference/blocks.md) | every block type, with an example each |
| [reference/theming.md](reference/theming.md) | colours, backgrounds, fonts, button styles, layouts, custom CSS/JS |
| [reference/storage.md](reference/storage.md) | click counting, and why email capture is not built on storage |

Script paths are relative to this skill's directory (`${CLAUDE_SKILL_DIR}` in
Claude Code).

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
   from the closest template. Keep `$schema` pointing at the schema. Give every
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
   `publish_artifact(content=<index.html>, title=<page.title>)`. Keep the
   returned `artifact_id` (write it into the working folder, e.g.
   `pl4m-links/.pl4m-artifact`, so a later edit republishes to the same
   artifact). On a Pro owner it's a draft: preview with `get_preview_url`, then
   `release_version` once the user is happy. Give the user the one link
   (`url`) to look at.
6. **Check the plan, then dry-run, then ask before mounting.** Read
   `list_orgs`. If `may_enable_site` is **false**, **stop here**: the one
   link is the page's address. Don't call `mount_artifact` (it's refused).
   Run `plan_mount` (it writes nothing) to see why. If `refusal.code` is
   `EMAIL_UNVERIFIED`, tell the user to confirm their email (free, one
   click) and come back. Otherwise, tell them a public `handle.pl4m.site`
   address needs Standard or higher. Don't use `tier` for this: it never
   says `unverified`.
   If it's true:
   - Read `list_site`: `site.url`, `site.audience`, and where the built-in
     index answers (`/` by default; mounting at `/` takes that path over,
     because a route always wins over the index). If they'd rather keep the
     index there, mount at `/links`, or move the index with
     `configure_index` (send every field).
   - Run `plan_mount(artifact_id, path)` and show the user its answer in one
     block: the full URL, who can read it (`exposure.makes_public: true`
     means **anyone on the internet**), any `conflicts` with your fix, and
     any `broken_links` (or "not fully checked" when
     `link_check_complete` is false). The `pl4m` skill's
     `reference/site-workspace.md` explains every field.
   - Ask: "This puts the page at **https://&lt;handle&gt;.pl4m.site/links/**,
     readable by anyone on the internet. OK?" Only after a yes:
     `mount_artifact(artifact_id, path)`. Then set `page.url` to the public
     URL, rebuild, and republish, so the canonical/og:url tags are right.
7. **Hand over**: print the public URL (or the one link if not mounted, which is
   always the case on Free), the
   artifact id, where `links.json` lives, and how to update ("tell me what to
   change; I'll edit links.json, rebuild and republish to the same artifact.
   The URL doesn't change").

### Updating later

Edit `links.json` → `build.mjs` → `publish_artifact(content=…, artifact_id=…)`.
No re-mount is needed: the site serves whatever version is live. If the
working folder is gone, the published page carries its config in
`<script id="pl4m-links-config" type="application/json">`, so recover
`links.json` from that (the user can paste the page source, or you fetch the
public URL if it's mounted).

### When the page is already on the user's site

If the page is mounted, or the user is editing several pages of their site,
use the site workspace from the `pl4m` skill (§4):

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

- Between pages on the **same site**, link **relatively** from where this
  page is mounted: at `/` write `about/` or `work/`; at `/links/` write
  `../about/`. **Not `/about`**: a root-absolute `href` refuses the mount
  with `ABSOLUTE_ASSET_PATH` (only `href="/"` itself is allowed). Never use
  an artifact host (`<code>.pl4m.site`) or an `app.pl4m.com/a/<code>` link
  for a page that's mounted: those are private addresses that ask visitors
  to sign in, and the link check flags them (`CODE_HOST_LINK`,
  `PRIVATE_LINK`).
- Link blocks are `https:` links to other sites, so for a sibling page on
  the same site, prefer the page's full public URL
  (`https://<handle>.pl4m.site/about/`). The schema allows only `https:`
  and the other schemes below, not relative paths.
- External links open in a new tab: `build.mjs` adds `target="_blank"
  rel="noopener noreferrer"` to every http(s) link. It does that because the
  app view frames the page without letting it navigate the top window, so a
  same-tab link to another site would try to load inside the frame.
- Allowed link schemes: `https:`, `http:`, `mailto:`, `tel:`, `sms:`.
  The schema refuses anything else, `javascript:` included.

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
- **Click counting** (`analytics.clicks: true`) uses pl4m artifact storage. It
  counts only when the page is opened through its **one link**, not on a site
  path (storage doesn't reach site hosts yet), and only after the owner sets
  "Saved data" to allow visitors to write. The counts are visible to anyone
  who can open the page. Read [reference/storage.md](reference/storage.md)
  and explain the trade-off **before** turning it on.

## Quality bar

Mobile-first (most visitors are on a phone), fast (no frameworks, ~20–30 KB
before images), accessible: every image has `alt` (empty only if decorative),
text contrast at AA, visible focus rings, 44 px+ tap targets, reduced-motion
respected. The build warns on contrast. Don't silence it, fix the colours. Keep
it to what the user asked for: five great links beat twenty-five.
