---
name: pl4m-spec
description: Technical and product specs as one self-contained HTML page for Platform (pl4m) - a design doc or RFC with the decision it asks for up front, problem, goals and non-goals, design with inline SVG diagrams (architecture, sequence), data model, alternatives considered, a gated rollout, open questions with owners, and a decision log, under a sticky contents list with anchored headings. Use when the user wants to write, publish or review a spec, design doc, RFC, technical proposal or product requirements page on pl4m.
---

# Specs with pl4m

One HTML file: `pl4m-style` base + the `paper` theme (`terminal` for
dev-tool teams) + a small `pl4m-user` block for the doc chrome.
`templates/example-spec.html` (built from its `.src.html`) is the
rendered reference: a spec in review with two diagrams, three tables and
the full section order. Reuse its `pl4m-user` block as-is. Runbooks, ADRs
and how-tos are `pl4m-doc`'s; a pitch for a decision that isn't a design
is `pl4m-proposal`'s.

## The section order (keep it; each earns a contents line)

1. **Header**: status chip (`Draft`, `In review`, `Approved`,
   `Superseded`), last updated as `<time>`, a `dl.facts` of author,
   reviewers and **decision by** date.
2. **Decision needed** (`.callout`): one sentence a reviewer can say yes or
   no to. It names the option chosen.
3. **Summary**: the answer in three sentences.
4. **Problem**: evidence with numbers ("41 of 389 loans, 11%"), not
   adjectives.
5. **Goals and non-goals** side by side (`.switcher`). Non-goals are the
   things a reviewer would otherwise ask for.
6. **Design**, with `h3` subsections: architecture, the flow that's new,
   the data model as a table.
7. **Alternatives considered**: a table of option / for / against,
   including "do nothing".
8. **Rollout**: phases with dates and a **gate** each, plus the rollback.
9. **Open questions**: each with an owner and a date.
10. **Decision log**: dated, newest first, with who decided.

## Contents and anchors

`.sidebar.doc` with a sticky `nav.toc` (`no-print`) listing every `h2`,
and `h3`s nested under Design. Every `h2`/`h3` has a stable `id` and an
`a.anchor` with an `aria-label` ("Link to Rollout"), visible on hover and
on keyboard focus. Ids are short words (`#rollout`), never generated
numbers, so links in review comments survive edits.

## Diagram slots

Each diagram is a `figure.diagram`: an inline SVG laid out by the
`pl4m-diagram` method (grid first, shapes carry roles, one direction,
labels as real `<text>` at 20px node / 15px edge in a 760-wide
`viewBox`), `role="img"` + `<title>`/`<desc>`, and a **text alternative**
in the `figcaption` that names every node the SVG shows. Colours are
`var(--color-…)` tokens; the accent marks only the part that's new.

On a phone the SVG keeps a 36rem minimum width inside a
`div.scroll` (`tabindex="0"`, `role="region"`, an `aria-label` that says it
scrolls sideways), so labels stay readable and the page itself never
scrolls sideways. Print drops the minimum.

Typical slots: architecture (boxes and stores), a sequence (lifelines,
messages top to bottom), a state machine for anything with modes. Two or
three per spec; more is a sign the spec is two specs.

## Rules

- **Never invent** numbers, names, dates or owners. Leave a visible
  `TODO:` where the user hasn't said.
- Tables wrap in `div.table-wrap` (`overflow-x: auto`) so a wide table
  scrolls instead of the page.
- One status at a time; when it changes, add a decision-log line.
- A spec that changes after approval gets a new version of the same
  artifact (`pl4m` skill §1), not a second artifact.

Render desktop, phone and print and look before handing over (in this
repo: `node tools/build-examples.mjs && node tools/render-examples.mjs
spec`). Publishing and sharing follow the `pl4m` skill.
