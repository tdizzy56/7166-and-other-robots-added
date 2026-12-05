// Desktop replacement for the extension's bridge.js: the page-side mods (guard.js) read their settings from attributes on <html>.
// The extension keeps those in chrome.storage; here they live in the page's own localStorage, which the desktop app's browser profile keeps between runs.
// Runs before guard.js, in the page, on every load of the game. Nothing here leaves the machine except the two GitHub reads below (same as the extension).
(function () {
  'use strict';
  if (window.__nixDesktopShim) return; window.__nixDesktopShim = 1;
  var DEF = { badge: true, phoenix: true, bruiser: true, spike: true };
  var REPO = 'vrobot-2/nix-10989-rebuilt-sim', RAW = 'https://raw.githubusercontent.com/' + REPO + '/master/dist/patches.json';
  var get = function (k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  var set = function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };
  var put = function (name, v) { try { var h = document.documentElement; if (!h) return; if (v == null) h.removeAttribute(name); else if (h.getAttribute(name) !== v) h.setAttribute(name, v); } catch (e) { } };
  // "Mods on" is read by the guard from this key before the game loads
  var cur = Object.assign({}, DEF, get('nixSettings') || {});
  try { localStorage.setItem('nixModsOff', cur.mods === false ? '1' : '0'); } catch (e) { }
  function apply() {
    cur = Object.assign({}, DEF, get('nixSettings') || {});
    put('data-nix-settings', JSON.stringify(cur));
    var g = get('nixGfx'); if (g) put('data-nix-gfx', JSON.stringify(g));
    var p = get('nixPatches'); if (p && p.format === 1) put('data-nix-patches', JSON.stringify(p));
  }
  apply();
  setInterval(apply, 1000);   // the site re-renders its root element and can drop foreign attributes
  // saves from the in-game Display settings panel (graphics sliders)
  window.addEventListener('nix-gfx-save', function (e) { try { set('nixGfx', JSON.parse(e.detail)); } catch (x) { } });
  // the desktop app's menu changes settings through this
  window.__nixDesktopSet = function (patch) { var s = Object.assign({}, get('nixSettings') || {}, patch); set('nixSettings', s); try { localStorage.setItem('nixModsOff', s.mods === false ? '1' : '0'); } catch (e) { } apply(); };
  // published patch rules (GitHub, at most every 30 minutes); used on the next load, like the extension
  var last = +localStorage.getItem('nixChecked') || 0;
  if (Date.now() - last > 30 * 60 * 1000) {
    try { localStorage.setItem('nixChecked', String(Date.now())); } catch (e) { }
    fetch(RAW, { cache: 'no-store' }).then(function (x) { return x.ok ? x.json() : null; }).then(function (p) { if (p && p.format === 1 && Array.isArray(p.sets)) set('nixPatches', p); }).catch(function () { });
  }
  // what the desktop app may show as a Discord status (read by the app, never sent by the page). Only coarse facts, no names.
  window.__nixPresence = function () {
    try {
      var t = (document.body && document.body.innerText) || '', s = cur, bots = get('nixBots'), team = /Robot (10989|484|293)\b/.exec(t);
      return JSON.stringify({ modsOn: s.mods !== false, mod: !!window.__nixActive, team: team ? +team[1] : null, bots: bots && bots.on ? ((bots.mine || []).length + (bots.theirs || []).length) : 0, path: location.pathname, vis: document.visibilityState });
    } catch (e) { return '{}'; }
  };
})();

// ---- custom window bar: floats over the page (no colours of its own), so the page background never has to be matched ----
(function () {
  const cmd = c => { try { location.href = 'frsmods-cmd://' + c; } catch (e) { } };   // the app catches the navigation and cancels it; no IPC is exposed to the page
  const build = () => {
    if (/Android|iPhone|iPad/i.test(navigator.userAgent)) return;   // phones have no window bar
    if (document.getElementById('nix-winbar') || !document.documentElement) return;
    const bar = document.createElement('div'); bar.id = 'nix-winbar';
    bar.style.cssText = 'position:fixed;top:0;left:0;right:0;height:0;z-index:2147483646;pointer-events:none;user-select:none';
    const drag = document.createElement('div');
    drag.style.cssText = 'position:absolute;top:0;left:0;right:150px;height:9px;pointer-events:auto;cursor:default';
    drag.addEventListener('mousedown', e => { if (e.button === 0 && e.detail < 2) cmd('drag'); });
    drag.addEventListener('dblclick', () => cmd('max'));
    const grp = document.createElement('div');
    grp.style.cssText = 'position:absolute;top:0;right:0;display:flex;pointer-events:auto;opacity:.55;transition:opacity .15s';
    grp.onmouseenter = () => grp.style.opacity = 1; grp.onmouseleave = () => grp.style.opacity = .55;
    [['min', '–'], ['max', '□'], ['close', '✕']].forEach(([c, t]) => {
      const b = document.createElement('div'); b.textContent = t;
      b.style.cssText = 'width:44px;height:26px;display:flex;align-items:center;justify-content:center;color:#fff;font:13px system-ui,Segoe UI,sans-serif;background:rgba(0,0,0,.25);cursor:default';
      b.onmouseenter = () => b.style.background = c === 'close' ? '#e81123' : 'rgba(255,255,255,.18)'; b.onmouseleave = () => b.style.background = 'rgba(0,0,0,.25)';
      b.addEventListener('click', () => cmd(c)); grp.appendChild(b);
    });
    // Discord Rich Presence toggle (off by default, remembered): sends only coarse facts, never names
    let rpc = localStorage.getItem('nixRpc') === '1', lastSent = '';
    const rb = document.createElement('div'); rb.textContent = '●';
    const paint = () => { rb.style.color = rpc ? '#5865F2' : '#fff'; rb.title = 'Discord Rich Presence: ' + (rpc ? 'on' : 'off') + ' (shows only that you are playing FRS Mods)'; };
    rb.style.cssText = 'width:44px;height:26px;display:flex;align-items:center;justify-content:center;font:13px system-ui,sans-serif;background:rgba(0,0,0,.25);cursor:default'; paint();
    rb.onclick = () => { rpc = !rpc; localStorage.setItem('nixRpc', rpc ? '1' : '0'); paint(); lastSent = ''; if (!rpc) cmd('presence-off'); else push(); };
    // optional: a Spectate button on the Discord status, linking to your multiplayer room (only while in one). Off by default.
    const sb = document.createElement('div'); sb.textContent = '▶';
    const paintS = () => { sb.style.color = localStorage.getItem('nixRpcSpec') === '1' ? '#5865F2' : '#fff'; sb.title = 'Rich Presence Spectate button: ' + (localStorage.getItem('nixRpcSpec') === '1' ? 'on' : 'off') + ' (adds a link to join your multiplayer room to your Discord status)'; };
    sb.style.cssText = rb.style.cssText; paintS();
    sb.onclick = () => { localStorage.setItem('nixRpcSpec', localStorage.getItem('nixRpcSpec') === '1' ? '0' : '1'); paintS(); lastSent = ''; push(); };
    grp.insertBefore(sb, grp.firstChild); grp.insertBefore(rb, grp.firstChild);
    const up = document.createElement('div'); up.style.cssText = 'display:none;height:26px;align-items:center;padding:0 12px;color:#fff;background:#2a7d46;font:600 11px system-ui,Segoe UI,sans-serif;cursor:pointer';
    up.onclick = () => { if (window.__nixUpdate) cmd('open-update?u=' + encodeURIComponent(window.__nixUpdate.url)); };
    setInterval(() => { if (window.__nixUpdate) { up.textContent = 'Update ' + window.__nixUpdate.tag + ' available'; up.style.display = 'flex'; } }, 2000);
    grp.insertBefore(up, grp.firstChild);
    bar.appendChild(drag); bar.appendChild(grp); document.documentElement.appendChild(bar);
  };
  // the 4-character room code of the multiplayer match you are in: from the address (?room=CODE) or from a "room/code" label on the page
  const roomCode = () => { try { const m = /[?&](?:room|r)=([A-HJ-NP-Z2-9]{4})\b/i.exec(location.search) || /\b(?:room|code|invite)\b[^A-Za-z0-9]{0,8}([A-HJ-NP-Z2-9]{4})\b/i.exec((document.body && document.body.innerText) || ''); return m ? m[1].toUpperCase() : ''; } catch (e) { return ''; } };
  const push = () => { try { if (localStorage.getItem('nixRpc') !== '1') return; const p = JSON.parse(window.__nixPresence ? window.__nixPresence() : '{}'), inGame = p.path && p.path !== '/' && !/^\/(settings|leaderboard|replays)/.test(p.path), code = roomCode(), mp = !!code;
    const q = 'frsmods-cmd://presence?d=' + encodeURIComponent(mp ? 'In a multiplayer match' : inGame ? 'In a match' : 'In the menus') + '&s=' + encodeURIComponent(p.modsOn === false ? 'Vanilla' : 'Mods on' + (p.bots ? ' with bots' : '')); const q2 = q + (mp && localStorage.getItem('nixRpcSpec') === '1' ? '&u=' + encodeURIComponent(location.origin + '/?room=' + code) : ''); if (q2 !== lastSent) { lastSent = q2; location.href = q2; } } catch (e) { } };
  setInterval(push, 15000); setTimeout(push, 4000);
  setInterval(build, 1000); document.addEventListener('DOMContentLoaded', build); build();   // React can drop foreign nodes: put it back
})();
