// In-game Graphics overhaul controls: a "Graphics overhaul" section in the game's own Settings > Display tab (page side, MAIN world).
// Uses the game's own class strings so it looks native; edits go through __nixGfxSet, which saves via the bridge (nix-gfx-save).
(function () {
  var G = typeof window !== 'undefined' ? window : globalThis;
  if (!G.document) return;
  var ID = 'nix-gfx-section';
  var SL = [
    ['azimuth', 'Sun direction', 0, 360, 5, function (v) { return v + '°'; }],
    ['sunElevDeg', 'Sun height', 2, 70, 1, function (v) { return v + '°'; }],
    ['sunIntensity', 'Sun strength', 0, 6, 0.1, function (v) { return (+v).toFixed(1); }],
    ['exposure', 'Exposure', 0.5, 2, 0.01, function (v) { return (+v).toFixed(2); }],
    ['envGain', 'Sky light', 0, 8, 0.1, function (v) { return (+v).toFixed(1); }],
    ['fogFar', 'Haze distance', 40, 400, 5, function (v) { return v + 'm'; }],
    ['bloom', 'Bloom', 0, 1.5, 0.01, function (v) { return (+v).toFixed(2); }],
    ['saturation', 'Saturation', 0.5, 1.6, 0.01, function (v) { return (+v).toFixed(2); }],
    ['contrast', 'Contrast', 0.7, 1.4, 0.01, function (v) { return (+v).toFixed(2); }],
    ['warmth', 'Warmth', -0.5, 0.5, 0.01, function (v) { return (v > 0 ? '+' : '') + (+v).toFixed(2); }],
    ['vignette', 'Vignette', 0, 0.8, 0.01, function (v) { return (+v).toFixed(2); }]
  ];
  var LOOKS = [['golden', 'Golden hour'], ['daylight', 'Daylight'], ['custom', 'Custom']];
  var ROW = 'flex min-h-14 flex-wrap items-center justify-between gap-x-6 gap-y-2.5 px-4 py-2.5';
  var LBL = 'flex min-w-0 flex-1 items-baseline gap-2.5';
  var SEGB = 'flex items-center justify-center border py-2 text-center font-semibold transition-[background-color,border-color,color] duration-150 outline-none select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-note disabled:cursor-not-allowed disabled:opacity-35 min-h-9 rounded-md px-1 text-[13px] ';
  var SEG_ON = SEGB + 'border-ink bg-ink text-paper', SEG_OFF = SEGB + 'enabled:hover:bg-sunk border-transparent bg-transparent text-ink-2 enabled:hover:border-transparent enabled:hover:text-ink';
  var TOG = 'grid h-9 shrink-0 grid-cols-2 gap-0.5 rounded-lg border border-line-strong bg-surface p-0.5 text-[12.5px] font-semibold outline-none select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-note hover:border-ink/35';
  var TS = 'grid w-11 place-items-center rounded-md transition-colors duration-150 ';

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function row(label, hint, control) {
    var r = el('div', ROW), l = el('div', LBL), c = el('div', 'flex shrink-0 items-center');
    l.appendChild(el('span', 'text-[15px] leading-tight font-medium', label)); if (hint) l.appendChild(el('span', 'truncate text-[13px] text-ink-3', hint));
    c.appendChild(control); r.appendChild(l); r.appendChild(c); return r;
  }
  function gv() { return G.__nixGfx || {}; }
  function set(patch) { if (G.__nixGfxSet) G.__nixGfxSet(patch); }
  function shadowFor(sun) { return Math.min(75, +sun + Math.max(3, 11 - Math.max(0, sun - 30) * 0.8)); }

  var ui = null;
  function build() {
    var sec = el('section', 'animate-rise-in mt-7 first:mt-0'); sec.id = ID;
    var head = el('div', 'flex min-h-7 items-end justify-between gap-4 px-1 pb-2'); head.appendChild(el('h2', 'eyebrow', 'Graphics overhaul')); sec.appendChild(head);
    var card = el('div', 'flex min-w-0 flex-col divide-y divide-line rounded-xl border border-line bg-surface'); sec.appendChild(card);
    ui = { sec: sec, card: card, sliders: {}, looks: {} };
    // on / off
    var tg = el('button', TOG); tg.type = 'button';
    var sOff = el('span', TS, 'Off'), sOn = el('span', TS, 'On'); tg.appendChild(sOff); tg.appendChild(sOn);
    tg.onclick = function () {
      var g = gv(), p = g.preset || 'golden';
      if (!g.on) { var P = G.__nixGfxPresets || {}; set(p === 'custom' || !P[p] ? { on: true } : Object.assign({}, P[p], { on: true, preset: p })); } else set({ on: false });
    };
    ui.tg = tg; ui.sOff = sOff; ui.sOn = sOn;
    card.appendChild(row('Graphics overhaul', 'Sun, sky, bloom and colour grading', tg));
    // look
    var wrap = el('div', 'min-w-0 shrink-0 w-full sm:w-[360px]'), grp = el('div', 'grid gap-1 rounded-lg border border-line bg-paper p-1 sm:flex sm:*:flex-auto grid-cols-3');
    grp.setAttribute('role', 'radiogroup');
    LOOKS.forEach(function (lk) {
      var b = el('button', SEG_OFF, lk[1]); b.type = 'button'; b.setAttribute('role', 'radio');
      b.onclick = function () {
        var P = G.__nixGfxPresets || {};
        if (lk[0] === 'custom') set({ on: true, preset: 'custom' }); else if (P[lk[0]] && G.__nixGfxPreset) { G.__nixGfxPreset(lk[0]); set({ on: true }); }
      };
      ui.looks[lk[0]] = b; grp.appendChild(b);
    });
    wrap.appendChild(grp); ui.lookRow = row('Look', null, wrap); card.appendChild(ui.lookRow);
    // sliders
    ui.rows = [ui.lookRow];
    SL.forEach(function (s) {
      var box = el('div', 'flex w-full items-center gap-3 sm:w-[360px]'), inp = el('input'), out = el('span', 'w-12 shrink-0 text-right text-[13px] tabular-nums text-ink-2');
      inp.type = 'range'; inp.min = s[2]; inp.max = s[3]; inp.step = s[4]; inp.className = 'min-w-0 flex-1'; inp.style.accentColor = 'var(--color-note, #facc15)';
      inp.oninput = function () {
        var v = +inp.value; out.textContent = s[5](v);
        var p = { on: true, preset: 'custom' }; p[s[0]] = v; if (s[0] === 'sunElevDeg') p.shadowElevDeg = shadowFor(v); set(p);
      };
      box.appendChild(inp); box.appendChild(out);
      var r = row(s[1], null, box); ui.sliders[s[0]] = { inp: inp, out: out, fmt: s[5] }; ui.rows.push(r); card.appendChild(r);
    });
    var rb = el('button', SEG_OFF + ' border-line-strong px-4', 'Reset to this look'); rb.type = 'button';
    rb.onclick = function () { var g = gv(), P = G.__nixGfxPresets || {}, n = g.preset === 'custom' || !P[g.preset] ? 'golden' : g.preset; if (G.__nixGfxPreset) { G.__nixGfxPreset(n); set({ on: true }); } };
    var rr = row('Reset', 'Back to the chosen look', rb); ui.rows.push(rr); card.appendChild(rr);
    return sec;
  }
  function refresh() {
    if (!ui) return;
    var g = gv(), on = !!g.on, defs = G.__nixGfxDefaults || {};
    ui.tg.setAttribute('aria-pressed', on ? 'true' : 'false');
    ui.sOff.className = TS + (on ? 'text-ink-3' : 'bg-ink text-paper'); ui.sOn.className = TS + (on ? 'bg-note text-paper' : 'text-ink-3');
    var p = g.preset || 'golden';
    Object.keys(ui.looks).forEach(function (k) { ui.looks[k].className = k === p ? SEG_ON : SEG_OFF; ui.looks[k].setAttribute('aria-checked', k === p ? 'true' : 'false'); });
    ui.rows.forEach(function (r) { r.style.display = on ? '' : 'none'; });
    Object.keys(ui.sliders).forEach(function (k) {
      var s = ui.sliders[k], v = g[k] != null ? g[k] : defs[k]; if (v == null) return;
      if (G.document.activeElement !== s.inp) s.inp.value = v; s.out.textContent = s.fmt(+v);
    });
  }
  // keep the section in the Display tab: after the "Screen" section, rebuilt if React drops it
  function tick() {
    try {
      var off = false; try { off = localStorage.getItem('nixModsOff') === '1'; } catch (e) { }
      var h = document.getElementById('display-label'), cur = document.getElementById(ID);
      if (!h || off) { if (cur && cur.parentNode) cur.parentNode.removeChild(cur); return; }
      var screen = h.closest('section');
      if (!screen || !screen.parentNode) return;
      if (!cur || !ui || ui.sec !== cur) { if (cur && cur.parentNode) cur.parentNode.removeChild(cur); build(); }
      if (ui.sec.previousSibling !== screen) screen.parentNode.insertBefore(ui.sec, screen.nextSibling);
      refresh();
    } catch (e) { }
  }
  setInterval(tick, 400);
  G.addEventListener('nix-gfx', function () { try { refresh(); } catch (e) { } });
})();
