'use strict';
// Structural diff of two game builds (directories of chunk .js files, e.g. from tools/fetch-live.js or tools/dev.js snapshot).
// Minified names change on every build, so modules are compared by SHAPE: identifiers of 1-3 characters, numeric module ids and numbers
// are normalised away, then modules are paired by identical shape first and by shared strings/exports second.
//   node tools/diff-builds.js <old-dir> [new-dir=site-js-live] [--all] [--json out.json]
// Reports: modules unchanged / changed / added / removed, and which of OUR patched modules changed (those are the ones that can break a patch).
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const acorn = require('./devreq')('acorn');
const args = process.argv.slice(2).filter(a => !a.startsWith('--')), ALL = process.argv.includes('--all'), JI = process.argv.indexOf('--json');
const oldDir = path.resolve(args[0] || ''), newDir = path.resolve(args[1] || path.join(__dirname, '..', 'site-js-live'));
if (!args[0] || !fs.existsSync(oldDir) || !fs.existsSync(newDir)) { console.error('usage: node tools/diff-builds.js <old-dir> [new-dir] [--all]'); process.exit(2); }

const norm = src => src.replace(/\b[A-Za-z_$][\w$]{0,2}\b/g, m => /^(var|let|const|if|else|for|in|of|do|new|try|void|this|null|true|false|case|e|t|i)$/.test(m) && m.length > 1 ? m : '_').replace(/\d+(\.\d+)?/g, '0');
const load = dir => {
  const mods = [];
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.js'))) {
    const code = fs.readFileSync(path.join(dir, f), 'utf8'); let ast; try { ast = acorn.parse(code, { ecmaVersion: 'latest' }); } catch (e) { continue; }
    const arr = ast.body[0] && ast.body[0].expression && ast.body[0].expression.arguments && ast.body[0].expression.arguments[0]; if (!arr || arr.type !== 'ArrayExpression') continue;
    let ids = [];
    for (const el of arr.elements.slice(1)) {
      if (el && el.type === 'Literal' && typeof el.value === 'number') { ids.push(el.value); continue; }
      if (!el || !/Function/.test(el.type)) { ids = []; continue; }
      const src = code.slice(el.start, el.end), strings = new Set([...src.matchAll(/"([^"\\]{6,60})"/g)].map(m => m[1]));
      const exports = [...src.matchAll(/"(\w+)",\d+,/g)].map(m => m[1]).slice(0, 40).join(',');
      mods.push({ chunk: f, id: ids[0], size: src.length, sig: crypto.createHash('md5').update(norm(src)).digest('hex'), strings, exports });
      ids = [];
    }
  }
  return mods;
};
const jaccard = (a, b) => { if (!a.size && !b.size) return 1; let n = 0; for (const x of a) if (b.has(x)) n++; return n / (a.size + b.size - n); };

const A = load(oldDir), B = load(newDir);
const bySig = new Map(); for (const m of B) { (bySig.get(m.sig) || bySig.set(m.sig, []).get(m.sig)).push(m); }
const pairs = [], restA = [];
for (const a of A) { const c = bySig.get(a.sig); if (c && c.length) { pairs.push({ a, b: c.shift(), same: true }); } else restA.push(a); }
const used = new Set(pairs.map(p => p.b)), restB = B.filter(b => !used.has(b));
const changed = [];
for (const a of restA) {
  let best = null, bs = 0; for (const b of restB) { if (used.has(b)) continue; const s = jaccard(a.strings, b.strings) * 0.8 + (a.exports && a.exports === b.exports ? 0.2 : 0); if (s > bs) { bs = s; best = b; } }
  if (best && bs >= 0.55) { used.add(best); const add = [...best.strings].filter(x => !a.strings.has(x)), del = [...a.strings].filter(x => !best.strings.has(x)); changed.push({ a, b: best, score: bs, add, del }); } else changed.push({ a, b: null });
}
const removed = changed.filter(c => !c.b).map(c => c.a), moved = changed.filter(c => c.b), added = restB.filter(b => !used.has(b));
const patched = new Set(fs.existsSync(path.join(__dirname, '..', 'mods', 'patched')) ? fs.readdirSync(path.join(__dirname, '..', 'mods', 'patched')) : []);
console.log(`old: ${A.length} modules (${oldDir})\nnew: ${B.length} modules (${newDir})`);
console.log(`unchanged ${pairs.length}, changed ${moved.length}, removed ${removed.length}, added ${added.length}\n`);
const row = (m) => `${m.chunk} #${m.id} ${(m.size / 1024).toFixed(1)} KB`;
if (moved.length) { console.log('CHANGED modules (old -> new):'); for (const c of moved) { const flag = patched.has(c.b.chunk) || patched.has(c.a.chunk) ? '  <-- one of our patched chunks' : ''; console.log(`  ${row(c.a)} -> ${row(c.b)}  (${Math.round(c.score * 100)}% alike, ${c.b.size - c.a.size >= 0 ? '+' : ''}${c.b.size - c.a.size} B)${flag}`); if (ALL) { c.add.slice(0, 6).forEach(x => console.log('      + "' + x + '"')); c.del.slice(0, 6).forEach(x => console.log('      - "' + x + '"')); } } console.log(); }
if (removed.length) { console.log('REMOVED:'); removed.forEach(m => console.log('  ' + row(m) + ' e.g. "' + ([...m.strings][0] || '') + '"')); console.log(); }
if (added.length) { console.log('ADDED:'); added.forEach(m => console.log('  ' + row(m) + ' e.g. "' + ([...m.strings][0] || '') + '"')); console.log(); }
if (JI > 0) fs.writeFileSync(process.argv[JI + 1], JSON.stringify({ unchanged: pairs.length, changed: moved.map(c => ({ old: c.a.chunk + '#' + c.a.id, new: c.b.chunk + '#' + c.b.id, score: c.score })), removed: removed.map(m => m.chunk + '#' + m.id), added: added.map(m => m.chunk + '#' + m.id) }, null, 1));
