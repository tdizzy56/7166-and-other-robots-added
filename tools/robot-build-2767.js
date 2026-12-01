'use strict';
/*
 * Split Team 2767 Stryke Force's 2026 robot export (Onshape "2026 Robot", GLB) into mechanism groups for the sim renderer.
 *   node --max-old-space-size=8000 tools/robot-build-2767.js <robot.glb> [outDir=mods/preview-2767]
 * CAD frame (mm): +z up; -y is the intake side, where the intake and the hopper's front slide out (the export is in the deployed pose);
 * the turret (the Shooter Assembly) sits in the -x, +y corner. The output is re-centred: x, y about the swerve wheels' centre and z = 0
 * at the floor (the wheels' bottom), so the renderer's mapping is just  game = (y, z, x) / 1000  (CAD +y -> game +x, like 2056, the base).
 * Groups: body, glass, slide (the intake and the hopper extension that ride out with it), slide_glass, turret (rotates about the
 * Shooter Bearing's vertical axis), swerve{1-4}_steer / _wheel. The CAD bumpers are left out: the game draws its own.
 */
const fs = require('fs'), path = require('path');
const IN = process.argv[2], OUT = process.argv[3] || path.join(__dirname, '..', 'mods', 'preview-2767');
if (!IN) { console.error('usage: node tools/robot-build-2767.js <robot.glb> [outDir]'); process.exit(1); }
fs.mkdirSync(OUT, { recursive: true });
const buf = fs.readFileSync(IN), jlen = buf.readUInt32LE(12), g = JSON.parse(buf.toString('utf8', 20, 20 + jlen)), binOff = 20 + jlen + 8;
const HW = /BHCS|SHCS|FHCS|button head|socket head|countersunk|screw|bolt|washer|\bnut\b|locknut|spacer|rivet|retaining ring|e-clip|snap ring|set screw|\bpin\b|bushing|zip tie|wire|cable|connector|\bplug\b|shaft collar|\bkey\b|shim|bearing|Origin Cube/i;
const KEEP = /pulley|belt|Quick-Release Pin/i;
const HEAVY = /Kraken|Talon|Motor|Minion|Bonnet|Battery|Power Monit|Encoder|VersaPlanetary|Top Hat/i;   // motors, gearboxes, swerve internals: simplified harder
const mul = (a, b) => { const o = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) o[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k]; return o; };
const trs = n => { if (n.matrix) return n.matrix; const t = n.translation || [0, 0, 0], [x, y, z, w] = n.rotation || [0, 0, 0, 1], s = n.scale || [1, 1, 1];
  return [(1 - 2 * (y * y + z * z)) * s[0], (2 * (x * y + z * w)) * s[0], (2 * (x * z - y * w)) * s[0], 0, (2 * (x * y - z * w)) * s[1], (1 - 2 * (x * x + z * z)) * s[1], (2 * (y * z + x * w)) * s[1], 0, (2 * (x * z + y * w)) * s[2], (2 * (y * z - x * w)) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0, t[0], t[1], t[2], 1]; };
const COMP = { 5120: [Int8Array, 1], 5121: [Uint8Array, 1], 5122: [Int16Array, 2], 5123: [Uint16Array, 2], 5125: [Uint32Array, 4], 5126: [Float32Array, 4] }, NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
function accessor(ai) { const a = g.accessors[ai], bv = g.bufferViews[a.bufferView], [T, sz] = COMP[a.componentType], nc = NC[a.type], stride = bv.byteStride || sz * nc, start = binOff + (bv.byteOffset || 0) + (a.byteOffset || 0), out = new T(a.count * nc);
  if (stride === sz * nc && start % sz === 0) out.set(new T(buf.buffer, buf.byteOffset + start, a.count * nc)); else if (stride === sz * nc) out.set(new T(buf.buffer.slice(buf.byteOffset + start, buf.byteOffset + start + a.count * nc * sz))); else for (let i = 0; i < a.count; i++) for (let c = 0; c < nc; c++) out[i * nc + c] = new T(buf.buffer.slice(buf.byteOffset + start + i * stride + c * sz, buf.byteOffset + start + i * stride + (c + 1) * sz))[0];
  return out; }
const stats = { hw: 0, skipped: 0, parts: 0, src: 0, out: 0 };
const partNames = [];
let C0 = [0, 0, 0];
const meshCache = new Map();
function meshData(mi) { let m = meshCache.get(mi); if (m) return m; m = g.meshes[mi].primitives.map(p => { const pos = accessor(p.attributes.POSITION), idx = p.indices != null ? accessor(p.indices) : Uint32Array.from({ length: pos.length / 3 }, (_, i) => i);
    const mt = p.material != null ? g.materials[p.material] : null, c = (mt && mt.pbrMetallicRoughness && mt.pbrMetallicRoughness.baseColorFactor) || [0.6, 0.6, 0.6, 1]; return { pos, idx, color: c.slice(0, 3).map(v => Math.round(v * 255)), alpha: c[3] }; }); meshCache.set(mi, m); return m; }
const groups = new Map(); const grp = name => { if (!groups.has(name)) groups.set(name, { name, pos: [], col: [], mat: [], pid: [], idx: [], nv: 0, box: [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], parts: 0 }); return groups.get(name); };
function addPart(G, prims, W, matCode, pid, heavy) {
  const wp = prims.map(pr => { const p = pr.pos, o = new Float32Array(p.length); for (let i = 0; i < p.length; i += 3) { const x = p[i], y = p[i + 1], z = p[i + 2]; o[i] = (W[0] * x + W[4] * y + W[8] * z + W[12]) * 1000 - C0[0]; o[i + 1] = (W[1] * x + W[5] * y + W[9] * z + W[13]) * 1000 - C0[1]; o[i + 2] = (W[2] * x + W[6] * y + W[10] * z + W[14]) * 1000 - C0[2]; } return o; });
  const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const o of wp) for (let i = 0; i < o.length; i += 3) for (let a = 0; a < 3; a++) { const v = o[i + a]; if (v < b[a]) b[a] = v; if (v > b[a + 3]) b[a + 3] = v; }
  const dm = [b[3] - b[0], b[4] - b[1], b[5] - b[2]], size = Math.max(...dm), thin = Math.max(0.01, Math.min(...dm));
  let cell = Math.max(1.0, Math.min(size / 40, thin * 0.6, size / thin > 5 ? Math.max(1.0, thin * 0.06) : 1e9)); if (heavy) cell = Math.max(cell, size / 14); G.parts++; stats.parts++;
  const partTris = prims.reduce((q, r) => q + r.idx.length / 3, 0);
  prims.forEach((pr, k) => { const cellP = partTris <= 1500 && !heavy ? 0.02 : cell; const o = wp[k], map = new Map(), remap = new Int32Array(o.length / 3); let nv = 0; const sums = [];
    for (let i = 0; i < o.length; i += 3) { const key = Math.floor(o[i] / cellP) + 1e6 * Math.floor(o[i + 1] / cellP) + 1e12 * Math.floor(o[i + 2] / cellP); let id = map.get(key); if (id === undefined) { id = nv++; map.set(key, id); sums.push(0, 0, 0, 0); } remap[i / 3] = id; sums[id * 4] += o[i]; sums[id * 4 + 1] += o[i + 1]; sums[id * 4 + 2] += o[i + 2]; sums[id * 4 + 3]++; }
    const base = G.nv; for (let v = 0; v < nv; v++) { const c = sums[v * 4 + 3], x = sums[v * 4] / c, y = sums[v * 4 + 1] / c, z = sums[v * 4 + 2] / c; G.pos.push(x, y, z); G.col.push(pr.color[0], pr.color[1], pr.color[2]); G.mat.push(matCode); G.pid.push(pid); for (let a = 0; a < 3; a++) { const val = [x, y, z][a]; if (val < G.box[a]) G.box[a] = val; if (val > G.box[a + 3]) G.box[a + 3] = val; } }
    G.nv += nv; stats.src += pr.idx.length / 3;
    for (let i = 0; i < pr.idx.length; i += 3) { const a = remap[pr.idx[i]], c1 = remap[pr.idx[i + 1]], d = remap[pr.idx[i + 2]]; if (a !== c1 && c1 !== d && a !== d) { G.idx.push(base + a, base + c1, base + d); stats.out++; } } });
}


// ---- classification ----
const WHEEL = /^Wheel 3\.5|^Tread 3x1|^Bead Lock|Bevel Gear|^1\/2" ThunderHex - 3\.75|^Thunderhex ID 1\.125|^SB1_25/;   // what rolls with the wheel (the fork, its saddle and bearing caps, only steer)
const modKeys = [];
function classify(pth, name, bx, see) {
  const full = pth.join(' > '), top = pth[1] || '';
  if (/Bumpers/.test(full)) return null;                                                             // the game draws the bumpers
  if (name === 'Ball' && pth.length <= 1) return null;                                               // a game piece the CAD has inside the robot
  const m = /Swerve Straight Minion WCP (Left|Right) <(\d+)>/.exec(full);
  if (m) {
    const key = m[1] + m[2]; let k = modKeys.indexOf(key); if (k < 0) { modKeys.push(key); k = modKeys.length - 1; }
    if (WHEEL.test(name)) return 'swerve' + (k + 1) + '_wheel';
    // only what sits on the steering axis turns with it (the fork, its bearings and caps); the motors, gearboxes, encoder cover, belts and
    // the mounting gusset hang off to the side and are bolted to the frame
    const wb = wheelBox[key], ax = [(wb[0] + wb[3]) / 2, (wb[1] + wb[4]) / 2], c = [(bx[0] + bx[3]) / 2, (bx[1] + bx[4]) / 2];
    const far = Math.max(...[[bx[0], bx[1]], [bx[3], bx[1]], [bx[0], bx[4]], [bx[3], bx[4]]].map(q => Math.hypot(q[0] - ax[0], q[1] - ax[1])));
    return Math.hypot(c[0] - ax[0], c[1] - ax[1]) < 40 && far < 95 ? 'swerve' + (k + 1) + '_steer' : 'body';
  }
  const glassy = b => see ? b + '_glass' : b;
  if (/^Shooter Assembly/.test(top)) return 'turret';                                                // the turret: shooter, hood, flywheels, its bearing's top ring
  if (/^Intake Assembly/.test(top)) return bx[1] < -20 ? glassy('slide') : glassy('body');           // the intake carriage: everything out past the frame's front
  if (/^Hopper Assembly/.test(top)) return bx[1] < -100 ? glassy('slide') : glassy('body');          // the hopper's front part rides out with the intake
  return glassy('body');
}
const kept = [], bearing = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
function walk(i, M, pth) {
  const n = g.nodes[i], W = mul(M, trs(n)), nm = (n.name || '').replace(/^occurrence of /, '');
  if (n.mesh != null) {
    const bx = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const p of g.meshes[n.mesh].primitives) { const pa = g.accessors[p.attributes.POSITION]; for (let k = 0; k < 8; k++) { const v = [k & 1 ? pa.max[0] : pa.min[0], k & 2 ? pa.max[1] : pa.min[1], k & 4 ? pa.max[2] : pa.min[2]]; for (let a = 0; a < 3; a++) { const x = (W[a] * v[0] + W[4 + a] * v[1] + W[8 + a] * v[2] + W[12 + a]) * 1000; if (x < bx[a]) bx[a] = x; if (x > bx[a + 3]) bx[a + 3] = x; } } }
    if (/Shooter Bearing/.test(pth.join('>'))) for (let a = 0; a < 3; a++) { bearing[a] = Math.min(bearing[a], bx[a]); bearing[a + 3] = Math.max(bearing[a + 3], bx[a + 3]); }   // the turret's axis, before hardware is dropped
    if (HW.test(nm) && !KEEP.test(nm)) { stats.hw++; return; }
    const alphas = g.meshes[n.mesh].primitives.map(p => { const mt = p.material != null ? g.materials[p.material] : null; const f = mt && mt.pbrMetallicRoughness && mt.pbrMetallicRoughness.baseColorFactor; return f ? f[3] : 1; });
    kept.push({ mi: n.mesh, W, nm, path: pth, bx, see: Math.max(...alphas) < 0.9 }); }
  for (const c of n.children || []) walk(c, W, n.name && !/^occurrence of/.test(n.name) && (n.children || []).length ? pth.concat(nm) : pth);
}
const t0 = Date.now();
walk(g.scenes[g.scene || 0].nodes[0], [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], []);
kept.sort((a, b) => a.bx[0] - b.bx[0] || a.bx[1] - b.bx[1] || a.bx[2] - b.bx[2]);
// the frame's centre and the floor, from the swerve wheels (raw CAD mm)
// each module's wheel is two halves: the wheel is their union
const wheelBox = {}; for (const p of kept) { const m = /Swerve Straight Minion WCP (Left|Right) <(\d+)>/.exec(p.path.join('>')); if (!m || !/^Wheel 3\.5/.test(p.nm)) continue; const b = wheelBox[m[1] + m[2]] || (wheelBox[m[1] + m[2]] = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]); for (let a = 0; a < 3; a++) { b[a] = Math.min(b[a], p.bx[a]); b[a + 3] = Math.max(b[a + 3], p.bx[a + 3]); } }
const WB = Object.values(wheelBox); if (WB.length !== 4) { console.error('expected 4 swerve modules with wheels, found', WB.length); process.exit(1); }
C0 = [WB.reduce((s, b) => s + (b[0] + b[3]) / 2, 0) / 4, WB.reduce((s, b) => s + (b[1] + b[4]) / 2, 0) / 4, Math.min(...WB.map(b => b[2]))];
console.log('frame centre (CAD mm)', C0.map(v => v.toFixed(1)).join(', '), '| turret bearing box', bearing.map(v => v.toFixed(0)).join(' '));
const where = {}, wheelPose = {}, fly = [];
for (const p of kept) { const gname = classify(p.path, p.nm, p.bx, p.see); if (!gname) { stats.skipped++; continue; }
  { const wm = /^swerve(\d)_wheel$/.exec(gname); if (wm && /^Wheel 3\.5/.test(p.nm) && !wheelPose[wm[1]]) { const lb = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const q of g.meshes[p.mi].primitives) { const a = g.accessors[q.attributes.POSITION]; for (let k = 0; k < 3; k++) { lb[k] = Math.min(lb[k], a.min[k]); lb[k + 3] = Math.max(lb[k + 3], a.max[k]); } }
    const ext = [lb[3] - lb[0], lb[4] - lb[1], lb[5] - lb[2]], ak = ext.indexOf(Math.min(...ext)), W = p.W, lc = [0, 1, 2].map(k => (lb[k] + lb[k + 3]) / 2);
    const mk = /Swerve Straight Minion WCP (Left|Right) <(\d+)>/.exec(p.path.join('>')), wb = wheelBox[mk[1] + mk[2]];
    const cen = [0, 1, 2].map(a => (wb[a] + wb[a + 3]) / 2 - C0[a]), ax = [W[ak * 4], W[ak * 4 + 1], W[ak * 4 + 2]], L = Math.hypot(...ax);   // centre of both halves; the axle: one half's thin direction
    wheelPose[wm[1]] = { centre: cen.map(v => +v.toFixed(1)), thin: ax.map(v => +(v / L).toFixed(4)), radiusMm: +((wb[5] - wb[2]) / 2).toFixed(1) }; } }
  if (gname === 'turret' && /Urethane Wheel|Flywheel/i.test(p.nm)) fly.push([(p.bx[0] + p.bx[3]) / 2 - C0[0], (p.bx[1] + p.bx[4]) / 2 - C0[1]]);   // the flywheel: which way the turret faces
  where[gname] = (where[gname] || 0) + 1;
  partNames.push((p.path[1] ? p.path[1] + ' > ' : '') + p.nm); addPart(grp(gname), meshData(p.mi), p.W, /glass$/.test(gname) ? 1 : 0, partNames.length - 1, HEAVY.test(p.nm) || HEAVY.test(p.path.join('>'))); }

// ---- axes ----
function pca(G) { const n = G.nv; let cx = 0, cy = 0, cz = 0; for (let i = 0; i < n; i++) { cx += G.pos[3 * i]; cy += G.pos[3 * i + 1]; cz += G.pos[3 * i + 2]; } cx /= n; cy /= n; cz /= n;
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; for (let i = 0; i < n; i++) { const d = [G.pos[3 * i] - cx, G.pos[3 * i + 1] - cy, G.pos[3 * i + 2] - cz]; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) C[a][b] += d[a] * d[b]; }
  const A = C.map(r => r.slice()), V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let it = 0; it < 30; it++) { let p = 0, q = 1, mx = 0; for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) if (Math.abs(A[a][b]) > mx) { mx = Math.abs(A[a][b]); p = a; q = b; } if (mx < 1e-9) break;
    const th = 0.5 * Math.atan2(2 * A[p][q], A[q][q] - A[p][p]), c = Math.cos(th), s = Math.sin(th); for (let k = 0; k < 3; k++) { const kp = A[k][p], kq = A[k][q]; A[k][p] = c * kp - s * kq; A[k][q] = s * kp + c * kq; } for (let k = 0; k < 3; k++) { const pk = A[p][k], qk = A[q][k]; A[p][k] = c * pk - s * qk; A[q][k] = s * pk + c * qk; } for (let k = 0; k < 3; k++) { const kp = V[k][p], kq = V[k][q]; V[k][p] = c * kp - s * kq; V[k][q] = s * kp + c * kq; } }
  const ev = [0, 1, 2].map(i => ({ l: A[i][i], v: [V[0][i], V[1][i], V[2][i]] })).sort((a, b) => a.l - b.l);
  return { centre: [cx, cy, cz].map(v => +v.toFixed(1)), thin: ev[0].v.map(v => +v.toFixed(4)), long: ev[2].v.map(v => +v.toFixed(4)) }; }
// circle fit of a group's vertices projected on the plane normal to `ax` (through the PCA centre): the rotation centre of a spinner
function circleFit(G, ax) { const pc = pca(G), a1 = Math.abs(ax[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]; let e1 = [ax[1] * a1[2] - ax[2] * a1[1], ax[2] * a1[0] - ax[0] * a1[2], ax[0] * a1[1] - ax[1] * a1[0]]; const l1 = Math.hypot(...e1); e1 = e1.map(v => v / l1); const e2 = [ax[1] * e1[2] - ax[2] * e1[1], ax[2] * e1[0] - ax[0] * e1[2], ax[0] * e1[1] - ax[1] * e1[0]];
  const q = [], c0 = pc.centre; let along = 0; for (let i = 0; i < G.nv; i++) { const d = [G.pos[3 * i] - c0[0], G.pos[3 * i + 1] - c0[1], G.pos[3 * i + 2] - c0[2]]; q.push([d[0] * e1[0] + d[1] * e1[1] + d[2] * e1[2], d[0] * e2[0] + d[1] * e2[1] + d[2] * e2[2]]); along += d[0] * ax[0] + d[1] * ax[1] + d[2] * ax[2]; } along /= G.nv;
  let sxx = 0, sxy = 0, syy = 0, sx = 0, sy = 0, sz = 0, sxz = 0, syz = 0, N = q.length; for (const [x, y] of q) { const z = x * x + y * y; sxx += x * x; sxy += x * y; syy += y * y; sx += x; sy += y; sz += z; sxz += x * z; syz += y * z; }
  const det = (a, b, c, d, e, f, g2, h, i) => a * (e * i - f * h) - b * (d * i - f * g2) + c * (d * h - e * g2), D = det(sxx, sxy, sx, sxy, syy, sy, sx, sy, N);
  const A = det(sxz, sxy, sx, syz, syy, sy, sz, sy, N) / D / 2, B2 = det(sxx, sxz, sx, sxy, syz, sy, sx, sz, N) / D / 2, r = Math.sqrt(Math.max(1e-9, det(sxx, sxy, sz, sxy, syy, syz, sx, sy, sz) / D + A * A + B2 * B2));
  return { centre: [c0[0] + along * ax[0] + A * e1[0] + B2 * e2[0], c0[1] + along * ax[1] + A * e1[1] + B2 * e2[1], c0[2] + along * ax[2] + A * e1[2] + B2 * e2[2]], radius: r }; }
const spinners = {};
const swerve = {}; for (const k of Object.keys(wheelPose)) swerve[k] = { wheel: wheelPose[k] };
// ---- game-frame geometry (positions are already re-centred: game = (y, z, x) / 1000) ----
const gm = (() => {
  const M = p => [p[1] / 1000, p[2] / 1000, p[0] / 1000], D = d => [d[1], d[2], d[0]], r = (v, n = 4) => +v.toFixed(n), rv = (a, n) => a.map(v => r(v, n));
  const out = { centreCad: [0, 0], frameCentreRawCad: C0.map(v => r(v, 1)), note: 'positions re-centred on the wheels, floor at z = 0; game = (y, z, x) / 1000; CAD +y -> game +x' };
  out.modules = Object.keys(swerve).map(k => { const w = swerve[k].wheel, p = M(w.centre), nm = (p[0] > 0 ? 'F' : 'B') + (p[2] < 0 ? 'L' : 'R'); return { k: +k, name: nm, steer: rv([p[0], 0, p[2]]), wheelHeight: r(p[1]), wheelRadius: r(w.radiusMm / 1000), wheelAxis: rv(D(w.thin), 4) }; });
  const bc = [(bearing[0] + bearing[3]) / 2 - C0[0], (bearing[1] + bearing[4]) / 2 - C0[1], bearing[5] - C0[2]];
  // yaw0: how far to turn the CAD turret (about +y) so it faces game +x, where 2056's turret faces at zero (its flywheel is on the +x side)
  const fc = fly.length ? [fly.reduce((a, f) => a + f[0], 0) / fly.length, fly.reduce((a, f) => a + f[1], 0) / fly.length] : [bc[0] + 1, bc[1]], gx = (fc[1] - bc[1]), gz = (fc[0] - bc[0]);
  out.turret = { pivot: rv(M(bc)), axis: [0, 1, 0], yaw0: r(Math.atan2(gz, gx)), note: 'the Shooter Bearing’s centre (x, z) and its top (y); yaw0 from the flywheel’s side' };
  const sb = groups.get('slide') ? groups.get('slide').box : [0, 0, 0, 0, 0, 0];
  out.slide = { boxCad: rv(sb, 1), frontGame: r(sb[1] / 1000), travel: 0.305, note: 'CAD pose = deployed; the intake and the hopper front travel out along -x' };
  const bb = [...groups.values()].filter(G => !/^slide/.test(G.name)).reduce((b, G) => [0, 1, 2, 3, 4, 5].map(i => i < 3 ? Math.min(b[i], G.box[i]) : Math.max(b[i], G.box[i])), [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]);
  out.boxStowed = rv([...M([bb[0], bb[1], bb[2]]), ...M([bb[3], bb[4], bb[5]])], 3);
  return out; })();
console.log(`built in ${((Date.now() - t0) / 1000).toFixed(0)} s: ${stats.parts} parts kept, ${stats.hw} hardware parts dropped, ${stats.skipped} bumper parts left out, ${(stats.src / 1e6).toFixed(2)} M source tris -> ${(stats.out / 1e3).toFixed(0)} k`);
// ---- write ----
const meta = { game: gm, partNames, units: 'mm', frame: 're-centred CAD: -y intake (slides out), turret in the -x +y corner, +z up, floor z=0, origin at the wheels’ centre', spinners, swerve, groups: [] }; const chunks = []; let off = 0;
for (const G of groups.values()) { const pos = Float32Array.from(G.pos), col = Uint8Array.from(G.col), mat = Uint8Array.from(G.mat), idx = Uint32Array.from(G.idx); const pad = a => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength); const p = (4 - b.length % 4) % 4; return p ? Buffer.concat([b, Buffer.alloc(p)]) : b; };
  const bp = pad(pos), bc = pad(col), bm = pad(mat), bi = pad(idx), bpid = pad(Uint16Array.from(G.pid)); meta.groups.push({ name: G.name, vertices: G.nv, triangles: idx.length / 3, parts: G.parts, box: G.box.map(v => +v.toFixed(1)), pos: off, col: off + bp.length, mat: off + bp.length + bc.length, idx: off + bp.length + bc.length + bm.length, pid: off + bp.length + bc.length + bm.length + bi.length }); chunks.push(bp, bc, bm, bi, bpid); off += bp.length + bc.length + bm.length + bi.length + bpid.length; }
fs.writeFileSync(path.join(OUT, 'robot.bin'), Buffer.concat(chunks)); fs.writeFileSync(path.join(OUT, 'robot.json'), JSON.stringify(meta));
console.log(`wrote ${path.join(OUT, 'robot.bin')} ${(off / 1e6).toFixed(1)} MB`);
for (const G of meta.groups.slice().sort((a, b) => b.triangles - a.triangles)) console.log('  ', G.name.padEnd(20), String(G.triangles).padStart(8), 'tris', String(G.parts).padStart(5), 'parts');
console.log('game:', JSON.stringify(gm));
console.log('spinners:', JSON.stringify(spinners));
