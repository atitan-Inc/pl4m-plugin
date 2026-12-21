---
name: pl4m-doc
description: Long-form technical writing as one self-contained HTML page for Platform (pl4m) - documentation, a spec or RFC, an ADR, a runbook, API notes, a how-to or guide, with contents, anchored headings, copyable code blocks, callouts and a print path. Use when the user wants to write up, document or publish a doc, spec, RFC, ADR, runbook, guide, how-to or reference page on pl4m. (Proposals, one-pagers, roadmaps, retros and status updates - things pitched for a decision rather than kept for reference - are pl4m-proposal's.)
---

# Docs with pl4m

One HTML file in the `paper` theme (or `terminal` for dev-tool docs):
`pl4m-style` base + theme + a small `pl4m-user` block for the doc chrome.
`templates/example-doc.html` (built from its `.src.html`) is the rendered
reference — a runbook with sticky contents, anchored headings, a copyable
code block, callouts, a verification table and a print path. Reuse its
`pl4m-user` block as-is.

## The shape

`.sidebar.doc` with two children: a sticky `nav.toc` (links to every
`h2`; `no-print`) and `article.prose.stack` holding the content. Header =
`h1` + one `.meta` line (last updated as `<time>`, owner, reading time).
Every `h2` gets a stable `id` and a hover `#` anchor link. Code blocks sit
in `.codeblock` with the Copy button (clipboard API, with a graceful
failure label). Callouts: `.callout` for notes, `.warn` for gates and
sharp edges, `.danger` for destructive steps. Prose at `--measure`,
tables with a `<caption>`. The print CSS in base.css plus the example's
`.toc, .copy { display: none }` makes "save as PDF" the distribution
format for free.

## Doc-type templates (section lists; keep the order)

- **Runbook** (the example): when to run it → preconditions/gates (a
  `.warn` callout for the one that bites) → numbered steps, one action
  each → verify (a table of check/good/bad) → rollback. Commands exactly
  copy-pastable; notes recorded *before* the change.
- **ADR**: status + date → context → decision (one paragraph, active
  voice) → consequences (good and bad) → options considered (a table:
  option / why not).
- **Spec / RFC**: summary (3 lines, the answer first) → goals and
  non-goals → design → alternatives → open questions (owners on each).
- **How-to / guide**: what you'll have at the end → prerequisites →
  steps with a verify line after each milestone → troubleshooting table.
- **API notes**: one section per endpoint/function: signature in a code
  block, parameters table, one real example request/response, error rows.

## Rules

- Write the user's actual content; **never invent commands, versions,
  numbers or names** — leave a `TODO:` the user can see rather than a
  plausible lie.
- Answer first: the summary paragraph says the conclusion; detail follows.
- Headings are the TOC — if a `h2` wouldn't earn a TOC line, it's a
  paragraph. No skipped levels.
- Multi-page docs are a pl4m **site**: one artifact per page, relative
  links (`../other-page/`), nav by hand — the `pl4m` skill §4 owns that
  flow.
- Run the `pl4m-style` checklists, render desktop + phone + print, then
  publish private and hand over the one link (`pl4m` skill).
