// Bots in singleplayer (page side, MAIN world; bundled into guard.js after nix-guard.js).
//  - config: which teams are bots on your alliance and on the opposing alliance (localStorage "nixBots": {on, mine:[teams], theirs:[teams]})
//  - the game's physics worker is told about them: our Worker wrapper (nix-guard.js) calls __nixBotsHook(worker), which adds
//    `nixBots` [{team, alliance, start}] to the worker's prepare/create messages and `nixBotIn` {robotId: input} to its input messages.
//    The patches in tools/mod-build.js ("bots in singleplayer") add those robots to the match and feed their inputs to the engine.
//  - the runtime below computes each bot's input every frame from the game's view (window.__nixGame.view).
(function () {
  'use strict';
  if (window.__nixBots) return;
  var F = 16.540988, Y = 8.069326, KEY = 'nixBots', DEF = { on: false, mine: [], theirs: [], pos: {}, diff: {} };
  var num = function (v) { return typeof v === 'number' && isFinite(v); };
  var DIFFS = { rookie: 1, amateur: 1, pro: 1, max: 1 };
  // `pos` stores custom starts in the field's canonical (blue-side) frame, keyed by team number: {fx, fy, headingDeg}.
  // `diff` stores a per-bot difficulty (one of DIFFS); a missing entry means 'max'.
  var norm = function (c) {
    c = c || {}; var pos = {}, diff = {};
    if (c.pos) for (var k in c.pos) { var p = c.pos[k]; if (p && num(p.fx) && num(p.fy) && num(p.headingDeg)) pos[k] = { fx: p.fx, fy: p.fy, headingDeg: p.headingDeg }; }
    if (c.diff) for (var d in c.diff) if (DIFFS[c.diff[d]]) diff[d] = c.diff[d];
    return { on: !!c.on, mine: Array.isArray(c.mine) ? c.mine.slice(0, 2) : [], theirs: Array.isArray(c.theirs) ? c.theirs.slice(0, 3) : [], pos: pos, diff: diff };
  };
  var load = function () { try { return norm(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch (e) { return norm(null); } };
  var cfg = load();
  var save = function () { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) { } };
  var count = function () { return cfg.on ? cfg.mine.length + cfg.theirs.length : 0; };
  var modsOff = function () { try { return localStorage.getItem('nixModsOff') === '1'; } catch (e) { return false; } };
  var difficulty = function (team) { var d = cfg.diff && cfg.diff[team]; return d && DIFFS[d] ? d : 'max'; };

  var custom = function (team) { var p = cfg.pos && cfg.pos[team]; return p && num(p.fx) && num(p.fy) && num(p.headingDeg) ? p : null; };
  // the setup map (and `pos`) use the blue-side frame; the match message uses the player's own alliance frame
  var toFrame = function (p, alliance) { return alliance === 'blue' ? { fx: p.fx, fy: p.fy, headingDeg: p.headingDeg } : { fx: F - p.fx, fy: Y - p.fy, headingDeg: p.headingDeg + 180 }; };
  var toCanon = function (p, alliance) { return toFrame(p, alliance); };

  // ---- legal, collision-free start poses ----
  // Poses here are CANONICAL (blue side on the left, like the setup map). fit() runs the game's own start-pose clamp (window.__nixFit, exposed by
  // tools/mod-build.js: bumper footprint at the robot's heading, walls, hub, trench posts, bump, and the trench-clearance/height check for that
  // robot's spec) and then pushes the robot out of every other robot's footprint (oriented-rectangle test), so no robot starts inside another.
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var specOf = function (team) { var r = window.__nixRoster; if (!r || team == null) return null; for (var i = 0; i < r.length; i++) if (r[i] && r[i].number === team) return r[i]; return null; };
  var footprint = function (team) { var s = specOf(team), b = s && s.bumper; return { l: b && num(b.length) ? b.length : 0.95, w: b && num(b.width) ? b.width : 0.95 }; };
  var obb = function (team, p) {
    var f = footprint(team), a = p.headingDeg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), hl = f.l / 2, hw = f.w / 2;
    return { cx: p.fx, cy: p.fy, ux: c, uy: s, vx: -s, vy: c, hl: hl, hw: hw };
  };
  var proj = function (b, ax, ay) {   // projection interval of a box on an axis
    var r = b.hl * Math.abs(b.ux * ax + b.uy * ay) + b.hw * Math.abs(b.vx * ax + b.vy * ay), c = b.cx * ax + b.cy * ay; return [c - r, c + r];
  };
  var sat = function (a, b, margin) {   // minimum translation that moves box a out of box b, or null when they do not overlap
    var axes = [[a.ux, a.uy], [a.vx, a.vy], [b.ux, b.uy], [b.vx, b.vy]], best = Infinity, mx = 0, my = 0;
    for (var i = 0; i < 4; i++) {
      var ax = axes[i][0], ay = axes[i][1], pa = proj(a, ax, ay), pb = proj(b, ax, ay), ov = Math.min(pa[1], pb[1]) - Math.max(pa[0], pb[0]) + margin;
      if (ov <= 0) return null;
      if (ov < best) { best = ov; var dir = (a.cx - b.cx) * ax + (a.cy - b.cy) * ay >= 0 ? 1 : -1; mx = ax * dir * ov; my = ay * dir * ov; }
    }
    return { x: mx, y: my };
  };
  var MARGIN = 0.04;
  var hits = function (team, p, others) { var a = obb(team, p); for (var i = 0; i < others.length; i++) { var m = sat(a, obb(others[i].team, others[i]), MARGIN); if (m) return m; } return null; };
  var rules = function (team, alliance, p) {   // the game's own clamp (field pose in, field pose out)
    var g = window.__nixFit, sp = specOf(team);
    if (!g || !sp) return { fx: clamp(p.fx, 0.5, F - 0.5), fy: clamp(p.fy, 0.5, Y - 0.5), headingDeg: p.headingDeg };
    try { var r = g.clamp(alliance, sp, p); return { fx: r.fx, fy: r.fy, headingDeg: r.headingDeg }; }   // takes and returns field (canonical) poses and mirrors red internally
    catch (e) { return p; }
  };
  var legal = function (team, alliance, p, others) { var q = rules(team, alliance, p); return Math.abs(q.fx - p.fx) < 0.005 && Math.abs(q.fy - p.fy) < 0.005 && !hits(team, q, others); };
  // `others` are {team, fx, fy, headingDeg} (canonical) of every robot already on the field, the player included
  var fit = function (team, alliance, p0, others) {
    var p = { fx: p0.fx, fy: p0.fy, headingDeg: p0.headingDeg }, i, m;
    for (i = 0; i < 16; i++) {
      p = rules(team, alliance, p); m = hits(team, p, others);
      if (!m) return p;
      p = { fx: p.fx + m.x * 1.02, fy: p.fy + m.y * 1.02, headingDeg: p.headingDeg };
    }
    // pushing back and forth between a wall and a robot: search outward from the wanted spot for the nearest legal one
    var want = rules(team, alliance, p0);
    for (var d = 0.1; d <= 4; d += 0.1) for (var k = 0; k < 8; k++) {
      var a = k * Math.PI / 4, q = { fx: want.fx + Math.cos(a) * d, fy: want.fy + Math.sin(a) * d, headingDeg: want.headingDeg };
      if (legal(team, alliance, q, others)) return q;
    }
    return rules(team, alliance, p);
  };

  // where the bots start: a custom spot when one is set, otherwise the same-alliance ones beside you (alternating sides)
  // and the opposing ones on the mirrored side of the field. Every automatic spot is made legal and free of other robots.
  var starts = function (alliance, start) {
    var s = start || { fx: 1.5, fy: Y / 2, headingDeg: alliance === 'blue' ? 0 : 180 }, used = [s.fy], other = alliance === 'blue' ? 'red' : 'blue';
    var spot = function (base, k) { var step = 1.7, sgn = k % 2 ? -1 : 1, y = base + sgn * step * Math.ceil((k + 1) / 2); y = Math.max(0.95, Math.min(Y - 0.95, y)); while (used.some(function (u) { return Math.abs(u - y) < 1.2; })) y = y > Y / 2 ? y - 1.3 : y + 1.3; used.push(y); return y; };
    var pc = toCanon(s, alliance), placed = [{ team: null, fx: pc.fx, fy: pc.fy, headingDeg: pc.headingDeg }];
    var want = [];   // {team, alliance, canonical wanted pose, custom}
    cfg.mine.forEach(function (team, k) { var c = custom(team); want.push({ team: team, alliance: alliance, c: !!c, p: c || toCanon({ fx: s.fx, fy: spot(s.fy, k), headingDeg: s.headingDeg }, alliance) }); });
    var mf = F - s.fx, mh = ((s.headingDeg + 180 + 540) % 360) - 180; used = [];
    cfg.theirs.forEach(function (team, k) { var c = custom(team); want.push({ team: team, alliance: other, c: !!c, p: c || toCanon({ fx: mf, fy: spot(Y - s.fy, k), headingDeg: mh }, alliance) }); });
    var res = {};
    want.forEach(function (w) { if (w.c) { res[w.team] = w.p; placed.push({ team: w.team, fx: w.p.fx, fy: w.p.fy, headingDeg: w.p.headingDeg }); } });   // spots you placed are taken as they are (the picker already made them legal)
    want.forEach(function (w) { if (!w.c) { var q = fit(w.team, w.alliance, w.p, placed); res[w.team] = q; placed.push({ team: w.team, fx: q.fx, fy: q.fy, headingDeg: q.headingDeg }); } });
    return want.map(function (w) { return { team: w.team, alliance: w.alliance, start: toFrame(res[w.team], alliance) }; });
  };

  var inputs = null;           // {robotId: input} for the bots, refreshed every frame
  window.__nixBotsHook = function (w) {
    var pm = w.postMessage;
    w.postMessage = function (m, t) {
      try {
        if (m && !modsOff() && count() > 0) {
          if (m.t === 'prepare' || m.t === 'create') { m.nixBots = starts(m.alliance, m.start); window.__nixActive = true; }
          else if (m.t === 'input' && inputs) m.nixBotIn = inputs;
        }
      } catch (e) { }
      return pm.call(w, m, t);
    };
  };

  // ---- runtime ----
  var driver = null;           // set by the AI host (ext-bots-ai.js); until then a bot just sits
  var tick = function () {
    requestAnimationFrame(tick);
    try {
      var g = window.__nixGame, v = g && g.view;
      if (!v || !v.robots || !count() || modsOff()) { inputs = null; return; }
      var out = {}, any = false;
      for (var i = 0; i < v.robots.length; i++) { var r = v.robots[i]; if (r.id === (g.localId || 0) || r.local) continue; out[r.id] = driver ? driver(v, r, g) : { x: 0, y: 0, turn: 0 }; any = true; }
      inputs = any ? out : null;
    } catch (e) { try { (window.__nixMods.errors || []).push('bots: ' + String(e && e.message || e)); } catch (x) { } }
  };
  requestAnimationFrame(tick);

  window.__nixBots = {
    cfg: function () { return cfg; }, set: function (c) { cfg = norm(c); save(); }, save: save, count: count,
    setDriver: function (d) { driver = d; }, starts: starts, fit: fit, footprint: footprint, specOf: specOf, toFrame: toFrame, toCanon: toCanon, F: F, Y: Y,
    difficulty: difficulty, DIFFS: DIFFS, inputs: function () { return inputs; }
  };
})();
