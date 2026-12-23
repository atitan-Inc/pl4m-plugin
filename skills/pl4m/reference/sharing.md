# Sharing: the one link, people, orgs, the public

## The one link

Every artifact has one link, `https://app.pl4m.com/a/<code>`. It's `url` in
`publish_artifact`, `get_artifact` and `get_preview_url` (with no
`version_id`). It carries no credential and doesn't expire: whoever opens it
is checked at that moment. That's the URL to give the user.

**Private is the default.** A fresh artifact is readable only by its owner
(and, on an org owner, as that owner's rules allow; in a team workspace, by
the members, see [organising.md](organising.md#team-workspaces)).

## Who to share with, and how

| The user means | Do |
|---|---|
| one or more named people | `share(artifact_id, email=…)` for each |
| a Team workspace ("my team", meaning the org) | `list_orgs`, then `share(artifact_id, org_id=…)`: every member can read, including people who join later |
| "my team" and it's unclear which | ask: named people, or the whole workspace? |
| "anyone with the link" | **no tool, on purpose.** The owner turns on general access (view or comment) in the app's Share dialog. Tell them where; never claim you did it |
| "the public", "put it online", "on my site" | that's a **site mount**: [sites.md](sites.md). Ask first, dry-run first |
| a whole folder (when available) | `share_folder` / `revoke_folder_share` (when available); until then, share each artifact |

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
