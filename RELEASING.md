# Releasing pl4m-plugin

| Thing | Scheme | Source of truth | Tag |
|---|---|---|---|
| pl4m-plugin | SemVer | the plugin manifest version (`.claude-plugin/plugin.json`) | `v0.5.1` |

## How a release happens

1. **PR titles drive the version.** PRs are squash-merged, so the PR title
   becomes the commit message on `main`, and `pr-title.yml` checks it is a
   Conventional Commit. `fix:` bumps patch, `feat:` bumps minor, `!` (e.g.
   `feat!:`) or a `BREAKING CHANGE:` footer is breaking. While the version is
   0.x, `bump-minor-pre-major: true` makes a breaking change bump **minor**, and
   `bump-patch-for-minor-pre-major: false` keeps `feat` a minor bump.
   `docs:`, `ci:`, `chore:` and the rest do not cut a release.
2. **release-please opens a release PR.** On every push to `main`,
   `.github/workflows/release-please.yml` opens or updates one PR titled like
   `chore(main): release 0.6.0` (the next `feat:` after 0.5.1). It bumps
   `.release-please-manifest.json` and `$.version` in every plugin manifest
   listed under `extra-files` in `release-please-config.json`, and prepends to
   `CHANGELOG.md`. `npm run validate` fails if a manifest with a version is
   missing from that list. `server.json` is deliberately not bumped: its
   version follows the live MCP server, not the plugin.
3. **Merging that PR is the release.** release-please then creates the tag
   `vX.Y.Z` (no component prefix: `include-component-in-tag: false`) and the
   GitHub Release. A release publishes nothing anywhere else: there is no npm
   package (`package.json` is private, dev-only), and the MCP Registry entry
   is only updated by hand (see "Publishing to the MCP Registry" below). Users
   get the new version from the marketplace on `/plugin marketplace update`.

## OpenAI plugin directory

`openai/` is the source for the ChatGPT plugin-directory ZIP. It is separate
from the Claude/Cursor manifests so Claude Code installs are untouched.
`npm run build-openai-zip` writes `dist/pl4m-openai-plugin-<version>.zip`
(deterministic: same inputs give the same sha256); the `version` inside it is
taken from `.claude-plugin/plugin.json`. `openai/plugin.json` is also bumped by
release-please. `npm run validate` builds and checks the package on every PR.

To check the package by hand:

```sh
npm run validate-openai      # builds in memory, checks OpenAI's limits, runs the negative fixtures
node tools/validate-openai-package.mjs dist/pl4m-openai-plugin-<version>.zip   # check a built ZIP
```

**The ZIP is uploaded by hand, and only by Tyler.** No workflow or agent submits
it. After a release, build the ZIP from the release tag and hand it to Tyler,
who uploads it in the OpenAI dashboard. The review details and test cases in
`openai/plugin.json` are the source of truth for the submission. OpenAI's own
skill scan, MCP scan and domain verification can only run on their side.

The package needs server v1.2.0 or later, which is live. Before an upload, check
that https://app.pl4m.com/api/v1/meta still shows 1.2.0 or later and that
https://pl4m.com/support returns 200.

The test cases in `openai/plugin.json` name server tools in `tools_triggered`.
The validator checks those names against `current` in `tools/mcp-tools.json`,
the same list `tools/check-skills.mjs` checks the skills against. Update that
list when the server adds or removes a tool.

### The reviewer's test account

The five positive test cases only all pass on one setup. Give OpenAI a test
account that is a **personal workspace on the Standard plan, with a username
claimed**, and say the cases run **in one conversation, in order**:

- **Plan.** On Pro and Team a publish stays a draft until it is released
  (`publish.auto_release` is false), so the versions from cases 1 and 3 are
  not live and cases 4 and 5 do not give their expected results. Free has no
  site (`site.enabled` is false), so case 5's dry run reports a refusal.
  Standard publishes live and has a site.
- **Username.** Without a claimed username the site has no address, and
  case 5's dry run reports `site_not_serving`.
- **One conversation.** No tool returns a page's text in its reply
  (`download_version` returns a file list and a zip link), so in a new chat
  case 3 cannot see steps 1 and 2 to keep them. Cases 3 to 5 say "same
  conversation as the first case".

## Reading the current version

- Released: `gh release view --repo atitan-Inc/pl4m-plugin --json tagName -q .tagName`
  or `git tag --list 'v*' --sort=-v:refname | head -1`.
- On `main`: `jq -r .version .claude-plugin/plugin.json` (and
  `.release-please-manifest.json`, which must match).

## Publishing to the MCP Registry

`server.json` is listed in the official MCP Registry as
`io.github.atitan-Inc/pl4m`. The only thing that writes to the registry is
`.github/workflows/publish-mcp-registry.yml`. It is manual (it never runs on a
push, a tag or a PR) and only runs from `main`.

It logs in with GitHub OIDC (`mcp-publisher login github-oidc`), which is the
documented way to publish under an organisation namespace. There is no stored
secret or token for it.

1. **Bump `server.json`'s `version` in a PR first** and merge it. The registry
   rejects a version it already has, and release-please does not bump this file.
2. **Dry run**, which checks the name and URL and runs `mcp-publisher validate`
   without logging in:
   ```sh
   gh workflow run publish-mcp-registry.yml --ref main -f dry_run=true
   ```
3. **Publish** once the dry run is green:
   ```sh
   gh workflow run publish-mcp-registry.yml --ref main -f dry_run=false
   ```

The workflow refuses to run unless `server.json`'s `name` is exactly
`io.github.atitan-Inc/pl4m` and its first remote URL is
`https://app.pl4m.com/mcp`, so it cannot publish a second entry by mistake.

**Updating the pinned `mcp-publisher`.** The workflow pins a release tag
(`MCP_PUBLISHER_VERSION`) and the sha256 of its `mcp-publisher_linux_amd64.tar.gz`
(`MCP_PUBLISHER_SHA256`). To move to a new release, change both together, taking
the sha256 from that release's checksums file:
```sh
tag=v1.8.42   # the new tag
gh release download "$tag" -R modelcontextprotocol/registry \
  -p "registry_${tag#v}_checksums.txt" -O - | grep 'mcp-publisher_linux_amd64.tar.gz$'
```
Never point it at `releases/latest`.

Docs: https://modelcontextprotocol.io/registry/github-actions ·
https://modelcontextprotocol.io/registry/authentication

## One-time manual steps (orchestrator, after this PR merges)

1. **Allow Actions to open PRs.** Without this release-please cannot open its
   release PR. Settings → Actions → General → "Allow GitHub Actions to create
   and approve pull requests", or:
   ```sh
   gh api -X PUT repos/atitan-Inc/pl4m-plugin/actions/permissions/workflow \
     -f default_workflow_permissions=read -F can_approve_pull_request_reviews=true
   ```
2. **Cut the baseline release `v0.5.1`** on the merge commit of this PR, so
   release-please computes the next version from it rather than from all of
   history:
   ```sh
   sha=$(git rev-parse origin/main)   # the merge commit of this PR
   awk '/^## 0\.5\.1/{f=1;next} /^## /{f=0} f' CHANGELOG.md > /tmp/v0.5.1-notes.md
   gh release create v0.5.1 --repo atitan-Inc/pl4m-plugin --target "$sha" \
     --title v0.5.1 --notes-file /tmp/v0.5.1-notes.md
   ```
3. Optionally, require the `ci-ok` and `pr-title` checks on `main` in branch
   protection.

Older CHANGELOG headings (0.3.0, 0.2.1, 0.2.0, 0.1.0) still read "(unreleased)":
they were never tagged and are left as history. 0.5.0 and 0.4.0 carry no
suffix but were not tagged either; tagging starts at `v0.5.1`.

Docs: https://github.com/googleapis/release-please-action ·
https://github.com/googleapis/release-please/blob/main/docs/manifest-releaser.md ·
https://github.com/googleapis/release-please/blob/main/docs/customizing.md
