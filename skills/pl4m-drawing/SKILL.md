---
name: pl4m-drawing
description: Hand-drawn, watercolor and sketch visuals as self-contained SVG/HTML for Platform (pl4m) - a watercolor SVG filter, the Hobbs layered-wash technique, rough.js sketched shapes (vendored, MIT), perfect-freehand ink strokes (vendored, MIT), squiggle animation, all seeded and reproducible. Use when the user wants something hand-drawn, sketchy, watercolor, painted, doodled, whiteboard-style or organic-looking - an illustration, a decorated page, sketch-style shapes or strokes - as a web page or pl4m artifact. For full diagrams (flowcharts, architecture), pl4m-diagram leads and borrows this skill's sketch option.
---

# Drawing with pl4m: watercolor, ink and sketch, in SVG

Everything is **inline SVG in one HTML file** — no canvas-to-png, no image
model, no CDN at view time. The two libraries are vendored in this skill
(`assets/vendor/`, both MIT, license headers kept): copy them into a
`<script>` tag. `templates/example-drawing.html` is the rendered sampler —
all five recipes, tuned and screenshot-checked; read it as the reference
implementation and crib freely. Exact code for each recipe:
[reference/recipes.md](reference/recipes.md).

The `pl4m-style` skill is still the foundation (plan step, tokens,
checklists). Drawing pages usually override toward paper: warm bg, ink
text, hand fonts (Google Fonts `Caveat` for headings, `Patrick Hand` for
body, `cursive` fallback — the CSP allows fonts.googleapis.com).

## Style brief first

Before drawing, fix four things and keep them for the whole page:
**palette** (3 pigments from: ultramarine `#3b5ba9`, sap green `#6a994e`,
alizarin `#c1403d`, ochre `#d9a441`, payne's grey `#2b2a33` — or the
user's), **paper** (warm, e.g. `#f7f1e5`), **one hand font pairing**, and
**line weight** (one ink colour, 1.5–2px rough strokes). Three pigments
per drawing, not five.

## Decision table

| want | use | recipe |
|---|---|---|
| soft colour blobs, stains, painted accents | the watercolor filter (zero JS) | recipes §1 |
| a believable pigment wash / painted region | Hobbs layered wash (~30 lines JS) | recipes §2 |
| sketched boxes, circles, arrows, chart bars | rough.js (vendored, 28 KB) | recipes §3 |
| swashes, underlines, circled annotations, one-motion ink | perfect-freehand (vendored, 4 KB) | recipes §4 |
| a "boiling line" animated sketch | squiggle filter cycle | recipes §5 |
| emphasis on HTML text | rough.js line/ellipse behind/under the element — don't vendor rough-notation for one underline | recipes §4 |
| a full flowchart / architecture diagram | the `pl4m-diagram` skill, with its hand-drawn option | — |

## Rules (what makes it look drawn rather than generated)

- **Seed everything.** Use the mulberry32 `rng(seed)` from the recipes;
  pass `seed:` to every rough.js call. A reload must not change the art.
- **Text stays `<text>` or HTML** — accessible, crisp, editable. Never run
  text through the watercolor filter; hand fonts do that job.
- Layer density beats flat fills: two offset copies of a shape at lower
  opacity, `mix-blend-mode: multiply`, reads as pigment.
- Filters: enlarge the region (`x="-30%" y="-30%" width="160%"
  height="160%"`) or edges clip; different `seed` per pigment; **animate
  transforms or swap filters, never animate filter attributes**.
- Taper ink: `thinning` 0.5–0.8 and a pressure curve that rises and falls
  (`0.15 + sin(u·π)·0.85`), or strokes look like sausages.
- Keep the wobble small: `roughness` 0.8–1.6, jitter ≤ 2px. Shaky ≠ drawn.
- Accessibility as ever (`pl4m-style` checklist): every meaningful SVG gets
  `role="img"` + `aria-label`, decoration gets `aria-hidden="true"`, labels
  ≥ 16px, ink on paper ≥ 4.5:1. Honour `prefers-reduced-motion` for any
  squiggle animation.

## Render and look, always

Never ship a filter or a stroke you haven't seen. Render headless and
**look at the screenshot** — text overflow, clipped filters, mud where
pigments overlap — then tune seeds, scale and opacity until it reads as
paint. In this repo: `node tools/build-examples.mjs && node
tools/render-examples.mjs drawing`, then read the PNGs in
`docs/examples/`. Elsewhere: any headless Chromium screenshot, served with
pl4m's CSP if possible.

Publishing and sharing follow the `pl4m` skill (private by default; ask
before mounting).
