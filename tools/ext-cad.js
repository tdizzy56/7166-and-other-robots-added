// Robot CAD (page side, bundled into guard.js after the bots UI): a CAD button on the singleplayer setup screen opens a panel where any team's
// CAD export (.glb) can be uploaded. The file is converted here, in the browser: hardware and bumpers are dropped, every part is simplified
// (vertex clustering, as tools/robot-build-*.js do), colours come from the CAD's materials. The result is saved in this site's IndexedDB and
// mods/cad-render.js draws it in place of that robot's own model, everywhere the game draws robots (picker, match, replays).
// Only the look changes: the robot still drives and shoots as its spec says. Moving parts stay still (the custom CAD robots in the mod
// animate theirs; that needs a per-robot build).
// Saved per team: IndexedDB "nix-cad" / "models" (the mesh), localStorage "nixCad" (index: name, triangles, up axis, turn), so the renderer
// knows without waiting which robots have CAD.
(function () {
  'use strict';
  if (window.__nixCadUI) return; window.__nixCadUI = 1;
  var DB = 'nix-cad', STORE = 'models';
  var readIdx = function () { try { return JSON.parse(localStorage.getItem('nixCad') || '{}') || {}; } catch (e) { return {}; } };
  var idx = readIdx(), saveIdx = function () { try { localStorage.setItem('nixCad', JSON.stringify(idx)); } catch (e) { } };
  var open = function () { return new Promise(function (res, rej) { var r = indexedDB.open(DB, 1); r.onupgradeneeded = function () { r.result.createObjectStore(STORE); }; r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; }); };
  var tx = function (mode, fn) { return open().then(function (d) { return new Promise(function (res, rej) { var t = d.transaction(STORE, mode), st = t.objectStore(STORE), out = fn(st); t.oncomplete = function () { res(out && out.result); d.close(); }; t.onerror = function () { rej(t.error); d.close(); }; }); }); };
  var cache = {};
  window.__nixCadHas = function (n) { try { if (localStorage.getItem('nixModsOff') === '1') return false; } catch (e) { } return !!idx[String(n)]; };
  window.__nixCadInfo = function (n) { return idx[String(n)] || null; };
  window.__nixCadLoad = function (n) { n = String(n); var key = n + ':' + ((idx[n] && idx[n].at) || 0); if (!cache[key]) cache[key] = tx('readonly', function (st) { return st.get(n); }); return cache[key]; };
  // read the saved models ahead of time, so a CAD robot is drawn as soon as it is picked
  try { setTimeout(function () { Object.keys(idx).forEach(function (n) { window.__nixCadLoad(n).catch(function () { }); }); }, 1500); } catch (e) { }
  // skins: a picture file per team, put on the robot by its renderer (only 7166 for now: mods/thunder-render.js puts it on the intake).
  // The file is kept as it is in the same store under "skin:<team>"; localStorage "nixSkin" holds name, size, glow and when it was saved.
  var readSkins = function () { try { return JSON.parse(localStorage.getItem('nixSkin') || '{}') || {}; } catch (e) { return {}; } };
  var skins = readSkins(), saveSkins = function () { try { localStorage.setItem('nixSkin', JSON.stringify(skins)); } catch (e) { } }, skinCache = {};
  window.__nixSkinInfo = function (n) { try { if (localStorage.getItem('nixModsOff') === '1') return null; } catch (e) { } var k = skins[String(n)]; return k && k.kind !== 'none' ? k : null; };
  window.__nixSkinLoad = function (n) { n = String(n); var key = n + ':' + ((skins[n] && skins[n].at) || 0); if (!skinCache[key]) skinCache[key] = tx('readonly', function (st) { return st.get('skin:' + n); }); return skinCache[key]; };
  try { setTimeout(function () { Object.keys(skins).forEach(function (n) { window.__nixSkinLoad(n).catch(function () { }); }); }, 1500); } catch (e) { }

  // ---- the converter ----
  var HW = /BHCS|SHCS|FHCS|button head|socket head|countersunk|screw|bolt|washer|\bnut\b|locknut|spacer|rivet|retaining ring|e-clip|snap ring|set screw|\bpin\b|bushing|zip tie|wire|cable|connector|\bplug\b|shaft collar|\bkey\b|shim|bearing|origin cube/i;
  var KEEP = /pulley|belt/i, HEAVY = /kraken|talon|falcon|\bneo\b|vortex|motor|battery/i, BUMPER = /bumper/i;
  var COMP = { 5120: [Int8Array, 1], 5121: [Uint8Array, 1], 5122: [Int16Array, 2], 5123: [Uint16Array, 2], 5125: [Uint32Array, 4], 5126: [Float32Array, 4] }, NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
  var mul = function (a, b) { var o = new Array(16).fill(0); for (var i = 0; i < 4; i++) for (var j = 0; j < 4; j++) for (var k = 0; k < 4; k++) o[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k]; return o; };
  var trs = function (n) { if (n.matrix) return n.matrix; var t = n.translation || [0, 0, 0], q = n.rotation || [0, 0, 0, 1], s = n.scale || [1, 1, 1], x = q[0], y = q[1], z = q[2], w = q[3];
    return [(1 - 2 * (y * y + z * z)) * s[0], (2 * (x * y + z * w)) * s[0], (2 * (x * z - y * w)) * s[0], 0, (2 * (x * y - z * w)) * s[1], (1 - 2 * (x * x + z * z)) * s[1], (2 * (y * z + x * w)) * s[1], 0, (2 * (x * z + y * w)) * s[2], (2 * (y * z - x * w)) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0, t[0], t[1], t[2], 1]; };
  var tick = function () { return new Promise(function (r) { setTimeout(r, 0); }); };
  // growable typed arrays
  var Grow = function (T, n) { this.T = T; this.a = new T(n || 1 << 16); this.n = 0; };
  Grow.prototype.push3 = function (x, y, z) { if (this.n + 3 > this.a.length) { var b = new this.T(this.a.length * 2); b.set(this.a); this.a = b; } this.a[this.n++] = x; this.a[this.n++] = y; this.a[this.n++] = z; };
  Grow.prototype.out = function () { return this.a.slice(0, this.n); };

  function convert(buf, opt, report) {
    var dv = new DataView(buf); if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('not a .glb file (export the robot as glTF binary, .glb)');
    var jlen = dv.getUint32(12, true), g = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jlen))), binOff = 20 + jlen + 8;
    var acc = function (ai) { var a = g.accessors[ai], bv = g.bufferViews[a.bufferView], C = COMP[a.componentType], nc = NC[a.type], sz = C[1], stride = bv.byteStride || sz * nc, start = binOff + (bv.byteOffset || 0) + (a.byteOffset || 0), out = new C[0](a.count * nc);
      if (stride === sz * nc && start % sz === 0) out.set(new C[0](buf, start, a.count * nc));
      else { var src = new DataView(buf); for (var i = 0; i < a.count; i++) for (var c = 0; c < nc; c++) { var o = start + i * stride + c * sz; out[i * nc + c] = sz === 4 ? (C[0] === Float32Array ? src.getFloat32(o, true) : src.getUint32(o, true)) : sz === 2 ? src.getUint16(o, true) : src.getUint8(o); } }
      return out; };
    var gen = (g.asset && g.asset.generator) || '';
    // the parts to draw: every mesh instance, with its world matrix and the names on its path
    var parts = [], hw = 0, bump = 0;
    var walk = function (i, W, path) { var n = g.nodes[i], M = mul(W, trs(n)), nm = (n.name || '').replace(/^occurrence of /, ''), p = path.concat(nm);
      if (n.mesh != null) { if (HW.test(nm) && !KEEP.test(nm)) hw++; else if (!opt.keepBumpers && BUMPER.test(p.join('/'))) bump++; else parts.push({ mesh: n.mesh, W: M, name: nm, heavy: HEAVY.test(p.join('/')) }); }
      (n.children || []).forEach(function (c) { walk(c, M, p); }); };
    var I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    ((g.scenes && g.scenes[g.scene || 0]) || { nodes: g.nodes.map(function (_, i) { return i; }) }).nodes.forEach(function (r) { walk(r, I, []); });
    // units: glTF is metres; a file in millimetres shows up as a robot hundreds of metres wide
    var lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    parts.forEach(function (p) { g.meshes[p.mesh].primitives.forEach(function (pr) { var a = g.accessors[pr.attributes.POSITION]; if (!a.min) return; for (var k = 0; k < 8; k++) { var v = [k & 1 ? a.max[0] : a.min[0], k & 2 ? a.max[1] : a.min[1], k & 4 ? a.max[2] : a.min[2]]; for (var c = 0; c < 3; c++) { var x = p.W[c] * v[0] + p.W[4 + c] * v[1] + p.W[8 + c] * v[2] + p.W[12 + c]; if (x < lo[c]) lo[c] = x; if (x > hi[c]) hi[c] = x; } } }); });
    var unit = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) > 20 ? 0.001 : 1;
    var detail = opt.detail === 'low' ? 1.8 : 1;
    var out = { pos: new Grow(Float32Array), col: new Grow(Uint8Array), idx: new Grow(Uint32Array) }, glass = { pos: new Grow(Float32Array), col: new Grow(Uint8Array), idx: new Grow(Uint32Array) };
    var box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], tris = 0;
    var meshCache = {};
    var prims = function (mi) { if (meshCache[mi]) return meshCache[mi]; return (meshCache[mi] = g.meshes[mi].primitives.filter(function (pr) { return pr.mode === undefined || pr.mode === 4; }).map(function (pr) {
      var pos = acc(pr.attributes.POSITION), ix = pr.indices != null ? acc(pr.indices) : null, mt = pr.material != null ? g.materials[pr.material] : null, f = (mt && mt.pbrMetallicRoughness && mt.pbrMetallicRoughness.baseColorFactor) || [0.6, 0.6, 0.62, 1];
      return { pos: pos, idx: ix, color: [Math.round(f[0] * 255), Math.round(f[1] * 255), Math.round(f[2] * 255)], see: f[3] < 0.9 || (mt && mt.alphaMode === 'BLEND' && f[3] < 0.95) }; })); };
    var k0 = 0;
    var step = function () {
      var t0 = performance.now();
      for (; k0 < parts.length && performance.now() - t0 < 40; k0++) {
        var p = parts[k0], W = p.W, P = prims(p.mesh); if (!P.length) continue;
        // world positions (metres) and this part's size, for its simplification cell
        var wp = P.map(function (pr) { var a = pr.pos, o = new Float32Array(a.length); for (var i = 0; i < a.length; i += 3) { var x = a[i], y = a[i + 1], z = a[i + 2]; o[i] = (W[0] * x + W[4] * y + W[8] * z + W[12]) * unit; o[i + 1] = (W[1] * x + W[5] * y + W[9] * z + W[13]) * unit; o[i + 2] = (W[2] * x + W[6] * y + W[10] * z + W[14]) * unit; } return o; });
        var b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; wp.forEach(function (o) { for (var i = 0; i < o.length; i += 3) for (var c = 0; c < 3; c++) { var v = o[i + c]; if (v < b[c]) b[c] = v; if (v > b[c + 3]) b[c + 3] = v; } });
        var dm = [b[3] - b[0], b[4] - b[1], b[5] - b[2]], size = Math.max(dm[0], dm[1], dm[2]), thin = Math.max(1e-5, Math.min(dm[0], dm[1], dm[2]));
        var cell = Math.max(0.0006, Math.min(size / 55, thin * 0.6, size / thin > 5 ? Math.max(0.0006, thin * 0.05) : 1e9)) * detail; if (p.heavy) cell = Math.max(cell, size / 22);
        var srcTris = P.reduce(function (q, pr) { return q + (pr.idx ? pr.idx.length : pr.pos.length / 3) / 3; }, 0);
        for (var c2 = 0; c2 < 3; c2++) { if (b[c2] < box[c2]) box[c2] = b[c2]; if (b[c2 + 3] > box[c2 + 3]) box[c2 + 3] = b[c2 + 3]; }
        P.forEach(function (pr, k) {
          var o = wp[k], T = pr.see ? glass : out, cp = srcTris <= 3000 && !p.heavy ? 0.00002 : cell, map = new Map(), remap = new Int32Array(o.length / 3), sums = [], nv = 0;
          for (var i = 0; i < o.length; i += 3) { var key = Math.floor(o[i] / cp) + 2e6 * (Math.floor(o[i + 1] / cp) + 2e6 * Math.floor(o[i + 2] / cp)), id = map.get(key); if (id === undefined) { id = nv++; map.set(key, id); sums.push(0, 0, 0, 0); } remap[i / 3] = id; sums[id * 4] += o[i]; sums[id * 4 + 1] += o[i + 1]; sums[id * 4 + 2] += o[i + 2]; sums[id * 4 + 3]++; }
          var base = T.pos.n / 3; for (var v = 0; v < nv; v++) { var cnt = sums[v * 4 + 3]; T.pos.push3(sums[v * 4] / cnt, sums[v * 4 + 1] / cnt, sums[v * 4 + 2] / cnt); T.col.push3(pr.color[0], pr.color[1], pr.color[2]); }
          var ix = pr.idx, n = ix ? ix.length : o.length / 3;
          for (var j = 0; j + 2 < n; j += 3) { var a1 = remap[ix ? ix[j] : j], b1 = remap[ix ? ix[j + 1] : j + 1], c1 = remap[ix ? ix[j + 2] : j + 2]; if (a1 !== b1 && b1 !== c1 && a1 !== c1) { T.idx.push3(base + a1, base + b1, base + c1); tris++; } }
        });
      }
      report('Simplifying parts: ' + k0 + ' of ' + parts.length + ' (' + (tris / 1e6).toFixed(2) + ' M triangles)');
      return k0 < parts.length ? tick().then(step) : null;
    };
    return Promise.resolve().then(step).then(function () {
      return { generator: gen, unit: unit, parts: parts.length, dropped: hw, bumpers: bump, tris: tris, box: box,
        pos: out.pos.out().buffer, col: out.col.out().buffer, idx: out.idx.out().buffer, gpos: glass.pos.out().buffer, gcol: glass.col.out().buffer, gidx: glass.idx.out().buffer };
    });
  }

  // ---- the panel ----
  var btn = null, panel = null, busy = false;
  var css = '#nix-cad-panel{position:fixed;inset:0;z-index:2147483000;background:rgba(5,6,8,.72);display:none;align-items:center;justify-content:center;font:500 13px/1.4 NixArchivo,"Segoe UI",system-ui,sans-serif;color:#f2f2f0}#nix-cad-panel.open{display:flex}#nix-cad-panel *{box-sizing:border-box}' +
    '.nc-card{width:min(720px,94vw);max-height:88vh;overflow:auto;background:#0c0c0d;border:1px solid #28282c}.nc-head{display:flex;border-bottom:1px solid #28282c}.nc-head h3{margin:0;flex:1;padding:14px 16px;font:800 17px/1.1 NixArchivo,sans-serif;letter-spacing:.03em;text-transform:uppercase}' +
    '.nc-x{width:48px;border:0;border-left:1px solid #28282c;background:#151517;color:#f2f2f0;font:700 16px NixArchivo,sans-serif;cursor:pointer}.nc-x:hover{background:#1c1c1f}' +
    '.nc-sub{padding:10px 16px;color:#8a8a90;font:500 12px/1.5 ui-monospace,Consolas,monospace;border-bottom:1px solid #28282c}' +
    '.nc-form{display:grid;grid-template-columns:110px 1fr;gap:8px 12px;align-items:center;padding:14px 16px;border-bottom:1px solid #28282c}.nc-form label{color:#8a8a90;font:700 11px ui-monospace,Consolas,monospace;letter-spacing:.08em;text-transform:uppercase}' +
    '.nc-form input,.nc-form select{width:100%;border:1px solid #28282c;background:#151517;color:#f2f2f0;padding:8px 10px;font:500 13px NixArchivo,sans-serif;outline:0}.nc-form input[type=file]{padding:6px}' +
    '.nc-go{grid-column:1/3;padding:11px;border:0;background:#facc15;color:#111;font:800 13px NixArchivo,sans-serif;letter-spacing:.04em;text-transform:uppercase;cursor:pointer}.nc-go:disabled{opacity:.5;cursor:default}' +
    '.nc-status{grid-column:1/3;min-height:18px;color:#facc15;font:500 12px ui-monospace,Consolas,monospace}.nc-status.err{color:#f87171}' +
    '.nc-list{padding:12px 16px 16px}.nc-list h4{margin:0 0 8px;color:#8a8a90;font:700 11px ui-monospace,Consolas,monospace;letter-spacing:.14em;text-transform:uppercase}' +
    '.nc-row{display:flex;align-items:stretch;border:1px solid #28282c;background:#151517;margin-bottom:6px}.nc-row .n{width:64px;display:grid;place-items:center;font:700 14px ui-monospace,Consolas,monospace;background:#1d4ed8}' +
    '.nc-row .t{flex:1;min-width:0;padding:7px 10px}.nc-row .t b{display:block;font:700 13px NixArchivo,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.nc-row .t small{color:#8a8a90;font:500 11px ui-monospace,Consolas,monospace}' +
    '.nc-row select,.nc-row button{border:0;border-left:1px solid #28282c;background:transparent;color:#f2f2f0;font:700 11px ui-monospace,Consolas,monospace;cursor:pointer;padding:0 8px}.nc-row button:hover{background:#1c1c1f;color:#f87171}' +
    '.nc-empty{color:#55555b;font:500 12px ui-monospace,Consolas,monospace}.nc-foot{padding:10px 16px;border-top:1px solid #28282c;color:#55555b;font:500 11px/1.4 ui-monospace,Consolas,monospace}';
  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  var ensureStyle = function () { if (document.getElementById('nix-cad-style')) return; var h = document.head || document.documentElement; if (!h) return; var st = el('style'); st.id = 'nix-cad-style'; st.textContent = css; h.appendChild(st); };
  var selectedTeam = function () { var m = /DRIVE\s+(\d{1,5})\b/i.exec(document.body.innerText || '') || /Robot\s+(\d{1,5})\b/.exec(document.body.innerText || ''); return m ? m[1] : ''; };
  var opt = function (sel, v, t, cur) { var o = el('option', null, t); o.value = v; if (String(cur) === String(v)) o.selected = true; sel.appendChild(o); };
  function render() {
    var card = panel.firstChild; card.textContent = '';
    var head = el('div', 'nc-head'); head.appendChild(el('h3', null, 'Robot CAD')); var x = el('button', 'nc-x', '✕'); x.onclick = function () { panel.classList.remove('open'); }; head.appendChild(x); card.appendChild(head);
    card.appendChild(el('div', 'nc-sub', 'Upload a team’s CAD export (.glb) and the game draws it in place of that robot. The file is converted here in your browser and saved on this computer only. It changes the look, not how the robot plays, and its moving parts stay still.'));
    var f = el('div', 'nc-form'), team = el('input'); team.type = 'number'; team.min = 1; team.placeholder = 'e.g. 2586'; team.value = selectedTeam();
    var file = el('input'); file.type = 'file'; file.accept = '.glb,model/gltf-binary';
    var up = el('select'); opt(up, 'auto', 'Auto (Onshape: Z up, others: Y up)', 'auto'); opt(up, 'z', 'Z up (Onshape)', ''); opt(up, 'y', 'Y up', '');
    var turn = el('select'); [0, 90, 180, 270].forEach(function (d) { opt(turn, d, d + '°', 0); });
    var det = el('select'); opt(det, 'normal', 'Normal', 'normal'); opt(det, 'low', 'Low (big files, slow computers)', '');
    [['Team', team], ['CAD file', file], ['Up axis', up], ['Turn', turn], ['Detail', det]].forEach(function (r) { f.appendChild(el('label', null, r[0])); f.appendChild(r[1]); });
    var go = el('button', 'nc-go', busy ? 'Converting…' : 'Convert and use'), status = el('div', 'nc-status'); go.disabled = busy;
    go.onclick = function () {
      var n = String(parseInt(team.value, 10) || ''), fl = file.files && file.files[0];
      if (!n) { status.className = 'nc-status err'; status.textContent = 'Enter the team number.'; return; }
      if (!fl) { status.className = 'nc-status err'; status.textContent = 'Choose the .glb file.'; return; }
      busy = true; go.disabled = true; go.textContent = 'Converting…'; status.className = 'nc-status'; status.textContent = 'Reading ' + fl.name + ' (' + (fl.size / 1e6).toFixed(0) + ' MB)…';
      var t0 = performance.now();
      fl.arrayBuffer().then(function (buf) { return convert(buf, { detail: det.value }, function (s) { status.textContent = s; }); }).then(function (m) {
        var upAxis = up.value === 'auto' ? (/onshape/i.test(m.generator) ? 'z' : 'y') : up.value;
        status.textContent = 'Saving (' + (m.tris / 1e6).toFixed(2) + ' M triangles)…';
        return tx('readwrite', function (st) { return st.put(m, n); }).then(function () {
          idx[n] = { name: fl.name, tris: m.tris, up: upAxis, turn: +turn.value, at: Date.now(), box: m.box, generator: m.generator }; saveIdx();
          busy = false; render(); var s2 = panel.querySelector('.nc-status'); if (s2) { s2.textContent = 'Saved CAD for ' + n + ' (' + (m.tris / 1e6).toFixed(2) + ' M triangles, ' + m.parts + ' parts, ' + m.dropped + ' hardware parts and ' + m.bumpers + ' bumper parts left out) in ' + ((performance.now() - t0) / 1000).toFixed(0) + ' s. Reload the page to see it.'; }
        });
      }).catch(function (e) { busy = false; go.disabled = false; go.textContent = 'Convert and use'; status.className = 'nc-status err'; status.textContent = 'Could not convert: ' + (e && e.message || e); });
    };
    f.appendChild(go); f.appendChild(status); card.appendChild(f);
    var list = el('div', 'nc-list'); list.appendChild(el('h4', null, 'Saved on this computer')); var keys = Object.keys(idx).sort(function (a, b) { return a - b; });
    if (!keys.length) list.appendChild(el('div', 'nc-empty', 'No robot CAD yet.'));
    keys.forEach(function (k) { var e = idx[k], row = el('div', 'nc-row'); row.appendChild(el('div', 'n', k)); var t = el('div', 't'); t.appendChild(el('b', null, e.name)); t.appendChild(el('small', null, (e.tris / 1e6).toFixed(2) + ' M triangles · ' + new Date(e.at).toLocaleDateString())); row.appendChild(t);
      var u = el('select'); opt(u, 'z', 'Z up', e.up); opt(u, 'y', 'Y up', e.up); u.title = 'Up axis'; u.onchange = function () { e.up = u.value; e.at2 = Date.now(); saveIdx(); }; row.appendChild(u);
      var tr = el('select'); [0, 90, 180, 270].forEach(function (d) { opt(tr, d, d + '°', e.turn); }); tr.title = 'Turn'; tr.onchange = function () { e.turn = +tr.value; saveIdx(); }; row.appendChild(tr);
      var rm = el('button', null, 'Remove'); rm.onclick = function () { delete idx[k]; saveIdx(); tx('readwrite', function (st) { return st.delete(k); }).catch(function () { }); render(); }; row.appendChild(rm); list.appendChild(row); });
    card.appendChild(list);
    card.appendChild(el('div', 'nc-foot', 'Up axis and turn changes show the next time the robot is drawn (re-pick it or reload). Export from Onshape: right-click the assembly tab → Export → glTF (binary .glb).'));
    // ---- Grapefruit (7166) skin: the game's carved pumpkin, or your own picture, on the front of the intake ----
    var sh = el('div', 'nc-head'); sh.style.borderTop = '1px solid #28282c'; sh.appendChild(el('h3', null, 'Grapefruit (7166) skin')); card.appendChild(sh);
    card.appendChild(el('div', 'nc-sub', 'Dress up the front of 7166’s intake (it moves with the intake). Carved pumpkin is the game’s own Halloween jack-o’-lantern panel, lit from inside. Or add your own picture file (PNG, JPG, WebP, GIF or SVG; a PNG with a see-through background looks like a sticker). Saved on this computer only.'));
    var cur = skins['7166'] || {}, sf = el('div', 'nc-form');
    var kind = el('select'); opt(kind, 'none', 'None (as built)', cur.kind ? cur.kind : (cur.name ? 'picture' : 'none')); opt(kind, 'pumpkin', 'Carved pumpkin', cur.kind); opt(kind, 'picture', 'My picture', cur.kind ? cur.kind : (cur.name ? 'picture' : ''));
    var face = el('select'); [['classic', 'Classic'], ['toothy', 'Toothy'], ['angry', 'Angry'], ['happy', 'Happy'], ['shocked', 'Shocked']].forEach(function (f2) { opt(face, f2[0], f2[1], cur.face || 'classic'); });
    var colour = el('input'); colour.type = 'color'; colour.value = cur.color || '#ff7518'; colour.style.height = '36px'; colour.style.padding = '2px';
    var sfile = el('input'); sfile.type = 'file'; sfile.accept = 'image/*,.png,.jpg,.jpeg,.webp,.gif,.svg';
    var ssize = el('select'); opt(ssize, 0.95, 'Large (fills the panel)', cur.size || 0.95); opt(ssize, 0.75, 'Medium', cur.size); opt(ssize, 0.5, 'Small', cur.size);
    var sglow = el('select'); opt(sglow, '', 'No', cur.glow ? '1' : ''); opt(sglow, '1', 'Yes (lit up)', cur.glow ? '1' : '');
    var rows = [['Skin', kind, 'all'], ['Face', face, 'pumpkin'], ['Colour', colour, 'pumpkin'], ['Picture', sfile, 'picture'], ['Glow', sglow, 'picture'], ['Size', ssize, 'some']], labels = [];
    rows.forEach(function (r) { var lb = el('label', null, r[0]); sf.appendChild(lb); sf.appendChild(r[1]); labels.push([lb, r[1], r[2]]); });
    if (cur.name) sfile.title = 'Saved: ' + cur.name + ' (choose a file only to change it)';
    var show = function () { labels.forEach(function (x) { var on = x[2] === 'all' || (x[2] === 'some' ? kind.value !== 'none' : x[2] === kind.value); x[0].style.display = x[1].style.display = on ? '' : 'none'; }); };
    kind.onchange = show; show();
    var sgo = el('button', 'nc-go', 'Save skin'), sst = el('div', 'nc-status');
    var done = function (msg) { saveSkins(); render(); var s2 = panel.querySelectorAll('.nc-status'); s2 = s2[s2.length - 1]; if (s2) s2.textContent = msg; };
    sgo.onclick = function () {
      var k = kind.value, fl = sfile.files && sfile.files[0], base = { size: +ssize.value, at: Date.now() };
      if (k === 'none') { if (skins['7166']) { skins['7166'].kind = 'none'; skins['7166'].at = Date.now(); } done('7166 is back to its built look. Re-pick 7166 (or reload) to see it.'); return; }
      if (k === 'pumpkin') { skins['7166'] = Object.assign({}, cur, base, { kind: 'pumpkin', face: face.value, color: colour.value }); done('Saved: carved pumpkin (' + face.value + ') on 7166’s intake. Re-pick 7166 (or reload the page) to see it.'); return; }
      if (!fl) { if (cur.name) { skins['7166'] = Object.assign({}, cur, base, { kind: 'picture', glow: !!sglow.value }); done('Saved: ' + cur.name + ' on 7166’s intake. Re-pick 7166 (or reload) to see it.'); return; } sst.className = 'nc-status err'; sst.textContent = 'Choose the picture file.'; return; }
      if (fl.size > 20e6) { sst.className = 'nc-status err'; sst.textContent = 'That picture is ' + (fl.size / 1e6).toFixed(0) + ' MB; use one under 20 MB.'; return; }
      sst.className = 'nc-status'; sst.textContent = 'Saving ' + fl.name + '…';
      fl.arrayBuffer().then(function (buf) {
        var type = fl.type || (/\.svg$/i.test(fl.name) ? 'image/svg+xml' : 'image/png');
        return new Promise(function (res, rej) { var u = URL.createObjectURL(new Blob([buf], { type: type })), im = new Image(); im.onload = function () { URL.revokeObjectURL(u); res({ buf: buf, type: type }); }; im.onerror = function () { URL.revokeObjectURL(u); rej(new Error('that file is not a picture this browser can open')); }; im.src = u; });
      }).then(function (rec) { return tx('readwrite', function (st) { return st.put(rec, 'skin:7166'); }); }).then(function () {
        skins['7166'] = Object.assign({}, cur, base, { kind: 'picture', name: fl.name, glow: !!sglow.value }); done('Saved: ' + fl.name + ' on 7166’s intake. Re-pick 7166 (or reload the page) to see it.');
      }).catch(function (e) { sst.className = 'nc-status err'; sst.textContent = 'Could not save: ' + (e && e.message || e); });
    };
    sf.appendChild(sgo); sf.appendChild(sst); card.appendChild(sf);
    var sl = el('div', 'nc-list'), e7 = skins['7166'], k7 = e7 && (e7.kind || (e7.name ? 'picture' : 'none'));
    if (e7 && k7 !== 'none') { var row7 = el('div', 'nc-row'); row7.appendChild(el('div', 'n', '7166')); var t7 = el('div', 't'); t7.appendChild(el('b', null, k7 === 'pumpkin' ? 'Carved pumpkin · ' + (e7.face || 'classic') : e7.name)); t7.appendChild(el('small', null, 'on the intake · ' + new Date(e7.at).toLocaleDateString())); row7.appendChild(t7);
      var rm7 = el('button', null, 'Remove'); rm7.onclick = function () { delete skins['7166']; saveSkins(); tx('readwrite', function (st) { return st.delete('skin:7166'); }).catch(function () { }); render(); }; row7.appendChild(rm7); sl.appendChild(row7); }
    else sl.appendChild(el('div', 'nc-empty', 'No skin: 7166 looks as built.'));
    card.appendChild(sl);
  }
  var find = function (re) { var b = [].slice.call(document.querySelectorAll('button')); for (var i = 0; i < b.length; i++) if (re.test((b[i].innerText || '').trim()) && b[i].offsetParent) return b[i]; return null; };
  setInterval(function () {
    try {
      ensureStyle();
      var rules = find(/^rules$/i), start = find(/^start match$/i), setup = !!rules && !!start && /single\s*player/i.test(document.body.innerText || '');
      var off = false; try { off = localStorage.getItem('nixModsOff') === '1'; } catch (e) { }
      if (!setup || off) { if (btn) btn.style.display = 'none'; if (panel && !busy) panel.classList.remove('open'); return; }
      if (!btn || !btn.isConnected) {
        btn = rules.cloneNode(true); btn.id = 'nix-cad-btn'; btn.removeAttribute('disabled');
        btn.onclick = function (e) { e.preventDefault(); e.stopPropagation(); if (!panel) { panel = el('div'); panel.id = 'nix-cad-panel'; panel.appendChild(el('div', 'nc-card')); panel.addEventListener('mousedown', function (ev) { if (ev.target === panel && !busy) panel.classList.remove('open'); }); document.documentElement.appendChild(panel); } if (!busy) render(); panel.classList.add('open'); };
        document.documentElement.appendChild(btn);
      }
      var lab = btn.querySelector('span') || btn; if ((lab.textContent || '').trim() !== 'CAD') lab.textContent = 'CAD';
      var r = rules.getBoundingClientRect(); btn.style.cssText = 'position:fixed;z-index:2147482000;display:block;left:' + Math.round(r.left - 2 * (r.width + 8)) + 'px;top:' + Math.round(r.top) + 'px;width:' + Math.round(r.width) + 'px;height:' + Math.round(r.height) + 'px;margin:0';
    } catch (e) { }
  }, 400);
  window.addEventListener('keydown', function (e) { if (e.key === 'Escape' && panel && panel.classList.contains('open') && !busy) { panel.classList.remove('open'); e.stopPropagation(); } }, true);
})();
