// FRS Mods leaderboard (page side, bundled into guard.js): a scoreboard of its own for people with the mod, separate from the game's. The result
// guard keeps blocking the game's leaderboard while a mod robot is in use; this one takes any finished singleplayer match.
// A real match (it reached "done" after "auto"; practice has no auto) is offered for upload with the robot, both alliances' scores and the margin
// (your score minus theirs, the way the game's leaderboards count it). A BOARD button on the singleplayer setup screen shows the best run of each
// player with each robot. Scores live in the Supabase project in __nixLeaderboard ({url, key, version}; the key is the project's public one):
// table "scores" and view "best_scores" (tools/leaderboard.sql). Without a project configured this does nothing.
(function () {
  'use strict';
  if (window.__nixLbUI) return; window.__nixLbUI = 1;
  var LB = typeof __nixLeaderboard !== 'undefined' && __nixLeaderboard && __nixLeaderboard.url && __nixLeaderboard.key ? __nixLeaderboard : null;
  if (!LB) return;
  var BASE = String(LB.url).replace(/\/+$/, '') + '/rest/v1/';
  var api = function (path, opt) {
    var h = { apikey: LB.key }; if (/^eyJ/.test(LB.key)) h.Authorization = 'Bearer ' + LB.key;   // a legacy anon key is a JWT; a publishable key goes in apikey only
    opt = opt || {}; opt.headers = Object.assign(h, opt.headers || {});
    return fetch(BASE + path, opt).then(function (r) { return r.text().then(function (t) { var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { } if (!r.ok) throw new Error((j && (j.message || j.hint)) || ('the leaderboard answered ' + r.status)); return j; }); },
      function () { throw new Error('the leaderboard could not be reached'); });
  };
  var off = function () { try { return localStorage.getItem('nixModsOff') === '1'; } catch (e) { return false; } };
  var getName = function () { try { return localStorage.getItem('nixLbName') || ''; } catch (e) { return ''; } };
  var setName = function (n) { try { localStorage.setItem('nixLbName', n); } catch (e) { } };
  var robotLabel = function (team) {
    var e = (globalThis.__nixRoster || []).filter(function (x) { return x.number === team; })[0]; if (!e) return '';
    return e.robotName && !/^\d{4} robot$/i.test(e.robotName) ? e.robotName : (e.name || '');
  };

  // ---- the match: the physics worker's frames (nix-guard.js hands the worker over) ----
  var armed = false, result = null;
  window.__nixLbHook = function (w) {
    w.addEventListener('message', function (e) {
      var m = e.data && e.data.meta; if (!m || !m.phase) return;
      if (m.phase === 'auto' && !armed) { armed = true; result = null; hideCard(); }
      else if (m.phase === 'done' && armed) { armed = false; capture(m); }
    });
  };
  var capture = function (m) {
    var rs = m.robots || [], r = rs.filter(function (x) { return x.local; })[0] || rs[0]; if (!r || !m.score) return;
    var al = r.alliance === 'red' ? 'red' : 'blue', me = m.score[al] || {}, them = m.score[al === 'red' ? 'blue' : 'red'] || {};
    result = { team: r.team, robot: robotLabel(r.team), score: Math.round(me.total || 0), opponent: Math.round(them.total || 0), alliance: al, mode: rs.length > 1 ? 'bots' : 'solo',
      details: { you: me, them: them, robots: rs.length, fuel: (m.drivers && m.drivers[0] && m.drivers[0].fuel) || 0 }, sent: false };
    if (!off()) showCard();
  };

  // ---- styles ----
  var css = '#nix-lb-card{position:fixed;left:16px;bottom:96px;z-index:2147483100;width:min(360px,calc(100vw - 32px));background:#0c0c0d;border:1px solid #28282c;color:#f2f2f0;font:500 13px/1.4 NixArchivo,"Segoe UI",system-ui,sans-serif;box-shadow:0 12px 40px rgba(0,0,0,.5)}' +
    '#nix-lb-card *,#nix-lb-panel *{box-sizing:border-box}.lb-top{display:flex;align-items:center;border-bottom:1px solid #28282c}.lb-top b{flex:1;padding:10px 12px;font:800 12px ui-monospace,Consolas,monospace;letter-spacing:.12em;text-transform:uppercase;color:#facc15}' +
    '.lb-x{width:40px;align-self:stretch;border:0;border-left:1px solid #28282c;background:#151517;color:#f2f2f0;font:700 14px sans-serif;cursor:pointer}.lb-x:hover{background:#1c1c1f}' +
    '.lb-res{padding:10px 12px 4px}.lb-res .t{font:800 15px NixArchivo,sans-serif}.lb-res .s{margin-top:2px;font:600 13px ui-monospace,Consolas,monospace;color:#c9c9cf}.lb-res .s em{font-style:normal;color:#4ade80}.lb-res .s em.neg{color:#f87171}' +
    '.lb-row{display:flex;gap:8px;padding:8px 12px 12px}.lb-row input{flex:1;min-width:0;border:1px solid #28282c;background:#151517;color:#f2f2f0;padding:8px 10px;font:500 13px NixArchivo,sans-serif;outline:0}.lb-row input:focus{border-color:#facc15}' +
    '.lb-go{border:0;background:#facc15;color:#111;font:800 12px NixArchivo,sans-serif;letter-spacing:.04em;text-transform:uppercase;padding:0 12px;cursor:pointer}.lb-go:disabled{opacity:.5;cursor:default}.lb-go.sec{background:#1c1c1f;color:#f2f2f0;border:1px solid #28282c}' +
    '.lb-st{padding:0 12px 10px;min-height:14px;font:500 12px ui-monospace,Consolas,monospace;color:#facc15}.lb-st.err{color:#f87171}' +
    '#nix-lb-panel{position:fixed;inset:0;z-index:2147483000;background:rgba(5,6,8,.72);display:none;align-items:center;justify-content:center;color:#f2f2f0;font:500 13px/1.4 NixArchivo,"Segoe UI",system-ui,sans-serif}#nix-lb-panel.open{display:flex}' +
    '.lb-card{width:min(760px,94vw);max-height:88vh;display:flex;flex-direction:column;background:#0c0c0d;border:1px solid #28282c}.lb-card h3{margin:0;flex:1;padding:14px 16px;font:800 17px/1.1 NixArchivo,sans-serif;letter-spacing:.03em;text-transform:uppercase}' +
    '.lb-sub{padding:10px 16px;color:#8a8a90;font:500 12px/1.5 ui-monospace,Consolas,monospace;border-bottom:1px solid #28282c}.lb-f{display:flex;gap:8px;flex-wrap:wrap;padding:10px 16px;border-bottom:1px solid #28282c}' +
    '.lb-f select{border:1px solid #28282c;background:#151517;color:#f2f2f0;padding:7px 9px;font:600 12px ui-monospace,Consolas,monospace;outline:0}.lb-list{overflow:auto;padding:6px 0}' +
    '.lb-e{display:grid;grid-template-columns:44px minmax(0,1.2fr) minmax(0,1.4fr) 92px 64px;gap:8px;align-items:center;padding:7px 16px;border-bottom:1px solid #18181b}.lb-e.me{background:#1a1708}' +
    '.lb-e .r{font:800 14px ui-monospace,Consolas,monospace;color:#8a8a90}.lb-e .p{font:700 13px NixArchivo,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.lb-e .b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#c9c9cf}.lb-e .b i{font-style:normal;color:#8a8a90}' +
    '.lb-e .sc{font:600 12px ui-monospace,Consolas,monospace;color:#c9c9cf;text-align:right}.lb-e .m{font:800 14px ui-monospace,Consolas,monospace;text-align:right;color:#4ade80}.lb-e .m.neg{color:#f87171}' +
    '.lb-e.h{border-bottom:1px solid #28282c}.lb-e.h div{font:700 10px ui-monospace,Consolas,monospace;letter-spacing:.12em;text-transform:uppercase;color:#55555b}.lb-empty{padding:18px 16px;color:#8a8a90;font:500 12px ui-monospace,Consolas,monospace}' +
    '@media (max-width:560px){.lb-e{grid-template-columns:34px minmax(0,1fr) 70px 52px}.lb-e .b{display:none}}';
  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  var ensureStyle = function () { if (document.getElementById('nix-lb-style')) return; var h = document.head || document.documentElement; if (!h) return; var st = el('style'); st.id = 'nix-lb-style'; st.textContent = css; h.appendChild(st); };
  var margin = function (v) { return (v > 0 ? '+' : '') + v; };

  // ---- the card after a match ----
  var card = null;
  var hideCard = function () { if (card) { card.remove(); card = null; } };
  function showCard() {
    ensureStyle(); hideCard(); if (!result) return;
    var R = result, m = R.score - R.opponent;
    card = el('div'); card.id = 'nix-lb-card';
    var top = el('div', 'lb-top'); top.appendChild(el('b', null, 'Mod leaderboard')); var x = el('button', 'lb-x', '✕'); x.title = 'Close'; x.onclick = hideCard; top.appendChild(x); card.appendChild(top);
    var res = el('div', 'lb-res'); res.appendChild(el('div', 't', R.team + (R.robot ? ' ' + R.robot : '')));
    var s = el('div', 's'); s.appendChild(document.createTextNode(R.score + ' to ' + R.opponent + (R.mode === 'bots' ? ' · with bots' : ' · solo') + ' · ')); var em = el('em', m < 0 ? 'neg' : '', margin(m)); s.appendChild(em); res.appendChild(s); card.appendChild(res);
    var row = el('div', 'lb-row'), name = el('input'); name.placeholder = 'Your name'; name.maxLength = 24; name.value = getName(); name.setAttribute('aria-label', 'Your name on the leaderboard');
    name.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Enter') go.click(); }, true); name.addEventListener('keyup', function (e) { e.stopPropagation(); }, true);
    var go = el('button', 'lb-go', R.sent ? 'Sent' : 'Submit'), view = el('button', 'lb-go sec', 'Board'); go.disabled = R.sent;
    row.appendChild(name); row.appendChild(go); row.appendChild(view); card.appendChild(row);
    var st = el('div', 'lb-st'); card.appendChild(st);
    view.onclick = function () { openBoard(R.team); };
    go.onclick = function () {
      var n = name.value.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24);
      if (!n) { st.className = 'lb-st err'; st.textContent = 'Type a name first.'; name.focus(); return; }
      setName(n); go.disabled = true; st.className = 'lb-st'; st.textContent = 'Sending…';
      api('scores', { method: 'POST', headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify({ player: n, team: R.team, robot: (R.robot || '').slice(0, 40), score: R.score, opponent: R.opponent, alliance: R.alliance, mode: R.mode, mod_version: String(LB.version || '').slice(0, 20), details: R.details }) })
        .then(function () { R.sent = true; go.textContent = 'Sent'; st.textContent = 'On the board. Can anyone beat ' + margin(m) + '?'; })
        .catch(function (e) { go.disabled = false; st.className = 'lb-st err'; st.textContent = 'Not sent: ' + e.message; });
    };
    document.documentElement.appendChild(card);
  }

  // ---- the board ----
  var panel = null, btn = null, filt = { team: '', mode: '' };
  function openBoard(team) {
    ensureStyle();
    if (!panel) { panel = el('div'); panel.id = 'nix-lb-panel'; panel.addEventListener('mousedown', function (e) { if (e.target === panel) panel.classList.remove('open'); }); document.documentElement.appendChild(panel); }
    if (team != null) filt.team = String(team);
    panel.textContent = ''; var c = el('div', 'lb-card'); panel.appendChild(c);
    var head = el('div', 'lb-top'); head.appendChild(el('h3', null, 'Mod leaderboard')); var x = el('button', 'lb-x', '✕'); x.onclick = function () { panel.classList.remove('open'); }; head.appendChild(x); c.appendChild(head);
    c.appendChild(el('div', 'lb-sub', 'For players with FRS Mods: each player’s best match with each robot, ranked by margin (your score minus theirs, like the game’s boards). Separate from the game’s leaderboard. Play a full singleplayer match and send it from the card that shows at the end.'));
    var f = el('div', 'lb-f'), ts = el('select'), ms = el('select'), rf = el('button', 'lb-go sec', 'Refresh');
    var opt = function (s, v, t) { var o = el('option', null, t); o.value = v; if (String(v) === String(s === ts ? filt.team : filt.mode)) o.selected = true; s.appendChild(o); };
    opt(ts, '', 'All robots'); opt(ms, '', 'Solo and with bots'); opt(ms, 'solo', 'Solo'); opt(ms, 'bots', 'With bots');
    f.appendChild(ts); f.appendChild(ms); f.appendChild(rf); c.appendChild(f);
    var list = el('div', 'lb-list'); c.appendChild(list); list.appendChild(el('div', 'lb-empty', 'Loading…'));
    ts.onchange = function () { filt.team = ts.value; load(); }; ms.onchange = function () { filt.mode = ms.value; load(); }; rf.onclick = function () { load(); };
    var me = getName().toLowerCase();
    var load = function () {
      list.textContent = ''; list.appendChild(el('div', 'lb-empty', 'Loading…'));
      var q = 'best_scores?select=player,team,robot,score,opponent,margin,mode,created_at&order=margin.desc,created_at.asc&limit=100' + (filt.team ? '&team=eq.' + encodeURIComponent(filt.team) : '') + (filt.mode ? '&mode=eq.' + filt.mode : '');
      Promise.all([api(q), ts.options.length > 1 ? Promise.resolve(null) : api('best_scores?select=team,robot&order=team.asc&limit=1000')]).then(function (a) {
        var rows = a[0] || [];
        if (a[1]) { var seen = {}; a[1].forEach(function (r) { if (seen[r.team]) return; seen[r.team] = 1; var o = el('option', null, r.team + (r.robot ? ' ' + r.robot : '')); o.value = r.team; if (String(r.team) === filt.team) o.selected = true; ts.appendChild(o); });
          if (filt.team && !seen[filt.team]) { var o2 = el('option', null, filt.team + ' ' + robotLabel(+filt.team)); o2.value = filt.team; o2.selected = true; ts.appendChild(o2); } }
        list.textContent = '';
        if (!rows.length) { list.appendChild(el('div', 'lb-empty', 'No scores here yet. Be the first.')); return; }
        var h = el('div', 'lb-e h'); ['#', 'Player', 'Robot', 'Score', '+/-'].forEach(function (t, i) { var d = el('div', i === 2 ? 'b' : (i === 3 ? 'sc' : (i === 4 ? 'm' : '')), t); h.appendChild(d); }); list.appendChild(h);
        rows.forEach(function (r, i) {
          var e = el('div', 'lb-e' + (me && String(r.player).toLowerCase() === me ? ' me' : '')); e.title = new Date(r.created_at).toLocaleString() + (r.mode === 'bots' ? ' · with bots' : ' · solo');
          e.appendChild(el('div', 'r', String(i + 1))); e.appendChild(el('div', 'p', r.player));
          var b = el('div', 'b'); b.appendChild(document.createTextNode(r.team + ' ')); b.appendChild(el('i', null, r.robot || robotLabel(r.team))); e.appendChild(b);
          e.appendChild(el('div', 'sc', r.score + '–' + r.opponent)); e.appendChild(el('div', 'm' + (r.margin < 0 ? ' neg' : ''), margin(r.margin)));
          list.appendChild(e);
        });
      }).catch(function (e) { list.textContent = ''; list.appendChild(el('div', 'lb-empty', 'Could not load the board: ' + e.message)); });
    };
    load(); panel.classList.add('open');
  }
  window.__nixLbOpen = openBoard;

  // ---- the BOARD button on the singleplayer setup screen (a clone of RULES, left of BOTS, both between the game's BACK and RULES) ----
  var find = function (re) { var b = [].slice.call(document.querySelectorAll('button')); for (var i = 0; i < b.length; i++) if (re.test((b[i].innerText || '').trim()) && b[i].offsetParent) return b[i]; return null; };
  setInterval(function () {
    try {
      ensureStyle();
      var rules = find(/^rules$/i), start = find(/^start match$/i), setup = !!rules && !!start && /single\s*player/i.test(document.body.innerText || '');
      if (!setup || off()) { if (btn) btn.style.display = 'none'; return; }
      if (!btn || !btn.isConnected) { btn = rules.cloneNode(true); btn.id = 'nix-lb-btn'; btn.removeAttribute('disabled'); btn.onclick = function (e) { e.preventDefault(); e.stopPropagation(); openBoard(); }; document.documentElement.appendChild(btn); }
      var lab = btn.querySelector('span') || btn; if ((lab.textContent || '').trim() !== 'BOARD') lab.textContent = 'BOARD';
      var r = rules.getBoundingClientRect(), sl = window.__nixBarSlot ? window.__nixBarSlot(rules, 0, 2, find) : { left: Math.round(r.left - 2 * (r.width + 8)), top: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) };   // left of BOTS (tools/ext-bots-ui.js)
      btn.style.cssText = 'position:fixed;z-index:2147482000;display:block;left:' + sl.left + 'px;top:' + sl.top + 'px;width:' + sl.width + 'px;height:' + sl.height + 'px;margin:0';
    } catch (e) { }
  }, 400);
  window.addEventListener('keydown', function (e) { if (e.key === 'Escape' && panel && panel.classList.contains('open')) { panel.classList.remove('open'); e.stopPropagation(); } }, true);
})();
