// Runs in the extension's isolated world: copies the mod menu's settings into an attribute on <html> so the page-side guard (MAIN world) can read them.
// The site re-renders its root element and can drop foreign attributes, so the attribute is put back every second.
(function () {
  var KEY = 'nixSettings', DEF = { badge: true, phoenix: true, bruiser: true, spike: true, thunder: true, fim: true }, cur = null;   // SPIKE (293) is on by default (turn it off in the mod menu)
  // settings are published only once the saved ones are read (cur stays null until then), so a saved "SPIKE off" never shows SPIKE briefly
  function apply(s) { if (s) cur = Object.assign({}, DEF, s); try { var h = document.documentElement; h.setAttribute('data-nix-ext-id', chrome.runtime.id); if (cur) { var v = JSON.stringify(cur); if (h.getAttribute('data-nix-settings') !== v) h.setAttribute('data-nix-settings', v); } } catch (e) { } try { if (cur) localStorage.setItem('nixModsOff', cur.mods === false ? '1' : '0'); } catch (e) { } }   // read by the guard before the game loads
  // one-time migration (v2): SPIKE was off by default in beta, so a saved spike:false from before is the old default, not a choice; later opt-outs are kept
  function migrate(s) { if (s && !(s.v >= 2)) { if (s.spike === false) s.spike = true; s.v = 2; var o = {}; o[KEY] = s; try { chrome.storage.local.set(o); } catch (e) { } } return s; }
  apply();
  try {
    chrome.storage.local.get(KEY, function (r) { apply(migrate(r && r[KEY]) || DEF); });
    chrome.storage.onChanged.addListener(function (c, area) { if (area === 'local' && c[KEY]) apply(c[KEY].newValue); });
  } catch (e) { apply(DEF); }
  setInterval(function () { apply(); }, 1000);   // re-apply the current settings (the site can drop the attribute); never pass the timer's arguments
})();

// ---- graphics settings (data-nix-gfx, read by tools/ext-gfx.js in the page) ----
(function () {
  var KEY = 'nixGfx';
  function put(g) {
    if (!g) return;
    try {
      var h = document.documentElement, v = JSON.stringify(g);
      if (h.getAttribute('data-nix-gfx') !== v) h.setAttribute('data-nix-gfx', v);
      localStorage.setItem('nixGfx', v);
    } catch (e) { }
  }
  // saves from the in-game Display settings panel
  window.addEventListener('nix-gfx-save', function (e) { try { var o = {}; o[KEY] = JSON.parse(e.detail); chrome.storage.local.set(o); } catch (x) { } });
  try {
    chrome.storage.local.get(KEY, function (r) { put(r && r[KEY]); });
    chrome.storage.onChanged.addListener(function (c, area) { if (area === 'local' && c[KEY]) put(c[KEY].newValue); });
  } catch (e) { }
})();

// ---- published patch rules and release check (GitHub, at most every 30 minutes) ----
// The rules (dist/patches.json in the repo) are used on the next page load when they were built for this extension version;
// a newer release (new robots, a game rewrite) is shown on the status pill as "update available". This copy (7166 + the FIM field winners) checks
// its own repo, so the pill never offers the original author's release, which does not have these robots.
(function () {
  var REPO = 'tdizzy56/7166-and-other-robots-added', RAW = 'https://raw.githubusercontent.com/' + REPO + '/master/dist/patches.json', API = 'https://api.github.com/repos/' + REPO + '/releases/latest';
  var ver = chrome.runtime.getManifest().version;
  var cmp = function (a, b) { a = String(a).replace(/^v/, '').split('.').map(Number); b = String(b).replace(/^v/, '').split('.').map(Number); for (var i = 0; i < 3; i++) { if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) - (b[i] || 0); } return 0; };
  var put = function (name, v) { try { var h = document.documentElement; if (v == null) h.removeAttribute(name); else if (h.getAttribute(name) !== v) h.setAttribute(name, v); } catch (e) { } };
  chrome.storage.local.get(['nixPatches', 'nixUpdate', 'nixChecked'], function (r) {
    if (r.nixPatches && r.nixPatches.format === 1) put('data-nix-patches', JSON.stringify(r.nixPatches));
    if (r.nixUpdate && cmp(r.nixUpdate.tag, ver) > 0) put('data-nix-update', JSON.stringify(r.nixUpdate));
    setInterval(function () { if (r.nixPatches && r.nixPatches.format === 1) put('data-nix-patches', JSON.stringify(r.nixPatches)); if (r.nixUpdate && cmp(r.nixUpdate.tag, ver) > 0) put('data-nix-update', JSON.stringify(r.nixUpdate)); }, 1000);
    if (r.nixChecked && Date.now() - r.nixChecked < 30 * 60 * 1000) return;
    chrome.storage.local.set({ nixChecked: Date.now() });
    fetch(RAW, { cache: 'no-store' }).then(function (x) { return x.ok ? x.json() : null; }).then(function (p) { if (p && p.format === 1 && Array.isArray(p.sets)) chrome.storage.local.set({ nixPatches: p }); }).catch(function () { });
    fetch(API, { headers: { Accept: 'application/vnd.github+json' } }).then(function (x) { return x.ok ? x.json() : null; }).then(function (j) { if (j && j.tag_name) chrome.storage.local.set({ nixUpdate: { tag: j.tag_name, url: j.html_url } }); }).catch(function () { });
  });
})();
