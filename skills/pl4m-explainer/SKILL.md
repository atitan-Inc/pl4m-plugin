---
name: pl4m-explainer
description: Scrolling illustrated explainers for Platform (pl4m) - a watercolor "how it works" page that explains one idea in 3-7 steps, each a short paragraph beside a hand-painted picture of the same scene, revealed gently as the reader scrolls. Built from pl4m-drawing primitives (watercolor filter, rough.js arrows, perfect-freehand annotations, vendored, no new dependencies); readable with JavaScript off, honours reduced motion, never hijacks scrolling. Use when the user wants an illustrated explanation, a visual explainer, a scrollytelling-style page, a "how X works" story with pictures, or a teaching page on pl4m.
---

# Illustrated explainers with pl4m

One HTML file: `pl4m-style` base + `paper` theme with warm paper overrides
+ the two libraries vendored in `pl4m-drawing`
(`skills/pl4m-drawing/assets/vendor/rough-4.6.6.min.js` and
`perfect-freehand-1.2.2.min.js`, MIT, inlined verbatim) + ~60 lines of
script. `templates/example-explainer.html` (built from its `.src.html`) is
the rendered reference: radiation frost in five steps. The drawing
recipes it uses are in
[../pl4m-drawing/reference/recipes.md](../pl4m-drawing/reference/recipes.md);
the sources behind every pattern here are in
[reference/research.md](reference/research.md).

## Write the explanation first

1. **One idea, 3–7 steps.** Each step is one claim a reader could repeat
   ("the air touching the ground cools first"), as the `h2`.
2. **One scene, repainted.** Every picture shows the same place from the
   same angle; only what the step is about changes. The change between two
   pictures is the lesson, so don't move the furniture.
3. **Words carry it.** Each step's paragraph must make sense with no
   picture: the pictures illustrate, the text explains. That is also the
   JS-off and screen-reader experience.
4. End with **"in one sentence"** and the real numbers, if there are any.

## The picture layers (pl4m-drawing, in this order)

| layer | how | JS? |
|---|---|---|
| washes (sky, ground, objects) | shapes with the shared `#wc` watercolor filter, `mix-blend-mode: multiply`, 2–3 pigments | no |
| labels | real `<text>` in the hand font on a paper chip (`rect` at 85% opacity), ≥ 16px at phone width | no |
| arrows | plain SVG paths with a marker (`.ink-static`), replaced by seeded rough.js lines (`.ink-rough`) when the script runs | enhancement |
| annotations (circling, underlining) | perfect-freehand stroke, `aria-hidden` | enhancement |

Define the `#wc` filter once in a zero-size SVG at the top of `<body>`;
every picture references it. Each picture is `role="img"` with a
`<title>` that says what it shows. Seed every rough.js call.

## Reveal on scroll, the safe way

- Content is **visible by default**. A tiny script in `<head>` adds
  `html.reveal-on` only when `IntersectionObserver` exists and the reader
  hasn't asked for reduced motion, and removes it after 3 s if the
  observer never started, so an error can't leave the page blank.
- With `.reveal-on`, `.reveal` steps start at `opacity: 0` and 1.5rem
  down; an `IntersectionObserver` adds `.is-in` once per step and then
  stops watching it. Arrows draw in with `pathLength="1"` and
  `stroke-dashoffset`.
- **Reduced motion**: nothing hidden, nothing animated (the class is never
  added, and a `prefers-reduced-motion` block forces it anyway).
- **Print**: everything visible.
- No scroll listeners, no `scroll-snap`, no pinned panels that capture the
  wheel, no animation tied to scroll position. One entrance per step, as
  `pl4m-style`'s anti-slop list asks.

## Checks before handing over

Render at desktop and 390px and look at every picture (clipped filters,
labels over busy washes, contrast of labels: ink on paper chips). Then
check the three modes: JS off (every step visible), reduced motion
(nothing hidden at load), motion on (steps appear as you scroll and all
end visible). In this repo `node tools/build-examples.mjs && node
tools/render-examples.mjs explainer` runs all three and fails on any.

The page makes no network requests: no web fonts (the hand font is a
system stack: Bradley Hand, Segoe Print, Chalkboard SE, then `cursive`),
no CDN. Publishing and sharing follow the `pl4m` skill.
