# The `pl4m` CLI

`pl4m` (from `npx @pl4m/cli`, or installed) wraps the same API as the MCP
server. Checked against `pl4m --help` from CLI 0.4.2. Use it for:

- **anything already on disk**: a single `.html` or `.jsx` file, or a built
  directory (the hosted MCP refuses `file_path`; never retype a file into
  `content`),
- big uploads (an MCP call is one request body),
- the site workspace (pull, preview, check),
- when the MCP server isn't connected.

**Auth**: `pl4m login` (the user presses Allow in the browser; `--paste` if this
computer has none), or `PL4M_TOKEN` in the environment. Never pass a token as an
argument (shell history, `ps`). `pl4m logout` forgets the key here; it doesn't
revoke it.

The key from `pl4m login` lasts 90 days and can read, publish and share. **The
site, domain and username commands, `pl4m check`, `pl4m pull --site` and
`pl4m publish --site-path` (`none` too) need more.**
For those the user makes a key with the site permissions in
[Agents & API keys](https://app.pl4m.com/settings/agents?tab=keys), runs
`pl4m login --token` and pastes it there, never in the chat.

| Command | Does | MCP equivalent |
|---|---|---|
| `pl4m publish <file\|dir\|archive> [id]` | publish; a directory is zipped client-side. Flags: `--title T --slug S --owner ID --release --kind html\|jsx\|vite --tag a,b`. A new artifact on a team: `--draft` (your Drafts) or `--team` (the team, or the workspace `--owner` names) | `publish_artifact` |
| `pl4m ls [--owner ID] [--limit N] [--tag a,b]` | list artifacts; several tags = ALL of them | `list_artifacts` |
| `pl4m open <id> [--version ID] [--path /about]` | print a URL you can open now | `get_artifact` / `get_preview_url` |
| `pl4m pull <id> [--version ID] [--out DIR] [--force]` | download a version's files (default live, into `./<code>`); refuses a non-empty DIR | `download_version` |
| `pl4m pull --site [--owner ID] [--out DIR] [--force]` | the whole site into `./pl4m-site/` + `pl4m.site.json` | `get_site_manifest` + `download_version` |
| `pl4m preview <file.html\|folder>` | show a page locally before you publish it; reloads on every edit | none |
| `pl4m preview [--dir DIR] [--port 4321] [--runtime-origin URL]` | the same for `./pl4m-site/`, with the site's routing and headers | none |
| `pl4m tag <id> [--add a,b] [--remove c]` | tag or untag by name | `tag_artifact` |
| `pl4m tags [--owner ID]` | the workspace's tags and counts | `list_tags` |
| `pl4m tags create\|rename\|color\|delete <name> [...]` | manage tags (`--color gray\|red\|…\|pink`) | `create_tag` / `update_tag` / `delete_tag` |
| `pl4m workspaces [--owner TEAM]` | a team's workspaces, as `<team>/<slug>` | `list_workspaces` |
| `pl4m comments <id> [ls\|add]`, `pl4m comments reply\|resolve\|reopen <comment-id>` | read, add, answer and close comments (`--body TEXT`) | `list_comments` / `create_comment` / `reply_comment` / `resolve_comment` / `reopen_comment` |
| `pl4m share <id> --to <email\|user-id> [--message TEXT]` | share with a person, on a paid plan (`--org` for an org id) | `share` |
| `pl4m link <id> [--anyone view\|comment\|off] [--require-sign-in on\|off] [--set-password\|--remove-password]` | what "Anyone with the link" asks for. **`--anyone view` or `comment` opens the page straight away: explicit yes first** | `set_link_protection` (sign-in and password only) |
| `pl4m share-with-team <id> [--folder ID] [--inherit\|--keep-private]` | **show your draft to the whole team** (ask first) | `share_with_team` |
| `pl4m release <id> [version-id]` | make a version live | `release_version` |
| `pl4m rollback <id> [--to version-id]` | move the live pointer back | `rollback` |
| `pl4m site ls [--owner ID]` | what is on the site, and where | `list_site` |
| `pl4m site mount <id> <path>` | **mount on the site, often a public URL** (has no dry run: call `plan_mount` first, then ask) | `mount_artifact` |
| `pl4m site open <handle> [path]` | print a URL that opens a site, at a path | `create_site_sign_in_url` |
| `pl4m site domains [--owner ID]` | the site's custom domains and the DNS records each needs | `list_domains` |
| `pl4m site domains add\|check\|remove <hostname>` | add one, look at its DNS again, or take it off (**stops at once: ask first**). Needs `sites:manage` | `add_domain` / `check_domain` / `remove_domain` |
| `pl4m username check\|claim <name>` | is it free; claim it **for good: ask first**. Both need `sites:manage` | `check_username` / `claim_username` |
| `pl4m check [--owner ID]` / `pl4m check <dir> --path /docs/` | link check, live or as if `<dir>` were mounted; exit 1 on a finding **or** an incomplete check | `check_site_links` |

Global flags: `--json` prints one JSON document on stdout; `--api URL`
overrides the write service origin for one call.

`--owner` also takes a workspace inside a team as `<team>/<slug>`, wherever
`--owner ID` is accepted.

**A built directory for a workspace inside a team** goes through the CLI,
because the hosted MCP can't publish directories:

```sh
pl4m publish dist/ --owner <team>/<slug> --team
```

Everyone in that workspace can open the page at once, so do this only when
the user asked for it. Without `--team` the page lands in your Drafts on the
team.

`publish` has more flags for CI (`--artifact`, `--create`, `--dry-run`,
`--site-path`, `--general-access` and others): see `pl4m --help`.
**`--site-path /path/` and `--general-access anyone_with_link` widen who can
read the page. Get the user's explicit yes first.**

**No CLI command** for: the index, revoking a person's or a folder's share,
setting a description, listing, creating or sharing folders, listing versions,
or the org list. Use the MCP tools (`configure_index`, `revoke_share`,
`revoke_folder_share`, `update_artifact`, `list_folders`, `create_folder`,
`share_folder`, `list_versions`, `list_orgs`).

**Only as part of publishing a version**, with `--artifact ID`:
`--site-path none` takes the page off every site path, `--site-path /new/`
moves it, `--title` and `--slug` rename it, and `--folder ID` files it. To do
one of these without a new version, use `unmount`, `plan_move_route` then
`move_route`, `update_artifact` or `move_artifact`.

`pl4m --help` still says "Un-mounting makes it private again". That is
wrong: unmounting stops one path; it doesn't make a shared page private.

Preview binds `127.0.0.1` only; if its port is taken it exits. Pick another
`--port`; never kill what holds it. Details:
[site-workspace.md](site-workspace.md#2-preview-pl4m-preview).
