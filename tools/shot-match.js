'use strict';
// Pick a team in the patched game (asset cache), start a match and screenshot the robot: at its start spot, with the intake out, after driving
// into the open, and from the other camera views.   node tools/shot-match.js 27     -> shots/match-<team>-*.png
const fs = require('fs'), { launch } = require('./rebuilt-session'), STATE = require('./state-hook');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const TEAM = process.argv[2] || '27';
(async () => {
  fs.mkdirSync('shots', { recursive: true });
  const s = await launch({ size: '1100,760', hook: STATE });
  const shot = async name => { const f = 'shots/match-' + TEAM + '-' + name + '.png'; await s.shot(f); console.log(f); };
  const clip = async (name, x, y, w, h, scale) => { const r = await s.send('Page.captureScreenshot', { format: 'png', clip: { x, y, width: w, height: h, scale } }); const f = 'shots/match-' + TEAM + '-' + name + '.png'; fs.writeFileSync(f, Buffer.from(r.data, 'base64')); console.log(f); };
  try {
    await s.goHome(); await s.toMatch({ stopAt: 'setup', timeoutMs: 90000 }); await sleep(1500);
    await s.ev(`(function(){ var b=[].slice.call(document.querySelectorAll('button')).filter(function(x){return /^change$/i.test(x.innerText.trim());})[0]; b.click(); })()`); await sleep(5000);
    const find = `(function(){ var all=[].slice.call(document.querySelectorAll('button,[role=button],a,div')).filter(function(e){ var t=(e.innerText||'').trim(); var r=e.getBoundingClientRect(); return new RegExp('^${TEAM}\\\\b').test(t) && t.length < 140 && r.width > 120 && r.width < 400; }); if(!all.length) return null; all.sort(function(a,b){return a.getBoundingClientRect().width*a.getBoundingClientRect().height-b.getBoundingClientRect().width*b.getBoundingClientRect().height;}); var e=all[all.length-1]; e.scrollIntoView({block:'center'}); var r=e.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; })()`;
    let c = await s.ev(find); if (!c) throw new Error('team ' + TEAM + ' not in the picker'); await sleep(400); c = await s.ev(find); await s.realClick(c.x, c.y); await sleep(1500);
    // TURN_MS=<ms>: hold L on the setup screen to turn the robot's starting direction first (to see its other end)
    if (process.env.TURN_MS) { await s.down('l'); await sleep(+process.env.TURN_MS); await s.up('l'); await sleep(600); }
    const drive = await s.ev(`(function(){ var b=[].slice.call(document.querySelectorAll('button')).filter(function(x){return /^drive /i.test((x.innerText||'').trim());})[0]; var r=b.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2,t:b.innerText.trim()}; })()`);
    console.log(drive.t); await s.realClick(drive.x, drive.y); await sleep(2500);
    const r = await s.toMatch({ timeoutMs: 120000 }); console.log('match started:', r.ok);
    for (let i = 0; i < 80; i++) { const x = await s.getState(); if (x && x.phase === 'auto' && x.elapsed > 0.5) break; await sleep(200); }
    await s.down('shift'); await sleep(1200); await clip('a-start', 455, 205, 200, 170, 6);
    // drive out of the trench into the open (blue: +z toward the field middle, then +x), intake still down, and look again
    await s.down('d'); await sleep(900); await s.up('d'); await s.down('w'); await sleep(500); await s.up('w'); await sleep(1200);
    await shot('b-open');
    for (const k of ['v', 'v']) { await s.down(k); await sleep(80); await s.up(k); await sleep(1000); await shot('c-cam' + Date.now() % 1000); }
    await s.up('shift');
    console.log('robot:', JSON.stringify((await s.getState() || {}).pos), 'errors:', await s.ev('JSON.stringify((globalThis.__nixMods||{}).errors||[])'));
  } finally { s.close(); }
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
