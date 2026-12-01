'use strict';
// Closed-loop check of 7166's intake, hopper and shooting: turn the intake (robot -x) toward the field centre, drive through the fuel with the intake on
// until the hopper stops filling, drive home into the alliance zone, stop and shoot.   node tools/test-7166-intake.js [collectSeconds=22]
const fs = require('fs'), { launch } = require('./rebuilt-session'), STATE = require('./state-hook');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const COLLECT = +(process.argv[2] || 22) * 1000, TEAM = process.argv[3] || '7166', TEAMRE = process.argv[4] || 'Red Thunder';
const yawOf = q => Math.atan2(2 * (q[3] * q[1] + q[0] * q[2]), 1 - 2 * (q[1] * q[1] + q[2] * q[2]));
const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
(async () => {
  fs.mkdirSync('shots', { recursive: true });
  const s = await launch({ size: '1100,760', hook: STATE });
  try {
    await s.goHome(); await s.toMatch({ stopAt: 'setup', timeoutMs: 90000 }); await sleep(1500);
    await s.ev(`(function(){ var b=[].slice.call(document.querySelectorAll('button')).filter(function(x){return /^change$/i.test(x.innerText.trim());})[0]; b.click(); })()`); await sleep(5000);
    const find = `(function(){ var all=[].slice.call(document.querySelectorAll('button,[role=button],a,div')).filter(function(e){ var t=e.innerText||''; var r=e.getBoundingClientRect(); return /${TEAMRE}/.test(t) && /${TEAM}/.test(t) && t.length < 140 && r.width > 0; }); if(!all.length) return null; all.sort(function(a,b){return a.innerText.length-b.innerText.length;}); var e=all[0]; e.scrollIntoView({block:'center'}); var r=e.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; })()`;
    let pos = await s.ev(find); await sleep(600); pos = await s.ev(find); await s.realClick(pos.x, pos.y); await sleep(1200);
    const drive = await s.ev(`(function(){ var b=[].slice.call(document.querySelectorAll('button')).filter(function(x){return /^drive /i.test((x.innerText||'').trim());})[0]; var r=b.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2,t:b.innerText.trim()}; })()`);
    console.log(drive.t); await s.realClick(drive.x, drive.y); await sleep(2500);
    const r = await s.toMatch({ timeoutMs: 120000 }); console.log('match started:', r.ok);
    for (let i = 0; i < 80; i++) { const x = await s.getState(); if (x && x.phase === 'auto' && x.elapsed > 0.5) break; await sleep(200); }
    // 1. turn so the intake (robot -x) faces world +x (yaw = pi)
    for (let i = 0; i < 60; i++) { const x = await s.getState(), e = wrap(Math.PI - yawOf(x.quat)); if (Math.abs(e) < 0.12) break; await s.setKeys([e > 0 ? 'j' : 'l']); await sleep(60); await s.setKeys([]); await sleep(40); }
    let x0 = await s.getState(); console.log('turned: yaw', (yawOf(x0.quat) * 180 / Math.PI).toFixed(0), 'deg; pos', x0.pos.map(v => v.toFixed(2)).join(','));
    // 2. collect: chase the nearest fuel in the neutral zone with the intake on; keep the intake pointing +x
    const t0 = Date.now(); let best = 0, lastGain = Date.now(), shotTaken = false, log = [];
    while (Date.now() - t0 < COLLECT) {
      const x = await s.getState(); const p = x.pos, f = x.fuel, yaw = yawOf(x.quat); let tx = null, tz = null, bd = 1e9;
      for (let i = 0; i < f.length; i += 3) { const fx = f[i], fy = f[i + 1], fz = f[i + 2]; if (fy > 0.3 || Math.abs(fx) > 3.2) continue; const dx = fx - p[0], dz = fz - p[2], d = Math.hypot(dx, dz); if (d < 0.75) continue; const sc = d + (dx < 0 ? 1.2 : 0); if (sc < bd) { bd = sc; tx = fx; tz = fz; } }
      const keys = ['shift']; if (tx !== null) { const dx = tx - p[0], dz = tz - p[2]; if (dx > 0.12) keys.push('w'); else if (dx < -0.12) keys.push('s'); if (dz > 0.12) keys.push('d'); else if (dz < -0.12) keys.push('a'); }
      const e = wrap(Math.PI - yaw); if (Math.abs(e) > 0.15) keys.push(e > 0 ? 'j' : 'l');
      await s.setKeys(keys);
      if (x.hopper > best) { best = x.hopper; lastGain = Date.now(); }
      if (!shotTaken && x.hopper >= 25) { await s.shot('shots/' + TEAM + '-g-collecting.png'); shotTaken = true; }
      if ((Date.now() - t0) % 2000 < 160) log.push(((Date.now() - t0) / 1000).toFixed(0) + 's:' + x.hopper);
      if (Date.now() - lastGain > 6000 && best > 0) break;                    // hopper stopped filling (full, or nothing left nearby)
      await sleep(100);
    }
    await s.setKeys([]);
    await s.shot('shots/' + TEAM + '-g-full.png'); let x1 = await s.getState(); console.log('collect log', log.join(' '), '| hopper now', x1.hopper, 'of', x1.cap, '| phase', x1.phase);
    await s.shot('shots/7166-h-full.png');
    // 3. drive home into the blue zone, stop, shoot
    const goTo = async (gx, gz, tol) => { let still = 0; for (let i = 0; i < 150; i++) { const x = await s.getState(), p = x.pos, dx = gx - p[0], dz = gz - p[2]; if (Math.hypot(dx, dz) < tol) break; if (i > 5 && Math.hypot(x.vel[0], x.vel[2]) < 0.05) { if (++still > 8) break; } else still = 0; const k = []; if (dx > 0.15) k.push('w'); else if (dx < -0.15) k.push('s'); if (dz > 0.15) k.push('d'); else if (dz < -0.15) k.push('a'); await s.setKeys(k); await sleep(90); } };
    // out of the trench toward the middle (backing off along x when blocked), past the hub on the side, then into the zone
    for (let tries = 0; tries < 6; tries++) { const a = await s.getState(); await goTo(a.pos[0], -1.7, 0.35); const b = await s.getState(); if (Math.abs(b.pos[2] + 1.7) < 0.4) break; await goTo(b.pos[0] + 0.8, b.pos[2], 0.3); }
    await goTo(-5.5, -1.7, 0.3);
    await s.setKeys([]); await sleep(700);
    const before = await s.getState(); console.log('home: pos', before.pos.map(v => v.toFixed(2)).join(','), 'hopper', before.hopper, 'you', JSON.stringify(before.drv), 'blue hub active', before.hubBlue, 'phase', before.phase);
    // wait for our hub to be active, then hold space
    for (let i = 0; i < 200; i++) { const x = await s.getState(); if (x.hubBlue) break; await sleep(200); }
    await s.down('space'); const tS = Date.now(); let shotS = false;
    for (let k = 0; k < 14; k++) { await sleep(700); const x = await s.getState(); console.log('shoot', ((Date.now() - tS) / 1000).toFixed(1) + 's', 'hopper', x.hopper, 'you', JSON.stringify(x.drv), 'blue', x.score.blue.total, 'phase', x.phase, 'hub', x.hubBlue); if (!shotS && k === 2) { await s.shot('shots/7166-i-shooting.png'); shotS = true; } if (x.hopper === 0) break; }
    await sleep(2500); await s.up('space'); { const x = await s.getState(); console.log('after the last shots landed: you', JSON.stringify(x.drv), 'blue', x.score.blue.total); }
    console.log('status', await s.ev('JSON.stringify(globalThis.__thuStatus)'));
  } finally { s.close(); }
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
