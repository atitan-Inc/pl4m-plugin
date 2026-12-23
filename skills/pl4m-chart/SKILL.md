---
name: pl4m-chart
description: Zero-dependency SVG charts for Platform (pl4m) pages - line, area, bar (horizontal or vertical), donut and sparkline - from one small module (assets/chart.js) that is inlined verbatim, coloured by pl4m-style theme tokens, with a title, a description carrying the real numbers, and an optional data table. Use when a pl4m page, report, deck or dashboard-style snapshot needs a chart or graph, when the user asks to plot or visualise numbers on pl4m, or when editing charts made by pl4m-report or pl4m-deck.
---

# Charts with pl4m

`assets/chart.js` (one file, ~270 lines, no dependencies) defines
`PL4MChart`. Every chart function takes plain data and returns an SVG
string, so it runs in the browser or in Node. `templates/example-chart.html`
(built from its `.src.html`) is the rendered reference: every type, each
with its data table. `pl4m-report` and `pl4m-deck` draw their charts with
it. The foundation is `pl4m-style` (tokens, themes, checklists).

## How a page "imports" it

A pl4m page is one self-contained file, so there is no `import`: **inline
the file verbatim** in a `<script>` and never edit the copy.

```html
<script>/* the whole of skills/pl4m-chart/assets/chart.js */</script>
<script>
  PL4MChart.render("#trend", "line", { title: "Loans per month", labels, series, table: true });
</script>
```

To change chart behaviour, change `assets/chart.js` and rebuild every page
that carries it. In this repo the `.src.html` files hold a
`//inline:skills/pl4m-chart/assets/chart.js` marker, `node
tools/build-examples.mjs` inlines it, and `node tools/check-inline.mjs`
(part of `npm run validate`) fails when any committed copy differs from
the canonical file, byte for byte, between its `/*! pl4m-chart` banner and
its `/* end pl4m-chart */` line.

## The API

`PL4MChart.render(target, type, options)` draws into an element at its
real width (so 13px text stays 13px on a phone) and redraws on resize.
`PL4MChart.line|area|bar|donut|sparkline(options)` return the SVG string
(pass `width`); `PL4MChart.table({ columns, rows, caption })` returns a
`<table>`.

| type | data | use for |
|---|---|---|
| `line` / `area` | `labels`, `series: [{ name, values, emphasis }]` | a trend; area for one cumulative series |
| `bar` | `rows: [{ label, value }]`, `highlight` (index or list), `orientation: "vertical"` | comparisons (horizontal); a short time series (vertical) |
| `donut` | `parts: [{ label, value }]`, `center`, `centerLabel` | one whole in at most 5 parts; otherwise sorted bars |
| `sparkline` | `values` | a word-sized trend beside the number it explains |

Common options: `title` (required in practice: it becomes `<title>`),
`desc` (defaults to a sentence with every value), `format(v)`, `yMin`,
`yMax`, `max` (bars), `height`, `table: true` (adds a `<details>` with the
data table), `categoryName`/`valueName` (table headings), `scale` (1.4–1.6
on slides: bigger text).

## Rules it implements (don't undo them)

- **Zero baseline** for bars and areas. Lines start at zero unless you pass
  `yMin`; then the description says the axis doesn't.
- **Direct labels, no legend**: series names at line ends, values on bars.
  The emphasised series is the accent and solid; others muted and dashed,
  so the chart reads in greyscale. The donut names each part with its value
  and share. **Colour is never the only signal.**
- **Theme tokens only**: fills are `var(--color-accent)` and friends, so
  dark mode, a theme swap and print recolour with no redraw. Override the
  series palette with `--chart-1`…`--chart-5` in the `pl4m-user` block;
  keep each ≥ 3:1 against the background.
- **Text alternative**: `role="img"` + `<title>`/`<desc>` with the numbers;
  add `table: true` or a full table elsewhere on the page.
- Labels are escaped: data can come from a user's CSV safely.

## Without JavaScript

The chart is drawn by script, so with JS off the figure is empty and the
table must carry the content. When a page must work with JS off, prerender
in Node and paste the SVG into the page:

```sh
node -e 'require("./chart.js"); console.log(PL4MChart.bar({ title: "Loans", rows: [{ label: "drill", value: 212 }], width: 640 }))'
```

Render desktop and phone and look before handing over (in this repo:
`node tools/build-examples.mjs && node tools/render-examples.mjs chart`).
Publishing and sharing follow the `pl4m` skill.
