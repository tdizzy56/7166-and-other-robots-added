'use strict';
// Render a local HTML file to a PNG with headless Edge/Chrome (no packages). Used for the brand images in docs/brand.
//   node tools/page-shot.js in.html out.png [width=1600] [height=900]
const fs = require('fs'), path = require('path'), os = require('os'), { spawn, execFileSync } = require('child_process');
const [inFile, outFile, W = '1600', H = '900'] = process.argv.slice(2);
if (!inFile || !outFile) { console.error('usage: node tools/page-shot.js in.html out.png [width] [height]'); process.exit(1); }
const exe = [process.env.FRS_BROWSER, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => p && fs.existsSync(p));
if (!exe) { console.error('no Edge or Chrome found'); process.exit(1); }
const sleep = ms => new Promise(r => setTimeout(r, ms)), port = 9300 + Math.floor(Math.random() * 600), prof = fs.mkdtempSync(path.join(os.tmpdir(), 'pageshot-'));
(async () => {
  const ch = spawn(exe, ['--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + prof, '--no-first-run', '--hide-scrollbars', '--allow-file-access-from-files', 'about:blank'], { stdio: 'ignore' });
  try {
    let page; for (let i = 0; i < 40 && !page; i++) { await sleep(300); try { page = (await (await fetch('http://127.0.0.1:' + port + '/json')).json()).find(t => t.type === 'page'); } catch (e) { } }
    if (!page) throw new Error('browser did not start');
    const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise(r => ws.addEventListener('open', r)); let id = 0;
    const call = (m, p) => new Promise(res => { const my = ++id, h = e => { const x = JSON.parse(e.data); if (x.id === my) { ws.removeEventListener('message', h); res(x); } }; ws.addEventListener('message', h); ws.send(JSON.stringify({ id: my, method: m, params: p || {} })); });
    await call('Emulation.setDeviceMetricsOverride', { width: +W, height: +H, deviceScaleFactor: 1, mobile: false });
    await call('Page.enable'); await call('Page.navigate', { url: 'file:///' + path.resolve(inFile).replace(/\\/g, '/') });
    await sleep(1500); await call('Runtime.evaluate', { expression: 'document.fonts.ready.then(() => true)', awaitPromise: true }); await sleep(300);
    const r = await call('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: +W, height: +H, scale: 1 } });
    if (!r.result || !r.result.data) throw new Error('screenshot failed: ' + JSON.stringify(r).slice(0, 200));
    fs.mkdirSync(path.dirname(path.resolve(outFile)), { recursive: true }); fs.writeFileSync(outFile, Buffer.from(r.result.data, 'base64'));
    console.log('wrote', outFile, (fs.statSync(outFile).size / 1024).toFixed(0) + ' KB');
  } finally { try { execFileSync('taskkill', ['/PID', String(ch.pid), '/T', '/F'], { stdio: 'ignore' }); } catch (e) { } await sleep(500); try { fs.rmSync(prof, { recursive: true, force: true }); } catch (e) { } }
})().then(() => process.exit(0), e => { console.error(e.message); process.exit(1); });
