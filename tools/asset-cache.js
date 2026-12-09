'use strict';
/*
 * Local asset cache and request filter for the fleet's browsers (DevTools Fetch interception): the game's files are served from disk, the
 * requests the bot never needs are answered locally, and an hourly check looks for a new build.
 *
 *   attach(send, addHandler [, sessionId])    called for the page and for each worker session by rebuilt-session.js
 *   startUpdateWatcher({ onUpdate })          hourly: compare the live build hash with the cached one; on a change, drop the mutable files
 *   stats()                                   { hit, miss, blocked, faked, passed, bytesFromCache }
 *
 *  - GET files of the game's origin are cached under cache/files/ (the first miss is fetched once, shared by all instances at the same moment).
 *    /_next/static/* is content-hashed and immutable; the page HTML and unhashed files (sounds, images) belong to one build and are dropped
 *    when the build changes.
 *  - /version is FROZEN to the cached build, so the page never decides mid-run that it is out of date and reloads; the update check is ours.
 *  - Analytics and telemetry (Google Tag Manager, Cloudflare insights and rum) get an empty answer; /geo gets a generic one (the real one
 *    would hand the page the machine's city and region for nothing).
 *  - Everything else (POST, sockets, multiplayer calls) passes through untouched.
 */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ORIGIN = 'https://rebuilt.frsim.com', DIR = path.join(__dirname, '..', 'cache'), FILES = path.join(DIR, 'files');
fs.mkdirSync(FILES, { recursive: true });
const PATCHED = path.join(__dirname, '..', 'mods', 'patched');
const OFFLINE = process.env.NIX_OFFLINE === '1';
const S = { hit: 0, miss: 0, blocked: 0, faked: 0, passed: 0, bytesFromCache: 0, failed: [] };
const BLOCKED = [/googletagmanager\.com/, /google-analytics\.com/, /cloudflareinsights\.com/, /\/cdn-cgi\/rum/];
const PATTERNS = [ORIGIN + '/*', 'https://www.googletagmanager.com/*', 'https://static.cloudflareinsights.com/*', 'https://*.google-analytics.com/*'];
const key = u => crypto.createHash('sha1').update(u).digest('hex');
const metaOf = u => path.join(FILES, key(u) + '.json'), binOf = u => path.join(FILES, key(u) + '.bin');
const immutable = u => u.startsWith(ORIGIN + '/_next/static/');
const inflight = new Map();
const build = () => { try { return JSON.parse(fs.readFileSync(path.join(DIR, 'build.json'), 'utf8')); } catch (e) { return null; } };
const setBuild = b => fs.writeFileSync(path.join(DIR, 'build.json'), JSON.stringify(b));

function readCached(u) { try { const m = JSON.parse(fs.readFileSync(metaOf(u), 'utf8')); return { m, body: fs.readFileSync(binOf(u)) }; } catch (e) { return null; } }
async function fillOne(u, headers) {
  if (inflight.has(u)) return inflight.get(u);
  const p = (async () => {
    const r = await fetch(u, { headers: { accept: headers.Accept || headers.accept || '*/*', 'user-agent': headers['User-Agent'] || headers['user-agent'] || 'Mozilla/5.0' } });
    if (r.status !== 200) return null;
    const body = Buffer.from(await r.arrayBuffer()); if (body.length > 60 * 1024 * 1024) return null;
    const m = { url: u, type: r.headers.get('content-type') || 'application/octet-stream', at: Date.now() };
    fs.writeFileSync(binOf(u), body); fs.writeFileSync(metaOf(u), JSON.stringify(m)); return { m, body };
  })().finally(() => inflight.delete(u));
  inflight.set(u, p); return p;
}
const headersFor = (type, extra = []) => [{ name: 'content-type', value: type }, { name: 'cache-control', value: 'no-store' }, { name: 'access-control-allow-origin', value: '*' }].concat(extra);
// a chunk served here is already patched on disk, so the in-page hook finds no anchors and would report it "not found".
// stamp it into __nixMods.chunks as the chunk runs so the status badge counts it (the real extension patches live and records itself).
const served = name => ';globalThis.__nixMods=globalThis.__nixMods||{chunks:{},models:{},errors:[]};globalThis.__nixMods.chunks[' + JSON.stringify(name) + ']="patched (served)";\n';

async function attach(send, addHandler, sessionId) {
  await send('Fetch.enable', { patterns: PATTERNS.map(urlPattern => ({ urlPattern, requestStage: 'Request' })) }, sessionId);
  addHandler(async m => {
    if (m.method !== 'Fetch.requestPaused' || (m.sessionId || null) !== (sessionId || null)) return;
    const { requestId, request } = m.params, u = request.url, go = (method, p) => send(method, Object.assign({ requestId }, p || {}), sessionId);
    // NIX_OFFLINE=1 simulates no network: whatever is not on disk fails like a dead connection (the list is in stats().failed)
    const pass = () => { if (OFFLINE) { S.failed.push(request.method + ' ' + u.slice(0, 160)); return go('Fetch.failRequest', { errorReason: 'InternetDisconnected' }); } return go('Fetch.continueRequest'); };
    const fulfill = (code, type, body) => go('Fetch.fulfillRequest', { responseCode: code, responseHeaders: headersFor(type), body: Buffer.from(body).toString('base64') });
    try {
      if (BLOCKED.some(r => r.test(u))) { S.blocked++; return await fulfill(u.endsWith('.js') || /\/gtag\/js|beacon\.min\.js|insights/.test(u) ? 200 : 204, 'application/javascript', ''); }
      let p; try { p = new URL(u); } catch (e) { return await go('Fetch.continueRequest'); }
      if (p.origin !== ORIGIN) { S.passed++; return await pass(); }
      if (p.pathname === '/geo') { S.faked++; return await fulfill(200, 'application/json', '{"c":"US","r":"","t":""}'); }
      if (p.pathname === '/version') { const b = build(); if (b) { S.faked++; return await fulfill(200, 'application/json', JSON.stringify(b)); } }
      if (request.method !== 'GET' || p.pathname.startsWith('/api/') || p.pathname.startsWith('/_next/data/') || p.pathname.startsWith('/cdn-cgi/')) { S.passed++; return await pass(); }
      // the custom robot's model data (built by tools/robot-build.js) is served from mods/preview under /__nix/
      if (!process.env.NOPATCH && p.pathname.startsWith('/__nix/')) { const bn = path.basename(p.pathname), mt = /^robot-(484|293|7166|2767)\.(json|bin)$/.exec(bn), nf = mt ? path.join(__dirname, '..', 'mods', 'preview-' + mt[1], bn.replace('robot-' + mt[1], 'robot')) : path.join(__dirname, '..', 'mods', 'preview', bn); if (/^robot(-484|-293|-7166|-2767)?\.(json|bin)$/.test(bn) && fs.existsSync(nf)) { S.faked++; return await fulfill(200, nf.endsWith('.json') ? 'application/json' : 'application/octet-stream', fs.readFileSync(nf)); } }
      // patched chunks (mods/patched/<name>.js, written by tools/mod-build.js) are served instead of the live file, local sessions only
      if (process.env.NIX_STUB_DIR && p.pathname.startsWith('/_next/static/chunks/') && !/^(XHR|Fetch)$/.test(m.params.resourceType || '')) { const sf = path.join(process.env.NIX_STUB_DIR, path.basename(p.pathname)); if (fs.existsSync(sf)) { S.faked++; return await fulfill(200, 'application/javascript', served(path.basename(p.pathname)) + fs.readFileSync(sf)); } }
      if (!process.env.NOPATCH && !process.env.NIX_STUB_DIR && p.pathname.startsWith('/_next/static/chunks/')) { const pf = path.join(PATCHED, path.basename(p.pathname)); if (fs.existsSync(pf)) { S.faked++; return await fulfill(200, 'application/javascript', served(path.basename(p.pathname)) + fs.readFileSync(pf)); } }
      const key0 = ORIGIN + p.pathname + p.search;               // the query string stays part of the key (image optimiser sizes, etc.)
      let c = readCached(key0);
      if (c) { S.hit++; S.bytesFromCache += c.body.length; return await fulfill(200, c.m.type, c.body); }
      S.miss++; c = OFFLINE ? null : await fillOne(key0, request.headers || {});
      if (c) return await fulfill(200, c.m.type, c.body);
      return await pass();
    } catch (e) { try { await go('Fetch.continueRequest'); } catch (e2) { } }
  });
}

// ---- the hourly update check ----
async function liveBuild() { const r = await fetch(ORIGIN + '/version', { headers: { 'user-agent': 'Mozilla/5.0' } }); if (!r.ok) throw new Error('version ' + r.status); return r.json(); }
function purgeMutable() { let n = 0; for (const f of fs.readdirSync(FILES)) { if (!f.endsWith('.json')) continue; try { const m = JSON.parse(fs.readFileSync(path.join(FILES, f), 'utf8')); if (!immutable(m.url)) { fs.unlinkSync(path.join(FILES, f)); try { fs.unlinkSync(path.join(FILES, f.replace(/\.json$/, '.bin'))); } catch (e) { } n++; } } catch (e) { } } return n; }
async function checkNow(log = () => { }) {
  const live = await liveBuild(), mine = build();
  if (!mine) { setBuild(live); log(`cache: first build recorded ${String(live.build).slice(0, 8)}`); return { changed: false, first: true, live }; }
  if (mine.build === live.build && mine.rooms === live.rooms) { log(`cache: build ${String(live.build).slice(0, 8)} is current`); return { changed: false, live }; }
  try { if (fs.readdirSync(PATCHED).length) { log(`cache: a newer build ${String(live.build).slice(0, 8)} is live, but this cache is PINNED to ${String(mine.build).slice(0, 8)} because mods/patched holds a patched chunk (delete it to follow the live site)`); return { changed: false, pinned: true, live, old: mine }; } } catch (e) { }
  const n = purgeMutable(); setBuild(live); log(`cache: NEW BUILD ${String(live.build).slice(0, 8)} (was ${String(mine.build).slice(0, 8)}): dropped ${n} mutable files`);
  return { changed: true, live, old: mine };
}
// Call once at start (records or compares the build) and then every hour. onUpdate(info) runs when the build changed: reload idle instances there.
function startUpdateWatcher({ everyMs = 3600000, onUpdate = () => { }, log = () => { } } = {}) {
  const run = () => checkNow(log).then(r => { if (r.changed) onUpdate(r); }).catch(e => log('cache: update check failed: ' + String(e.message).slice(0, 80)));
  run(); const t = setInterval(run, everyMs); if (t.unref) t.unref();
  return { stop: () => clearInterval(t), checkNow: run };
}
module.exports = { attach, startUpdateWatcher, checkNow, purgeMutable, stats: () => Object.assign({}, S), DIR };
