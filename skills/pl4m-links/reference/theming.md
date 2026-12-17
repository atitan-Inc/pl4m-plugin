# Theming

Everything visual is in `theme`, plus a page-level `layout`.

```json
"layout": "centered",
"theme": {
  "colors": { "background": "#1e1035", "surface": "#2a1748", "text": "#ffffff", "muted": "#e9d5ff",
              "accent": "#f9a8d4", "accentText": "#1e1035", "border": "#4c2a7a" },
  "background": { "type": "gradient", "from": "#2e1065", "to": "#5b123f", "angle": 160 },
  "font": { "body": "DM Sans", "heading": "Space Grotesk", "google": true },
  "buttons": { "style": "glass", "radius": "pill", "align": "center" },
  "width": "narrow"
}
```

## Colours

Seven tokens, all `#rrggbb`. `surface` is cards and soft buttons, `muted` is
secondary text, `accent` is filled buttons, chips, focus rings and pins,
`accentText` is text on accent. The build checks, and warns below 4.5:1:
text and muted on the background (both gradient ends, or the overlay for
image/video), accentText on accent, and text on surface. Fix the colour, don't
ignore the warning. For a dark theme pick a light `muted` (e.g. `#a3b1c6` on
`#0b1120`), not a mid-grey.

## Backgrounds

| `type` | fields |
|---|---|
| `solid` | uses `colors.background` |
| `gradient` | `from`, `to`, `angle` (deg, default 160) |
| `image` | `src`, `overlay` (a colour), `overlayOpacity` (default 0.6) |
| `video` | `src` (https mp4/webm: muted, looped, inline), `poster`, `overlay`, `overlayOpacity` |

Text over a photo or video is only legible behind a scrim: always set
`overlay` (usually the background colour) at 0.6 or more. Contrast is checked
against the overlay colour. Keep background video short and small: every
visitor downloads it, on mobile data too.

## Fonts

`font.body` / `font.heading` are family names. With `"google": true` they're
loaded from Google Fonts (pl4m's CSP allows `fonts.googleapis.com` and
`fonts.gstatic.com`), weights 400–700. Without it they're treated as installed
fonts with a system-ui fallback. Two families at most.

## Buttons

`style`: `filled` (accent), `outline` (text-coloured border, inverts on hover),
`soft` (surface), `shadow` (hard offset shadow), `glass` (translucent blur, made
for gradient/image backgrounds). `radius`: `square` · `rounded` · `pill`.
`align`: `center` (classic link-in-bio) or `left` (reads better with
descriptions and in `split` layout).

## Layout

- `centered`: one column (`width`: narrow 36rem · regular 46rem · wide 68rem).
  Use `wide` with grid sections.
- `split`: on screens ≥960px the profile is a sticky hero on the left and the
  sections scroll on the right. Phones stack. Good for a business.

Sections choose `list` / `grid` / `cards` (blocks.md).

## Custom CSS, JS and head

It's a real page, so when the user wants something the schema doesn't offer:

```json
"custom": {
  "css": ".btn-label { letter-spacing: .02em } .profile h1 { font-size: 2.4rem }",
  "js": "console.log('hi')",
  "head": "<meta name=\"author\" content=\"…\">"
}
```
`css` is appended after the built-in styles (target the classes you see in
the built HTML: `.btn`, `.card`, `.profile`, `.blocks.grid`, …). `js` runs
after the page's own script. `head` is raw HTML in `<head>`. They're inserted
verbatim and the build doesn't check them. Keep secrets out, and remember the
CSP: no third-party iframes, no requests to other origins, scripts only
inline or from the CDNs pl4m allows.
