# Blocks

A page is `profile` + optional `socials` + `sections[]`, and each section holds
`blocks[]`. `links.schema.json` is the authority; this is the readable
catalogue. Every block may carry `schedule: { "start", "end" }` (ISO dates or
date-times; either end optional). The block is shown only in that window,
checked in the visitor's browser. A block whose window has already closed is
left out at build time.

Sections: `{ "heading"?, "layout": "list" | "grid" | "cards", "columns"?: 2-4, "schedule"?, "blocks": [...] }`.
`list` is the classic stack of buttons. `grid` puts two columns on phones and
`columns` on wide screens (text-like blocks span the full row). `cards` is one
column on phones and `columns` on wide screens.

## link: the button

```json
{ "type": "link", "id": "podcast", "label": "My podcast", "url": "https://example.com/pod",
  "description": "New episode every Tuesday", "icon": "mic", "pinned": true }
```
`icon` is one of: link globe mail phone calendar cart music video mic book pen
camera heart star coffee gift map-pin briefcase code download ticket chat.
`thumbnail: {src, alt}` replaces the icon with a small image. `pinned: true`
lifts it above every section and highlights it. `highlight: true` adds an
accent ring and a slow pulse (no pulse when the visitor prefers reduced motion).

## text

```json
{ "type": "text", "title": "About", "text": "Two lines.\n\nA **second** paragraph with a [link](https://example.com).", "align": "center" }
```
Rich text everywhere: blank line = paragraph, `**bold**`, `*italic*`,
`[label](https://…)`. Raw HTML is escaped. Use `custom` (theming.md) for that.

## image / gallery

```json
{ "type": "image", "id": "cover", "image": { "src": "https://…/cover.jpg", "alt": "Album cover: …" }, "caption": "Out now", "url": "https://…" }
{ "type": "gallery", "title": "Recent work", "columns": 3, "images": [ { "src": "https://…/1.jpg", "alt": "…", "url": "https://…", "caption": "…" } ] }
```
In a `grid` section, `image` blocks with captions make a portfolio grid
(see the portfolio template).

## embed: video/music card

```json
{ "type": "embed", "id": "video", "provider": "youtube", "url": "https://www.youtube.com/watch?v=…", "title": "Official video" }
```
Providers: youtube vimeo spotify soundcloud apple-music apple-podcasts twitch
other. It renders as a card that opens on the provider's site. pl4m's CSP
blocks third-party iframes, so there's no inline player. A YouTube URL gets its
thumbnail automatically. For others, pass `thumbnail` or get a compact row.

## product

```json
{ "type": "product", "id": "tee", "title": "Tour tee", "price": 30, "currency": "USD",
  "image": { "src": "https://…", "alt": "…" }, "url": "https://shop.example.com/tee", "cta": "Buy", "badge": "New" }
```
The page links to checkout (Shopify, Gumroad, a Stripe Payment Link); it
doesn't take payment itself.

## booking · tip · subscribe

```json
{ "type": "booking", "id": "call", "label": "Book a call", "description": "20 minutes, free", "url": "https://cal.com/…" }
{ "type": "tip", "id": "tip", "label": "Buy me a coffee", "url": "https://ko-fi.com/…" }
{ "type": "subscribe", "id": "news", "title": "Newsletter", "description": "Monthly", "url": "https://….substack.com" }
```
Feature rows with an icon and a call-to-action chip. `subscribe` points at the
user's existing sign-up page. See storage.md for why the page doesn't collect
emails itself.

## contact

```json
{ "type": "contact", "id": "contact", "email": "hello@example.com", "subject": "Hello from your page" }
```
Name + message, then **Write the email** opens the visitor's mail app with it
filled in. Nothing is stored or sent by the page. It always shows a plain
`mailto:` link too.

## faq

```json
{ "type": "faq", "title": "FAQ", "items": [ { "q": "Do you ship abroad?", "a": "Yes, to the EU and UK." } ] }
```
Native `<details>`: works without JS, keyboard-accessible.

## countdown

```json
{ "type": "countdown", "id": "launch", "label": "Pre-sale opens in", "to": "2027-03-01T17:00:00Z", "ended": "Pre-sale is open", "url": "https://…" }
```
Use a date-time **with an offset** (`Z` or `+01:00`). Without one, it's the
visitor's local time.

## post: latest post from a feed

```sh
node scripts/latest-post.mjs https://example.com/feed.xml --id latest-post
```
prints a ready `post` block (title, url, date, excerpt, feed). Paste it into a
section. The page can't fetch feeds itself, so refreshing means re-running this,
rebuilding and republishing.

## hours · map

```json
{ "type": "hours", "rows": [ { "days": "Tue – Fri", "hours": "7:00 – 15:00" }, { "days": "Mon", "hours": "Closed" } ], "note": "Holiday hours: …" }
{ "type": "map", "id": "directions", "address": "1234 N Example St\nMaple Hollow, OR", "query": "Tumblefern Bakery Maple Hollow" }
```
`map` is an address card with Google Maps and Apple Maps buttons (no embedded
map, for the CSP reason above). Add `image` for a storefront photo.

## Profile and socials

```json
"profile": { "name": "…", "tagline": "…", "bio": "rich text", "location": "…", "avatar": { "src": "…", "alt": "…" } },
"socials": [ { "network": "instagram", "url": "https://instagram.com/…" } ],
"socialsPosition": "top"
```
Networks: instagram tiktok youtube x threads bluesky mastodon facebook linkedin
github twitch discord spotify soundcloud substack pinterest snapchat whatsapp
telegram email phone website. Icons are simple drawn glyphs (not brand logos)
and each carries the network's name as its accessible label.

## page (SEO and sharing)

```json
"page": { "title": "…", "description": "…", "lang": "en", "url": "https://handle.pl4m.site/",
          "image": "https://…/og.png", "favicon": "🎧", "noindex": false }
```
`title`/`description` become `<title>`, meta description and Open Graph/Twitter
tags. `image` (1200×630, absolute https) is the link preview. Set `url` after
mounting so `canonical` and `og:url` point at the public address. `favicon`
can be an emoji.
