'use strict';
/*
 * Split Team 7166 Red Thunder's robot export (Onshape "Robot V2.0", GLB) into mechanism groups for the sim renderer.
 *   node tools/robot-build-7166.js <robot.glb> [outDir=mods/preview-7166]
 * CAD frame (mm): +y is the team's front (launcher side), -y the slide-out intake, +x the robot's right, +z up, floor at z = 0,
 * origin at the frame centre. Game frame (m): launcher side is +x (like the base robot 7558), y up, z = CAD x:
 *   game = ( (y - cy), z, (x - cx) ) / 1000      (a proper rotation, no mirroring)
 * Groups: body, glass, slide (the intake carriage and the hopper extension that ride the rack), slide_glass, intake_roller_1,
 * floor_roller_1..6, feed_roller_1, kicker_1, drum_1, hood (pivots on the drum shaft), hood_glass, hood_roller_1..3,
 * swerve{1-4}_steer / _wheel. The CAD bumpers are left out: the game draws its own (alliance colour and the team number).
 * Output: robot.json (groups, spinner axes, swerve centres, game-frame geometry) + robot.bin (same layout as the other robots).
 */
const fs = require('fs'), path = require('path');
const IN = process.argv[2], OUT = process.argv[3] || path.join(__dirname, '..', 'mods', 'preview-7166');
if (!IN) { console.error('usage: node tools/robot-build-7166.js <robot.glb> [outDir]'); process.exit(1); }
fs.mkdirSync(OUT, { recursive: true });
const buf = fs.readFileSync(IN), jlen = buf.readUInt32LE(12), g = JSON.parse(buf.toString('utf8', 20, 20 + jlen)), binOff = 20 + jlen + 8;
const HW = /BHCS|SHCS|FHCS|button head|socket head|countersunk|screw|bolt|washer|\bnut\b|locknut|spacer|rivet|retaining ring|e-clip|snap ring|set screw|\bpin\b|bushing|zip tie|wire|cable|connector|\bplug\b|shaft collar|\bkey\b|shim|bearing|Origin Cube/i;
const KEEP = /pulley|belt|Quick-Release Pin/i;
const HEAVY = /Kraken|Talon|Motor|WCP-1655|Battery/i;          // motors and swerve internals: simplified harder
const mul = (a, b) => { const o = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) o[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k]; return o; };
const trs = n => { if (n.matrix) return n.matrix; const t = n.translation || [0, 0, 0], [x, y, z, w] = n.rotation || [0, 0, 0, 1], s = n.scale || [1, 1, 1];
  return [(1 - 2 * (y * y + z * z)) * s[0], (2 * (x * y + z * w)) * s[0], (2 * (x * z - y * w)) * s[0], 0, (2 * (x * y - z * w)) * s[1], (1 - 2 * (x * x + z * z)) * s[1], (2 * (y * z + x * w)) * s[1], 0, (2 * (x * z + y * w)) * s[2], (2 * (y * z - x * w)) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0, t[0], t[1], t[2], 1]; };
const COMP = { 5120: [Int8Array, 1], 5121: [Uint8Array, 1], 5122: [Int16Array, 2], 5123: [Uint16Array, 2], 5125: [Uint32Array, 4], 5126: [Float32Array, 4] }, NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
function accessor(ai) { const a = g.accessors[ai], bv = g.bufferViews[a.bufferView], [T, sz] = COMP[a.componentType], nc = NC[a.type], stride = bv.byteStride || sz * nc, start = binOff + (bv.byteOffset || 0) + (a.byteOffset || 0), out = new T(a.count * nc);
  if (stride === sz * nc && start % sz === 0) out.set(new T(buf.buffer, buf.byteOffset + start, a.count * nc)); else if (stride === sz * nc) out.set(new T(buf.buffer.slice(buf.byteOffset + start, buf.byteOffset + start + a.count * nc * sz))); else for (let i = 0; i < a.count; i++) for (let c = 0; c < nc; c++) out[i * nc + c] = new T(buf.buffer.slice(buf.byteOffset + start + i * stride + c * sz, buf.byteOffset + start + i * stride + (c + 1) * sz))[0];
  return out; }
// Team colour choice: every orange part in the CAD (frame rails, drum hubs, roller bits, brackets) is black on the robot.
const hsv = c => { const [r, g2, b] = c, mx = Math.max(r, g2, b), mn = Math.min(r, g2, b), d = mx - mn; let h = 0; if (d > 0) { if (mx === r) h = 60 * (((g2 - b) / d) % 6); else if (mx === g2) h = 60 * ((b - r) / d + 2); else h = 60 * ((r - g2) / d + 4); } if (h < 0) h += 360; return [h, mx ? d / mx : 0, mx]; };
const isOrange = c => { const [h, s, v] = hsv(c); return h >= 12 && h <= 50 && s >= 0.6 && v >= 0.55; };
const BLACK = [20, 20, 20], RED = [205, 28, 30], DARK = [38, 38, 40], SILVER = [192, 194, 198], BRASS = [196, 160, 82], ALU = [165, 165, 165];   // ALU: the launcher plates' colour in the CAD
const isBlue = c => c[2] > 150 && c[2] > c[0] + 60 && c[2] > c[1] + 40;
// Colours from the team's photos where the CAD differs: the main drum is red, the hopper/intake frame
// (white in the CAD) is black like the rest of the hopper box, and the belly pan (light blue in the CAD) is dark.
function recolour(p, prims) {
  const full = p.path.join(' > ');
  // the main drum: red 3 in silicone; at its ends the metal tube (silver) and the brass end hubs show in layers
  if (/V2 Launcher/.test(p.path[1] || '') && p.nm === '3 in Silicon') return prims.map(x => ({ ...x, color: RED, alpha: 1 }));
  if (/V2 Launcher/.test(p.path[1] || '') && p.nm === 'Metal Tube') return prims.map(x => ({ ...x, color: SILVER, alpha: 1 }));
  if (/V2 Launcher/.test(p.path[1] || '') && p.nm === 'Drum Attachment') return prims.map(x => ({ ...x, color: BRASS }));
  // the blue behind the Limelight (the Limelights' blue parts, the climber's top bar and plates) is silver on the robot
  if (p.nm === 'Minimal' || /Climber/.test(p.path[1] || '')) return prims.map(x => (isBlue(x.color) ? { ...x, color: SILVER } : x));
  if (/offseason/.test(p.path[1] || '') && /^Tube 0\.5"x0\.5"/.test(p.nm)) return prims.map(x => ({ ...x, color: ALU }));   // the 0.5 x 0.5 in tubes on the intake are bare aluminium, like the shooter's plates
  if (/offseason/.test(p.path[1] || '')) return prims.map(x => (Math.min(...x.color) > 215 ? { ...x, color: BLACK } : x));
  if (/Drivetrain/.test(p.path[1] || '') && p.nm === 'Part 17') return prims.map(x => ({ ...x, color: DARK }));
  return prims; }
const meshCache = new Map();
function meshData(mi) { let m = meshCache.get(mi); if (m) return m; m = g.meshes[mi].primitives.map(p => { const pos = accessor(p.attributes.POSITION), idx = p.indices != null ? accessor(p.indices) : Uint32Array.from({ length: pos.length / 3 }, (_, i) => i);
    const mt = p.material != null ? g.materials[p.material] : null, c = (mt && mt.pbrMetallicRoughness && mt.pbrMetallicRoughness.baseColorFactor) || [0.6, 0.6, 0.6, 1]; return { pos, idx, color: isOrange(c) ? BLACK : c.slice(0, 3).map(v => Math.round(v * 255)), alpha: c[3] }; }); meshCache.set(mi, m); return m; }
const groups = new Map(); const grp = name => { if (!groups.has(name)) groups.set(name, { name, pos: [], col: [], mat: [], pid: [], idx: [], nv: 0, box: [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], parts: 0 }); return groups.get(name); };
const stats = { hw: 0, skipped: 0, parts: 0, src: 0, out: 0 };
const partNames = [];
function addPart(G, prims, W, matCode, pid, heavy) {
  const wp = prims.map(pr => { const p = pr.pos, o = new Float32Array(p.length); for (let i = 0; i < p.length; i += 3) { const x = p[i], y = p[i + 1], z = p[i + 2]; o[i] = (W[0] * x + W[4] * y + W[8] * z + W[12]) * 1000; o[i + 1] = (W[1] * x + W[5] * y + W[9] * z + W[13]) * 1000; o[i + 2] = (W[2] * x + W[6] * y + W[10] * z + W[14]) * 1000; } return o; });
  const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const o of wp) for (let i = 0; i < o.length; i += 3) for (let a = 0; a < 3; a++) { const v = o[i + a]; if (v < b[a]) b[a] = v; if (v > b[a + 3]) b[a + 3] = v; }
  const dm = [b[3] - b[0], b[4] - b[1], b[5] - b[2]], size = Math.max(...dm), thin = Math.max(0.01, Math.min(...dm));
  let cell = Math.max(0.6, Math.min(size / 55, thin * 0.6, size / thin > 5 ? Math.max(0.6, thin * 0.05) : 1e9)); if (heavy) cell = Math.max(cell, size / 22); G.parts++; stats.parts++;
  const partTris = prims.reduce((q, r) => q + r.idx.length / 3, 0);
  prims.forEach((pr, k) => { const cellP = partTris <= 3000 && !heavy ? 0.02 : cell; const o = wp[k], map = new Map(), remap = new Int32Array(o.length / 3); let nv = 0; const sums = [];
    for (let i = 0; i < o.length; i += 3) { const key = Math.floor(o[i] / cellP) + 1e6 * Math.floor(o[i + 1] / cellP) + 1e12 * Math.floor(o[i + 2] / cellP); let id = map.get(key); if (id === undefined) { id = nv++; map.set(key, id); sums.push(0, 0, 0, 0); } remap[i / 3] = id; sums[id * 4] += o[i]; sums[id * 4 + 1] += o[i + 1]; sums[id * 4 + 2] += o[i + 2]; sums[id * 4 + 3]++; }
    const base = G.nv; for (let v = 0; v < nv; v++) { const c = sums[v * 4 + 3], x = sums[v * 4] / c, y = sums[v * 4 + 1] / c, z = sums[v * 4 + 2] / c; G.pos.push(x, y, z); G.col.push(pr.color[0], pr.color[1], pr.color[2]); G.mat.push(matCode); G.pid.push(pid); for (let a = 0; a < 3; a++) { const val = [x, y, z][a]; if (val < G.box[a]) G.box[a] = val; if (val > G.box[a + 3]) G.box[a + 3] = val; } }
    G.nv += nv; stats.src += pr.idx.length / 3;
    for (let i = 0; i < pr.idx.length; i += 3) { const a = remap[pr.idx[i]], c1 = remap[pr.idx[i + 1]], d = remap[pr.idx[i + 2]]; if (a !== c1 && c1 !== d && a !== d) { G.idx.push(base + a, base + c1, base + d); stats.out++; } } });
}

// ---- classification ----
// Shafts that carry spinning parts, as (CAD y, CAD z) in mm, read from the CAD. Every roller axis runs along CAD x.
const AX = {
  drum: [[273, 514]],                                                     // 3 in silicone drum (the shooter wheel)
  hoodIdle: [[81, 484], [81, 535], [106, 509]],                           // hood rollers and their idler: they ride the hood
  kicker: [[66, 344]],                                                    // kicker below the hood rollers
  intake: [[-591, 174]],                                                  // intake roller on the slide
  floor: [[-195, 190], [-142, 183], [-89, 177], [-36, 170], [17, 164], [70, 157]],   // sloped hopper floor, six rollers
};
const near = (c, list, r) => { for (let k = 0; k < list.length; k++) if (Math.hypot(c[1] - list[k][0], c[2] - list[k][1]) < r) return k; return -1; };
// parts of the intake assembly ("offseason") that ride the rack: everything out past the frame plus the carriage plates and its motors
const SLIDE = /Gear Rack|^Part (1|23|24|38|39|43|50|51|52|53|58|63|65|72)$|Polycarbonate Tube|Silicone Grip|Kraken X60|^12t Aluminum Pulley|^30t Aluminum Pulley|^60T 5M|3D-Print Adapter|Tube 0\.5"x0\.5"x(22\.291|8\.653|9\.625)"|Tube 2"x1"x23\.528"/;
function classify(pth, name, bx, see) {
  const top = pth[1] || '', full = pth.join(' > ');
  const c = [(bx[0] + bx[3]) / 2, (bx[1] + bx[4]) / 2, (bx[2] + bx[5]) / 2], s = [bx[3] - bx[0], bx[4] - bx[1], bx[5] - bx[2]], small = Math.max(s[1], s[2]) < 130;
  if (/Bumpers/.test(top)) return null;                                                      // the game draws the bumpers
  const glassy = base => see ? base + '_glass' : base;
  if (/Drivetrain/.test(top)) { const m = /WCP Swerve X2S <(\d)>/.exec(full); if (m) { if (/X2S Turret Assembly/.test(full)) return /^WCP-1621/.test(name) ? 'swerve' + m[1] + '_wheel' : 'swerve' + m[1] + '_steer'; return 'body'; } return see ? 'glass' : 'body'; }
  if (/V2 Launcher/.test(top)) {
    if (/Configurable Roller Assembly <6>/.test(full)) return 'hood_roller_1';
    if (/Configurable Roller Assembly <7>/.test(full)) return 'hood_roller_2';
    if (/Configurable Roller Assembly <1>/.test(full)) return 'feed_roller_1';
    if (/^Hood$|^Hood Gear(-Mirrored)?$|^Part (14|15|39|40)$|^85 Tooth/.test(name)) return glassy('hood');
    if (small && /28t Aluminum Spur|ThunderHex \(1\.75|18t Aluminum Pulley/.test(name) && near(c, AX.hoodIdle, 12) === 2) return 'hood_roller_3';   // idler on the hood, belted to the drum shaft
    if (small && near(c, AX.hoodIdle, 22) >= 0) return 'hood';
    if (small && !/Panel/.test(name) && near(c, AX.drum, 22) >= 0) return 'drum_1';
    if (small && near(c, AX.kicker, 26) >= 0 || /^Kicker Attachment|^Cat Tonge|^2 in Tube|ThunderHex \(25\.75/.test(name)) return 'kicker_1';
    return see ? 'glass' : 'body'; }
  if (/offseason/.test(top)) {
    if (SLIDE.test(name)) { if (small && near(c, AX.intake, 24) >= 0 && !/Kraken|^12t/.test(name)) return 'intake_roller_1'; return glassy('slide'); }
    return see ? 'glass' : 'body'; }
  if (/^Assembly 1/.test(top)) { const k = small ? near(c, AX.floor, 22) : -1; if (k >= 0) return 'floor_roller_' + (k + 1); return see ? 'glass' : 'body'; }
  return see ? 'glass' : 'body';
}
const kept = [];
function walk(i, M, pth) {
  const n = g.nodes[i], W = mul(M, trs(n)), nm = (n.name || '').replace(/^occurrence of /, '');
  if (n.mesh != null) {
    if (HW.test(nm) && !KEEP.test(nm)) { stats.hw++; return; }
    const bx = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const p of g.meshes[n.mesh].primitives) { const pa = g.accessors[p.attributes.POSITION]; for (let k = 0; k < 8; k++) { const v = [k & 1 ? pa.max[0] : pa.min[0], k & 2 ? pa.max[1] : pa.min[1], k & 4 ? pa.max[2] : pa.min[2]]; for (let a = 0; a < 3; a++) { const x = (W[a] * v[0] + W[4 + a] * v[1] + W[8 + a] * v[2] + W[12 + a]) * 1000; if (x < bx[a]) bx[a] = x; if (x > bx[a + 3]) bx[a + 3] = x; } } }
    const alphas = g.meshes[n.mesh].primitives.map(p => { const mt = p.material != null ? g.materials[p.material] : null; const f = mt && mt.pbrMetallicRoughness && mt.pbrMetallicRoughness.baseColorFactor; return f ? f[3] : 1; });
    kept.push({ mi: n.mesh, W, nm, path: pth, bx, see: Math.max(...alphas) < 0.9 }); }
  for (const c of n.children || []) walk(c, W, n.name && !/^occurrence of/.test(n.name) && (n.children || []).length ? pth.concat(nm) : pth);
}
const t0 = Date.now();
walk(g.scenes[g.scene || 0].nodes[0], [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], []);
kept.sort((a, b) => a.bx[0] - b.bx[0] || a.bx[1] - b.bx[1] || a.bx[2] - b.bx[2]);   // stable order (part ids in the viewer stay the same between builds)
const where = {}, wheelPose = {};
for (const p of kept) { const gname = classify(p.path, p.nm, p.bx, p.see); if (!gname) { stats.skipped++; continue; }
  { const wm = /^swerve(\d)_wheel$/.exec(gname); if (wm) { const lb = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const q of g.meshes[p.mi].primitives) { const a = g.accessors[q.attributes.POSITION]; for (let k = 0; k < 3; k++) { lb[k] = Math.min(lb[k], a.min[k]); lb[k + 3] = Math.max(lb[k + 3], a.max[k]); } }
    const ext = [lb[3] - lb[0], lb[4] - lb[1], lb[5] - lb[2]], ak = ext.indexOf(Math.min(...ext)), W = p.W, lc = [0, 1, 2].map(k => (lb[k] + lb[k + 3]) / 2);   // the wheel's own frame: its thinnest extent is the axle
    const cen = [0, 1, 2].map(a => (W[a] * lc[0] + W[4 + a] * lc[1] + W[8 + a] * lc[2] + W[12 + a]) * 1000), ax = [W[ak * 4], W[ak * 4 + 1], W[ak * 4 + 2]], L = Math.hypot(...ax);
    wheelPose[wm[1]] = { centre: cen.map(v => +v.toFixed(1)), thin: ax.map(v => +(v / L).toFixed(4)), radiusMm: +(Math.max(...ext.filter((_, k) => k !== ak)) * 500).toFixed(1) }; } } where[gname] = (where[gname] || 0) + 1; const pr = recolour(p, meshData(p.mi));
  partNames.push((p.path[1] ? p.path[1] + ' > ' : '') + p.nm); addPart(grp(gname), pr, p.W, /glass$/.test(gname) ? 1 : 0, partNames.length - 1, HEAVY.test(p.nm) || HEAVY.test(p.path.join('>'))); }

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
for (const G of groups.values()) if (/^(drum|hood_roller|kicker|intake_roller|floor_roller|feed_roller)_/.test(G.name)) { const f = circleFit(G, [1, 0, 0]); spinners[G.name] = { centre: f.centre.map(v => +v.toFixed(1)), axis: [1, 0, 0], radiusMm: +f.radius.toFixed(1) }; }
const swerve = {}; for (const k of Object.keys(wheelPose)) swerve[k] = { wheel: wheelPose[k] };

// ---- game-frame geometry ----
const gm = (() => {
  const cx = 0, cy = 0, M = p => [(p[1] - cy) / 1000, p[2] / 1000, (p[0] - cx) / 1000], D = d => [d[1], d[2], d[0]];
  const r = (v, n = 4) => +v.toFixed(n), rv = (a, n) => a.map(v => r(v, n));
  const out = { centreCad: [cx, cy], note: 'game = ((y-cy), z, (x-cx)) / 1000; CAD +y (launcher) -> game +x' };
  out.modules = Object.keys(swerve).map(k => { const w = swerve[k].wheel, p = M(w.centre), nm = (p[0] > 0 ? 'F' : 'B') + (p[2] < 0 ? 'L' : 'R'); return { k: +k, name: nm, steer: rv([p[0], 0, p[2]]), wheelHeight: r(p[1]), wheelRadius: r(w.radiusMm / 1000), wheelAxis: rv(D(w.thin), 4) }; });
  const dr = spinners.drum_1; out.drum = { axle: rv(M(dr.centre)), radius: r(dr.radiusMm / 1000) };
  out.hood = { pivot: out.drum.axle, axis: [0, 0, 1], note: 'the hood pivots on the drum shaft (its sector gear is an arc about it)' };
  const bb = [...groups.values()].filter(G => !/^slide/.test(G.name)).reduce((b, G) => [0, 1, 2, 3, 4, 5].map(i => i < 3 ? Math.min(b[i], G.box[i]) : Math.max(b[i], G.box[i])), [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]);
  out.boxStowed = rv([...M([bb[0], bb[1], bb[2]]), ...M([bb[3], bb[4], bb[5]])], 3);
  const sb = groups.get('slide').box; out.slide = { boxCad: rv(sb, 1), frontGame: r(M([0, sb[1], 0])[0]), note: 'CAD pose = deployed' };
  return out; })();
console.log(`built in ${((Date.now() - t0) / 1000).toFixed(0)} s: ${stats.parts} parts kept, ${stats.hw} hardware parts dropped, ${stats.skipped} bumper parts left out, ${(stats.src / 1e6).toFixed(2)} M source tris -> ${(stats.out / 1e3).toFixed(0)} k`);
// ---- write ----
const meta = { game: gm, partNames, units: 'mm', frame: '+y front (launcher side), -y intake, +x right, +z up, floor z=0, origin at the frame centre (CAD frame of Robot V2.0)', spinners, swerve, groups: [] }; const chunks = []; let off = 0;
for (const G of groups.values()) { const pos = Float32Array.from(G.pos), col = Uint8Array.from(G.col), mat = Uint8Array.from(G.mat), idx = Uint32Array.from(G.idx); const pad = a => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength); const p = (4 - b.length % 4) % 4; return p ? Buffer.concat([b, Buffer.alloc(p)]) : b; };
  const bp = pad(pos), bc = pad(col), bm = pad(mat), bi = pad(idx), bpid = pad(Uint16Array.from(G.pid)); meta.groups.push({ name: G.name, vertices: G.nv, triangles: idx.length / 3, parts: G.parts, box: G.box.map(v => +v.toFixed(1)), pos: off, col: off + bp.length, mat: off + bp.length + bc.length, idx: off + bp.length + bc.length + bm.length, pid: off + bp.length + bc.length + bm.length + bi.length }); chunks.push(bp, bc, bm, bi, bpid); off += bp.length + bc.length + bm.length + bi.length + bpid.length; }
fs.writeFileSync(path.join(OUT, 'robot.bin'), Buffer.concat(chunks)); fs.writeFileSync(path.join(OUT, 'robot.json'), JSON.stringify(meta));
console.log(`wrote ${path.join(OUT, 'robot.bin')} ${(off / 1e6).toFixed(1)} MB`);
for (const G of meta.groups.slice().sort((a, b) => b.triangles - a.triangles)) console.log('  ', G.name.padEnd(20), String(G.triangles).padStart(8), 'tris', String(G.parts).padStart(5), 'parts');
console.log('game:', JSON.stringify(gm));
console.log('spinners:', JSON.stringify(spinners));
