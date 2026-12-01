'use strict';
/*
 * Looks for the 2026 FIRST in Michigan State Championship field winners that have no CAD in the mod: each robot is the closest in-game robot
 * (its physics and its own block model) restyled from the team's photos, in the game's own block format.
 *   node tools/fim-looks.js        -> mods/fim/<team>.json  (read by tools/mod-build.js)
 *
 * A look is { base, rules, add }:
 *   rules  restyle the base robot's blocks. A rule matches blocks by part / finish / shape / normal and by where the block's centre is
 *          (x, y, z, absZ ranges, metres, robot frame: x along the robot, y up, z across). The first matching rule wins.
 *          Blocks with role "reach" are physics-only and are never touched; a drawn+physics block (no role) is kept for physics as "reach"
 *          and drawn again restyled as "look", so a restyle never changes how the robot plays.
 *   add    extra blocks, drawn only (role "look"): plates (outline in the plate's own plane + holes, z = [from, to] along its normal),
 *          boxes (pos, size), cylinders (pos, axis, radius, length).
 * Finishes that take a colour ("#rrggbb"): anodised, powder, hdpe, accent, smoked, net, gripTape, compliant.
 * Bumper numbers: `numeral` is the outline of the digits (1 unit tall, y down) made from a font with fonttools (see the commit that added
 * them); `glyphs` are the same digits as flattened polygons (y up) for cut-outs.
 */
const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, '..', 'mods', 'fim'); fs.mkdirSync(OUT, { recursive: true });
const DATA = JSON.parse(fs.readFileSync(path.join(OUT, 'glyphs.json'), 'utf8'));       // { numerals: {"27": {width, path}}, glyphs: {"27": {width, polys}} }
const r4 = v => Math.round(v * 1e4) / 1e4;

// ---- helpers ----
// inset a triangle toward its incentre by d (keeps the shape, for truss members of width 2d)
function insetTri(a, b, c, d) {
  const la = Math.hypot(b[0] - c[0], b[1] - c[1]), lb = Math.hypot(a[0] - c[0], a[1] - c[1]), lc = Math.hypot(a[0] - b[0], a[1] - b[1]), P = la + lb + lc;
  const I = [(la * a[0] + lb * b[0] + lc * c[0]) / P, (la * a[1] + lb * b[1] + lc * c[1]) / P];
  const s = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2, r = 2 * s / P, k = Math.max(0, (r - d) / r);
  return [a, b, c].map(p => [r4(I[0] + (p[0] - I[0]) * k), r4(I[1] + (p[1] - I[1]) * k)]);
}
// a Warren truss between two chords: holes for x0..x1, chords' inner edges at yb (bottom) and yt (top), n bays, members 2d wide
function trussHoles(x0, x1, yb, yt, n, d) {
  const s = (x1 - x0) / n, P = k => [x0 + k * s, k % 2 ? yt : yb], out = [];
  out.push(insetTri([x0, yt], P(0), P(1), d));                                    // the end triangle against the left upright
  for (let k = 0; k + 2 <= n; k++) out.push(insetTri(P(k), P(k + 1), P(k + 2), d));
  out.push(n % 2 ? insetTri(P(n - 1), [x1, yb], P(n), d) : insetTri(P(n - 1), [x1, yt], P(n), d));   // and against the right upright
  return out;
}
const circle = (cx, cy, r, n = 16) => Array.from({ length: n }, (_, i) => [r4(cx + r * Math.cos(2 * Math.PI * i / n)), r4(cy + r * Math.sin(2 * Math.PI * i / n))]);
// digits as holes: glyph polygons scaled to height h with their lower-left at (x, y); mirror = read correctly from the -z side
function digitHoles(text, x, y, h, mirror) {
  const g = DATA.glyphs[text], w = g.width * h;
  return g.polys.map(q => { const p = q.map(([u, v]) => [r4(mirror ? x + w - u * h : x + u * h), r4(y + v * h)]); return mirror ? p.reverse() : p; });
}
// a diamond net of cords over a rectangle (x0..x1, z0..z1) at height y: lines at +-45 degrees, `d` apart, each clipped to the rectangle
function diamondNet(x0, x1, z0, z1, y, d, part, finish, cord) {
  const out = [], step = d * Math.SQRT2, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, reach = (x1 - x0) + (z1 - z0);
  for (const sgn of [1, -1]) {                                                    // sgn 1: direction (1, 0, 1); -1: (1, 0, -1)
    for (let c = -reach / 2 + step / 2; c < reach / 2; c += step) {
      // the line through (cx + c/2, cz - sgn*c/2) with direction (1, sgn)/sqrt2, clipped to the rectangle (slab method)
      const px = cx + c / 2, pz = cz - sgn * c / 2, ux = Math.SQRT1_2, uz = sgn * Math.SQRT1_2;
      let t0 = -1e9, t1 = 1e9;
      for (const [p0, u, lo, hi] of [[px, ux, x0, x1], [pz, uz, z0, z1]]) { const a = (lo - p0) / u, b = (hi - p0) / u; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); }
      if (t1 - t0 < 0.02) continue;
      const tm = (t0 + t1) / 2;
      out.push({ part: part || 'chassis', role: 'look', shape: 'box', finish: finish || 'black', pos: [r4(px + ux * tm), r4(y), r4(pz + uz * tm)], size: [r4(t1 - t0), cord || 0.007, cord || 0.007], rot: [0, -sgn * 45, 0] });
    }
  }
  return out;
}
const sidePlate = (z0, z1, outline, holes, finish, color, part) => ({ part: part || 'chassis', role: 'look', shape: 'plate', finish, ...(color ? { color } : {}), outline, holes, z: [r4(z0), r4(z1)] });
const box = (pos, size, finish, color, part) => ({ part: part || 'chassis', role: 'look', shape: 'box', finish, ...(color ? { color } : {}), pos, size });

const looks = {};

// ---- 27 Team RUSH (Clarkston, MI) ----
// From the team's photos (TBA media): a clear-polycarbonate hopper that slides out past the bumper (intake at its bottom), X lines on its walls,
// a black net over it and carbon fibre along its lower sides; on each side a big golden-yellow frame: a long top rail, a diagonal from the top
// down to the middle of the robot, an end post at the shooter end and a lattice gusset at the bottom with lettering cut in; the shooter is a
// stack of grey wheels across the top of that end with a black ribbed hood behind it. Base: 2910 for the physics (same layout: sliding hopper
// with the intake at its end, shooter at the other end); 2910's own side plates, shooter plates and side flywheel are hidden.
{
  const Y = '#f5b800', ZO = 0.356, ZI = 0.362;
  // the side frame (outline in x, y; x toward the shooter end): top rail, end post, bottom rail, and the diagonal as the outline's left edge
  // top rail 0.43-0.46 (about 70 % up the robot: the clear hopper rises above it), mid rail 0.33-0.36, gusset 0.19-0.30, bottom rail 0.16-0.19
  const xo = y => -0.36 + (0.26 / 0.30) * (0.46 - y), xi = y => xo(y) + 0.045;   // outer and inner edge of the diagonal
  const outline = [[-0.36, 0.46], [0.42, 0.46], [0.42, 0.16], [r4(xo(0.16)), 0.16]];
  const frameHoles = mirror => [
    [[r4(xi(0.43)), 0.43], [r4(xi(0.30)), 0.30], [0.045, 0.30], [0.045, 0.43]],                                  // big window behind the diagonal
    [[0.075, 0.43], [0.075, 0.36], [0.385, 0.36], [0.385, 0.43]],                                                // upper window at the shooter end
    [[0.075, 0.33], [0.075, 0.30], [0.385, 0.30], [0.385, 0.33]],                                                // lower window
    insetTri([r4(xi(0.285)), 0.285], [r4(xi(0.205)), 0.205], [0.1, 0.285], 0.006),                             // lightening triangle in the gusset
    ...digitHoles('27', 0.145, 0.2, 0.085, mirror),                                                              // "27" cut into the gusset
  ];
  // an X of thin bars across a rectangle in a plane: z-plane (side walls) or x-plane (end wall)
  const xBars = (plane, at, a0, a1, y0, y1, part) => { const L = Math.hypot(a1 - a0, y1 - y0), ang = Math.atan2(y1 - y0, a1 - a0) * 180 / Math.PI, c = [(a0 + a1) / 2, (y0 + y1) / 2];
    return [1, -1].map(sg => plane === 'z' ? { part, role: 'look', shape: 'box', finish: 'aluminium', pos: [r4(c[0]), r4(c[1]), at], size: [r4(L), 0.006, 0.003], rot: [0, 0, r4(sg * ang)] }
                                           : { part, role: 'look', shape: 'box', finish: 'aluminium', pos: [at, r4(c[1]), r4(c[0])], size: [0.003, 0.006, r4(L)], rot: [r4(-sg * ang), 0, 0] }); };
  // the shooter wheel stack: a shaft and a row of wheels across the robot, at the top of the shooter end
  const wheels = []; for (let z = -0.27; z <= 0.2701; z += 0.054) wheels.push({ part: 'chassis', role: 'look', shape: 'cylinder', finish: 'motor', axis: [0, 0, 1], pos: [0.24, 0.51, r4(z)], radius: 0.045, length: 0.038, sides: 24 });   // tops out level with the hopper top (0.555)
  looks[27] = {
    number: 27, name: 'Team RUSH', robotName: '2026 robot', region: 'Clarkston, MI', base: 2910,
    colors: { primary: Y, secondary: '#111111', accent: '#ffffff' },
    numeral: '27',
    rules: [
      { when: { part: 'chassis', shape: 'plate', normal: 'z', absZ: [0.30, 0.36], y: [0.2, 1] }, hide: true },     // 2910's lattice side plates
      { when: { part: 'chassis', shape: 'plate', normal: 'z', absZ: [0.30, 0.36], y: [0, 0.2] }, set: { finish: 'carbon' } },   // low side plates: carbon
      { when: { part: 'hood', shape: 'plate' }, hide: true },                                                    // 2910's shooter side plates
      { when: { part: 'flywheel' }, hide: true },                                                                // 2910's brass side flywheel
      { when: { part: 'hopper', shape: 'box', finish: 'smoked', y: [0.54, 0.56] }, hide: true },                // no lid: RUSH's hopper is open, with a net
      { when: { part: 'hopper', finish: 'smoked' }, set: { finish: 'clear' } },                                  // clear polycarbonate hopper
      { when: { part: 'drum', finish: 'gripTape' }, set: { finish: 'black' } },
    ],
    add: [
      sidePlate(ZO, ZI, outline, frameHoles(false), 'powder', Y),
      sidePlate(-ZI, -ZO, outline, frameHoles(true), 'powder', Y),
      // shooter: wheel stack on a shaft, end bearings in yellow plates, and the black ribbed hood behind it (toward the hopper)
      ...wheels,
      { part: 'chassis', role: 'look', shape: 'cylinder', finish: 'steel', axis: [0, 0, 1], pos: [0.24, 0.51, 0], radius: 0.008, length: 0.7, sides: 12 },
      { part: 'chassis', role: 'look', shape: 'box', finish: 'black', pos: [0.1, 0.5, 0], size: [0.008, 0.11, 0.64], rot: [0, 0, -30] },     // black hood, no higher than the hopper
      ...[-0.24, -0.08, 0.08, 0.24].map(z => ({ part: 'chassis', role: 'look', shape: 'box', finish: 'black', pos: [0.115, 0.495, z], size: [0.025, 0.1, 0.012], rot: [0, 0, -30] })),   // hood ribs
      // hopper: X lines on its side walls and its end wall, carbon fibre along its lower sides, the net over it
      ...xBars('z', 0.352, -0.19, -0.02, 0.22, 0.535, 'hopper'), ...xBars('z', -0.352, -0.19, -0.02, 0.22, 0.535, 'hopper'),   // inside the wall outline (it has a chamfered top corner)
      ...xBars('x', -0.344, -0.32, 0.32, 0.215, 0.40, 'hopper'),                                                  // the end wall, below the chamfer
      sidePlate(0.341, 0.344, [[-0.335, 0.2], [-0.02, 0.2], [-0.02, 0.255], [-0.335, 0.30]], [], 'carbon', null, 'hopper'),
      sidePlate(-0.344, -0.341, [[-0.335, 0.2], [-0.02, 0.2], [-0.02, 0.255], [-0.335, 0.30]], [], 'carbon', null, 'hopper'),
      ...diamondNet(-0.2, 0.34, -0.345, 0.345, 0.556, 0.075, 'hopper'),                                          // the net, on the wall tops (behind the chamfer)
      // carbon fibre skirt along the frame below the yellow frame
      box([0.03, 0.175, 0.3545], [0.62, 0.04, 0.003], 'carbon'), box([0.03, 0.175, -0.3545], [0.62, 0.04, 0.003], 'carbon'),
    ],
  };
}

// ---- shared helpers for the looks below ----
const cyl = (pos, axis, radius, length, finish, color, part, sides) => ({ part: part || 'chassis', role: 'look', shape: 'cylinder', finish, ...(color ? { color } : {}), axis, pos: pos.map(r4), radius, length, sides: sides || 20 });
// a disc on an end face (plane x = const): circle in (y, z)
const endDisc = (x0, x1, cy, cz, rad, finish, color, part) => ({ part: part || 'chassis', role: 'look', shape: 'plate', normal: 'x', finish, ...(color ? { color } : {}), outline: circle(cy, cz, rad, 20), holes: [], z: [r4(x0), r4(x1)] });
// hexagon holes on a grid inside a rectangle (side plates with a hex pattern)
function hexHoles(x0, x1, y0, y1, rad, gap) {
  const out = [], dx = 2 * rad + gap, dy = (2 * rad + gap) * 0.866;
  for (let j = 0, y = y0 + rad + gap; y + rad + gap <= y1; j++, y += dy)
    for (let x = x0 + rad + gap + (j % 2 ? dx / 2 : 0); x + rad + gap <= x1; x += dx)
      out.push(Array.from({ length: 6 }, (_, k) => [r4(x + rad * Math.cos(Math.PI / 6 + k * Math.PI / 3)), r4(y + rad * Math.sin(Math.PI / 6 + k * Math.PI / 3))]));
  return out;
}
const mi = (team, name, robotName, region, base, primary) => ({ number: team, name, robotName, region, base, colors: { primary, secondary: '#111111', accent: '#ffffff' }, numeral: String(team) });

// ---- 3668 TroBots (Whitmore Lake, MI): two white turret housings side by side at the shooter end, a tall clear hopper, green feeder
// wheels, white intake roller, red bumpers. Base: 1706 (twin turrets, clear box). ----
looks[3668] = { ...mi(3668, 'TroBots', '2026 robot', 'Whitmore Lake, MI', 1706, '#c8102e'),
  rules: [
    { when: { part: ['turret_a', 'turret_b', 'hood_a', 'hood_b'], finish: 'accent' }, set: { finish: 'hdpe', color: '#f4f4f4' } },
    { when: { part: 'hopper', finish: 'black' }, set: { finish: 'clear' } },                                   // tall clear hopper walls
    { when: { finish: 'accent' }, set: { finish: 'aluminium' } },
    { when: { finish: 'anodised' }, set: { finish: 'aluminium' } },
  ],
  add: [
    cyl([0.165, 0.475, -0.222], [0, 1, 0], 0.095, 0.07, 'hdpe', '#f4f4f4', 'turret_a', 32),                     // the white turret housings,
    cyl([0.165, 0.475, 0.222], [0, 1, 0], 0.095, 0.07, 'hdpe', '#f4f4f4', 'turret_b', 32),                      // centred on each turret's pivot
    cyl([0.165, 0.475, -0.222], [0, 1, 0], 0.06, 0.072, 'black', null, 'turret_a', 24),                         // and their dark tops
    cyl([0.165, 0.475, 0.222], [0, 1, 0], 0.06, 0.072, 'black', null, 'turret_b', 24),
  ] };

// ---- 6090 Wayland Wildcats (Wayland, MI): silver triangle-lattice side plates, clear hopper, side intake arms, a black panel at the
// shooter end with a green diagonal stripe. Base: 9785 (arm intake, lattice plates; its pink is turned silver). ----
looks[6090] = { ...mi(6090, 'Wayland Wildcats', '2026 robot', 'Wayland, MI', 9785, '#1f3fa8'),
  rules: [
    { when: { finish: 'powder' }, set: { finish: 'aluminium' } },
    { when: { finish: 'accent' }, set: { finish: 'black' } },
  ],
  add: [
    sidePlate(0.374, 0.377, [[0.24, 0.2], [0.5, 0.2], [0.5, 0.5], [0.24, 0.5]], [], 'black'),
    sidePlate(-0.377, -0.374, [[0.24, 0.2], [0.5, 0.2], [0.5, 0.5], [0.24, 0.5]], [], 'black'),
    box([0.37, 0.35, 0.379], [0.32, 0.012, 0.003], 'accent', '#2bd94a', 'chassis'), box([0.37, 0.35, -0.379], [0.32, 0.012, 0.003], 'accent', '#2bd94a', 'chassis'),
  ].map((b, i) => i >= 2 ? { ...b, rot: [0, 0, 40] } : b) };

// ---- 3538 RoboJackets (Auburn Hills, MI): a tall black box with teal corner posts, white triangular gussets at the corners and a
// round spindexer top. Base: 4414 (black box, round rotor top, teal trim). ----
{
  const tri = (pts) => ({ outline: pts, holes: [circle((pts[0][0] * 2 + pts[1][0]) / 3, (pts[0][1] * 2 + pts[2][1]) / 3, 0.012, 10)] });
  // on 4414's outer smoked side walls (z +-0.438, x -0.317..0.233, y 0.154..0.546)
  const corners = [
    [[-0.31, 0.165], [-0.17, 0.165], [-0.31, 0.3]], [[0.225, 0.165], [0.225, 0.3], [0.085, 0.165]],
    [[-0.31, 0.54], [-0.31, 0.41], [-0.18, 0.54]], [[0.225, 0.54], [0.095, 0.54], [0.225, 0.41]],
  ];
  const gussets = [];
  for (const zs of [[0.441, 0.445], [-0.445, -0.441]]) for (const c of corners) { const t = tri(c); gussets.push(sidePlate(zs[0], zs[1], t.outline, t.holes, 'hdpe', '#f2f2f2')); }
  looks[3538] = { ...mi(3538, 'RoboJackets', '2026 robot', 'Auburn Hills, MI', 4414, '#139fb0'), rules: [], add: gussets };
}

// ---- 2767 Stryke Force (Kalamazoo, MI): a tall clear hopper with black fingers along its top edges, yellow trim and sponsor plate,
// red bumpers. Base: 2481 (tall clear box). ----
{
  const fingers = [];
  for (const z of [0.463, -0.463]) for (const x of [-0.33, -0.12, 0.09, 0.3]) fingers.push(box([x, 0.72, z], [0.07, 0.09, 0.004], 'black', null, 'hopper'));
  looks[2767] = { ...mi(2767, 'Stryke Force', '2026 robot', 'Kalamazoo, MI', 2481, '#c8102e'),
    rules: [
      { when: { part: 'hopper', finish: 'smoked' }, set: { finish: 'clear' } },
      { when: { finish: 'accent' }, set: { finish: 'black' } },
    ],
    add: [
      ...fingers,
      box([0.12, 0.2, 0.47], [0.6, 0.03, 0.004], 'powder', '#f5c400'), box([0.12, 0.2, -0.47], [0.6, 0.03, 0.004], 'powder', '#f5c400'),
      box([0.527, 0.36, 0], [0.004, 0.14, 0.26], 'hdpe', '#f5c400'),
    ] };
}

// ---- 2586 Copper Bots (Calumet, MI): a low clear-polycarbonate box. Base: 2910. The team publishes its CAD (Onshape): upload it in
// the game's Robot CAD panel for the real model. ----
looks[2586] = { ...mi(2586, 'Copper Bots', '2026 robot', 'Calumet, MI', 2910, '#b87333'),
  rules: [
    { when: { part: 'hopper', finish: 'smoked' }, set: { finish: 'clear' } },
    { when: { finish: 'anodised' }, set: { finish: 'anodised', color: '#b87333' } },
  ],
  add: [] };

// ---- 2337 EngiNERDs "Momentum" (Grand Blanc, MI): black smoked walls, a red beam across the top lettered MOMENTUM and two red motor
// covers, red frame accents. Base: 254 (dark box). ----
looks[2337] = { ...mi(2337, 'EngiNERDs', 'Momentum', 'Grand Blanc, MI', 254, '#c8102e'),
  rules: [ { when: { finish: ['anodised', 'accent', 'powder'] }, set: { finish: 'powder', color: '#c8102e' } } ],
  add: [
    box([0.3, 0.56, 0], [0.05, 0.05, 0.66], 'powder', '#c8102e'),
    box([0.37, 0.6, 0.12], [0.1, 0.07, 0.12], 'powder', '#e0243c'), box([0.37, 0.6, -0.12], [0.1, 0.07, 0.12], 'powder', '#e0243c'),
  ] };

// ---- 8280 K9.0 Robotics (Detroit, MI): carbon-fibre side plates with a hex pattern, a big roller of blue wheels with brass hubs on top
// at the shooter end, a yellow hood, purple posts. Base: 1678 (hooded drum shooter). ----
{
  const hexPlate = z => sidePlate(z[0], z[1], [[-0.34, 0.16], [0.34, 0.16], [0.34, 0.55], [-0.34, 0.55]], hexHoles(-0.34, 0.34, 0.16, 0.55, 0.028, 0.01), 'carbon');
  const wheels = []; for (let z = -0.27; z <= 0.2701; z += 0.06) wheels.push(cyl([0.283, 0.477, z], [0, 0, 1], 0.052, 0.034, 'compliant', '#2a5bd7', 'drum', 24));
  looks[8280] = { ...mi(8280, 'K9.0 Robotics', '2026 robot', 'Detroit, MI', 1678, '#2a5bd7'),
    rules: [
      { when: { part: 'chassis', shape: 'plate', normal: 'z', absZ: [0.3, 0.37], y: [0.15, 1] }, hide: true },
      { when: { part: 'hood', finish: 'aluminium' }, set: { finish: 'powder', color: '#f2c200' } },
      { when: { part: 'drum', finish: 'silicone' }, set: { finish: 'compliant', color: '#2a5bd7' } },
    ],
    add: [
      hexPlate([0.357, 0.361]), hexPlate([-0.361, -0.357]),
      ...wheels,
      cyl([0.283, 0.477, 0.31], [0, 0, 1], 0.036, 0.02, 'brass', null, 'drum'), cyl([0.283, 0.477, -0.31], [0, 0, 1], 0.036, 0.02, 'brass', null, 'drum'),
      box([0.33, 0.35, 0.33], [0.02, 0.36, 0.02], 'accent', '#5b3fd1'), box([0.33, 0.35, -0.33], [0.02, 0.36, 0.02], 'accent', '#5b3fd1'),
    ] };
}

// ---- 7197 Mountie Megabots (Jackson, MI): a compact dark smoked box, a row of green compliant intake wheels at the bottom front, black
// bumpers. Base: 7769 (compact box; its team-coloured panels take this robot's dark primary colour). ----
{
  const wheels = []; for (let z = -0.27; z <= 0.2701; z += 0.06) wheels.push(cyl([-0.265, 0.233, z], [0, 0, 1], 0.045, 0.03, 'compliant', '#45d14a', 'intake_roller', 20));
  looks[7197] = { ...mi(7197, 'Mountie Megabots', '2026 robot', 'Jackson, MI', 7769, '#2a2a2e'), vanityCloth: '#151515', rules: [], add: wheels };
}

// ---- 4327 Q Branch (Battle Creek, MI): black front panels, a net over the hopper, grey rollers, and a pair of pink googly eyes on the
// front. Base: 7558 (net, black panels). ----
{
  const eyes = [];
  for (const z of [-0.12, 0.12]) eyes.push(
    endDisc(0.36, 0.364, 0.3, z, 0.07, 'powder', '#ff2fa0'),
    endDisc(0.364, 0.367, 0.3, z, 0.053, 'hdpe', '#ffffff'),
    endDisc(0.367, 0.37, 0.288, z - Math.sign(z) * 0.012, 0.025, 'black'));
  looks[4327] = { ...mi(4327, 'Q Branch', '2026 robot', 'Battle Creek, MI', 7558, '#1f3fa8'), rules: [], add: eyes };
}

// Every block goes to the game's physics engine too (even drawn-only ones), which rejects anything off its schema and then fails the whole
// match for every robot. Check the shapes here so a bad block fails the build instead.
const FINISHES = new Set(['aluminium', 'anodised', 'black', 'carbon', 'steel', 'rawSteel', 'brass', 'smoked', 'smokedDark', 'clear', 'net', 'gripTape', 'silicone', 'compliant', 'rubber', 'hdpe', 'motor', 'accent', 'powder', 'team', 'cloth', 'yellow']);
const vec = (v, n) => Array.isArray(v) && v.length === n && v.every(x => typeof x === 'number' && isFinite(x));
function check(team, b, i) {
  const bad = m => { throw new Error('team ' + team + ' added block ' + i + ' (' + b.shape + '): ' + m + ' ' + JSON.stringify(b).slice(0, 160)); };
  if (typeof b.part !== 'string') bad('part must be a string');
  if (!FINISHES.has(b.finish)) bad('unknown finish');
  if (b.color !== undefined && !/^#[0-9a-f]{6}$/i.test(b.color)) bad('color must be #rrggbb');
  if (b.rot !== undefined && !vec(b.rot, 3)) bad('rot must be [x, y, z] degrees');
  if (b.shape === 'box') { if (!vec(b.pos, 3) || !vec(b.size, 3)) bad('box needs pos and size [x, y, z]'); }
  else if (b.shape === 'cylinder') { if (!vec(b.pos, 3) || !vec(b.axis, 3) || !(b.radius > 0) || !(b.length > 0)) bad('cylinder needs pos, axis [x, y, z], radius, length'); }
  else if (b.shape === 'plate') { if (!Array.isArray(b.outline) || b.outline.length < 3 || !b.outline.every(p => vec(p, 2)) || !vec(b.z, 2) || (b.holes && !b.holes.every(h => h.length >= 3 && h.every(p => vec(p, 2))))) bad('plate needs outline [[a, b]...], holes, z [from, to]'); if (b.normal !== undefined && !['x', 'y', 'z'].includes(b.normal)) bad('normal must be x, y or z'); }
  else bad('shape must be box, cylinder or plate');
}
for (const [team, L] of Object.entries(looks)) {
  L.add.forEach((b, i) => check(team, b, i));
  const n = DATA.numerals[L.numeral];
  const out = { ...L, bumperNumber: n ? { numeral: { face: n.face, width: n.width, embolden: 0, path: n.path } } : undefined };
  delete out.numeral;
  fs.writeFileSync(path.join(OUT, team + '.json'), JSON.stringify(out));
  console.log('wrote mods/fim/' + team + '.json', (JSON.stringify(out).length / 1024).toFixed(1) + ' KB', L.add.length + ' added blocks, ' + L.rules.length + ' rules');
}
