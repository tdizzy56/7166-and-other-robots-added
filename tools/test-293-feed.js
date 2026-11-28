'use strict';
// 293 feed check: intake for ~13 s, shoot until empty or stalled, list balls left inside.   node tools/test-293-feed.js SPIKE 293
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
    await go(['s'], +(process.env.RET || 1700));
    await s.down('space'); let last = loaded, flat = 0, t = 0;
    for (t = 0; t < 40; t++) { await sleep(500); st = await s.getState(); if (t % 4 === 0) { const pa = await s.ev('globalThis.__spkStatus && globalThis.__spkStatus.pa'), fr = local(st).filter(p => p[0] < -0.33); console.log('t', (t / 2).toFixed(1), 'hop', st.hopper, 'score', st.score.blue.total, 'drawer', pa == null ? '-' : (+pa).toFixed(2), 'front', fr.length, JSON.stringify(fr.slice(0, 4).map(p => p.map(v => +v.toFixed(2))))); } if (st.hopper === last) flat++; else flat = 0; last = st.hopper; if (st.hopper === 0 || flat >= 12) break; }
    await s.up('space');
    const inside = local(st), dT = p => Math.hypot(p[0] - T[0], p[2] - T[1]), dR = p => Math.hypot(p[0] - RC[0], p[2] - RC[1]);
    console.log('FEED loaded', loaded, 'left', st.hopper, 'after', (t / 2).toFixed(1) + 's', 'score', st.score.blue.total);
    if (st.hopper > 0) { console.error('FAIL: ' + st.hopper + ' ball(s) never left the hopper'); process.exitCode = 1; } else console.log('PASS');
    console.log('STUCK (x,y,z | from rotor, from turret column):', JSON.stringify(inside.map(p => [...p.map(v => +v.toFixed(2)), +dR(p).toFixed(2), +dT(p).toFixed(2)])));
  } finally { s.close(); }
  process.exit(process.exitCode || 0);
})().catch(e => { console.error(e); process.exit(1); });
