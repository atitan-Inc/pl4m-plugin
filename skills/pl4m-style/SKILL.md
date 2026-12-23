---
name: pl4m-style
description: The shared design foundation for every page built for Platform (pl4m) - CSS custom-property tokens, four contrast-checked themes (paper, studio, terminal, keynote), fluid type and space scales, layout primitives, and the accessibility and anti-slop checklists. Use when building or restyling any pl4m page (pl4m-page, pl4m-deck, pl4m-diagram, pl4m-drawing, pl4m-doc, pl4m-proposal, pl4m-report, pl4m-chart, pl4m-spec, pl4m-site, pl4m-explainer and pl4m-generative all build on it), when the user asks to change the look, colours, fonts or theme of a pl4m page, or wants a custom theme or a style guide (pl4m.style.md) their pages should follow.
---

# pl4m-style: tokens, themes, and the rules every page inherits

Every page is **one self-contained HTML file** styled by three CSS layers,
inlined in this order inside `<head>`:

```html
<style id="pl4m-base">/* assets/base.css, whole file */</style>
<style id="pl4m-theme">/* one file from assets/themes/ */</style>
<style id="pl4m-user">@layer pl4m-user { :root { /* overrides */ } }</style>
```

`base.css` opens with `@layer pl4m-base, pl4m-theme, pl4m-user;`, so the
user layer wins regardless of specificity. **Component rules use `var(--…)`
only** — a theme swap or a one-line token override restyles the whole page.
No framework, no build step, no external request (fonts are system stacks by
default; Google Fonts are an opt-in `<link>`, which pl4m's CSP allows).

## The plan step (do this before writing HTML)

Write a five-line plan first, and keep it in a comment at the top of the
page so the next edit can honour it:

1. **Purpose and audience** — one sentence.
2. **Theme** — one of the four below, or the user's own. The user's words
   always win over the default.
3. **Accent discipline** — where the single accent appears (at most one
   accented element per screen).
4. **Type** — which `--step-*` sizes the page actually uses (pick 3–4, not
   all seven).
5. **One memorable thing** — the one element this page does that a default
   page wouldn't. One, not five.

Then self-review: "would any model produce this exact page for this
prompt?" If yes, the plan is a template, not a plan — change #5.

## Themes

| theme | for | type | ground / accent | default scheme |
|---|---|---|---|---|
| `paper` | docs, blogs, reports, prose | serif body, sans headings | white + one blue | light (dark via `prefers-color-scheme` or `data-theme="dark"`) |
| `studio` | landing pages, portfolios, one-pagers | sans, geometric headings | warm neutral + ember orange | light (dark same way) |
| `terminal` | technical docs, changelogs, dev tools | mono headings | blue-grey dark + green | dark (`data-theme="light"` to flip) |
| `keynote` | decks, big-type statement pages | heavy display headings | near-black indigo + amber | dark (`data-theme="light"` to flip) |

All four are contrast-checked (every text pair ≥ 4.5:1, both schemes; the
ratios are in each file's header comment). **If you change a colour, keep
that true** — check text/bg, muted/bg, accent/bg and
accent-contrast/accent. A custom theme is a copy of the closest file with
different token values, not new component CSS.

Deliberately not shipped: purple gradients, cream+terracotta, Inter
everywhere — the current AI tells. Don't reintroduce them as "custom".

## Tokens (the full set is in `assets/base.css`)

- **Colour** (semantic only): `--color-bg/-surface/-surface-2/-text/-muted/
  -border/-accent/-accent-contrast/-positive/-warning/-danger/-focus/-code-bg`.
- **Type**: `--font-body/-heading/-mono`; fluid sizes `--step--1 … --step-5`
  (Utopia-style `clamp()`, 320→1240px); `--leading-tight/-body`;
  `--measure: 66ch`.
- **Space**: `--space-3xs … --space-2xl` (fluid). **Never hard-code a px
  size in a component**; use steps and spaces so overrides reach everything.
- **Shape/motion**: `--radius-s/m/l/pill`, `--border-w`, `--shadow-1/2`,
  `--ease`, `--dur-1/2` (zeroed under `prefers-reduced-motion`).

## Layout primitives (classes in base.css; no breakpoints, all `gap`-driven)

`.center` (page column, `--page-max`) · `.prose` (66ch) · `.stack` /
`.stack-s` (vertical rhythm; `--stack` tunes it) · `.cluster` (wrapping
row) · `.sidebar` (`--side` sets the narrow column) · `.switcher` (columns
that drop to rows under `--threshold`) · `.grid` (`--min` sets card
minimum) · `.cover` (full-height hero; `.cover-main` centres) · `.frame`
(`--ratio` crop) · `.section` (band padding).

Components: `.button` (+ `.ghost`), `.card`, `.callout` (+ `.warn`,
`.danger`, `.positive`), `.chip`, `.stat` (`.stat-value`/`.stat-label`),
`.muted`, `.visually-hidden`, `.skip-link`. That's the whole catalogue:
compose primitives before inventing a class.

## The five rules

1. **Tokens only.** No literal colours or font sizes in page CSS. New look =
   new token values, never new component rules.
2. **AA accessibility** (checklist below), always, not on request.
3. **Mobile-first**: readable at 360px, no horizontal scroll, prose capped
   at `--measure`, tap targets ≥ 44px.
4. **Print-ready**: base.css already hides `nav`/`.no-print` and forces
   light; keep content in printable flow (matters for resumes, one-pagers,
   decks → "save as PDF").
5. **Self-contained and light**: inline CSS, system fonts by default (≤ 2
   Google Font families when the theme earns them), images by https URL or
   small data URI, target < 200 KB.

## Accessibility checklist (run it before publishing)

Semantic landmarks (`header/nav/main/footer`) · exactly one `h1`, no skipped
levels · `lang` on `<html>` · `<title>` + meta description · viewport meta
without `user-scalable=no` · contrast ≥ 4.5:1 text, 3:1 large text and UI ·
`:focus-visible` ring (base.css provides it — don't `outline: none`) ·
`<button>` for actions, `<a>` for navigation · icon-only controls get
`aria-label`; decorative SVG gets `aria-hidden="true"` · every `img` has
`alt` (empty if decorative) · colour never the only signal · link text says
where it goes · skip link when there's a nav · `prefers-reduced-motion` and
`prefers-color-scheme` honoured (base.css + themes do, keep it true) ·
charts and diagrams get a text alternative.

## Anti-slop checklist (self-review, then fix)

No purple/indigo gradients · no gradient text · no emoji as icons · not
everything centered · cards not all identical radius+shadow · no ALL-CAPS
eyebrow label above every heading · no `01 / 02 / 03` numbering unless the
things are actually sequential · no `A · B · C` separator strings · no `→`
suffix on links by habit · no single-accent-word headline formula · at most
one entrance animation per page · real copy, never lorem ("Email me", not
"Submit") · one memorable element per page, from the plan step.

## Customization (in order of effort — always try the earliest that works)

1. **Change token values** in the `pl4m-user` block
   (`--color-accent: #0a7a4b;` restyles every button, link and focus ring).
2. **Swap the theme** block for another file in `assets/themes/`.
3. **Add classes** in the user layer for structure the primitives lack.
4. **Edit the HTML freely** — it's plain HTML; nothing breaks.

If the user keeps a **`pl4m.style.md`** in their project (optional): YAML
front matter of token overrides plus prose rules ("playful, rounded, never
serif"). Read it before styling anything, emit its tokens into the
`pl4m-user` block, and honour its prose. The user's words always beat this
skill's defaults.

After the first draft, ask what to change, and apply it by editing tokens
first.

## Hand-off

Publishing, sharing and mounting are the `pl4m` skill's job: publish private
by default, ask before anything goes public, relative links from the first
draft. Don't re-explain any of that here.
