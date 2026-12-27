# Artifact storage: `window.storage` and `claude.use("db")`

A page can save data with Claude's APIs: `window.storage`
(`get`/`set`/`delete`/`list`, personal or shared) and `claude.use("db")`. A
`doc(path)` has `get`, `set`, `update`, `delete`, `onSnapshot`; a
`collection(path)` has only `doc(id?)`, `add`, `get`, `onSnapshot` (no
`set`/`update`/`delete` on a collection). Updates arrive live. pl4m sees the
call in the page and warns `ARTIFACT_STORAGE` on publish. That warning is
information, not a failure.

Before you build on it, know the rules and tell the user the ones that
matter:

- **Shared data is readable by everyone who can open the page.** Data stored
  per viewer is private to that viewer, **and the owner cannot read it**. So
  there is no place for "visitors submit, only I can read" (e.g. collecting
  emails). Don't build that on storage. Per-document rules are not built yet.
- **Who may write shared data** is one owner setting in the app's Share
  dialog, under **Saved data**: `owner` · `editors` (the default; on Free
  this means just the owner) · `viewers` (signed-in readers) · `link`
  (signed-out visitors too, when general access is "Anyone with the link").
  **A poll, guestbook or counter saves nothing for readers until the owner
  widens this.** There is no tool for it. Tell the user.
- It works on the artifact's own host (its one link), **not on a site path
  and not on the preview of an unreleased version**: there `claude.use("db")` resolves `null`.
  Write pages that degrade quietly when it's `null`. Personal data then stays
  on the device.
- Limits exist (document counts, total size, a 256 KiB value cap, write
  rate limits). Don't memorise them: a quota error names the one you hit.
- Not available: `acquire()`, queries (`where`/`orderBy`/`limit`). They are a
  missing-method `TypeError`.
- No secrets in the page or in shared data: both are readable by whoever
  can open it.
