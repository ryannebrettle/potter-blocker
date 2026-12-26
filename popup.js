// Potter Blocker. Copyright (C) 2026 Ryanne Brettle
// SPDX-License-Identifier: GPL-3.0-or-later

const $ = id => document.getElementById(id);
(async () => {
  const s = await chrome.storage.sync.get(PB_DEFAULTS);
  for (const k of ["on", "shield", "author"]) {
    $(k).checked = s[k];
    $(k).onchange = () => chrome.storage.sync.set({ [k]: $(k).checked });
  }
  $("extra").value = s.extra.join("\n");
  $("extra").oninput = () => {
    clearTimeout(window.t);
    window.t = setTimeout(() => chrome.storage.sync.set({
      extra: $("extra").value.split("\n").map(x => x.trim()).filter(x => x.length > 1) }), 300);
  };
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const { count, host } = await chrome.tabs.sendMessage(tab.id, "pb-status");
    $("status").textContent = `${count} blocked on this page`;
    $("siteRow").hidden = false;
    $("site").checked = s.allow.includes(host);
    $("site").onchange = async () => {
      const { allow } = await chrome.storage.sync.get(PB_DEFAULTS);
      const rest = allow.filter(h => h !== host);
      chrome.storage.sync.set({ allow: $("site").checked ? [...rest, host] : rest });
    };
  } catch { /* browser pages can't be scanned */ }
})();
