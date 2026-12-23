/*! pl4m-generative gen.js 0.5.0 | seeded randomness, 2D simplex noise and export helpers, zero dependencies.
   Inline verbatim in a <script>. Exposes globalThis.PL4MGen = { rng, hashSeed, simplex2, exportSvg, exportCanvas, svgToPng, readSeed, writeSeed }.
   Sources: mulberry32 (Tommy Ettinger, public domain; see bryc/code PRNGs.md);
   2D simplex noise after Stefan Gustavson, "Simplex noise demystified" (2005), reimplemented. */
(() => {
  "use strict";

  // mulberry32: 32-bit state, fast, good enough for art. Same seed, same sequence.
  const rng = (seed) => () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // A per-piece seed from the page seed and a name, so pieces differ but all follow the one seed.
  const hashSeed = (seed, name) => {
    let h = (seed | 0) ^ 0x9e3779b9;
    for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 0x01000193);
    return h >>> 0;
  };

  // 2D simplex noise (Gustavson 2005): skew to a triangular grid, sum three
  // corner contributions. Permutation shuffled by the seeded rng. Output ~[-1, 1].
  function simplex2(random) {
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
    const perm = new Uint8Array(512);
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
    const G = [[1, 1], [-1, 1], [1, -1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]];
    const F2 = 0.5 * (Math.sqrt(3) - 1), G2 = (3 - Math.sqrt(3)) / 6;
    const corner = (h, x, y) => {
      let t = 0.5 - x * x - y * y;
      if (t < 0) return 0;
      t *= t;
      const g = G[h & 7];
      return t * t * (g[0] * x + g[1] * y);
    };
    return (xin, yin) => {
      const s = (xin + yin) * F2;
      const i = Math.floor(xin + s), j = Math.floor(yin + s);
      const t = (i + j) * G2;
      const x0 = xin - (i - t), y0 = yin - (j - t);
      const i1 = x0 > y0 ? 1 : 0, j1 = 1 - i1;
      const x1 = x0 - i1 + G2, y1 = y0 - j1 + G2;
      const x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2;
      const ii = i & 255, jj = j & 255;
      return 70 * (corner(perm[ii + perm[jj]], x0, y0) +
        corner(perm[ii + i1 + perm[jj + j1]], x1, y1) +
        corner(perm[ii + 1 + perm[jj + 1]], x2, y2));
    };
  }

  // Seed lives in the URL hash (#seed=1234) so a link reproduces the art.
  const readSeed = (fallback) => {
    const m = /(?:^|[#&])seed=(\d{1,10})/.exec(location.hash);
    return m ? Number(m[1]) >>> 0 : fallback;
  };
  const writeSeed = (seed) => { location.hash = `seed=${seed >>> 0}`; };

  // Downloads: a Blob URL on an <a download>, revoked afterwards. No network.
  const save = (blob, filename) => {
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement("a"), { href: url, download: filename });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const svgText = (svg) => {
    const clone = svg.cloneNode(true);
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    return '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(clone);
  };
  const exportSvg = (svg, filename) => save(new Blob([svgText(svg)], { type: "image/svg+xml" }), filename);
  const exportCanvas = (canvas, filename) => canvas.toBlob((b) => save(b, filename), "image/png");
  // SVG -> PNG: draw the serialised SVG into a canvas at `scale`, then save.
  const svgToPng = (svg, filename, scale = 2) => {
    const vb = svg.viewBox.baseVal;
    const img = new Image();
    const url = URL.createObjectURL(new Blob([svgText(svg)], { type: "image/svg+xml" }));
    img.onload = () => {
      const c = Object.assign(document.createElement("canvas"), { width: vb.width * scale, height: vb.height * scale });
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      exportCanvas(c, filename);
    };
    img.src = url;
  };

  globalThis.PL4MGen = { rng, hashSeed, simplex2, readSeed, writeSeed, exportSvg, exportCanvas, svgToPng, svgText };
})();
/* end pl4m-generative gen.js */
