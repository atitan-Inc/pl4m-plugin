# The site workspace, in detail

The short version is in [../SKILL.md](../SKILL.md) §4. This file covers the
details: what `pl4m pull --site` writes, what the preview does and doesn't
emulate, and how to read a dry-run plan and a link-check report.

The order, every time:

```
pull → edit locally → preview → check → (compare) publish → confirm → mount / move / release
```

## 1. Pull: `pl4m pull --site`

```sh
pl4m pull --site [--owner ID] [--out DIR] [--force]
```

It writes `./pl4m-site/` (or `--out DIR`):

- **one folder per mounted path.** The folder is per path, not per artifact.
  `/` is `_root`, and `/docs/api/` is `docs--api`. An artifact mounted at two
  paths gets two folders.
- **`pl4m.site.json`**, which holds:
  - `manifest`: the `get_site_manifest` answer, verbatim.
  - `routes[path]`: `folder`, `artifact_id`, `artifact_code`, `title`,
    `version_id`, `version_seq`, and `files` (the sha256 of every file as it
    was pulled).

`version_id` is the live version that folder came from. `files` is the
baseline that "local changes" are measured against.

stdout is the directory. stderr has one line per path:

| the site | your folder | what pull does |
|---|---|---|
| unchanged | unchanged | nothing; `up to date` |
| unchanged | edited | leaves it; `kept your local changes` |
| moved | unchanged | updates it to the new live version |
| moved | edited | **refuses the whole pull**, listing the changed, added and deleted files (up to 4 of each, then "and N more"). Nothing is written |
| moved | edited, with `--force` | overwrites the folder. Files you added are kept |
| no longer mounted | anything | keeps the folder; `no longer mounted on the site` |

**Never pass `--force` without the user's yes.** It overwrites their edits
with the site's newer version. When a pull refuses, show the user the list it
printed and ask which side wins. If they want to keep their edits, publish
them first or copy them somewhere else.

To try a page that isn't on the site yet, add a route to `pl4m.site.json`
by hand: `"/contact/": { "folder": "contact" }`. The preview serves it as a
local-only route.

Over MCP, without the CLI, `get_site_manifest` gives the route table and
`download_version(artifact_id, version_id)` gives the files of one version:
`files[]` (each with `size` and `sha256`) and a `download_url` that returns
a zip and lasts **five minutes**. That URL acts as the user, so never paste
it anywhere. Leave out `version_id` to get the live version. A version that
isn't live can be downloaded only by the owning account's writers.

## 2. Preview: `pl4m preview`

```sh
pl4m preview [--dir DIR] [--port 4321] [--runtime-origin URL]
```

- The bar is at `http://127.0.0.1:4321/` and the pages are on port+1
  (`:4322`). stdout is the bar's URL. **Give the user that URL.** The process
  runs until Ctrl-C, so start it in the background.
- **The routing is the serve Worker's own code**, so local routing matches
  the site: mounts, the no-slash spelling of a mount, `index.html`, the SPA
  fallback inside a mount, the owner's `/404` page, the built-in index,
  redirects, reserved prefixes, and every header, CSP included. A route
  serves **its folder as it is on disk**, so edits show on reload.
- The top bar is the app's own bar, with a strip that says "Local preview:
  localhost, not live". On a folder that maps to an artifact, Share and
  Versions act on the **real** artifact through a local proxy that uses the
  `pl4m login` token. Versions lists "local changes (unpublished)" first.
  An unpublished folder shows a **Publish** button, which asks before it
  publishes a new private artifact. Nothing is mounted or shared from the
  bar.
- **What the preview doesn't emulate:** custom-domain aliases, takedowns,
  usage stops, the owner's Google Tag Manager (blocked locally, allowed on
  the site), and the access check on an org site. The index has no
  descriptions or dates. A JSX page needs `--runtime-origin`. After the user
  clicks a link inside the frame, the bar still shows the first page.
- It binds `127.0.0.1` only. If the port is taken it says so and exits;
  pick another `--port`. **Don't kill whatever holds the port.**

## 3. Check: `pl4m check` / `check_site_links`

```sh
pl4m check [--owner ID]                  # the site as it is now
pl4m check <dir> --path /docs/           # as if <dir> were mounted at /docs/
```

MCP: `check_site_links(owner_id?, local_dir?, path?)`. `local_dir` and
`path` go together, and `local_dir` works **over stdio only**. Over
`app.pl4m.com/mcp`, check local files with the CLI.

The check runs on the server and reads the site's pages from storage.
Nothing is fetched from the internet, and nothing is published or mounted by
checking. Each finding has `page`, `file`, `line`, `column`, `href`,
`resolved`, `message` and `hint`:

| code | means | fix |
|---|---|---|
| `BROKEN_LINK` | an internal link to a path that 404s on the site | point it at a mounted path, or mount the page it means |
| `MISSING_ASSET` | an image, script or stylesheet that isn't in the archive it resolves into | add the file, or fix the relative path |
| `MISSING_ANCHOR` | `#id` with no element of that id on the target page | fix the id, or the anchor |
| `CODE_HOST_LINK` | a link to an artifact's own `<code>` address | link to its site path instead (`hint` names it) |
| `PRIVATE_LINK` | the same kind of link, to an artifact visitors can't open (public sites only) | link to its site path, or don't link to it |

- **`complete: false` is not a clean result.** `note` says which bound it
  hit. The CLI exits 1 on any finding **and** on an incomplete check, so
  `pl4m check && …` is safe to chain.
- **It's metered.** Each check counts against `site.link_checks_per_hour`,
  the site owner's budget: 30 on Free and Standard, 120 on Pro and Team,
  5 unverified. The link half of a dry run counts too. `usage` (`used` /
  `limit`) shows what's left. Over the limit is `RATE_LIMITED` with a retry
  time. Don't loop on it: tell the user when checks are available again.

## 4. Dry runs: `plan_mount` and `move_route(dry_run=true)`

`plan_mount(artifact_id, path, owner_id?)` takes the same arguments as
`mount_artifact`. `move_route(from_path, to_path, leave_redirect?,
owner_id?, dry_run=true)` plans a move. Neither writes anything. Both return:

| field | read it as |
|---|---|
| `would_succeed` | whether the real call would work, as far as a read can tell. A change in between can still refuse it |
| `refusal` | the exact error envelope the real call would return |
| `conflicts[]` | `{kind, path, blocking, message}`. `blocking: true` means the real call would be refused |
| `route_changes[]` | `{change, path, to_path, artifact_id}`, with `change` one of `add`, `move`, `redirect_add`, `redirect_repoint`, `redirect_remove` |
| `exposure` | `{audience, makes_public, message}`. A move returns it too, always with `makes_public: false` (one site, one audience) |
| `broken_links[]` | links that work **now** and would **not** after, in every mounted page. Links that are already broken aren't repeated (that's what the link check is for) |
| `link_check_complete`, `link_check_note` | `false` means `broken_links` is missing or cut short. **"Nothing listed" doesn't mean nothing breaks** |

**Conflict kinds.** Blocking (the real call would be refused):

| kind | means | say to the user |
|---|---|---|
| `occupied` | something is already mounted at that path | name what's there, then offer another path, or move or unmount it (with their OK) |
| `reserved` | `/_pl4m/` or `/_t/`, or `/u/` on an org site | pick another path |
| `invalid_path` | not a valid site path | fix the spelling |
| `not_authorised` | this credential may not route there (on an org site, a plain member only gets `/u/<their-handle>/`) | an owner or admin does it, or use the member's own section |
| `handle_hold` | `/u/<handle>/` on an org site, where the handle was given up and is held for its previous holder for 90 days | pick another path |
| `section_unavailable` | `/u/<handle>/` where nobody holds the handle, or the holder isn't a current member | pick another path, or an owner or admin decides |

Not blocking (it will happen, so say so before you go ahead):

| kind | means |
|---|---|
| `redirect_replaced` | a 301 at that path is replaced by the route |
| `index_shadowed` | the built-in index answers at that path, and the route will win over it |
| `takes_subtree` | the new path takes over part of another route's tree |
| `shadowed_by_deeper` | deeper routes keep their own subtrees under this one |
| `site_not_serving` | no handle is claimed yet, so the site has no address and serves nothing. The mount still works |

**What to show the user before a mount** (one short block, not the raw
JSON):

1. the full URL (`site.url` + path), and **who can read it**:
   `exposure.makes_public: true` means anyone on the internet, with no
   sign-in;
2. any blocking conflict and your proposed fix, or "no conflicts";
3. each non-blocking conflict, in one line each;
4. each broken link as `page → href`, or "no links break". Say
   **"not fully checked"** when `link_check_complete` is false.

Then ask. After a yes, call the real `mount_artifact` / `move_route`. If the
real call is refused anyway (something changed in between), show that
refusal. Don't retry blindly.

**Moves.** `move_route` leaves a 301 at the old path by default, and
repoints redirects that pointed at the old path. With
`leave_redirect: false`, every link to the old path breaks, and
`broken_links` lists them. Keep the redirect unless the user says nothing
links there.

## 5. Linking between pages: relative only

**A root-absolute `href` or `src` (`/about`, `/assets/x.js`) refuses the
mount** with `ABSOLUTE_ASSET_PATH`. It's only a warning when you publish.
The pre-mount scan matches every `src="/…"` and `href="/…"` in every HTML
file, page links included. The exceptions are `href="/"` exactly, and
protocol-relative `//host/…`.

So link between pages with relative paths, resolved from the page's own
URL. Mount paths always end in `/`. **Give and link every page URL with its
trailing slash.** The site answers `/about` with a 200, not a redirect, so
from `/about` the link `./style.css` resolves to `/style.css` and misses:

| from the page at | to the page at | write |
|---|---|---|
| `/` | `/about/` | `about/` |
| `/about/` | `/` | `../` |
| `/about/` | `/work/ledger/` | `../work/ledger/` |
| `/work/ledger/` | `/about/#team` | `../../about/#team` |
| any page | its own assets | `./style.css`, `./assets/app.js` |

- **Never** link to `<code>.pl4m.site` or `app.pl4m.com/a/<code>` from a site
  page. Those are the artifact's private addresses: they ask visitors to sign
  in, and the link check flags them as `CODE_HOST_LINK` / `PRIVATE_LINK`.
- **To fix an `ABSOLUTE_ASSET_PATH` refusal:** the error names the `file`,
  `line` and `column` of the first one. Rewrite each `/x` as a relative path
  from that page, or rebuild with `base: './'` (Vite). Then republish, run
  `pl4m check <dir> --path <mount>`, and mount again.
- After moving a page, its relative links to other pages change too. Re-run
  the check.

## 6. Index pages: `configure_index`

The built-in index is a generated list of mounted artifacts (title,
description, date). It's **on at `/` by default**.

- `configure_index(enabled, path, artifact_ids?, owner_id?)` **replaces the
  whole configuration**, so always send every field.
- `path` answers at that **exact** path only, not as a tree. On an org site
  it can't be at or under `/u/`.
- `artifact_ids` is an explicit, ordered list (at most 200, each a live
  artifact of this owner). Leave it out for "every mounted artifact, in path
  order". An **empty list is refused**: use `enabled: false` to show nothing.
- A route mounted at the index's path always wins (`index_shadowed` in a
  plan). To put a hand-made home page at `/`, either let it shadow the index,
  or move the index first (e.g. `path: "/all/"`) so it stays reachable.
- Org sites: owners and admins only.
- A **hand-made** index page is an ordinary artifact with relative links
  (`work/ledger/`, `about/`). Mount it like any other page, and check it.

## 7. The compare before you publish

The workspace exists so you never overwrite a newer remote version by
accident. Before publishing a folder that maps to an artifact:

1. Read `get_site_manifest` (or run `pl4m pull --site`, which only refuses
   and never overwrites). Compare `routes[].live_version_id` for that path
   with `routes[path].version_id` in `pl4m.site.json`.
2. **The same:** safe to publish:
   `pl4m publish pl4m-site/<folder> <artifact_id>`.
3. **Different:** someone published since you pulled. **Stop and ask.**
   Show the user what moved (`pl4m pull --site` lists the files). Don't
   publish over it, and don't `--force` the pull, until they choose.
4. After your own publish goes live, the next `pull --site` sees "site moved
   + folder edited" and refuses, because the baseline is still the old
   version. Confirm the live files match your folder (`download_version`:
   compare each `sha256` with your local files). When every file matches,
   `pl4m pull --site --force` re-baselines and loses nothing. When they don't
   match, ask first.
