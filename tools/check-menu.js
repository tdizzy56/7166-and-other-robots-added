'use strict';
// Launches FRS with the extension (debug port), checks the badge and the retry button, opens the popup (mod menu), flips a switch and checks the page sees it.
const { spawnSync } = require('child_process'), fs = require('fs'), path = require('path');
const PORT = 9400 + Math.floor(Math.random() * 500),   // a fresh port each run, so a window left by an earlier run is never reused
  sleep = ms => new Promise(r => setTimeout(r, ms));
async function cdp(wsUrl) { const ws = new WebSocket(wsUrl); await new Promise(r => ws.addEventListener('open', r)); let id = 0;
  const call = (method, params) => new Promise(res => { const my = ++id, h = e => { const m = JSON.parse(e.data); if (m.id === my) { ws.removeEventListener('message', h); res(m.result); } }; ws.addEventListener('message', h); ws.send(JSON.stringify({ id: my, method, params })); });
  return { call, ev: async x => (await call('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result.value, close: () => ws.close() }; }
(async () => {
  const r = spawnSync('node', [path.join(__dirname, 'open-frs.js')], { env: Object.assign({}, process.env, { FRS_DEBUG_PORT: String(PORT) }), encoding: 'utf8' }); const out = r.stdout.trim(); console.log(out);
  const prof = /profile (.+?)\)?$/.exec(out)[1].replace(/\)$/, ''); await sleep(14000);
  let targets = await (await fetch('http://127.0.0.1:' + PORT + '/json')).json(); const page = targets.find(t => t.type === 'page' && /frsim/.test(t.url));
  const P = await cdp(page.webSocketDebuggerUrl);
  console.log('PAGE   ', await P.ev("JSON.stringify({badge:(document.getElementById('nix-mods-badge')||{}).textContent,retry:(document.getElementById('nix-mods-retry')||{}).textContent,settings:document.documentElement.getAttribute('data-nix-settings'),status:(document.documentElement.getAttribute('data-nix-status')||'').slice(0,60)})"));
  const id = await P.ev("document.documentElement.getAttribute('data-nix-ext-id')"); console.log('EXT ID ', id);
  const nt = await (await fetch('http://127.0.0.1:' + PORT + '/json/new?chrome-extension://' + id + '/popup.html', { method: 'PUT' })).json(); await sleep(2500);
  const U = await cdp(nt.webSocketDebuggerUrl);
  console.log('POPUP  ', await U.ev("JSON.stringify({status:document.getElementById('status').textContent,master:document.getElementById('master').checked,phoenix:document.getElementById('phoenix').checked,bruiser:document.getElementById('bruiser').checked,badge:document.getElementById('badge').checked})"));
  console.log('FONTS  ', await U.ev("document.fonts.ready.then(function(){return JSON.stringify([].slice.call(document.fonts).map(function(f){return f.family+' '+f.weight+':'+f.status}))})"));
  // MENU_GFX=1 turns Graphics on first so the screenshot shows the sliders (README picture)
  if (process.env.MENU_GFX) { await U.ev("(function(){var c=document.getElementById('gfx');if(!c.checked)c.click();var s=document.getElementById('sl-sunElevDeg');return !!s})()"); await sleep(500); }
  await U.call('Emulation.setDeviceMetricsOverride', { width: 356, height: process.env.MENU_GFX ? 1040 : 760, deviceScaleFactor: 2, mobile: false }); await sleep(700);
  fs.mkdirSync(path.join(__dirname, '..', 'results'), { recursive: true }); const shot = await U.call('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(__dirname, '..', 'results', 'popup.png'), Buffer.from(shot.data, 'base64')); console.log('SHOT    results/popup.png');
  await U.ev("(function(){var c=document.getElementById('phoenix');c.checked=false;c.dispatchEvent(new Event('change'));return 1})()"); await sleep(1500);
  console.log('PAGE after switching Phoenix off:', await P.ev("document.documentElement.getAttribute('data-nix-settings')"));
  U.close(); P.close(); try { const b = await (await fetch('http://127.0.0.1:' + PORT + '/json/version')).json(); const bw = new WebSocket(b.webSocketDebuggerUrl); await new Promise(r => bw.addEventListener('open', r)); bw.send(JSON.stringify({ id: 1, method: 'Browser.close' })); await sleep(500); } catch (e) { } process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
