# Sharing: the one link, people, orgs, the public

## The one link

Every artifact has one link, `https://app.pl4m.com/a/<code>`. It's `url` in
`publish_artifact`, `get_artifact`, `list_artifacts`, `release_version` and
`rollback`; `?path=/about` on it opens a page inside. It carries no credential and doesn't expire: whoever opens it
is checked at that moment. That's the URL to give the user.

**Private is the default.** A fresh artifact is readable only by its owner.
In a team it lands in your Drafts, which only you can see, unless the publish
named a team folder or `visibility="workspace"`
([organising.md](organising.md#team-workspaces)).

## Who to share with, and how

**On Free, `share` and `share_folder` are refused** (`QUOTA_EXCEEDED`:
"Sharing with specific people needs a paid plan. On this plan you can share
with anyone who has the link instead."). On Free, sharing means "Anyone with
the link", which the user turns on in the app's Share dialog: tell them
where, and never claim you did it. Shares that already exist keep working and
can still be revoked. The rows below that use `share` or
`share_folder` need a paid plan.

| The user means | Do |
|---|---|
| one or more named people, a teammate included | `share(artifact_id, email=…)` for each. It works on a draft too |
| the whole team, and the page is the team's own | `share_with_team(artifact_id)`, for your own draft. If the publish returned `requested_owner_id`, don't: publish again into that workspace ([organising.md](organising.md#a-workspace-inside-a-team)). Never `share(org_id=…)` with the team that owns the page: it is refused, `SCOPE_CHANGE_REQUIRED` for a draft, `INVALID_STATE` for a page the team can already read |
| a team, and another owner owns the page (e.g. a personal page) | `list_orgs`, then `share(artifact_id, org_id=…)`: every member can read, including people who join later |
| "my team" and it's unclear which | ask: named people, or everyone in the team or workspace? |
| "anyone with the link" | the owner turns on general access (view or comment) in the app's Share dialog. Tell them where; never claim you did it. **No MCP tool does it, on purpose.** The CLI can, as part of a publish (`--general-access anyone_with_link`, [cli.md](cli.md)). Use that only after the user's explicit yes to anyone with the link opening this page |
| "the public", "put it online", "on my site" | that's a **site mount**: [sites.md](sites.md). Ask first, dry-run first |
| a whole folder | `share_folder(folder_id, email=…)` (or `user_id`, or `org_id` for a team that doesn't own the folder): view only. It reaches what in the folder inherits its sharing, including what is moved in later with `folder_sharing="inherit"`. It never reaches a `keep_private` artifact, and a new page published with `publish_artifact(folder_id=…)` is `keep_private`, whether the folder was shared before or after; pass `folder_sharing="inherit"` (on the publish or with `move_artifact`) once the user agrees that the folder's people may read it, and that it goes public if the folder is published to a site ([organising.md](organising.md#folders)). `revoke_folder_share(folder_id, share_id)` takes it back. No email is sent for a folder share |

- `share(email=…)` to someone with no account becomes a pending invite
  (`pending: true`; the response looks the same either way, on purpose).
  `share(user_id=…)` takes a known Platform user id. They're emailed unless `notified` says otherwise. Add a note with `message`
  (plain text, at most 500 characters).
- `revoke_share(artifact_id, share_id)` undoes a share. Do it when asked; the
  `share_id` is in the `share` response. It's immediate.
- **The `share` tool grants view only.** For comment or edit access, tell the
  user to use Share in the app; there is no tool for a role change. Reading is
  the same for all three roles. Edit (on Pro and Team) lets the person share
  onwards **and change the artifact's general access and its Saved-data
  setting**, so it widens who can see and write to the page.
- Before sharing, if the user hasn't said who it's for, ask once: just them,
  specific people, or the public. Default to just them.
