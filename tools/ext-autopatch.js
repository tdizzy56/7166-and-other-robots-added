// Patch engine shared by the build (node, to make and verify the edits) and the extension (inlined into guard.js).
// An edit is { f: exact text to find, r: replacement, rx: regex source of f with the short minified names turned into
// capture groups, rt: r with those names replaced by \u0001N\u0001 placeholders, key: a literal piece of f to pre-filter on }.
// Exact text is tried first; when the game has been rebuilt and its minifier renamed variables, the regex finds the same
// spot and the replacement uses the new names.
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.__nixAutoPatch = f(); })(this, function () {
  var KW = {}; 'do if in of for let new try var case else enum eval null this true void with await break catch class const false super throw while yield delete export import return static switch typeof default extends finally continue debugger function arguments instanceof undefined NaN Infinity'.split(' ').forEach(function (k) { KW[k] = 1; });
  function tokens(s) {
    var out = [], i = 0, n = s.length;
    while (i < n) {
      var ch = s[i];
      if (ch === '"' || ch === "'" || ch === '`') { var j = i + 1; while (j < n && s[j] !== ch) { if (s[j] === '\\') j++; j++; } out.push({ t: 's', v: s.slice(i, j + 1) }); i = j + 1; continue; }
      if (/[A-Za-z_$]/.test(ch)) { var k = i + 1; while (k < n && /[\w$]/.test(s[k])) k++; out.push({ t: 'id', v: s.slice(i, k), prop: s[i - 1] === '.' }); i = k; continue; }
      if (/[0-9]/.test(ch)) { var d = i + 1; while (d < n && /[\w.]/.test(s[d])) d++; out.push({ t: 'o', v: s.slice(i, d) }); i = d; continue; }
      out.push({ t: 'o', v: ch }); i++;
    }
    return out;
  }
  var esc = function (s) { return s.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&'); };
  var wild = function (tk) { return tk.t === 'id' && !tk.prop && tk.v.length <= 2 && !KW[tk.v]; };
  // names the inserted code declares itself (left alone when mapping renamed game names into it)
  function declared(code) {
    var d = {}, m, re;
    var add = function (list) { var depth = 0, cur = ''; for (var i = 0; i < list.length; i++) { var c = list[i]; if ('([{'.indexOf(c) >= 0) depth++; else if (')]}'.indexOf(c) >= 0) depth--; if (c === ',' && depth === 0) { take(cur); cur = ''; } else cur += c; } take(cur); };
    var take = function (p) { var q = /^\s*([A-Za-z_$][\w$]*)/.exec(p); if (q) d[q[1]] = 1; };
    re = /\b(?:let|const|var)\s+([^;]*)/g; while ((m = re.exec(code))) add(m[1]);
    re = /function\s*[\w$]*\s*\(([^)]*)\)/g; while ((m = re.exec(code))) add(m[1]);
    re = /\(([^()]*)\)\s*=>/g; while ((m = re.exec(code))) add(m[1]);
    re = /([A-Za-z_$][\w$]*)\s*=>/g; while ((m = re.exec(code))) d[m[1]] = 1;
    re = /catch\s*\(\s*([\w$]+)/g; while ((m = re.exec(code))) d[m[1]] = 1;
    return d;
  }
  function make(f, r, whole) {
    var tf = tokens(f), names = {}, n = 0, rx = '', last = tf.length - 1;
    tf.forEach(function (tk, k) {
      if (wild(tk) && k > 0 && k < last) { if (names[tk.v]) rx += '\\' + names[tk.v]; else { names[tk.v] = ++n; rx += '(?<![\\w$])([A-Za-z_$][\\w$]*)(?![\\w$])'; } }
      else rx += esc(tk.v);
    });
    var pre = 0; while (pre < f.length && pre < r.length && f[pre] === r[pre]) pre++;
    var suf = 0; while (suf < f.length - pre && suf < r.length - pre && f[f.length - 1 - suf] === r[r.length - 1 - suf]) suf++;
    var dec = declared(r.slice(pre, r.length - suf)), rt = '';
    tokens(r).forEach(function (tk) { rt += (tk.t === 'id' && !tk.prop && names[tk.v] && !dec[tk.v]) ? '\u0001' + names[tk.v] + '\u0001' : tk.v; });
    // pre-filter: the longest literal stretch of f that is not a wildcard (and is unique in the original chunk if we know it)
    var parts = [], cur = ''; tf.forEach(function (tk, k) { if (wild(tk) && k > 0 && k < last) { parts.push(cur); cur = ''; } else cur += tk.v; }); parts.push(cur);
    parts.sort(function (a, b) { return b.length - a.length; });
    var key = ''; for (var i = 0; i < parts.length; i++) { if (parts[i].length < 10) break; if (!whole || whole.split(parts[i]).length === 2) { key = parts[i]; break; } }
    return { f: f, r: r, rx: rx, rt: rt, key: key || (parts[0] && parts[0].length >= 6 ? parts[0] : '') };
  }
  // find one edit in src: exact first, then by shape. Returns {i, len, rep, mode} or null.
  function find(src, e) {
    var i = src.indexOf(e.f); if (i >= 0 && src.indexOf(e.f, i + 1) < 0) return { i: i, len: e.f.length, rep: e.r, mode: 'exact' };
    if (i >= 0) return null;
    if (e.key && src.indexOf(e.key) < 0) return null;
    var re; try { re = new RegExp(e.rx, 'g'); } catch (x) { return null; }
    var m, hit = null, cnt = 0; while ((m = re.exec(src))) { cnt++; hit = m; if (cnt > 1) return null; if (m[0].length === 0) re.lastIndex++; }
    if (!hit) return null;
    return { i: hit.index, len: hit[0].length, rep: e.rt.replace(/\u0001(\d+)\u0001/g, function (_, k) { return hit[+k]; }), mode: 'fuzzy' };
  }
  // apply what can be found of a set of edits to one piece of source. Returns {out, found: [edit index...], modes}
  function applyAll(src, edits, skip) {
    var pos = [];
    for (var k = 0; k < edits.length; k++) { if (skip && skip[k]) continue; var p = find(src, edits[k]); if (p) { p.k = k; pos.push(p); } }
    if (!pos.length) return null;
    pos.sort(function (a, b) { return a.i - b.i; });
    for (var q = 1; q < pos.length; q++) if (pos[q].i < pos[q - 1].i + pos[q - 1].len) return null;
    var out = '', at = 0; pos.forEach(function (p) { out += src.slice(at, p.i) + p.rep; at = p.i + p.len; }); out += src.slice(at);
    return { out: out, found: pos.map(function (p) { return p.k; }), modes: pos.map(function (p) { return p.mode; }) };
  }
  // names a piece of inserted code declares with let / const / var that are not __nix-prefixed: a game rebuild can hand any of these names to one of its own variables, which then fails to compile ("already declared")
  function clashRisk(code) {
    var out = [], m, re = /\b(?:let|const|var)\s+([^;]*)/g;
    while ((m = re.exec(code))) {
      var depth = 0, cur = '', list = m[1] + ',';
      for (var i = 0; i < list.length; i++) {
        var c = list[i]; if ('([{'.indexOf(c) >= 0) depth++; else if (')]}'.indexOf(c) >= 0) depth--;
        if (c === ',' && depth === 0) { var q = /^\s*([A-Za-z_$][\w$]*)/.exec(cur); if (q && q[1].indexOf('__nix') !== 0 && out.indexOf(q[1]) < 0) out.push(q[1]); cur = ''; } else cur += c;
      }
    }
    return out;
  }
  return { tokens: tokens, make: make, find: find, applyAll: applyAll, clashRisk: clashRisk };
});
