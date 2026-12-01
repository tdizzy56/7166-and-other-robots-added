'use strict';
// A stand-in for the leaderboard's Supabase project, for tests: the two REST endpoints tools/ext-leaderboard.js uses (POST /rest/v1/scores,
// GET /rest/v1/best_scores with select/order/limit/eq filters), the table's checks, CORS and Chrome's private-network preflight.
//   const mock = require('./leaderboard-mock'); const srv = await mock.start(8787, seedRows); ... srv.rows; srv.close();
const http = require('http');
exports.start = (port, seed) => new Promise(res => {
  const rows = []; let id = 0;
  const add = r => { const row = { id: ++id, created_at: r.created_at || new Date().toISOString(), player: r.player, team: r.team, robot: r.robot || '', score: r.score, opponent: r.opponent || 0, alliance: r.alliance || '', mode: r.mode || 'solo', mod_version: r.mod_version || '', details: r.details || {} }; row.margin = row.score - row.opponent; rows.push(row); return row; };
  (seed || []).forEach(add);
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'apikey, authorization, content-type, prefer', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Private-Network': 'true' };
  const send = (w, code, body) => { w.writeHead(code, Object.assign({ 'Content-Type': 'application/json' }, cors)); w.end(body == null ? '' : JSON.stringify(body)); };
  const srv = http.createServer((q, w) => {
    const u = new URL(q.url, 'http://x');
    if (q.method === 'OPTIONS') { w.writeHead(204, cors); return w.end(); }
    if (!q.headers.apikey) return send(w, 401, { message: 'No API key found in request' });
    if (q.method === 'POST' && u.pathname === '/rest/v1/scores') {
      let b = ''; q.on('data', c => b += c); q.on('end', () => {
        let r; try { r = JSON.parse(b); } catch (e) { return send(w, 400, { message: 'bad json' }); }
        const ok = typeof r.player === 'string' && r.player.length >= 1 && r.player.length <= 24 && Number.isInteger(r.team) && r.team >= 1 && r.team <= 99999 && Number.isInteger(r.score) && r.score >= 0 && r.score <= 3000 && Number.isInteger(r.opponent) && r.opponent >= 0 && r.opponent <= 3000 && ['', 'red', 'blue'].includes(r.alliance || '');
        if (!ok) return send(w, 400, { message: 'new row for relation "scores" violates check constraint' });
        add(r); send(w, 201, null);
      }); return;
    }
    if (q.method === 'GET' && u.pathname === '/rest/v1/best_scores') {
      const best = {}; for (const r of rows) { const k = r.player.toLowerCase() + '|' + r.team; if (!best[k] || r.margin > best[k].margin) best[k] = r; }
      let out = Object.values(best);
      for (const [k, v] of u.searchParams) if (/^eq\./.test(v)) out = out.filter(r => String(r[k]) === v.slice(3));
      const ord = (u.searchParams.get('order') || '').split(',').filter(Boolean).map(s => s.split('.'));
      out.sort((a, b) => { for (const [f, d] of ord) { const x = a[f], y = b[f]; if (x < y) return d === 'desc' ? 1 : -1; if (x > y) return d === 'desc' ? -1 : 1; } return 0; });
      out = out.slice(0, +(u.searchParams.get('limit') || 1000));
      const sel = (u.searchParams.get('select') || '').split(',').filter(Boolean);
      return send(w, 200, sel.length ? out.map(r => Object.fromEntries(sel.map(f => [f, r[f]]))) : out);
    }
    send(w, 404, { message: 'not found' });
  });
  srv.listen(port, '127.0.0.1', () => res({ rows, close: () => srv.close(), url: 'http://127.0.0.1:' + port }));
});
