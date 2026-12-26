// Potter Blocker. Copyright (C) 2026 Ryanne Brettle
// SPDX-License-Identifier: GPL-3.0-or-later

(() => {
  // Things that count as one "item": a post, result, product, video or ad.
  const CARDS = [
    "article", "li", "aside", "figure", "blockquote", "iframe", "ins.adsbygoogle",
    "[role=article]", "[role=listitem]", "[data-testid=tweet]", "[data-asin]:not([data-asin=''])",
    "[id^=google_ads]", "[data-ad]", "[data-ad-slot]", "[aria-label=Advertisement]",
    ".MjjYud", ".g", "[data-text-ad]",
    "ytd-rich-item-renderer", "ytd-video-renderer", "ytd-compact-video-renderer",
    "ytd-ad-slot-renderer", "ytd-reel-item-renderer", "yt-lockup-view-model",
    "ytd-comment-thread-renderer", "shreddit-post", "shreddit-ad-post", "shreddit-comment"
  ].join(",");
  const ATTRS = ["alt", "title", "aria-label", "href", "src", "post-title"];
  const ATTR_SEL = ATTRS.map(a => `[${a}]`).join(",");
  const SKIP = "script,style,noscript,textarea,input,select,[contenteditable]:not([contenteditable=false]),#pb-shield";
  const MAX_CARD = 2500; // longer than this is a full article: black out words instead
  const top = window === window.top;

  let s = PB_DEFAULTS, re = null, timer = 0, cost = 0, count = 0, dismissed = null, told = false, active = false;
  const has = t => { re.lastIndex = 0; return !!t && re.test(t); };
  const attrHit = el => ATTRS.some(a => {
    const v = el.getAttribute(a);
    return has(v) || ((a === "href" || a === "src") && !!v && PB_LINK_RE.test(v));
  });
  const reported = new WeakSet(); // frames whose own copy of this script found a match
  const watched = new WeakSet();

  // Look inside a frame. Picture ads often name the franchise only in their link or code.
  function frameHit(f) {
    if (reported.has(f.contentWindow)) return true;
    let d = null;
    try { d = f.contentDocument; } catch { /* other site: its own copy reports to us */ }
    if (!d?.body) return false;
    if (!watched.has(d)) { watched.add(d); obs.observe(d, { childList: true, subtree: true, attributes: true, attributeFilter: ATTRS }); }
    const isAd = /advert|sponsor|(^|[^a-z])ads?([^a-z]|$)/i.test([f.title, f.id, f.name, f.className].join(" "));
    const html = isAd ? d.documentElement.outerHTML : "";
    const hit = cardHit(d.body) || has(html) || PB_LINK_RE.test(html);
    if (hit) d.querySelectorAll("video,audio").forEach(m => m.pause());
    return hit;
  }

  // Take the empty slot and its "Sponsored" label away with the ad.
  function words(p) {
    const c = p.cloneNode(true);
    c.querySelectorAll("script,style,noscript,svg,[data-pb-hidden]").forEach(x => x.remove());
    return c.textContent.trim();
  }
  function slotOf(f) {
    let el = f;
    for (let p = f.parentElement; p && !p.matches("body,main"); p = p.parentElement) {
      if (words(p).length > 60 || p.querySelector("main,h1,h2,nav,input,article") ||
        [...p.querySelectorAll("iframe,img,video")].some(x => x !== f)) break;
      el = p;
    }
    return el;
  }

  function cardHit(c) {
    if (attrHit(c)) return true;
    if (c.tagName === "IFRAME") return frameHit(c);
    if (c.isContentEditable || c.querySelector("[contenteditable=true],textarea:focus")) return false;
    const t = c.textContent;
    if (t.length > MAX_CARD) return false;
    if (has(t)) return true;
    for (const el of c.querySelectorAll(ATTR_SEL)) if (attrHit(el)) return true;
    return false;
  }

  // Whole rows about it: the row's heading or backdrop names the franchise.
  const ROWS = "section,:has(> [data-testid=collection-background])";
  function rowHit(r) {
    if (r.querySelector("main,h1")) return false;
    let label = r.querySelector(":scope > [data-testid=collection-background]");
    if (!label) {
      const heads = r.querySelectorAll("h2");
      if (heads.length !== 1 || heads[0].closest("article,li")) return false;
      label = heads[0];
    }
    return cardHit(label);
  }

  // A list slot with nothing left in it but the hidden item.
  function emptySlot(el) {
    const li = el.parentElement?.closest("li");
    if (!li || li.closest("[data-testid=fading-rotating-carousel]")) return null;
    if (li.querySelector("main,h1,input,textarea")) return null;
    if ([...li.querySelectorAll("img,video,iframe,li")].some(x => !x.closest("[data-pb-hidden]"))) return null;
    return words(li).length > 20 ? null : li;
  }

  function scan() {
    timer = 0;
    if (!active || !document.body) return;
    const start = performance.now();
    if (!top) {
      const hit = has(location.href) || has(document.title) ||
        (document.body.textContent.length < MAX_CARD && cardHit(document.body));
      document.documentElement.toggleAttribute("data-pb-frame", hit);
      if (hit) document.querySelectorAll("video,audio").forEach(m => m.pause());
      if (hit !== told) parent.postMessage({ potterBlocker: told = hit }, "*");
      if (hit) return;
    }

    // Innermost matching item wins, so one bad entry never takes out a whole feed.
    const hidden = new Set();
    const cards = [...document.querySelectorAll(CARDS)].reverse();
    for (const c of cards) {
      if (c.closest("#pb-shield") || c.querySelector("main,h1")) continue;
      if ([...hidden].some(h => c.contains(h))) continue;
      if (cardHit(c)) hidden.add(c.tagName === "IFRAME" ? slotOf(c) : c);
    }
    for (const r of document.querySelectorAll(ROWS)) if (rowHit(r)) hidden.add(r);
    // Loose images and image links outside any item.
    for (const el of document.querySelectorAll("img,video,a"))
      if ((el.tagName !== "A" || el.querySelector("img") || !el.textContent.trim()) && attrHit(el) && ![...hidden].some(h => h.contains(el))) hidden.add(el);

    // Sites recycle elements, so un-hide anything that no longer matches.
    for (const el of document.querySelectorAll("[data-pb-hidden]"))
      if (!hidden.has(el)) el.removeAttribute("data-pb-hidden");
    for (const el of hidden) if (!el.hasAttribute("data-pb-hidden")) el.setAttribute("data-pb-hidden", "");

    for (const el of [...hidden]) {
      const li = emptySlot(el);
      if (li) li.setAttribute("data-pb-hidden", "");
    }

    // Paint over leftover mentions without editing the page itself.
    const ranges = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = walk.nextNode());) {
      if (!has(n.data) || n.parentElement?.closest(SKIP + ",[data-pb-hidden]")) continue;
      re.lastIndex = 0;
      for (const m of n.data.matchAll(re)) {
        const r = document.createRange();
        r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
        ranges.push(r);
      }
    }
    if (window.CSS && CSS.highlights) CSS.highlights.set("potter-blocker", new Highlight(...ranges));
    count = hidden.size + ranges.length;

    if (top) shield(s.shield && dismissed !== location.href &&
      (has(document.title) || [...document.querySelectorAll("h1")].some(h => has(h.textContent))));
    cost = performance.now() - start;
  }

  function shield(show) {
    let el = document.getElementById("pb-shield");
    if (!show) { el?.remove(); return; }
    document.querySelectorAll("video,audio").forEach(m => m.pause());
    if (el) return;
    el = document.createElement("div");
    el.id = "pb-shield";
    el.style.cssText = "all:initial;position:fixed;inset:0;z-index:2147483647";
    const root = el.attachShadow({ mode: "closed" });
    root.innerHTML = `<style>
      div{position:absolute;inset:0;background:#17131c;color:#f1ecf5;display:flex;flex-direction:column;
        align-items:center;justify-content:center;gap:20px;font:18px/1.5 system-ui,sans-serif;text-align:center}
      b{font-size:36px} button{font:inherit;padding:10px 20px;border-radius:8px;border:1px solid #8b7d99;
        background:none;color:inherit;cursor:pointer} .go{background:#f1ecf5;color:#17131c}
      nav{display:flex;gap:12px}</style>
      <div><b>Not today.</b><span>This whole page is about the thing you blocked.</span>
      <nav><button class="go">Go back</button><button class="see">Show it anyway</button></nav></div>`;
    root.querySelector(".go").onclick = () => history.length > 1 ? history.back() : location.replace("about:blank");
    root.querySelector(".see").onclick = () => { dismissed = location.href; el.remove(); };
    document.documentElement.append(el);
  }

  function queue() { if (!timer) timer = setTimeout(scan, Math.min(2000, Math.max(50, cost * 10))); }

  function reset() {
    document.querySelectorAll("[data-pb-hidden]").forEach(e => e.removeAttribute("data-pb-hidden"));
    document.documentElement?.removeAttribute("data-pb-frame");
    document.getElementById("pb-shield")?.remove();
    window.CSS?.highlights?.delete("potter-blocker");
    count = 0;
  }

  addEventListener("message", e => {
    if (typeof e.data?.potterBlocker !== "boolean" || !e.source || e.source === window) return;
    reported[e.data.potterBlocker ? "add" : "delete"](e.source);
    if (active) queue();
  });

  const obs = new MutationObserver(queue);
  function apply(next) {
    s = { ...PB_DEFAULTS, ...next };
    re = pbRegex(s);
    active = s.on && !s.allow.includes(location.hostname);
    obs.disconnect();
    if (!active) return reset();
    obs.observe(document, { childList: true, subtree: true, characterData: true,
      attributes: true, attributeFilter: ATTRS });
    queue();
  }
  chrome.storage.sync.get(PB_DEFAULTS).then(apply);
  chrome.storage.onChanged.addListener(() => chrome.storage.sync.get(PB_DEFAULTS).then(apply));
  if (top) chrome.runtime.onMessage.addListener((m, _, reply) => {
    if (m === "pb-status") reply({ count, host: location.hostname });
  });
})();
