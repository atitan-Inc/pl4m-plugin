# Organising: titles, tags, folders, no duplicates

The user should never have to tidy up after you. Every artifact you publish
is findable by its title, carries the right tags, and sits in a folder that
fits (on a team, only when the user asks for one).

## Finding what already exists

- `list_artifacts(owner_id?, kind?, tag=[…], folder_id?, limit, cursor)`
  returns each artifact's `id`, `kind`, `title`, `slug`, `url`, `tags`,
  `folder_id`, `visibility` and `description`, newest first.
  There is **no title search argument**: page through (`page.next_cursor` →
  `cursor`, `limit` up to 200) and match titles yourself. Several `tag`
  names mean artifacts carrying **all** of them.
- `list_artifacts(folder_id=…)` lists one folder; `folder_id="root"` lists
  the artifacts in no folder.
- `list_folders` lists the workspace's folders, with `name`,
  `artifact_count` and `shared_with` (share grants only, not site mounts).

**"Same thing" heuristics.** Treat it as the same artifact, and publish a new
version with `publish_artifact(artifact_id=…)`, when any of these hold:

- you published or opened it earlier in this conversation;
- the user says update, fix, redo, change, tweak, "the deck", "my page";
- the title matches, ignoring case, dates and version suffixes ("Q3 report"
  vs "Q3 report v2");
- the slug matches, or it's mounted at the path the user names;
- it has the same purpose for the same audience (a second "pricing page" for
  the same product).

If it's ambiguous (two candidates, or "a new one like the old one"), ask once:
"Update *Q3 report* (published 3 Dec), or make a new one?" Never create a
near-duplicate silently.

## Titles

What it is, for whom, in words a person would search for: "Acme renewal
proposal", "Team offsite agenda (March)". Not `index.html`, `Untitled`,
`page`, `dist`, a slug, or a file name. A rename is
`update_artifact(artifact_id, title=…)`; it makes no version and keeps the
URL. `get_artifact` only reads: it refuses `title` and `slug`.
`publish_artifact(title=…)` on a new version is ignored.

## Tags

1. `list_tags` first. Each has `name`, `color`, `artifact_count`.
2. Pick 1–3 that already fit (kind of thing: `proposal`, `deck`; client or
   project: `acme`; state only if the user uses one: `draft`).
3. Create a new name only when nothing fits, by passing it in
   `publish_artifact(tags=[…])` (unknown names are created) or
   `tag_artifact(add=[…])`. Lowercase, short, singular, no dates.
4. A new version only **adds** tags; `tag_artifact(artifact_id, remove=[…])`
   or `replace=[…]` takes them off. `update_tag(tag=…,
   new_name=…)` renames a tag everywhere; `delete_tag(tag=…)` removes it from
   every artifact (ask first).

Tags organise; they never change who can read anything.

## Folders

- File new work into an existing folder that fits: `list_folders`, then
  `publish_artifact(folder_id=…)` or `move_artifact(artifact_id, folder_id=…)`.
  **On a team, only when the user asks**: a team `folder_id` skips your Drafts,
  so the whole team can read the page at once
  ([Team workspaces](#team-workspaces)).
  A new artifact published with `folder_id` is `keep_private` in any folder:
  the folder's shares do not reach it until you pass
  `folder_sharing="inherit"`, once the user agrees that the folder's people
  may read it, and that it goes public if the folder is published to a site
  (below).
- Create one with `create_folder(name=…)` when two or more related
  artifacts would sit in it, and move the earlier ones in (on a team, only
  when asked).
- Never leave the workspace root cluttered with loose artifacts. On a team,
  leave new pages in Drafts until the user asks.
- **Moving into a shared folder changes who can read the artifact.** On a
  paid plan, `move_artifact` answers `CHOICE_REQUIRED` there until you pass
  `folder_sharing="inherit"` (the folder's people can read it) or
  `"keep_private"`. Ask the user which, and say that `"inherit"` also puts it
  at a public address if the folder is published to a site (below). On Free
  nothing is asked: an artifact
  that would reach the folder's people lands as `keep_private`, and
  `"inherit"` is refused (`QUOTA_EXCEEDED`) unless everybody the folder
  reaches can already read it.
- **A folder published to a site with "publish new items" on puts a page
  moved into it, or set to `inherit` in place, at a public address**, with no
  `CHOICE_REQUIRED` and no other prompt. No tool shows that setting:
  `list_site` lists only pages already up, and `list_folders` and
  `get_site_manifest` don't show it either. So "organise unasked" stops at
  folders: unless `may_enable_site` (`list_orgs`) is false, move with
  `folder_sharing="keep_private"`, which keeps the page off the mount, or get
  the user's explicit yes first. The same goes for
  `share_with_team(folder_id=…)`. Moving an artifact out of a mounted folder
  takes its public page down.
- If you may not publish at that path, the page waits for someone who may;
  the result lists it in `site_waiting`. Don't report it as public.
- `update_folder` renames or moves a folder; its contents and their access
  move with it. Moving a folder under a published one can put its pages at
  public addresses; moving it out takes them down. **`update_folder` always
  needs the user's explicit yes**, because `update_folder`'s `keep_private`
  is the folder's own switch and does not keep the pages inside it off the
  site: each page's own switch decides that.
- `delete_folder` deletes only an empty folder unless `recursive=true`. That
  deletes the folder and every folder beneath it and unfiles every artifact
  to the root; it never deletes an artifact. It also:
  - ends all access through those folders' shares (direct shares on the
    artifacts stay);
  - takes down every site page that a folder in the tree was serving, and
    deletes those mounts;
  - can put a page on a site: unfiling re-checks the owner's other mounted
    folders, so a page already approved for one and not yet routed goes up
    at its site address, which on a public site is public.
  It is one transaction and can't be undone, so say all of this and get an
  explicit yes first.
- Share a whole folder with `share_folder`, revoke with
  `revoke_folder_share` ([sharing.md](sharing.md)).
- If `create_folder` answers `QUOTA_EXCEEDED` (folders are capped until the
  user confirms their email; no plan caps them after that), tags are the
  organising tool: say so once, then do everything else for real.

**Always tell the user where things went**: title, tags, folder, and the
link.

## Team workspaces

Where a new artifact lands depends on what the publish names:

- **No `folder_id` and no `visibility`**: your **Drafts**. Only you can see
  it, not teammates and not admins.
- **`visibility="workspace"`**: the team, or the workspace that `owner_id`
  names. Everyone in it can open the page at once.
- **A team `folder_id`** (not a draft folder): the page is filed there and
  **the whole team can read it**. Name one only when the user wants that.

The result's `visibility` says where it went (`"private"`: your Drafts;
`"workspace"`: the team or workspace), so read it and tell the user.
`list_artifacts(owner_id=…, scope="drafts")` lists your Drafts.

`share_with_team(artifact_id, folder_id=…)` moves your own draft out so the
whole team can open it. It is the only tool that does: `move_artifact` can't
put a draft in a team folder, and `share(org_id=…)` with the team that owns
the page is refused ([sharing.md](sharing.md)). Into a folder published to a
site it can make the page public, so get an explicit yes first (see Folders).
A draft can't be mounted on a site either (`PRIVATE_NOT_MOUNTABLE`).

**"Draft" has two meanings; keep them apart.** A page in Drafts is about who
can open it. An unreleased version (`releases_on_publish: false`) is about
which version viewers see. `share_with_team` doesn't release a version, and
`release_version` doesn't show a draft to the team. A new version never moves
the page.

### A workspace inside a team

A team can hold workspaces with their own members. Find a workspace's id with
`list_workspaces(team_id=…)`: each has an `id` (the `owner_id` other tools
take), `display_name`, `slug`, `team_access` and `archived_at` (set:
read-only). Team owners and admins see all of them, others only the ones they
are in.

A workspace holds no drafts. A publish with its `owner_id` and no
`visibility` or `folder_id` lands in your Drafts on the **team**, and the
result has `requested_owner_id`, the workspace you aimed at. Then:

- **Never call or offer `share_with_team`.** It shows the page to the whole
  team, not to that workspace.
- If the user wants everyone in that workspace to open the page, publish it
  again with `owner_id=<requested_owner_id>` and `visibility="workspace"`.
  This makes a second page; the first one stays in your Drafts, so say so.
- If the user already asked for the workspace to see it, pass
  `visibility="workspace"` with that `owner_id` on the first publish.

### Members' folders

Each member has a **reserved folder** (with their name, or "Member" if they
had none): everybody in the workspace can read it; only that member can file
into it or change what is in it. `publish_artifact(visibility="workspace")`
without a `folder_id` lands there. Never try to move, rename or delete
another member's items; ask them or an admin.

## Tool status

The machine-readable list is `tools/mcp-tools.json` in the plugin repo.

| Need | Tool |
|---|---|
| find existing | `list_artifacts(tag=…, folder_id=…)`, `list_tags`, `list_folders` |
| rename | `update_artifact(artifact_id, title=…, slug=…)` |
| description | `publish_artifact(description=…)` on the first publish, `update_artifact(artifact_id, description=…)` after |
| tag | `publish_artifact(tags=…)`, `tag_artifact`, `create_tag`, `update_tag`, `delete_tag` |
| folders | `create_folder`, `update_folder`, `delete_folder` |
| move into a folder | `move_artifact(artifact_id, folder_id=…)`, or `publish_artifact(folder_id=…)` |
| share a folder | `share_folder`, `revoke_folder_share` |
| find a workspace in a team | `list_workspaces(team_id=…)` |
| show your draft to the team | `share_with_team(artifact_id)` |
