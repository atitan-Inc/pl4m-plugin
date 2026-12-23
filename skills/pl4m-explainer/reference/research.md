# Research notes: the patterns pl4m-explainer uses, and their sources

Every behaviour in the example is a documented pattern. If you change one,
re-read its source first.

## Reveal on scroll: Intersection Observer

- **Source**: MDN, *Intersection Observer API*
  (https://developer.mozilla.org/en-US/docs/Web/API/Intersection_Observer_API).
  An observer reports when a target crosses a threshold of the viewport
  (`threshold`, `rootMargin`), off the main scroll path, so no scroll
  listener is needed. `unobserve()` after the first intersection makes each
  reveal happen once.
- **Used**: `new IntersectionObserver(cb, { rootMargin: "0px 0px -15% 0px",
  threshold: 0.15 })`, `entry.isIntersecting`, `observer.unobserve(target)`.
- **Fallback**: the reveal class is only added when `"IntersectionObserver"
  in window`; otherwise the page is static and complete.

## Why not CSS scroll-driven animations

- **Source**: MDN, *CSS scroll-driven animations*
  (https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_scroll-driven_animations).
  `animation-timeline: view()` ties an animation's progress to an
  element's position in the scrollport.
- **Not used**: an explainer needs a one-time reveal, not an effect that
  plays backwards as you scroll up, and browser support is still uneven
  (check MDN's compatibility table before using it). If you add one, wrap
  it in `@supports (animation-timeline: view())` and keep the content
  visible without it.

## Reduced motion

- **Sources**: MDN, *prefers-reduced-motion*
  (https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion);
  web.dev, *prefers-reduced-motion: Sometimes less movement is more*
  (https://web.dev/articles/prefers-reduced-motion); W3C, *Understanding
  SC 2.3.3 Animation from Interactions*
  (https://www.w3.org/WAI/WCAG21/Understanding/animation-from-interactions.html).
- **Used**: `matchMedia("(prefers-reduced-motion: reduce)")` decides whether
  to enable reveals at all; a CSS `@media (prefers-reduced-motion: reduce)`
  block forces everything visible and untransitioned as a second guard.
  `pl4m-style`'s base.css also zeroes `--dur-*` and transition durations.

## Drawing the arrows in

- **Source**: MDN, *pathLength*
  (https://developer.mozilla.org/en-US/docs/Web/SVG/Attribute/pathLength).
  Setting `pathLength="1"` lets `stroke-dasharray: 1; stroke-dashoffset: 1`
  hide any path regardless of its real length; transitioning the offset to
  0 draws it.
- **rough.js**: `rough.svg(svg).line(x1, y1, x2, y2, { seed, roughness,
  stroke, strokeWidth })` returns an SVG group of paths
  (https://github.com/rough-stuff/rough/wiki). Seeded so reloads match.
- **perfect-freehand**: `getStroke(points, { size, thinning, smoothing,
  streamline, simulatePressure })` returns an outline polygon to fill
  (https://github.com/steveruizok/perfect-freehand).

## Watercolor

- The `#wc` filter and the layered-wash idea are `pl4m-drawing`'s recipes
  1 and 2 ([recipes.md](../../pl4m-drawing/reference/recipes.md)), after
  Tyler Hobbs, *A Guide to Simulating Watercolor Paint with Generative
  Art* (https://tylerxhobbs.com/words/a-guide-to-simulating-watercolor-paint-with-generative-art).

## No scroll hijacking

Nothing in the page listens to `scroll`, `wheel` or `touchmove`, sets
`scroll-behavior`, or pins content. The browser's own scrolling, keyboard
paging and find-in-page all work unchanged.
