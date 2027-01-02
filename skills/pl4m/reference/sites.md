# Sites: the public address

A site is the only way a page reaches the open internet, and there are two
ways onto one: mounting the page, or filing it into a folder published to the
site with "publish new items" on ([organising.md](organising.md#folders)).
The flow in detail (pull, preview, check, dry runs, every conflict kind) is
[site-workspace.md](site-workspace.md); this page is the model.

## Can this owner have a site?

An owner's **site** is `https://<handle>.pl4m.site/`, and `list_site`
reports it as `site.url` (absent until a handle is claimed). The one to give
people is `site.address` ([Addresses](#addresses)). **Every person has a site,
on Free too; a team needs a paid plan for its own.** Call `list_orgs` first. If
`may_enable_site` is false, the owner can't mount anything, so **stop at the
one link**. To find out why, run `plan_mount` (it writes nothing) and read
`refusal.code`:

- `EMAIL_UNVERIFIED`: the account's email isn't confirmed. Tell the user to
  confirm it (free, one click in the app), then try again.
- `QUOTA_EXCEEDED`, or anything else: this owner has no site, e.g. a team
  without a paid plan. Tell the user what the refusal says. If a team stops
  paying, its site goes offline and the team keeps its name. The site comes back
  if the team subscribes again.

Don't guess it from the plan name: a plan never says `unverified`, so a
user with an unconfirmed email would be told to pay. Don't call
`mount_artifact` to find out either.

## The site's name

- **On Free** the address is a word the person chooses plus a short ending
  Platform adds, like `dana-7k2q5.pl4m.site`. The word isn't reserved for them,
  and nobody can choose the ending. **On Pro and Team** they choose the whole
  name.
- **The person picks the word or name, never you.** If `site.url` is absent,
  ask them to choose it in the app, under Settings → Personal site (a team's:
  its Settings → Site & domain). Pages already mounted become public with the
  first address.
- **Show the exact address before anything is published there**: the plan's
  `address`, ending included. Never guess the ending.
- **Never change a name yourself.** Ask the person to change it in
  Settings. It can change once every 30 days. The old address leads to the new
  one for 30 days, then stops; from 90 days after the change, somebody else can
  claim the old name. `app.pl4m.com` links never change.
- After a change, update `--owner <old>/…`, saved `/u/<old>/…` paths, and links
  between pages that use the full old address.
- **A name** has lowercase letters, digits and hyphens, up to 32 characters. A
  new one can't have two hyphens in a row, or end in a hyphen plus five
  characters shaped like a free address's ending, such as `dana-7k2q5`. Names
  that already exist stay as they are.
- On Free, past 10,000 requests a day or 100,000 a month across the account, the
  site and its "Anyone with the link" pages show "temporarily unavailable" until
  the next day or month. A free site has no custom domain.

## Who can read a page: its route's `audience`

Read it every time from the route's `audience` (`list_site`,
`get_site_manifest`), or from `exposure.audience` in a plan. Never infer it
from the account type:

- `public`: anyone on the internet, no sign-in.
- `org_members`: only the members of the workspace the page belongs to.

`site.audience` is only the rule for the site's **root**. A section can be
public on a site whose root is members-only, and the reverse. A personal site
is always `public`.

## Team sites: one site, a section per workspace

Teams (orgs) come from a paid **Team checkout in the app**; no tool creates
one. `list_orgs` lists those the user belongs to, `list_workspaces(team_id=…)`
lists the workspaces inside one, and `owner_id` on the site tools picks one.

- **A team has one site.** Each workspace has the section `/<slug>/` on it. A
  workspace's `owner_id` on the site tools means the team's site.
- The root and each section are members-only unless the team's owners or
  admins make them public. **A page is public only when its path's rule and
  its workspace's rule are both public.**
- **`path` is always the full site path**: `/design/about/`, never `/about/`.
  Nothing is prefixed for you, and a path outside the section is refused.
  With a workspace's `owner_id`, `site.section.base_path` (`list_site`) gives
  the prefix.
- A plain member may only mount under `/u/<their-handle>/`. The rest is for
  owners and admins. A member whose own address is a free one (word plus
  ending) has no section.

## Mount, unmount, move

- **`mount_artifact(artifact_id, path)` puts a page on the site.** Where the
  plan's `exposure.audience` is `public`, that means the open internet.
  **Run `plan_mount` with the same arguments first**, show the user the
  result (full URL, who can read it, conflicts, links that break), and
  **mount only after an explicit yes.** "Put it up" or "deploy it" isn't consent to a public URL.
- A path is a **tree** with the trailing slash added (`/work` means `/work/`
  and everything under it), and the **longest prefix wins**.
- A site serves **live** versions only. Where `releases_on_publish` is
  false, `release_version` before mounting (`INVALID_STATE` otherwise).
- **A page in Drafts can't be mounted** (`PRIVATE_NOT_MOUNTABLE`). With the
  user's OK, `share_with_team` first; or, when its publish returned
  `requested_owner_id`, publish again into that workspace
  ([organising.md](organising.md#a-workspace-inside-a-team)) and mount the
  new page. Releasing a version doesn't take a page out of Drafts.
- Mount refusals: `QUOTA_EXCEEDED` (this owner has no site: stop at the one
  link), `EMAIL_UNVERIFIED` (the user confirms their email),
  `ABSOLUTE_ASSET_PATH` (a root-absolute `src`/`href`, below),
  `MOUNT_CHECK_INCOMPLETE` (the pre-mount scan couldn't finish: a refusal,
  not a pass, so make the artifact smaller), `FORBIDDEN` (on an org site the
  hint names the rule), `INVALID_STATE` (no live version),
  `PRIVATE_NOT_MOUNTABLE` (a draft, above).
- `unmount(path)` stops that path, and nothing else. The page's shares, its
  general access and any other route it has stay as they are, so don't tell
  the user it is private again without checking those (`access_state` in
  `get_artifact`).
- `move_route(from_path, to_path)` leaves a **301** at the old path by
  default. Keep it unless nothing links there. **Run
  `plan_move_route(from_path, to_path)` first** and show the result.
  **A move can make a page public**: from a members-only part of a team site
  into a public section, the plan says `exposure.makes_public: true`. Treat it
  like a public mount: explicit yes first.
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

- A site's address is `site.address` from `list_site`: on the custom domain
  once one is live and the front page is public, else on `<handle>.pl4m.site`.
  Each entry in `routes[]` has its own `address`, the full URL to give people
  for that page, by the same rule. `site.url` is always the platform address.
- `create_site_sign_in_url(handle, path=…)` (`site.handle`) makes a link that
  opens the site at `path`, a full site path such as `/legal/brief/` (default
  `/`). On a site with no members-only part, `url` is the plain address and
  nothing is created. Otherwise a member gets a 5-minute sign-in link in
  `url`, and anyone who has it can open the site as the user. Give people
  `address`, never `url`.
- **Custom domains** need a plan that has them, and an owner or admin to
  change them. `list_domains` shows them. `add_domain(hostname=…)` returns the
  DNS records the user must add; then `check_domain(hostname=…)` looks again,
  and is what makes a finished domain go live. `remove_domain(hostname=…)`
  without `confirm` writes nothing and says what would stop. With it, a live
  domain and every link to it stop at once, so get the user's yes first. No
  CLI command adds or removes one.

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
needs pull, edit, publish: [versions.md](versions.md#editing-something-already-published)).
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
   `plan_move_route` for a move: show the result and who can read the page
   there, wait for a yes.
   For a page **already mounted**, a new version needs only step 4's check,
   plus the user's OK where it goes live immediately. After any real mount,
   move, release or rollback, run `pl4m check` once more.

**Reading a plan**: one short block, not the raw JSON: the full URL and
audience (`exposure.makes_public: true` means **anyone on the internet**, in
those words), each conflict with your fix, and each broken link (or "not
fully checked" when `link_check_complete` is false, never "no links break").
Then ask. Every field and conflict kind:
[site-workspace.md](site-workspace.md#4-dry-runs-plan_mount-and-plan_move_route).
