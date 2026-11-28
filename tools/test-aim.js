'use strict';
// Standstill accuracy: load, park DIST m from our hub, shoot while our hub is active, scored vs fired.   DIST=3 node tools/test-aim.js SPIKE 293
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
    // standstill accuracy: load, park at DIST m straight out from our hub (in our zone), wait for our hub to be active, shoot, and compare
    // the balls our robot scored (drivers[0].fuel) with the balls fired (hopper drop)
    const go = async (keys, ms) => { for (const k of keys) await s.down(k); await sleep(ms); for (const k of keys) await s.up(k); };
    await go(['w'], +(process.env.OUT || 1300)); await s.down('shift');
    for (const [k, ms] of [['s', 700], ['d', 900], ['w', 700], ['s', 700], ['a', 1800], ['w', 700], ['s', 700], ['d', 900]]) await go([k], ms);
    await sleep(500); await s.up('shift');
    const HX = -3.644, DIST = +(process.env.DIST || 3), tz = 0; let tx;
    // drive to a point with held keys (field-relative W/S = +x/-x, D/A = +z/-z), going round the hub's side
    const held = new Set(), setKeys = async want => { for (const k of [...held]) if (!want.includes(k)) { await s.up(k); held.delete(k); } for (const k of want) if (!held.has(k)) { await s.down(k); held.add(k); } };
    const goTo = async (x, z, tol = 0.12) => { for (let k = 0; k < 300; k++) { const q = await s.getState(), ex = x - q.pos[0], ez = z - q.pos[2]; if (Math.hypot(ex, ez) < tol) break; const w = []; if (Math.abs(ex) > tol * 0.6) w.push(ex > 0 ? 'w' : 's'); if (Math.abs(ez) > tol * 0.6) w.push(ez > 0 ? 'd' : 'a'); await setKeys(w); await sleep(Math.hypot(ex, ez) < 0.6 ? 25 : 60); if (Math.hypot(ex, ez) < 0.6) { await setKeys([]); await sleep(60); } } await setKeys([]); };
    const ang = +(process.env.ANG || 45) * Math.PI / 180; tx = HX - DIST * Math.cos(ang); const TZ = DIST * Math.sin(ang), side = TZ >= 0 ? 1 : -1;
    await goTo((await s.getState()).pos[0], 2.6 * side, 0.3); await goTo(Math.min(tx, HX - 1.2), 2.6 * side, 0.3); await goTo(tx, TZ, 0.1); await sleep(400);
    let st = await s.getState(); console.log('PARKED', st.pos.map(v => +v.toFixed(2)), 'dist to hub', Math.hypot(st.pos[0] - HX, st.pos[2]).toFixed(2), 'hop', st.hopper, 'clock', st.clock, 'phase', st.phase);
    for (let k = 0; k < 300; k++) { st = await s.getState(); if (st.hubBlue && !/auto/i.test(String(st.phase)) || (st.hubBlue && st.elapsed > 0 && st.elapsed < 18)) break; await sleep(100); }
    const f0 = st.drv.fuel, h0 = st.hopper; console.log('SHOOT at', st.phase, st.clock, 'hubBlue', st.hubBlue, 'hop', h0, 'fuel', f0);
    await s.down('space'); let last = h0, flat = 0;
    for (let t = 0; t < 100; t++) { await sleep(100); st = await s.getState(); if (!st.hubBlue) { console.log('hub went inactive'); break; } if (st.hopper === last) flat++; else flat = 0; last = st.hopper; if (st.hopper === 0 || flat > 30) break; }
    await s.up('space'); await sleep(3500); st = await s.getState();
    const fired = h0 - st.hopper, scored = st.drv.fuel - f0; console.log('AIM dist', DIST, 'fired', fired, 'scored', scored, 'accuracy', fired ? (100 * scored / fired).toFixed(0) + '%' : '-');
    const MIN = +(process.env.MIN_ACC || 80); if (!fired || 100 * scored / fired < MIN) { console.error('FAIL: accuracy under ' + MIN + '% (set MIN_ACC for long range)'); process.exitCode = 1; } else console.log('PASS');
  } finally { s.close(); }
  process.exit(process.exitCode || 0);
})().catch(e => { console.error(e); process.exit(1); });
