# Click counting, and what storage can't do here

pl4m pages can save data through artifact storage (`claude.use("db")`). This
page uses it for one thing, **per-link click counts**, and deliberately not
for email capture. Explain both to the user before you turn anything on.

## Turning click counts on

```json
"analytics": { "clicks": true }
```

The build then adds a small script. On each click of anything with an `id`
(links, embeds, products, booking/tip/subscribe rows, the map button) it
increments `clicks/<id>` in the page's **shared** store. A **Link stats**
button appears in the footer whenever the store is reachable (on the one link,
even before visitors may write), and pressing it
shows a count badge on each link. Publishing such a page returns the
`ARTIFACT_STORAGE` warning. That's expected.

Tell the user all four of these:

1. **Counts are only collected through the page's one link**
   (`https://app.pl4m.com/a/<code>`). On a **site path**
   (`handle.pl4m.site/…`) or a custom domain, storage isn't available yet,
   `claude.use("db")` returns `null`, and the page simply doesn't count. No
   error, no broken buttons. So if the page is mounted, visits through the site
   aren't counted.
2. **The owner must allow visitors to write.** In the app's Share dialog,
   **Saved data** starts at *editors* (on Free: only the owner). For counts from
   the public, set it to *anyone with the link* **and** set general access to
   *Anyone with the link*. There's no tool for either; the user does it. Until
   then, nothing is counted, and nothing tells the visitor: the **Link stats**
   button still appears (readers may read the store), but every count stays
   empty. Verified on a local stack: four visitor clicks at the default level
   stored nothing, and the same clicks after widening stored `3` and `1`.
3. **Counts are public to anyone who can open the page.** Shared data is
   readable by every reader, and the Link stats button only shows what any
   reader could read. Fine for click totals, not for anything sensitive.
4. **They're approximate.** Two visitors clicking in the same instant can
   collapse into one increment (there's no atomic increment or lock yet), and
   signed-out writes are rate-limited per address and per page. Use the counts to
   compare links, not to bill anyone.

If any of that is a problem, leave `analytics` off. Nothing else changes, and
the page then makes no storage calls at all.

## Why there's no email-capture block

A "join my list" form that stores addresses in the page would put every
subscriber's email in the **shared** store, readable by anyone who can open the
page. The alternative, per-viewer storage, is private to each visitor and
**not readable by the owner**, so the owner could never export the list.
Per-document access rules, which would make this safe, are not built yet.
Until they are:

- use a `subscribe` block linking to the user's newsletter provider (Substack,
  Buttondown, Beehiiv, ConvertKit, a Google Form), or
- a `contact` block (opens the visitor's mail app; nothing stored).

Collected-email capture is **coming soon**, pending storage rules. Don't build a
workaround in `custom.js`: posting to a third-party endpoint is blocked by the
page's CSP (`connect-src` is the page's origin plus a few script CDNs;
`form-action 'none'`), and storing it in the
shared store leaks it.
