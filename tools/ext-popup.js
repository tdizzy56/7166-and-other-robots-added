(function () {
  // SPIKE (293) is in beta: off until the user turns it on
  var KEY = 'nixSettings', DEF = { badge: true, phoenix: true, bruiser: true, spike: false, mods: true }, $ = function (id) { return document.getElementById(id); };
  var GKEY = 'nixGfx', GPRESETS = window.__nixGfxPresets || {};   // tools/gfx-presets.js
  var CHANGELOG = [
    { v: '0.8.1', t: 'Live graphics, bloom & changelog', items: [
      'Sky-based environment reflections and cool blue shadows when Graphics is on',
      'Bloom and colour grading post pass (warmth, saturation, contrast, vignette)',
      'Live sliders in the mod menu and in Settings > Display (no reload needed)',
      'Custom look, Reset button, and clickable version changelog in the mod menu'
    ] },
    { v: '0.8.0', t: 'Optional graphics overhaul', items: [
      'Graphics section in the mod menu with Golden hour and Daylight looks (off by default)',
      'Warm low sun, field-fitted shadows, and sky-gradient + sun-disc shader'
    ] },
    { v: '0.7.0', t: 'Bots in singleplayer', items: [
      'BOTS panel on the setup screen for up to 2 AI teammates and 3 opponents',
      'Driven by the FRSim learning bot by tdizzy56 (with permission); result guard active',
      'Status pill also reports physics worker patches'
    ] },
    { v: '0.6.0', t: 'GitHub models & auto-updating rules', items: [
      'Robot models download from GitHub on first use and cache (~0.2 MB extension)',
      'Auto-updating patch rules and new M logo in the menu, icon, and site navbar'
    ] },
    { v: '0.5.2', t: 'Worker path fix', items: [
      'Kept relative loader paths in the blob physics worker so matches start reliably'
    ] },
    { v: '0.5.1', t: 'Worker patching & SPIKE beta', items: [
      'Physics worker auto-patched; SPIKE (293) beta included (off by default)',
      'Redesigned mod menu'
    ] },
    { v: '0.5.0', t: 'Shape-based auto-patching', items: [
      'Hooks Turbopack and matches edits by shape across small game updates'
    ] },
    { v: '0.4.2', t: 'Game build 4ed1b885', items: [
      'Updated patch anchors for the 2026-11-27 game update'
    ] },
    { v: '0.4.1', t: 'Bruiser tuning', items: [
      'Bruiser (484) intake set to 30 bps and shooting to 7 bps'
    ] },
    { v: '0.4.0', t: 'Mod menu & status badge', items: [
      'Toolbar mod menu, site status pill, and leaderboard result guard'
    ] },
    { v: '0.3.0', t: 'Bruiser (484)', items: [
      'Added Roboforce 484 Bruiser from team CAD'
    ] },
    { v: '0.2.0', t: 'Phoenix (10989)', items: [
      'Initial extension adding BLAST Robotics 10989 Phoenix'
    ] }
  ];
  function renderChangelog(curVer) {
    var list = $('loglist'); list.textContent = '';
    CHANGELOG.forEach(function (entry) {
      var card = document.createElement('div'), top = document.createElement('div'), num = document.createElement('span'), title = document.createElement('span'), ul = document.createElement('ul');
      card.className = 'log-ver' + (entry.v === curVer ? ' cur' : '');
      top.className = 'lv-top'; num.className = 'lv-num'; num.textContent = 'v' + entry.v;
      title.className = 'lv-title'; title.textContent = entry.t;
      top.appendChild(num); top.appendChild(title); card.appendChild(top);
      ul.className = 'lv-items';
      entry.items.forEach(function (txt) { var li = document.createElement('li'); li.textContent = txt; ul.appendChild(li); });
      card.appendChild(ul); list.appendChild(card);
    });
  }
  var activeTab = null;
  function syncPageChangelog(open, curVer) {
    if (!activeTab || !SITE.test(activeTab.url || '')) return;
    chrome.scripting.executeScript({
      target: { tabId: activeTab.id },
      args: [open, curVer, CHANGELOG],
      func: function (show, cur, entries) {
        var ID = 'nix-changelog-modal', old = document.getElementById(ID);
        if (!show) { if (old) old.remove(); return; }
        if (old) old.remove();
        var wrap = document.createElement('div');
        wrap.id = ID;
        wrap.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.72);display:flex;align-items:center;justify-content:center;padding:20px;font-family:NixArchivo,"Segoe UI",system-ui,sans-serif';
        var box = document.createElement('div');
        box.style.cssText = 'width:min(480px,100%);max-height:82vh;display:flex;flex-direction:column;background:#0c0c0d;color:#f2f2f0;border:1px solid #28282c;box-shadow:0 20px 60px rgba(0,0,0,.75)';
        var head = document.createElement('div');
        head.style.cssText = 'display:flex;align-items:center;justify-content:space-between;padding:12px 14px;border-bottom:1px solid #28282c;background:#151517';
        var title = document.createElement('div');
        title.style.cssText = 'font:800 13px/1 NixArchivo,"Segoe UI",system-ui,sans-serif;text-transform:uppercase;letter-spacing:.08em';
        title.textContent = 'FRS Mods — Changelog';
        var closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.textContent = 'Close';
        closeBtn.style.cssText = 'background:#1c1c1f;color:#f2f2f0;border:1px solid #3a3a40;padding:5px 10px;font:700 11px/1 ui-monospace,Consolas,monospace;text-transform:uppercase;letter-spacing:.06em;cursor:pointer';
        head.appendChild(title); head.appendChild(closeBtn); box.appendChild(head);
        var list = document.createElement('div');
        list.style.cssText = 'overflow-y:auto;padding:12px 14px;display:flex;flex-direction:column;gap:8px';
        entries.forEach(function (entry) {
          var isCur = entry.v === cur;
          var card = document.createElement('div');
          card.style.cssText = 'border:1px solid ' + (isCur ? '#facc15' : '#28282c') + ';background:#151517';
          var top = document.createElement('div');
          top.style.cssText = 'display:flex;align-items:center;gap:9px;padding:8px 10px;border-bottom:1px solid #28282c;background:#1c1c1f';
          var num = document.createElement('span');
          num.style.cssText = 'padding:3px 6px;font:700 11px/1 ui-monospace,Consolas,monospace;' + (isCur ? 'background:#facc15;color:#0c0c0d;border:1px solid #facc15' : 'background:#151517;color:#f2f2f0;border:1px solid #3a3a40');
          num.textContent = 'v' + entry.v;
          var t = document.createElement('span');
          t.style.cssText = 'font:700 12px/1.2 NixArchivo,"Segoe UI",system-ui,sans-serif;text-transform:uppercase;letter-spacing:.03em';
          t.textContent = entry.t;
          top.appendChild(num); top.appendChild(t); card.appendChild(top);
          var ul = document.createElement('ul');
          ul.style.cssText = 'list-style:none;padding:8px 10px 9px;margin:0';
          entry.items.forEach(function (txt, idx) {
            var li = document.createElement('li');
            li.style.cssText = 'position:relative;padding-left:13px;font:500 12px/1.45 NixArchivo,"Segoe UI",system-ui,sans-serif;color:#8a8a90;' + (idx ? 'margin-top:4px' : '');
            var sq = document.createElement('span');
            sq.style.cssText = 'position:absolute;left:0;top:6px;width:5px;height:5px;background:' + (isCur ? '#facc15' : '#55555b');
            li.appendChild(sq); li.appendChild(document.createTextNode(txt)); ul.appendChild(li);
          });
          card.appendChild(ul); list.appendChild(card);
        });
        box.appendChild(list); wrap.appendChild(box);
        function dismiss() { wrap.remove(); document.removeEventListener('keydown', onKey); }
        function onKey(e) { if (e.key === 'Escape') dismiss(); }
        closeBtn.onclick = dismiss;
        wrap.onclick = function (e) { if (e.target === wrap) dismiss(); };
        document.addEventListener('keydown', onKey);
        document.documentElement.appendChild(wrap);
      }
    }).catch(function () { });
  }
  function toggleChangelog(force, curVer) {
    var open = force !== undefined ? !!force : !document.body.classList.contains('log-open');
    document.body.classList.toggle('log-open', open);
    $('ver').classList.toggle('open', open);
    $('ver').setAttribute('aria-expanded', open ? 'true' : 'false');
    window.scrollTo(0, 0);
    syncPageChangelog(open, curVer || chrome.runtime.getManifest().version);
  }
  var SITE = /^https:\/\/rebuilt\.frsim\.com\//, chrome_ = typeof chrome !== 'undefined' && chrome.storage ? chrome : null;
  function tab() { return new Promise(function (res) { chrome.tabs.query({ active: true, currentWindow: true }, function (t) { res(t && t[0]); }); }); }
  function load() { return new Promise(function (res) { chrome.storage.local.get([KEY, 'nixUpdate', GKEY], function (r) { res({ s: Object.assign({}, DEF, r && r[KEY]), up: r && r.nixUpdate, g: r && r[GKEY] }); }); }); }
  function save(s) { var o = {}; o[KEY] = s; chrome.storage.local.set(o); }
  function saveGfx(g) { var o = {}; o[GKEY] = g; chrome.storage.local.set(o); }
  var changed = function () { $('hint').classList.add('show'); };
  var dim = function () { ['phoenix', 'bruiser', 'spike'].forEach(function (k) { $(k).closest('.robot').classList.toggle('off', !$(k).checked || !$('master').checked); }); };
  var cmp = function (a, b) { a = String(a).replace(/^v/, '').split('.').map(Number); b = String(b).replace(/^v/, '').split('.').map(Number); for (var i = 0; i < 3; i++) { if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) - (b[i] || 0); } return 0; };
  // status card: one line per patched part or model, with a mark
  function setStatus(k, text, lines) {
    var el = $('status'); el.className = k + (el.classList.contains('open') ? ' open' : ''); $('stext').textContent = text;
    var d = $('lines'); d.innerHTML = '';
    (lines || []).forEach(function (l) {
      var m = /^(OK|ERROR|UPDATE|rules:)\s*(.*)$/.exec(l), row = document.createElement('div'), b = document.createElement('b'), sp = document.createElement('span');
      var kind = m ? m[1] : '', rest = m ? m[2] : l;
      row.className = 'ln ' + (kind === 'OK' ? 'y' : kind === 'ERROR' ? 'n' : 'i'); b.textContent = kind === 'OK' ? 'OK' : kind === 'ERROR' ? '!!' : '--';
      if (kind === 'rules:') rest = 'Rules: ' + rest;
      var f = /^([\w-]+\.js)(.*)$/.exec(rest); if (f) { var c = document.createElement('span'); c.className = 'code'; c.textContent = f[1]; sp.appendChild(c); sp.appendChild(document.createTextNode(f[2])); } else sp.textContent = rest;
      row.appendChild(b); row.appendChild(sp); d.appendChild(row);
    });
    if (!d.children.length) d.innerHTML = '<div class="ln i"><b>--</b><span>No details yet.</span></div>';
  }
  async function init() {
    var ver = chrome.runtime.getManifest().version;
    var verEl = $('ver'), vtxt = document.createElement('span'), vchev = document.createElement('span');
    vtxt.className = 'vtxt'; vtxt.textContent = 'v' + ver + ' / REBUILT';
    vchev.className = 'vchev'; vchev.textContent = '▾';
    verEl.textContent = ''; verEl.appendChild(vtxt); verEl.appendChild(vchev);
    renderChangelog(ver);
    verEl.onclick = function () { toggleChangelog(undefined, ver); };
    $('logclose').onclick = function () { toggleChangelog(false, ver); };
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && document.body.classList.contains('log-open')) { e.preventDefault(); toggleChangelog(false, ver); } });
    var L = await load(), s = L.s;
    if (L.up && L.up.tag && cmp(L.up.tag, ver) > 0) { var u = $('update'); u.textContent = L.up.tag + ' →'; u.href = L.up.url; u.style.display = 'inline-flex'; }
    ['badge', 'phoenix', 'bruiser', 'spike'].forEach(function (k) { $(k).checked = s[k] !== false; $(k).onchange = function () { s[k] = $(k).checked; save(s); changed(); dim(); }; });
    // graphics overhaul: on/off plus a named look (the values the page-side tools/ext-gfx.js reads)
    var g = Object.assign({ on: false, preset: 'golden' }, L.g || {});
    // sliders: [setting, display format]. Changes reach the page live (bridge -> page attribute -> tools/ext-gfx.js); a match picks them up without a reload.
    var SL = { azimuth: function (v) { return v + '°'; }, sunElevDeg: function (v) { return v + '°'; }, sunIntensity: function (v) { return (+v).toFixed(1); }, exposure: function (v) { return (+v).toFixed(2); }, envGain: function (v) { return (+v).toFixed(1); }, fogFar: function (v) { return v + 'm'; },
      bloom: function (v) { return (+v).toFixed(2); }, saturation: function (v) { return (+v).toFixed(2); }, contrast: function (v) { return (+v).toFixed(2); }, warmth: function (v) { return (v > 0 ? '+' : '') + (+v).toFixed(2); }, vignette: function (v) { return (+v).toFixed(2); } };
    var SLDEF = { azimuth: 45, sunElevDeg: 4, sunIntensity: 2.6, exposure: 1.05, envGain: 3, fogFar: 140, bloom: 0, saturation: 1, contrast: 1, warmth: 0, vignette: 0 };
    function showSliders() {
      $('gfxsliders').classList.toggle('show', !!g.on);
      Object.keys(SL).forEach(function (k) { var v = g[k] != null ? g[k] : SLDEF[k]; $('sl-' + k).value = v; $('ov-' + k).textContent = SL[k](v); });
    }
    // the shadow light sits a little above the visible sun (the game's own design: 4 and 15 degrees); keep that relation when the sun moves
    function shadowFor(sun) { return Math.min(75, +sun + Math.max(3, 11 - Math.max(0, sun - 30) * 0.8)); }
    $('gfx').checked = !!g.on; $('gfxpreset').value = g.preset || 'golden'; showSliders();
    $('gfx').onchange = function () {
      var p = $('gfxpreset').value;
      g = $('gfx').checked ? Object.assign({}, p === 'custom' ? g : GPRESETS[p], { on: true, preset: p }) : Object.assign({}, g, { on: false });
      saveGfx(g); showSliders();   // live: no reload needed
    };
    $('gfxpreset').onchange = function () {
      var p = $('gfxpreset').value;
      g = p === 'custom' ? Object.assign({}, g, { on: true, preset: 'custom' }) : Object.assign({}, GPRESETS[p]);
      saveGfx(g); $('gfx').checked = true; showSliders();
    };
    Object.keys(SL).forEach(function (k) {
      $('sl-' + k).oninput = function () {
        var v = +$('sl-' + k).value; $('ov-' + k).textContent = SL[k](v);
        g = Object.assign({}, g, { on: true, preset: 'custom' }); g[k] = v;
        if (k === 'sunElevDeg') g.shadowElevDeg = shadowFor(v);
        $('gfxpreset').value = 'custom'; $('gfx').checked = true; saveGfx(g);
      };
    });
    $('gfxreset').onclick = function () {
      var base = GPRESETS[g.preset === 'custom' ? 'golden' : g.preset] || GPRESETS.golden;
      g = Object.assign({}, base); saveGfx(g); $('gfxpreset').value = g.preset; showSliders();
    };
    var en = await chrome.declarativeNetRequest.getEnabledRulesets(); $('master').checked = s.mods !== false && en.indexOf('nix') >= 0;
    $('master').onchange = async function () { s.mods = $('master').checked; save(s); await chrome.declarativeNetRequest.updateEnabledRulesets(s.mods ? { enableRulesetIds: ['nix'] } : { disableRulesetIds: ['nix'] }); changed(); dim(); };
    dim();
    $('status').onclick = function () { var o = !$('status').classList.contains('open'); $('status').classList.toggle('open', o); $('detail').classList.toggle('open', o); };
    var t = await tab();
    activeTab = t;
    $('reload').onclick = function () { if (t && SITE.test(t.url || '')) chrome.tabs.reload(t.id, { bypassCache: true }); else chrome.tabs.create({ url: 'https://rebuilt.frsim.com/' }); window.close(); };
    $('open').onclick = function () { chrome.tabs.create({ url: 'https://rebuilt.frsim.com/' }); window.close(); };
    if (!t || !SITE.test(t.url || '')) { setStatus('warn', 'Open rebuilt.frsim.com to see the status', []); return; }
    try {
      var r = await chrome.scripting.executeScript({ target: { tabId: t.id }, func: function () { return document.documentElement.getAttribute('data-nix-status'); } });
      var st = r && r[0] && r[0].result ? JSON.parse(r[0].result) : null;
      if (st) setStatus(st.k, st.t, st.d || []); else setStatus('warn', 'No status from the page yet: reload it', []);
    } catch (e) { setStatus('warn', 'Could not read the page status', [String(e && e.message || e)]); }
  }
  if (chrome_) init();
})();
