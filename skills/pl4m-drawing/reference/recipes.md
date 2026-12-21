# Drawing recipes

Copy-paste building blocks. Every snippet here is live in
`../templates/example-drawing.html` (built from `example-drawing.src.html`),
rendered under pl4m's CSP and screenshot-checked — if you change a recipe,
re-render and look. Shared helper, used by all of them:

```js
// mulberry32: a tiny seeded RNG, so the art is identical on every load.
const rng = (seed) => () => {
  seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const gaussian = (R) => { let u = 0; for (let i = 0; i < 6; i++) u += R(); return u - 3; };
```

## 1. The watercolor filter (zero JS)

One `<filter>` in `<defs>`, reused by every shape. Three stages: turbulence
displaces the silhouette (wobbled, torn edge), high-frequency grain is
masked into the body (paper speckle), and an eroded copy subtracted from
the whole leaves a darker pooled rim.

```html
<filter id="wc" x="-30%" y="-30%" width="160%" height="160%">
  <feTurbulence type="fractalNoise" baseFrequency="0.015 0.02" numOctaves="3" seed="7" result="warp"/>
  <feDisplacementMap in="SourceGraphic" in2="warp" scale="26" result="wobble"/>
  <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="11" result="grain"/>
  <feColorMatrix in="grain" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.4 1.25" result="gmask"/>
  <feComposite in="wobble" in2="gmask" operator="in" result="speckled"/>
  <feMorphology in="wobble" operator="erode" radius="3" result="inner"/>
  <feComposite in="wobble" in2="inner" operator="out" result="rim"/>
  <feMerge><feMergeNode in="speckled"/><feMergeNode in="rim"/></feMerge>
</filter>
```

Apply to plain shapes, **two offset copies per pigment** for believable
density, all inside a multiply group:

```html
<g style="mix-blend-mode:multiply">
  <ellipse cx="230" cy="130" rx="150" ry="85" fill="#3b5ba9" fill-opacity=".42" filter="url(#wc)"/>
  <ellipse cx="218" cy="138" rx="118" ry="64" fill="#3b5ba9" fill-opacity=".22" filter="url(#wc)" style="mix-blend-mode:multiply"/>
</g>
```

Tuning: `scale` 18–30 (how torn the edge is), body speckle via the
`-1.4 1.25` pair (more negative = sparser grain), `radius` 2–4 for the rim.
Different `seed` per pigment. The filter region margins are not optional —
without them the displacement clips to a hard rectangle.

## 2. The layered wash (Tyler Hobbs' method, reimplemented)

Recursive midpoint displacement on a polygon; stack ~40 re-deformed copies
at ~3% opacity. The overlap statistics make the soft edge and dense body.

```js
const R = rng(42);
const deform = (pts, depth, sd) => {
  if (!depth) return pts;
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    out.push(a, [(a[0]+b[0])/2 + gaussian(R)*sd, (a[1]+b[1])/2 + gaussian(R)*sd]);
  }
  return deform(out, depth - 1, sd * 0.55);
};
const base = [];                       // a rough oval to start from
for (let i = 0; i < 10; i++) {
  const a = (i / 10) * 2 * Math.PI;
  base.push([320 + Math.cos(a) * 200, 120 + Math.sin(a) * 65]);
}
const anchor = deform(base, 4, 18);    // the wash's overall character
let html = "";
for (let l = 0; l < 40; l++) {
  const q = deform(anchor, 2, 7);      // each layer re-deformed from it
  html += `<polygon points="${q.map(v => v[0].toFixed(1)+","+v[1].toFixed(1)).join(" ")}" fill="#c1403d" fill-opacity=".03"/>`;
}
svg.innerHTML = `<g filter="url(#wc)" opacity=".9" style="mix-blend-mode:multiply">${html}</g>`;
```

Tuning: anchor `sd` 14–22 (silhouette drama), layer `sd` 5–9 (edge
softness), 30–60 layers. Wrap in the §1 filter at low strength for grain.

## 3. rough.js (vendored: `assets/vendor/rough-4.6.6.min.js`, MIT, 28 KB)

Inline the file in a `<script>`; it defines the `rough` global.

```js
const rc = rough.svg(svg);
const add = (n) => svg.appendChild(n);
const S = { stroke: "#2b2a33", strokeWidth: 1.6, roughness: 1.3 };
add(rc.rectangle(50, 60, 180, 90, { ...S, seed: 3, fill: "#d9a441", fillStyle: "hachure", fillWeight: 1.2, hachureGap: 7 }));
add(rc.line(240, 105, 370, 105, { ...S, seed: 5 }));         // arrow shaft
add(rc.line(370, 105, 352, 94,  { ...S, seed: 6 }));          // arrowhead,
add(rc.line(370, 105, 352, 116, { ...S, seed: 7 }));          // two rough lines
add(rc.circle(470, 105, 110, { ...S, seed: 9, fill: "#3b5ba9", fillStyle: "cross-hatch", hachureGap: 8 }));
```

Fill styles worth using: `hachure`, `cross-hatch`, `zigzag`, `dots`,
`solid`. Always pass `seed`; keep labels as `<text>` appended after the
shapes. Also good for sketchy chart bars and for an underline/ellipse
around HTML text (position an absolute SVG behind the element).

## 4. perfect-freehand (vendored: `assets/vendor/perfect-freehand-1.2.2.min.js`, MIT, 4 KB)

Defines `window.PerfectFreehand`. Feed points `[x, y, pressure]`, get an
outline polygon; fill it, no stroke.

```js
const { getStroke } = window.PerfectFreehand;
const R = rng(7);
const jitter = (pts) => pts.map(([x, y, p]) => [x + gaussian(R)*1.2, y + gaussian(R)*1.2, p]);
const draw = (pts, opts) => {
  const o = getStroke(jitter(pts), { size: 10, thinning: 0.65, smoothing: 0.6, streamline: 0.4, simulatePressure: false, ...opts });
  return `<path d="M${o.map(p => p[0].toFixed(1)+","+p[1].toFixed(1)).join("L")}Z" fill="#2b2a33"/>`;
};
const t = (n) => Array.from({ length: n }, (_, i) => i / (n - 1));
// tapered swash: pressure rises and falls
const swash = t(44).map(u => [35 + u*290, 78 - Math.sin(u*Math.PI)*42 + u*14, 0.15 + Math.sin(u*Math.PI)*0.85]);
// hand-circled annotation: one near-closed elliptical motion
const ring = t(52).map(u => {
  const a = -0.4 + u * 2.05 * Math.PI, w = 1 + gaussian(R) * 0.015;
  return [455 + Math.cos(a)*92*w, 78 + Math.sin(a)*42*w, 0.3 + 0.7*Math.sin(u*Math.PI)];
});
svg.innerHTML = draw(swash, { size: 12, thinning: 0.75 }) + draw(ring, { size: 7, thinning: 0.55 });
```

The pressure curve is the whole game: constant pressure looks extruded.
Overshoot the ring past 2π (`2.05π`) so the ends cross like a real circled
word.

## 5. Squiggle ("boiling line") animation

Three copies of a displacement filter, same parameters, different seeds;
cycle them with steps. Respect reduced motion.

```html
<filter id="sq1"><feTurbulence type="fractalNoise" baseFrequency="0.04" seed="1" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="4"/></filter>
<!-- #sq2 seed="2", #sq3 seed="3" -->
<style>
  .boil { animation: boil 0.6s steps(1) infinite; }
  @keyframes boil { 0% { filter: url(#sq1); } 33% { filter: url(#sq2); } 66% { filter: url(#sq3); } }
  @media (prefers-reduced-motion: reduce) { .boil { animation: none; filter: url(#sq1); } }
</style>
```

## Paper and fonts

```html
<link href="https://fonts.googleapis.com/css2?family=Caveat:wght@600&family=Patrick+Hand&display=swap" rel="stylesheet">
<style id="pl4m-user">@layer pl4m-user { :root {
  --color-bg: #f7f1e5; --color-text: #2b2a33; --color-muted: #5c5a52;
  --font-heading: "Caveat", cursive; --font-body: "Patrick Hand", "Comic Sans MS", cursive;
}}</style>
```

Both font hosts are in pl4m's CSP allowlist; the `cursive` fallback keeps
the page sound if fonts don't load. Draw panels on near-white
(`#fffdf8`) cards so pigment edges read against the warm page.
