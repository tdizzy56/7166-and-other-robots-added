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
  const SANS = 'system-ui,Segoe UI,sans-serif', MONO = 'ui-monospace,Consolas,monospace';
  const CH = (n) => 'polygon(0 0,calc(100% - ' + n + 'px) 0,100% ' + n + 'px,100% 100%,' + n + 'px 100%,0 calc(100% - ' + n + 'px))';   // chamfered corners, the brand shape
  const BAR_H = 34, BTN_W = 50;
  let lastSent = '';
  // Rich Presence and the Spectate button are ON by default while Discord is running (the app sets window.__nixDiscord); a choice made in the panel is remembered and wins
  const get = k => { const v = localStorage.getItem(k); return v === null ? !!window.__nixDiscord : v === '1'; }, set = (k, v) => localStorage.setItem(k, v ? '1' : '0');

  // ---- Discord Rich Presence (off by default). Sends only coarse facts; the page never talks to Discord itself ----
  // the 4-character room code of the multiplayer match you are in: from the address (?room=CODE) or from a "room/code" label on the page
  const roomCode = () => { try { const m = /[?&](?:room|r)=([A-HJ-NP-Z2-9]{4})\b/i.exec(location.search) || /\b(?:room|code|invite)\b[^A-Za-z0-9]{0,8}([A-HJ-NP-Z2-9]{4})\b/i.exec((document.body && document.body.innerText) || ''); return m ? m[1].toUpperCase() : ''; } catch (e) { return ''; } };
  const push = () => {
    try {
      if (!get('nixRpc')) return;
      const p = JSON.parse(window.__nixPresence ? window.__nixPresence() : '{}'), inGame = p.path && p.path !== '/' && !/^\/(settings|leaderboard|replays)/.test(p.path), code = roomCode(), mp = !!code;
      const q = 'frsmods-cmd://presence?d=' + encodeURIComponent(mp ? 'In a multiplayer match' : inGame ? 'In a match' : 'In the menus') + '&s=' + encodeURIComponent(p.modsOn === false ? 'Vanilla' : 'Mods on' + (p.bots ? ' with bots' : ''));
      const q2 = q + (mp && get('nixRpcSpec') ? '&u=' + encodeURIComponent(location.origin + '/?room=' + code) : '');
      if (q2 !== lastSent) { lastSent = q2; location.href = q2; }
    } catch (e) { }
  };

  const GEAR = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
  const ICON = { min: '<svg width="14" height="14" viewBox="0 0 14 14"><path d="M2 7h10" stroke="currentColor" stroke-width="1.6"/></svg>', max: '<svg width="14" height="14" viewBox="0 0 14 14"><rect x="2.5" y="2.5" width="9" height="9" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>', close: '<svg width="14" height="14" viewBox="0 0 14 14"><path d="M2.5 2.5l9 9M11.5 2.5l-9 9" stroke="currentColor" stroke-width="1.6"/></svg>' };

  const build = () => {
    if (/Android|iPhone|iPad/i.test(navigator.userAgent)) return;   // phones have no window bar
    if (document.getElementById('nix-winbar') || !document.documentElement) return;
    const bar = document.createElement('div'); bar.id = 'nix-winbar';
    bar.style.cssText = 'position:fixed;top:0;left:0;right:0;height:0;z-index:2147483646;pointer-events:none;user-select:none;font-family:' + SANS;
    const drag = document.createElement('div');
    drag.style.cssText = 'position:absolute;top:0;left:0;right:' + (BTN_W * 4 + 8) + 'px;height:12px;pointer-events:auto;cursor:default';
    drag.addEventListener('mousedown', e => { if (e.button === 0 && e.detail < 2) cmd('drag'); });
    drag.addEventListener('dblclick', () => cmd('max'));

    const grp = document.createElement('div');
    grp.style.cssText = 'position:absolute;top:0;right:0;display:flex;pointer-events:auto;opacity:.7;transition:opacity .15s';
    grp.onmouseenter = () => grp.style.opacity = 1; grp.onmouseleave = () => grp.style.opacity = .7;
    const mk = (html, title, hover, onclick) => {
      const b = document.createElement('div'); b.innerHTML = html; b.title = title;
      b.style.cssText = 'width:' + BTN_W + 'px;height:' + BAR_H + 'px;display:flex;align-items:center;justify-content:center;color:#fff;background:rgba(0,0,0,.3);cursor:default;transition:background .12s,color .12s';
      b.onmouseenter = () => b.style.background = hover; b.onmouseleave = () => { b.style.background = panelOpen && b === gear ? 'rgba(250,204,21,.22)' : 'rgba(0,0,0,.3)'; };
      b.addEventListener('click', onclick); return b;
    };

    // ---- settings panel (opens from the gear): Rich Presence options live here ----
    let panelOpen = false, panel = null;
    const toggleRow = (title, desc, key, onChange) => {
      const row = document.createElement('div'); row.style.cssText = 'display:flex;gap:14px;align-items:flex-start;padding:12px 0;border-top:1px solid #2a2a2e;cursor:pointer';
      const txt = document.createElement('div'); txt.style.cssText = 'flex:1';
      txt.innerHTML = '<div style="font:700 13px ' + SANS + ';color:#f5f5f4">' + title + '</div><div style="font:12px/1.45 ' + SANS + ';color:#8a8a86;margin-top:3px">' + desc + '</div>';
      const sw = document.createElement('div'); sw.style.cssText = 'flex:none;width:44px;height:20px;margin-top:2px;transform:skewX(-20deg);position:relative;transition:background .15s';
      const knob = document.createElement('div'); knob.style.cssText = 'position:absolute;top:2px;width:16px;height:16px;background:#0c0c0d;transition:left .15s';
      sw.appendChild(knob);
      const paint = () => { const on = get(key); sw.style.background = on ? '#facc15' : '#3a3a3f'; knob.style.left = on ? '26px' : '2px'; knob.style.background = on ? '#0c0c0d' : '#8a8a86'; };
      paint(); row.onclick = () => { set(key, !get(key)); paint(); onChange(); refresh(); };
      row.appendChild(txt); row.appendChild(sw); return row;
    };
    const refresh = () => { if (!panel) return; const st = panel.querySelector('[data-st]'); if (st) st.textContent = get('nixRpc') ? 'ON: Discord shows what you are doing' : 'OFF: nothing is sent to Discord'; const sp = panel.querySelector('[data-sp]'); if (sp) sp.style.opacity = get('nixRpc') ? 1 : .45; };
    const openPanel = () => {
      panel = document.createElement('div'); panel.id = 'nix-winpanel';
      panel.style.cssText = 'position:fixed;top:' + (BAR_H + 6) + 'px;right:10px;width:320px;padding:16px 18px 6px 20px;background:#101012;border:1px solid #2e2e33;border-left:4px solid #F91418;color:#f5f5f4;pointer-events:auto;clip-path:' + CH(16) + ';z-index:2147483646;font-family:' + SANS + ';box-shadow:0 12px 40px rgba(0,0,0,.6)';
      panel.innerHTML = '<div style="display:flex;align-items:center;gap:9px"><i style="width:9px;height:9px;background:#F91418;transform:rotate(45deg);display:inline-block"></i><span style="font:700 11px ' + MONO + ';letter-spacing:.14em;color:#c4c4c0">DISCORD RICH PRESENCE</span></div>' +
        '<div data-st style="font:11px ' + MONO + ';color:#77776f;margin:8px 0 12px"></div>';
      panel.appendChild(toggleRow('Show my status', 'Shows only "In the menus", "In a match" or "In a multiplayer match" and "Mods on". Never names.', 'nixRpc', () => { lastSent = ''; if (!get('nixRpc')) cmd('presence-off'); else push(); }));
      const sp = toggleRow('Spectate button', 'Adds a button to your status that links to your multiplayer room, so friends can join. Only while you are in one.', 'nixRpcSpec', () => { lastSent = ''; push(); });
      sp.setAttribute('data-sp', ''); panel.appendChild(sp);
      const foot = document.createElement('div'); foot.style.cssText = 'padding:10px 0 12px;border-top:1px solid #2a2a2e;font:11px/1.5 ' + SANS + ';color:#5e5e5a'; foot.textContent = 'On by default while Discord is running (' + (window.__nixDiscord ? 'Discord found' : 'Discord not found') + '). Turn either off here and it stays off.'; panel.appendChild(foot);
      document.documentElement.appendChild(panel); panelOpen = true; gear.style.background = 'rgba(250,204,21,.22)'; gear.style.color = '#facc15'; refresh();
    };
    const closePanel = () => { if (panel) panel.remove(); panel = null; panelOpen = false; gear.style.background = 'rgba(0,0,0,.3)'; gear.style.color = '#fff'; };
    const gear = mk(GEAR, 'Settings', 'rgba(255,255,255,.18)', e => { e.stopPropagation(); panelOpen ? closePanel() : openPanel(); });
    document.addEventListener('mousedown', e => { if (panelOpen && panel && !panel.contains(e.target) && !gear.contains(e.target)) closePanel(); }, true);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && panelOpen) closePanel(); });

    // update pill (only when a newer release exists)
    const up = document.createElement('div'); up.style.cssText = 'display:none;height:' + BAR_H + 'px;align-items:center;padding:0 14px;color:#0c0c0d;background:#facc15;font:700 11px ' + MONO + ';letter-spacing:.06em;text-transform:uppercase;cursor:pointer';
    up.onclick = () => { if (window.__nixUpdate) cmd('open-update?u=' + encodeURIComponent(window.__nixUpdate.url)); };
    setInterval(() => { if (window.__nixUpdate) { up.textContent = 'Update ' + window.__nixUpdate.tag + ' available'; up.style.display = 'flex'; } }, 2000);

    grp.appendChild(up); grp.appendChild(gear);
    grp.appendChild(mk(ICON.min, 'Minimize', 'rgba(255,255,255,.18)', () => cmd('min')));
    grp.appendChild(mk(ICON.max, 'Maximize', 'rgba(255,255,255,.18)', () => cmd('max')));
    grp.appendChild(mk(ICON.close, 'Close', '#e81123', () => cmd('close')));
    bar.appendChild(drag); bar.appendChild(grp); document.documentElement.appendChild(bar);
  };
  setInterval(push, 15000); setTimeout(push, 4000);
  setInterval(build, 1000); document.addEventListener('DOMContentLoaded', build); build();   // React can drop foreign nodes: put it back
})();
