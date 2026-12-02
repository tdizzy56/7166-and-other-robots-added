// Scouting (page side, MAIN world). A SCOUTING button on the multiplayer menu opens a full-screen scouting panel built from
// First Pick's public data (firstpicks.github.io, fan-made scouting board for FRSim, used with its maker's OK): ratings per mode,
// record, best robots, best partners and matchups for any driver, plus the season's top drivers. Your own FRSim driver name
// (the game keeps it in localStorage "frc-sim.driver") is looked up automatically. The full First Pick site is one click away.
(function () {
  var G = typeof window !== 'undefined' ? window : globalThis;
  if (!G.document || G.__nixScout) return;
  var SITE = 'https://firstpicks.github.io/', BTN = 'nix-scout-btn', OV = 'nix-scout';
  G.__nixScout = { site: SITE };

  var css = '#' + OV + '{position:fixed;inset:0;z-index:2147482500;display:none;flex-direction:column;background:#0c0c0d;color:#f2f2f0;font:500 12px/1.35 ui-monospace,Consolas,monospace}' +
    '#' + OV + '.open{display:flex}#' + OV + ' *{box-sizing:border-box}' +
    '#' + OV + ' .bar{display:flex;align-items:center;gap:10px;height:46px;flex:none;padding:0 14px 0 400px;border-bottom:1px solid #28282c;letter-spacing:.08em;text-transform:uppercase;font-weight:700;font-size:11px}' +
    '#' + OV + ' .bar b{flex:1;font-size:12px}#' + OV + ' .bar b span{color:#8a8a90;font-weight:600;margin-left:8px}' +
    '#' + OV + ' .bar a,#' + OV + ' .bar button{padding:8px 12px;border:1px solid #3a3a40;background:transparent;color:#f2f2f0;font:inherit;letter-spacing:inherit;text-transform:inherit;text-decoration:none;cursor:pointer}' +
    '#' + OV + ' .bar a:hover,#' + OV + ' .bar button:hover{border-color:#facc15;color:#facc15}' +
    '#' + OV + ' .body{flex:1;min-height:0;display:grid;grid-template-columns:320px 1fr}' +
    '#' + OV + ' .side{border-right:1px solid #28282c;display:flex;flex-direction:column;min-height:0}' +
    '#' + OV + ' .side input{margin:12px;padding:11px 12px;border:1px solid #3a3a40;background:#141416;color:#f2f2f0;font:600 13px ui-monospace,Consolas,monospace;outline:0}#' + OV + ' .side input:focus{border-color:#facc15}' +
    '#' + OV + ' .me{margin:0 12px 10px;padding:9px 12px;border:1px solid #facc15;background:transparent;color:#facc15;font:700 11px ui-monospace,Consolas,monospace;letter-spacing:.08em;text-transform:uppercase;cursor:pointer;text-align:left}#' + OV + ' .me:hover{background:#facc15;color:#0c0c0d}' +
    '#' + OV + ' .lbl{padding:6px 14px;color:#8a8a90;font-weight:700;font-size:10px;letter-spacing:.1em;text-transform:uppercase}' +
    '#' + OV + ' .list{flex:1;overflow:auto;min-height:0}' +
    '#' + OV + ' .row{display:flex;gap:10px;align-items:center;padding:8px 14px;cursor:pointer;border-top:1px solid #1c1c1f}#' + OV + ' .row:hover,#' + OV + ' .row.on{background:#1c1c1f}' +
    '#' + OV + ' .row i{width:26px;color:#8a8a90;font-style:normal;text-align:right}#' + OV + ' .row span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:700}#' + OV + ' .row em{color:#facc15;font-style:normal;font-weight:800}' +
    '#' + OV + ' .main{overflow:auto;padding:22px 26px;min-height:0}' +
    '#' + OV + ' h2{margin:0 0 4px;font:800 28px/1.1 ui-monospace,Consolas,monospace;letter-spacing:-.01em}' +
    '#' + OV + ' .sub{color:#8a8a90;margin-bottom:18px}' +
    '#' + OV + ' .tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-bottom:22px}' +
    '#' + OV + ' .tile{border:1px solid #28282c;background:#141416;padding:12px 14px}#' + OV + ' .tile.off{opacity:.45}' +
    '#' + OV + ' .tile small{display:block;color:#8a8a90;font-weight:700;letter-spacing:.1em;text-transform:uppercase;font-size:10px}' +
    '#' + OV + ' .tile big{display:block;font:800 30px/1.1 ui-monospace,Consolas,monospace;margin:4px 0;color:#facc15}' +
    '#' + OV + ' .cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:22px}' +
    '#' + OV + ' .card{border:1px solid #28282c;background:#141416}#' + OV + ' .card .lbl{border-bottom:1px solid #28282c;padding:9px 14px}' +
    '#' + OV + ' .line{display:flex;gap:10px;justify-content:space-between;padding:8px 14px;border-top:1px solid #1c1c1f}#' + OV + ' .line:first-of-type{border-top:0}#' + OV + ' .line b{font-weight:700}#' + OV + ' .line s{text-decoration:none;color:#8a8a90;white-space:nowrap}' +
    '#' + OV + ' .go{cursor:pointer}#' + OV + ' .go:hover b{color:#facc15}' +
    '#' + OV + ' .empty{padding:60px 0;text-align:center;color:#8a8a90}' +
    '#' + OV + ' .credit{margin-top:26px;color:#6a6a70;font-size:11px}#' + OV + ' .credit a{color:#8a8a90}' +
    '@media(max-width:820px){#' + OV + ' .body{grid-template-columns:1fr;grid-template-rows:240px 1fr}#' + OV + ' .bar{padding-left:14px}}';
  var styled = false;
  function ensureStyle() {
    if (styled || document.getElementById('nix-scout-style')) { styled = true; return; }
    var host = document.head || document.documentElement; if (!host) return;
    var st = document.createElement('style'); st.id = 'nix-scout-style'; st.textContent = css; host.appendChild(st); styled = true;
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  // ---- data: First Pick publishes each season as <name>.js files (a JS assignment of a JSON array); read them as text, no eval ----
  var D = null, loading = null, season = null;
  function parseFile(txt) {
    // "((window.FP_S = ...)['2'] = ...).players = [ ... ];": the value starts after the last "). name ="
    var m = /\)\s*\.\s*\w+\s*=\s*/.exec(txt); if (!m) throw new Error('unexpected file format');
    return JSON.parse(txt.slice(m.index + m[0].length).trim().replace(/;\s*$/, ''));
  }
  function load() {
    if (D) return Promise.resolve(D);
    if (loading) return loading;
    loading = fetch(SITE, { cache: 'no-cache' }).then(function (r) { return r.text(); }).then(function (h) {
      var m = /"current":"(\d+)"/.exec(h); season = m ? m[1] : '2';
      var names = ['players', 'robots', 'teammates', 'rivals', 'meta'];
      return Promise.all(names.map(function (n) { return fetch(SITE + 'seasons/' + season + '/' + n + '.js').then(function (r) { if (!r.ok) throw new Error(n + ' ' + r.status); return r.text(); }).then(parseFile); }));
    }).then(function (r) {
      var by = {}, low = {};
      r[0].forEach(function (p) { by[p.player] = p; low[p.player.toLowerCase()] = p.player; if (p.was) String(p.was).split(/[,;]/).forEach(function (w) { w = w.trim().toLowerCase(); if (w && !low[w]) low[w] = p.player; }); });
      var grp = function (rows, key) { var o = {}; rows.forEach(function (x) { (o[x.player] = o[x.player] || []).push(x); }); return o; };
      D = { players: r[0], by: by, low: low, robots: grp(r[1]), mates: grp(r[2]), rivals: grp(r[3]), meta: r[4] || {}, season: season };
      D.top = r[0].slice().sort(function (a, b) { return (b.rankedOverall || 0) - (a.rankedOverall || 0); });
      return D;
    });
    loading.catch(function () { loading = null; });
    return loading;
  }

  // the game stores the player's driver name; a signed-in account shows up under its username, a guest gets a random "Word 1234"
  function myName() {
    try { var d = JSON.parse(localStorage.getItem('frc-sim.driver') || 'null'); return d && d.name ? String(d.name) : ''; } catch (e) { return ''; }
  }

  var ov = null, ui = {}, cur = null;
  function pct(w, l) { return w + l ? Math.round(1000 * w / (w + l)) / 10 + '%' : '-'; }
  function build() {
    ov = el('div'); ov.id = OV;
    var bar = el('div', 'bar'), t = el('b', null, 'Scouting'); ui.sub = el('span', null, 'First Pick data'); t.appendChild(ui.sub);
    var full = el('a', null, 'Full First Pick site'); full.href = SITE + '#profile'; full.target = '_blank'; full.rel = 'noopener';
    var close = el('button', null, 'Close  Esc'); close.type = 'button'; close.onclick = hide;
    bar.appendChild(t); bar.appendChild(full); bar.appendChild(close); ov.appendChild(bar);
    var body = el('div', 'body'), side = el('div', 'side'), main = el('div', 'main'); ui.main = main;
    ui.q = el('input'); ui.q.placeholder = 'Search a driver'; ui.q.setAttribute('autocomplete', 'off'); ui.q.spellcheck = false;
    ui.me = el('button', 'me'); ui.me.type = 'button'; ui.me.style.display = 'none';
    ui.lbl = el('div', 'lbl', 'Top drivers'); ui.list = el('div', 'list');
    side.appendChild(ui.q); side.appendChild(ui.me); side.appendChild(ui.lbl); side.appendChild(ui.list);
    body.appendChild(side); body.appendChild(main); ov.appendChild(body);
    document.documentElement.appendChild(ov);
    ui.q.addEventListener('input', function () { drawList(); });
    ui.q.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Enter') { var f = matches()[0]; if (f) pick(f.player); } }, true);
    ui.q.addEventListener('keyup', function (e) { e.stopPropagation(); }, true);
    ui.me.onclick = function () { var n = me(); if (n) pick(n); };
  }
  function me() { var n = myName().toLowerCase(); return D && D.low[n] ? D.low[n] : null; }
  function matches() {
    var q = ui.q.value.trim().toLowerCase();
    if (!q) return D.top.slice(0, 60);
    var a = [], b = [];
    D.players.forEach(function (p) { var n = p.player.toLowerCase(); if (n.indexOf(q) === 0) a.push(p); else if (n.indexOf(q) > 0) b.push(p); });
    return a.concat(b).slice(0, 60);
  }
  function drawList() {
    var q = ui.q.value.trim(); ui.lbl.textContent = q ? 'Results' : 'Top drivers'; ui.list.textContent = '';
    var rows = matches();
    if (!rows.length) { ui.list.appendChild(el('div', 'empty', 'No driver found')); return; }
    rows.forEach(function (p, i) {
      var r = el('div', 'row' + (cur === p.player ? ' on' : '')); r.appendChild(el('i', null, q ? '' : String(i + 1)));
      r.appendChild(el('span', null, p.player)); r.appendChild(el('em', null, p.rankedOverall != null ? String(p.rankedOverall) : ''));
      r.onclick = function () { pick(p.player); }; ui.list.appendChild(r);
    });
  }
  function pick(name) { cur = name; drawList(); drawPlayer(name); }
  function tile(label, p, k) {
    var g = p[k + 'games'], t = el('div', 'tile' + (g ? '' : ' off'));
    t.appendChild(el('small', null, label)); t.appendChild(el('big', null, g ? String(p[k + 'rating']) : '-'));
    t.appendChild(el('div', null, g ? p[k + 'wins'] + 'W ' + p[k + 'losses'] + 'L  ' + (p[k + 'winPct'] != null ? p[k + 'winPct'] + '%' : '') : 'no games'));
    if (g && p[k + 'board']) t.appendChild(el('div', 'sub', 'Rank #' + p[k + 'board'] + '  /  peak ' + p[k + 'peak']));
    return t;
  }
  function card(title, lines, onGo) {
    var c = el('div', 'card'); c.appendChild(el('div', 'lbl', title));
    if (!lines.length) c.appendChild(el('div', 'line', '-'));
    lines.forEach(function (l) {
      var r = el('div', 'line' + (l.go ? ' go' : '')); r.appendChild(el('b', null, l.a)); r.appendChild(el('s', null, l.b));
      if (l.go) r.onclick = function () { pick(l.go); }; c.appendChild(r);
    });
    return c;
  }
  function drawPlayer(name) {
    var p = D.by[name], m = ui.main; m.textContent = '';
    if (!p) { m.appendChild(el('div', 'empty', 'Pick a driver on the left')); return; }
    var mine = me() === name;
    m.appendChild(el('h2', null, p.player + (mine ? '  (you)' : '')));
    m.appendChild(el('div', 'sub', [p.region, p.hoursPlayed != null ? p.hoursPlayed + ' h played' : '', p.playersMet != null ? p.playersMet + ' drivers met' : '', p.highScore ? 'high score ' + p.highScore : '', p.lastPlayed ? 'last played ' + p.lastPlayed : '', p.rankedOverall != null ? 'overall ' + p.rankedOverall : ''].filter(Boolean).join('   /   ')));
    var tiles = el('div', 'tiles'); tiles.appendChild(tile('1v1', p, 'm1_')); tiles.appendChild(tile('2v2', p, 'm2_')); tiles.appendChild(tile('3v3', p, 'm3_')); m.appendChild(tiles);
    var cols = el('div', 'cols');
    cols.appendChild(card('Best robots', (D.robots[name] || []).slice(0, 6).map(function (r) { return { a: r.robot, b: 'score ' + r.score + '  x' + r.timesPlayed }; })));
    cols.appendChild(card('Best partners', (D.mates[name] || []).slice(0, 6).map(function (t) { return { a: t.teammate, b: t.wins + '-' + t.losses + '  ' + t.winPct + '%', go: D.by[t.teammate] ? t.teammate : null }; })));
    cols.appendChild(card('Matchups', (D.rivals[name] || []).map(function (r) { return { a: r.kind + ': ' + r.opponent, b: r.wins + '-' + r.losses + '  ' + pct(r.wins, r.losses), go: D.by[r.opponent] ? r.opponent : null }; })));
    m.appendChild(cols);
    var cr = el('div', 'credit', 'Data: '); var a = el('a', null, 'First Pick'); a.href = SITE; a.target = '_blank'; a.rel = 'noopener';
    cr.appendChild(a); cr.appendChild(document.createTextNode(' (fan-made, not affiliated with FRSim), season ' + D.season + (D.meta && D.meta.lightAt ? ', updated ' + new Date(D.meta.lightAt).toLocaleString() : '') + '.'));
    m.appendChild(cr);
  }
  function show() {
    ensureStyle(); if (!ov) build();
    ov.classList.add('open');
    if (D) { init(); return; }
    ui.main.textContent = ''; ui.main.appendChild(el('div', 'empty', 'Loading First Pick data...'));
    load().then(init).catch(function (e) {
      ui.main.textContent = ''; ui.main.appendChild(el('div', 'empty', 'Could not load First Pick data (' + (e && e.message || e) + ').'));
      var a = el('a', null, 'Open the full site'); a.href = SITE + '#profile'; a.target = '_blank'; a.rel = 'noopener'; a.style.color = '#facc15'; ui.main.appendChild(a);
    });
  }
  function init() {
    ui.sub.textContent = 'First Pick  /  season ' + D.season;
    var n = me(), raw = myName();
    ui.me.style.display = n ? '' : 'none'; ui.me.textContent = n ? 'You: ' + n : '';
    drawList();
    if (!cur) { if (n) pick(n); else { ui.main.textContent = ''; ui.main.appendChild(el('div', 'empty', raw ? '"' + raw + '" is not on the First Pick board yet. Search a driver on the left.' : 'Search a driver on the left.')); } }
    else drawPlayer(cur);
  }
  function hide() { if (ov) ov.classList.remove('open'); }
  G.addEventListener('keydown', function (e) { if (e.key === 'Escape' && ov && ov.classList.contains('open')) { e.stopPropagation(); hide(); } }, true);

  // the multiplayer menu: add a SCOUTING entry (a clone of BROWSE ROOMS, so it wears the game's own classes) under BROWSE ROOMS
  function find(text) {
    var bs = document.querySelectorAll('button');
    for (var i = 0; i < bs.length; i++) if ((bs[i].innerText || '').trim().toUpperCase() === text && bs[i].offsetParent !== null) return bs[i];
    return null;
  }
  function tick() {
    try {
      var off = false; try { off = localStorage.getItem('nixModsOff') === '1'; } catch (e) { }
      var cur_ = document.getElementById(BTN), browse = off ? null : find('BROWSE ROOMS');
      if (!browse) { if (cur_ && cur_.parentNode) cur_.parentNode.removeChild(cur_); return; }
      ensureStyle();
      if (cur_ && cur_.parentNode === browse.parentNode && cur_.previousElementSibling === browse) return;
      if (cur_ && cur_.parentNode) cur_.parentNode.removeChild(cur_);
      var b = browse.cloneNode(true); b.id = BTN; b.type = 'button';
      var w = document.createTreeWalker(b, NodeFilter.SHOW_TEXT), n, done = false;
      while ((n = w.nextNode())) if (/browse rooms/i.test(n.nodeValue)) { n.nodeValue = 'SCOUTING'; done = true; break; }
      if (!done) b.textContent = 'SCOUTING';
      b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); show(); });
      browse.parentNode.insertBefore(b, browse.nextSibling);
    } catch (e) { }
  }
  setInterval(tick, 500);
})();
