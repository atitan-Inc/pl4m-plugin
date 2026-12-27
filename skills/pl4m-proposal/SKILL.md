---
name: pl4m-proposal
description: Team decision documents as one self-contained HTML page for Platform (pl4m) - a one-pager, proposal, PRD, roadmap (Now/Next/Later), retro or postmortem, weekly status update or OKR page. Use when the user wants a one-pager, proposal, decision doc, PRD, roadmap, retrospective, postmortem, status update or OKRs to share with a team on pl4m. (Reference docs, specs and runbooks → pl4m-doc; a pitch to present live → pl4m-deck.)
---

# Proposals and team pages with pl4m

One HTML file in the `paper` theme, built like `pl4m-doc` pages but shaped
for a **decision or a status**, not for reference.
`templates/example-proposal.html` (built from its `.src.html`) is the
rendered reference: TL;DR callout, options table with the recommended row
chipped, risk callout, non-goals, decision log — printable as the
one-pager. Foundation and checklists: `pl4m-style`.

Three rules before the templates:

1. **Answer first.** The TL;DR callout at the top carries the conclusion
   and **the ask with its deadline** in three lines. A reader who stops
   there knows what you want.
2. **Owners and dates on everything** — every action, every risk
   mitigation, every open question gets a name and a date, in `<time>`.
   "The team will look into it" is not a row.
3. **Real content only.** Numbers, costs, dates and names come from the
   user; ask, or leave a visible `TODO:`. Never invent a metric for a
   page a team will decide on.

## Templates (section lists, in order)

- **Proposal / decision doc** (the example): TL;DR + ask → problem →
  options table (cost / effort / why-why-not; chip the recommendation,
  and keep the do-nothing row — it's what you're arguing against) → plan
  and cost for the recommended option → risks (`.callout.warn`, each with
  its mitigation) → non-goals → **decision log** (a table that outlives
  the meeting; the pending row names who decides and by when).
- **One-pager**: problem → proposed solution → the ask → risks → how
  we'll know it worked (2–3 measures). Must fit one printed page.
- **Roadmap**: three `.switcher` columns — **Now / Next / Later** — of
  `.card`s, each card one line + an owner `.chip`; a "recently shipped"
  list at the bottom. No dates inside Later; that's what Later means.
- **Retro / postmortem**: what happened (timeline table, `<time>` rows) →
  went well / didn't (two columns) → actions **with owners and dates** →
  for postmortems: contributing causes (ask "why" down the chain), never
  a person's name as a cause.
- **Status update**: three chips up top (`.chip` coloured by
  `--color-positive/-warning/-danger` for on-track / watch / blocked,
  with the word written out — never colour alone) → highlights (3
  bullets) → blockers with asks → next week.

## Sharing is the point

These pages are for other people: publish private, then walk the user
through the `pl4m` skill's sharing (§3, §5):

- **Named readers**: `share(email=…)` for each one, a teammate included.
  Comment access is set in the app's Share dialog.
- **The whole team**: a page published to a team is a private draft in your
  Drafts, which only you can see. `share_with_team(artifact_id)` shows it to
  everyone in the team, never `share(org_id=…)`, which is refused for the
  team's own page. If the publish returned `requested_owner_id`, don't use
  `share_with_team`: publish again with that `owner_id` and
  `visibility="workspace"`, once the user agrees that everyone in that
  workspace may open it.
- **A personal page for a team**: `share(org_id=…)`.
- **On Free**, `share` is refused: sharing there means "Anyone with the
  link", which the user turns on in the app's Share dialog. Tell them that
  anyone with the link can open it, and let them decide.

**Never put a team page on a public part of a site without the explicit yes.**
Print CSS makes the PDF the meeting handout. Update the same artifact
(same URL) as decisions land — the decision log is why.
