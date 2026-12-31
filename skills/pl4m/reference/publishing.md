# Publishing: shapes, fields, limits

Read the `publish_artifact` tool description before you call it; `tools/list`
is the authority on names and arguments. This page is what the schema can't
carry.

## Choose the shape

| What you have | Publish as | How |
|---|---|---|
| One self-contained HTML file (inline CSS/JS, CDN imports) | `html` | already on disk: `pl4m publish page.html --title "…"` ([below](#publishing-a-file-or-directory-from-disk-needs-the-cli)). Only text you just wrote, not on disk: `publish_artifact(content="<!doctype html>…", title=…)` |
| One React/JSX component, the kind Claude renders as an artifact | `jsx` | the same: `pl4m publish widget.jsx --title "…"` from disk, `publish_artifact(content=<the .jsx source>)` for text you just wrote; built against Claude's library set |
| A multi-file app (Vite, Next static export, Astro, …) | `vite`, a built directory | run the build yourself, then publish the **output** directory with the CLI (below) |

- The kind is sniffed from `content`; pass `kind` only to override. An
  artifact's kind is fixed when it is created: to update one, pass its
  `artifact_id` and do **not** pass `kind`.
- JSX: an import outside the library set fails with `UNSUPPORTED_IMPORT` and
  lists what is allowed; a component with no default export fails with
  `NO_DEFAULT_EXPORT`. If the app needs more than one file or an unlisted
  package, it is not a JSX artifact: build it and publish the directory.
- `window.claude.complete` does not work outside Claude; a publish that uses
  it warns `CLAUDE_API_CALL`. Remove the call or tell the user that feature
  won't work on pl4m.
- The page runs under pl4m's CSP: scripts and styles only from the allowed
  CDNs, no third-party iframes, no form posts, no fetches to other origins at
  view time.

## What a publish sets, and when

| Argument | On the publish that creates the artifact | On a new version (`artifact_id` passed) |
|---|---|---|
| `title`, `slug`, `description` | set (`description`: one paragraph, at most 500 characters) | **ignored**: change them with `update_artifact(artifact_id, title=…, description=…, slug=…)` |
| `tags` (up to 20 names) | attached; unknown names are created | **added** to what it has; never removed (`tag_artifact(remove=…)` does that) |
| `release` | `True` makes it live at once where `releases_on_publish` is false | same |
| `kind` | optional override | don't pass it |
| `owner_id`, `visibility` | which owner, and in a team who sees it: your Drafts by default, everyone with `visibility="workspace"` ([organising.md](organising.md#team-workspaces)) | don't pass `visibility`: a new version never changes who sees the page |
| `folder_id` | files it in that folder (`list_folders`). A new artifact is `keep_private` in any folder, so the folder's shares do not reach it, whether made before or after; pass `folder_sharing="inherit"` once the user agrees. In a folder published to a site with "publish new items" on, `inherit` also puts it at a public address | files it there; `move_artifact` does the same on its own |

A title says what the thing is: "Q3 board update", "Acme proposal v2". Never
`index.html`, `Untitled`, a file name or a slug. Set the artifact's
`description`, and write the same line into the page's
`<meta name="description" content="…">` (it's what link previews read).

## Links inside the page: relative from the first draft

Write every internal link and asset relative: `about/`, `./style.css`, and in
Vite `base: './'`. Never `/about` or `/assets/x.js`. A root-absolute path
publishes with only a warning (`ABSOLUTE_ASSET_PATH`) but **blocks the later
mount**: under `/work/` it would resolve outside the artifact. Details and
worked examples: [sites.md](sites.md#linking-between-pages-relative-never-about).

## Publishing a file or directory from disk needs the CLI

Over `https://app.pl4m.com/mcp`, `file_path` is refused (`VALIDATION_ERROR`)
because a remote server can't read your disk. Publish anything that already
exists there, a single file included, with the CLI:

```sh
pl4m publish page.html --title "Q3 report" --tag report   # one .html or .jsx file
pl4m publish big.html --kind html --title "Big"     # new single file over 8 MiB: name the kind
pl4m publish page.html <artifact-id>                # new version of an existing one
pl4m publish dist/ --title "Docs site" --tag docs   # new artifact
pl4m publish dist/ <artifact-id>                    # new version of an existing one
pl4m publish dist/ --owner <team>/<slug> --team     # new, in a workspace inside a team
```

A **new** single file over 8 MiB needs `--kind html` (or `--kind jsx`).
Without it the CLI creates the artifact as `vite` and the publish fails with
`NO_INDEX_HTML`. Updating an existing artifact by id works without it.

**Never read a file and retype or paste it into
`publish_artifact(content=…)`**, above all one with embedded images, `data:`
URIs or large inline assets. Retyping can truncate it or corrupt the base64,
and the whole file has to fit in one request body. `content` is only for text
you have just written that is nowhere on disk. The CLI sets no description:
follow with `update_artifact(artifact_id, description=…)`.

Use `--owner … --team` only when the user asked for it: everyone in that
workspace can open the page at once. Without it, on a team, a new page lands
in your Drafts.

`npx @pl4m/cli` if `pl4m` isn't installed; sign in once with
`pl4m login --token` (reads stdin: the user pastes it, never on a command
line). The CLI packs a directory into one archive and uploads it, skipping
dotfiles, `*.pem`/`*.key` and anything outside the directory. Each skipped
path is printed: read them. On a local stdio MCP server, `file_path` works
and the skips come back as `SKIPPED_FILES` warnings.

## Limits

| Limit | Value |
|---|---|
| A single HTML/JSX file | 16 MiB; a new one over 8 MiB needs `--kind html` or `--kind jsx` in the CLI |
| A directory archive | 50 MiB compressed (refused outright, not trimmed), 200 MiB unpacked |
| Files in a directory | 2,000, and 25 MiB per file |
| Publishes | 30 per minute per credential and per owner, plus an hourly cap per owner |

Over a size limit: compress images, drop source maps, split, and publish the
build output, not the source tree. A tool call over HTTP is one request
body: if `content` is very large, save it to a file and use the CLI. Every
code: [errors.md](errors.md).

## `taken_down`

A publish can succeed with `taken_down: true` and `released: false`: a link
in the page matched Google's list of phishing/malware URLs. Tell the user
which link is the likely cause, remove it, republish. Don't route around it.
