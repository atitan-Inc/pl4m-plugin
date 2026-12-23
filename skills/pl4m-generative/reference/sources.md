# Sources for the algorithms in pl4m-generative

Everything in `assets/gen.js` and the example is reimplemented from these;
no code was copied.

| technique | where it's used | source |
|---|---|---|
| **mulberry32** seeded PRNG | `PL4MGen.rng` | Tommy Ettinger's mulberry32, as collected and tested in bryc, *PRNGs.md* (https://github.com/bryc/code/blob/master/jshash/PRNGs.md). The same function is in `pl4m-drawing`'s recipes. |
| **2D simplex noise** | `PL4MGen.simplex2` | Stefan Gustavson, *Simplex noise demystified* (2005), the skew/unskew constants F2 = ½(√3 − 1), G2 = (3 − √3)/6, three corner contributions with (0.5 − r²)⁴ falloff, scaled by 70 (paper: https://cgvr.cs.uni-bremen.de/teaching/cg_literatur/simplexnoise.pdf; Gustavson's code: https://github.com/stegu/perlin-noise). The noise idea itself: Ken Perlin (https://mrl.cs.nyu.edu/~perlin/noise/). The permutation is shuffled by the seeded PRNG (Fisher–Yates) instead of Perlin's fixed table, which is what makes the noise seedable. |
| **flow fields** | the Canvas piece | Tyler Hobbs, *Flow Fields* (https://tylerxhobbs.com/words/flow-fields): an angle per point from noise, curves that take short steps along it, many curves with varied length, width and colour. |
| **Truchet tiles** | the pattern piece | Sébastien Truchet (1704); the quarter-circle variant popularised by Cyril Stanley Smith (1987). Overview: https://en.wikipedia.org/wiki/Truchet_tiles |
| **soft mesh** | the gradient piece | Not a true mesh gradient: overlapping circles under one SVG `feGaussianBlur`, clipped to the frame. Plain SVG 1.1 filters, no library. |
| **export** | the buttons | MDN, *HTMLCanvasElement.toBlob()* (https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/toBlob) and *XMLSerializer* (https://developer.mozilla.org/en-US/docs/Web/API/XMLSerializer); a Blob URL on an `<a download>`. |
| **reduced motion** | progressive drawing | MDN, *prefers-reduced-motion* (https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion). |
