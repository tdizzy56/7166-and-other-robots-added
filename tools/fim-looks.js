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
// filled letters from glyph contours: a contour inside an odd number of others is a hole of the smallest outer contour around it
function letterShapes(word, place) {
  const g = DATA.glyphs[word]; if (!g) throw new Error('no glyphs for "' + word + '" in mods/fim/glyphs.json');
  const polys = g.polys.map(q => q.map(([u, v]) => place(u, v)));
  const inside = (pt, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if (((yi > pt[1]) !== (yj > pt[1])) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) c = !c; } return c; };
  const depth = polys.map((p, i) => polys.reduce((n, q, j) => n + (i !== j && inside(p[0], q) ? 1 : 0), 0));
  return polys.map((p, i) => depth[i] % 2 ? null : { outline: p, holes: polys.filter((q, j) => depth[j] === depth[i] + 1 && inside(q[0], p)) }).filter(Boolean);
}
// text on a side (plane z = const), read from outside: x0 = left end of the text seen from that side, y = baseline, h = letter height
const textZ = (word, z0, z1, x0, y, h, finish, color, part) => { const w = DATA.glyphs[word].width * h, mir = z0 < 0;
  return letterShapes(word, (u, v) => [r4(mir ? x0 - u * h : x0 + u * h), r4(y + v * h)]).map(L => sidePlate(z0, z1, L.outline, L.holes, finish, color, part)); };
// text on an end (plane x = const), read from outside: zl = left end seen from that end
const textX = (word, x0, x1, zl, y, h, finish, color, part, facing) => { const plus = facing ? facing > 0 : x0 > 0;   // facing: +1/-1 for a face toward +x/-x (default: the side of the robot it is on)
  return letterShapes(word, (u, v) => [r4(y + v * h), r4(plus ? zl - u * h : zl + u * h)]).map(L => ({ part: part || 'chassis', role: 'look', shape: 'plate', normal: 'x', finish, ...(color ? { color } : {}), outline: L.outline, holes: L.holes, z: [r4(x0), r4(x1)] })); };
// the same text on both sides (zAbs = the face's distance from the middle), spanning x xa..xa+width as seen from the +z side
const textZ2 = (word, zAbs, xa, y, h, finish, color, part) => { const w = DATA.glyphs[word].width * h; return [...textZ(word, zAbs, zAbs + 0.002, xa, y, h, finish, color, part), ...textZ(word, -zAbs - 0.002, -zAbs, xa + w, y, h, finish, color, part)]; };
// a line drawn on a side face (plane z): a thin box from (x0, y0) to (x1, y1)
const stroke = (x0, y0, x1, y1, z, wid, finish, color, part) => ({ ...box([r4((x0 + x1) / 2), r4((y0 + y1) / 2), z], [r4(Math.hypot(x1 - x0, y1 - y0) + wid), wid, 0.002], finish, color, part), rot: [0, 0, r4(Math.atan2(y1 - y0, x1 - x0) * 180 / Math.PI)] });
// EngiNERDs' nerd face, traced from the team's logo image (mods/fim/nerd2337.json: shapes in (u, v), v up, u up to the aspect), drawn on an
// end face (plane x = x0..x1, seen from +x when x0 > 0): its left edge at zl, its foot at y0, h tall
const NERD = JSON.parse(fs.readFileSync(path.join(OUT, 'nerd2337.json'), 'utf8'));
const nerdX = (x0, x1, zl, y0, h, finish, color, part) => { const plus = x0 > 0, P = ([u, v]) => [r4(y0 + v * h), r4(plus ? zl - u * h : zl + u * h)];
  return NERD.shapes.map(S => ({ part: part || 'chassis', role: 'look', shape: 'plate', normal: 'x', finish, ...(color ? { color } : {}), outline: S.outline.map(P), holes: S.holes.map(q => q.map(P)), z: [r4(x0), r4(x1)] })); };
const mi = (team, name, robotName, region, base, primary) => ({ number: team, name, robotName, region, base, colors: { primary, secondary: '#111111', accent: '#ffffff' }, numeral: String(team) });
// 27's lettering (the text helpers are defined above): the foundation's name along its yellow top rail, RUSH on the clear hopper (seen through
// the frame's window), from the team's photos
looks[27].add.push(...textZ2('DAVID W. ELLIOTT MEMORIAL FOUNDATION', 0.3625, -0.3, 0.436, 0.022, 'black'), ...textZ2('RUSH', 0.3525, -0.165, 0.335, 0.055, 'powder', '#f5b800', 'hopper'));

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
    ...[['turret_a', -0.222], ['turret_b', 0.222]].flatMap(([part, z]) => [
      cyl([0.165, 0.46, z], [0, 1, 0], 0.11, 0.12, 'hdpe', '#f4f4f4', part, 36),                                 // the big white turret housing on each turret's pivot,
      cyl([0.165, 0.522, z], [0, 1, 0], 0.075, 0.006, 'black', null, part, 28),                                  // its dark top,
      box([0.2, 0.538, z], [0.06, 0.028, 0.05], 'black', null, part),                                           // and the Limelight on it
    ]),
    { part: 'hopper', role: 'look', shape: 'box', finish: 'clear', pos: [-0.09, 0.6, 0], size: [0.46, 0.004, 0.74], rot: [0, 0, 8] },   // slanted clear lid
    ...[-0.25, -0.15, -0.05, 0.05, 0.15, 0.25].map(z => cyl([0.05, 0.33, z], [0, 0, 1], 0.035, 0.03, 'compliant', '#3fcf4a', 'chassis', 18)),   // green feeder wheels
    // from the photos: sponsor stickers on the clear hopper, and the white PVC roller along the bottom of the intake end
    ...textZ2('BOSCH', 0.3765, -0.29, 0.48, 0.03, 'black', null, 'hopper'), ...textZ2('DoDSTEM', 0.3765, -0.29, 0.43, 0.032, 'black', null, 'hopper'),
    ...textZ2('YoYoTricks.com', 0.3765, -0.29, 0.25, 0.02, 'black', null, 'hopper'),
    cyl([-0.335, 0.19, 0], [0, 0, 1], 0.022, 0.66, 'hdpe', '#f4f4f4', 'intake_arm', 20),
  ] };

// ---- 6090 Wayland Wildcats (Wayland, MI), from the team's photos: silver triangle-lattice side plates, a clear hopper framed in more
// aluminium lattice, a TDI sticker, side intake arms, a black electronics board on the shooter end with green wires. Base: 9785 (arm intake, lattice plates; its pink is turned silver). ----
looks[6090] = { ...mi(6090, 'Wayland Wildcats', '2026 robot', 'Wayland, MI', 9785, '#1f3fa8'),
  rules: [
    { when: { finish: 'powder' }, set: { finish: 'aluminium' } },
    { when: { finish: 'accent' }, set: { finish: 'black' } },
  ],
  add: [
    // from the photos: aluminium lattice frames on the clear hopper's sides (two rows of triangles), a TDI sticker
    ...[1, -1].map(sg => sidePlate(sg > 0 ? 0.345 : -0.348, sg > 0 ? 0.348 : -0.345, [[-0.35, 0.3], [0.05, 0.3], [0.05, 0.64], [-0.35, 0.64]], [...trussHoles(-0.35, 0.05, 0.312, 0.462, 6, 0.007), ...trussHoles(-0.35, 0.05, 0.478, 0.628, 6, 0.007)], 'aluminium', null, 'hopper')),
    box([0.0, 0.66, 0.35], [0.07, 0.035, 0.002], 'hdpe', '#f4f4f4', 'hopper'), box([0.0, 0.66, -0.35], [0.07, 0.035, 0.002], 'hdpe', '#f4f4f4', 'hopper'),
    ...textZ2('TDI', 0.3515, -0.024, 0.65, 0.02, 'black', null, 'hopper'),
    // the black electronics board on the shooter end, green wires across it
    { part: 'chassis', role: 'look', shape: 'plate', normal: 'x', finish: 'black', outline: [[0.15, -0.3], [0.38, -0.3], [0.38, 0.3], [0.15, 0.3]], holes: [], z: [0.357, 0.36] },
    ...[[0.2, -0.22, 0.33, 0.05], [0.18, 0.0, 0.3, 0.22], [0.25, -0.26, 0.25, 0.2]].map(([y0, z0, y1, z1]) => ({ ...box([0.3615, r4((y0 + y1) / 2), r4((z0 + z1) / 2)], [0.003, 0.008, r4(Math.hypot(y1 - y0, z1 - z0))], 'accent', '#2bd94a'), rot: [r4(-Math.atan2(y1 - y0, z1 - z0) * 180 / Math.PI), 0, 0] })),
  ] };

// ---- 3538 RoboJackets (Auburn Hills, MI), from a photo: a square box of black smoked walls on blue posts, a big white turret ring across
// the flat top (the turret inside it turns all the way round, like MOTO MOTO's), Limelights on the top corners, white triangular gussets
// with hex holes, ROBOJACKETS in white on the sides and the sponsors on the shooter end. Its intake, from the team's photos: a black smoked
// flap across the intake end with blue rails on its edges and an LED bar along the top, that swings out over the bumper (4946's intake arm,
// restyled). Base: 4946 (central turret over a spindexer); its round clear wall and its tall turret are drawn no more (both stay for physics). ----
{
  const B = '#1e8fd0', W = '#f2f2f2', X = 0.397, Z = 0.416, Y0 = 0.16, Y1 = 0.72;
  const tri = pts => ({ outline: pts, holes: hexHoles(Math.min(...pts.map(p => p[0])), Math.max(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[1])), 0.011, 0.006)
    .filter(h => h.every(([x, y]) => { const [[ax, ay], [bx, by], [cx, cy]] = pts, s1 = (bx - ax) * (y - ay) - (by - ay) * (x - ax), s2 = (cx - bx) * (y - by) - (cy - by) * (x - bx), s3 = (ax - cx) * (y - cy) - (ay - cy) * (x - cx); return (s1 > 0 && s2 > 0 && s3 > 0) || (s1 < 0 && s2 < 0 && s3 < 0); })) });
  const corners = [[[-0.37, 0.17], [-0.2, 0.17], [-0.37, 0.34]], [[0.37, 0.17], [0.37, 0.34], [0.2, 0.17]], [[-0.37, Y1 - 0.02], [-0.37, Y1 - 0.17], [-0.22, Y1 - 0.02]], [[0.37, Y1 - 0.02], [0.22, Y1 - 0.02], [0.37, Y1 - 0.17]]];
  const add = [
    sidePlate(Z, Z + 0.003, [[-X, Y0], [X, Y0], [X, Y1], [-X, Y1]], [], 'smokedDark'), sidePlate(-Z - 0.003, -Z, [[-X, Y0], [X, Y0], [X, Y1], [-X, Y1]], [], 'smokedDark'),
    { part: 'chassis', role: 'look', shape: 'plate', normal: 'x', finish: 'smokedDark', outline: [[Y0, -Z], [Y1, -Z], [Y1, Z], [Y0, Z]], holes: [], z: [X, X + 0.003] },   // the shooter end (the intake end stays open)
    ...[[X, Z], [X, -Z], [-X, Z], [-X, -Z]].map(([x, z]) => box([x, (Y0 + Y1) / 2, z], [0.032, Y1 - Y0, 0.032], 'anodised', B)),              // blue corner posts
    box([0, Y1, Z], [2 * X, 0.028, 0.028], 'anodised', B), box([0, Y1, -Z], [2 * X, 0.028, 0.028], 'anodised', B), box([X, Y1, 0], [0.028, 0.028, 2 * Z], 'anodised', B), box([-X, Y1, 0], [0.028, 0.028, 2 * Z], 'anodised', B),
    box([0, Y0 + 0.01, Z], [2 * X, 0.028, 0.028], 'anodised', B), box([0, Y0 + 0.01, -Z], [2 * X, 0.028, 0.028], 'anodised', B), box([X, Y0 + 0.01, 0], [0.028, 0.028, 2 * Z], 'anodised', B),
    // the big turret ring on top: white, with a clear cover over the back half and a green status light; it turns with the turret
    { part: 'turret', role: 'look', shape: 'plate', normal: 'y', finish: 'hdpe', color: W, outline: circle(0, 0, 0.35, 64), holes: [circle(0, 0, 0.285, 64)], z: [Y1 + 0.004, Y1 + 0.02] },
    { part: 'turret', role: 'look', shape: 'plate', normal: 'y', finish: 'hdpe', color: '#c9ccd1', outline: circle(0, 0, 0.29, 64), holes: [circle(0, 0, 0.255, 64)], z: [Y1 + 0.002, Y1 + 0.014] },
    { part: 'turret', role: 'look', shape: 'plate', normal: 'y', finish: 'clear', outline: Array.from({ length: 25 }, (_, k) => [r4(0.255 * Math.cos(Math.PI * k / 24)), r4(-0.255 * Math.sin(Math.PI * k / 24))]), holes: [], z: [Y1 + 0.012, Y1 + 0.016] },
    box([-0.1, Y1 + 0.024, 0], [0.11, 0.012, 0.03], 'accent', '#29e07a', 'turret'),
    // the intake: a black smoked flap on 4946's intake arm (closing the intake end when stowed), blue rails on its edges, an LED bar on top
    box([-0.372, 0.43, 0], [0.004, 0.33, 0.68], 'smokedDark', null, 'intake_arm'),
    box([-0.37, 0.43, 0.345], [0.028, 0.35, 0.028], 'anodised', B, 'intake_arm'), box([-0.37, 0.43, -0.345], [0.028, 0.35, 0.028], 'anodised', B, 'intake_arm'),
    box([-0.37, 0.603, 0], [0.03, 0.028, 0.66], 'black', null, 'intake_arm'),
    ...Array.from({ length: 12 }, (_, k) => box([-0.386, 0.603, r4(-0.275 + k * 0.05)], [0.004, 0.012, 0.012], 'hdpe', W, 'intake_arm')),
    // Limelights on three top corners
    ...[[X - 0.035, Z - 0.035], [-X + 0.035, Z - 0.035], [X - 0.035, -Z + 0.035]].flatMap(([x, z]) => [box([x, Y1 + 0.045, z], [0.05, 0.05, 0.06], 'hdpe', W), box([x + Math.sign(x) * 0.026, Y1 + 0.045, z], [0.004, 0.026, 0.03], 'black')]),
  ];
  for (const zs of [[Z + 0.003, Z + 0.006], [-Z - 0.006, -Z - 0.003]]) for (const c of corners) { const t = tri(c); add.push(sidePlate(zs[0], zs[1], t.outline, t.holes, 'hdpe', W)); }
  const RJ = 0.058, rjW = DATA.glyphs.ROBOJACKETS.width * RJ;
  add.push(...textZ('ROBOJACKETS', Z + 0.003, Z + 0.006, -rjW / 2, 0.36, RJ, 'hdpe', W), ...textZ('ROBOJACKETS', -Z - 0.006, -Z - 0.003, rjW / 2, 0.36, RJ, 'hdpe', W));
  // the sponsors on the shooter end, in two columns like the robot's
  const XS0 = X + 0.003, XS1 = X + 0.006;
  [['AVONDALE', 0.37, 0.62, 0.04], ['APTIV', 0.37, 0.56, 0.032], ['BAE SYSTEMS', 0.37, 0.505, 0.028], ['WCP', 0.37, 0.45, 0.034], ['MDE', 0.37, 0.395, 0.034], ['SOLIDWORKS', 0.37, 0.34, 0.028],
   ['BOEING', -0.03, 0.625, 0.034], ['RHEINMETALL', -0.03, 0.565, 0.028], ['fabworks', -0.03, 0.505, 0.034], ['CTR', -0.03, 0.45, 0.034], ['onshape', -0.03, 0.395, 0.034]]
    .forEach(([w, zl, y, h]) => add.push(...textX(w, XS0, XS1, zl, y, h, 'hdpe', W)));
  looks[3538] = { ...mi(3538, 'RoboJackets', '2026 robot', 'Auburn Hills, MI', 4946, B),
    fireRate: 11,                                                                                              // 11 balls a second (MOTO MOTO's 15)
    rules: [
      { when: { part: ['chassis', 'hopper'], shape: 'box', finish: 'clear' }, hide: true },                     // MOTO MOTO's round clear wall
      { when: { part: 'turret' }, hide: true },                                                                 // its tall turret (the ring on top replaces it)
      { when: { part: 'chassis', finish: 'aluminium', y: [0.66, 1.5] }, hide: true },                          // and the frame bits that stood above the box
      { when: { part: ['intake_lift_1', 'intake_lift_2'] }, hide: true },                                        // the intake's lift bars that poked out of the top
      { when: { part: 'intake_arm', finish: 'clear' }, set: { finish: 'smokedDark' } },                         // the intake's clear ramp: black smoked, like the flap
      { when: { part: 'intake_arm', finish: 'aluminium' }, set: { finish: 'anodised', color: '#1c1c1e' } },    // and its arm plates black
      { when: { finish: 'accent' }, set: { finish: 'anodised', color: B } },                                     // its red base ring: blue
      { when: { part: 'bumpers' }, hide: true },                                                                // MOTO MOTO's round bumpers (physics keeps them)
    ],
    add: [...add,
      // square bumpers, in the game's bumper cloth (alliance colour; the numbers are placed by the bumper layout)
      { part: 'bumpers', role: 'look', shape: 'box', finish: 'cloth', pos: [0, 0.12, 0.453], size: [0.937, 0.113, 0.07], round: 0.02 },
      { part: 'bumpers', role: 'look', shape: 'box', finish: 'cloth', pos: [0, 0.12, -0.453], size: [0.937, 0.113, 0.07], round: 0.02 },
      { part: 'bumpers', role: 'look', shape: 'box', finish: 'cloth', pos: [0.4345, 0.12, 0], size: [0.068, 0.113, 0.836], round: 0.02 },
      { part: 'bumpers', role: 'look', shape: 'box', finish: 'cloth', pos: [-0.4345, 0.12, 0], size: [0.068, 0.113, 0.836], round: 0.02 },
    ] };
}

// ---- 2767 Stryke Force (Kalamazoo, MI): a large corner turret, raised so its hood at full extension is level with the top of a big tall hopper
// like 2481's, from the team's photo: silver grid walls full height from the frame to 29.1 in on a light aluminium edge frame, black brush
// flaps leaning out along the top edges, in an L around the turret's corner and clear of its whole swing; the yellow sponsor board (stryker,
// CTR, Zoetis, Bronson, metronet, Midwest) and a yellow frame on the side, red bumpers. Base: 2056
// (corner turret); its net and lower side walls are not drawn (both stay for physics), its roof goes up to 2481's height and it holds 100
// (too tall for the trench now, like 2481). ----
{
  const Yl = '#f5c400', TP = [0.133, -0.184];
  // the hopper's footprint: the front (intake) part across the full width, plus the rear corner away from the turret (an L around it)
  // XS, ZS: the step's walls, 0.215 m from the turret's pivot (its swing reaches 0.194 m with the hood up), rails included
  // heights: YB the side panels' foot (on the frame rail), YF the front panel's foot (above the drawer, which slides out under it), YS the step's
  // foot (the turret corner's floor), YT the top
  const XF = -0.314, XS = -0.1, XB = 0.317, ZS = 0.05, Z = 0.38, YB = 0.2, YF = 0.56, YS = 0.37, YT = 0.739, T = 0.004, AL = 0.02;
  // the hopper's walls are silver grid panels (a square mesh, from the team's photo); the step facing the turret is clear
  const grid = (a0, a1, b0, b1, cell, bar) => { const out = [], na = Math.max(1, Math.floor((a1 - a0 - bar) / cell)), nb = Math.max(1, Math.floor((b1 - b0 - bar) / cell)), ca = (a1 - a0 - bar) / na, cb = (b1 - b0 - bar) / nb;
    for (let i = 0; i < na; i++) for (let k = 0; k < nb; k++) { const x = a0 + bar + i * ca, y = b0 + bar + k * cb; out.push([[r4(x), r4(y)], [r4(x + ca - bar), r4(y)], [r4(x + ca - bar), r4(y + cb - bar)], [r4(x), r4(y + cb - bar)]]); } return out; };
  const meshZ = (z, x0, x1, y0, y1, part) => sidePlate(z - T / 2, z + T / 2, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], grid(x0, x1, y0, y1, 0.042, 0.006), 'aluminium', null, part);
  const meshX = (x, z0, z1, y0, y1, part) => ({ part: part || 'chassis', role: 'look', shape: 'plate', normal: 'x', finish: 'aluminium', outline: [[y0, z0], [y1, z0], [y1, z1], [y0, z1]], holes: grid(y0, y1, z0, z1, 0.042, 0.006), z: [r4(x - T / 2), r4(x + T / 2)] });
  const pane = (x0, x1, z0, z1, y0, y1) => box([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], [Math.max(T, x1 - x0), y1 - y0, Math.max(T, z1 - z0)], 'clear');
  const post = (x, z, y0) => box([x, (y0 + YT) / 2, z], [AL, YT - y0, AL], 'aluminium');
  const railX = (x0, x1, z, y, f, c) => box([(x0 + x1) / 2, y, z], [x1 - x0 + AL, AL, AL], f || 'aluminium', c);
  const railZ = (z0, z1, x, y, f, c) => box([x, y, (z0 + z1) / 2], [AL, AL, z1 - z0 + AL], f || 'aluminium', c);
  const XM = (XF + XB) / 2, hop = [
    // the hopper grows with the intake (the team's robot): its front wall rides the intake drawer, and grid side panels on the drawer,
    // just outside the fixed sides, slide out with it to close in the extended part (2056's drawer travels 0.305 m, dipping 15 degrees)
    meshX(XF - 0.004, -Z - 0.012, Z + 0.012, YF, YT, 'intake_slide'),
    meshZ(Z + 0.008, XF, XF + 0.31, YB, YT, 'intake_slide'), meshZ(-Z - 0.008, XF, XS, YB, YT, 'intake_slide'),
    box([XF + 0.155, YT, Z + 0.008], [0.31, AL, AL], 'aluminium', null, 'intake_slide'), box([(XF + XS) / 2, YT, -Z - 0.008], [XS - XF, AL, AL], 'aluminium', null, 'intake_slide'),
    box([XF - 0.004, YT, 0], [AL, AL, 2 * Z + 0.04], 'aluminium', null, 'intake_slide'),
    meshZ(-Z, XF, XS, YB, YT),                       // the turret side, up to the step
    pane(XS, XS, -Z, ZS, YS, YT),                    // the step facing the turret: clear
    pane(XS, XB, ZS, ZS, YS, YT),
    meshX(XB, ZS, Z, YS, YT),                        // the back of the rear corner
    meshZ(Z, XF, XB, YB, YT),                        // the far side, full length
    meshZ(-Z, XS, XB, YB, 0.42),                     // a low panel under the turret's corner, below its swing
    // the frame: posts on the corners and mid-side, a rim on top, rails at the front panel's foot and along the bottom
    post(XF, -Z, YB), post(XF, Z, YB), post(XS, -Z, YB), post(XS, ZS, YS), post(XB, ZS, YS), post(XB, Z, YB), post(XM, Z, YB), post(XF, 0, YF),
    railX(XF, XS, -Z, YT), railZ(-Z, ZS, XS, YT), railX(XS, XB, ZS, YT), railZ(ZS, Z, XB, YT), railX(XF, XB, Z, YT),
    railX(XF, XS, -Z, YF), railX(XF, XB, Z, YF),
    railX(XF, XS, -Z, YB), railX(XF, XB, Z, YB), railX(XS, XB, -Z, 0.42),
  ];
  // black brush flaps along the outer top edges, leaning out (the team's photo): a row of tall panels with small gaps
  const fingers = [], FH = 0.12, FL = 20, lean = Math.sin(FL * Math.PI / 180) * FH / 2, FY = YT + Math.cos(FL * Math.PI / 180) * FH / 2;
  const flapsX = (x0, x1, z, sgn) => { const n = Math.max(1, Math.round((x1 - x0) / 0.2)), w = (x1 - x0) / n; for (let k = 0; k < n; k++) fingers.push({ ...box([r4(x0 + w * (k + 0.5)), r4(FY), r4(z + sgn * lean)], [r4(w - 0.018), FH, 0.006], 'black'), rot: [sgn * FL, 0, 0] }); };
  flapsX(XF, XB, Z, 1); flapsX(XF, XS, -Z, -1);
  { const n = 4, w = 2 * Z / n; for (let k = 0; k < n; k++) fingers.push({ ...box([r4(XF - 0.004 - lean), r4(FY), r4(-Z + w * (k + 0.5))], [0.006, FH, r4(w - 0.018)], 'black', null, 'intake_slide'), rot: [0, 0, FL] }); }   // the front flaps ride the drawer too
  // the yellow sponsor board on the far side, over the hopper's lower part, and a yellow frame beside it near the bumper
  const BZ = Z + 0.008, sponsors = [
    box([0.06, 0.355, BZ], [0.3, 0.3, 0.004], 'hdpe', Yl),
    ...textZ('stryker', BZ + 0.002, BZ + 0.004, -0.075, 0.44, 0.05, 'black'),
    ...textZ('CTR', BZ + 0.002, BZ + 0.004, -0.075, 0.385, 0.032, 'black'), ...textZ('Zoetis', BZ + 0.002, BZ + 0.004, 0.05, 0.385, 0.032, 'black'),
    ...textZ('BRONSON', BZ + 0.002, BZ + 0.004, -0.075, 0.335, 0.03, 'black'),
    ...textZ('metronet', BZ + 0.002, BZ + 0.004, -0.075, 0.285, 0.028, 'black'),
    ...textZ('MIDWEST', BZ + 0.002, BZ + 0.004, -0.075, 0.235, 0.03, 'black'),
    sidePlate(BZ - 0.002, BZ + 0.002, [[0.22, 0.17], [0.32, 0.17], [0.32, 0.3], [0.22, 0.3]], [[[0.235, 0.185], [0.305, 0.185], [0.305, 0.285], [0.235, 0.285]]], 'powder', Yl),
  ];

  // the turret sits up on a short pedestal: lifted 0.097 m, the top of its hood at full extension (0.642 m on 2056 + 0.097) meets the hopper's
  // top (0.739 m) -- measured from the hood's drawn pieces turned to the end of its range
  const DY = 0.097, TB = 0.373, tower = [
    box([TP[0], (YS + TB + DY) / 2, TP[1]], [0.15, TB + DY - YS, 0.15], 'anodised', '#1c1c1e'),                       // the tower the balls ride up
    ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, b]) => box([TP[0] + a * 0.075, (YS + TB + DY) / 2, TP[1] + b * 0.075], [AL, TB + DY - YS, AL], 'aluminium')),
  ];
  looks[2767] = { ...mi(2767, 'Stryke Force', '2026 robot', 'Kalamazoo, MI', 2056, '#c8102e'),
    fireRate: 7,                                                                                               // 7 balls a second
    raise: { parts: ['turret', 'hood', 'shooter_wheel', 'backspin_wheels'], dy: DY, joint: 'turret' },
    rules: [
      { when: { part: 'net' }, hide: true },
      { when: { part: ['turret', 'hood'], finish: 'aluminium' }, set: { finish: 'anodised', color: '#1c1c1e' } },
      { when: { finish: 'accent' }, set: { finish: 'powder', color: Yl } },
      { when: { part: 'chassis', finish: 'hdpe' }, set: { finish: 'black' } },
      { when: { part: 'intake_slide', finish: 'hdpe' }, set: { finish: 'black' } },
      { when: { part: 'chassis', finish: 'clear', absZ: [0.33, 0.42] }, hide: true },                           // 2056's lower side walls: the new panes
    ],
    // the big hopper in play: 2481's roof height (29.1 in) and about its capacity; covers keep balls out of the turret's corner (outside the
    // stepped panes, down to the turret's base); the robot's front body, drawer and far side reach up to the new top
    hopper: { capacity: 100, roof: YT, boardTop: [0.08509, YT], net: { max: 0.80, covers: [{ y: 0.365252, circle: [0.13335, -0.18415, 0.197612] }, { y: 0.365252, x: [0.08509, 0.323088], z: [-0.34671, 0.36449] }, { y: 0.365252, x: [XS, 0.08509], z: [-0.34671, ZS] }] } },
    hullTop: { names: ['body_front', 'drawer', 'side_pz'], top: YT },
    add: [
      cyl([TP[0], 0.385, TP[1]], [0, 1, 0], 0.165, 0.022, 'anodised', '#1c1c1e', 'turret', 48),                  // the big turret: a wide black turntable
      cyl([TP[0], 0.4, TP[1]], [0, 1, 0], 0.168, 0.008, 'powder', Yl, 'turret', 48),                             // with a yellow rim
      box([TP[0] + 0.02, 0.47, TP[1] - 0.1], [0.24, 0.16, 0.006], 'anodised', '#1c1c1e', 'turret'),             // and tall black turret side plates
      box([TP[0] + 0.02, 0.47, TP[1] + 0.1], [0.24, 0.16, 0.006], 'anodised', '#1c1c1e', 'turret'),
      ...hop, ...fingers, ...tower,
      ...sponsors,                                                                                                // the yellow sponsor board
      box([0, 0.17, 0.382], [0.62, 0.025, 0.004], 'powder', Yl), box([0, 0.17, -0.382], [0.62, 0.025, 0.004], 'powder', Yl),
    ] };
}

// ---- 2586 Copper Bots (Calumet, MI), from the team's photo: a low clear-polycarbonate box covered in its sponsors in white (MTU,
// Motorola Solutions, Koppers, GLS, Erico, GSX), silver framing, a black roller at the bottom of the intake end. Base: 2910. The team publishes its CAD (Onshape): upload it in
// the game's Robot CAD panel for the real model. ----
looks[2586] = { ...mi(2586, 'Copper Bots', '2026 robot', 'Calumet, MI', 2910, '#b87333'),
  rules: [
    { when: { part: 'hopper', finish: 'smoked' }, set: { finish: 'clear' } },
    { when: { finish: 'anodised' }, set: { finish: 'aluminium' } },
  ],
  add: [
    // from the team's photo: the clear box carries its sponsors in white, and a black roller runs along the bottom of the intake end
    ...textZ('GLS', 0.3525, 0.3545, -0.3, 0.47, 0.032, 'hdpe', '#ffffff', 'hopper'), ...textZ('KOPPERS', 0.3525, 0.3545, 0.08, 0.47, 0.03, 'hdpe', '#ffffff', 'hopper'),
    ...textZ('MTU', 0.3525, 0.3545, -0.3, 0.37, 0.075, 'hdpe', '#ffffff', 'hopper'), ...textZ('ERICO', 0.3525, 0.3545, 0.08, 0.39, 0.032, 'hdpe', '#ffffff', 'hopper'),
    ...textZ('GSX', 0.3525, 0.3545, 0.08, 0.33, 0.03, 'hdpe', '#ffffff', 'hopper'),
    ...textZ('MOTOROLA SOLUTIONS', 0.3525, 0.3545, -0.3, 0.25, 0.026, 'hdpe', '#ffffff', 'hopper'),
    // the other side carries the family sponsors' names: white lines (the clear box would show the sponsors backwards through it)
    ...[0.13, 0.17, 0.15, 0.19, 0.16, 0.18].map((w, k) => box([r4(0.2 - w / 2), r4(0.5 - k * 0.045), -0.3535], [w, 0.016, 0.002], 'hdpe', '#ffffff', 'hopper')),
    cyl([-0.335, 0.17, 0], [0, 0, 1], 0.022, 0.66, 'black', null, 'intake_arm', 20),
  ] };

// ---- 2337 EngiNERDs "Momentum" (Grand Blanc, MI), from the team's photos: a trench bot with a double turret, red shooter hoods sitting in the
// top of the robot under the net, both turrets turning a full 360 degrees (971's turn 95 each way); black smoked walls with the sponsors in white
// (PREMIER, gm, CYPRESS, molex, MAIN, MAGNA), a low black panel on the shooter end with the nerd face and "The EngiNERDs" (the team's photo of
// that end), red shooter housings lettered v and m, a red net over the top (971's own net, so it only bulges up out of the robot when the hopper
// is full), black corner posts, a black beam across the top lettered MOMENTUM in red
// (out of the turrets' swing), red bumpers. Base: 971 (double turret). Everything but a full net stays under the trench. ----
{
  const R = '#e0243c', W = '#f4f4f4', ZA = 0.3855;
  // the sponsors in white on each side, as on the robot
  const ell = (cx, cy, rx, ry, n) => Array.from({ length: n || 32 }, (_, k) => [r4(cx + rx * Math.cos(2 * Math.PI * k / (n || 32))), r4(cy + ry * Math.sin(2 * Math.PI * k / (n || 32)))]);
  const logos = [
    ...[1, -1].map(sg => sidePlate(sg > 0 ? ZA : -ZA - 0.002, sg > 0 ? ZA + 0.002 : -ZA, [[-0.315, 0.36], [-0.195, 0.36], [-0.195, 0.48], [-0.315, 0.48]], [[[-0.305, 0.37], [-0.205, 0.37], [-0.205, 0.47], [-0.305, 0.47]]], 'hdpe', W)),   // the big gm badge
    ...textZ2('gm', ZA, -0.298, 0.39, 0.05, 'hdpe', W),
    ...textZ2('PREMIER', ZA, -0.175, 0.47, 0.034, 'hdpe', W), ...textZ2('CYPRESS', ZA, -0.175, 0.41, 0.036, 'hdpe', W),
    ...textZ2('molex', ZA, -0.31, 0.29, 0.03, 'hdpe', W), ...textZ2('MAIN', ZA, -0.17, 0.29, 0.03, 'hdpe', W), ...textZ2('MAGNA', ZA, -0.035, 0.29, 0.028, 'hdpe', W),
  ];
  // the shooter end, from the team's photo of it: a low black panel (up to 0.3 m, over the bumper) with the nerd face and "The EngiNERDs" on the
  // left and GRAND BLANC HIGH SCHOOL VARSITY ROBOTICS TEAM in red on the right; above it the end is open, so the two shooters show, each a red
  // housing on its red turret disc, lettered v and m (m v = momentum); black corner posts and a black top rail at this end
  const XE = 0.345, PT = 0.30, F0 = XE + 0.003, F1 = XE + 0.005, xp = (x0, x1, a, b) => ({ part: 'chassis', role: 'look', shape: 'plate', normal: 'x', z: [x0, x1], ...a, ...b });
  const face = [
    // a solid black panel behind the logos (a see-through panel here would hide the logos in front of it in the game's renderer)
    xp(XE - 0.004, XE - 0.001, { finish: 'black' }, { outline: [[0.1, -0.375], [PT, -0.375], [PT, 0.375], [0.1, 0.375]], holes: [] }),
    ...nerdX(F0, F1, 0.342, 0.16, 0.125, 'powder', R),
    // "The EngiNERDs" in white over the face, with a black shadow so it reads over the red
    ...textX('The', F1, F1 + 0.001, 0.2975, 0.2385, 0.024, 'black'), ...textX('EngiNERDs', F1, F1 + 0.001, 0.3025, 0.1875, 0.044, 'black'),
    ...textX('The', F1 + 0.001, F1 + 0.003, 0.30, 0.241, 0.024, 'hdpe', W), ...textX('EngiNERDs', F1 + 0.001, F1 + 0.003, 0.305, 0.19, 0.044, 'hdpe', W),
    xp(F0, F1, { finish: 'powder', color: R }, { outline: circle(0.172, 0.138, 0.016, 20), holes: [circle(0.172, 0.138, 0.011, 20)] }),       // the little red ring logo
    xp(F0, F1, { finish: 'hdpe', color: W }, { outline: [[0.155, 0.1], [0.165, 0.1], [0.165, 0.02], [0.155, 0.02]], holes: [] }),        // a white sticker
    ...[['GRAND BLANC', 0.198], ['HIGH SCHOOL', 0.178], ['VARSITY ROBOTICS TEAM', 0.158]].map(([w, y]) => textX(w, F0, F1, r4(-0.17 + DATA.glyphs[w].width * 0.014 / 2), y, 0.014, 'powder', R)).flat(),
    box([0.334, 0.52, 0], [0.024, 0.024, 0.76], 'black'),                                                       // the black top rail along this end
    xp(XE - 0.004, XE - 0.001, { finish: 'clear' }, { outline: [[PT, -0.375], [0.508, -0.375], [0.508, 0.375], [PT, 0.375]], holes: [] }),   // clear polycarbonate above the panel
  ];
  // the shooter housings: red covers on the turrets (a front face and a top), lettered v (left, seen from this end) and m (right) in black.
  // On the turrets' parts, so they turn with them; given at 971's height (the raise below draws them 0.07 m lower, with the turrets)
  const UP = 0.07, housing = (part, sg, word) => { const z0 = sg > 0 ? 0.118 : -0.301, z1 = sg > 0 ? 0.301 : -0.118, zc = sg * 0.2096, w = DATA.glyphs[word].width * 0.045;
    return [
      { part, role: 'look', shape: 'plate', normal: 'x', finish: 'powder', color: R, outline: [[0.30 + UP, z0], [0.44 + UP, z0], [0.44 + UP, z1], [0.30 + UP, z1]], holes: [], z: [0.279, 0.283] },
      { part, role: 'look', shape: 'plate', normal: 'y', finish: 'powder', color: R, outline: [[z0, 0.15], [z1, 0.15], [z1, 0.283], [z0, 0.283]], holes: [], z: [0.462 + UP, 0.466 + UP] },
      ...textX(word, 0.283, 0.285, r4(zc + w / 2), 0.355 + UP, 0.045, 'black', null, part, 1),
      // the shooter's motor at the foot of the housing, on its inner side, its brass-ringed end out the front (the team's photos)
      cyl([0.275, 0.3 + UP, sg * 0.14], [1, 0, 0], 0.03, 0.07, 'black', null, part, 20), cyl([0.3125, 0.3 + UP, sg * 0.14], [1, 0, 0], 0.026, 0.005, 'brass', null, part, 20),
    ]; };
  const housings = [...housing('turret_b', 1, 'v'), ...housing('turret_a', -1, 'm')];
  // black corner posts (the team's photos from the 2026 State Championship)
  const posts = [[-0.31, 0.38], [-0.31, -0.38], [0.315, 0.38], [0.315, -0.38]].map(([x, z]) => box([x, 0.34, z], [0.022, 0.38, 0.022], 'black'));
  looks[2337] = { ...mi(2337, 'EngiNERDs', 'Momentum', 'Grand Blanc, MI', 971, '#c8102e'),
    fireRate: 9,                                                                                               // 9 balls a second between the two shooters (971's 12)
    hopper: { capacity: 56 },                                                                                  // 60 balls in all: 56 in the hopper and 4 waiting in the shooters' feed (971: 55 + 4)
    turretRange: [-3.2289, 3.2289],                                                                                // a full turn and a bit (like 2056's), both turrets
    net: { color: R },                                                                                             // the red net (the game's own, flat until the hopper is full)
    // a trench bot: the two shooters sit down in the top of the robot, their hoods' top (0.611 m on 971) just under the net (0.543 m), so
    // nothing but a full net comes up past the trench's 0.565 m. Drawn only: their physics stays 971's, which already fits under the trench.
    raise: { parts: ['turret_a', 'turret_b', 'hood_a', 'hood_b', 'flywheel_a', 'flywheel_b'], dy: -0.07, joint: ['turret_a', 'turret_b'], physics: false },
    rules: [
      { when: { part: 'net' }, set: { finish: 'net', color: R } },                                                // the red net: 971's own, flat over the top until the hopper is full
      { when: { finish: 'clear' }, set: { finish: 'smokedDark' } },                                               // black smoked walls
      { when: { part: ['turret_a', 'turret_b', 'hood_a', 'hood_b'], finish: 'aluminium' }, set: { finish: 'powder', color: R } },   // the red shooter housings
      { when: { part: 'chassis', shape: 'plate', finish: 'aluminium' }, set: { finish: 'anodised', color: '#202022' } },
    ],
    add: [
      box([-0.125, 0.512, 0], [0.04, 0.05, 0.72], 'black'),                                                       // the MOMENTUM beam (out of the turrets' swing, under the net), lettered on both faces
      ...textX('MOMENTUM', -0.1485, -0.1455, -0.16, 0.495, 0.036, 'powder', R), ...textX('MOMENTUM', -0.1045, -0.1015, 0.16, 0.495, 0.036, 'powder', R, null, 1),
      ...logos, ...face, ...housings, ...posts,
      box([-0.318, 0.19, 0], [0.012, 0.05, 0.74], 'powder', R),                                                   // red lip along the front bottom
    ] };
}

// ---- 8280 K9.0 Robotics (Detroit, MI), from the team's photo: carbon-fibre side plates with a hex pattern above and slots below, a hopper of
// black carbon hex walls, a big roller of blue wheels with brass hubs at the top
// of the shooter end, a yellow hood, yellow spoked gears at the intake end, purple posts. Base: 9785 (arm intake, hooded drum shooter);
// its pink lattice side plates are replaced by the carbon ones. ----
{
  // the carbon side plates (from the team's photo): hexes on the upper part, solid below with two long slots
  const hexPlate = z => sidePlate(z[0], z[1], [[-0.34, 0.16], [0.36, 0.16], [0.36, 0.55], [-0.34, 0.55]], [...hexHoles(-0.34, 0.36, 0.36, 0.55, 0.028, 0.01),
    [[-0.25, 0.235], [0.25, 0.235], [0.25, 0.25], [-0.25, 0.25]], [[-0.25, 0.29], [0.25, 0.29], [0.25, 0.305], [-0.25, 0.305]]], 'carbon');
  const wheels = []; for (let z = -0.22; z <= 0.2201; z += 0.055) wheels.push(cyl([0.305, 0.457, z], [0, 0, 1], 0.05, 0.032, 'compliant', '#2a5bd7', 'drum', 24));
  const gear = z0 => sidePlate(z0, z0 + 0.004, circle(-0.27, 0.25, 0.075, 28), [0, 1, 2, 3, 4].map(k => insetTri([-0.27, 0.25], [r4(-0.27 + 0.065 * Math.cos(k * 1.2566)), r4(0.25 + 0.065 * Math.sin(k * 1.2566))], [r4(-0.27 + 0.065 * Math.cos((k + 1) * 1.2566)), r4(0.25 + 0.065 * Math.sin((k + 1) * 1.2566))], 0.008)), 'powder', '#f2c200');
  looks[8280] = { ...mi(8280, 'K9.0 Robotics', '2026 robot', 'Detroit, MI', 9785, '#2a5bd7'),
    rules: [
      { when: { part: 'chassis', shape: 'plate', normal: 'z', finish: 'powder', absZ: [0.25, 0.4] }, hide: true },     // 9785's pink lattice side plates
      { when: { part: 'hood', finish: ['powder', 'aluminium'] }, set: { finish: 'powder', color: '#f2c200' } },        // yellow hood
      { when: { part: 'drum' }, set: { finish: 'compliant', color: '#2a5bd7' } },
      { when: { finish: 'powder' }, set: { finish: 'anodised', color: '#1c1c1e' } },                                    // the rest of the pink: dark
      { when: { finish: 'accent' }, set: { finish: 'black' } },
      { when: { part: 'hopper', finish: 'clear' }, hide: true },                                                // 9785's clear hopper: carbon hex walls instead
    ],
    add: [
      hexPlate([0.376, 0.38]), hexPlate([-0.38, -0.376]),
      // the hopper (the team's photo): black carbon walls with a hex pattern, black rims along their tops
      ...[1, -1].map(sg => sidePlate(sg > 0 ? 0.344 : -0.348, sg > 0 ? 0.348 : -0.344, [[-0.353, 0.292], [0.055, 0.292], [0.055, 0.647], [-0.353, 0.647]], hexHoles(-0.353, 0.055, 0.31, 0.647, 0.026, 0.009), 'carbon', null, 'hopper')),
      { part: 'hopper', role: 'look', shape: 'plate', normal: 'x', finish: 'carbon', outline: [[0.292, -0.343], [0.644, -0.343], [0.644, 0.343], [0.292, 0.343]], holes: hexHoles(0.31, 0.644, -0.343, 0.343, 0.026, 0.009), z: [-0.357, -0.353] },
      box([-0.149, 0.652, 0.346], [0.408, 0.012, 0.012], 'anodised', '#1c1c1e', 'hopper'), box([-0.149, 0.652, -0.346], [0.408, 0.012, 0.012], 'anodised', '#1c1c1e', 'hopper'),
      box([-0.355, 0.652, 0], [0.012, 0.012, 0.7], 'anodised', '#1c1c1e', 'hopper'),
      ...wheels,
      cyl([0.305, 0.457, 0.25], [0, 0, 1], 0.036, 0.02, 'brass', null, 'drum'), cyl([0.305, 0.457, -0.25], [0, 0, 1], 0.036, 0.02, 'brass', null, 'drum'),
      box([0.37, 0.35, 0.33], [0.02, 0.36, 0.02], 'accent', '#5b3fd1'), box([0.37, 0.35, -0.33], [0.02, 0.36, 0.02], 'accent', '#5b3fd1'),
      gear(0.381), gear(-0.385),
      ...[0.383, -0.383].flatMap(z => [cyl([-0.2, 0.33, z], [0, 0, 1], 0.014, 0.006, 'powder', '#f2c200'), cyl([-0.2, 0.2, z], [0, 0, 1], 0.014, 0.006, 'powder', '#f2c200')]),   // yellow knobs
      ...[0.38, 0.32, 0.26].map(y => cyl([0.33, y, 0], [0, 0, 1], 0.022, 0.6, 'black', null, 'chassis', 18)),     // black rollers down the shooter end
      box([0.345, 0.2, 0], [0.03, 0.04, 0.09], 'black'), cyl([0.362, 0.2, 0.02], [1, 0, 0], 0.01, 0.006, 'steel'),   // the Limelight
    ] };
}

// ---- 7197 Mountie Megabots (Jackson, MI), "McFly", from the team's photo: a compact dark smoked box with a white DeLorean outline on its sides, a row of green compliant intake wheels at the bottom front, black
// bumpers. Base: 7769 (compact box; its team-coloured panels take this robot's dark primary colour). ----
{
  const wheels = []; for (let z = -0.27; z <= 0.2701; z += 0.06) wheels.push(cyl([-0.265, 0.233, z], [0, 0, 1], 0.045, 0.03, 'compliant', '#45d14a', 'intake_roller', 20));
  const slot = [...Array.from({ length: 9 }, (_, i) => [r4(-0.14 + 0.025 * Math.cos(Math.PI / 2 + i * Math.PI / 8)), r4(0.0 + 0.025 * Math.sin(Math.PI / 2 + i * Math.PI / 8))]), ...Array.from({ length: 9 }, (_, i) => [r4(0.14 + 0.025 * Math.cos(-Math.PI / 2 + i * Math.PI / 8)), r4(0.0 + 0.025 * Math.sin(-Math.PI / 2 + i * Math.PI / 8))])];
  const top = { part: 'chassis', role: 'look', shape: 'plate', normal: 'y', finish: 'aluminium', outline: [[-0.3, -0.2], [0.3, -0.2], [0.3, 0.2], [-0.3, 0.2]].map(([z, x]) => [z, r4(x + 0.12)]), holes: [slot.map(([z, x]) => [z, r4(x + 0.12)])], z: [0.6, 0.606] };   // top plate with the handle slot
  // the white DeLorean outline on each side plate (the team's "McFly" robot, from its photo): body, windows, door line and wheels
  const car = [], X0 = -0.27, L = 0.42, Y0 = 0.17, H = 0.19, P = ([u, v]) => [r4(X0 + u * L), r4(Y0 + v * H)];
  const body = [[0, 0.14], [0.02, 0.42], [0.3, 0.53], [0.45, 0.95], [0.7, 0.98], [0.96, 0.63], [1, 0.6], [1, 0.14], [0.9, 0.14]], gap = [[0.7, 0.14], [0.31, 0.14]], gap2 = [[0.11, 0.14], [0, 0.14]];
  for (const z of [0.356, -0.356]) {
    const seg = (a, b) => { const [x0, y0] = P(a), [x1, y1] = P(b); car.push(stroke(x0, y0, x1, y1, z, 0.007, 'hdpe', '#f4f4f4')); };
    for (let i = 0; i + 1 < body.length; i++) seg(body[i], body[i + 1]); seg(gap[0], gap[1]); seg(gap2[0], gap2[1]);
    seg([0.33, 0.55], [0.46, 0.88]); seg([0.46, 0.88], [0.68, 0.9]); seg([0.68, 0.9], [0.86, 0.64]); seg([0.33, 0.55], [0.86, 0.6]); seg([0.6, 0.58], [0.58, 0.2]);   // windows, door
    for (const u of [0.21, 0.8]) { const [cx, cy] = P([u, 0.14]); car.push(sidePlate(z > 0 ? z : z - 0.002, z > 0 ? z + 0.002 : z, circle(cx, cy, 0.04, 24), [circle(cx, cy, 0.031, 24)], 'hdpe', '#f4f4f4')); }   // wheels
  }
  looks[7197] = { ...mi(7197, 'Mountie Megabots', '2026 robot', 'Jackson, MI', 7769, '#2a2a2e'), vanityCloth: '#151515', rules: [], add: [...wheels, top, ...car] };
}

// ---- 4327 Q Branch (Battle Creek, MI), from the team's photo: black front panels, a net over the hopper, grey rollers, a pair of googly
// eyes with pink glitter eyelids and angry eyebrows on the front, pink X's, a tall black sign of white text on the side. Base: 7558 (net, black panels). ----
{
  const eyes = [];
  for (const z of [-0.12, 0.12]) eyes.push(
    endDisc(0.36, 0.364, 0.3, z, 0.07, 'powder', '#ff2fa0'),
    endDisc(0.364, 0.367, 0.3, z, 0.053, 'hdpe', '#ffffff'),
    endDisc(0.367, 0.37, 0.288, z - Math.sign(z) * 0.012, 0.025, 'black'));
  const fins = [-0.25, -0.15, -0.05, 0.05, 0.15, 0.25].map(z => box([0.352, 0.47, z], [0.004, 0.11, 0.035], 'black'));
  const xs = [0.357, -0.357].flatMap(z => [45, -45].map(a => ({ part: 'chassis', role: 'look', shape: 'box', finish: 'powder', color: '#ff2fa0', pos: [0.25, 0.32, z], size: [0.09, 0.018, 0.004], rot: [0, 0, a] })));
  // from the team's photo: pink glitter eyelids over the top of each eye, angry black eyebrows, and a tall black sign of white text lines on the side
  const lids = [], brows = [];
  for (const z of [-0.12, 0.12]) {
    const arc = []; for (let k = 0; k <= 16; k++) { const f = 0.15 + (Math.PI - 0.3) * k / 16; arc.push([r4(0.3 + 0.072 * Math.sin(f)), r4(z + 0.072 * Math.cos(f))]); }
    lids.push({ part: 'chassis', role: 'look', shape: 'plate', normal: 'x', finish: 'powder', color: '#ff4fb4', outline: arc, holes: [], z: [0.3705, 0.3725] });
    brows.push({ ...box([0.374, 0.372, r4(z * 1.04)], [0.004, 0.018, 0.12], 'black'), rot: [z > 0 ? -22 : 22, 0, 0] });   // over the lids, where they show
  }
  const sign = [sidePlate(0.349, 0.352, [[0.08, 0.18], [0.35, 0.18], [0.35, 0.64], [0.08, 0.64]], [], 'black'),
    ...[0.2, 0.15, 0.22, 0.12, 0.18, 0.2, 0.14, 0.21, 0.16].map((w, k) => box([r4(0.11 + w / 2), r4(0.6 - k * 0.04), 0.3528], [w, 0.014, 0.001], 'hdpe', '#f4f4f4')),
    sidePlate(0.3522, 0.3532, circle(0.3, 0.23, 0.025, 20), [], 'hdpe', '#2a7fd0')];
  // 7558's "ALT F4" is cut into the black side panels and the smoked end panel of its sliding hopper: plain panels instead
  const plain = [
    sidePlate(0.318, 0.33, [[-0.34, 0.152], [0.25, 0.152], [0.25, 0.308], [-0.34, 0.308]], [], 'black', null, 'slide'),
    sidePlate(-0.33, -0.318, [[-0.34, 0.152], [0.25, 0.152], [0.25, 0.308], [-0.34, 0.308]], [], 'black', null, 'slide'),
    { part: 'slide', role: 'look', shape: 'plate', normal: 'x', finish: 'black', outline: [[0.229, -0.34], [0.517, -0.34], [0.517, 0.34], [0.229, 0.34]], holes: [], z: [-0.343, -0.34] },
  ];
  // pink hardware (the team's photo): bolts along the side plates' edges, pink hubs on the white rollers
  const P = '#ff4fb4', bolts = [];
  for (const z of [0.32, -0.32]) for (let x = 0.0; x <= 0.331; x += 0.0475) bolts.push(cyl([r4(x), 0.47, z], [0, 0, 1], 0.007, 0.006, 'powder', P), cyl([r4(x), 0.065, z], [0, 0, 1], 0.007, 0.006, 'powder', P));
  for (const z of [0.29, -0.29]) bolts.push(cyl([0.07, 0.42, z], [0, 0, 1], 0.022, 0.012, 'powder', P), cyl([0.2, 0.42, z], [0, 0, 1], 0.022, 0.012, 'powder', P));
  looks[4327] = { ...mi(4327, 'Q Branch', '2026 robot', 'Battle Creek, MI', 7558, '#1f3fa8'),
    rules: [
      { when: { part: 'slide', shape: 'plate', finish: 'black' }, hide: true },                                 // the side panels lettered ALT F4
      { when: { part: 'slide', shape: 'plate', normal: 'x', finish: 'smokedDark' }, hide: true },               // and the end panel
    ],
    add: [...eyes, ...lids, ...brows, ...fins, ...xs, ...sign, ...plain, ...bolts] };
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
