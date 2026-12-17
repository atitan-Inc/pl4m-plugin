# pl4m result codes

Every tool answers `{ ok, ... }`. On `ok: false`, `errors[0]` is the cause. It
carries `code`, `message`, `file` / `line` / `column` where they apply, and a
`hint` written for you. `stage` says where a publish stopped (`validate`,
`build`, `upload`). Warnings never fail a publish.

## Errors

| Code | Usually means | Fix |
|---|---|---|
| `VALIDATION_ERROR` | an argument is malformed: an id that isn't a UUID, a path with `..`, both `content` and `file_path`, `file_path` over the remote server | the message names the field; pass the id exactly as a tool returned it |
| `UNSUPPORTED_IMPORT` | JSX imports a package outside Claude's library set | use an allowed package (listed in the error), or build a directory app instead |
| `SYNTAX_ERROR` | JSX/HTML doesn't parse | fix it at `line`/`column` |
| `NO_DEFAULT_EXPORT` | a JSX artifact has nothing to render | `export default function App() {…}` |
| `NO_INDEX_HTML` | a directory/archive has no `index.html` at its root | publish the build **output** directory, not the project |
| `TOO_LARGE` / `TOO_MANY_FILES` | over a size or file-count limit | shrink: compress images, drop source maps, split |
| `ARCHIVE_INVALID` / `UNSAFE_ARCHIVE_ENTRY` | a corrupt archive / an entry that escapes the root (`../`, absolute) | repack the directory; the CLI packs safely |
| `QUOTA_EXCEEDED` | a plan limit (account storage, artifact count) or a feature the plan lacks: mounting on a site or claiming a handle on Free ("may not publish to a site on the free tier"), a custom domain below Pro | read the hint; the user frees space or upgrades. Not retryable. On a mount: stop at the one link |
| `RATE_LIMITED` | the per-minute publish limit (30 per credential and per owner) or the hourly cap per owner; the message names which | per-minute: wait 60 s and retry once (the hint only says "wait a few seconds", and the `Retry-After` value doesn't reach MCP results). Hourly ("publishes an hour"): stop and tell the user; it resets within the hour |
| `UNAUTHORIZED` | the connector isn't signed in, or its sign-in was revoked | ask the user to reconnect the `pl4m` server (`/mcp` in Claude Code) |
| `FORBIDDEN` | the credential's role or scope doesn't allow it (one code for all denials) | ask for access. Retrying won't help. `unmount`/`move_route` need `sites:read` **and** `sites:write` |
| `NOT_FOUND` | no such thing **for this credential** (also the answer for someone else's) | check the id; for site paths, the hint lists the paths that exist |
| `INVALID_STATE` | e.g. releasing a version that isn't `ready`, mounting with no live version, rolling back with nothing earlier | release first / publish a fix |
| `CONFLICT` | the target is taken (a site path on mount or move) | pick another path, or unmount/move what is there, with the user's OK |
| `ABSOLUTE_ASSET_PATH` | an asset linked as `/x.js`. **An error when mounting**, a warning when publishing | build with `base: './'`, republish, mount again |
| `MOUNT_CHECK_INCOMPLETE` | the pre-mount scan couldn't finish within its bounds | a refusal, not a pass: make the artifact smaller |
| `EMAIL_UNVERIFIED` | going live on a site, claiming a handle, or link sharing needs a confirmed email | the user confirms their address (free) |
| `ACCOUNT_REQUIRED` | an anonymous session tried something that needs an account | the user signs up |
| `METHOD_NOT_ALLOWED` | a retired endpoint (e.g. link tokens) | use the current way (general access in the Share dialog) |
| `INTERNAL_ERROR` | the service failed | retry once later; report if it persists |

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
