'use strict';
// Offline patch check: runs the build-time patcher (tools/mod-build.js) against a set of game chunks WITHOUT touching mods/patched, and says
// exactly which patch failed. No browser, takes a few seconds.
//   node tools/check-build.js [chunk-dir]     default: site-js-live (from node tools/fetch-live.js)
// Exit 0: every patch applied. Exit 1: a patch threw or was skipped (the message names it).
const { spawnSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const dir = path.resolve(process.argv[2] || path.join(__dirname, '..', 'site-js-live'));
if (!fs.existsSync(dir)) { console.error('no such directory: ' + dir); process.exit(2); }
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'frs-check-'));
const root = path.join(__dirname, '..');
const r = spawnSync(process.execPath, [path.join(__dirname, 'mod-build.js')], { cwd: root, encoding: 'utf8', env: { ...process.env, SRC_DIR: path.relative(root, dir), OUT_DIR: tmp }, maxBuffer: 1 << 26 });
const out = (r.stdout || '') + (r.stderr || ''), lines = out.split(/\r?\n/);
const ok = lines.filter(l => /^patched:/.test(l) && !/skipping|not found|skipped/.test(l)), soft = lines.filter(l => /skipping|not found|skipped/.test(l));
const err = lines.find(l => /^(Type)?Error:/.test(l.trim())) || (r.status ? lines.filter(l => l.trim()).slice(-3).join(' | ') : '');
const where = lines.find(l => /mod-build\.js:\d+/.test(l));
console.log(ok.length + ' patches applied' + (soft.length ? ', ' + soft.length + ' skipped' : '') + (err ? ', 1 FAILED' : ''));
soft.forEach(l => console.log('  SKIPPED ' + l.replace(/^patched:\s*/, '')));
if (err) { console.log('  FAILED  ' + err.trim()); if (where) console.log('          at ' + where.trim().slice(0, 160)); const last = ok[ok.length - 1]; if (last) console.log('          last good: ' + last.replace(/^patched:\s*/, '')); }
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(err || soft.length ? 1 : 0);
