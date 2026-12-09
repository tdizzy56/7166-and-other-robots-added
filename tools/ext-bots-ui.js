// Bots panel for the singleplayer setup screen (page side, bundled after ext-bots.js): a BOTS button in the bottom bar (a clone of the RULES button, so it
// looks like the game's own) that opens a panel to pick the bots on your alliance and on the opposing alliance. Config lives in window.__nixBots.
(function () {
  'use strict';
  if (!window.__nixBots || window.__nixBotsUI) return; window.__nixBotsUI = 1;
  var MAX = { mine: 2, theirs: 3 }, B = window.__nixBots, btn = null, panel = null, adding = null, query = '';
  var css = '#nix-bots-panel{position:fixed;inset:0;z-index:2147483000;background:rgba(5,6,8,.72);display:none;align-items:center;justify-content:center;font:500 13px/1.4 NixArchivo,"Segoe UI",system-ui,sans-serif;color:#f2f2f0}' +
    '#nix-bots-panel.open{display:flex}#nix-bots-panel *{box-sizing:border-box}' +
    '.nb-card{width:min(820px,94vw);max-height:88vh;overflow:auto;background:#0c0c0d;border:1px solid #28282c;padding:0}' +
    '.nb-head{display:flex;align-items:stretch;border-bottom:1px solid #28282c}.nb-head h3{margin:0;flex:1;padding:14px 16px;font:800 17px/1.1 NixArchivo,sans-serif;letter-spacing:.03em;text-transform:uppercase}' +
    '.nb-x{width:48px;border:0;border-left:1px solid #28282c;background:#151517;color:#f2f2f0;font:700 16px NixArchivo,sans-serif;cursor:pointer}.nb-x:hover{background:#1c1c1f}' +
    '.nb-sub{padding:10px 16px;color:#8a8a90;font:500 12px/1.45 ui-monospace,Consolas,monospace;border-bottom:1px solid #28282c}' +
    '.nb-on{display:flex;align-items:center;justify-content:space-between;padding:12px 16px;border-bottom:1px solid #28282c}.nb-on b{font:700 13px NixArchivo,sans-serif}' +
    '.nb-cols{display:grid;grid-template-columns:1fr 1fr}@media(max-width:620px){.nb-cols{grid-template-columns:1fr}}' +
    '.nb-col{min-width:0;padding:14px 16px 16px}.nb-col+.nb-col{border-left:1px solid #28282c}.nb-col h4{margin:0 0 10px;font:700 11px/1 ui-monospace,Consolas,monospace;letter-spacing:.14em;text-transform:uppercase;color:#8a8a90;display:flex;justify-content:space-between}' +
    '.nb-row{display:flex;min-width:0;align-items:stretch;border:1px solid #28282c;background:#151517;margin-bottom:6px}.nb-row .n{width:64px;display:grid;place-items:center;font:700 14px ui-monospace,Consolas,monospace;color:#fff;background:var(--c)}' +
    '.nb-row .t{flex:1;min-width:0;padding:7px 10px}.nb-row .t b{display:block;font:700 13px/1.2 NixArchivo,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.nb-row .t small{display:block;color:#8a8a90;font:500 11px/1.3 ui-monospace,Consolas,monospace;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.nb-row button{width:38px;border:0;border-left:1px solid #28282c;background:transparent;color:#8a8a90;cursor:pointer;font:700 14px NixArchivo,sans-serif}.nb-row button:hover{background:#1c1c1f;color:#f87171}' +
    '.nb-add{width:100%;padding:10px;border:1px dashed #3a3a40;background:transparent;color:#facc15;font:700 12px ui-monospace,Consolas,monospace;letter-spacing:.06em;text-transform:uppercase;cursor:pointer}.nb-add:hover{background:#151517;border-color:#facc15}.nb-add[disabled]{opacity:.35;cursor:default}' +
    '.nb-pick{border:1px solid #facc15;background:#111113;margin-top:6px}.nb-pick input{width:100%;border:0;border-bottom:1px solid #28282c;background:#151517;color:#f2f2f0;padding:9px 11px;font:500 13px NixArchivo,sans-serif;outline:0}' +
    '.nb-list{max-height:220px;overflow:auto}.nb-item{display:flex;gap:10px;align-items:baseline;padding:7px 11px;cursor:pointer;border-top:1px solid #1c1c1f}.nb-item:first-child{border-top:0}.nb-item:hover{background:#1c1c1f}.nb-item b{width:54px;flex:none;font:700 12px ui-monospace,Consolas,monospace;color:#facc15}.nb-item span{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.nb-item small{color:#55555b;font:500 10px ui-monospace,Consolas,monospace}' +
    '.nb-foot{padding:11px 16px;border-top:1px solid #28282c;color:#55555b;font:500 11px/1.4 ui-monospace,Consolas,monospace}' +
    '.nb-sw{appearance:none;width:42px;height:22px;background:#1c1c1f;border:1px solid #3a3a40;position:relative;cursor:pointer;flex:none}.nb-sw::after{content:"";position:absolute;top:3px;left:3px;width:14px;height:14px;background:#8a8a90;transition:transform .2s}.nb-sw:checked{background:#4ade80;border-color:#4ade80}.nb-sw:checked::after{transform:translateX(20px);background:#0c0c0d}' +
    '.nb-rst{width:34px!important;font-size:13px!important}' +
    '.nb-row select{width:74px;flex:none;border:0;border-left:1px solid #28282c;background:transparent;color:#f2f2f0;font:700 9px ui-monospace,Consolas,monospace;letter-spacing:.04em;text-transform:uppercase;cursor:pointer;padding:0 2px;text-align:center;outline:0}.nb-row select:hover{background:#1c1c1f}' +
    '.nb-note{display:flex;gap:10px;align-items:center;justify-content:space-between;margin-top:9px;color:#8a8a90}' +
    '.nb-reset{padding:6px 10px;border:1px solid #3a3a40;background:transparent;color:#8a8a90;font:700 10px ui-monospace,Consolas,monospace;letter-spacing:.06em;text-transform:uppercase;cursor:pointer;white-space:nowrap}.nb-reset:hover{color:#f2f2f0;border-color:#8a8a90}.nb-reset[disabled]{opacity:.3;cursor:default}' +
    '#nix-bots-map{position:fixed;inset:0;z-index:2147482400;pointer-events:none;display:none;font:500 11px/1.2 ui-monospace,Consolas,monospace}' +
    '#nix-bots-map.show{display:block}' +
    '#nix-bots-map g.drag rect{stroke:#fff}#nix-bots-map rect:hover{stroke-opacity:1}' +
    '.nbm{position:absolute;width:0;height:0;pointer-events:none}' +
    '.nbm .box{position:absolute;left:0;top:0;width:var(--s);height:var(--s);margin:calc(var(--s)/-2) 0 0 calc(var(--s)/-2);border:2px solid var(--c);background:color-mix(in srgb,var(--c) 22%,rgba(10,10,12,.55));box-sizing:border-box;transform-origin:50% 50%;pointer-events:auto;cursor:grab;touch-action:none;box-shadow:0 1px 5px rgba(0,0,0,.55)}' +
    '.nbm.auto .box{border-style:dashed;opacity:.85}' +
    '.nbm .front{position:absolute;left:100%;top:50%;margin:-8px 0 0 3px;width:0;height:0;border-style:solid;border-width:8px 0 8px 13px;border-color:transparent transparent transparent var(--c);pointer-events:auto;cursor:crosshair;touch-action:none;filter:drop-shadow(0 1px 2px rgba(0,0,0,.6))}' +
    '.nbm .tag{position:absolute;left:0;top:0;transform:translate(-50%,-50%);pointer-events:none;color:#fff;font:800 11px/1 ui-monospace,Consolas,monospace;white-space:nowrap;text-shadow:0 1px 3px #000,0 0 2px #000}' +
    '.nbm:hover .box,.nbm.drag .box{border-color:#fff}' +
    '.nbm .tip{display:none;position:absolute;left:0;top:16px;transform:translateX(-50%);padding:3px 6px;background:#0c0c0d;border:1px solid #28282c;color:#8a8a90;white-space:nowrap;border-radius:3px}' +
    '.nbm:hover .tip,.nbm.drag .tip{display:block}';
  // guard.js can run at document start, before <head> exists, so the stylesheet is added on the first tick instead
  var styled = false;
  var ensureStyle = function () {
    if (styled || document.getElementById('nix-bots-style')) { styled = true; return; }
    var host = document.head || document.documentElement; if (!host) return;
    var st = document.createElement('style'); st.id = 'nix-bots-style'; st.textContent = css; host.appendChild(st); styled = true;
  };

  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  var settings = function () { try { return JSON.parse(document.documentElement.getAttribute('data-nix-settings') || '{}'); } catch (e) { return {}; } };
  var roster = function () {
    var s = settings(), hide = { 10989: s.phoenix === false, 484: s.bruiser === false, 293: s.spike !== true, 7166: s.thunder === false }; ((typeof __nixBundled !== 'undefined' && __nixBundled.fim) || []).forEach(function (f) { hide[f.n] = s.fim === false; }), seen = {};
    return (window.__nixRoster || []).filter(function (r) { if (!r || !r.number || seen[r.number] || hide[r.number]) return false; seen[r.number] = 1; return true; }).sort(function (a, b) { return a.number - b.number; });
  };
  var info = function (n) { var r = (window.__nixRoster || []).filter(function (x) { return x && x.number === n; })[0]; return { name: r ? (r.name || r.robotName || '') : '', region: r && r.region || '' }; };
  var used = function () { var c = B.cfg(); return c.mine.concat(c.theirs); };

  var render = function () {
    if (!panel) return; var c = B.cfg(), card = panel.firstChild; card.innerHTML = '';
    var head = el('div', 'nb-head'); head.appendChild(el('h3', null, 'Bots')); var x = el('button', 'nb-x', '✕'); x.onclick = function () { panel.classList.remove('open'); }; head.appendChild(x); card.appendChild(head);
    card.appendChild(el('div', 'nb-sub', 'AI robots that drive themselves (the FRSim AI by tdizzy56). Results are not submitted while bots are on.'));
    var on = el('div', 'nb-on'); on.appendChild(el('b', null, 'Bots on')); var sw = el('input', 'nb-sw'); sw.type = 'checkbox'; sw.checked = !!c.on; sw.onchange = function () { var k = B.cfg(); k.on = sw.checked; B.save(); refresh(); }; on.appendChild(sw); card.appendChild(on);
    var cols = el('div', 'nb-cols');
    [['mine', 'Your alliance', '#2563eb'], ['theirs', 'Opponents', '#dc2626']].forEach(function (d) {
      var key = d[0], col = el('div', 'nb-col'), h = el('h4', null, d[1]); h.appendChild(el('span', null, c[key].length + '/' + MAX[key])); col.appendChild(h);
      c[key].forEach(function (team, i) {
        var row = el('div', 'nb-row'), n = el('div', 'n', String(team)), t = el('div', 't'), inf = info(team), rm = el('button', null, '✕');
        var p = c.pos && c.pos[team], where = p ? (p.fx.toFixed(2) + ', ' + p.fy.toFixed(2) + ' m · ' + Math.round(p.headingDeg) + '°') : 'auto spot';
        var sm = el('small', null, inf.region + ' · ' + where); sm.title = inf.region + ' · ' + where;
        n.style.setProperty('--c', d[2]); t.appendChild(el('b', null, inf.name || 'Team ' + team)); t.appendChild(sm);
        rm.title = 'Remove'; rm.onclick = function () { var k = B.cfg(); k[key].splice(i, 1); if (k.pos) delete k.pos[team]; if (k.diff) delete k.diff[team]; B.save(); refresh(); };
        row.appendChild(n); row.appendChild(t);
        var ds = el('select', 'nb-diff'), cur = B.difficulty(team), DIFF = [['max', 'Max'], ['pro', 'Pro'], ['amateur', 'Amateur'], ['rookie', 'Rookie']];
        DIFF.forEach(function (o) { var op = el('option', null, o[1]); op.value = o[0]; if (o[0] === cur) op.selected = true; ds.appendChild(op); });
        ds.title = 'Bot difficulty (applies to this bot)';
        ds.onchange = function () { var k = B.cfg(); if (!k.diff) k.diff = {}; if (ds.value === 'max') delete k.diff[team]; else k.diff[team] = ds.value; B.save(); refresh(); };
        row.appendChild(ds);
        if (p) { var rst = el('button', 'nb-rst', '↺'); rst.title = 'Reset to the automatic spot'; rst.onclick = function () { var k = B.cfg(); if (k.pos) delete k.pos[team]; B.save(); refresh(); }; row.appendChild(rst); }
        row.appendChild(rm); col.appendChild(row);
      });
      var add = el('button', 'nb-add', '+ Add bot'); add.disabled = c[key].length >= MAX[key]; add.onclick = function () { adding = adding === key ? null : key; query = ''; render(); }; col.appendChild(add);
      if (adding === key) {
        var pick = el('div', 'nb-pick'), inp = el('input'); inp.placeholder = 'Search team number or name'; inp.value = query; var list = el('div', 'nb-list');
        var fill = function () { list.innerHTML = ''; var q = query.trim().toLowerCase(), taken = used(), n = 0;
          roster().forEach(function (r) { var nm = String(r.name || r.robotName || ''); if (taken.indexOf(r.number) >= 0) return; if (q && String(r.number).indexOf(q) < 0 && nm.toLowerCase().indexOf(q) < 0) return; if (n++ > 60) return;
            var it = el('div', 'nb-item'); it.appendChild(el('b', null, String(r.number))); it.appendChild(el('span', null, nm)); it.appendChild(el('small', null, r.region || ''));
            it.onclick = function () { var k = B.cfg(); if (k[key].length < MAX[key]) { k[key].push(r.number); k.on = true; B.save(); } adding = null; refresh(); }; list.appendChild(it); });
          if (!n) list.appendChild(el('div', 'nb-item', 'No match')); };
        inp.oninput = function () { query = inp.value; fill(); }; pick.appendChild(inp); pick.appendChild(list); col.appendChild(pick); fill(); setTimeout(function () { inp.focus(); }, 0);
      }
      cols.appendChild(col);
    });
    card.appendChild(cols);
    var foot = el('div', 'nb-foot');
    foot.appendChild(el('div', null, 'Drag a bot on the field to move it; drag its arrow to turn it. Double-click a bot to reset it. Changes apply to the next match you start.'));
    var note = el('div', 'nb-note'); note.appendChild(el('span', null, 'Difficulty is per bot. Only Max matches teach the bots.'));
    var ra = el('button', 'nb-reset', 'Reset positions'); ra.disabled = !Object.keys(c.pos || {}).length;
    ra.onclick = function () { var k = B.cfg(); k.pos = {}; B.save(); refresh(); }; note.appendChild(ra);
    foot.appendChild(note); card.appendChild(foot);
  };
  var refresh = function () { render(); label(); renderMap(true); };
  var label = function () { if (!btn) return; var c = B.cfg(), n = c.mine.length + c.theirs.length; btn.textContent = n && c.on ? 'BOTS · ' + c.mine.length + '+' + c.theirs.length : 'BOTS'; };

  // ---- bot markers on the game's starting-spot map ----
  // The map is an SVG with the blue side on the left (canonical coordinates: fx metres from the blue wall, fy metres from the top).
  // Positions live in window.__nixBots.cfg().pos, and starts() converts them to the player's own alliance frame for the match message.
  var map = null, mapMarkers = {}, mapSig = '', mapField = null, drag = null;
  var COLOR = { blue: '#2e6bff', red: '#ff3a2e' };
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var normDeg = function (d) { d = ((d + 540) % 360) - 180; return d === -180 ? 180 : d; };

  var mapInfo = function () {
    var svg = document.querySelector('svg.touch-none'); if (!svg) return null;
    var rects = svg.querySelectorAll('rect'), field = null;
    for (var i = 0; i < rects.length; i++) { var w = +rects[i].getAttribute('width'); if (w > 16.5 && w < 16.6) { field = rects[i]; break; } }
    if (!field) return null;
    var gs = svg.querySelectorAll('g[transform]'), g = null;
    for (var j = 0; j < gs.length; j++) { var b = gs[j].getBoundingClientRect(); if (/rotate/.test(gs[j].getAttribute('transform') || '') && b.width > 25 && b.width < 90 && gs[j].querySelector('polygon')) { g = gs[j]; break; } }
    if (!g) return null;
    var m = /translate\(([-0-9.eE]+) ([-0-9.eE]+)\) rotate\(([-0-9.eE]+)\)/.exec(g.getAttribute('transform') || '');
    if (!m) return null;
    var fb = field.getBoundingClientRect();
    return {
      field: { x: fb.x, y: fb.y, w: fb.width, h: fb.height },
      alliance: /red starting line/i.test(svg.getAttribute('aria-label') || '') ? 'red' : 'blue',
      player: { fx: +m[1] + B.F / 2, fy: +m[2] + B.Y / 2, headingDeg: -(+m[3]) }
    };
  };

  // The markers are drawn exactly like the game's own starting-spot marker: an outlined rectangle the size of the robot's bumper footprint
  // (2 px stroke) with a filled triangle on its rear edge, rotated by -heading. Only the colour (the bot's alliance) and the team number differ.
  var NS = 'http://www.w3.org/2000/svg';
  var svgEl = function (tag, attrs) { var e = document.createElementNS(NS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); return e; };

  var makeMarker = function (team) {
    var g = svgEl('g', {}), body = svgEl('g', {}), title = svgEl('title', {});
    var rect = svgEl('rect', { 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke', style: 'pointer-events:all;cursor:grab;touch-action:none' });
    var tri = svgEl('polygon', { style: 'pointer-events:all;cursor:alias;touch-action:none' });
    var txt = svgEl('text', { 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-family': 'ui-monospace,Consolas,monospace', 'font-weight': 800, fill: '#fff', style: 'pointer-events:none;paint-order:stroke;stroke:#000;stroke-width:3px;stroke-linejoin:round' });
    rect.appendChild(title); body.appendChild(rect); body.appendChild(tri); g.appendChild(body); g.appendChild(txt);
    var mk = { el: g, body: body, rect: rect, tri: tri, txt: txt, title: title, p: null, alliance: 'blue' };
    rect.addEventListener('pointerdown', function (e) { startDrag(e, team, 'move', mk); });
    tri.addEventListener('pointerdown', function (e) { startDrag(e, team, 'rotate', mk); });
    rect.addEventListener('dblclick', function (e) {
      e.preventDefault(); e.stopPropagation();
      var k = B.cfg(); if (k.pos) delete k.pos[team]; B.save(); refresh();
    });
    return mk;
  };

  var placeMarker = function (mk, team, p, custom, info, alliance) {
    mk.p = p; mk.alliance = alliance;
    var k = info.field.w / B.F, f = B.footprint(team), L = f.l * k, W = f.w * k, col = COLOR[alliance] || '#facc15';
    mk.el.setAttribute('transform', 'translate(' + (info.field.x + p.fx * k) + ' ' + (info.field.y + p.fy * k) + ')');
    mk.body.setAttribute('transform', 'rotate(' + (-p.headingDeg) + ')');
    mk.rect.setAttribute('x', -L / 2); mk.rect.setAttribute('y', -W / 2); mk.rect.setAttribute('width', L); mk.rect.setAttribute('height', W);
    mk.rect.setAttribute('stroke', col); mk.rect.setAttribute('fill', col); mk.rect.setAttribute('fill-opacity', custom ? 0.22 : 0.12); mk.rect.setAttribute('stroke-opacity', custom ? 1 : 0.8);
    mk.tri.setAttribute('points', (-L / 2) + ',' + (-W / 4) + ' ' + (-L / 2) + ',' + (W / 4) + ' ' + (-L / 2 - 0.3778 * L) + ',0'); mk.tri.setAttribute('fill', col);
    mk.txt.setAttribute('font-size', Math.max(9, Math.min(13, W * 0.34))); mk.txt.textContent = String(team);
    mk.title.textContent = team + ' (' + alliance + ')  x ' + p.fx.toFixed(2) + '  y ' + p.fy.toFixed(2) + '  ' + Math.round(p.headingDeg) + '°';
  };

  var renderMap = function (force) {
    try {
      var c = B.cfg(), n = c.mine.length + c.theirs.length, info = mapInfo();
      if (!info || !n) { if (map) map.classList.remove('show'); mapSig = ''; return; }
      if (!map) { map = svgEl('svg', { width: '100%', height: '100%' }); map.id = 'nix-bots-map'; document.documentElement.appendChild(map); }
      map.classList.add('show'); mapField = info.field;
      var frame = B.toFrame(info.player, info.alliance);
      var list = B.starts(info.alliance, frame);
      var sig = info.alliance + '|' + JSON.stringify(c.pos) + '|' + [info.field.x, info.field.y, info.field.w, info.field.h].join(',') + '|' +
        list.map(function (b) { var p = B.toCanon(b.start, info.alliance); return [b.team, p.fx.toFixed(3), p.fy.toFixed(3), p.headingDeg.toFixed(2)].join(','); }).join(';');
      if (!force && sig === mapSig) return; mapSig = sig;
      var seen = {};
      list.forEach(function (b) {
        var p = B.toCanon(b.start, info.alliance); seen[b.team] = 1;
        var mk = mapMarkers[b.team]; if (!mk) { mk = makeMarker(b.team); mapMarkers[b.team] = mk; map.appendChild(mk.el); }
        placeMarker(mk, b.team, p, !!(c.pos && c.pos[b.team]), info, b.alliance);
      });
      Object.keys(mapMarkers).forEach(function (t) { if (!seen[t]) { mapMarkers[t].el.remove(); delete mapMarkers[t]; } });
    } catch (e) { }
  };

  var startDrag = function (e, team, mode, mk) {
    if (e.button != null && e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    var field = mapField, p = mk.p; if (!field || !p) return;
    var center = { x: field.x + p.fx / B.F * field.w, y: field.y + p.fy / B.Y * field.h };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (x) { }
    var pi = mapInfo(); drag = { team: team, mode: mode, mk: mk, field: field, id: e.pointerId, player: pi && pi.player };
    mk.el.classList.add('drag');
    var move = function (ev) {
      if (!drag || ev.pointerId !== drag.id) return;
      var k = B.cfg(), cur = k.pos[team] || { fx: p.fx, fy: p.fy, headingDeg: p.headingDeg };
      if (drag.mode === 'move') {
        cur.fx = clamp((ev.clientX - drag.field.x) / drag.field.w * B.F, 0.5, B.F - 0.5);
        cur.fy = clamp((ev.clientY - drag.field.y) / drag.field.h * B.Y, 0.5, B.Y - 0.5);
      } else {
        cur.headingDeg = normDeg(-Math.atan2(ev.clientY - center.y, ev.clientX - center.x) * 180 / Math.PI);
      }
      var others = []; if (drag.player) others.push({ team: null, fx: drag.player.fx, fy: drag.player.fy, headingDeg: drag.player.headingDeg });
      Object.keys(mapMarkers).forEach(function (t) { var m = mapMarkers[t]; if (+t !== team && m.p) others.push({ team: +t, fx: m.p.fx, fy: m.p.fy, headingDeg: m.p.headingDeg }); });
      var q = B.fit(team, mk.alliance, { fx: cur.fx, fy: cur.fy, headingDeg: cur.headingDeg }, others);   // the game's own start rules, robot size and height included, and no overlap with other robots
      k.pos[team] = { fx: q.fx, fy: q.fy, headingDeg: q.headingDeg };
      B.save(); renderMap(true);
    };
    var up = function (ev) {
      if (!drag || ev.pointerId !== drag.id) return;
      window.removeEventListener('pointermove', move, true); window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', up, true);
      try { e.currentTarget.releasePointerCapture(drag.id); } catch (x) { }
      if (drag.mk) drag.mk.el.classList.remove('drag');
      drag = null; renderMap(true);
    };
    window.addEventListener('pointermove', move, true); window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', up, true);
  };

  var find = function (re) { var b = [].slice.call(document.querySelectorAll('button')); for (var i = 0; i < b.length; i++) if (re.test((b[i].innerText || '').trim()) && b[i].offsetParent) return b[i]; return null; };
  // slot i of n mod buttons in the setup screen's bottom bar: they share the gap between the game's BACK and RULES buttons; without a BACK
  // button (or too little room) each is a full RULES-sized button to the left of RULES
  window.__nixBarSlot = function (rules, i, n, findBtn) {
    var r = rules.getBoundingClientRect(), back = findBtn(/^back$/i), L = back ? back.getBoundingClientRect().right + 8 : -1, R = r.left - 8, w = back ? (R - L - 8 * (n - 1)) / n : 0;
    if (!back || w < 70) return { left: Math.round(r.left - (n - i) * (r.width + 8)), top: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) };
    return { left: Math.round(L + i * (w + 8)), top: Math.round(r.top), width: Math.round(w), height: Math.round(r.height) };
  };
  var tick = function () {
    try {
      ensureStyle();
      var rules = find(/^rules$/i), start = find(/^start match$/i), setup = !!rules && !!start && /single\s*player/i.test(document.body.innerText || '');
      var off = false; try { off = localStorage.getItem('nixModsOff') === '1'; } catch (e) { }
      if (!setup || off) { if (btn) btn.style.display = 'none'; if (panel) panel.classList.remove('open'); if (map) map.classList.remove('show'); return; }
      if (!btn || !btn.isConnected) {
        btn = rules.cloneNode(true); btn.id = 'nix-bots-btn'; btn.removeAttribute('disabled'); btn.onclick = function (e) { e.preventDefault(); e.stopPropagation(); if (!panel) { panel = el('div'); panel.id = 'nix-bots-panel'; panel.appendChild(el('div', 'nb-card')); panel.addEventListener('mousedown', function (ev) { if (ev.target === panel) panel.classList.remove('open'); }); document.documentElement.appendChild(panel); } render(); panel.classList.add('open'); };
        document.documentElement.appendChild(btn); label();
      }
      // the free space between the game's BACK and RULES buttons, shared with the mod leaderboard's BOARD button when there is one (BOTS on the right)
      var n = (typeof __nixLeaderboard !== 'undefined' && __nixLeaderboard && __nixLeaderboard.url) ? 2 : 1, sl = window.__nixBarSlot(rules, n - 1, n, find);
      btn.style.cssText = 'position:fixed;z-index:2147482000;display:block;left:' + sl.left + 'px;top:' + sl.top + 'px;width:' + sl.width + 'px;height:' + sl.height + 'px;margin:0';
      label(); renderMap();
    } catch (e) { }
  };
  setInterval(tick, 400);
  window.addEventListener('keydown', function (e) { if (e.key === 'Escape' && panel && panel.classList.contains('open')) { panel.classList.remove('open'); e.stopPropagation(); } }, true);
})();
