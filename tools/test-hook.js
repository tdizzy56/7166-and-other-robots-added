'use strict';
// Checks the loader's safety net without a browser: a feature whose patch does not compile is switched off (for the whole game) and the other
// features still apply; and the crash-loop breaker pauses mods after repeated failures. Run: node tools/test-hook.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const AP = require('./ext-autopatch.js'), hookSrc = fs.readFileSync(path.join(__dirname, 'ext-hook.js'), 'utf8');
let bad = 0; const check = (name, ok, extra) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); if (!ok) bad++; };

function load(rules, store, mods) {
  const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
  const box = { localStorage: ls, document: { documentElement: { getAttribute: () => null } }, console, setTimeout: f => { (box.__timers = box.__timers || []).push(f); return 0; }, Function, Object, Array, JSON, Math, Date, String, Number, __nixAutoPatch: AP, __nixBundled: rules, TURBOPACK: [] };
  box.globalThis = box; box.self = box; vm.createContext(box); vm.runInContext(hookSrc, box);
  return box;
}
const mk = (label, f, r) => ({ label, edits: [AP.make(f, r, null)], done: {}, modes: [], feat: [] });
const body = 'function(a,b,c){let x=1;return a+x;}', other = 'function(p,q){let y=2;return p+y;}', F = t => (0, eval)('(' + t + ')');
const rules = () => ({ format: 1, ext: '0', shell: 's', rev: 1, build: 'abcdef012', sets: [
  mk('good feature', 'let x=1;', 'let x=1;globalThis.__good=1;'),
  mk('broken feature', 'return a+x;', 'let x=3;return a+x;'),          // redeclares x: does not compile
] });

// 1. one bad feature is switched off, the good one still applies, and the module runs
{
  const g = load(rules(), {}), chunk = [F(body)]; g.TURBOPACK.push(chunk);
  const patched = chunk[0]; let ran = 0; try { ran = patched(1, 2, 3); } catch (e) { }
  check('module still runs', ran === 2, 'result ' + ran);
  check('good feature applied', g.__nixMods.chunks['good feature'] && /^patched/.test(g.__nixMods.chunks['good feature']));
  check('broken feature switched off and reported', !g.__nixMods.chunks['broken feature'] && g.__nixMods.errors.some(e => /broken feature was switched off/.test(e)), JSON.stringify(g.__nixMods.errors));
}
// 2. a switched-off feature is not applied in later modules either (never half applied)
{
  const R = rules(); R.sets[1] = { label: 'broken feature', edits: [AP.make('return a+x;', 'let x=3;return a+x;', null), AP.make('return p+y;', 'return p+y+0;', null)], done: {}, modes: [], feat: [] };
  const g = load(R, {}), c1 = [F(body)], c2 = [F(other)]; g.TURBOPACK.push(c1); g.TURBOPACK.push(c2);
  check('later edit of a failed feature is skipped', c2[0] === other || !/y\+0/.test(String(c2[0])));
}
// 3. breaker: three recent failures pause mods; old failures do not
{
  const now = Date.now(), store = { nixBreaker: JSON.stringify([now - 1000, now - 2000, now - 3000]) };
  const g = load(rules(), store, true), chunk = [F(body)]; g.TURBOPACK.push(chunk);
  check('breaker pauses after 3 failures in 10 min', g.__nixMods.paused === true || g.__nixMods.rules && /^paused/.test(g.__nixMods.rules) , String(g.__nixMods.rules));
  const store2 = { nixBreaker: JSON.stringify([now - 2000000, now - 2100000, now - 2200000]) };
  const g2 = load(rules(), store2), c2 = [F(body)]; g2.TURBOPACK.push(c2);
  check('old failures are ignored', !/^paused/.test(String(g2.__nixMods.rules || '')));
}
// 4. a page where nothing has loaded yet (landing page) is not a failure; a real patch error is
{
  const store = {}, g = load(rules(), store); (g.__timers || []).forEach(f => f());
  check('landing page without errors leaves the breaker empty', !('nixBreaker' in store));
  const store2 = {}, g2 = load(rules(), store2); g2.__nixMods.errors.push('x'); (g2.__timers || []).forEach(f => f());
  check('a page with a patch error is counted', JSON.parse(store2.nixBreaker || '[]').length === 1);
}
process.exit(bad ? 1 : 0);
