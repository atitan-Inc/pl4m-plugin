#!/usr/bin/env node
// Build a pl4m link page: links.json -> one self-contained index.html.
//
//   node build.mjs links.json                 # writes index.html next to it
//   node build.mjs links.json -o page.html    # somewhere else
//   node build.mjs links.json --check         # validate only, write nothing
//   node build.mjs links.json --now 2027-01-01T00:00:00Z   # pin "now" (schedules)
//
// No dependencies: Node 18+ standard library only. The JSON Schema in
// ../reference/links.schema.json is the contract; this script validates
// against it with a small draft-07 subset validator (the keywords that schema
// uses), then runs the checks a schema cannot express (unique ids, contrast,
// schedule order), then renders.
//
// Exit codes: 0 built (warnings may be printed), 1 invalid config, 2 usage.

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const SCHEMA_PATH = join(HERE, "..", "reference", "links.schema.json");

// ---------------------------------------------------------------------------
// validation: a draft-07 subset, exactly the keywords links.schema.json uses
// ---------------------------------------------------------------------------

export function validate(schema, data) {
  const errors = [];
  const root = schema;
  const resolveRef = (ref) => {
    if (!ref.startsWith("#/")) throw new Error(`unsupported $ref ${ref}`);
    return ref.slice(2).split("/").reduce((node, key) => node[key], root);
  };
  const typeOf = (v) =>
    v === null ? "null" : Array.isArray(v) ? "array" : Number.isInteger(v) ? "integer" : typeof v;
  const typeMatches = (want, v) => {
    const got = typeOf(v);
    return want === got || (want === "number" && got === "integer");
  };

  function check(s, v, path) {
    if (s.$ref) return check(resolveRef(s.$ref), v, path);
    let ok = true;
    const fail = (msg) => {
      errors.push(`${path || "(root)"}: ${msg}`);
      ok = false;
    };
    if (s.type && !typeMatches(s.type, v)) return fail(`must be ${s.type}`), false;
    if ("const" in s && v !== s.const) fail(`must be ${JSON.stringify(s.const)}`);
    if (s.enum && !s.enum.includes(v)) fail(`must be one of ${s.enum.map((e) => JSON.stringify(e)).join(", ")}`);
    if (typeof v === "string") {
      const len = [...v].length;
      if (s.minLength !== undefined && len < s.minLength) fail(`must be at least ${s.minLength} characters`);
      if (s.maxLength !== undefined && len > s.maxLength) fail(`must be at most ${s.maxLength} characters`);
      if (s.pattern && !new RegExp(s.pattern, "u").test(v)) fail(`does not match ${s.pattern}`);
    }
    if (typeof v === "number") {
      if (s.minimum !== undefined && v < s.minimum) fail(`must be >= ${s.minimum}`);
      if (s.maximum !== undefined && v > s.maximum) fail(`must be <= ${s.maximum}`);
    }
    if (Array.isArray(v)) {
      if (s.minItems !== undefined && v.length < s.minItems) fail(`must have at least ${s.minItems} items`);
      if (s.maxItems !== undefined && v.length > s.maxItems) fail(`must have at most ${s.maxItems} items`);
      if (s.items) v.forEach((item, i) => check(s.items, item, `${path}[${i}]`));
    }
    if (typeOf(v) === "object") {
      for (const key of s.required ?? []) if (!(key in v)) fail(`missing required "${key}"`);
      const props = s.properties ?? {};
      for (const [key, value] of Object.entries(v)) {
        if (props[key]) check(props[key], value, `${path}.${key}`);
        else if (s.additionalProperties === false) fail(`unknown property "${key}"`);
      }
    }
    for (const sub of s.allOf ?? []) {
      if (sub.if) {
        if (validateQuiet(sub.if, v) && sub.then) check(sub.then, v, path);
      } else check(sub, v, path);
    }
    return ok;
  }
  function validateQuiet(s, v) {
    const saved = errors.length;
    check(s, v, "");
    const ok = errors.length === saved;
    errors.length = saved;
    return ok;
  }
  check(schema, data, "");
  return errors;
}

// ---------------------------------------------------------------------------
// what a schema cannot say
// ---------------------------------------------------------------------------

const DEFAULT_COLORS = {
  background: "#ffffff",
  surface: "#f3f4f6",
  text: "#111827",
  muted: "#4b5563",
  accent: "#111827",
  accentText: "#ffffff",
  border: "#d1d5db",
};

function luminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  const channel = (c) => {
    const x = c / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}
export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function parseWhen(value) {
  if (value === undefined) return undefined;
  // A bare date means the start of that day in the viewer's zone; at build
  // time we only use it to drop blocks that are certainly over, so UTC with a
  // day of slack is fine.
  return Date.parse(value.length === 10 ? `${value}T00:00:00` : value);
}

export function semanticChecks(config, now = Date.now()) {
  const errors = [];
  const warnings = [];
  const ids = new Map();
  config.sections.forEach((section, si) => {
    section.blocks.forEach((block, bi) => {
      const where = `sections[${si}].blocks[${bi}]`;
      if (block.id) {
        if (ids.has(block.id)) errors.push(`${where}: id "${block.id}" is already used at ${ids.get(block.id)}; ids must be unique (click counts are keyed on them)`);
        else ids.set(block.id, where);
      }
      for (const [s, label] of [[block.schedule, where], [section.schedule, `sections[${si}]`]]) {
        if (!s) continue;
        const start = parseWhen(s.start);
        const end = parseWhen(s.end);
        if (start !== undefined && end !== undefined && !(start < end)) errors.push(`${label}.schedule: start must be before end`);
        if (end !== undefined && end + 86400000 < now) warnings.push(`${label}: schedule ended ${s.end}; it is left out of the page`);
      }
      if (block.pinned && section.schedule) warnings.push(`${where}: a pinned link ignores its section's schedule (it is moved out of the section)`);
    });
  });
  if (config.sections.flatMap((s) => s.blocks).filter((b) => b.pinned).length > 1)
    warnings.push("more than one pinned link: they are shown in order, but one pin is the point of pinning");

  const colors = { ...DEFAULT_COLORS, ...(config.theme?.colors ?? {}) };
  const bg = config.theme?.background ?? { type: "solid" };
  const backdrops =
    bg.type === "gradient"
      ? [bg.from ?? colors.background, bg.to ?? colors.background]
      : bg.type === "image" || bg.type === "video"
        ? [bg.overlay ?? colors.background]
        : [colors.background];
  if ((bg.type === "image" || bg.type === "video") && (bg.overlay === undefined || (bg.overlayOpacity ?? 0.6) < 0.6))
    warnings.push("theme.background: text over an image or video is only checked against `overlay`; use an overlay colour at overlayOpacity >= 0.6 so the check means something");
  const style = config.theme?.buttons?.style ?? "filled";
  const pairs = [
    ...backdrops.flatMap((b) => [
      ["text", colors.text, b],
      ["muted", colors.muted, b],
    ]),
    ["accentText on accent", colors.accentText, colors.accent],
    ["text on surface", colors.text, colors.surface],
  ];
  if (style === "outline" || style === "glass") backdrops.forEach((b) => pairs.push(["button text (text) on background", colors.text, b]));
  for (const [name, fg, back] of pairs) {
    const ratio = contrast(fg, back);
    if (ratio < 4.5) warnings.push(`contrast: ${name} is ${ratio.toFixed(2)}:1 against ${back}; WCAG AA needs 4.5:1`);
  }
  if (config.analytics?.clicks && !ids.size) warnings.push("analytics.clicks is on but no block has an id to count");
  return { errors, warnings };
}

// ---------------------------------------------------------------------------
// rendering
// ---------------------------------------------------------------------------

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** blank line = paragraph, newline = <br>, **bold**, *italic*, [label](url). Escaped first, so no raw HTML. */
export function richText(text) {
  if (!text) return "";
  return text
    .trim()
    .split(/\n\s*\n/)
    .map((para) => {
      let h = esc(para.trim());
      h = h.replace(/\[([^\]]+)\]\(((?:https?:\/\/|mailto:)[^\s)]+)\)/g, (_, label, url) => `<a href="${url}"${linkTarget(url)}>${label}</a>`);
      h = h.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
      h = h.replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>");
      return `<p>${h.replace(/\n/g, "<br>")}</p>`;
    })
    .join("");
}

// External links open a new tab. In the app view the page is framed without
// `allow-top-navigation`, so a same-tab link to another site would try to load
// that site inside the frame (and most sites refuse to be framed).
const linkTarget = (url) => (/^https?:/.test(url) ? ' target="_blank" rel="noopener noreferrer"' : "");

const ICON_PATHS = {
  link: '<path d="M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1.5 1.5"/><path d="M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1.5-1.5"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15 15 0 0 1 0 20a15 15 0 0 1 0-20"/>',
  mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  cart: '<circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6"/>',
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  video: '<rect x="2" y="5" width="15" height="14" rx="2"/><path d="m22 7-5 4 5 4z"/>',
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M19 10v1a7 7 0 0 1-14 0v-1M12 18v4M8 22h8"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V2H6.5A2.5 2.5 0 0 0 4 4.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
  pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  camera: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
  heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z"/>',
  star: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
  coffee: '<path d="M17 8h1a4 4 0 0 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4z"/><path d="M6 2v2M10 2v2M14 2v2"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
  "map-pin": '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
  briefcase: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/>',
  code: '<path d="m16 18 6-6-6-6M8 6l-6 6 6 6"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5M12 15V3"/>',
  ticket: '<path d="M2 9a3 3 0 0 0 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 0 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2z"/><path d="M13 5v2M13 17v2M13 11v2"/>',
  chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  rss: '<path d="M4 11a9 9 0 0 1 9 9M4 4a16 16 0 0 1 16 16"/><circle cx="5" cy="19" r="1"/>',
  arrow: '<path d="M7 17 17 7M7 7h10v10"/>',
  play: '<path d="m7 4 13 8-13 8z"/>',
  // networks (simple drawn glyphs, not brand marks; each carries a text label)
  instagram: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="0.6"/>',
  youtube: '<rect x="2" y="5" width="20" height="14" rx="4"/><path d="m10 9 5 3-5 3z"/>',
  x: '<path d="M4 4l16 16M20 4 4 20"/>',
  threads: '<circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8"/>',
  cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.7-9h1.8a4.5 4.5 0 0 1 0 9z"/>',
  facebook: '<path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/>',
  linkedin: '<path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6z"/><rect x="2" y="9" width="4" height="12"/><circle cx="4" cy="4" r="2"/>',
  twitch: '<path d="M21 2H3v16h5v4l4-4h5l4-4V2zM11 11V7M16 11V7"/>',
  spotify: '<circle cx="12" cy="12" r="10"/><path d="M7 9.5c3.5-1 7-.6 10 1M7.5 13c3-.8 5.8-.4 8.5 1M8 16.3c2.3-.6 4.5-.3 6.5.8"/>',
  bookmark: '<path d="M5 3h14M5 7h14M5 11h14v10l-7-4-7 4z"/>',
  send: '<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>',
};
const NETWORKS = {
  instagram: ["Instagram", "instagram"],
  tiktok: ["TikTok", "music"],
  youtube: ["YouTube", "youtube"],
  x: ["X", "x"],
  threads: ["Threads", "threads"],
  bluesky: ["Bluesky", "cloud"],
  mastodon: ["Mastodon", "chat"],
  facebook: ["Facebook", "facebook"],
  linkedin: ["LinkedIn", "linkedin"],
  github: ["GitHub", "code"],
  twitch: ["Twitch", "twitch"],
  discord: ["Discord", "chat"],
  spotify: ["Spotify", "spotify"],
  soundcloud: ["SoundCloud", "cloud"],
  substack: ["Substack", "bookmark"],
  pinterest: ["Pinterest", "map-pin"],
  snapchat: ["Snapchat", "camera"],
  whatsapp: ["WhatsApp", "chat"],
  telegram: ["Telegram", "send"],
  email: ["Email", "mail"],
  phone: ["Phone", "phone"],
  website: ["Website", "globe"],
};
const PROVIDERS = {
  youtube: ["YouTube", "youtube"],
  vimeo: ["Vimeo", "video"],
  spotify: ["Spotify", "spotify"],
  soundcloud: ["SoundCloud", "cloud"],
  "apple-music": ["Apple Music", "music"],
  "apple-podcasts": ["Apple Podcasts", "mic"],
  twitch: ["Twitch", "twitch"],
  other: ["Watch", "play"],
};

const icon = (name, cls = "icon") =>
  `<svg class="${cls}" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">${ICON_PATHS[name] ?? ICON_PATHS.link}</svg>`;

const img = (image, cls, { eager = false, width, height } = {}) =>
  `<img class="${cls}" src="${esc(image.src)}" alt="${esc(image.alt)}"${width ? ` width="${width}" height="${height}"` : ""} ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;

function youTubeId(url) {
  const m = url.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : null;
}

function scheduleAttrs(schedule, now) {
  if (!schedule) return "";
  const start = parseWhen(schedule.start);
  // Not yet started at build time: hidden without JS too. The script reveals it.
  const hidden = start !== undefined && start > now ? " hidden" : "";
  return `${schedule.start ? ` data-start="${esc(schedule.start)}"` : ""}${schedule.end ? ` data-end="${esc(schedule.end)}"` : ""}${hidden}`;
}
const isOver = (schedule, now) => schedule?.end !== undefined && parseWhen(schedule.end) + 86400000 < now;

/** An <a> that counts: every clickable block carries data-link-id. */
function counted(block, url, cls, inner, extra = "") {
  return `<a class="${cls}" href="${esc(url)}"${linkTarget(url)} data-link-id="${esc(block.id)}"${extra}>${inner}</a>`;
}

const money = (price, currency = "USD") => {
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency }).format(price);
  } catch {
    return `${price} ${currency}`;
  }
};

function renderBlock(b, now) {
  const sched = scheduleAttrs(b.schedule, now);
  switch (b.type) {
    case "link": {
      const lead = b.thumbnail ? img(b.thumbnail, "btn-thumb") : b.icon ? icon(b.icon, "icon btn-icon") : "";
      const inner = `${lead}<span class="btn-text"><span class="btn-label">${esc(b.label)}</span>${b.description ? `<span class="btn-desc">${esc(b.description)}</span>` : ""}</span>`;
      return `<div class="block block-link${b.highlight ? " is-highlight" : ""}"${sched}>${counted(b, b.url, `btn${b.thumbnail ? " has-thumb" : ""}`, inner)}</div>`;
    }
    case "text":
      return `<div class="block block-text${b.align === "center" ? " is-center" : ""}"${sched}>${b.title ? `<h3>${esc(b.title)}</h3>` : ""}<div class="prose">${richText(b.text)}</div></div>`;
    case "image": {
      const pic = img(b.image, "media");
      const body = `${b.url ? `<a href="${esc(b.url)}"${linkTarget(b.url)}${b.id ? ` data-link-id="${esc(b.id)}"` : ""}>${pic}</a>` : pic}${b.caption ? `<figcaption>${esc(b.caption)}</figcaption>` : ""}`;
      return `<figure class="block block-image card"${sched}>${body}</figure>`;
    }
    case "gallery": {
      const items = b.images
        .map((g) => {
          const pic = img(g, "media");
          const fig = `${g.url ? `<a href="${esc(g.url)}"${linkTarget(g.url)}>${pic}</a>` : pic}${g.caption ? `<figcaption>${esc(g.caption)}</figcaption>` : ""}`;
          return `<figure>${fig}</figure>`;
        })
        .join("");
      return `<div class="block block-gallery"${sched}>${b.title ? `<h3>${esc(b.title)}</h3>` : ""}<div class="gallery" style="--cols:${b.columns ?? 3}">${items}</div></div>`;
    }
    case "embed": {
      const [name, glyph] = PROVIDERS[b.provider];
      const yt = b.provider === "youtube" ? youTubeId(b.url) : null;
      const thumb = b.thumbnail ?? (yt ? { src: `https://i.ytimg.com/vi/${yt}/hqdefault.jpg`, alt: b.title ? `Video thumbnail: ${b.title}` : "Video thumbnail" } : null);
      if (!thumb) {
        // No artwork: a compact row reads better than a big empty box.
        const row = `${icon(glyph, "icon feature-icon")}<span class="feature-text"><span class="feature-title">${esc(b.title ?? name)}</span><span class="feature-desc">${esc(b.subtitle ?? `Open on ${name}`)}</span></span>${icon("arrow", "icon icon-sm")}`;
        return `<div class="block block-embed"${sched}>${counted(b, b.url, "card feature", row)}</div>`;
      }
      const media = `<span class="embed-media">${img(thumb, "media")}<span class="embed-play">${icon("play", "icon")}</span></span>`;
      const inner = `${media}<span class="embed-text"><span class="embed-title">${esc(b.title ?? name)}</span><span class="embed-sub">${esc(b.subtitle ?? `Open on ${name}`)} ${icon("arrow", "icon icon-sm")}</span></span>`;
      return `<div class="block block-embed"${sched}>${counted(b, b.url, "card embed", inner)}</div>`;
    }
    case "product": {
      const inner = `${b.image ? `<span class="product-media">${img(b.image, "media")}${b.badge ? `<span class="badge">${esc(b.badge)}</span>` : ""}</span>` : ""}<span class="product-body"><span class="product-title">${esc(b.title)}</span>${b.description ? `<span class="product-desc">${esc(b.description)}</span>` : ""}<span class="product-foot">${b.price !== undefined ? `<span class="price">${esc(money(b.price, b.currency))}</span>` : ""}<span class="chip">${esc(b.cta ?? "Buy")}</span></span></span>`;
      return `<div class="block block-product"${sched}>${counted(b, b.url, "card product", inner)}</div>`;
    }
    case "booking":
    case "tip":
    case "subscribe": {
      const glyph = { booking: "calendar", tip: "coffee", subscribe: "mail" }[b.type];
      const label = b.label ?? b.title ?? { booking: "Book a time", tip: "Leave a tip", subscribe: "Get the newsletter" }[b.type];
      const cta = b.cta ?? { booking: "Book", tip: "Tip", subscribe: "Subscribe" }[b.type];
      const inner = `${icon(glyph, "icon feature-icon")}<span class="feature-text"><span class="feature-title">${esc(label)}</span>${b.description ? `<span class="feature-desc">${esc(b.description)}</span>` : ""}</span><span class="chip">${esc(cta)}</span>`;
      return `<div class="block block-${b.type}"${sched}>${counted(b, b.url, "card feature", inner)}</div>`;
    }
    case "contact": {
      const fid = `c-${b.id ?? "form"}`;
      const mailto = `mailto:${b.email}${b.subject ? `?subject=${encodeURIComponent(b.subject)}` : ""}`;
      return `<div class="block block-contact card pad"${sched}><h3>${esc(b.title ?? "Get in touch")}</h3>
<form class="contact" data-email="${esc(b.email)}" data-subject="${esc(b.subject ?? "")}" novalidate>
<label for="${fid}-name">Your name</label><input id="${fid}-name" name="name" autocomplete="name">
<label for="${fid}-msg">Message</label><textarea id="${fid}-msg" name="message" rows="4" required></textarea>
<button class="btn btn-solid" type="submit">Write the email</button>
<p class="fineprint">Opens your mail app with this filled in. Nothing is stored here. Or email <a href="${esc(mailto)}">${esc(b.email)}</a>.</p>
</form></div>`;
    }
    case "faq":
      return `<div class="block block-faq"${sched}>${b.title ? `<h3>${esc(b.title)}</h3>` : ""}${b.items.map((it) => `<details class="card"><summary>${esc(it.q)}</summary><div class="prose">${richText(it.a)}</div></details>`).join("")}</div>`;
    case "countdown": {
      const inner = `<span class="cd-label">${esc(b.label ?? "Starts in")}</span><span class="cd-clock" data-to="${esc(b.to)}" data-ended="${esc(b.ended ?? "It's happening")}" role="timer" aria-live="off">${esc(new Date(parseWhen(b.to)).toUTCString())}</span>`;
      return `<div class="block block-countdown"${sched}>${b.url && b.id ? counted(b, b.url, "card countdown", inner) : `<div class="card countdown">${inner}</div>`}</div>`;
    }
    case "post": {
      const date = b.date ? `<time datetime="${esc(b.date)}">${esc(new Date(parseWhen(b.date)).toLocaleDateString("en", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" }))}</time>` : "";
      const inner = `${b.image ? `<span class="post-media">${img(b.image, "media")}</span>` : ""}<span class="post-body"><span class="eyebrow">${icon("rss", "icon icon-sm")} ${esc(b.label ?? "Latest post")} ${date}</span><span class="post-title">${esc(b.title)}</span>${b.excerpt ? `<span class="post-excerpt">${esc(b.excerpt)}</span>` : ""}</span>`;
      return `<div class="block block-post"${sched}>${counted(b, b.url, "card post", inner)}</div>`;
    }
    case "hours":
      return `<div class="block block-hours card pad"${sched}><h3>${icon("clock", "icon icon-sm")} ${esc(b.title ?? "Hours")}</h3><dl>${b.rows.map((r) => `<div><dt>${esc(r.days)}</dt><dd>${esc(r.hours)}</dd></div>`).join("")}</dl>${b.note ? `<p class="fineprint">${esc(b.note)}</p>` : ""}</div>`;
    case "map": {
      const q = encodeURIComponent(b.query ?? b.address);
      return `<div class="block block-map card"${sched}>${b.image ? img(b.image, "media") : ""}<div class="pad"><h3>${icon("map-pin", "icon icon-sm")} ${esc(b.title ?? "Find us")}</h3><address>${esc(b.address).replace(/\n/g, "<br>")}</address><div class="row">${counted(b, `https://www.google.com/maps/search/?api=1&query=${q}`, "chip", "Google Maps")}<a class="chip" href="https://maps.apple.com/?q=${q}" target="_blank" rel="noopener noreferrer">Apple Maps</a></div></div></div>`;
    }
    default:
      throw new Error(`unknown block type ${b.type}`);
  }
}

function socialsRow(socials) {
  if (!socials?.length) return "";
  const items = socials
    .map((s) => {
      const [name, glyph] = NETWORKS[s.network];
      const label = s.label ?? name;
      return `<li><a class="social" href="${esc(s.url)}"${linkTarget(s.url)} aria-label="${esc(label)}" title="${esc(label)}">${icon(glyph)}</a></li>`;
    })
    .join("");
  return `<nav class="socials" aria-label="Social links"><ul>${items}</ul></nav>`;
}

function fontStack(name, fallback) {
  if (!name) return fallback;
  return `"${name.replace(/"/g, "")}", ${fallback}`;
}

function faviconTag(favicon) {
  if (!favicon) return "";
  if (/^(https:|data:)/.test(favicon)) return `<link rel="icon" href="${esc(favicon)}">`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y=".9em" font-size="90">${favicon}</text></svg>`;
  return `<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(svg)}">`;
}

function css(config) {
  const t = config.theme ?? {};
  const c = { ...DEFAULT_COLORS, ...(t.colors ?? {}) };
  const bg = t.background ?? { type: "solid" };
  const font = t.font ?? {};
  const radius = { square: "4px", rounded: "14px", pill: "999px" }[t.buttons?.radius ?? "rounded"];
  const width = { narrow: "36rem", regular: "46rem", wide: "68rem" }[t.width ?? "narrow"];
  const sans = 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  let background = c.background;
  if (bg.type === "gradient") background = `linear-gradient(${bg.angle ?? 160}deg, ${bg.from ?? c.background}, ${bg.to ?? c.background})`;
  return `:root{--bg:${c.background};--surface:${c.surface};--text:${c.text};--muted:${c.muted};--accent:${c.accent};--accent-text:${c.accentText};--border:${c.border};--radius:${radius};--card-radius:${t.buttons?.radius === "square" ? "4px" : "18px"};--width:${width};--font:${fontStack(font.body, sans)};--font-heading:${fontStack(font.heading ?? font.body, sans)};--page-bg:${background}}
*,*::before,*::after{box-sizing:border-box}
html{-webkit-text-size-adjust:100%;text-size-adjust:100%}
html{background:${bg.type === "gradient" ? (bg.to ?? c.background) : c.background}}
body{margin:0;min-height:100vh;color:var(--text);font:16px/1.5 var(--font);-webkit-font-smoothing:antialiased}
body::before{content:"";position:fixed;inset:0;z-index:-2;background:var(--page-bg)}
.bg{position:fixed;inset:0;z-index:-1;overflow:hidden}
.bg img,.bg video{width:100%;height:100%;object-fit:cover}
.bg::after{content:"";position:absolute;inset:0;background:${bg.overlay ?? c.background};opacity:${bg.overlayOpacity ?? 0.6}}
.skip{position:absolute;left:-999px;top:0}
.skip:focus{left:1rem;top:1rem;z-index:10;background:var(--accent);color:var(--accent-text);padding:.5rem 1rem;border-radius:8px}
a{color:inherit}
:focus-visible{outline:3px solid var(--accent);outline-offset:3px;border-radius:6px}
.page{width:100%;max-width:var(--width);margin:0 auto;padding:clamp(2rem,6vw,4rem) 1.25rem 3rem}
.profile{text-align:center;margin-bottom:1.75rem}
.avatar{width:96px;height:96px;border-radius:50%;object-fit:cover;display:block;margin:0 auto 1rem;border:3px solid var(--surface);background:var(--surface)}
h1{font:700 clamp(1.5rem,5vw,1.9rem)/1.2 var(--font-heading);margin:0 0 .25rem;letter-spacing:-.01em}
.tagline{margin:0;color:var(--muted);font-weight:500}
.location{margin:.25rem 0 0;color:var(--muted);font-size:.9rem;display:inline-flex;align-items:center;gap:.25rem}
.bio{margin:.75rem auto 0;max-width:32rem;color:var(--text)}
.bio p,.prose p{margin:0 0 .6em}.bio p:last-child,.prose p:last-child{margin-bottom:0}
.prose a,.bio a{text-decoration-thickness:1px;text-underline-offset:3px}
.socials ul{list-style:none;display:flex;flex-wrap:wrap;justify-content:center;gap:.25rem;margin:1rem 0 0;padding:0}
.social{display:inline-grid;place-items:center;width:44px;height:44px;border-radius:50%;color:var(--text);transition:transform .15s}
.social:hover{transform:translateY(-2px)}
.icon{width:22px;height:22px;flex:none;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.icon-sm{width:16px;height:16px;vertical-align:-3px}
section{margin:0 0 1.75rem}
section>h2{font:600 .8rem/1.2 var(--font);letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin:0 0 .75rem;text-align:${t.buttons?.align === "left" ? "left" : "center"}}
.blocks{display:grid;gap:.75rem}
.blocks.grid{grid-template-columns:repeat(2,minmax(0,1fr))}
.blocks.cards{grid-template-columns:minmax(0,1fr)}
@media (min-width:720px){.blocks.grid,.blocks.cards{grid-template-columns:repeat(var(--cols,2),minmax(0,1fr))}}
.blocks.grid>.block-text,.blocks.grid>.block-contact,.blocks.grid>.block-faq,.blocks.grid>.block-hours,.blocks.grid>.block-gallery{grid-column:1/-1}
h3{font:600 1.05rem/1.3 var(--font-heading);margin:0 0 .5rem;display:flex;align-items:center;gap:.4rem}
.btn{display:flex;align-items:center;justify-content:${t.buttons?.align === "left" ? "flex-start" : "center"};gap:.75rem;min-height:56px;padding:.8rem 1.1rem;border-radius:var(--radius);text-decoration:none;font-weight:600;text-align:${t.buttons?.align === "left" ? "left" : "center"};transition:transform .15s,box-shadow .15s,background-color .15s;position:relative;border:2px solid transparent;font-family:inherit;font-size:1rem;cursor:pointer;width:100%}
.btn:hover{transform:translateY(-2px)}
.btn:active{transform:translateY(0)}
.btn-text{display:flex;flex-direction:column;min-width:0}
.btn-desc{font-weight:400;font-size:.85rem;opacity:.85}
.btn.has-thumb{justify-content:flex-start;text-align:left;padding-left:.5rem}
.btn.has-thumb .btn-text{flex:1;padding-right:44px;text-align:center}
.btn-thumb{width:44px;height:44px;border-radius:calc(var(--radius) / 1.6);object-fit:cover;flex:none}
.btn-solid,.style-filled .btn{background:var(--accent);color:var(--accent-text)}
.style-outline .btn{background:transparent;color:var(--text);border-color:var(--text)}
.style-outline .btn:hover{background:var(--text);color:var(--bg)}
.style-soft .btn{background:var(--surface);color:var(--text)}
.style-shadow .btn{background:var(--surface);color:var(--text);border-color:var(--text);box-shadow:4px 4px 0 var(--text)}
.style-shadow .btn:hover{box-shadow:6px 6px 0 var(--text)}
.style-glass .btn{background:color-mix(in srgb,var(--surface) 22%,transparent);color:var(--text);border-color:color-mix(in srgb,var(--text) 25%,transparent);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px)}
.style-filled .btn.btn-solid,.btn.btn-solid{background:var(--accent);color:var(--accent-text);border-color:transparent;box-shadow:none}
.is-highlight .btn{outline:2px solid var(--accent);outline-offset:3px;animation:pulse 2.4s ease-in-out infinite}
@keyframes pulse{50%{outline-offset:6px}}
.card{display:block;background:var(--surface);color:var(--text);border:1px solid var(--border);border-radius:var(--card-radius);overflow:hidden;text-decoration:none}
a.card{transition:transform .15s,box-shadow .15s}
a.card:hover{transform:translateY(-2px);box-shadow:0 8px 24px -12px rgba(0,0,0,.35)}
.pad{padding:1rem 1.1rem}
.media{display:block;width:100%;height:auto;aspect-ratio:var(--ratio,16/10);object-fit:cover;background:var(--border)}
figure{margin:0}
figcaption{padding:.6rem .9rem;font-size:.9rem;color:var(--muted)}
.gallery{display:grid;gap:.5rem;grid-template-columns:repeat(2,minmax(0,1fr))}
@media (min-width:720px){.gallery{grid-template-columns:repeat(var(--cols),minmax(0,1fr))}}
.gallery figure{border-radius:calc(var(--card-radius) - 6px);overflow:hidden;background:var(--surface)}
.gallery .media{--ratio:1/1}
.embed{display:flex;flex-direction:column}
.embed-media{position:relative;display:block}
.embed-play{position:absolute;inset:0;display:grid;place-items:center}
.embed-play .icon{width:56px;height:56px;padding:14px;border-radius:50%;background:rgba(0,0,0,.6);color:#fff;fill:#fff;stroke:none}
.embed-text,.product-body,.post-body{display:flex;flex-direction:column;gap:.2rem;padding:.85rem 1rem 1rem}
.embed-title,.product-title,.post-title,.feature-title{font-weight:650}
.embed-sub,.product-desc,.post-excerpt,.feature-desc,.eyebrow{color:var(--muted);font-size:.9rem}
.eyebrow{display:flex;align-items:center;gap:.35rem;text-transform:uppercase;letter-spacing:.06em;font-size:.72rem;font-weight:600}
.product-media{position:relative;display:block}
.product-media .media{--ratio:4/3}
.badge{position:absolute;top:.6rem;left:.6rem;background:var(--accent);color:var(--accent-text);font-size:.75rem;font-weight:700;padding:.2rem .55rem;border-radius:999px}
.product-foot{display:flex;align-items:center;justify-content:space-between;gap:.5rem;margin-top:.5rem}
.price{font-weight:700;font-size:1.05rem}
.chip{display:inline-flex;align-items:center;min-height:36px;padding:.35rem .9rem;border-radius:999px;background:var(--accent);color:var(--accent-text);font-weight:600;font-size:.9rem;text-decoration:none;flex:none}
.row{display:flex;flex-wrap:wrap;gap:.5rem;margin-top:.75rem}
.feature{display:flex;align-items:center;gap:.85rem;padding:.9rem 1rem}
.feature-text{display:flex;flex-direction:column;flex:1;min-width:0}
.feature-icon{width:40px;height:40px;padding:9px;border-radius:12px;background:var(--bg);color:var(--text)}
.post{display:flex;flex-direction:column}
.post-media .media{--ratio:2/1}
.countdown{display:flex;flex-direction:column;align-items:center;gap:.25rem;padding:1rem}
.cd-label{color:var(--muted);font-size:.9rem}
.cd-clock{font:700 1.6rem/1.2 var(--font-heading);font-variant-numeric:tabular-nums}
details{padding:0 1rem;margin-bottom:.5rem}
summary{cursor:pointer;padding:.9rem 0;font-weight:600;list-style-position:inside}
details .prose{padding:0 0 1rem;color:var(--text)}
dl{margin:0;display:grid;gap:.35rem}
dl div{display:flex;justify-content:space-between;gap:1rem;border-bottom:1px dashed var(--border);padding:.3rem 0}
dt{font-weight:600}dd{margin:0;color:var(--muted);text-align:right}
address{font-style:normal}
.fineprint{font-size:.8rem;color:var(--muted);margin:.6rem 0 0}
.contact{display:grid;gap:.4rem}
.contact label{font-size:.85rem;font-weight:600}
.contact input,.contact textarea{font:inherit;color:var(--text);background:var(--bg);border:1px solid var(--border);border-radius:10px;padding:.65rem .75rem;width:100%}
.contact .btn{margin-top:.5rem}
.block-text.is-center{text-align:center}
.foot{margin-top:2.5rem;text-align:center;font-size:.85rem;color:var(--muted)}
.foot .prose{margin-bottom:.5rem}
.stats-toggle{background:none;border:0;color:inherit;font:inherit;text-decoration:underline;text-underline-offset:3px;cursor:pointer;padding:.25rem}
.pl4m-count{position:absolute;top:-.55rem;right:-.4rem;min-width:1.6rem;padding:.1rem .45rem;border-radius:999px;background:var(--text);color:var(--bg);font-size:.75rem;font-weight:700;line-height:1.3;text-align:center;pointer-events:none}
[data-link-id]{position:relative}
.layout-split .page{max-width:72rem}
@media (min-width:960px){.layout-split .page{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:3.5rem;align-items:start}.layout-split .profile{position:sticky;top:3rem;text-align:left;margin:0}.layout-split .avatar{margin:0 0 1rem;width:128px;height:128px}.layout-split .bio{margin-left:0}.layout-split .socials ul{justify-content:flex-start}.layout-split section>h2{text-align:left}}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}.btn:hover,a.card:hover,.social:hover{transform:none}}
[hidden]{display:none!important}
`;
}

const SCRIPT = `(function(){
var now=Date.now();
function when(v){return v?Date.parse(v.length===10?v+"T00:00:00":v):NaN}
document.querySelectorAll("[data-start],[data-end]").forEach(function(el){
  var s=when(el.getAttribute("data-start")),e=when(el.getAttribute("data-end"));
  el.hidden=(!isNaN(s)&&now<s)||(!isNaN(e)&&now>=e);
});
document.querySelectorAll(".cd-clock").forEach(function(el){
  var to=when(el.getAttribute("data-to"));
  function tick(){var d=to-Date.now();if(d<=0){el.textContent=el.getAttribute("data-ended");return}
    var days=Math.floor(d/864e5),h=Math.floor(d/36e5)%24,m=Math.floor(d/6e4)%60,s=Math.floor(d/1e3)%60;
    el.textContent=(days?days+"d ":"")+String(h).padStart(2,"0")+":"+String(m).padStart(2,"0")+":"+String(s).padStart(2,"0");
    setTimeout(tick,1000)}
  tick();
});
if(window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches)document.querySelectorAll(".bg video").forEach(function(v){v.removeAttribute("autoplay");v.pause()});
document.querySelectorAll("form.contact").forEach(function(f){
  f.addEventListener("submit",function(ev){
    ev.preventDefault();
    var msg=f.elements.message.value.trim();
    if(!msg){f.elements.message.focus();return}
    var name=f.elements.name.value.trim();
    var url="mailto:"+f.getAttribute("data-email")+"?subject="+encodeURIComponent(f.getAttribute("data-subject")||("Hello"+(name?" from "+name:"")))+"&body="+encodeURIComponent(msg+(name?"\\n\\n"+name:""));
    if(window.top===window)location.href=url;else window.open(url,"_blank");
  });
});
})();`;

// Only present when analytics.clicks is on. Its text contains claude.use(,
// which is what makes pl4m inject the storage shim at publish time and emit
// the ARTIFACT_STORAGE warning (pl4m-app services/api/src/pl4m_api/publish/source_scan.py).
// It never says `window.claude` bare: that spelling trips the CLAUDE_API_CALL
// warning ("window.claude.complete won't work outside Claude") for nothing.
const CLICK_SCRIPT = `(function(){
if(typeof claude==="undefined"||typeof claude.use!=="function")return;
claude.use("db").then(function(db){
  if(!db)return; /* a site path, a draft host, or no store: count nothing, break nothing */
  document.addEventListener("click",function(ev){
    var a=ev.target.closest&&ev.target.closest("[data-link-id]");
    if(!a)return;
    var ref=db.doc("clicks/"+a.getAttribute("data-link-id"));
    ref.get().then(function(s){var n=(s.exists&&s.data()&&s.data().n)||0;return ref.set({n:n+1})}).catch(function(){});
  },true);
  var btn=document.querySelector(".stats-toggle");
  if(!btn)return;
  btn.hidden=false;
  var shown=false;
  btn.addEventListener("click",function(){
    shown=!shown;btn.setAttribute("aria-pressed",String(shown));
    document.querySelectorAll(".pl4m-count").forEach(function(n){n.remove()});
    if(!shown)return;
    db.collection("clicks").get().then(function(q){
      q.docs.forEach(function(d){
        var el=document.querySelector('[data-link-id="'+d.id+'"]');
        if(!el)return;
        var b=document.createElement("span");b.className="pl4m-count";
        var n=(d.data()&&d.data().n)||0;b.textContent=String(n);b.setAttribute("aria-label",n+" clicks");
        el.appendChild(b);
      });
    }).catch(function(){});
  });
}).catch(function(){});
})();`;

export function render(config, { now = Date.now() } = {}) {
  const page = config.page;
  const profile = config.profile;
  const t = config.theme ?? {};
  const bg = t.background ?? { type: "solid" };
  const colors = { ...DEFAULT_COLORS, ...(t.colors ?? {}) };
  const style = t.buttons?.style ?? "filled";

  const pinned = [];
  const sections = config.sections
    .filter((s) => !isOver(s.schedule, now))
    .map((s, si) => {
      const blocks = s.blocks.filter((b) => !isOver(b.schedule, now));
      const kept = [];
      for (const b of blocks) (b.type === "link" && b.pinned ? pinned : kept).push(b);
      if (!kept.length) return "";
      const hid = s.heading ? `s-${s.id ?? si}` : null;
      return `<section${hid ? ` aria-labelledby="${hid}"` : ""}${s.id ? ` id="${esc(s.id)}"` : ""}${scheduleAttrs(s.schedule, now)}>${s.heading ? `<h2 id="${hid}">${esc(s.heading)}</h2>` : ""}<div class="blocks ${s.layout ?? "list"}"${s.columns ? ` style="--cols:${s.columns}"` : ""}>${kept.map((b) => renderBlock(b, now)).join("\n")}</div></section>`;
    });
  const pinnedHtml = pinned.length
    ? `<section aria-label="Pinned"><div class="blocks list">${pinned.map((b) => renderBlock({ ...b, highlight: b.highlight ?? true }, now)).join("")}</div></section>`
    : "";

  const fonts = [t.font?.body, t.font?.heading].filter(Boolean);
  const googleFonts =
    t.font?.google && fonts.length
      ? `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?${[...new Set(fonts)].map((f) => `family=${encodeURIComponent(f).replace(/%20/g, "+")}:wght@400;500;600;700`).join("&")}&display=swap">`
      : "";

  const bgMedia =
    bg.type === "image"
      ? `<div class="bg" aria-hidden="true"><img src="${esc(bg.src)}" alt=""></div>`
      : bg.type === "video"
        ? `<div class="bg" aria-hidden="true"><video autoplay muted loop playsinline${bg.poster ? ` poster="${esc(bg.poster)}"` : ""}><source src="${esc(bg.src)}"></video></div>`
        : "";

  const footer = config.footer ?? {};
  const statsToggle = config.analytics?.clicks ? `<p><button type="button" class="stats-toggle" aria-pressed="false" hidden>Link stats</button></p>` : "";
  const foot = `<footer class="foot">${footer.text ? `<div class="prose">${richText(footer.text)}</div>` : ""}${statsToggle}${footer.poweredBy === false ? "" : `<p>Made with <a href="https://pl4m.com" target="_blank" rel="noopener noreferrer">Platform</a></p>`}</footer>`;

  const configJson = JSON.stringify(config).replace(/</g, "\\u003c");
  const socialsPos = config.socialsPosition ?? "top";
  const head = [
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
    `<title>${esc(page.title)}</title>`,
    page.description ? `<meta name="description" content="${esc(page.description)}">` : "",
    page.noindex ? '<meta name="robots" content="noindex">' : "",
    page.url ? `<link rel="canonical" href="${esc(page.url)}">` : "",
    `<meta property="og:type" content="profile">`,
    `<meta property="og:title" content="${esc(page.title)}">`,
    page.description ? `<meta property="og:description" content="${esc(page.description)}">` : "",
    page.url ? `<meta property="og:url" content="${esc(page.url)}">` : "",
    page.image ? `<meta property="og:image" content="${esc(page.image)}">` : "",
    `<meta name="twitter:card" content="${page.image ? "summary_large_image" : "summary"}">`,
    `<meta name="theme-color" content="${colors.background}">`,
    `<meta name="generator" content="pl4m-links 1">`,
    faviconTag(page.favicon),
    googleFonts,
    `<style>${css(config)}${config.custom?.css ? `\n/* custom */\n${config.custom.css}` : ""}</style>`,
    config.custom?.head ?? "",
  ]
    .filter(Boolean)
    .join("\n");

  return `<!doctype html>
<html lang="${esc(page.lang ?? "en")}">
<head>
${head}
</head>
<body class="layout-${config.layout ?? "centered"} style-${style}">
<a class="skip" href="#links">Skip to links</a>
${bgMedia}
<main class="page">
<header class="profile">
${profile.avatar ? img(profile.avatar, "avatar", { eager: true, width: 96, height: 96 }) : ""}
<h1>${esc(profile.name)}</h1>
${profile.tagline ? `<p class="tagline">${esc(profile.tagline)}</p>` : ""}
${profile.location ? `<p class="location">${icon("map-pin", "icon icon-sm")} ${esc(profile.location)}</p>` : ""}
${profile.bio ? `<div class="bio">${richText(profile.bio)}</div>` : ""}
${socialsPos === "top" ? socialsRow(config.socials) : ""}
</header>
<div class="content" id="links">
${pinnedHtml}
${sections.join("\n")}
${socialsPos === "bottom" ? socialsRow(config.socials) : ""}
${foot}
</div>
</main>
<script type="application/json" id="pl4m-links-config">${configJson}</script>
<script>${SCRIPT}</script>
${config.analytics?.clicks ? `<script>${CLICK_SCRIPT}</script>` : ""}
${config.custom?.js ? `<script>${config.custom.js.replace(/<\/script/gi, "<\\/script")}</script>` : ""}
</body>
</html>
`;
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

function main(argv) {
  const args = argv.slice(2);
  if (!args.length || args.includes("-h") || args.includes("--help")) {
    console.error("usage: node build.mjs <links.json> [-o index.html] [--check] [--now ISO]");
    return 2;
  }
  const input = resolve(args[0]);
  const outIdx = args.indexOf("-o");
  const output = outIdx >= 0 ? resolve(args[outIdx + 1]) : join(dirname(input), "index.html");
  const nowIdx = args.indexOf("--now");
  const now = nowIdx >= 0 ? Date.parse(args[nowIdx + 1]) : Date.now();
  const checkOnly = args.includes("--check");

  let config;
  try {
    config = JSON.parse(readFileSync(input, "utf8"));
  } catch (e) {
    console.error(`error: ${input}: ${e.message}`);
    return 1;
  }
  const schema = JSON.parse(readFileSync(SCHEMA_PATH, "utf8"));
  const schemaErrors = validate(schema, config);
  const { errors, warnings } = schemaErrors.length ? { errors: [], warnings: [] } : semanticChecks(config, now);
  for (const e of [...schemaErrors, ...errors]) console.error(`error: ${e}`);
  for (const w of warnings) console.error(`warning: ${w}`);
  if (schemaErrors.length || errors.length) {
    console.error(`${input}: INVALID (${schemaErrors.length + errors.length} error(s))`);
    return 1;
  }
  if (checkOnly) {
    console.error(`${input}: valid${warnings.length ? ` (${warnings.length} warning(s))` : ""}`);
    return 0;
  }
  const html = render(config, { now });
  writeFileSync(output, html);
  console.error(`${input}: valid${warnings.length ? ` (${warnings.length} warning(s))` : ""} -> ${output} (${(Buffer.byteLength(html) / 1024).toFixed(1)} KiB)`);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv));
