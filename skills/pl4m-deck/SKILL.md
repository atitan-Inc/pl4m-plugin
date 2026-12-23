---
name: pl4m-deck
description: Build a presentation as one self-contained HTML file for Platform (pl4m) - scroll-snap slides with keyboard navigation, overview grid, speaker notes, and clean printing to PDF, no dependencies. Use when the user wants slides, a deck, a presentation, a pitch, a talk or a keynote as a web page or on pl4m, or wants to edit, restyle or add slides to one. Named layouts (title, section, statement, bullets, big-number, metrics, two-col, quote, chart, closing) and three presets (pitch, technical review, status update), styled by pl4m-style tokens and themes.
---

# Decks with pl4m

One HTML file: `pl4m-style` base + a theme + `assets/deck.css` +
`assets/deck.js`, inlined in that order (see
`templates/example-deck.src.html` for the exact skeleton, and
`templates/example-deck.html` for what it builds to — a complete deck
exercising every layout; `example-deck-status.html` is the status-update
preset). The deck works with JS disabled (scroll/swipe);
the script adds ←/→/space/Home/End navigation, `o` overview, `f`
fullscreen, `n` speaker notes, `#s3` deep links and the progress bar.
Printing the page gives the PDF: one slide per page, light, no chrome.

The `pl4m-style` skill is the foundation — read it first (plan step, theme
choice, tokens, checklists). Default theme for decks is **keynote**;
`terminal` suits dev talks, `paper`/`studio` light rooms. Publishing and
mounting follow the `pl4m` skill.

## Writing the deck (order matters)

1. **Outline first, in assertions.** One slide per idea; every title a
   sentence that could stand alone ("Soil heat did the work", never
   "Results"). Arc: situation → problem → answer → evidence → ask.
   About one slide per 1–2 minutes of talk.
   For a pitch, a technical review or a status update, start from that
   **preset**'s slide order in
   [reference/presets.md](reference/presets.md) and cut what you don't
   need.
2. **Pick a layout per slide, by name**, from the fixed vocabulary below.
   Not more than two consecutive slides with the same layout; don't invent
   a new layout unless the content truly demands it.
3. **Build**: each slide is
   `<section class="slide" data-layout="…" id="s3" aria-label="…">` inside
   `<main class="deck">`, with `<span class="slide-num">3</span>` and an
   optional `<aside class="notes">…</aside>`. Sequential ids `s1…sN`.
4. **Tokens only**: sizes come from `--slide-step-*` (set in deck.css,
   already big: body ≥ ~28px at 1920); colours from the theme. A restyle is
   a token override in the `pl4m-user` block.
5. **QA before publishing**: render it headless or open it, and check the
   first slide, the last, and one of each layout at desktop and phone
   widths — text overflow, clipped charts, contrast. Then print-preview for
   the PDF. In this repo, `node tools/render-examples.mjs deck` does the
   render, nav, overview and PDF checks automatically.

## Layouts

| `data-layout` | use for | markup inside the section |
|---|---|---|
| `title` | the first slide | `.kicker` + `h1` + one `.muted` line |
| `section` | part dividers | `.kicker` + `h2` |
| `statement` | one big claim | a single `p` (styled huge automatically) |
| `bullets` | at most 5 points | `h3` + `ul` — never a second level |
| `big-number` | the one number | `.stat` with `.stat-value` + `.stat-label` |
| `metrics` | 2–4 numbers with trends | `h3` + `.kpis` of `.stat`s, each with a `.spark` (pl4m-chart sparkline) |
| `two-col` / `compare` | pairs, before/after | `h3` + `.cols` with two `.card`s |
| `quote` | a voice | `figure > blockquote + figcaption` |
| `chart` | evidence | `h3` + `figure` with inline SVG + `figcaption` |
| `closing` | the ask / landing | `.kicker` + `h2` + `.muted` |

Charts come from the `pl4m-chart` module: inline
`skills/pl4m-chart/assets/chart.js` verbatim after `deck.js`, put an empty
`<div id="…">` in the `figure`, and call `PL4MChart.render("#…", "bar",
{ …, scale: 1.5 })` (`scale` makes slide-sized text). It gives theme
colours, `role="img"` + `<title>`/`<desc>` with the real numbers, and
direct labels (see slide 7 of the example). For a hand-drawn look, use the `pl4m-diagram` /
`pl4m-drawing` skills' recipes inside a `chart` slide.

## Rules

- ≤ 6 lines of text on any slide; if it doesn't fit, it's two slides.
- One idea per slide; the speaker notes carry the rest.
- No autoplay, no per-slide entrance animations, no gradient decoration,
  no footnote-size text on the stage.
- Speaker notes (`aside.notes`) are **in the published file** — tell the
  user, and leave them out if the deck's audience shouldn't read them.
- The deck is private when published; a share link or a mount is the
  user's explicit call (`pl4m` skill rules).
