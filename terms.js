// Potter Blocker. Copyright (C) 2026 Ryanne Brettle
// SPDX-License-Identifier: GPL-3.0-or-later

// Edit these lists to change what is blocked by default.
// A space also matches - _ + . %20 or nothing, so web addresses are caught too.
const PB_TERMS = [
  "harry potter", "hogwarts", "hogsmeade", "wizarding world", "pottermore", "potterhead", "potterheads",
  "gryffindor", "slytherin", "hufflepuff", "ravenclaw", "quidditch", "voldemort",
  "dumbledore", "hermione granger", "ron weasley", "severus snape", "hagrid",
  "warner bros studio tour", "azkaban", "diagon alley", "butterbeer", "muggle", "muggles",
  "fantastic beasts", "cursed child",
  // titles that skip the name
  "finding harry", "deathly hallows", "goblet of fire", "half blood prince", "chamber of secrets"
];
// Matched anywhere inside a link or image address, for ads whose words are baked into a picture.
const PB_LINKS = [
  "wbstudiotour", "studiotourlondon", "harry[-_+.]?potter", "hogwarts", "wizarding[-_+.]?world", "pottermore"
];
const PB_LINK_RE = new RegExp(PB_LINKS.join("|"), "i");
// Only used when "Also block the author" is on.
const PB_AUTHOR = ["rowling", "robert galbraith"];
const PB_DEFAULTS = { on: true, author: false, shield: true, extra: [], allow: [] };

function pbRegex(s) {
  const all = [...PB_TERMS, ...(s.author ? PB_AUTHOR : []), ...s.extra].map(t => t.trim()).filter(Boolean);
  const body = all.map(t => t.split(/\s+/)
    .map(w => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("(?:[\\s\\-_+.]|%20)*")).join("|");
  return new RegExp("(?<![\\p{L}])(?:" + body + ")(?![\\p{L}])", "giu");
}
