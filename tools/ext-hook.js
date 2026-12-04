// Auto-patch hook: wraps the game's module loader (globalThis.TURBOPACK) and patches each module's code as it registers.
// Runs in the page (inside guard.js) and in the game's physics worker (started by the Worker wrapper in nix-guard.js).
// Needs __nixAutoPatch (tools/ext-autopatch.js) and __nixBundled (the bundled rules) in scope.
(function () {
  'use strict';
  var G = typeof globalThis !== 'undefined' ? globalThis : self;
  if (G.__nixHook) return; G.__nixHook = 1;
  var AP = G.__nixAutoPatch || (typeof __nixAutoPatch !== 'undefined' ? __nixAutoPatch : null);
  var S = G.__nixMods = G.__nixMods || { chunks: {}, models: {}, errors: [] };
  var bundled = G.__nixRules || (typeof __nixBundled !== 'undefined' ? __nixBundled : null);
  var VER = (bundled && bundled.ext) || '0';
  var cmp = function (a, b) { a = String(a).split('.').map(Number); b = String(b).split('.').map(Number); for (var i = 0; i < 3; i++) { if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) - (b[i] || 0); } return 0; };
  var off = false; try { off = typeof localStorage !== 'undefined' && localStorage.getItem('nixModsOff') === '1'; } catch (e) { }
  if (G.__nixRulesOff) off = true;
  if (off) { S.rules = 'off (mod menu)'; G.__nixRulesOff = 1; return; }
  // crash-loop breaker: when patching has gone wrong on 3 page loads within 10 minutes, mods pause themselves (the game then runs unmodified) until the oldest failure is 10 minutes old
  var BK = 'nixBreaker', WINDOW = 600000, LIMIT = 3, paused = false;
  var bkRead = function () { try { var a = JSON.parse(localStorage.getItem(BK) || '[]'); return Array.isArray(a) ? a.filter(function (t) { return Date.now() - t < WINDOW; }) : []; } catch (e) { return []; } };
  var bkWrite = function (a) { try { if (a.length) localStorage.setItem(BK, JSON.stringify(a)); else localStorage.removeItem(BK); } catch (e) { } };
  if (typeof document !== 'undefined') {
    var fails = bkRead();
    if (fails.length >= LIMIT) { S.rules = 'paused: patching failed ' + fails.length + ' times in 10 minutes, the game runs unmodified for now (reload in ' + Math.ceil((WINDOW - (Date.now() - fails[0])) / 60000) + ' min to retry)'; S.paused = true; G.__nixRulesOff = 1; return; }
  }
  // the physics worker and the page each patch the chunks they load: the worker reports its parts to the page so the status pill sees all of them
  var bc = null; try { bc = new BroadcastChannel('nix-mods'); } catch (e) { }
  var inWorker = typeof document === 'undefined';
  if (bc && !inWorker) bc.onmessage = function (e) { try { Object.keys(e.data.chunks || {}).forEach(function (k) { S.chunks[k] = e.data.chunks[k]; }); } catch (x) { } };
  var report = function () { try { if (bc && inWorker) bc.postMessage({ chunks: S.chunks }); } catch (e) { } };
  var rules = null;
  var pick = function () {
    if (rules) return rules;
    var r = bundled, src = G.__nixRulesSrc || 'bundled';
    try { var a = typeof document !== 'undefined' && document.documentElement && document.documentElement.getAttribute('data-nix-patches'); if (a) { var q = JSON.parse(a); if (q && q.format === 1 && Array.isArray(q.sets) && bundled && q.shell === bundled.shell && (q.rev || 0) >= (bundled.rev || 0)) { r = q; src = 'published'; } } } catch (e) { }
    rules = r; G.__nixRulesPicked = r; G.__nixRulesSrc = src;
    if (r) { S.rules = src + ' (rev ' + new Date(r.rev || 0).toISOString().slice(0, 16).replace('T', ' ') + ', game build ' + String(r.build).slice(0, 8) + ')'; S.expected = r.sets.map(function (s) { return s.label; }); S.feat = {}; r.sets.forEach(function (s) { S.feat[s.label] = s.feat || []; }); S.engineOptional = r.engineOptional || []; r.sets.forEach(function (s) { s.done = {}; s.modes = []; }); }
    return r;
  };
  G.__nixPickRules = pick;
  var patchFn = function (fn) {
    var R = pick(); if (!R || !AP) return fn;
    var src; try { src = Function.prototype.toString.call(fn); } catch (e) { return fn; }
    var compile = function (code) { try { return (0, eval)('(' + code + ')\n//# sourceURL=nix-patched-module'); } catch (e) { compile.err = String(e && e.message || e); return null; } };
    // stage every feature's edits for this module without touching the shared state, so nothing is recorded until the result is known to compile
    var stage = function (sets) {
      var out = src, steps = [];
      sets.forEach(function (s) {
        if (s.failed || Object.keys(s.done).length === s.edits.length) return;
        var res = AP.applyAll(out, s.edits, s.done); if (!res) return;
        out = res.out; steps.push({ s: s, res: res });
      });
      return { out: out, steps: steps };
    };
    var commit = function (steps) {
      steps.forEach(function (st) {
        var s = st.s; st.res.found.forEach(function (k) { s.done[k] = 1; }); s.modes = s.modes.concat(st.res.modes);
        if (Object.keys(s.done).length === s.edits.length) { S.chunks[s.label] = 'patched' + (s.modes.indexOf('fuzzy') >= 0 ? ' (by shape)' : ''); report(); }
      });
    };
    var all = stage(R.sets); if (!all.steps.length) return fn;
    var f = compile(all.out); if (f) { commit(all.steps); return f; }
    // something did not compile: add the features one at a time, keep the ones that compile, and switch off the one that breaks (for the whole game, so it is never half applied)
    var keep = [], cur = src, firstErr = compile.err;
    all.steps.forEach(function (st) {
      var res = AP.applyAll(cur, st.s.edits, st.s.done), cand = res && compile(res.out);
      if (cand) { cur = res.out; keep.push({ s: st.s, res: res }); }
      else { st.s.failed = 1; S.errors.push(st.s.label + ' was switched off: its patch did not compile here (' + String(compile.err || firstErr).slice(0, 120) + ')'); report(); }
    });
    if (!keep.length) return fn;
    var g = compile(cur); if (!g) { keep.forEach(function (k) { k.s.failed = 1; }); S.errors.push('a patched module did not compile: ' + String(compile.err || firstErr)); return fn; }
    commit(keep); return g;
  };
  var fix = function (chunk) { if (Array.isArray(chunk)) for (var i = 0; i < chunk.length; i++) if (typeof chunk[i] === 'function') chunk[i] = patchFn(chunk[i]); return chunk; };
  var wrap = function (v) {
    if (!v || v.__nixWrapped) return v;
    if (Array.isArray(v)) v.forEach(fix);
    var op = v.push; if (typeof op !== 'function') return v;
    try { Object.defineProperty(v, 'push', { configurable: true, writable: true, value: function () { for (var i = 0; i < arguments.length; i++) fix(arguments[i]); return op.apply(this, arguments); } }); Object.defineProperty(v, '__nixWrapped', { value: 1 }); } catch (e) { }
    return v;
  };
  var cur = wrap(G.TURBOPACK || []);
  try { Object.defineProperty(G, 'TURBOPACK', { configurable: true, get: function () { return cur; }, set: function (v) { cur = wrap(v); } }); } catch (e) { S.errors.push('could not hook the module loader'); }
  // after 15 s the page counts this load as good or bad for the breaker (the physics worker has no storage, so only the page does this)
  if (!inWorker) setTimeout(function () {
    try {
      // only real patch errors count: a feature that simply has not loaded yet (the match engine loads when a match starts) is normal on the landing page
      var bad = S.errors.length > 0, a = bkRead();
      if (bad) { a.push(Date.now()); bkWrite(a); } else if (a.length) bkWrite([]);
    } catch (e) { }
  }, 15000);
})();
