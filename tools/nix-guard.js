// ---- physics worker: the game starts it from its own small loader script; start it with our patch hook in front so the
// modules it loads (the roster among them) are patched too. The loader's steps are repeated here with full URLs. ----
(function () {
  'use strict';
  var OW = window.Worker; if (!OW || OW.__nixWrapped || typeof __nixWorkerSrc === 'undefined') return;
  var boot = function (u) {
    return '(function(){var o=new URL(' + JSON.stringify(u) + '),e=o.searchParams.get("params");if(!e&&o.hash.indexOf("#params=")===0)e=decodeURIComponent(o.hash.slice(8));if(!e)throw new Error("Missing worker bootstrap config");' +
      'var i=JSON.parse(e),n=function(r){return typeof i[r]==="string"?i[r]:""},t=Array.isArray(i[0])?i[0]:[],abs=function(p){return new URL(p,o.origin).toString()},a=t.length>0?t.shift():void 0;' +
      'Object.assign(self,{TURBOPACK_NEXT_CHUNK_URLS:t,TURBOPACK_ASSET_SUFFIX:n(1),TURBOPACK_CHUNK_BASE_PATH:n(2),NEXT_DEPLOYMENT_ID:n(3),NEXT_CLIENT_ASSET_SUFFIX:n(4)});' +
      'if(t.length>0||a){var l=t.map(abs);t.reverse();if(a)l.push(abs(a));importScripts.apply(self,l);}})();';
  };
  var W = function (url, opts) {
    var u = String(url && url.href ? url.href : url);
    try {
      if (/turbopack-worker-[\w-]+\.js/.test(u) && !(opts && opts.type === 'module')) {
        var abs = new URL(u, location.href).toString(), R = window.__nixPickRules ? window.__nixPickRules() : null;
        if (R || window.__nixRulesOff) {
          var code = 'self.__nixRules=' + JSON.stringify(R || null) + ';self.__nixRulesSrc=' + JSON.stringify(window.__nixRulesSrc || 'bundled') + ';self.__nixRulesOff=' + (window.__nixRulesOff ? 1 : 0) + ';\n' + __nixWorkerSrc + '\n' + boot(abs);
          var w = new OW(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })), opts); try { if (window.__nixBotsHook) window.__nixBotsHook(w); } catch (x) { } try { if (window.__nixLbHook) window.__nixLbHook(w); } catch (x) { } w.addEventListener('error', function (e) { try { window.__nixMods.errors.push('physics worker: ' + (e.message || 'failed to start') + (e.lineno ? ' (line ' + e.lineno + ')' : '')); } catch (x) { } }); return w;
        }
      }
    } catch (e) { try { (window.__nixMods.errors || []).push('worker patch: ' + String(e && e.message || e)); } catch (x) { } }
    return new OW(url, opts);
  };
  W.prototype = OW.prototype; W.__nixWrapped = 1; window.Worker = W;
})();

// NIX mod safety guard (runs in the page before the game). Once NIX is in use it stops anything that could send a result off the machine, and it hides the NIX card on screens that look like multiplayer or ranked (a text heuristic, not tested against the real multiplayer screen).
(function () {
  'use strict';
  if (window.__nixGuard) return; window.__nixGuard = 1;
  const warn = (w, u) => { try { console.warn('[nix] blocked ' + w + ' while the NIX robot is in use:', String(u).slice(0, 120)); } catch (e) { } };
  const on = () => !!window.__nixActive;
  const ALLOW = /\/account\/prefs/;
  // the mod's own leaderboard (tools/ext-leaderboard.js) may post; the game's never does while a mod robot is in use
  const LBU = typeof __nixLeaderboard !== 'undefined' && __nixLeaderboard && __nixLeaderboard.url ? String(__nixLeaderboard.url).replace(/\/+$/, '') + '/rest/v1/' : null;
  const allowed = u => ALLOW.test(u) || (!!LBU && String(u).indexOf(LBU) === 0);
  const of = window.fetch;
  window.fetch = function (i, o) {
    const m = String((o && o.method) || (i && i.method) || 'GET').toUpperCase(), u = typeof i === 'string' ? i : (i && i.url) || String(i);
    if (on() && m !== 'GET' && m !== 'HEAD' && !allowed(u)) { warn('fetch ' + m, u); return Promise.resolve(new Response('{"error":"blocked by the NIX mod"}', { status: 403, headers: { 'Content-Type': 'application/json' } })); }
    return of.apply(this, arguments);
  };
  const xo = XMLHttpRequest.prototype.open, xs = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (m, u) { this.__nix = [String(m).toUpperCase(), String(u)]; return xo.apply(this, arguments); };
  XMLHttpRequest.prototype.send = function () { const k = this.__nix; if (on() && k && k[0] !== 'GET' && k[0] !== 'HEAD' && !allowed(k[1])) { warn('xhr ' + k[0], k[1]); try { this.abort(); } catch (e) { } return; } return xs.apply(this, arguments); };
  if (navigator.sendBeacon) { const sb = navigator.sendBeacon.bind(navigator); navigator.sendBeacon = function (u) { if (on()) { warn('beacon', u); return false; } return sb.apply(null, arguments); }; }
  for (const n of ['WebSocket', 'WebTransport']) { const C = window[n]; if (!C) continue; window[n] = new Proxy(C, { construct(t, a, nt) { if (on()) { warn(n, a[0]); throw new Error('blocked by the NIX mod'); } return Reflect.construct(t, a, nt); } }); }
  // NIX in use: the setup screen shows "Robot 10989". Sticky until the page is reloaded.
  
  const tick = () => {
    const t = document.body ? document.body.innerText || '' : '';
    if (/Robot\s+(10989|484|293|7166)\b/.test(t)) window.__nixActive = true;
    const FIM = (typeof __nixBundled !== 'undefined' && __nixBundled.fim) || [];   // FIM 2026 field winners (restyled in-game robots)
    if (FIM.length && new RegExp('Robot\\s+(' + FIM.map(f => f.n).join('|') + ')\\b').test(t)) window.__nixActive = true;
    const other = /\b(multiplayer|ranked|room code|join a room|lobby)\b/i.test(t) && !/single\s*player/i.test(t);
    if (!document.body) return;
    for (const el of document.querySelectorAll('button,[role=button],a,div,li')) {
      const x = el.innerText || ''; if (x.length > 160) continue;
      const fimHit = FIM.find(f => new RegExp('\\b' + f.n + '\\b').test(x) && x.indexOf(f.name) >= 0);
      if (fimHit) { const cfg2 = (() => { try { return JSON.parse(document.documentElement.getAttribute('data-nix-settings') || '{}'); } catch (e) { return {}; } })(), hide2 = other || cfg2.fim === false; if (el.dataset.nixHidden !== (hide2 ? '1' : '0')) { el.dataset.nixHidden = hide2 ? '1' : '0'; el.style.display = hide2 ? 'none' : ''; } continue; }
      if (!/\b(10989|484|293|7166)\b/.test(x) || !/(NIX|Phoenix|BLAST|Bruiser|Roboforce|SPIKE|Red Thunder|Grapefruit)/.test(x)) continue;
      const robot = /\b10989\b/.test(x) ? 'phoenix' : /\b293\b/.test(x) ? 'spike' : /\b7166\b/.test(x) ? 'thunder' : 'bruiser', cfg = (() => { try { return JSON.parse(document.documentElement.getAttribute('data-nix-settings') || '{}'); } catch (e) { return {}; } })(), hide = other || cfg[robot] === false || (robot === 'spike' && !document.documentElement.hasAttribute('data-nix-settings'));   // SPIKE stays hidden until the saved settings are known
      if (el.dataset.nixHidden !== (hide ? '1' : '0')) { el.dataset.nixHidden = hide ? '1' : '0'; el.style.display = hide ? 'none' : ''; }
    }
  };
  setInterval(tick, 400);
})();

// ---- status badge: a small pill next to the site's logo (top left) that says whether the mods loaded ----
(function () {
  'use strict';
  try {
    if (window.__nixBadge) return; window.__nixBadge = 1;
    const start = Date.now(); let el = null, open = false;
    const COL = { ok: ['#0f3d24', '#1f8f55', '#b8f5d2'], bad: ['#4a1414', '#c0392b', '#ffd0cb'], warn: ['#4a3a10', '#c99a1c', '#ffe9a8'], wait: ['#1d2430', '#4a5568', '#cbd5e1'] };
    const state = () => {
      const S = window.__nixMods || { chunks: {}, models: {}, errors: [] }, ch = Object.entries(S.chunks || {}), badC = ch.filter(e => !/^patched/.test(e[1])), md = Object.entries(S.models || {}), dl = md.filter(e => /^downloading/.test(e[1])), badM = md.filter(e => e[1] !== 'ok' && !/^downloading/.test(e[1])), errs = S.errors || [];   // a first-use model download is a wait, not an error
      const lines = [];
      ch.forEach(e => lines.push((/^patched/.test(e[1]) ? 'OK    ' : 'ERROR ') + e[0] + (/^patched/.test(e[1]) ? '' : ' - ' + e[1])));
      md.forEach(e => lines.push((e[1] === 'ok' ? 'OK    ' : /^downloading/.test(e[1]) ? 'WAIT  ' : 'ERROR ') + 'model ' + e[0] + (e[1] === 'ok' ? '' : ' - ' + e[1])));
      errs.forEach(e => lines.push('ERROR ' + e));
      const opt = S.engineOptional || [], optOn = opt.some(n => S.chunks[n]);
      const miss = (S.expected || []).filter(n => !S.chunks[n] && !(optOn && opt.indexOf(n) >= 0)); if (miss.length && Date.now() - start > 12000) miss.forEach(n => { badC.push([n, 'not found: the game changed']); lines.push('ERROR ' + n + ' - not found: the game changed'); });
      if (S.rules) lines.push('rules: ' + S.rules);
      let up = null; try { up = JSON.parse(document.documentElement.getAttribute('data-nix-update') || 'null'); } catch (e) { }
      if (up && up.tag) lines.push('UPDATE ' + up.tag + ' available: ' + up.url);
      // a chunk that only carries an optional feature (graphics, bots) failing does not take the robots down: say what is off
      const OPT = { graphics: 'Graphics', bots: 'Bots' };
      if (badC.length && !badM.length && !errs.length && S.feat && badC.every(e => { const f = S.feat[e[0]]; return f && f.length && f.every(x => OPT[x]); })) {
        const off = []; badC.forEach(e => S.feat[e[0]].forEach(x => { if (off.indexOf(OPT[x]) < 0) off.push(OPT[x]); }));
        const t = off.join(' and ') + ' off: the game changed' + (up && up.tag ? ', update ' + up.tag + ' available' : '') + ' (robots still work)';
        return { k: 'warn', t: t, d: lines };
      }
      if (badC.length || badM.length || errs.length) {
        const changed = badC.length && /changed/.test(String(badC[0][1]));
        // the game moved on and a newer mod release exists: that release is the fix, so lead with it
        if (changed && up && up.tag) return { k: 'bad', t: 'Game updated: mod update ' + up.tag + ' available', d: lines };
        return { k: 'bad', t: 'Mods error: ' + (changed ? 'the game was updated' : 'see details'), d: lines };
      }
      if (dl.length) return { k: 'wait', t: 'Downloading robot models...', d: lines };
      if (ch.length) return { k: up && up.tag ? 'warn' : 'ok', t: up && up.tag ? 'Mods loaded, update ' + up.tag + ' available' : 'Mods loaded successfully', d: lines };
      if (Date.now() - start > 8000) return { k: 'warn', t: 'Mods not active', d: ['The extension is on but none of the game files were patched.', 'Try reloading the page, or check chrome://extensions.'] };
      return { k: 'wait', t: 'Loading mods...', d: ['Waiting for the game files.'] };
    };
    const make = () => {
      if (el) { if (!el.isConnected && document.documentElement) document.documentElement.appendChild(el); if (rb && !rb.isConnected && document.documentElement) document.documentElement.appendChild(rb); return; }                  // React re-renders can drop foreign nodes: put it back
      if (!document.documentElement) return;
      try { var xid = document.documentElement.getAttribute('data-nix-ext-id'); if (xid && !document.getElementById('nix-mods-font')) { var fs_ = document.createElement('style'); fs_.id = 'nix-mods-font'; fs_.textContent = '@font-face{font-family:"NixArchivo";src:url(chrome-extension://' + xid + '/fonts/archivo.woff2) format("woff2");font-weight:100 900}'; document.documentElement.appendChild(fs_); } } catch (e) { }
      el = document.createElement('div'); el.id = 'nix-mods-badge'; el.style.cssText = 'position:fixed;top:6px;left:12px;z-index:2147482900;font:700 10.5px/1 NixArchivo,system-ui,Segoe UI,sans-serif;letter-spacing:.06em;text-transform:uppercase;padding:7px 15px 7px 14px;border-radius:0;border:1px solid;clip-path:polygon(0 0,calc(100% - 9px) 0,100% 9px,100% 100%,9px 100%,0 calc(100% - 9px));cursor:pointer;white-space:nowrap;user-select:none';
      el.addEventListener('click', () => { open = !open; render(); });
      document.documentElement.appendChild(el);
      rb = document.createElement('div'); rb.id = 'nix-mods-retry'; rb.textContent = '↻'; rb.title = 'Retry the mods (reloads the page)';
      rb.style.cssText = 'position:fixed;top:6px;left:12px;z-index:2147482900;font:700 13px/1 system-ui,Segoe UI,sans-serif;width:26px;height:26px;display:flex;align-items:center;justify-content:center;border-radius:0;border:1px solid #4a5568;background:#1d2430;color:#cbd5e1;clip-path:polygon(0 0,calc(100% - 7px) 0,100% 7px,100% 100%,7px 100%,0 calc(100% - 7px));cursor:pointer;user-select:none';
      rb.addEventListener('click', () => { try { sessionStorage.removeItem('nixSwReload'); } catch (e) { } location.reload(); });
      document.documentElement.appendChild(rb);
    };
    let box = null, rb = null;
    const cfg = () => { try { return JSON.parse(document.documentElement.getAttribute('data-nix-settings') || '{}'); } catch (e) { return {}; } };
    const place = () => {
      const a = [].slice.call(document.querySelectorAll('header a, nav a, a[href="/"]')).find(n => { if (n.id === 'nix-mods-badge') return false; const r = n.getBoundingClientRect(); return r.width > 0 && r.top < 90 && r.left < 320; });
      const mk = document.getElementById('nix-m-mark'); if (mk && mk.getBoundingClientRect().width) { const r = mk.getBoundingClientRect(); el.style.left = Math.round(r.right + 12) + 'px'; el.style.top = Math.max(4, Math.round(r.top + (r.height - 22) / 2)) + 'px'; } else if (a) { const r = a.getBoundingClientRect(); el.style.left = Math.round(r.right + 10) + 'px'; el.style.top = Math.max(4, Math.round(r.top + (r.height - 22) / 2)) + 'px'; } else { el.style.left = '12px'; el.style.top = '6px'; }
      if (rb) { const r2 = el.getBoundingClientRect(); rb.style.left = Math.round(r2.right + 6) + 'px'; rb.style.top = el.style.top; }
      if (box) { box.style.left = el.style.left; box.style.top = (parseInt(el.style.top, 10) + 30) + 'px'; }
    };
    const render = () => {
      make(); if (!el) return; const s = state(), c = COL[s.k];
      el.textContent = (s.k === 'ok' ? '◆ ' : s.k === 'bad' ? '▲ ' : '') + s.t; el.style.background = c[0]; el.style.borderColor = c[1]; el.style.color = c[2]; el.style.boxShadow = 'inset 4px 0 0 ' + c[1];
      if (open) { if (!box) { box = document.createElement('pre'); box.style.cssText = 'position:fixed;z-index:2147482900;margin:0;max-width:520px;white-space:pre-wrap;font:12px/1.5 NixArchivo,system-ui,sans-serif;padding:12px 16px 12px 18px;border-radius:0;background:#101012;color:#e8ecf2;border:1px solid #2e2e33;border-left:3px solid #F91418;clip-path:polygon(0 0,calc(100% - 12px) 0,100% 12px,100% 100%,12px 100%,0 calc(100% - 12px))'; document.documentElement.appendChild(box); } if (!box.isConnected) document.documentElement.appendChild(box); box.textContent = s.d.join('\n'); box.style.display = 'block'; } else if (box) box.style.display = 'none';
      try { document.documentElement.setAttribute('data-nix-status', JSON.stringify({ k: s.k, t: s.t, d: s.d })); } catch (e) { }
      const show = cfg().badge !== false; el.style.display = show ? '' : 'none'; if (rb) rb.style.display = show ? 'flex' : 'none'; if (!show && box) box.style.display = 'none';
      place();
    };
    const font = () => { try { var xid = document.documentElement.getAttribute('data-nix-ext-id'); if (xid && !document.getElementById('nix-mods-font')) { var st = document.createElement('style'); st.id = 'nix-mods-font'; st.textContent = '@font-face{font-family:"NixArchivo";src:url(chrome-extension://' + xid + '/fonts/archivo.woff2) format("woff2");font-weight:100 900}'; document.documentElement.appendChild(st); } } catch (e) { } };
    // the M (mods) mark next to the site's FRS logo in the navbar: white tile, logo height, small gap
    const M_SVG = "<svg style=\"height:100%;width:auto;display:block\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 400 318\" role=\"img\" aria-label=\"FRS Mods\"><path d=\"M81 0L122 0C129 0 133 3 136 9L200 120L264 9C267 3 271 0 278 0L391 0C397 0 400 3 400 9L400 309C400 315 397 318 391 318L320 318C314 318 311 315 311 309L311 156L238 260C234 266 230 268 223 268L177 268C170 268 166 266 162 260L89 156L89 309C89 315 86 318 80 318L9 318C3 318 0 315 0 309L0 83C0 36 35 0 81 0Z\" fill=\"#0c0c0d\"/><path d=\"M170 20L230 20C237 20 240 26 236 32L207 80C203 86 197 86 193 80L164 32C160 26 163 20 170 20Z\" fill=\"#F91418\"/></svg>";
    const markM = () => { try { if (cfg().badge === false || ((window.__nixMods || {}).rules || '').indexOf('off') === 0) { const o = document.getElementById('nix-m-mark'); if (o) o.remove(); return; } const logo = document.querySelector('svg[viewBox="0 0 1018 318"]'); let t = document.getElementById('nix-m-mark');
      // a floating tile that follows the logo: nothing is inserted into the game's own markup (editing it makes React throw hydration error #418)
      if (!logo) { if (t) t.style.display = 'none'; return; }
      const lr = logo.getBoundingClientRect(); if (!lr.width || !lr.height) { if (t) t.style.display = 'none'; return; }
      const lh = lr.height, pad = Math.round(lh * 0.22);
      if (!t) { t = document.createElement('span'); t.id = 'nix-m-mark'; t.title = 'FRS Mods'; t.innerHTML = M_SVG; document.documentElement.appendChild(t); }
      t.style.cssText = 'position:fixed;z-index:2147482000;display:inline-flex;align-items:center;justify-content:center;box-sizing:content-box;pointer-events:none;background:#fff;clip-path:polygon(0 0,calc(100% - 9px) 0,100% 9px,100% 100%,0 100%);height:' + lh + 'px;padding:' + pad + 'px;left:' + Math.round(lr.right + lh * 0.4) + 'px;top:' + Math.round(lr.top - pad) + 'px';
    } catch (e) { } };
    // Everything the pill adds to the page (the M mark in the navbar, the pill, fonts) waits until React has hydrated: editing the
    // server-rendered DOM earlier makes React throw hydration error #418. Hydrated = the page has loaded and React has tagged an element.
    const hydrated = () => {
      if (document.readyState !== 'complete' || Date.now() - start < 1500) return false;
      if (Date.now() - start > 8000) return true;
      const b = document.body; if (!b) return false;
      const els = [b].concat([].slice.call(b.children, 0, 8));
      return els.some(e => Object.keys(e).some(k => /^__react(Fiber|Props|Container)/.test(k)));
    };
    // the game's launch animation draws a huge FRS logo over the page: keep the pill and the M tile out of it until it is gone
    // the game's launch animation (.fi-stage) is lifted above the pill and the M tile instead of hiding them
    const lift = () => { const st = document.querySelector('.fi-stage'); for (let n = st; n && n !== document.documentElement; n = n.parentElement) { if (getComputedStyle(n).position === 'fixed') { if (n.style.zIndex !== '2147483000') n.style.zIndex = '2147483000'; break; } } };
    const intro = () => document.querySelectorAll('svg[viewBox="0 0 1018 318"]').length > 1;   // two navbar logos = a page transition is running: hide until it ends
    const tick = () => { try { if (!hydrated()) return; try { lift(); } catch (e) { } if (intro()) { [el, rb, box, document.getElementById('nix-m-mark')].forEach(n => { if (n) n.style.display = 'none'; }); return; } font(); markM(); render(); } catch (e) { } };
    setInterval(tick, 1000); addEventListener('resize', tick); addEventListener('scroll', tick, true); document.addEventListener('DOMContentLoaded', tick); tick();
  } catch (e) { }
})();

// ---- service worker: the site's own worker can answer game-file requests from its cache, which would bypass the extension's redirects. Remove it and stop it coming back. ----
(function () {
  'use strict';
  try {
    if (!('serviceWorker' in navigator) || window.__nixSwGuard) return; window.__nixSwGuard = 1;
    navigator.serviceWorker.register = function () { return Promise.reject(new DOMException('service workers are turned off by the mods extension', 'SecurityError')); };
    navigator.serviceWorker.getRegistrations().then(rs => {
      if (!rs.length) return;
      return Promise.all(rs.map(r => r.unregister())).then(() => (self.caches ? caches.keys().then(ks => Promise.all(ks.filter(k => !/^nix-/.test(k)).map(k => caches.delete(k)))) : null)).then(() => {
        let done = false; try { done = sessionStorage.getItem('nixSwReload') === '1'; sessionStorage.setItem('nixSwReload', '1'); } catch (e) { }
        if (!done) location.reload();
      });
    }).catch(() => { });
  } catch (e) { }
})();
