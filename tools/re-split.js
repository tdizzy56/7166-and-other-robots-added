'use strict';
// Reverse-engineering helper. Splits the live game's Turbopack chunks (site-js-live, from tools/fetch-live.js) into one beautified file per
// module under re/ (gitignored: the game's code is never committed or redistributed) and writes re/modules.json with each module's
// imports, exports, size and a guessed role. Needs prettier and acorn:  NODE_PATH=<dir with node_modules> node tools/re-split.js
const fs = require('fs'), path = require('path');
const acorn = require('acorn'), prettier = require('prettier');
const SRC = path.join(__dirname, '..', 'site-js-live'), OUT = path.join(__dirname, '..', 're');

const ROLES = [   // first rule that matches the module source wins; the order goes from specific to generic
  [/fs_new|fx_new|frs-phys \(Rust, WASM\)/, 'wasm engine glue (loads frs_match.wasm, marshals config and inputs)'],
  [/MatchSim:|RAPIER|rapier/i, 'TypeScript (Rapier) match simulation'],
  [/teamByNumber|robotName:/, 'robot roster / team specs'],
  [/WebGLRenderer|MeshStandardMaterial|BufferGeometry/, 'three.js rendering / scene'],
  [/useFrame|@react-three/, 'react-three-fiber scene components'],
  [/supabase|signInWith|getSession/i, 'accounts / auth'],
  [/leaderboard/i, 'leaderboard'],
  [/WebSocket|ws:\/\/|wss:\/\//, 'online / multiplayer networking'],
  [/postMessage|onmessage/, 'worker messaging'],
  [/AudioContext|createGain|Howl/, 'audio'],
  [/localStorage|indexedDB/, 'persistence / settings'],
  [/useState|useEffect|jsx\)/, 'react UI'],
];
const roleOf = src => { for (const [re, r] of ROLES) if (re.test(src)) return r; return 'misc / library'; };

fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(path.join(OUT, 'src'), { recursive: true });
const modules = [];
(async () => {
  for (const f of fs.readdirSync(SRC).filter(f => f.endsWith('.js')).sort()) {
    const code = fs.readFileSync(path.join(SRC, f), 'utf8');
    let ast; try { ast = acorn.parse(code, { ecmaVersion: 'latest' }); } catch (e) { console.log('skip (parse)', f, e.message); continue; }
    const call = ast.body[0] && ast.body[0].expression, arr = call && call.arguments && call.arguments[0];
    if (!arr || arr.type !== 'ArrayExpression') { console.log('skip (shape)', f); continue; }
    let ids = [];
    for (const el of arr.elements.slice(1)) {
      if (el && el.type === 'Literal' && typeof el.value === 'number') { ids.push(el.value); continue; }
      if (!el || !/Function/.test(el.type)) { ids = []; continue; }
      const src = code.slice(el.start, el.end), imports = [...new Set([...src.matchAll(/\b\w\.i\((\d+)\)/g)].map(m => +m[1]))];
      const exports = []; for (const m of src.matchAll(/\b\w\.s\(\[((?:"[^"]*",\d+,[^\]]*?)*)\]/g)) for (const n of m[1].matchAll(/"(\w+)",\d+,/g)) exports.push(n[1]);
      const strings = [...new Set([...src.matchAll(/"([^"\\]{8,60})"/g)].map(m => m[1]))].slice(0, 8);
      const id = ids[0] != null ? ids[0] : 'anon' + el.start, dir = path.join(OUT, 'src', f.replace(/\.js$/, '')); fs.mkdirSync(dir, { recursive: true });
      let pretty; try { pretty = await prettier.format('const __module = ' + src + ';', { parser: 'babel', printWidth: 120 }); } catch (e) { pretty = src; }
      const role = roleOf(src), head = `// chunk ${f}  module ${id}${ids.length > 1 ? ' (+ids ' + ids.slice(1).join(',') + ')' : ''}\n// role (guess): ${role}\n// imports: ${imports.join(', ') || '-'}\n// exports: ${exports.join(', ') || '-'}\n// ANNOTATIONS: see re/NOTES.md\n\n`;
      fs.writeFileSync(path.join(dir, id + '.js'), head + pretty);
      modules.push({ chunk: f, id, ids, size: src.length, role, imports, exports, strings });
      ids = [];
    }
  }
  fs.writeFileSync(path.join(OUT, 'modules.json'), JSON.stringify(modules, null, 1));
  const byRole = {}; for (const m of modules) (byRole[m.role] = byRole[m.role] || []).push(m);
  console.log(modules.length + ' modules'); for (const [r, l] of Object.entries(byRole)) console.log(String(l.length).padStart(4), (l.reduce((a, m) => a + m.size, 0) / 1024).toFixed(0).padStart(6) + ' KB', r);
})();
