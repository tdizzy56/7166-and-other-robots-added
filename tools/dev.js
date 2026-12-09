'use strict';
// One entry point for the development scripts.   node tools/dev.js <command> [args]
const { spawnSync } = require('child_process'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), T = f => path.join(__dirname, f), live = path.join(root, 'site-js-live'), builds = path.join(root, 'cache', 'builds');
const node = (script, ...a) => spawnSync(process.execPath, [script, ...a], { cwd: root, stdio: 'inherit', env: process.env }).status;
const buildId = () => { try { return JSON.parse(fs.readFileSync(path.join(root, 'cache', 'build.json'), 'utf8')).build || '?'; } catch (e) { return '?'; } };
const short = id => String(id).slice(0, 8);

const COMMANDS = {
  deps: ['install the optional dev packages (acorn, prettier) into tools/.dev', () => {
    const dir = path.join(__dirname, '.dev'); fs.mkdirSync(dir, { recursive: true });
    if (!fs.existsSync(path.join(dir, 'package.json'))) fs.writeFileSync(path.join(dir, 'package.json'), '{"name":"frs-dev","version":"1.0.0","private":true}');
    return spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['i', 'acorn@8', 'prettier@3'], { cwd: dir, stdio: 'inherit', shell: process.platform === 'win32' }).status;
  }],
  status: ['live game build vs the build our files are from, and whether the patches apply to them', () => {
    const v = liveVersion(); console.log('live game build : ' + short(v || '?') + '\nour copy        : ' + short(buildId()) + (v && v === buildId() ? '  (same)' : '  (DIFFERENT: run  node tools/dev.js update)'));
    return node(T('check-build.js'));
  }],
  check: ['do all patches apply to a chunk directory? (offline, seconds)   [dir]', a => node(T('check-build.js'), ...a)],
  fetch: ['download the live game chunks into site-js-live (needs Chrome)', () => node(T('fetch-live.js'))],
  snapshot: ['keep a copy of site-js-live under cache/builds/<build> for later diffs', () => {
    const id = short(buildId()), dst = path.join(builds, id); fs.mkdirSync(dst, { recursive: true });
    for (const f of fs.readdirSync(live)) if (f.endsWith('.js')) fs.copyFileSync(path.join(live, f), path.join(dst, f)); console.log('saved ' + dst); return 0;
  }],
  diff: ['structural diff of two builds   <old-dir|build-id> [new-dir]   (default new: site-js-live)', a => {
    const old = a[0] && fs.existsSync(path.join(builds, a[0])) ? path.join(builds, a[0]) : a[0];
    if (!old) { console.log('snapshots: ' + (fs.existsSync(builds) ? fs.readdirSync(builds).join(', ') : 'none') + '\nusage: node tools/dev.js diff <snapshot-id|dir> [new-dir] [--all]'); return 2; }
    return node(T('diff-builds.js'), old, ...a.slice(1));
  }],
  update: ['full update check: fetch -> snapshot old -> check patches -> diff against the previous build   (the one command to run when the game changes)', () => {
    const before = short(buildId()); if (fs.existsSync(live)) { const dst = path.join(builds, before); if (!fs.existsSync(dst)) { fs.mkdirSync(dst, { recursive: true }); for (const f of fs.readdirSync(live)) if (f.endsWith('.js')) fs.copyFileSync(path.join(live, f), path.join(dst, f)); } }
    if (node(T('fetch-live.js'))) return 1; const after = short(buildId()); console.log('\nbuild ' + before + ' -> ' + after);
    const rc = node(T('check-build.js')); if (before !== after && fs.existsSync(path.join(builds, before))) { console.log('\n--- what changed ---'); node(T('diff-builds.js'), path.join(builds, before)); }
    return rc;
  }],
  find: ['find a snippet or regex in the live chunks   "<text>" [dir] [--re]', a => node(T('find-code.js'), ...a)],
  module: ['print an annotated module from re/   <id> [--head N]', a => node(T('show-module.js'), ...a)],
  build: ['patch + build the extension (mods/extension)', () => node(T('build-all.js'))],
  test: ['smoke test (extension against the live game) and the 3 v 3 bots test', () => { const a = node(T('smoke.js'), '--no-net'); const b = node(T('test-bots.js'), '--full'); return a || b; }],
  bots: ['bots only: 3 v 3 match, start poses legal and apart', () => node(T('test-bots.js'), '--full')],
  map: ['screenshot of the setup map with bots   [out.png]', a => node(T('dev-setup-map.js'), ...a, '--bots')],
  shot: ['screenshot of the running desktop app or a browser   <cdp-port> <out.png>', a => node(T('cdp-shot.js'), ...a)],
  split: ['rebuild the local annotated source tree re/ (gitignored)', () => { const r = spawnSync(process.execPath, [T('re-split.js')], { cwd: root, stdio: 'inherit', env: { ...process.env, NODE_PATH: path.join(__dirname, '.dev', 'node_modules') } }); return r.status; }],
  watch: ['quick check of the live build id only (a few KB, no browser)', () => { const v = liveVersion(); console.log(v ? 'live ' + short(v) + ' vs ours ' + short(buildId()) + (v === buildId() ? ': unchanged' : ': CHANGED') : 'could not reach the game'); return v && v !== buildId() ? 10 : 0; }],
  release: ['print the release checklist and the current versions', () => { for (const [f, re] of [['desktop/Cargo.toml', /^version = "([^"]+)"/m], ['desktop/tauri.conf.json', /"version": "([^"]+)"/], ['mods/extension/manifest.json', /"version": "([^"]+)"/]]) { try { console.log(f.padEnd(30), (re.exec(fs.readFileSync(path.join(root, f), 'utf8')) || [])[1]); } catch (e) { console.log(f.padEnd(30), '-'); } } console.log('\nsee docs/DEV-TOOLS.md'); return 0; }],
};
function liveVersion() { const r = spawnSync(process.execPath, ['-e', "fetch('https://rebuilt.frsim.com/version').then(r=>r.json()).then(j=>console.log(j.build||'')).catch(()=>{})"], { encoding: 'utf8' }); return (r.stdout || '').trim() || null; }

const [cmd, ...rest] = process.argv.slice(2);
if (!cmd || !COMMANDS[cmd]) { console.log('node tools/dev.js <command>\n'); for (const [k, [d]] of Object.entries(COMMANDS)) console.log('  ' + k.padEnd(9) + d); process.exit(cmd ? 2 : 0); }
process.exit(COMMANDS[cmd][1](rest) || 0);
