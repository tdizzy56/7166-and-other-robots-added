'use strict';
// Pick team 7166 Red Thunder in the patched game, start a match, shoot the preload, drive out and intake, come back and shoot; print what happened
// and save screenshots to shots/7166-*.png.   node tools/test-7166.js
const fs = require('fs'), { launch } = require('./rebuilt-session'), STATE = require('./state-hook');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const WANT = 'Red Thunder', NUM = '7166';
(async () => {
  fs.mkdirSync('shots', { recursive: true });
  const s = await launch({ size: '1100,760', hook: STATE });
  const shot = async name => { await s.shot('shots/7166-' + name + '.png'); console.log('shot: shots/7166-' + name + '.png'); };
  const st = async () => { const x = await s.getState(); return x ? { phase: x.phase, pos: x.pos && x.pos.map(v => +v.toFixed(2)), speed: x.vel ? +Math.hypot(x.vel[0], x.vel[2]).toFixed(2) : null, hopper: x.hopper, cap: x.cap, score: x.score, you: x.drv } : null; };
  try {
    await s.goHome(); await s.toMatch({ stopAt: 'setup', timeoutMs: 90000 }); await sleep(1500);
    await s.ev(`(function(){ var b=[].slice.call(document.querySelectorAll('button')).filter(function(x){return /^change$/i.test(x.innerText.trim());})[0]; b.click(); })()`); await sleep(5000);
    const find = `(function(){ var all=[].slice.call(document.querySelectorAll('button,[role=button],a,div')).filter(function(e){ var t=e.innerText||''; var r=e.getBoundingClientRect(); return /${WANT}/.test(t) && /${NUM}/.test(t) && t.length < 140 && r.width > 0; }); if(!all.length) return null; all.sort(function(a,b){return a.innerText.length-b.innerText.length;}); var e=all[0]; e.scrollIntoView({block:'center'}); var r=e.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2,t:e.innerText.replace(/\\s+/g,' ').slice(0,80)}; })()`;
    let pos = await s.ev(find); await sleep(600); pos = pos && await s.ev(find);
    console.log('card:', pos ? pos.t : 'NOT FOUND'); if (!pos) throw new Error('7166 card not in the picker');
    await s.realClick(pos.x, pos.y); await sleep(1500);
    await shot('a-picker');
    console.log('spec panel:', (await s.ev('document.body.innerText')).replace(/\s+/g, ' ').replace(/^.*?Spec /, 'Spec ').slice(0, 400));
    const drive = await s.ev(`(function(){ var b=[].slice.call(document.querySelectorAll('button')).filter(function(x){return /^drive /i.test((x.innerText||'').trim());})[0]; if(!b) return null; var r=b.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2,t:b.innerText.trim()}; })()`);
    console.log('drive button:', drive && drive.t); if (drive) await s.realClick(drive.x, drive.y); await sleep(2500);
    await shot('b-setup');
    console.log('setup text has Robot 7166:', /Robot\s+7166/.test(await s.ev('document.body.innerText')), ' result guard active:', await s.ev('!!window.__nixActive'));
    const r = await s.toMatch({ timeoutMs: 120000 }); console.log('match started:', r.ok);
    for (let i = 0; i < 80; i++) { const x = await s.getState(); if (x && x.phase === 'auto' && x.elapsed > 1.5) break; await sleep(250); }
    console.log('mods:', await s.ev('JSON.stringify({models:(globalThis.__nixMods||{}).models,errors:(globalThis.__nixMods||{}).errors,thunder:globalThis.__thuStatus,guard:!!window.__nixActive})'));
    console.log('robot:', await s.ev(`(function(){ var v=(globalThis.__nixGame||{}).view; var r=v&&v.robots&&v.robots[0]; return r?JSON.stringify({team:r.team,alliance:r.alliance}):'?'; })()`));
    console.log('start', JSON.stringify(await st())); await shot('c-start');
    // 1. shoot the preload from the start line
    await s.down('space'); for (let k = 0; k < 5; k++) { await sleep(800); console.log('shoot preload', k, JSON.stringify(await st()), 'hood', await s.ev('JSON.stringify(globalThis.__thuStatus&&globalThis.__thuStatus.hoodDeg)')); if (k === 2) await shot('d-shooting'); } await s.up('space');
    // 2. drive out toward the neutral zone with the intake running
    await s.down('shift'); await s.down('w'); await sleep(1600); console.log('driving out', JSON.stringify(await st()), 'slide', await s.ev('JSON.stringify(globalThis.__thuStatus&&globalThis.__thuStatus.slide)')); await shot('e-intake');
    await sleep(1600); await s.up('w'); await s.down('d'); await sleep(1200); await s.up('d'); await s.down('a'); await sleep(2000); await s.up('a'); await sleep(400);
    console.log('after intake', JSON.stringify(await st())); await s.up('shift');
    // 3. try to shoot while moving (7166 should hold fire above 0.25 m/s)
    const h0 = (await st()).hopper; await s.down('s'); await s.down('space'); await sleep(1500); const h1 = (await st()).hopper; await s.up('space');
    console.log('shoot while driving: hopper', h0, '->', h1, '(should stay about the same)');
    await sleep(1500); await s.up('s'); await sleep(600);
    // 4. stop and shoot
    await s.down('space'); for (let k = 0; k < 6; k++) { await sleep(800); console.log('shoot stopped', k, JSON.stringify(await st())); } await s.up('space');
    await shot('f-end');
    console.log('status', await s.ev('JSON.stringify(globalThis.__thuStatus)'));
  } finally { s.close(); }
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
