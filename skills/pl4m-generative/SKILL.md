---
name: pl4m-generative
description: Generative art and visuals for Platform (pl4m) - seeded noise fields, flow fields, soft gradient meshes, tiling patterns (Truchet) and data-driven art, in SVG and Canvas, reproducible from one seed in the URL (#seed=1234, shown in the page) with PNG and SVG export buttons; zero dependencies (inline seeded PRNG and 2D simplex noise in assets/gen.js). Use when the user wants generative or algorithmic art, a procedural background or pattern, a flow field, noise, a "make me something beautiful from this data" piece, or reproducible random visuals on pl4m.
---

# Generative visuals with pl4m

One HTML file: `pl4m-style` base + a theme for the page chrome +
`assets/gen.js` (inlined verbatim, ~90 lines, no dependencies) + the
pieces' own drawing code. `templates/example-generative.html` (built from
its `.src.html`) is the rendered reference: a flow field (Canvas), a noise
field, a soft mesh, Truchet tiles and a data rose (SVG), all from one seed,
each with export buttons. Algorithm sources:
[reference/sources.md](reference/sources.md).

## `gen.js`: what it gives you

`PL4MGen.rng(seed)` (mulberry32) returns a function giving [0, 1);
`hashSeed(seed, "name")` derives a per-piece seed so pieces differ but all
follow the page seed; `simplex2(random)` returns a 2D simplex noise
function `(x, y) → about [-1, 1]` with its permutation shuffled by that
rng; `readSeed(fallback)` / `writeSeed(seed)` keep the seed in the URL
hash; `exportSvg(svg, file)`, `exportCanvas(canvas, file)` and
`svgToPng(svg, file, scale)` download through a Blob URL (no network).
In this repo `tools/check-inline.mjs` fails if a page's copy of `gen.js`
differs from the canonical file.

## Determinism is the contract

- **Every random number comes from `rng`**, never `Math.random()`, and
  **in a fixed order**. Same seed → the same SVG bytes and the same canvas
  pixels on every load. Change the order of draws and old links show new
  art: treat that as a breaking change.
- **The seed is visible** (an `<output>` next to the input) and in the
  hash, so a URL reproduces the piece. "New seed" uses
  `crypto.getRandomValues` and writes the hash; `hashchange` redraws.
  Default to a fixed seed, not a random one.
- **Fixed canvas size** (`width`/`height` attributes, e.g. 1600×900,
  scaled by CSS), never `devicePixelRatio`: pixel output must not depend
  on the screen.
- **Fixed palette** in literal colours for the art (theme tokens are for
  the page chrome), so an exported file looks the same anywhere.
- Data-driven pieces: **the data sets the shape, the seed only adds
  texture** (wobble, grain), and the caption carries the actual numbers.

## Motion

A long canvas draw may paint progressively with `requestAnimationFrame`
(the same strokes in the same order, so the final frame is identical).
Under `prefers-reduced-motion: reduce`, draw it all at once. No looping
animation by default; if the user asks for one, add a pause button and
honour reduced motion by showing a still.

## Accessibility and export

- Each piece is a `figure` with an `h2`, the art (`<svg role="img">` with a
  `<title>`, or `<canvas role="img" aria-labelledby>`), and a `figcaption`
  saying what it is and how it's made. A `<noscript>` note says the art is
  drawn by script.
- Export buttons are real `<button>`s, ≥ 44px, with an `aria-label` that
  contains their visible text ("Download noise field SVG"); filenames
  carry the seed (`truchet-seed-4242.svg`).
- SVG export serialises the element with `XMLSerializer`; PNG from SVG
  draws it into a canvas. Keep SVG self-contained (filters and clip paths
  inside it) so the exported file renders alone.
- Under pl4m's CSP all of this works: `img-src blob:` covers the SVG→PNG
  image, and nothing is fetched.

## Check before handing over

Render desktop and 390px and look. Then prove determinism: load the same
seed twice in fresh browsers and compare hashes of every SVG's markup and
the canvas `toDataURL()`; load another seed and see them change. In this
repo `node tools/build-examples.mjs && node tools/render-examples.mjs
generative` does exactly that, with motion on and off, and checks the
export downloads. Publishing and sharing follow the `pl4m` skill (pass
the seed in the link you hand over).
