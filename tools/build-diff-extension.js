'use strict';
// Builds the browser extension. It carries only our edits, never the game's own files.
//   node tools/build-diff-extension.js   (normally run through tools/build-all.js)
//
// How it works
//  1. mod-build.js writes patched copies of the game's chunks into mods/patched (used here only as the target).
//  2. For every patched chunk this script diffs original -> patched and keeps just the edits, each with enough surrounding
//     text to be found again. tools/ext-autopatch.js adds a "by shape" form of each edit (short minified names become
//     wildcards) so it still matches after the game is rebuilt and renamed.
//  3. The edits are bundled into guard.js. In the page, guard.js hooks the game's module loader (globalThis.TURBOPACK) and
//     patches each module as it registers. Rules published in dist/patches.json (RELEASE=1) replace the bundled ones
//     when they were built for the same extension version. Anything not found leaves the game unmodified.
//  Env: NO_BOT_AI=1 leaves the bots' AI out (the bots panel then drives nothing), NO293=1 leaves SPIKE (293) out, EXT_VERSION sets the version, RELEASE=1 also writes dist/patches.json.
const fs = require('fs'), path = require('path'), vm = require('vm'), AP = require('./ext-autopatch');
const root = path.join(__dirname, '..');
const SRC = path.join(root, process.env.SRC_DIR || 'site-js-live'), PATCHED = path.join(root, 'mods', 'patched');
const OUT = path.join(root, 'mods', 'extension');
const K = 64, CTX0 = 40, MERGE = 120;

// edits between a and b: [{i, del, ins}] by resyncing on 64-character windows of a found in b
function diff(a, b) {
  const edits = []; let i = 0, j = 0;
  for (;;) {
    while (i < a.length && j < b.length && a.charCodeAt(i) === b.charCodeAt(j)) { i++; j++; }
    if (i >= a.length && j >= b.length) break;
    let done = false;
    for (let d = 0; d <= a.length - i && !done; d++) {
      const w = a.substr(i + d, K);
      if (w.length < K) { edits.push({ i, del: a.slice(i), ins: b.slice(j) }); i = a.length; j = b.length; done = true; break; }
      const k = b.indexOf(w, j);
      if (k >= 0) { edits.push({ i, del: a.slice(i, i + d), ins: b.slice(j, k) }); i += d; j = k; done = true; }
      if (d > 20000) throw new Error('diff: no resync within 20000 characters at ' + i);
    }
  }
  return edits;
}
// merge near edits, then give each edit unique context
function contexted(a, edits) {
  const merged = [];
  for (const e of edits) {
    const last = merged[merged.length - 1];
    if (last && e.i - (last.i + last.del.length) < MERGE) { const gap = a.slice(last.i + last.del.length, e.i); last.del += gap + e.del; last.ins += gap + e.ins; } else merged.push({ ...e });
  }
  return merged.map(e => {
    for (let c = CTX0; ; c += 40) {
      const f = a.slice(Math.max(0, e.i - c), e.i + e.del.length + c);
      const n = a.split(f).length - 1;
      if (n === 1) return { f, r: a.slice(Math.max(0, e.i - c), e.i) + e.ins + a.slice(e.i + e.del.length, e.i + e.del.length + c) };
      if (c > 4000) throw new Error('edit at ' + e.i + ' has no unique context');
    }
  });
}
function apply(t, edits) {
  const pos = edits.map(e => { const i = t.indexOf(e.f); if (i < 0 || t.indexOf(e.f, i + 1) >= 0) throw new Error('anchor not found exactly once'); return { i, e }; }).sort((x, y) => x.i - y.i);
  for (let k = 1; k < pos.length; k++) if (pos[k].i < pos[k - 1].i + pos[k - 1].e.f.length) throw new Error('overlapping edits');
  let out = '', at = 0; for (const p of pos) { out += t.slice(at, p.i) + p.e.r; at = p.i + p.e.f.length; } return out + t.slice(at);
}


fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'files'), { recursive: true });
const rules = []; let id = 1, total = 0; const clash = {};
const rule = (regex, file, types) => rules.push({ id: id++, priority: 1, action: { type: 'redirect', redirect: { extensionPath: '/files/' + file } }, condition: { regexFilter: regex, resourceTypes: types, requestDomains: ['rebuilt.frsim.com'] } });
// load a chunk the way the browser does and return its module functions' sources
const factories = text => { const box = { TURBOPACK: [] }; box.globalThis = box; vm.runInNewContext(text, box); const out = []; for (const c of box.TURBOPACK) for (const x of c) if (typeof x === 'function') out.push(x.toString()); return out; };
const VERSION = process.env.EXT_VERSION || '0.8.1', sets = [];
// the mod's own leaderboard: a Supabase project's URL and public key from mods/leaderboard.json (or LEADERBOARD_JSON=<file>); none = no leaderboard
const LEADERBOARD = (() => { const f = process.env.LEADERBOARD_JSON || path.join(__dirname, '..', 'mods', 'leaderboard.json'); if (!fs.existsSync(f)) return null; const j = JSON.parse(fs.readFileSync(f, 'utf8')); return j && j.url && j.key ? { url: j.url, key: j.key, version: VERSION } : null; })();
for (const f of fs.readdirSync(PATCHED)) {
  const a = fs.readFileSync(path.join(SRC, f), 'utf8'), b = fs.readFileSync(path.join(PATCHED, f), 'utf8');
  const edits = contexted(a, diff(a, b));
  if (apply(a, edits) !== b) throw new Error(f + ': applying the edits to the original does not give the patched file');
  const made = edits.map(e => AP.make(e.f, e.r, a));
  // the fuzzy form must find the same single spot in today's file and give the same replacement
  for (const e of made) { const re = new RegExp(e.rx, 'g'); const hits = [...a.matchAll(re)]; if (hits.length !== 1) { console.warn('  ' + f + ': an edit has no unique fuzzy form; it will only match exactly'); e.rx = ''; continue; } const rep = e.rt.replace(/\u0001(\d+)\u0001/g, (_, k) => hits[0][+k]); if (rep !== e.r) throw new Error(f + ': fuzzy replacement differs from the exact one'); }
  // name-clash check: code we insert must not declare a short name the game already uses (a rebuild can rename the game's variables onto ours); __nix-prefixed names cannot clash
  for (const e of made) {
    let pre = 0; while (pre < e.f.length && pre < e.r.length && e.f[pre] === e.r[pre]) pre++;
    let suf = 0; while (suf < e.f.length - pre && suf < e.r.length - pre && e.f[e.f.length - 1 - suf] === e.r[e.r.length - 1 - suf]) suf++;
    for (const n of AP.clashRisk(e.r.slice(pre, e.r.length - suf))) if (new RegExp('(?<![\\w$.])' + n.replace(/\$/g, '\\$') + '(?![\\w$])').test(a)) (clash[f] = clash[f] || new Set()).add(n);
  }
  if (clash[f]) console.warn('  ' + f + ': ' + clash[f].size + ' short name(s) declared by inserted code are also used by the game here (often legal inner scopes; a game rebuild that makes one a real clash is caught at load by the per-feature compile check and that feature is switched off)');
  // run the browser path: patch each module function on its own, and compare with the patched file's functions
  const fa = factories(a), fb = factories(b), done = {};
  const got = fa.map(src => { const res = AP.applyAll(src, made, done); if (!res) return src; res.found.forEach(k => { done[k] = 1; }); return res.out; });
  if (Object.keys(done).length !== made.length) throw new Error(f + ': ' + (made.length - Object.keys(done).length) + ' edit(s) are not inside a single module');
  if (got.length !== fb.length || got.some((x, k) => x !== fb[k])) throw new Error(f + ': patching module by module does not give the patched file');
  // which features this chunk carries: the status pill uses it to say what is affected when a chunk stops matching
  const feat = [['graphics', /__nixGfx/], ['bots', /nixBots|nixBotIn/], ['robots', /10989/]].filter(([, re]) => re.test(b) && !re.test(a)).map(x => x[0]);
  sets.push({ label: f, feat, edits: made, engine: a.includes('robots:[{id:0,team:e,alliance:t.alliance') || undefined });
  console.log(f.padEnd(24), edits.length + ' edits, verified module by module (exact and by shape)');
}
// the wasm engine factory ships in a few builds (simd / nosimd); the worker loads only one, so the others are optional
const engineOptional = sets.filter(s => s.engine).map(s => s.label);
const build = JSON.parse(fs.readFileSync(path.join(root, 'cache', 'build.json'), 'utf8')).build;
// model files, served to the page at /__nix/<name> by tools/ext-models.js. A release publishes them under content-hashed names in
// dist/models (fetched from GitHub on first use and cached); a local build keeps them inside the extension.
const SHELL = +(process.env.EXT_SHELL || 1);            // bump when guard/hook/bridge change in a way older published rules can't work with
const REPO_RAW = 'https://raw.githubusercontent.com/vrobot-2/nix-10989-rebuilt-sim/master/';
const MODEL_SRC = { 'robot.json': 'mods/preview/robot.json', 'robot.bin': 'mods/preview/robot.bin', 'robot-484.json': 'mods/preview-484/robot.json', 'robot-484.bin': 'mods/preview-484/robot.bin', 'robot-7166.json': 'mods/preview-7166/robot.json', 'robot-7166.bin': 'mods/preview-7166/robot.bin', 'robot-2767.json': 'mods/preview-2767/robot.json', 'robot-2767.bin': 'mods/preview-2767/robot.bin' };
if (!process.env.NO293) Object.assign(MODEL_SRC, { 'robot-293.json': 'mods/preview-293/robot.json', 'robot-293.bin': 'mods/preview-293/robot.bin' });
const models = {};
for (const [name, rel] of Object.entries(MODEL_SRC)) {
  const buf = fs.readFileSync(path.join(root, rel)), hash = require('crypto').createHash('sha256').update(buf).digest('hex').slice(0, 12);
  if (process.env.RELEASE) { const file = name.replace(/(\.\w+)$/, '.' + hash + '$1'), dir = path.join(root, 'dist', 'models'); fs.mkdirSync(dir, { recursive: true }); if (!fs.existsSync(path.join(dir, file))) fs.writeFileSync(path.join(dir, file), buf); models[name] = { url: REPO_RAW + 'dist/models/' + file, size: buf.length, hash }; }
  else if (process.env.REMOTE_MODELS && fs.existsSync(path.join(root, 'dist', 'models', name.replace(/(\.\w+)$/, '.' + hash + '$1')))) models[name] = { url: REPO_RAW + 'dist/models/' + name.replace(/(\.\w+)$/, '.' + hash + '$1'), size: buf.length, hash };   // REMOTE_MODELS=1: a model already published on GitHub (same content) downloads on first use, like a release; the rest is bundled
  else { fs.copyFileSync(path.join(root, rel), path.join(OUT, 'files', name)); models[name] = { url: 'ext:files/' + name, size: buf.length, hash }; }
}
const FIMDIR = path.join(root, 'mods', 'fim'), fim = process.env.NO_FIM || !fs.existsSync(FIMDIR) ? [] : fs.readdirSync(FIMDIR).filter(f => /^\d+\.json$/.test(f)).map(f => { const o = JSON.parse(fs.readFileSync(path.join(FIMDIR, f), 'utf8')); return { n: o.number, name: o.name }; });
const patches = { format: 1, shell: SHELL, rev: Date.now(), ext: VERSION, build, sets, models, engineOptional, fim };
fs.writeFileSync(path.join(OUT, 'patches.json'), JSON.stringify(patches));
if (process.env.RELEASE) { fs.mkdirSync(path.join(root, 'dist'), { recursive: true }); fs.writeFileSync(path.join(root, 'dist', 'patches.json'), JSON.stringify(patches)); console.log('wrote dist/patches.json and dist/models (published rules and models)'); }
total = JSON.stringify(patches).length;
{ const eng = fs.readFileSync(path.join(__dirname, 'ext-autopatch.js'), 'utf8'), hook = fs.readFileSync(path.join(__dirname, 'ext-hook.js'), 'utf8'), gfxp = fs.readFileSync(path.join(__dirname, 'gfx-presets.js'), 'utf8'), gfx = fs.readFileSync(path.join(__dirname, 'ext-gfx.js'), 'utf8'); fs.writeFileSync(path.join(OUT, 'guard.js'), 'var __nixLeaderboard = ' + JSON.stringify(LEADERBOARD) + ';\nvar __nixBundled = ' + JSON.stringify(patches) + ';\n' + eng + '\n' + hook + '\n' + gfxp + '\n' + gfx + '\nvar __nixWorkerSrc = ' + JSON.stringify(fs.readFileSync(path.join(__dirname, 'ext-worker-shim.js'), 'utf8') + '\n' + eng + '\n' + hook) +';\n' + fs.readFileSync(path.join(__dirname, 'nix-guard.js'), 'utf8') + '\n' + fs.readFileSync(path.join(__dirname, 'ext-models.js'), 'utf8') + '\n' + fs.readFileSync(path.join(__dirname, 'ext-bots.js'), 'utf8') + (!process.env.NO_BOT_AI && fs.existsSync(path.join(root, 'mods', 'bots', 'frsim-ai.js')) ? '\n' + fs.readFileSync(path.join(root, 'mods', 'bots', 'frsim-ai.js'), 'utf8') + '\n' + fs.readFileSync(path.join(__dirname, 'ext-bots-ai.js'), 'utf8') : '') + '\n' + fs.readFileSync(path.join(__dirname, 'ext-bots-ui.js'), 'utf8') + '\n' + fs.readFileSync(path.join(__dirname, 'ext-leaderboard.js'), 'utf8') + '\n' + fs.readFileSync(path.join(__dirname, 'ext-gfx-ui.js'), 'utf8') + '\n' + fs.readFileSync(path.join(__dirname, 'changelog-data.js'), 'utf8') + '\n' + fs.readFileSync(path.join(__dirname, 'ext-changelog-ui.js'), 'utf8') + String.fromCharCode(10) + fs.readFileSync(path.join(__dirname, 'ext-scout-ui.js'), 'utf8')); }
for (const [from, to] of [['ext-bridge.js', 'bridge.js'], ['ext-popup.html', 'popup.html'], ['ext-popup.js', 'popup.js'], ['gfx-presets.js', 'gfx-presets.js'], ['changelog-data.js', 'changelog-data.js']]) fs.copyFileSync(path.join(__dirname, from), path.join(OUT, to));
fs.mkdirSync(path.join(OUT, 'fonts'), { recursive: true }); for (const ff of fs.readdirSync(path.join(__dirname, 'fonts'))) fs.copyFileSync(path.join(__dirname, 'fonts', ff), path.join(OUT, 'fonts', ff));   // Inter, Space Grotesk, JetBrains Mono (OFL) for the mod menu
fs.mkdirSync(path.join(OUT, 'icons'), { recursive: true }); for (const ff of fs.readdirSync(path.join(__dirname, 'brand', 'icons'))) fs.copyFileSync(path.join(__dirname, 'brand', 'icons', ff), path.join(OUT, 'icons', ff));   // the M logo (tools/brand)
fs.writeFileSync(path.join(OUT, 'rules.json'), JSON.stringify(rules, null, 1));
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify({
  manifest_version: 3, name: process.env.NO293 ? 'FRS Mods: Phoenix (10989) and Bruiser (484)' : (fim.length ? 'FRS Mods: Grapefruit (7166) and the FIM 2026 field winners' : 'FRS Mods: Phoenix (10989), Bruiser (484), SPIKE (293) and Grapefruit (7166)'), version: VERSION,
  description: 'Adds team 10989 BLAST Robotics Phoenix as a selectable robot. Carries only edits, downloads the game files from the site and patches them in your browser. Patches the game as it loads and keeps working across small game updates.',
  content_scripts: [{ matches: ['https://rebuilt.frsim.com/*'], js: ['guard.js'], run_at: 'document_start', world: 'MAIN', all_frames: false }, { matches: ['https://rebuilt.frsim.com/*'], js: ['bridge.js'], run_at: 'document_start', all_frames: false }],
  icons: { 16: 'icons/icon16.png', 32: 'icons/icon32.png', 48: 'icons/icon48.png', 128: 'icons/icon128.png' },
  action: { default_title: 'FRS Mods', default_popup: 'popup.html', default_icon: { 16: 'icons/icon16.png', 32: 'icons/icon32.png' } },
  permissions: ['declarativeNetRequest', 'storage', 'scripting'], host_permissions: ['https://rebuilt.frsim.com/*'],
  declarative_net_request: { rule_resources: [{ id: 'nix', enabled: true, path: 'rules.json' }] },
  web_accessible_resources: [{ resources: ['files/*', 'fonts/*'], matches: ['https://rebuilt.frsim.com/*'] }]
}, null, 1));
fs.writeFileSync(path.join(OUT, 'README.txt'), `Built for game build ${build}.\nLoad unpacked in chrome://extensions. Do not submit scores with the modded robot.\nBots in singleplayer are driven by the FRSim learning bot by tdizzy56 (https://github.com/tdizzy56/FRSIM-ai-by-claude), included with the author's permission.
Contains only edits to the game's files (no copy of them); the files are downloaded from the site and patched in the browser.\n`);
console.log('extension in', OUT, '|', rules.length, 'rules | patch rules', (total / 1024).toFixed(0), 'KB | build', build.slice(0, 8));
