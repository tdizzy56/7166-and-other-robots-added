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
    return { on: !!c.on, mine: Array.isArray(c.mine) ? c.mine.slice() : [], theirs: Array.isArray(c.theirs) ? c.theirs.slice() : [], pos: pos, diff: diff };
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

  // where the bots start: a custom spot when one is set, otherwise the same-alliance ones beside you (alternating sides)
  // and the opposing ones on the mirrored side of the field
  var starts = function (alliance, start) {
    var s = start || { fx: 1.5, fy: Y / 2, headingDeg: alliance === 'blue' ? 0 : 180 }, out = [], used = [s.fy];
    var spot = function (base, k) { var step = 1.7, sgn = k % 2 ? -1 : 1, y = base + sgn * step * Math.ceil((k + 1) / 2); y = Math.max(0.95, Math.min(Y - 0.95, y)); while (used.some(function (u) { return Math.abs(u - y) < 1.2; })) y = y > Y / 2 ? y - 1.3 : y + 1.3; used.push(y); return y; };
    cfg.mine.forEach(function (team, k) { var p = custom(team); out.push({ team: team, alliance: alliance, start: p ? toFrame(p, alliance) : { fx: s.fx, fy: spot(s.fy, k), headingDeg: s.headingDeg } }); });
    var other = alliance === 'blue' ? 'red' : 'blue', mf = F - s.fx, mh = ((s.headingDeg + 180 + 540) % 360) - 180; used = [];
    cfg.theirs.forEach(function (team, k) { var p = custom(team); out.push({ team: team, alliance: other, start: p ? toFrame(p, alliance) : { fx: mf, fy: spot(Y - s.fy, k), headingDeg: mh } }); });
    return out;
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
    setDriver: function (d) { driver = d; }, starts: starts, toFrame: toFrame, toCanon: toCanon, F: F, Y: Y,
    difficulty: difficulty, DIFFS: DIFFS, inputs: function () { return inputs; }
  };
})();
