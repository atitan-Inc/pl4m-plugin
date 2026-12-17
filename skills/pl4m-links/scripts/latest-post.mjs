#!/usr/bin/env node
// Print the newest item of an RSS or Atom feed as a links.json `post` block.
//
//   node latest-post.mjs https://example.com/feed.xml [--id latest-post] [--label "Latest post"]
//
// The page itself cannot fetch a feed (pl4m's CSP `connect-src` allows only
// the page's own origin and a few script CDNs),
// so the post is captured here, at build time, and refreshed by running this
// again and republishing. No dependencies; a regex reader that handles the
// common RSS 2.0 and Atom shapes. Check what it prints before you use it.

const args = process.argv.slice(2);
const feed = args.find((a) => /^https?:\/\//.test(a));
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
if (!feed) {
  console.error("usage: node latest-post.mjs <feed-url> [--id latest-post] [--label 'Latest post']");
  process.exit(2);
}

const res = await fetch(feed, { headers: { accept: "application/rss+xml, application/atom+xml, application/xml, text/xml" } });
if (!res.ok) {
  console.error(`error: ${feed} answered ${res.status}`);
  process.exit(1);
}
const xml = await res.text();

const decode = (s) =>
  s
    .replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, "$1")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, "&");
const text = (s) => decode((s ?? "").trim()).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const tag = (block, name) => block.match(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`, "i"))?.[1];

const item = xml.match(/<item\b[\s\S]*?<\/item>/i)?.[0] ?? xml.match(/<entry\b[\s\S]*?<\/entry>/i)?.[0];
if (!item) {
  console.error("error: no <item> or <entry> found; is this a feed?");
  process.exit(1);
}
const atomLink = item.match(/<link\b[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["']/i)?.[1] ?? item.match(/<link\b[^>]*href=["']([^"']+)["']/i)?.[1];
const url = text(tag(item, "link")) || atomLink;
const rawDate = text(tag(item, "pubDate") ?? tag(item, "published") ?? tag(item, "updated") ?? tag(item, "dc:date"));
const parsed = rawDate ? new Date(rawDate) : null;
let excerpt = text(tag(item, "description") ?? tag(item, "summary") ?? tag(item, "content"));
if (excerpt.length > 240) excerpt = `${excerpt.slice(0, 237).replace(/\s+\S*$/, "")}…`;

const block = {
  type: "post",
  id: opt("--id", "latest-post"),
  label: opt("--label", "Latest post"),
  title: text(tag(item, "title")).slice(0, 200),
  url,
  ...(parsed && !isNaN(parsed) ? { date: parsed.toISOString().slice(0, 10) } : {}),
  ...(excerpt ? { excerpt } : {}),
  feed,
};
if (!block.title || !/^https?:\/\//.test(block.url ?? "")) {
  console.error(`error: could not read a title and an http(s) link from the newest item: ${JSON.stringify(block)}`);
  process.exit(1);
}
console.log(JSON.stringify(block, null, 2));
