'use strict';
// Shape-tolerant replacement for the build-time patches. A game update renames minified identifiers (n1.S -> n2.T, y.x8 -> y.k3),
// which makes an exact-text anchor miss. replaceShape() matches the anchor's SHAPE instead: every short identifier (and a short
// property after an alias) becomes a capture, a repeated name must repeat, and the replacement is rewritten with the names found in
// this build. Only names that occur in the anchor are rewritten, so names the replacement introduces itself (g, G, __fx ...) stay.
const KEYWORDS = new Set('var let const function return if else new typeof void null true false this for while in of do switch case break continue try catch finally throw delete instanceof'.split(' '));
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const WORD = '([\\w$]+)';

function build(find) {
  const names = []; let re = '', last = 0, m;
  const TOK = /[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)?/g;
  const cap = tok => { const k = names.indexOf(tok); if (k >= 0) return '\\' + (k + 1); names.push(tok); return WORD; };
  while ((m = TOK.exec(find))) {
    const tok = m[0], i = m.index;
    re += esc(find.slice(last, i)); last = i + tok.length;
    const before = find.slice(0, i);
    const inStr = ['"', "'", '`'].some(q => (before.split(q).length - 1) % 2 === 1);
    if (inStr || KEYWORDS.has(tok)) { re += esc(tok); continue; }
    const dot = tok.indexOf('.');
    if (dot < 0) re += tok.length <= 3 ? cap(tok) : esc(tok);
    else {
      const a = tok.slice(0, dot), p = tok.slice(dot + 1);
      // alias.Prop: the alias is a module variable (short) and a one or two character property is a minified export name
      re += (a.length <= 3 ? cap(a) : esc(a)) + '\\.' + (p.length <= 2 ? cap(p) : esc(p));
    }
  }
  re += esc(find.slice(last));
  return { re: new RegExp(re, 'g'), names };
}

// returns the new text, or null when the shape is not found exactly once
function replaceShape(text, find, to) {
  let b; try { b = build(find); } catch (e) { return null; }
  const ms = [...text.matchAll(b.re)];
  if (ms.length !== 1) return null;
  const m = ms[0], map = {};
  b.names.forEach((n, k) => { map[n] = m[k + 1]; });
  // rewrite names in the replacement, but not inside string literals or after a dot that is not an alias.Prop pair
  const out = to.replace(/[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)?/g, (w, off, s) => {
    const before = s.slice(0, off);
    if (['"', "'", '`'].some(q => (before.split(q).length - 1) % 2 === 1)) return w;
    const dot = w.indexOf('.');
    if (dot < 0) return Object.prototype.hasOwnProperty.call(map, w) && s[off - 1] !== '.' ? map[w] : w;
    const a = w.slice(0, dot), p = w.slice(dot + 1);
    const A = Object.prototype.hasOwnProperty.call(map, a) ? map[a] : a;
    const P = Object.prototype.hasOwnProperty.call(map, w) ? map[w].replace(/^.*\./, '') : (Object.prototype.hasOwnProperty.call(map, p) && p.length <= 2 ? map[p] : p);
    return A + '.' + P;
  });
  return text.slice(0, m.index) + out + text.slice(m.index + m[0].length);
}
module.exports = { replaceShape, build };
