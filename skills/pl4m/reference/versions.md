# Versions: unreleased or live, editing, rollback

## Unreleased or live: read it, don't assume it

Call `list_orgs` once. For each owner it reports `releases_on_publish`,
`may_claim_handle` and `may_enable_site`. Decide from the flags, not from a
plan name.

- **`releases_on_publish: true`** (today: Free and Standard): a publish goes
  live immediately. Every publish to a mounted artifact **is** a release, so
  check before you publish.
- **`releases_on_publish: false`** (today: Pro and Team): a publish is an
  **unreleased version**; viewers keep the old one. Check it with
  `get_preview_url(artifact_id, version_id)`, with the `version_id` the
  publish returned (owner-only, expires in **60
  seconds**: open it now, never send it to anyone), then
  `release_version(artifact_id, version_id)`. Pass `release=True` on the
  publish only when the user has already approved what they're getting.

While iterating ("try a darker header", "one more pass"), leave versions
unreleased. When the user says publish, ship, go live or send it, release.

This is not the same as a page in a team's **Drafts**, which is about who can
open it ([organising.md](organising.md#team-workspaces)). Releasing a version
doesn't show a draft to the team, and `share_with_team` doesn't release one.

## Every publish is a version

Every `publish_artifact(artifact_id=…)` is a new immutable version behind the
**same URL**. Make a new artifact only for a genuinely new thing.

**There is no per-version note field** (not in `publish_artifact`, not in
`list_versions`). Say what changed in your message to the user each time
("v3: new pricing table, fixed the footer links"), and keep the title
accurate. Check the tool schema before ever claiming you recorded a note.

## Editing something already published

For a single-file HTML page: `pl4m pull <artifact-id>` (or
`download_version`) → edit the file → `pl4m publish <file> <artifact-id>`.
Don't retype it into `content`
([why](publishing.md#publishing-a-file-or-directory-from-disk-needs-the-cli)).
The URL doesn't change.

For a JSX page, a pull returns the built files (`index.html`, `mount.js`,
`artifact.js`), not the JSX source. Edit the original `.jsx` and publish that
to the same artifact id.

**Download first whenever you didn't make the live bytes in this session.**
Someone (the user, a teammate, another agent) may have published since.
Editing a stale local copy and publishing it silently reverts their work.

`download_version(artifact_id, version_id?)` returns `files[]` (each with
`size` and `sha256`) and a `download_url` for a zip that lasts **five
minutes**. That URL acts as the user: never paste it anywhere. Leave out
`version_id` for the live version. A version that isn't live can be
downloaded only by the owning account's writers.

Multi-page sites and built directories: use the site workspace
([site-workspace.md](site-workspace.md)).

## Rollback, not re-upload

When a release broke something the user can see: `rollback(artifact_id)`
with no `to_version_id` goes one step back; `list_versions` gives ids for a
specific target. Nothing is deleted: the version you left can be released
again with `release_version`. Don't re-upload old files to "go back": that
makes a new version and loses the history's meaning. If there's nothing
earlier (`INVALID_STATE`), publish a fix instead.

**How far back you can roll** depends on the plan, not on the flag: Free
keeps the live version plus one previous (one step back); Standard, Pro and
Team keep the full history. `list_versions` shows what's actually there.

Viewers see a release or rollback within about ten seconds.
