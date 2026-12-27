# The `pl4m` CLI

`pl4m` (from `npx @pl4m/cli`, or installed) wraps the same API as the MCP
server. Checked against `pl4m --help` from CLI 0.2.0. Use it for:

- **built directories** (the hosted MCP refuses `file_path`),
- big uploads (an MCP call is one request body),
- the site workspace (pull, preview, check),
- when the MCP server isn't connected.

**Auth**: `PL4M_TOKEN` in the environment, or `pl4m login --token`, which
reads the token from **stdin**. Never pass a token as an argument (shell
history, `ps`). Ask the user to paste it themselves. `pl4m logout` forgets it.

| Command | Does | MCP equivalent |
|---|---|---|
| `pl4m publish <file\|dir\|archive> [id]` | publish; a directory is zipped client-side. Flags: `--title T --slug S --owner ID --release --kind html\|jsx\|vite --tag a,b` | `publish_artifact` |
| `pl4m ls [--owner ID] [--limit N] [--tag a,b]` | list artifacts; several tags = ALL of them | `list_artifacts` |
| `pl4m open <id> [--version ID] [--path /about]` | print a URL you can open now | `get_artifact` / `get_preview_url` |
| `pl4m pull <id> [--version ID] [--out DIR] [--force]` | download a version's files (default live, into `./<code>`); refuses a non-empty DIR | `download_version` |
| `pl4m pull --site [--owner ID] [--out DIR] [--force]` | the whole site into `./pl4m-site/` + `pl4m.site.json` | `get_site_manifest` + `download_version` |
| `pl4m preview [--dir DIR] [--port 4321] [--runtime-origin URL]` | local preview with the site's routing and headers | none |
| `pl4m tag <id> [--add a,b] [--remove c]` | tag or untag by name | `tag_artifact` |
| `pl4m tags [--owner ID]` | the workspace's tags and counts | `list_tags` |
| `pl4m tags create\|rename\|color\|delete <name> [...]` | manage tags (`--color gray\|red\|…\|pink`) | `create_tag` / `update_tag` / `delete_tag` |
| `pl4m share <id> --to <email\|user-id> [--message TEXT]` | share with a person (`--org` for an org id) | `share` |
| `pl4m release <id> [version-id]` | make a version live | `release_version` |
| `pl4m rollback <id> [--to version-id]` | move the live pointer back | `rollback` |
| `pl4m site ls [--owner ID]` | what is on the site, and where | `list_site` |
| `pl4m site mount <id> <path>` | **mount on the site, often a public URL** (has no dry run: call `plan_mount` first, then ask) | `mount_artifact` |
| `pl4m site open <handle>` | print a URL that opens a site | `create_site_sign_in_url` |
| `pl4m check [--owner ID]` / `pl4m check <dir> --path /docs/` | link check, live or as if `<dir>` were mounted; exit 1 on a finding **or** an incomplete check | `check_site_links` |

Global flags: `--json` prints the raw response; `--api URL` overrides the
write service origin for one call.

**No CLI command** for: unmount, move a route, the index, revoking a share,
renaming, setting a description, listing, creating or sharing folders,
versions listing, the org or workspace list, or showing a draft to the team.
Use the MCP tools (`unmount`,
`plan_move_route`, `move_route`, `configure_index`, `revoke_share`, `update_artifact`,
`list_folders`, `create_folder`, `share_folder`, `list_versions`,
`list_orgs`, `list_workspaces`, `share_with_team`).

Two lines in `pl4m --help` 0.2.0 are out of date. A new page in a team lands in
your Drafts, not in your reserved folder. Unmounting stops one path; it doesn't
make a shared page private.

Preview binds `127.0.0.1` only; if its port is taken it exits. Pick another
`--port`; never kill what holds it. Details:
[site-workspace.md](site-workspace.md#2-preview-pl4m-preview).
