'use strict';
// Find where a snippet (or /regex/) lives in a build and show it with context: file, module id, how many matches. Use it to re-find a patch anchor after a game update.
//   node tools/find-code.js "<text>" [chunk-dir] [--re] [--ctx 120]
//   node tools/find-code.js "let \\w+=\\[2910,7558," --re
const fs = require('fs'), path = require('path');
const a = process.argv.slice(2), flag = f => a.includes(f), pos = a.filter((x, i) => !x.startsWith('--') && !(i && a[i - 1] === '--ctx'));
const pat = pos[0], dir = path.resolve(pos[1] || path.join(__dirname, '..', 'site-js-live')), ctx = +(a[a.indexOf('--ctx') + 1] || 120) || 120;
if (!pat) { console.error('usage: node tools/find-code.js "<text>" [dir] [--re] [--ctx N]'); process.exit(2); }
const re = flag('--re') ? new RegExp(pat, 'g') : new RegExp(pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
let total = 0;
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.js')).sort()) {
  const s = fs.readFileSync(path.join(dir, f), 'utf8'), ms = [...s.matchAll(re)]; if (!ms.length) continue;
  total += ms.length; console.log(`${f}  x${ms.length}`);
  for (const m of ms.slice(0, 3)) {   // the module this match is in: the nearest preceding "<id>,<fn>" start
    const before = s.slice(0, m.index), mod = [...before.matchAll(/[,\[](\d{3,6}),(?:\w+|\([\w,]*\))=>\{/g)].pop();
    console.log(`  module ${mod ? mod[1] : '?'} @${m.index}: ...${s.slice(Math.max(0, m.index - ctx), m.index).replace(/\s+/g, ' ')}→${m[0].slice(0, 160)}←${s.slice(m.index + m[0].length, m.index + m[0].length + ctx).replace(/\s+/g, ' ')}...`);
  }
}
console.log(total ? `${total} match${total === 1 ? '' : 'es'}` : 'no matches'); process.exit(total ? 0 : 1);
