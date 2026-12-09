'use strict';
// Takes the README / site screenshots with ONE browser, and always kills it (whole process tree) when done.
const { spawn, spawnSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const EXT = path.resolve(__dirname, '..', 'mods', 'extension'), OUT = path.resolve(__dirname, '..', 'docs', 'img');
const exe = [process.env.BROWSER_EXE, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].filter(Boolean).find(b => fs.existsSync(b));
fs.mkdirSync(OUT, { recursive: true });
const PORT = 9300 + Math.floor(Math.random() * 600), prof = fs.mkdtempSync(path.join(os.tmpdir(), 'frs-shots-'));
const ch = spawn(exe, ['--remote-debugging-port=' + PORT, '--user-data-dir=' + prof, '--no-first-run', '--no-default-browser-check', '--disable-features=DisableLoadExtensionCommandLineSwitch', '--load-extension=' + EXT, '--disable-extensions-except=' + EXT, '--disable-sync', '--window-size=1400,900', 'https://rebuilt.frsim.com/'], { stdio: 'ignore' });
const cleanup = () => { try { spawnSync('taskkill', ['/PID', String(ch.pid), '/T', '/F']); } catch (e) { } try { fs.rmSync(prof, { recursive: true, force: true }); } catch (e) { } };
process.on('exit', cleanup);
(async () => {
  let page = null;
  for (let i = 0; i < 40 && !page; i++) { await sleep(1000); try { page = (await (await fetch('http://127.0.0.1:' + PORT + '/json')).json()).find(t => t.type === 'page' && /frsim/.test(t.url)); } catch (e) { } }
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise(r => ws.addEventListener('open', r)); let id = 0;
  const call = (m, p) => new Promise(res => { const my = ++id, h = e => { const x = JSON.parse(e.data); if (x.id === my) { ws.removeEventListener('message', h); res(x.result); } }; ws.addEventListener('message', h); ws.send(JSON.stringify({ id: my, method: m, params: p || {} })); });
  const ev = async x => { const r = await call('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true }); return r && r.result ? r.result.value : undefined; };
  const shot = async n => { const s = await call('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(OUT, n + '.png'), Buffer.from(s.data, 'base64')); console.log('saved', n); };
  const click = label => ev('(function(){var re=new RegExp(' + JSON.stringify('^' + label + '$') + ',"i");var b=[].slice.call(document.querySelectorAll("button,[role=button],[role=tab],a,div,span")).filter(function(e){return re.test((e.innerText||"").trim())&&e.offsetParent;}).sort(function(a,b){return a.innerText.length-b.innerText.length})[0];if(!b)return "none";b.click();return "ok";})()');
  await call('Emulation.setFocusEmulationEnabled', { enabled: true }); await call('Emulation.setDeviceMetricsOverride', { width: 1280, height: 760, deviceScaleFactor: 1, mobile: false });
  await sleep(16000); await shot('home');
  await ev('localStorage.setItem("nixBots",JSON.stringify({on:true,mine:[254],theirs:[1678,1323],pos:{},diff:{}}))'); await ev('location.reload()'); await sleep(9000);
  await click('SINGLEPLAYER'); await sleep(4500); await shot('bots-setup'); await ev('localStorage.removeItem("nixBots")');
  await ev('location.reload()'); await sleep(9000); await click('SETTINGS'); await sleep(2500); await click('DISPLAY'); await sleep(2500);
  await ev('(function(){var b=document.querySelector("#nix-gfx-section button[aria-pressed]");if(b&&b.getAttribute("aria-pressed")!=="true")b.click();window.__nixGfxSet&&window.__nixGfxSet({ao:0});var s=document.getElementById("nix-gfx-section");s&&s.scrollIntoView()})()'); await sleep(1800); await shot('graphics-settings');
  await ev('window.__nixGfxSet&&window.__nixGfxSet({on:false})'); await ev('location.reload()'); await sleep(8000); await click('MULTIPLAYER'); await sleep(3500); await shot('multiplayer');
  await ev('document.getElementById("nix-scout-btn")&&document.getElementById("nix-scout-btn").click()'); await sleep(9000); await shot('scouting');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
