# Organising: titles, tags, folders, no duplicates

The user should never have to tidy up after you. Every artifact you publish
is findable by its title, carries the right tags, and (when available) sits
in a folder that fits.

## Finding what already exists

- `list_artifacts(owner_id?, kind?, tag=[…], limit, cursor)` returns each
  artifact's `id`, `kind`, `title`, `slug`, `url` and `tags`, newest first,
  plus `description` and `folder_id` when they are set (fields that are null
  are left out). A `folder_id` is an id only: no tool names folders yet.
  There is **no title search argument**: page through (`page.next_cursor` →
  `cursor`, `limit` up to 200) and match titles yourself. Several `tag`
  names mean artifacts carrying **all** of them.
- It can't filter by folder yet: `list_artifacts(folder=…)` (when available).
  Two artifacts with the same `folder_id` were filed together by someone.
- `list_folders` lists the workspace's folders (when available).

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
`get_artifact(artifact_id, title=…)`; it writes, makes no version, keeps the
URL. **Pass only `artifact_id` to read**: adding `title` or `slug` renames.
`publish_artifact(title=…)` on a new version is ignored.

## Tags

1. `list_tags` first. Each has `name`, `color`, `artifact_count`.
2. Pick 1–3 that already fit (kind of thing: `proposal`, `deck`; client or
   project: `acme`; state only if the user uses one: `draft`).
3. Create a new name only when nothing fits, by passing it in
   `publish_artifact(tags=[…])` (unknown names are created) or
   `tag_artifact(add=[…])`. Lowercase, short, singular, no dates.
4. A new version only **adds** tags; `tag_artifact(artifact_id, remove=[…])`
   or `replace=[…]` takes them off. `manage_tag(action="update", tag=…,
   new_name=…)` renames a tag everywhere; `action="delete"` removes it from
   every artifact (ask first).

Tags organise; they never change who can read anything.

## Folders (when available)

Until the folder tools ship, say once per conversation: "Folders aren't
available through the connector yet; you can file this in the app's
sidebar." Then do everything else for real (title, tags, no duplicates).
Don't repeat the caveat on every message.

When available:

- file new work into an existing folder that fits: `list_folders` (when available),
  then `publish_artifact(folder=…)` or `move_artifact` (when available);
- create one with `create_folder` (when available) when two or more related
  artifacts would sit in it, and move the earlier ones in;
- never leave the workspace root cluttered with loose artifacts;
- share a whole folder with `share_folder` (when available), revoke with
  `revoke_folder_share` (when available).

**Always tell the user where things went**: title, tags, folder (or "the
app's sidebar" while folders aren't reachable), and the link.

## Team workspaces

A new artifact in a team workspace lands in the publishing member's
**reserved folder** (named after them). Everybody in the workspace can read
it; only that member can change, move or delete what is in it. If that
folder is shared or mounted on a site, a new artifact inherits neither; it
stays unshared and off the site until moved in again with `inherit`. Never
try to move, rename or delete another member's items; ask them or an admin.

## Tool status

Read from pl4m-app `cf48b119` (`services/api/src/pl4m_api/mcp/tools.py`); the
machine-readable list is `tools/mcp-tools.json` in the plugin repo.

| Need | Today | Planned |
|---|---|---|
| find existing | `list_artifacts(tag=…)` (results carry `description`, `folder_id` when set), `list_tags` | `list_folders` (when available), `list_artifacts(folder=…)` (when available) |
| rename | `get_artifact(artifact_id, title=…, slug=…)` | `update_artifact(title=…, description=…)` (when available) |
| description | none: use `<meta name="description">` | `publish_artifact(description=…)` (when available) |
| tag | `publish_artifact(tags=…)`, `tag_artifact`, `manage_tag` | |
| folders | none: the app's sidebar | `create_folder`, `update_folder`, `delete_folder` (when available) |
| move into a folder | none: the app's sidebar | `move_artifact` (when available) |
| share a folder | none: share each artifact | `share_folder`, `revoke_folder_share` (when available) |
