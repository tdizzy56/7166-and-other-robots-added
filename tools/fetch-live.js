'use strict';
// Record every JavaScript chunk the LIVE game loads (no cache, no patches) while going landing -> picker -> setup -> match, and download them to site-js-live/.   node tools/fetch-live.js
const fs = require('fs'), path = require('path');
const { launch } = require('./rebuilt-session');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const OUT = process.env.FETCH_OUT || path.join(__dirname, '..', 'site-js-live');
(async () => {
  const s = await launch({ size: '1100,760', cache: false, hook: '/* fetch-live: track the game workers */' });   // a hook makes the session keep a handle on each worker
  const urls = new Set(); s.on('Network.requestWillBeSent', p => { const u = p && p.request && p.request.url; if (u && /\/_next\/static\/.*\.js(\?|$)/.test(u)) urls.add(u.split('?')[0]); });
  try {
    await s.send('Network.enable'); await s.send('Page.addScriptToEvaluateOnNewDocument', { source: 'var __W=Worker;window.__wk=[];Worker=function(u,o){window.__wk.push(String(u));return new __W(u,o)};Worker.prototype=__W.prototype;' }); await s.goHome(); await sleep(1500);
    await s.toMatch({ stopAt: 'setup', timeoutMs: 60000 }); await sleep(1500);
    await s.ev(`(function(){ var b=[].slice.call(document.querySelectorAll('button')).filter(function(x){return /^change$/i.test(x.innerText.trim());})[0]; if(b) b.click(); })()`); await sleep(2500);
    await s.ev(`(function(){ var b=[].slice.call(document.querySelectorAll('button')).filter(function(x){return /^back$/i.test(x.innerText.trim());})[0]; if(b) b.click(); })()`); await sleep(1200);
    await s.toMatch({ timeoutMs: 90000 }); await sleep(6000);
    // the physics worker loads its own chunks with importScripts (the engine factory, the worker's match code): the page's network log never sees them
    for (const w of await s.workerEval('JSON.stringify(performance.getEntriesByType("resource").map(function(e){ return e.name; }))')) { try { for (const u of JSON.parse(w.value || '[]')) if (/\/_next\/static\/.*\.js(\?|$)/.test(u)) urls.add(u.split('?')[0]); } catch (e) { } }
    // the physics worker loads its chunks inside the worker (invisible to page network events): read them from the Worker URL
    try { for (const w of JSON.parse(await s.ev('JSON.stringify(window.__wk||[])'))) { const u = new URL(w); urls.add(u.origin + u.pathname); const m = /#params=([^&]+)/.exec(u.hash); if (m) for (const c of JSON.parse(decodeURIComponent(m[1]))[0]) urls.add(u.origin + c.split('?')[0]); } } catch (e) { console.warn('worker chunk list unavailable:', e.message); }
  } finally { s.close(); }
  fs.mkdirSync(OUT, { recursive: true }); let n = 0, fresh = 0;
  for (const u of urls) { const f = path.join(OUT, path.basename(u)); n++; if (fs.existsSync(f)) continue; const r = await fetch(u, { headers: { 'user-agent': 'Mozilla/5.0' } }); if (r.ok) { fs.writeFileSync(f, Buffer.from(await r.arrayBuffer())); fresh++; } }
  // drop chunks of older builds: stale copies would match the same anchors as the new ones
  const keep = new Set([...urls].map(u => path.basename(u))); let gone = 0; for (const f of fs.readdirSync(OUT)) if (f.endsWith('.js') && !keep.has(f)) { fs.unlinkSync(path.join(OUT, f)); gone++; }
  console.log(`removed ${gone} stale chunks`);
  console.log(`chunks requested: ${n}, newly downloaded: ${fresh}, total in ${OUT}: ${fs.readdirSync(OUT).filter(x => x.endsWith('.js')).length}`);
  // remember which game build these files are (the release build labels its rules with it, and the nightly watcher compares against it)
  try { const v = await (await fetch('https://rebuilt.frsim.com/version')).json(); if (v && v.build) { fs.mkdirSync(path.join(__dirname, '..', 'cache'), { recursive: true }); fs.writeFileSync(path.join(__dirname, '..', 'cache', 'build.json'), JSON.stringify(v)); console.log('game build ' + String(v.build).slice(0, 8)); } } catch (e) { console.warn('could not read /version: ' + e.message); }
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
