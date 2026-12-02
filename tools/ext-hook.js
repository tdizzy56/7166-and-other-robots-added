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
    var out = src, any = false;
    R.sets.forEach(function (s) {
      if (Object.keys(s.done).length === s.edits.length) return;
      var res = AP.applyAll(out, s.edits, s.done); if (!res) return;
      res.found.forEach(function (k) { s.done[k] = 1; }); s.modes = s.modes.concat(res.modes); out = res.out; any = true;
      if (Object.keys(s.done).length === s.edits.length) { S.chunks[s.label] = 'patched' + (s.modes.indexOf('fuzzy') >= 0 ? ' (by shape)' : ''); report(); }
    });
    if (!any) return fn;
    try { return (0, eval)('(' + out + ')\n//# sourceURL=nix-patched-module'); } catch (e) { S.errors.push('a patched module did not compile: ' + String(e && e.message || e)); return fn; }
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
})();
