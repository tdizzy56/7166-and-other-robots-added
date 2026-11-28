'use strict';
// PNG -> WebP with headless Edge/Chrome (no packages), for the README screenshots; also builds a labelled side-by-side strip.
//   node tools/png-to-webp.js in.png out.webp [--quality 0.86] [--width 1280]
//   node tools/png-to-webp.js --strip out.webp --label "Vanilla=a.png" --label "Golden hour=b.png" --label "Daylight=c.png" [--quality 0.86] [--each 640]
const fs = require('fs'), path = require('path'), os = require('os'), { spawn } = require('child_process');
const args = process.argv.slice(2), flag = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; }, all = n => args.reduce((a, v, i) => (v === '--' + n ? a.concat(args[i + 1]) : a), []);
const quality = +flag('quality', 0.86), strip = flag('strip', null), labels = all('label');
const edge = [process.env.FRS_BROWSER, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => p && fs.existsSync(p));
if (!edge) { console.error('no Edge or Chrome found'); process.exit(1); }
const jobs = strip ? { out: strip, items: labels.map(l => { const i = l.indexOf('='); return { label: l.slice(0, i), file: l.slice(i + 1) }; }) } : { out: args[1], items: [{ file: args[0] }] };
if (!jobs.items.length || !jobs.out) { console.error('usage: see the header of this file'); process.exit(1); }
const sleep = ms => new Promise(r => setTimeout(r, ms)), port = 9400 + Math.floor(Math.random() * 400), prof = fs.mkdtempSync(path.join(os.tmpdir(), 'webp-'));
(async () => {
  const ch = spawn(edge, ['--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + prof, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
  try {
    let page; for (let i = 0; i < 40 && !page; i++) { await sleep(300); try { page = (await (await fetch('http://127.0.0.1:' + port + '/json')).json()).find(t => t.type === 'page'); } catch (e) { } }
    if (!page) throw new Error('browser did not start');
    const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise(r => ws.addEventListener('open', r)); let id = 0;
    const call = (m, p) => new Promise(res => { const my = ++id, h = e => { const x = JSON.parse(e.data); if (x.id === my) { ws.removeEventListener('message', h); res(x); } }; ws.addEventListener('message', h); ws.send(JSON.stringify({ id: my, method: m, params: p || {} })); });
    const data = jobs.items.map(it => ({ label: it.label || '', url: 'data:image/png;base64,' + fs.readFileSync(it.file).toString('base64') }));
    const width = +flag('width', 1280), each = +flag('each', 640), isStrip = !!strip;
    const expr = '(async () => { const D = ' + JSON.stringify(data) + ', Q = ' + quality + ', strip = ' + isStrip + ', W = ' + (isStrip ? each : width) + ';' +
      'const imgs = await Promise.all(D.map(d => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = d.url; })));' +
      'const h = Math.round(imgs[0].height * W / imgs[0].width), pad = strip ? 4 : 0, top = strip ? 34 : 0;' +
      'const c = document.createElement("canvas"); c.width = W * imgs.length + pad * (imgs.length - 1); c.height = h + top; const x = c.getContext("2d");' +
      'x.fillStyle = "#0c0c0d"; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = "high";' +
      'imgs.forEach((im, k) => { x.drawImage(im, k * (W + pad), top, W, h); if (strip) { x.fillStyle = "#facc15"; x.font = "700 18px sans-serif"; x.textBaseline = "middle"; x.fillText(D[k].label.toUpperCase(), k * (W + pad) + 10, top / 2); } });' +
      'return c.toDataURL("image/webp", Q); })()';
    const r = await call('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    const v = r.result && r.result.result && r.result.result.value;
    if (typeof v !== 'string' || !v.startsWith('data:image/webp')) throw new Error('conversion failed: ' + JSON.stringify(r.result).slice(0, 300));
    fs.writeFileSync(jobs.out, Buffer.from(v.split(',')[1], 'base64'));
    console.log('wrote', jobs.out, (fs.statSync(jobs.out).size / 1024).toFixed(0) + ' KB');
  } finally { try { ch.kill(); } catch (e) { } try { fs.rmSync(prof, { recursive: true, force: true }); } catch (e) { } }
})().catch(e => { console.error(e.message); process.exit(1); });
