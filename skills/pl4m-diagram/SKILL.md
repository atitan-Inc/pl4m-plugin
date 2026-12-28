---
name: pl4m-diagram
description: Draw diagrams as self-contained HTML with inline SVG for Platform (pl4m) - architecture diagrams, flowcharts, sequence diagrams, data models, state machines, system sketches - hand-laid on a grid, with a rough.js hand-drawn option. Use when the user wants a diagram, flowchart, architecture picture, sequence diagram, ER/data-model drawing, "how X works" picture, or system design sketch as a page or pl4m artifact.
---

# Diagrams with pl4m

Inline SVG in one HTML file, hand-laid on a grid — no Mermaid, no CDN at
view time, nothing to break under pl4m's CSP. The foundation is
`pl4m-style` (themes, tokens, checklists); default theme `terminal` for
dev-facing diagrams, `paper` for everything else.
`templates/example-diagram.html` (built from its `.src.html`) is the
rendered reference: the same five-node picture of an online order
reaching a kitchen, in the clean voice and the rough.js hand-drawn one,
both screenshot-checked.

## Pick the diagram type from the question

components and who talks to whom → **architecture** (boxes + edges) ·
time-ordered calls → **sequence** (lifelines, arrows top-to-bottom) ·
decisions and branches → **flowchart** · tables and relations → **data
model** · modes and transitions → **state machine**. If the user's content
has more than ~12 nodes, split it into one overview plus detail diagrams,
not one mural.

## Layout method (this is most of the quality)

1. **Grid first.** Lay nodes on a coarse grid in the `viewBox` (the
   example uses columns at x = 85/315/535/755, rows at y = 138 ± 60).
   Flow left→right (or top→bottom for sequence/flowcharts), one direction
   only, no edge doubling back.
2. **Shapes carry roles**: rounded rect = person or their app, rectangle =
   service/process, cylinder = store, diamond = decision. Same role, same
   shape, every time.
3. **Colour marks at most two roles** (e.g. entry point, failure path),
   from the theme tokens (`var(--color-accent)`, `--color-danger`,
   `--color-warning`); the shape or label always repeats what colour says
   — never colour alone.
4. **Edges**: one `<marker>` arrowhead per colour; label edges with what
   flows (`order`, `total`), 12–13px, muted. Node labels ≥ 16px, real
   `<text>`.
5. **A11y**: the `<svg>` gets `role="img"` + `<title>`/`<desc>` via
   `aria-labelledby`, and a one-line **text alternative** in prose under
   the figure (see the example). Legend as HTML, not inside the SVG.

## The hand-drawn option

For workshop boards, proposals and early-idea pages, render the **same
coordinates** through rough.js (vendored in `pl4m-drawing`,
`assets/vendor/rough-4.6.6.min.js`, MIT — inline it): rough rectangles and
ellipses with `seed:` on every call, hachure fills at `hachureGap` 8–13,
arrows as a rough line plus two short head lines, labels in a hand font
with a paper-coloured halo (`paint-order: stroke; stroke: <paper>;
stroke-width: 4px`) so they stay legible over hatching. Paper background
(`#f7f1e5`), ink `#2b2a33`. The `pl4m-drawing` skill has the full sketch
toolbox (washes, ink strokes, squiggle animation).

Keep clean and sketched as one decision for the whole page — don't mix
voices inside one diagram.

## Rules

- No Mermaid/Excalidraw embeds: 3.5 MB of renderer for a diagram an agent
  can lay out by hand is the wrong trade on a CSP'd static page. If the
  user explicitly asks for Mermaid *source* in the page, keep it in a
  `<pre>` as the text alternative, with the SVG still hand-laid.
- Every node the text alternative names appears in the SVG, and vice
  versa.
- Interactive extras (pan/zoom, click-to-highlight) only when asked:
  plain inline JS, degrade to the static SVG.
- Render and look before handing over (in this repo:
  `node tools/build-examples.mjs && node tools/render-examples.mjs
  diagram`): clipped labels, crossing edges, contrast. Publishing and
  mounting follow the `pl4m` skill.
