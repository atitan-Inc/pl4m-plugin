# Sites: the public address

A site is the only way a page reaches the open internet, and there are two
ways onto one: mounting the page, or filing it into a folder published to the
site with "publish new items" on ([organising.md](organising.md#folders)).
The flow in detail (pull, preview, check, dry runs, every conflict kind) is
[site-workspace.md](site-workspace.md); this page is the model.

## Can this owner have a site?

An owner's **site** is `https://<handle>.pl4m.site/`, and `list_site`
reports it as `site.url` (`null` until a handle is claimed). **Sites are a
paid feature (Standard, Pro and Team).** Call `list_orgs` first. If
`may_enable_site` is false, the owner can't mount anything, so **stop at the
one link**. To find out why, run `plan_mount` (it writes nothing) and read
`refusal.code`:

- `EMAIL_UNVERIFIED`: the account's email isn't confirmed. Tell the user to
  confirm it (free, one click in the app), then try again.
- `QUOTA_EXCEEDED`, or anything else: the plan has no site. Tell the user
  that a public site address needs Standard or higher.

Don't guess it from the plan name: a plan never says `unverified`, so a
user with an unconfirmed email would be told to pay. Don't call
`mount_artifact` to find out either.

## Who can read it: `site.audience`

Read it from `list_site` or `get_site_manifest` every time; don't infer it:

- `public`: anyone on the internet, no sign-in. Every personal site, and a
  team workspace's site once its owners or admins have made it public.
- `org_members`: the workspace's members only. A team workspace's site is
  members-only unless it's been made public.

Teams (orgs) come from a paid **Team checkout in the app**; no tool creates
one. `list_orgs` lists those the user belongs to, and `owner_id` on the site
tools picks one. On an org site, a plain member may only mount under
`/u/<their-handle>/`. The rest of the site is for owners and admins.

## Mount, unmount, move

- **`mount_artifact(artifact_id, path)` puts a page on the site.** On a
  `public` site that means the open internet. **Run `plan_mount` with the
  same arguments first**, show the user the result (full URL, who can read
  it, conflicts, links that break), and **mount only after an explicit
  yes.** "Put it up" or "deploy it" isn't consent to a public URL.
- A path is a **tree** with the trailing slash added (`/work` means `/work/`
  and everything under it), and the **longest prefix wins**.
- A site serves **live** versions only. Where `releases_on_publish` is
  false, `release_version` before mounting (`INVALID_STATE` otherwise).
- Mount refusals: `QUOTA_EXCEEDED` (no site on this plan: stop at the one
  link), `EMAIL_UNVERIFIED` (the user confirms their email),
  `ABSOLUTE_ASSET_PATH` (a root-absolute `src`/`href`, below),
  `MOUNT_CHECK_INCOMPLETE` (the pre-mount scan couldn't finish: a refusal,
  not a pass, so make the artifact smaller), `FORBIDDEN` (on an org site the
  hint names the rule), `INVALID_STATE` (no live version).
- `unmount(path)` makes the page private again. The artifact and its one
  link are untouched.
- `move_route(from_path, to_path)` leaves a **301** at the old path by
  default. Keep it unless nothing links there. **Run
  `plan_move_route(from_path, to_path)` first** and show the result.
- Renaming an artifact (`update_artifact(artifact_id, title=…)`) never
  changes a path it is mounted at; moving its route never changes its title.
  Neither needs a republish. (Its `slug` is its path only inside a folder
  published to a site: changing it there takes the old path down.)

## The built-in index

A generated list of the site's mounted artifacts, **on at `/` by default**.
`configure_index` **replaces the whole configuration**: send `enabled`,
`path`, and `artifact_ids` (in order, or leave it out for "all, in path
order"; an empty list is refused, use `enabled: false`). A route mounted at
the index's path always wins. More: [site-workspace.md](site-workspace.md#6-index-pages-configure_index).

## Addresses

- A site's address is `site.url` from `list_site`.
  `create_site_sign_in_url(handle)`: on a public site `url` is that address
  and nothing is created. A members-only site gets a 5-minute sign-in URL in
  `url`. Give people `site_url`, never `url`.
- **Custom domains** exist (`get_site_manifest` lists them under
  `hostnames`). **No tool or CLI command adds one**: it's a setting in the
  user's Platform account.

## Linking between pages: relative, never `/about`

Link pages to each other with **relative** paths: from `/` write `about/`,
from `/about/` write `../` or `../work/ledger/`, and the page's own assets
are `./style.css`. Worked examples:
[site-workspace.md](site-workspace.md#5-linking-between-pages-relative-only).

**Always give and link page URLs with the trailing slash** (`/about/`, not
`/about`). The site serves `/about` too, with a 200 and no redirect, but
relative links on that page then resolve from `/`, so `./style.css` and
`ledger/` miss.

**A root-absolute `href="/about"` or `src="/x.js"` refuses the mount** with
`ABSOLUTE_ASSET_PATH` (only a warning when you publish). The pre-mount scan
treats every `/…` link as one that escapes the mount; only `href="/"`
exactly and protocol-relative `//host/…` are exempt. The fix: rewrite each
`/x` relative to that page (the error gives `file`, `line` and `column`), or
rebuild with `base: './'`, then republish and check again.

**Never** link to an artifact's own host (`<code>.pl4m.site`) or its
`app.pl4m.com/a/<code>` link from a site page. Those are private addresses
that ask visitors to sign in, and they don't follow the page when its route
moves.

## The site workspace, in order

Use it for multi-page sites and built directories (a single-file page only
needs `download_version` → `publish_artifact`, [versions.md](versions.md)).
It needs the CLI ([cli.md](cli.md)).

1. **Pull.** `pl4m pull --site` writes `./pl4m-site/` (one folder per mounted
   path; `/` is `_root`) and `pl4m.site.json` (the manifest, plus the live
   `version_id` and file hashes each folder came from). It **never
   overwrites a local edit**; **don't pass `--force` without the user's
   yes.** One artifact: `pl4m pull <id> [--out DIR]`. MCP only:
   `get_site_manifest` + `download_version`.
2. **Edit locally.** To add a page, add `"/contact/": { "folder": "contact" }`
   to `pl4m.site.json`.
3. **Preview.** `pl4m preview` in the background; give the user
   `http://127.0.0.1:4321/`. Local only: nothing goes to production. If the
   port is taken, pick another `--port`; never kill what holds it.
4. **Check.** `pl4m check <folder> --path <mount-path>` checks the local
   build as if mounted (`check_site_links(local_dir, path)` on a local stdio
   server only); `pl4m check` alone checks the live site. Fix
   `BROKEN_LINK`, `MISSING_ASSET`, `MISSING_ANCHOR`, `CODE_HOST_LINK`,
   `PRIVATE_LINK`. Exit 1 also means **incomplete**, which isn't a pass.
   Checks are metered per hour (`RATE_LIMITED`): don't loop.
5. **Compare, then publish.** `get_site_manifest`'s `live_version_id` for
   that path must equal `version_id` in `pl4m.site.json`. **If they differ,
   someone published since you pulled: stop and ask.** If they match:
   `pl4m publish pl4m-site/<folder> <artifact_id>`. Where
   `releases_on_publish` is true, publishing a mounted artifact **is** a
   release, so step 4 comes first.
6. **Confirm, then mount, move or release.** `plan_mount` for a first mount,
   `plan_move_route` for a move: show the result, wait for a yes.
   For a page **already mounted**, a new version needs only step 4's check,
   plus the user's OK where it goes live immediately. After any real mount,
   move, release or rollback, run `pl4m check` once more.

**Reading a plan**: one short block, not the raw JSON: the full URL and
audience (`exposure.makes_public: true` means **anyone on the internet**, in
those words), each conflict with your fix, and each broken link (or "not
fully checked" when `link_check_complete` is false, never "no links break").
Then ask. Every field and conflict kind:
[site-workspace.md](site-workspace.md#4-dry-runs-plan_mount-and-plan_move_route).
