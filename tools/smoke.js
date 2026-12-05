'use strict';
// Smoke test: loads mods/extension in a real browser against the live game and checks every feature we ship.
//   node tools/smoke.js              visible Edge window
//   node tools/smoke.js --headless   no window (CI)
//   node tools/smoke.js --no-net     skip the scouting panel (it needs First Pick online)
// Exit code 0 = all checks passed. Env: BROWSER_EXE to pick a browser (Edge or Chrome).
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const args = process.argv.slice(2), ATT = args.includes('--attach') ? +args[args.indexOf('--attach') + 1] : 0, HEADLESS = args.includes('--headless'),   // --attach PORT: test an already running browser or the desktop app (started with --remote-debugging-port=PORT) instead of launching Edge
 NO_NET = args.includes('--no-net'), VANILLA = args.includes('--vanilla');   // --vanilla: no extension, to see what errors the game throws on its own
const sleep = ms => new Promise(r => setTimeout(r, ms));
const EXT = path.resolve(__dirname, '..', 'mods', 'extension');
const BROWSERS = [process.env.BROWSER_EXE, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/microsoft-edge', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].filter(Boolean);
const exe = BROWSERS.find(b => fs.existsSync(b));
if (!exe) { console.error('no Edge or Chrome found (set BROWSER_EXE)'); process.exit(2); }
if (!ATT && !fs.existsSync(path.join(EXT, 'manifest.json'))) { console.error('mods/extension is missing: run node tools/build-all.js first'); process.exit(2); }

const results = []; const check = (name, ok, detail) => { results.push({ name, ok: !!ok, detail }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };

(async () => {
  const PORT = ATT || 9300 + Math.floor(Math.random() * 600), prof = ATT ? null : fs.mkdtempSync(path.join(os.tmpdir(), 'frs-smoke-'));
  const ch = ATT ? null : spawn(exe, ['--remote-debugging-port=' + PORT, '--user-data-dir=' + prof, '--no-first-run', '--no-default-browser-check', '--disable-features=DisableLoadExtensionCommandLineSwitch', ...(VANILLA ? [] : ['--load-extension=' + EXT, '--disable-extensions-except=' + EXT]), '--disable-sync', '--window-size=1400,900', '--hide-crash-restore-bubble',
    ...(HEADLESS ? ['--headless=new', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] : []), 'https://rebuilt.frsim.com/'], { stdio: 'ignore' });
  let ws, id = 0; const exc = [];
  const finish = async code => { if (ATT) { try { ws.close(); } catch (e) { } process.exit(code); } try { const b = await (await fetch('http://127.0.0.1:' + PORT + '/json/version')).json(); const bw = new WebSocket(b.webSocketDebuggerUrl); await new Promise(r => bw.addEventListener('open', r)); bw.send(JSON.stringify({ id: 1, method: 'Browser.close' })); await sleep(500); } catch (e) { } try { ch.kill(); } catch (e) { } try { fs.rmSync(prof, { recursive: true, force: true }); } catch (e) { } process.exit(code); };
  try {
    let page = null;
    for (let i = 0; i < 40 && !page; i++) { await sleep(1000); try { page = (await (await fetch('http://127.0.0.1:' + PORT + '/json')).json()).find(t => t.type === 'page' && /frsim/.test(t.url)); } catch (e) { } }
    if (!page) throw new Error('the browser did not open the game');
    ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise(r => ws.addEventListener('open', r));
    const call = (m, p) => new Promise(res => { const my = ++id, h = e => { const x = JSON.parse(e.data); if (x.id === my) { ws.removeEventListener('message', h); res(x.result); } }; ws.addEventListener('message', h); ws.send(JSON.stringify({ id: my, method: m, params: p || {} })); });
    ws.addEventListener('message', e => { const x = JSON.parse(e.data); if (x.method === 'Runtime.exceptionThrown') exc.push((x.params.exceptionDetails.exception && x.params.exceptionDetails.exception.description || x.params.exceptionDetails.text || '').slice(0, 160)); });
    const ev = async x => { const r = await call('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true }); return r && r.result ? r.result.value : undefined; };
    await call('Runtime.enable'); await call('Emulation.setFocusEmulationEnabled', { enabled: true });
    await call('Emulation.setDeviceMetricsOverride', { width: 1400, height: 900, deviceScaleFactor: 1, mobile: false });
    const click = label => ev('(function(){var re=new RegExp(' + JSON.stringify('^' + label + '$') + ',"i");var b=[].slice.call(document.querySelectorAll("button,[role=button],[role=tab],a,div,span")).filter(function(e){return re.test((e.innerText||"").trim())&&e.offsetParent;}).sort(function(a,b){return a.innerText.length-b.innerText.length})[0];if(!b)return "none";b.click();return "ok";})()');
    const waitFor = async (expr, ms) => { const end = Date.now() + ms; while (Date.now() < end) { const v = await ev(expr); if (v) return v; await sleep(500); } return null; };
    const status = () => ev('(function(){try{return JSON.parse(document.documentElement.getAttribute("data-nix-status")||"null")}catch(e){return null}})()');

    if (VANILLA) { await sleep(15000); await click('SINGLEPLAYER'); await sleep(4000); check('vanilla game: uncaught page errors', true, exc.length + ' errors: ' + exc.slice(0, 2).join(' | ')); await finish(0); return; }
    // 1. patches applied
    await waitFor('!!document.documentElement.getAttribute("data-nix-status")', 30000); await sleep(14000);
    for (let i = 0; i < 18; i++) { const s0 = await status(); if (!(s0 && (s0.d || []).some(l => /downloading/i.test(l)))) break; await sleep(5000); }   // a fresh profile downloads the 56 MB robot model first: that is not a patch error
    const st = await status();
    const lines = (st && st.d || []);
    check('status pill: no patch errors', st && st.k !== 'bad', st ? st.k + ': ' + st.t : 'no status from the page');
    check('patched chunks', lines.filter(l => /^OK\s/.test(l)).length >= 6, lines.filter(l => /^OK\s/.test(l)).length + ' ok, ' + lines.filter(l => /^ERROR/.test(l)).length + ' errors');
    const bad = lines.filter(l => /^ERROR/.test(l)); if (bad.length) console.log('     ' + bad.join('\n     '));

    // 2. robots in the picker
    await click('SINGLEPLAYER'); await sleep(3500); let pick = '';   // a slow software-rendered browser (CI) can need a few tries
    for (let i = 0; i < 6 && !(/10989/.test(pick) && /484/.test(pick)); i++) { await click('CHANGE'); await sleep(3000); pick = await ev('document.body.innerText'); }
    check('picker lists 10989 and 484', /10989/.test(pick) && /\b484\b/.test(pick));
    await click('BACK'); await sleep(1500);

    // 3. bots on the starting-spot map
    await ev('localStorage.setItem("nixBots",JSON.stringify({on:true,mine:[254],theirs:[1678,1323],pos:{},diff:{}}))');
    await ev('location.reload()'); await sleep(9000);
    await click('SINGLEPLAYER'); await sleep(2500);
    await waitFor('document.querySelectorAll("#nix-bots-map .nbm").length===3', 12000);   // wait for the markers instead of guessing how long a slow browser needs
    const markers = await ev('document.querySelectorAll("#nix-bots-map .nbm").length');
    check('bots drawn on the setup map', markers === 3, markers + ' markers');
    await ev('localStorage.removeItem("nixBots")');

    // 4. graphics section in Settings > Display
    await ev('location.reload()'); await sleep(9000);
    await click('SETTINGS'); await sleep(2500); await click('DISPLAY'); await sleep(2500);
    let sec = await waitFor('!!document.getElementById("nix-gfx-section")', 8000);
    for (let i = 0; i < 3 && !sec; i++) { await click('SETTINGS'); await sleep(2000); await click('DISPLAY'); await sleep(2000); sec = await waitFor('!!document.getElementById("nix-gfx-section")', 8000); }   // a slow browser can miss the first clicks
    check('Graphics overhaul section in Settings > Display', !!sec);
    if (sec) {
      await ev('document.querySelector("#nix-gfx-section button[aria-pressed]").click()'); await sleep(1500);
      check('graphics toggle turns the overhaul on', await ev('!!(window.__nixGfx&&window.__nixGfx.on)'));
      check('all graphics sliders present', await ev('document.querySelectorAll("#nix-gfx-section input[type=range]").length>=11'));
      await ev('window.__nixGfxSet&&window.__nixGfxSet({on:false})');
    }

    // 5. scouting panel
    await ev('location.reload()'); await sleep(8000);
    await click('MULTIPLAYER'); await sleep(2500);
    let scout = await waitFor('!!document.getElementById("nix-scout-btn")', 10000);
    for (let i = 0; i < 2 && !scout; i++) { await click('MULTIPLAYER'); await sleep(2500); scout = await waitFor('!!document.getElementById("nix-scout-btn")', 10000); }
    check('SCOUTING button on the multiplayer menu', scout);
    if (!NO_NET) {
      await ev('document.getElementById("nix-scout-btn")&&document.getElementById("nix-scout-btn").click()');
      const rows = await waitFor('(function(){var r=document.querySelectorAll("#nix-scout .row");return r.length>5?r.length:0})()', 20000);
      check('scouting panel loads First Pick data', rows, rows ? rows + ' drivers listed' : 'no data (is First Pick online?)');
    }

    check('no uncaught page errors', exc.length === 0, exc.length ? exc.slice(0, 3).join(' | ') : '');
  } catch (e) { check('smoke run', false, String(e && e.message || e)); }
  const failed = results.filter(r => !r.ok).length;
  console.log('\n' + (failed ? failed + ' check(s) FAILED' : 'all ' + results.length + ' checks passed'));
  await finish(failed ? 1 : 0);
})();
