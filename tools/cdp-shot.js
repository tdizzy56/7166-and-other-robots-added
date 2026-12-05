'use strict';
// Screenshot (and optionally evaluate JavaScript in) a running browser or the desktop app that was started with --remote-debugging-port=PORT.
//   node tools/cdp-shot.js PORT out.png ["javascript to evaluate first"] [--wait ms] [--reload]
const fs = require('fs');
const args = process.argv.slice(2), PORT = +args[0], out = args[1], expr = args[2] && !args[2].startsWith('--') ? args[2] : null;
const flag = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? +args[i + 1] : d; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const page = (await (await fetch('http://127.0.0.1:' + PORT + '/json')).json()).find(t => t.type === 'page' && /frsim/.test(t.url));
  if (!page) throw new Error('no game page on port ' + PORT);
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise(r => ws.addEventListener('open', r)); let id = 0;
  const call = (m, p) => new Promise(res => { const my = ++id, h = e => { const x = JSON.parse(e.data); if (x.id === my) { ws.removeEventListener('message', h); res(x.result); } }; ws.addEventListener('message', h); ws.send(JSON.stringify({ id: my, method: m, params: p || {} })); });
  if (args.includes('--reload')) await call('Page.reload', { ignoreCache: false });
  await sleep(flag('wait', 0));
  if (expr) { const r = await call('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); console.log(JSON.stringify(r && r.result ? r.result.value : r)); }
  if (out && out !== '-') { const r = await call('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(out, Buffer.from(r.data, 'base64')); console.log('wrote', out); }
  process.exit(0);
})().catch(e => { console.error(e.message); process.exit(1); });
