// pl4m-deck deck.js — keyboard nav, hash deep links, progress, overview,
// speaker notes. No dependencies; inline it at the end of <body>. The deck
// still works without it (scroll/swipe), so treat this as an enhancement.
(() => {
  "use strict";
  const deck = document.querySelector(".deck");
  if (!deck) return;
  const slides = [...deck.querySelectorAll(".slide")];
  const progress = document.querySelector(".deck-progress");
  let current = 0;
  let pending = null; // keyboard navigation in flight: ignore scroll until it lands

  const index = () => {
    const mid = deck.scrollTop + deck.clientHeight / 2;
    let best = 0;
    slides.forEach((s, i) => { if (s.offsetTop <= mid) best = i; });
    return best;
  };
  const mark = (i) => {
    current = i;
    slides.forEach((s, j) => s.classList.toggle("current", j === i));
    if (progress) progress.style.inlineSize = `${((i + 1) / slides.length) * 100}%`;
    if (slides[i].id) history.replaceState(null, "", `#${slides[i].id}`);
  };
  const go = (i) => {
    const n = Math.max(0, Math.min(slides.length - 1, i));
    pending = n;
    if (document.body.classList.contains("overview")) {
      document.body.classList.remove("overview");
      requestAnimationFrame(() => slides[n].scrollIntoView());
    } else {
      slides[n].scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }
    mark(n);
  };

  deck.addEventListener("scroll", () => {
    if (document.body.classList.contains("overview")) return;
    const i = index();
    if (pending !== null) {
      if (i !== pending) return; // still travelling to a keyboard target
      pending = null;
    }
    mark(i);
  }, { passive: true });

  addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    if (k === "ArrowRight" || k === "ArrowDown" || k === "PageDown" || (k === " " && !e.shiftKey)) { e.preventDefault(); go(current + 1); }
    else if (k === "ArrowLeft" || k === "ArrowUp" || k === "PageUp" || (k === " " && e.shiftKey)) { e.preventDefault(); go(current - 1); }
    else if (k === "Home") { e.preventDefault(); go(0); }
    else if (k === "End") { e.preventDefault(); go(slides.length - 1); }
    else if (k === "f") { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.(); }
    else if (k === "o") { document.body.classList.toggle("overview"); }
    else if (k === "n") { document.body.classList.toggle("show-notes"); }
    else if (k === "Escape") { document.body.classList.remove("overview"); }
  });

  slides.forEach((s, i) => s.addEventListener("click", () => {
    if (document.body.classList.contains("overview")) go(i);
  }));

  // deep link: #s3 opens on slide 3
  const target = location.hash && document.getElementById(location.hash.slice(1));
  if (target && slides.includes(target)) {
    requestAnimationFrame(() => { target.scrollIntoView(); mark(slides.indexOf(target)); });
  } else {
    mark(0);
  }
})();
