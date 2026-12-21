---
name: pl4m-page
description: Build a single-page website as one self-contained HTML file for Platform (pl4m) - a landing page, a personal/about-me page, an event or invite page, an announcement or coming-soon page, or a standalone blog post. Use when the user wants to make a website, a page, a one-page site, a landing page, an event page, an invite, or a post to publish on pl4m, and no more specific skill fits (links page → pl4m-links, slides → pl4m-deck, diagrams → pl4m-diagram).
---

# Single pages with pl4m

One `index.html`: `pl4m-style` base + a theme + a `pl4m-user` block,
then semantic HTML built from the primitives. Read `pl4m-style` first
(plan step, tokens, themes, both checklists) — this skill only adds the
per-page-type recipes. `templates/example-event.html` (built from
`example-event.src.html`) is a rendered, screenshot-checked example: an
event page in the studio theme showing the skeleton, the `.ics` trick and
the no-forms RSVP pattern.

Interview briefly before building (≤ 4 questions, then draft — never
block): purpose and audience; the content they actually have (ask for real
copy, links, image URLs — **never invent names, prices, dates or bios**;
leave a section out rather than fake it); the vibe (theme pick or their
words); where it will live (one link, or a site path — relative links from
the first draft, per the `pl4m` skill).

## Page recipes (sections in order; one `h1`; one primary CTA per page)

- **Landing / product**: header (name + one nav row, if any) → hero
  (`section.section` with headline ≤ 12 words, one supporting line, the
  primary `.button`) → how-it-works or features (`.switcher` or `.grid`
  of 2–3 `.card`s — vary layouts between sections, never the same card
  grid twice) → proof (a quote, a number, a screenshot `.frame`) → final
  CTA (repeat the hero's, once) → footer. One goal, one accent.
- **Personal / about-me**: hero with name, what they do, where (short) →
  a `.sidebar` with photo (`.frame`, real `alt`) beside a paragraph bio →
  current work or selected projects (`.stack` of entries, not a grid of
  identical cards) → contact: `mailto:`, and links to profiles they name.
- **Event / invite** (the example): date first (`<time datetime="…">`,
  with the timezone in words), `h1`, what-it-is line, then the two
  actions: RSVP and **Add to calendar** — a `data:text/calendar` link
  with the `download` attribute (top-level `data:` navigation is blocked;
  `download` works; see the example's encoding). Then logistics
  (`.sidebar`): where (address + a **map link that opens the map site** —
  no embed, `frame-src 'self'`), when, accessibility notes. Dates in
  UTC inside the `.ics`, local time on the page.
- **Announcement / coming-soon**: a `.cover` with `.cover-main` holding
  the one statement, a `<time>` if there's a date, and at most one link.
  Nothing else.
- **Blog post**: `.center > article.prose.stack`: `h1`, byline +
  `<time>`, the prose (base.css already styles `blockquote`, `pre`,
  `table`, `figure`), related links at the end. Theme `paper`.

## What pl4m pages cannot do (say it, don't fake it)

- **No forms.** `form-action 'none'`: nothing can submit. RSVP, contact,
  waitlist and signup are `mailto:` links or a link to the user's external
  form/booking/newsletter service. Say the limitation out loud when the
  user asks for a form.
- **No third-party embeds** (`frame-src 'self'`): YouTube, Maps, Spotify
  become rich links that open on their own site.
- **No external fetches** at view time; images from any https host are
  fine. Capture feed/API content at build time instead.
- **No "visitors submit, only I read" storage** — the `pl4m` skill §5 has
  the rules.

Publish private, show the one link, mount only via the `pl4m` skill's
plan-and-ask flow. Before handing over, run both `pl4m-style` checklists
and render a screenshot at desktop and phone widths (in this repo:
`node tools/build-examples.mjs && node tools/render-examples.mjs <name>`).
