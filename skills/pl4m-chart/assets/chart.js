/*! pl4m-chart 0.5.0 | zero-dependency SVG charts for pl4m pages | canonical copy: skills/pl4m-chart/assets/chart.js
   Inline this file VERBATIM in a <script> (do not edit a copy: in the pl4m-plugin repo,
   tools/check-inline.mjs fails when a copy differs from this file). Exposes
   globalThis.PL4MChart = { line, area, bar, donut, sparkline, table, render, VERSION }.
   Every chart function takes plain data and returns SVG markup as a string, so it runs
   in a browser or in Node (prerendering a page that must work with JS off). Colours are
   CSS custom properties from pl4m-style (--color-*), overridable as --chart-1..--chart-5,
   so a theme swap, dark mode or print recolours the chart with no re-render. */
(() => {
  "use strict";
  const VERSION = "0.5.0";
  const PAL = [
    "var(--chart-1, var(--color-accent))",
    "var(--chart-2, var(--color-text))",
    "var(--chart-3, var(--color-muted))",
    "var(--chart-4, var(--color-positive))",
    "var(--chart-5, var(--color-warning))",
  ];
  const DASH = ["", "6 4", "2 4", "10 4 2 4", "1 3"];
  const C = {
    text: "var(--color-text)", muted: "var(--color-muted)", grid: "var(--color-border)",
    accent: "var(--chart-1, var(--color-accent))", onAccent: "var(--color-accent-contrast)", bg: "var(--color-bg)",
  };
  const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);
  const r1 = (n) => Math.round(n * 10) / 10;
  const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  const fmtDefault = (v) => (typeof v === "number" ? v.toLocaleString("en-US") : String(v));
  // ~7px per character at 13px system-ui: an estimate, so Node can lay out without a DOM.
  const textW = (s, size = 13) => String(s).length * size * 0.56;
  let uid = 0;

  // Round tick step (1, 2, 2.5, 5 x 10^k) so gridlines land on numbers people say.
  function niceStep(span, count) {
    const raw = span / Math.max(1, count);
    const mag = 10 ** Math.floor(Math.log10(raw || 1));
    const f = raw / mag;
    // nearest nice factor, so a 0-350 axis gets 100s (4 lines), not 200s (2)
    const best = [1, 2, 2.5, 5, 10].reduce((a, b) => (Math.abs(b - f) < Math.abs(a - f) ? b : a));
    return best * mag;
  }
  // The axis top is a "nice" number just above the data (210 -> 250), and the
  // gridlines are round steps inside it (0, 100, 200): headroom without waste.
  function niceCeil(v) {
    if (v <= 0) return 1;
    const mag = 10 ** Math.floor(Math.log10(v));
    for (const f of [1, 1.2, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 7, 8, 10]) if (f * mag >= v) return f * mag;
    return 10 * mag;
  }
  function scale(min, max, ticks = 3) {
    const step0 = niceStep(max - Math.min(0, min), ticks);
    const lo = min < 0 ? -niceCeil(-min) : Math.floor(min / step0) * step0;
    const hi = niceCeil(max);
    const step = niceStep(hi - lo, ticks);
    const out = [];
    for (let v = Math.ceil(lo / step) * step; v <= hi + step / 1e6; v += step) out.push(Math.round(v * 1e6) / 1e6);
    return { lo, hi, ticks: out };
  }

  function frame(o, w, h, body, descText) {
    const id = o.id || `pc${++uid}`;
    const desc = o.desc || descText;
    return `<svg class="pc-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"` +
      ` role="img" aria-labelledby="${id}-t ${id}-d" style="max-inline-size:100%;block-size:auto;font-family:var(--font-body, system-ui);overflow:visible">` +
      `<title id="${id}-t">${esc(o.title || "Chart")}</title><desc id="${id}-d">${esc(desc)}</desc>${body}</svg>`;
  }

  // Shared by line and area: x categories, one or more numeric series.
  function xy(o, filled) {
    const fmt = o.format || fmtDefault;
    const labels = o.labels || [];
    const series = (o.series || []).map((s, i) => ({ ...s, values: (s.values || []).map(num), i }));
    const W = Math.max(240, Math.round(o.width || 640));
    const H = Math.round(o.height || Math.min(300, Math.max(180, W * 0.42)));
    const endW = Math.max(...series.map((s) => textW(s.name || "", 13)), 0) + 14;
    const all = series.flatMap((s) => s.values);
    const sc = scale(o.yMin ?? Math.min(...all, 0), o.yMax ?? Math.max(...all, 1), o.ticks || 3);
    const L = Math.round(Math.max(...sc.ticks.map((t) => textW(fmt(t), 12)), 10) + 14);
    const R = Math.round(Math.min(endW, W * 0.3)), T = 14, B = 30;
    const n = Math.max(1, labels.length - 1);
    const x = (i) => L + (i / n) * (W - L - R);
    const y = (v) => T + (1 - (v - sc.lo) / (sc.hi - sc.lo)) * (H - T - B);
    let g = "";
    for (const t of sc.ticks) {
      g += `<line x1="${L}" x2="${r1(W - R)}" y1="${r1(y(t))}" y2="${r1(y(t))}" style="stroke:${C.grid}" stroke-width="1"/>`;
      g += `<text x="${L - 8}" y="${r1(y(t) + 4)}" text-anchor="end" font-size="12" style="fill:${C.muted}">${esc(fmt(t))}</text>`;
    }
    const every = Math.max(1, Math.ceil(labels.length / Math.max(1, Math.floor((W - L - R) / 44))));
    const lastShown = Math.floor((labels.length - 1) / every) * every;
    labels.forEach((lab, i) => {
      // the last label always shows; the regular one before it yields if they'd touch
      const isLast = i === labels.length - 1;
      if (i % every && !isLast) return;
      if (!isLast && i === lastShown && i !== labels.length - 1 && x(labels.length - 1) - x(i) < 44) return;
      g += `<text x="${r1(x(i))}" y="${H - 8}" text-anchor="middle" font-size="12" style="fill:${C.muted}">${esc(lab)}</text>`;
    });
    // Emphasised series last, so it draws on top.
    const order = [...series].sort((a, b) => (a.emphasis ? 1 : 0) - (b.emphasis ? 1 : 0));
    for (const s of order) {
      const col = s.emphasis ? C.accent : PAL[(s.i % (PAL.length - 1)) + 1];
      const pts = s.values.map((v, i) => `${r1(x(i))},${r1(y(v))}`);
      if (filled && pts.length) {
        const base = r1(y(Math.max(sc.lo, 0)));
        g += `<path d="M${r1(x(0))},${base}L${pts.join("L")}L${r1(x(s.values.length - 1))},${base}Z" style="fill:${col}" fill-opacity="${s.emphasis ? 0.22 : 0.1}"/>`;
      }
      const dash = s.emphasis ? "" : DASH[(s.i % (DASH.length - 1)) + 1];
      g += `<path d="M${pts.join("L")}" fill="none" style="stroke:${col}" stroke-width="${s.emphasis ? 3 : 2}" stroke-linejoin="round" stroke-linecap="round"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`;
      if (s.values.length) g += `<circle cx="${r1(x(s.values.length - 1))}" cy="${r1(y(s.values.at(-1)))}" r="${s.emphasis ? 4 : 3}" style="fill:${col}"/>`;
    }
    // Direct labels at the line ends, nudged apart so they never overlap.
    const ends = series.filter((s) => s.values.length).map((s) => ({ s, y: y(s.values.at(-1)) })).sort((a, b) => a.y - b.y);
    for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 16) ends[i].y = ends[i - 1].y + 16;
    for (const e of ends) {
      const col = e.s.emphasis ? C.accent : C.muted;
      g += `<text x="${r1(x(e.s.values.length - 1) + 8)}" y="${r1(e.y + 4)}" font-size="13"${e.s.emphasis ? ' font-weight="600"' : ""} style="fill:${col}">${esc(e.s.name || "")}</text>`;
    }
    const zoomNote = sc.lo > 0 ? " The value axis does not start at zero." : "";
    const desc = series.map((s) => `${s.name}: ${s.values.map((v, i) => `${labels[i] ?? i + 1} ${fmt(v)}`).join(", ")}`).join(". ") + "." + zoomNote;
    return frame(o, W, H, g, desc);
  }

  const line = (o) => xy(o, false);
  const area = (o) => xy(o, true);

  // Bars: horizontal by default (category names stay readable on a phone);
  // orientation: "vertical" for a short time series. Always a zero baseline.
  function bar(o) {
    const fmt = o.format || fmtDefault;
    const rows = (o.rows || []).map((r) => ({ label: r.label, value: num(r.value) }));
    const hi = new Set([].concat(o.highlight ?? 0));
    const W = Math.max(240, Math.round(o.width || 640));
    const max = o.max ?? scale(0, Math.max(...rows.map((r) => r.value), 1), 4).hi;
    let g = "", H;
    if (o.orientation === "vertical") {
      H = Math.round(o.height || 240);
      const T = 22, B = 28, L = 8, R = 8;
      const slot = (W - L - R) / Math.max(1, rows.length);
      const bw = Math.min(56, slot * 0.66);
      const h = (v) => (v / max) * (H - T - B);
      g += `<line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}" style="stroke:${C.muted}" stroke-width="1"/>`;
      rows.forEach((r, i) => {
        const cx = L + slot * (i + 0.5), top = H - B - h(r.value);
        const col = hi.has(i) ? C.accent : C.muted;
        g += `<rect x="${r1(cx - bw / 2)}" y="${r1(top)}" width="${r1(bw)}" height="${r1(h(r.value))}" rx="3" style="fill:${col}"/>`;
        g += `<text x="${r1(cx)}" y="${r1(top - 6)}" text-anchor="middle" font-size="13"${hi.has(i) ? ' font-weight="600"' : ""} style="fill:${C.text}">${esc(fmt(r.value))}</text>`;
        g += `<text x="${r1(cx)}" y="${H - 8}" text-anchor="middle" font-size="12" style="fill:${C.muted}">${esc(r.label)}</text>`;
      });
    } else {
      // Names sit left of the bars; when the longest would take over 40% of
      // the width (a phone), each name moves above its bar instead of clipping.
      const need = Math.max(...rows.map((r) => textW(r.label)), 20) + 14;
      const above = need > W * 0.4;
      const barH = Math.round((o.rowHeight || 34) * 0.64), T = 4;
      const rowH = (o.rowHeight || 34) + (above ? 18 : 0);
      H = T + rows.length * rowH;
      const L = above ? 0 : Math.round(need);
      const R = Math.round(Math.max(...rows.map((r) => textW(fmt(r.value))), 10) + 12);
      const w = (v) => (v / max) * (W - L - R);
      g += `<line x1="${L}" x2="${L}" y1="0" y2="${H}" style="stroke:${C.muted}" stroke-width="1"/>`;
      rows.forEach((r, i) => {
        const yy = T + i * rowH + (above ? 18 : 0), ty = r1(yy + barH / 2 + 4.5), bw = w(r.value);
        const on = hi.has(i), label = fmt(r.value), inside = bw > textW(label) + 16;
        g += above
          ? `<text x="${L + 4}" y="${yy - 5}" font-size="13" style="fill:${C.text}">${esc(r.label)}</text>`
          : `<text x="${r1(L - 8)}" y="${ty}" text-anchor="end" font-size="13" style="fill:${C.text}">${esc(r.label)}</text>`;
        g += `<rect x="${L}" y="${yy}" width="${r1(Math.max(bw, 0))}" height="${barH}" rx="3" style="fill:${on ? C.accent : C.muted}"/>`;
        g += `<text x="${r1(inside ? L + bw - 8 : L + bw + 6)}" y="${ty}" text-anchor="${inside ? "end" : "start"}" font-size="13"${on ? ' font-weight="600"' : ""} style="fill:${inside ? (on ? C.onAccent : C.bg) : C.text}">${esc(label)}</text>`;
      });
    }
    const desc = rows.map((r) => `${r.label} ${fmt(r.value)}`).join(", ") + ". Bars start at zero.";
    return frame(o, W, H, g, desc);
  }

  // Part of a whole, at most ~5 parts. Every part is named with its value and
  // share in the legend (in clockwise order from 12 o'clock), so colour is
  // never the only way to tell parts apart.
  function donut(o) {
    const fmt = o.format || fmtDefault;
    const parts = (o.parts || []).map((p) => ({ label: p.label, value: Math.max(0, num(p.value)) }));
    const total = parts.reduce((a, p) => a + p.value, 0) || 1;
    const W = Math.max(240, Math.round(o.width || 520));
    const stacked = W < 420;
    const size = stacked ? Math.min(W, 220) : Math.min(240, W * 0.45);
    const r = size / 2 - 4, rin = r * 0.6;
    const cx = stacked ? W / 2 : size / 2, cy = size / 2;
    const lineH = 26;
    const H = Math.round(stacked ? size + 16 + parts.length * lineH : Math.max(size, parts.length * lineH + 8));
    let g = "", a0 = -Math.PI / 2;
    const pt = (rad, a) => `${r1(cx + rad * Math.cos(a))},${r1(cy + rad * Math.sin(a))}`;
    parts.forEach((p, i) => {
      const a1 = a0 + (p.value / total) * Math.PI * 2 * (parts.length === 1 ? 0.9999 : 1);
      const large = a1 - a0 > Math.PI ? 1 : 0;
      g += `<path d="M${pt(r, a0)}A${r1(r)},${r1(r)} 0 ${large} 1 ${pt(r, a1)}L${pt(rin, a1)}A${r1(rin)},${r1(rin)} 0 ${large} 0 ${pt(rin, a0)}Z" style="fill:${PAL[i % PAL.length]};stroke:${C.bg}" stroke-width="2"/>`;
      a0 = a1;
    });
    if (o.center) {
      g += `<text x="${r1(cx)}" y="${r1(cy + 2)}" text-anchor="middle" font-size="22" font-weight="700" style="fill:${C.text}">${esc(o.center)}</text>`;
      if (o.centerLabel) g += `<text x="${r1(cx)}" y="${r1(cy + 20)}" text-anchor="middle" font-size="12" style="fill:${C.muted}">${esc(o.centerLabel)}</text>`;
    }
    const lx = stacked ? 12 : size + 24;
    const ly = stacked ? size + 16 : Math.max(8, (H - parts.length * lineH) / 2);
    parts.forEach((p, i) => {
      const yy = ly + i * lineH, pct = Math.round((p.value / total) * 100);
      g += `<rect x="${r1(lx)}" y="${r1(yy)}" width="14" height="14" rx="3" style="fill:${PAL[i % PAL.length]}"/>`;
      g += `<text x="${r1(lx + 22)}" y="${r1(yy + 12)}" font-size="13" style="fill:${C.text}">${esc(p.label)} <tspan font-weight="600">${esc(fmt(p.value))}</tspan> <tspan style="fill:${C.muted}">(${pct}%)</tspan></text>`;
    });
    const desc = parts.map((p) => `${p.label} ${fmt(p.value)} (${Math.round((p.value / total) * 100)}%)`).join(", ") + `, of ${fmt(total)} in all.`;
    return frame(o, W, H, g, desc);
  }

  // A word-sized trend: no axes, the last point marked. Pair it with the number.
  function sparkline(o) {
    const fmt = o.format || fmtDefault;
    const v = (o.values || []).map(num);
    const W = Math.round(o.width || 120), H = Math.round(o.height || 32), P = 4;
    const lo = Math.min(...v), hi = Math.max(...v), span = hi - lo || 1;
    const x = (i) => P + (i / Math.max(1, v.length - 1)) * (W - 2 * P);
    const y = (n) => P + (1 - (n - lo) / span) * (H - 2 * P);
    const d = v.map((n, i) => `${r1(x(i))},${r1(y(n))}`).join("L");
    const g = `<path d="M${d}" fill="none" style="stroke:${C.accent}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>` +
      (v.length ? `<circle cx="${r1(x(v.length - 1))}" cy="${r1(y(v.at(-1)))}" r="3" style="fill:${C.accent}"/>` : "");
    const desc = v.length ? `From ${fmt(v[0])} to ${fmt(v.at(-1))}; low ${fmt(lo)}, high ${fmt(hi)}.` : "No data.";
    return frame({ title: "Trend", ...o }, W, H, g, desc);
  }

  // The text alternative: a real table from the same data.
  function table(o) {
    const fmt = o.format || fmtDefault;
    const cell = (c) => esc(typeof c === "number" ? fmt(c) : c);
    const head = (o.columns || []).map((c) => `<th scope="col">${esc(c)}</th>`).join("");
    const body = (o.rows || []).map((r) => `<tr>${r.map((c, i) => (i === 0 ? `<th scope="row">${cell(c)}</th>` : `<td>${cell(c)}</td>`)).join("")}</tr>`).join("");
    return `<table class="pc-table">${o.caption ? `<caption>${esc(o.caption)}</caption>` : ""}<thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
  }

  function tableFor(type, o) {
    if (type === "bar") return { columns: [o.categoryName || "Category", o.valueName || "Value"], rows: o.rows.map((r) => [r.label, r.value]) };
    if (type === "donut") return { columns: [o.categoryName || "Part", o.valueName || "Value"], rows: o.parts.map((p) => [p.label, p.value]) };
    if (type === "sparkline") return { columns: ["#", "Value"], rows: o.values.map((v, i) => [String(i + 1), v]) };
    return { columns: [o.categoryName || "", ...o.series.map((s) => s.name)], rows: o.labels.map((l, i) => [l, ...o.series.map((s) => s.values[i])]) };
  }

  // Browser helper: draw into an element at its real width (so 13px text is
  // 13px on a phone too), redraw when it resizes, and optionally add the data
  // table in a <details> after the chart. o.scale (e.g. 1.6 on a slide)
  // enlarges everything. Returns the element.
  function render(el, type, o) {
    if (typeof el === "string") el = document.querySelector(el);
    const fns = { line, area, bar, donut, sparkline };
    if (!el || !fns[type]) throw new Error(`PL4MChart.render: no element or unknown type "${type}"`);
    const id = o.id || `pc${++uid}`;
    let last = -1;
    const draw = () => {
      // scale > 1 draws on a narrower canvas and stretches it: bigger text (decks).
      const width = o.width || Math.round(el.clientWidth / (o.scale || 1)) || 640;
      if (width === last) return;
      last = width;
      let html = fns[type]({ ...o, id, width });
      if (o.table) {
        const t = table({ caption: o.tableCaption || o.title, format: o.format, ...tableFor(type, o) });
        html += `<details class="pc-data"><summary>${esc(o.tableLabel || "Show the data")}</summary>${t}</details>`;
      }
      el.innerHTML = html;
      if (o.scale) el.querySelector("svg").style.inlineSize = "100%";
    };
    draw();
    if (!o.width && typeof ResizeObserver === "function") {
      let raf = 0;
      new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); }).observe(el);
    }
    return el;
  }

  globalThis.PL4MChart = { VERSION, line, area, bar, donut, sparkline, table, render };
})();
/* end pl4m-chart */
