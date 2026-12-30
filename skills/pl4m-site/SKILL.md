---
name: pl4m-site
description: Multi-page static sites for Platform (pl4m) - a home page, about page, docs or blog index and posts sharing one header, nav and footer, built by a tiny zero-dependency Node script into a dist/ folder with relative links only, a 404 page and a sitemap.xml, then published as one directory with the pl4m CLI and mounted on the user's site. Use when the user wants a website with several pages, a small blog, a docs site, a club or project site, or to add a page to such a site on pl4m. A single page is pl4m-page's.
---

# Multi-page sites with pl4m

A site is **one artifact holding a directory**: `index.html`,
`about/index.html`, `notes/index.html`, `notes/<post>/index.html`, a
`404.html` and a `sitemap.xml`. `templates/example-site/` is the working
reference: its sources, and the `dist/` its build writes (screenshot-checked
under pl4m's CSP). The foundation is `pl4m-style`; publishing, checking and
mounting are the `pl4m` skill's (§7 and
[site-workspace.md](../pl4m/reference/site-workspace.md)).

## Why a build script (and not copy-paste or JS includes)

`scripts/build-site.mjs` (zero dependencies, ~110 lines) fills one
`layout.html` per page. The alternatives fail on pl4m:

- **Copy-pasted nav** drifts the first time a page is added.
- **JS-fetched partials** leave every page without its nav when JS is off,
  flash on load, and add a request per page.
- The script runs once, on your machine; what gets published is plain HTML.
  Nothing runs at view time.

```sh
node scripts/build-site.mjs <site-dir> [out-dir]   # default <site-dir>/dist
```

## The source layout

- `site.json`: `title`, `lang`, `url` (the absolute address the site will
  be mounted at, for the sitemap), `updated`, `layout`, `styles` (CSS files
  inlined into every page, in order: `base.css`, a theme, the site's own),
  and `pages[]`, each with `path` (`""` home, `"about/"`, `"404.html"`),
  `src`, `title`, `description`, `nav` (its label, if it's in the nav),
  and for the 404 `"standalone": true` with `"layout":
  "layout-standalone.html"`.
- `layout.html`: placeholders `{{title}}` (the page's title, then
  "· site name", except on the home page), `{{description}}`, `{{site}}`,
  `{{css}}`, `{{nav}}`, `{{content}}` and `{{root}}`. Page fragments use
  `{{root}}` too: `<a href="{{root}}notes/">`. `{{root}}` is the page's
  relative way back to the site root (`./`, `../`, `../../`), so links
  stay relative and the dist works at any mount path.
- `pages/*.html`: each page's `<main>` content only.

The nav marks the current page `aria-current="page"` and its section
(`notes/` while reading a post) `aria-current="true"`.

## What the build checks (it exits 1 on any)

- A root-absolute `href`/`src` (`/about`): the mount refuses it
  (`ABSOLUTE_ASSET_PATH`). Only `href="/"` on a standalone page is allowed.
- A relative link to a page or file that isn't in the dist.
- A page link without its trailing slash (`about` instead of `about/`):
  relative links on the target would resolve from the wrong folder.
- A relative link on a standalone page (below).

## Two serving facts to design around

How Platform serves a mounted site:

1. **Inside a mount, an unknown extensionless path is served the mount's
   `index.html` with status 200** (the fallback for client-side routes).
   `/seeds/nots/` shows the home page, and its relative links then resolve
   from `/seeds/nots/`. That is why the build **inlines the CSS into every
   page** (no shared stylesheet to miss) and why links get checked before
   publishing rather than relying on a 404.
2. **The site's 404 page is whatever is mounted at `/404`**, used for paths
   where nothing is mounted. A `404.html` inside the dist isn't served by
   itself. So `404.html` is built as a **standalone** page (its own
   `layout-standalone.html`, everything inline, its only link `href="/"`):
   publish it as its own artifact and, with the user's yes, mount it at
   `/404`.

## The sitemap

`sitemap.xml` lists every non-standalone page as an absolute URL under
`site.json`'s `url` ([sitemaps.org](https://www.sitemaps.org/protocol.html):
`<loc>` must be absolute, and a sitemap may only list URLs under its own
folder). Once the user has chosen a mount path, set `url` to `list_site`'s
`site.address` plus that path, without doubling the slash; once the site is
mounted, the route's own `address` is the full URL, path included. Until
`url` is set, the example's `your-handle` placeholder is in the file: don't
submit it anywhere.

## Publish, check, mount

1. Build, then look: render every page at desktop and 390px (in this repo
   `node tools/build-examples.mjs && node tools/render-examples.mjs site`).
2. Check as if mounted: `pl4m check dist --path /seeds/`.
3. Publish the **dist**, not the sources: `pl4m publish dist --title
   "Riverside Seed Library" --tag site`. A new version of the same site is
   `pl4m publish dist <artifact-id>`.
4. Mounting is public on a personal site, and can be on a team's
   (`exposure.audience` in the plan says): `plan_mount`, show the result,
   explicit yes, then `mount_artifact` (the `pl4m` skill, §6).

Adding a page = a `pages[]` entry and a fragment, rebuild, re-check,
publish a new version. Never hand-edit `dist/`.
