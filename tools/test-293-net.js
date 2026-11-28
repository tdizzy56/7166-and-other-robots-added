'use strict';
// 293 net check: intake a load, shoot it, and count shots that clear the robot vs. ones that peak low (hit the net or the robot).   node tools/test-293-net.js SPIKE 293
const { launch } = require('./rebuilt-session'), CLOCK = require('./clock-hook'), STATE = require('./state-hook');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const WANT = process.argv[2] || 'BLAST', NUM = process.argv[3] || '10989';
(async () => {
  const s = await launch({ size: '1100,760', hook: [CLOCK, STATE, 'globalThis.__bruMarkers = true;'].join(';\n') });
  try {
    await s.goHome(); await s.toMatch({ stopAt: 'setup', timeoutMs: 60000 }); await sleep(1200);
    await s.ev(`(function(){ var b=[].slice.call(document.querySelectorAll('button')).filter(function(x){return /^change$/i.test(x.innerText.trim());})[0]; b.click(); })()`); await sleep(6000);
    // find the NIX card (the smallest element mentioning 10989 and NIX), scroll it into view and press it with a real mouse click
    const pos = await s.ev(`(function(){ var all=[].slice.call(document.querySelectorAll('button,[role=button],a,div')).filter(function(e){ var t=e.innerText||''; return t.indexOf(${JSON.stringify(WANT)}) >= 0 && t.indexOf(${JSON.stringify(NUM)}) >= 0 && t.length < 140; }); if(!all.length) return null; all.sort(function(a,b){return (a.innerText||'').length-(b.innerText||'').length;}); var e=all[0]; e.scrollIntoView({block:'center'}); var r=e.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2,t:(e.innerText||'').replace(/\s+/g,' ')}; })()`);
    await sleep(500); const pos2 = pos && await s.ev(`(function(){ var all=[].slice.call(document.querySelectorAll('button,[role=button],a,div')).filter(function(e){ var t=e.innerText||''; return t.indexOf(${JSON.stringify(WANT)}) >= 0 && t.indexOf(${JSON.stringify(NUM)}) >= 0 && t.length < 140; }); all.sort(function(a,b){return (a.innerText||'').length-(b.innerText||'').length;}); var r=all[0].getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; })()`);
    const picked = pos2 ? (await s.realClick(pos2.x, pos2.y), 'real click at ' + Math.round(pos2.x) + ',' + Math.round(pos2.y) + ' on "' + pos.t + '"') : 'no card';
    console.log('pick:', picked); if (!pos2) throw new Error('FAIL: no robot card for ' + WANT + ' ' + NUM); await sleep(800);
    console.log('spec panel:', (await s.ev('document.body.innerText')).replace(/\s+/g,' ').replace(/^.*?Spec /,'Spec ').slice(0,330));
    const drive = await s.ev(`(function(){ var b=[].slice.call(document.querySelectorAll('button')).filter(function(x){return /^drive /i.test((x.innerText||'').trim());})[0]; if(!b) return null; var r=b.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2,t:b.innerText}; })()`);
    console.log('drive button:', drive && drive.t); if (drive) await s.realClick(drive.x, drive.y); await sleep(1200);
    await sleep(2500);
    const crop = async (name, x, y, w, h) => { const r = await s.send('Page.captureScreenshot', { format: 'png', clip: { x, y, width: w, height: h, scale: 3 } }); require('fs').writeFileSync('shots/' + name + '.png', Buffer.from(r.data, 'base64')); };
    const r = await s.toMatch({ timeoutMs: 90000 }); console.log('match started:', r.ok);
    for (let i = 0; i < 60; i++) { const st = await s.getState(); if (st && st.phase === 'auto' && st.elapsed > 1.5) break; await sleep(200); }
    await sleep(800);
    // 293 feed check: intake a load, then shoot it all; report how many balls never leave, and where the stuck ones sit
    // (robot frame: distance from the rotor centre and from the turret column)
    const G = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'mods', 'preview-293', 'robot.json'), 'utf8')).game;
    const T = [G.turret.pivot[0], G.turret.pivot[2]], RC = [G.rotor.centre[0], G.rotor.centre[2]];
    const local = st => { const yaw = 2 * Math.atan2(st.quat[1], st.quat[3]), c = Math.cos(yaw), sn = Math.sin(yaw), out = [];
      for (let i = 0; i < st.fuel.length; i += 3) { const dx = st.fuel[i] - st.pos[0], dy = st.fuel[i + 1], dz = st.fuel[i + 2] - st.pos[2]; const lx = dx * c - dz * sn, lz = dx * sn + dz * c; if (Math.abs(lx) < 0.45 && Math.abs(lz) < 0.45 && dy > 0.05 && dy < 0.7) out.push([lx, dy, lz]); } return out; };
    const go = async (keys, ms) => { for (const k of keys) await s.down(k); await sleep(ms); for (const k of keys) await s.up(k); };
    await go(['w'], 1500); await s.down('shift');
    for (const [k, ms] of [['s', 900], ['d', 1100], ['w', 900], ['s', 900], ['a', 2200], ['w', 900], ['s', 900], ['d', 1100], ['s', 700]]) { await go([k], ms); const h = await s.getState(); console.log('leg', k, 'hop', h.hopper, 'x', h.pos[0].toFixed(2), 'z', h.pos[2].toFixed(2)); }
    await sleep(600); await s.up('shift');
    let st = await s.getState(); const loaded = st.hopper; console.log('LOADED', loaded);
    // back to the zone and shoot
    await go(['s'], 1700);
    // track every ball near the robot while shooting (the game's fuel buffer is fixed: 504 balls in the same order every frame, so the offset is the ball's id): a shot is a ball that rises past 0.50 m; it is clear when it climbs above 1.0 m AND then leaves the 1.6 m circle around the robot,
    // blocked when it never does (it hit the net or the robot); for blocked ones keep the robot-frame spot where it peaked
    // turn to an exact heading (HEADING env, degrees) with short key taps, so runs are comparable
    const hd = q => ((2 * Math.atan2(q.quat[1], q.quat[3]) * 180 / Math.PI) % 360 + 360) % 360;
    if (process.env.HEADING) { const want = +process.env.HEADING; for (let k = 0; k < 80; k++) { const q = await s.getState(), d = ((want - hd(q)) % 360 + 540) % 360 - 180; if (Math.abs(d) < 6) break; const key = d > 0 ? 'j' : 'l'; await s.down(key); await sleep(Math.min(250, Math.max(40, Math.abs(d) * 2))); await s.up(key); await sleep(150); } }
    { const q = await s.getState(); console.log('heading deg', hd(q).toFixed(0)); }
    const tr = {}; await s.down('space');
    for (let t = 0; t < 120; t++) {
      await sleep(100); const q = await s.getState(); if (!q) continue;
      const yaw = 2 * Math.atan2(q.quat[1], q.quat[3]), c = Math.cos(yaw), sn = Math.sin(yaw);
      for (let i = 0; i < q.fuel.length; i += 3) { const dx = q.fuel[i] - q.pos[0], y = q.fuel[i + 1], dz = q.fuel[i + 2] - q.pos[2]; if (Math.hypot(dx, dz) > 1.6) { if (tr[i]) tr[i].away = 1; continue; }
        const lx = dx * c - dz * sn, lz = dx * sn + dz * c, r = tr[i] || (tr[i] = { max: y, at: [lx, y, lz], low: y });
        if (y > r.max) { r.max = y; r.at = [lx, y, lz]; } if (y < r.low) r.low = y; }
      if (t % 20 === 0) console.log('t', (t / 10).toFixed(1), 'hop', q.hopper);
    }
    await s.up('space');
    const shots = Object.values(tr).filter(r => r.max > 0.5 && r.low < 0.5), clear = shots.filter(r => r.max > 1.0 && r.away), blocked = shots.filter(r => !(r.max > 1.0 && r.away)), low = shots.filter(r => r.max <= 0.75 && Math.abs(r.at[0]) < 0.45 && Math.abs(r.at[2]) < 0.45);
    console.log('NET shots', shots.length, 'clear', clear.length, 'blocked', blocked.length, 'LOW (peak under 0.75 m over the robot)', low.length, 'loaded', loaded);
    console.log('BLOCKED peaks (robot x, y, z):', JSON.stringify(blocked.map(r => r.at.map(v => +v.toFixed(2)))));
    if (low.length) { console.error('FAIL: ' + low.length + ' shot(s) peaked under 0.75 m over the robot (net or robot hit)'); process.exitCode = 1; } else console.log('PASS');
  } finally { s.close(); }
  process.exit(process.exitCode || 0);
})().catch(e => { console.error(e); process.exit(1); });
