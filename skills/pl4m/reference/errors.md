# pl4m result codes

Every tool answers `{ ok, ... }`. On `ok: false`, `errors[0]` is the cause. It
carries `code`, `message`, `file` / `line` / `column` where they apply, and a
`hint` written for you. `stage` says where a publish stopped (`validate`,
`build`, `upload`). Warnings never fail a publish.

The size and rate limits themselves are in [publishing.md](publishing.md#limits).

## Errors

| Code | Usually means | Fix |
|---|---|---|
| `VALIDATION_ERROR` | an argument is malformed, or the tool doesn't take it (every tool refuses an unknown argument): an id that isn't a UUID, a path with `..`, both `content` and `file_path` on a local stdio server, `file_path` or `local_dir` over the hosted server | the message names the field; pass the id exactly as a tool returned it |
| `UNSUPPORTED_IMPORT` | JSX imports a package outside Claude's library set | use an allowed package (listed in the error), or build a directory app instead |
| `SYNTAX_ERROR` | JSX/HTML doesn't parse | fix it at `line`/`column` |
| `NO_DEFAULT_EXPORT` | a JSX artifact has nothing to render | `export default function App() {…}` |
| `NO_INDEX_HTML` | a directory/archive has no `index.html` at its root | publish the build **output** directory, not the project |
| `TOO_LARGE` / `TOO_MANY_FILES` | over a size or file-count limit | shrink: compress images, drop source maps, split |
| `ARCHIVE_INVALID` / `UNSAFE_ARCHIVE_ENTRY` | a corrupt archive / an entry that escapes the root (`../`, absolute) | repack the directory; the CLI packs safely |
| `QUOTA_EXCEEDED` | a plan limit (account storage or stored files: 250 MB and 2,000 files on Free), the small cap on artifacts and folders while the account's email isn't confirmed (no plan caps them after that; `details.limit` is `artifacts.max` or `folders.max`), or a feature the plan lacks: mounting on the site of a team without a paid plan, claiming a whole site name on Free (a free address is a word plus an ending), a custom domain on Free, and on Free `share` ("Sharing with specific people needs a paid plan. On this plan you can share with anyone who has the link instead."), `share_folder` ("this account may not share folders on its plan") or `folder_sharing="inherit"` into a folder whose people could not already read the page | read the hint; the user frees space or upgrades, or confirms their email (free) if that is the cap. Not retryable. On a mount: stop at the one link. On a refused `share`: on Free, sharing means "Anyone with the link", which the user turns on in the app's Share dialog; ask them, never claim you did it |
| `RATE_LIMITED` | the per-minute publish limit (30 per credential and per owner) or the hourly cap per owner; the message names which. From `check_site_links` / `pl4m check`: the owner's hourly link checks (`site.link_checks_per_hour`) are used up | per-minute: wait 60 s and retry once (the hint only says "wait a few seconds", and the `Retry-After` value doesn't reach MCP results). Hourly ("publishes an hour"): stop and tell the user; it resets within the hour. A link check: don't loop; `pl4m check` prints the wait, so tell the user when checks are back. A dry-run plan is never refused for it: it answers with `link_check_complete: false` instead |
| `UNAUTHORIZED` | the connector isn't signed in, or its sign-in was revoked | ask the user to reconnect the `pl4m` server (`/mcp` in Claude Code) |
| `FORBIDDEN` | the credential's role or scope doesn't allow it (one code for all denials) | ask for access. Retrying won't help. `unmount`/`move_route` need `sites:read` **and** `sites:write`. **First look for `allow_url` in the error**: it comes with this same code when the connection is only missing a permission, and then the user can allow it. See [a missing permission](#a-missing-permission) |
| `NOT_FOUND` | no such thing **for this credential** (also the answer for someone else's) | check the id; for site paths, the hint lists the paths that exist |
| `INVALID_STATE` | e.g. releasing a version that isn't `ready`, mounting with no live version, rolling back with nothing earlier, `share(org_id=…)` with the team that owns a page it can already read, `move_artifact` of a draft into a team folder | release first / publish a fix / no share is needed / `share_with_team(artifact_id, folder_id=…)` if the whole team may see it |
| `SCOPE_CHANGE_REQUIRED` | `share(org_id=…)` or `share_folder(org_id=…)` named the team that owns the draft | for a page, `share_with_team(artifact_id)` once the user agrees that the whole team may see it. If its publish returned `requested_owner_id`, publish again with that `owner_id` and `visibility="workspace"` instead. For one teammate, `share(artifact_id, email=…)`. No tool shows a whole draft folder to the team; the app does |
| `PRIVATE_NOT_MOUNTABLE` | the page is in Drafts, and a draft can't go on a site | with the user's OK, `share_with_team(artifact_id)` first. If its publish returned `requested_owner_id`, publish again with that `owner_id` and `visibility="workspace"`, and mount the new page. Then `plan_mount` again |
| `CONFLICT` | the target is taken (a site path on mount or move) | `plan_mount` / `plan_move_route` reports this up front as an `occupied` conflict. Pick another path, or unmount/move what is there, with the user's OK |
| `HANDLE_IMMUTABLE` | the account already has a site name, and a claim never changes it | never change a name yourself. Ask the person to change it in Settings ([sites.md](sites.md#the-sites-name)) |
| `ABSOLUTE_ASSET_PATH` | a root-absolute `src` or `href` in the HTML: an asset (`/x.js`) **or a page link (`/about`)**. **An error when mounting**, a warning when publishing. Only `href="/"` and `//host/…` are exempt | make each one relative to its page (`about/`, `../about/`, `./x.js`), or build with `base: './'`. Republish, `pl4m check <dir> --path <mount>`, mount again |
| `MOUNT_CHECK_INCOMPLETE` | the pre-mount scan couldn't finish within its bounds | a refusal, not a pass: make the artifact smaller |
| `EMAIL_UNVERIFIED` | going live on a site, claiming a handle, or link sharing needs a confirmed email | the user confirms their address (free) |
| `ACCOUNT_REQUIRED` | an anonymous session tried something that needs an account | the user signs up |
| `METHOD_NOT_ALLOWED` | a retired endpoint (e.g. link tokens) | use the current way (general access in the Share dialog) |
| `INTERNAL_ERROR` | the service failed | retry once later; report if it persists |

## Link-check findings (not errors)

`check_site_links` / `pl4m check` succeed with a `findings[]` list, and
`plan_mount` / `plan_move_route` return the same shape in
`broken_links[]`. Each has `page`, `file`, `line`, `column`, `href`,
`resolved`, `message` and `hint`. `complete: false` (or
`link_check_complete: false` on a plan) means a bound was hit, which is
**not** a clean result. `pl4m check` exits 1 on any finding and on an
incomplete check.

| Code | Means | Fix |
|---|---|---|
| `BROKEN_LINK` | an internal link to a path that 404s on the site | link to a mounted path, or mount the page |
| `MISSING_ASSET` | a `src` or stylesheet missing from the archive it resolves into | add the file, or fix the relative path |
| `MISSING_ANCHOR` | `#id` with no such element on the target page | fix the id or the anchor |
| `CODE_HOST_LINK` | an absolute link to an artifact's own `<code>` host | link to the site path the `hint` names, relatively |
| `PRIVATE_LINK` | the same, to an artifact anonymous visitors can't open (public sites only) | link to its site path, or drop the link |

Dry-run conflict kinds (`occupied`, `reserved`, `handle_hold`, …) are
explained in [site-workspace.md](site-workspace.md) §4.

## Warnings (publish still succeeded)

| Code | Means |
|---|---|
| `ABSOLUTE_ASSET_PATH` | fine on the artifact's own host, **will block a mount** |
| `CLAUDE_API_CALL` | `window.claude.complete` won't work outside Claude |
| `ARTIFACT_STORAGE` | the page stores data: shared data is visible to every reader; who may write is the Share dialog's "Saved data" setting |
| `SKIPPED_FILES` | one per path a directory publish left out (dotfiles, keys, outside the directory). Only from a local stdio server; the remote server can't publish a directory, and the CLI prints these to stderr instead |

## Not a code: `taken_down`

A publish can succeed with `taken_down: true` and `released: false`. The scan
found a link in the page on Google's list of known phishing or malware URLs,
so the version was stored but not made live, and nobody but the owner can read
the artifact. Remove the offending link and publish again. If the match is
wrong, the user takes it up with Platform support. Ordinary publishes are
scanned too but only *recorded*: nothing is taken down without a Web Risk match.

## A missing permission

When a call needs a permission the connection doesn't have, the connector
asks for it. Your client may open a sign-in to approve it by itself (it got a
403 `insufficient_scope`). If not, the result has `ok: false`, code
`FORBIDDEN`, a sentence saying what is missing, and an `allow_url`. Look for
the `allow_url`, not the code: `FORBIDDEN` without one can't be allowed this
way.

- Show the user the link and say what it is for in one line. Once they say
  they allowed it, make the same call once.
- Don't reconnect the server for this, and don't ask for more than the call
  needed.
- If the result says the user said no, carry on without it and don't ask
  again.
- If it says their role can't do it, a workspace admin has to. A new
  permission won't help.
- If it says the app has asked too often in the last hour, wait and try
  later. Don't send the user another link.
