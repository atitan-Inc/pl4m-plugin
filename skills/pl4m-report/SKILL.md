---
name: pl4m-report
description: Data reports as one self-contained HTML page for Platform (pl4m) - KPI tiles, inline SVG charts (line, bar, via the pl4m-chart module) rendered from JSON embedded in the page, and the data table, with an as-of stamp. Use when the user wants to chart or graph data, turn a CSV or metrics into a report, make a dashboard-style summary page, or publish an analytics/metrics/results write-up on pl4m. The page is a static snapshot - no live data (the CSP blocks external fetches); refreshing means regenerating and republishing to the same artifact.
---

# Reports with pl4m

One HTML file: `pl4m-style` base + theme (`studio` or `paper`; `terminal`
for ops dashboards) + the data as `<script type="application/json"
id="report-data">` + the `pl4m-chart` module (`skills/pl4m-chart/assets/chart.js`,
inlined verbatim) + a few lines that hand the JSON to it. Don't hand-roll
chart SVG: the module already implements every rule below.
`templates/example-report.html` (built from its `.src.html`) is the
rendered reference: takeaway headline, KPI `.stat` tiles, a two-series
line chart, a zero-based bar chart, and the table — all drawn from the
one embedded JSON block. Foundation and checklists: `pl4m-style`.

## The shape (order matters)

1. **The headline is the takeaway** — "Lending doubled, and the bean
   shelf did most of it", never "2026 report". The `.meta` line above it
   carries the **as-of date** (`<time>`), because the page is a snapshot.
2. **KPI tiles** (`.grid` of `.stat` in `.panel`s): 3–5, each value with
   its comparison in the label ("940 — 449 in 2025"). No sparkline
   soup; if a number needs a trend, it gets the line chart.
3. **One chart per question**, inline SVG drawn from the JSON:
   trend → line; comparison → horizontal bars; part-of-whole → bars too
   (sorted), not a pie (`pl4m-chart`'s donut only for ≤ 5 parts on a
   slide). Charts follow the rules below; the module's options are in the
   `pl4m-chart` skill.
4. **The data table last**, rendered from the same JSON the charts use —
   one source, so the table and the pictures can't disagree.

## Chart rules (the example implements all of them)

- **Zero baseline for bars**, always. Lines may zoom, but say so.
- **Direct labels, no legend**: series named at the line's end; bar
  values on the bar (inside when it fits, outside when it doesn't).
- One accent series (current period), everything else muted/dashed —
  colours are theme tokens (`var(--color-accent)`…), so a theme swap or
  dark mode recolours the charts with no redraw.
- Axis ticks: 2–4 gridlines, round numbers, 12px muted. Month/category
  labels under the axis.
- **A11y**: each chart `role="img"` + `<title>`/`<desc>` with the actual
  numbers in the `<desc>`; the table is the full text alternative.
- Numbers in text use the same rounding as the chart; `tabular-nums` is
  already on tables in base.css.

## Data rules

- Embed the snapshot as JSON in the page; keep it under ~1 MB inline. A
  bigger dataset gets aggregated first — the report carries the summary,
  not the warehouse.
- **Everything in the page is readable by whoever can open it** — strip
  names, emails and anything row-level-private before embedding. Say so
  to the user when their CSV has people in it.
- No live fetches (`connect-src` blocks them) and no storage-based
  collection — a "dashboard" here is a published snapshot. Refresh =
  regenerate from new data, `publish_artifact(artifact_id=…)`, same URL.
- Never invent or smooth numbers. The JSON is the user's data verbatim;
  derived figures (percent change) are computed in the page's JS where
  they can be checked.

Render desktop + phone and **look at the charts** (clipped labels,
overlapping ticks) before handing over — in this repo
`node tools/build-examples.mjs && node tools/render-examples.mjs report`.
Publishing and sharing follow the `pl4m` skill.
