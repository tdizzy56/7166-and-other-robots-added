'use strict';
/*
 * A Chrome session for rebuilt.frsim.com over the DevTools protocol (no packages), with a robust way to reach the START of a match.
 *
 *   const { launch } = require('./rebuilt-session');
 *   const s = await launch({ headed: true, hook: HOOK_SOURCE });   // hook is optional: injected into the page and the game's worker
 *   const r = await s.toMatch();            // { ok, ms, attempts, log }   ok only when the match timer is really counting
 *   await s.hud();                          // { red, blue, timer, secs, phase, remaining, started }
 *   await s.close();
 *
 * toMatch() never assumes where it is. It reads the screen from the page (menu / setup / match / results / unknown), takes the one
 * action that screen needs (Singleplayer, Start match, Play again ...), and VERIFIES that the screen changed. If a click did not
 * work it repeats it as a real mouse click at the element's position, then reloads the site and starts over; it gives up only after
 * the time limit. It only ever clicks those navigation buttons: it never opens Settings or changes anything.
 */
const fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');
const URL0 = 'https://rebuilt.frsim.com/';
const CHROME = (process.env.FRS_BROWSER ? [process.env.FRS_BROWSER] : []).concat(['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium']).find(p => fs.existsSync(p));
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---- page side: found by text and position, never by hashed class names (the site's build changes them) ----
const PAGE_API = `(function(){
  if (window.__rb) return;
  var vis = function(e){ var r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false; var st = getComputedStyle(e); return st.visibility !== 'hidden' && st.display !== 'none' && st.opacity !== '0'; };
  var text = function(e){ return ((e.innerText || e.textContent) || '').replace(/\\s+/g, ' ').trim(); };
  var compact = function(e){ return ((e.textContent) || '').replace(/\\s+/g, ''); };
  // the best visible clickable element whose text matches: buttons and links first, then the shortest text
  var find = function(re){
    var R = new RegExp(re, 'i'), best = null, bs = 1e9;
    var all = document.querySelectorAll('button, a, [role=button], [role=menuitem], [role=link], li, div, span');
    for (var i = 0; i < all.length && i < 6000; i++) {
      var e = all[i]; if (!vis(e)) continue; var t = text(e); if (!t || t.length > 30 || !R.test(t)) continue;
      var rank = (/^(BUTTON|A)$/.test(e.tagName) || e.getAttribute('role') ? 0 : 1000) + t.length; if (rank < bs) { bs = rank; best = e; }
    }
    return best;
  };
  var pos = function(e){ var r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, tag: e.tagName, text: text(e).slice(0, 30), disabled: !!e.disabled || e.getAttribute('aria-disabled') === 'true' }; };
  var hud = function(){
    var h = document.querySelector('header'); if (!h) return null;
    var c = compact(h), m = /^Red(\\d+?)(\\d:\\d\\d)(.*?)Blue(\\d+)$/.exec(c); if (!m) return null;
    var lab = m[3].split('\\u00b7'), p = m[2].split(':').map(Number), secs = p[0] * 60 + p[1];
    return { red: +m[1], timer: m[2], secs: secs, phase: lab[0], remaining: lab[1] || null, blue: +m[4], started: /^(Auto|Transition|Shift|End)/i.test(lab[0]) };
  };
  var screen = function(){
    if (hud()) return 'match';
    var b = text(document.body);
    if (/start\\s*match/i.test(b) && /single\\s*player/i.test(b)) return 'setup';
    if (/single\\s*player/i.test(b) && /multi\\s*player/i.test(b)) return 'menu';
    if (/play again|rematch|final score|match over|results/i.test(b)) return 'results';
    return 'unknown';
  };
  window.__rb = {
    screen: screen, hud: hud,
    where: function(re){ var e = find(re); return e ? pos(e) : null; },
    click: function(re){ var e = find(re); if (!e) return null; var p = pos(e); if (p.disabled) return Object.assign(p, { clicked: false }); e.click(); return Object.assign(p, { clicked: true }); },
    canvas: function(){ var c = document.querySelector('canvas'); return c ? { w: c.width, h: c.height, cw: c.clientWidth, ch: c.clientHeight } : null; }
  };
})();`;

async function launch(opts = {}) {
  if (!CHROME) throw new Error('no Chrome/Edge found');
  const port = 9600 + Math.floor(Math.random() * 300), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rebuilt-'));
  // never let Chrome treat the window as hidden (a locked or covered screen would pause rendering, and the game's countdown with it)
  const FRESH = ['--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-features=CalculateNativeWinOcclusion,IntensiveWakeUpThrottling' + (opts.extension ? ',DisableLoadExtensionCommandLineSwitch' : '')];
  const flags = ['--remote-debugging-port=' + port, '--user-data-dir=' + dir, '--no-first-run'].concat(opts.muteAudio === false ? [] : ['--mute-audio']).concat(['--window-size=' + (opts.size || '900,700')], FRESH, opts.extension ? ['--load-extension=' + opts.extension, '--disable-extensions-except=' + opts.extension] : [], opts.flags || [], ['about:blank']);
  // HEADLESS is the one central default: no window, no taskbar button, nothing on screen. Only FRC_HEADED=1 (a deliberate debugging choice in the
  // environment, never a script's own `headed: true`) opens real windows, and those are pushed off screen and not activated.
  // FRC_VISIBLE=1 (only for tools/demo.js, which the user asked for) opens one normal on-screen window so a person can play in it.
  const visible = !!process.env.FRC_VISIBLE, headed = !!process.env.FRC_HEADED;
  if (visible) { /* normal window */ } else if (!headed) flags.unshift('--headless=new'); else flags.unshift('--window-position=-2400,-2400', '--no-startup-window-activation');
  flags.unshift('--hide-scrollbars', '--no-default-browser-check', '--disable-notifications', '--disable-session-crashed-bubble');
  const ch = spawn(CHROME, flags, { stdio: 'ignore', windowsHide: !visible, detached: false });
  const closeAll = () => { try { ch.kill(); } catch (e) { } try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { } };
  try {
    let tgt; for (let i = 0; i < 100 && !tgt; i++) { try { tgt = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page'); } catch (e) { } if (!tgt) await sleep(150); }
    if (!tgt) throw new Error('Chrome did not start');
    const ws = new WebSocket(tgt.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    let id = 0, closed = false; const pend = {}, handlers = [], workers = [];
    ws.onclose = () => { closed = true; for (const k of Object.keys(pend)) { pend[k]({ error: { message: 'browser closed' } }); delete pend[k]; } };
    ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; } else handlers.forEach(h => h(m)); };
    const send = (method, params = {}, sessionId) => new Promise((res, rej) => { if (closed) return rej(new Error('browser closed')); const i = ++id; pend[i] = m => m.error ? rej(new Error(method + ': ' + JSON.stringify(m.error).slice(0, 160))) : res(m.result); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
    const ev = async expr => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 200)); return r.result.value; };
    // game workers start paused so an optional hook can be injected before their first line runs
    handlers.push(async m => {
      if (m.method !== 'Target.attachedToTarget') return;
      const t = m.params.targetInfo, sid = m.params.sessionId;
      try {
        if (/worker/i.test(t.type) && opts.cache !== false) await require('./asset-cache').attach(send, h => handlers.push(h), sid).catch(() => { });
        if (/worker/i.test(t.type) && opts.hook) { await send('Runtime.evaluate', { expression: opts.hook }, sid); workers.push({ sid, url: t.url.slice(0, 80) }); }
        await send('Runtime.runIfWaitingForDebugger', {}, sid);
      } catch (e) { }
    });
    await send('Page.enable'); await send('Runtime.enable'); await send('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => { });
    await send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
    if (opts.cache !== false) await require('./asset-cache').attach(send, h => handlers.push(h)); // the game's files from disk, telemetry answered locally (see asset-cache.js)
    await send('Page.addScriptToEvaluateOnNewDocument', { source: PAGE_API + (opts.hook ? ';' + opts.hook : '') });

    const S = { send, ev, workers, on: (method, fn) => handlers.push(m => { if (m.method === method && !m.sessionId) fn(m.params); }), close: () => { try { ws.close(); } catch (e) { } closeAll(); } };
    S.goHome = async () => { workers.length = 0; await send('Page.navigate', { url: URL0 }); for (let i = 0; i < 80; i++) { await sleep(250); try { if (await ev('!!window.__rb && document.readyState !== "loading" && __rb.screen() !== "unknown"')) return true; } catch (e) { } } return false; };
    S.screen = () => ev('__rb.screen()'); S.hud = () => ev('__rb.hud()');
    S.realClick = async (x, y) => { for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, buttons: type === 'mouseReleased' ? 0 : 1 }); };
    S.workerEval = async expr => { const out = []; for (const w of workers.slice()) { try { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true }, w.sid); out.push({ url: w.url, value: r.result && r.result.value, err: r.exceptionDetails && r.exceptionDetails.text }); } catch (e) { out.push({ url: w.url, err: String(e.message).slice(0, 80) }); } } return out; };
    // latest physics frame (needs the state hook in opts.hook): robot, hubs, score, clock and the fuel positions
    S.getState = async () => { const r = await S.workerEval(`(function(){ var s = self.__st; if (!s) return null; var m = s.meta, r = m.robots[0]; return JSON.stringify({ n: self.__nst, phase: m.phase, clock: m.clock, elapsed: m.elapsed, pos: r.pos, quat: r.quat, vel: r.vel, hopper: r.hopperFuel, cap: r.hopperCapacity, gate: r.gate, state: r.state, hubBlue: m.hubs.blue.active, hubRed: m.hubs.red.active, lanes: m.hubs.blue.laneCounts, score: m.score, drv: m.drivers[0], fuel: Array.from(s.fuel).map(function(v){ return Math.round(v * 100) / 100; }) }); })()`); for (const x of r) if (x.value) return JSON.parse(x.value); return null; };
    S.setK = async k => { await ev('window.__k=' + k); for (const w of workers.slice()) { try { await send('Runtime.evaluate', { expression: 'self.__k=' + k }, w.sid); } catch (e) { workers.splice(workers.indexOf(w), 1); } } };
    S.shot = async file => { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(file, Buffer.from(r.data, 'base64')); return file; };
    // the post-match summary: the BOT's own score ("Your score": You / Auto / Teleop / Fed / Tower / Accuracy / Fouls), apart from the
    // alliance total, which includes the in-game human player (an idle robot's alliance still scores a few points)
    S.summary = async () => {
      const t = await ev(`document.body.innerText`); const lines = t.split(/\n+/).map(x => x.trim()).filter(Boolean);
      const from = lines.findIndex(l => /^your score$/i.test(l)); if (from < 0) return null;
      const num = (label, skip = 4) => { const i = lines.findIndex((l, j) => j > from && l.toLowerCase() === label.toLowerCase()); if (i < 0) return null; for (let j = i + 1; j <= i + skip && j < lines.length; j++) { const m = /^[+-]?\d+(\.\d+)?%?$/.exec(lines[j]); if (m) return parseFloat(lines[j]); } return null; };
      const total = (side) => { const i = lines.findIndex(l => /^total$/i.test(l)); return i < 0 ? null : lines.slice(i + 1, i + 3).filter(x => /^\d+$/.test(x)).map(Number); };
      const youIdx = lines.findIndex((l, j) => j > from && /^you$/i.test(l));
      const you = youIdx >= 0 && /^\d+$/.test(lines[youIdx + 1] || '') ? +lines[youIdx + 1] : null;
      const best = (t.match(/Best on this robot is \+?(\d+) by (\S+)/) || []);
      return { you, auto: num('Auto'), teleop: num('Teleop'), fed: num('Fed'), tower: num('Tower'), accuracy: num('Accuracy'), fouls: num('Fouls'), allianceTotal: total(), benchmark: best[1] ? +best[1] : null, benchmarkBy: best[2] || null };
    };
    // keys by physical code (what games read): w a s d j k l, shift, space
    const KEYS = { w: ['w', 'KeyW', 87], a: ['a', 'KeyA', 65], s: ['s', 'KeyS', 83], d: ['d', 'KeyD', 68], j: ['j', 'KeyJ', 74], k: ['k', 'KeyK', 75], l: ['l', 'KeyL', 76], v: ['v', 'KeyV', 86], shift: ['Shift', 'ShiftLeft', 16], space: [' ', 'Space', 32] };
    Object.assign(KEYS, { down: ['ArrowDown', 'ArrowDown', 40], up: ['ArrowUp', 'ArrowUp', 38], left: ['ArrowLeft', 'ArrowLeft', 37], right: ['ArrowRight', 'ArrowRight', 39], enter: ['Enter', 'Enter', 13], esc: ['Escape', 'Escape', 27] });
    // one press and release of a menu key (the menus are keyboard driven: arrows move, Enter selects)
    S.tap = async (n, gap = 120) => { const [key, code, vk] = KEYS[n]; await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk }); if (n === 'enter') await send('Input.dispatchKeyEvent', { type: 'char', key, code, text: '\r', windowsVirtualKeyCode: vk }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk }); await sleep(gap); };
    S.menuKeys = async list => { for (const n of list) await S.tap(n, 220); };
    const held = new Set();
    S.down = async n => { const [key, code, vk] = KEYS[n]; held.add(n); await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers: n === 'shift' ? 8 : 0 }); if (key.length === 1 || key === ' ') await send('Input.dispatchKeyEvent', { type: 'char', key, code, text: key, windowsVirtualKeyCode: vk }); };
    S.up = async n => { const [key, code, vk] = KEYS[n]; held.delete(n); await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk }); };
    S.releaseAll = async () => { for (const n of [...held]) await S.up(n); };
    S.setKeys = async want => { const w = new Set(want); for (const n of [...held]) if (!w.has(n)) await S.up(n); for (const n of w) if (!held.has(n)) await S.down(n); }; // hold exactly this set
    S.heldKeys = () => [...held];

    // ---- the start position, set through the Single Player map (drag the marker; J / L turn it) ----
    // pose: { xm, ym, deg }: xm metres from the blue alliance wall (0..16.54), ym metres from the top edge of the map (0..8.07), deg the marker's
    // SVG angle (clockwise positive; 0 = the default heading). Reads the marker back and corrects itself; returns the pose actually reached.
    const MAP = `(function(){
      var v = document.querySelector('svg.touch-none'); if (!v) return null;
      var rs = [].slice.call(v.querySelectorAll('rect')).map(function(e){ var b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, ratio: b.width / b.height }; });
      var f = rs.filter(function(r){ return r.ratio > 1.9 && r.ratio < 2.2; }).sort(function(a, b){ return b.w * b.h - a.w * a.h; })[0]; if (!f) return null;
      var g = [].slice.call(v.querySelectorAll('g[transform]')).filter(function(e){ var b = e.getBoundingClientRect(); return /rotate/.test(e.getAttribute('transform') || '') && b.width > 25 && b.width < 90 && e.querySelector('polygon'); })[0]; if (!g) return null;
      var b = g.getBoundingClientRect(), m = /rotate[(]([-0-9.eE]+)[)]/.exec(g.getAttribute('transform')), r0 = g.querySelector('rect').getBoundingClientRect();
      return { field: { x: f.x, y: f.y, w: f.w, h: f.h }, cx: r0.x + r0.width / 2, cy: r0.y + r0.height / 2, deg: m ? +m[1] : 0 };
    })()`;
    const wrap = d => ((d + 540) % 360) - 180;
    S.markerPose = async () => { const m = await ev(MAP); if (!m) return null; return { xm: (m.cx - m.field.x) / m.field.w * 16.54, ym: (m.cy - m.field.y) / m.field.h * 8.07, deg: m.deg, px: [m.cx, m.cy], field: m.field }; };
    S.setStartPose = async ({ xm, ym, deg = 0 }, { tolM = 0.12, tolDeg = 5 } = {}) => {
      const mouse = (type, x, y, b) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, buttons: b });
      let m = await S.markerPose(); if (!m) throw new Error('start-spot map not on screen');
      for (let attempt = 0; attempt < 3; attempt++) {
        const tx = m.field.x + m.field.w * xm / 16.54, ty = m.field.y + m.field.h * ym / 8.07;
        if (Math.abs(m.px[1] - ty) / (m.field.w / 16.54) <= tolM) break;   // x is fixed by the game (a narrow strip), only y moves
        await mouse('mouseMoved', m.px[0], m.px[1], 0); await mouse('mousePressed', m.px[0], m.px[1], 1);
        for (let i = 1; i <= 10; i++) { await mouse('mouseMoved', m.px[0] + (tx - m.px[0]) * i / 10, m.px[1] + (ty - m.px[1]) * i / 10, 1); await sleep(25); }
        await mouse('mouseReleased', tx, ty, 0); await sleep(150); m = await S.markerPose();
      }
      for (let i = 0; i < 6; i++) {                                               // turn: L increases the angle, J decreases it (about 137 degrees per second)
        const err = wrap(deg - m.deg); if (Math.abs(err) <= tolDeg) break;
        const key = err > 0 ? 'l' : 'j', ms = Math.max(40, Math.min(1500, Math.abs(err) / 137 * 1000 * (i < 2 ? 0.92 : 0.6)));
        await S.down(key); await sleep(ms); await S.up(key); await sleep(120); m = await S.markerPose();
      }
      return { xm: +m.xm.toFixed(2), ym: +m.ym.toFixed(2), deg: +m.deg.toFixed(1) };
    };

    // ---- the robust path to a started match ----
    const NEXT = { menu: '^single\\s*player', setup: '^start\\s*match', results: 'play again|rematch|back to menu|^menu$|^home$|continue', unknown: null, match: null };
    S.toMatch = async ({ timeoutMs = 90000, log = () => { }, onMatchScreen = null, stopAt = null } = {}) => {
      const t0 = Date.now(), L = []; const note = m => { const s = ((Date.now() - t0) / 1000).toFixed(1) + 's ' + m; L.push(s); log(s); };
      let attempts = 0, fails = 0, lastScreen = null, since = Date.now(), armed = false;
      while (Date.now() - t0 < timeoutMs) {
        let sc; try { sc = await S.screen(); } catch (e) { sc = 'unknown'; }
        if (sc !== lastScreen) { note('screen: ' + sc); lastScreen = sc; since = Date.now(); fails = 0; }
        if (stopAt && sc === stopAt) { note('stopped at ' + sc); return { ok: true, ms: Date.now() - t0, attempts, screen: sc, log: L }; }
        if (sc === 'match') {
          if (!armed && onMatchScreen) { armed = true; await onMatchScreen().catch(() => { }); }
          const h = await S.hud().catch(() => null);
          if (h && h.started) { const c = await ev('__rb.canvas()').catch(() => null); note('match running: ' + JSON.stringify(h)); return { ok: true, ms: Date.now() - t0, attempts, hud: h, canvas: c, log: L }; }
          await sleep(150); continue;
        }
        const pat = NEXT[sc]; const stuck = Date.now() - since;
        if (!pat || stuck > 12000) { // nothing to click, or this screen has been unchanged for too long: start over from the home page
          note(pat ? 'stuck on ' + sc + ' for ' + Math.round(stuck / 1000) + 's: reloading' : 'unknown screen: reloading'); attempts++; await S.goHome(); lastScreen = null; continue;
        }
        const r = await ev(`__rb.click(${JSON.stringify(pat)})`).catch(() => null);
        if (!r) { await sleep(300); continue; }             // button not on screen yet (still loading)
        if (!r.clicked) { await sleep(300); continue; }     // visible but disabled: wait
        attempts++; note(`clicked "${r.text}" (${sc})`);
        let moved = false; for (let i = 0; i < 12 && !moved; i++) { await sleep(250); moved = (await S.screen().catch(() => sc)) !== sc; }
        if (!moved) { // the DOM click did nothing: press it like a person would
          fails++; note('no change; real mouse click at ' + Math.round(r.x) + ',' + Math.round(r.y)); await S.realClick(r.x, r.y);
          for (let i = 0; i < 12 && !moved; i++) { await sleep(250); moved = (await S.screen().catch(() => sc)) !== sc; }
          if (!moved && fails >= 3) { note('three failures on ' + sc + ': reloading'); await S.goHome(); lastScreen = null; }
        }
      }
      note('gave up'); return { ok: false, ms: Date.now() - t0, attempts, log: L };
    };
    return S;
  } catch (e) { closeAll(); throw e; }
}
module.exports = { launch, PAGE_API, URL0 };
