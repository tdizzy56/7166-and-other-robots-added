'use strict';
// Screenshot robots in the game's own picker (the studio renderer): selects each team's card and saves a zoomed shot of its 3D preview.
//   node tools/shot-picker.js 254 2910 7558 ...     -> shots/picker-<team>.png
// Uses the local patched game (asset cache), so custom robots show as the mod builds them.
const fs = require('fs'), { launch } = require('./rebuilt-session');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const TEAMS = process.argv.slice(2).filter(x => /^\d+$/.test(x)), SCALE = +(process.env.SCALE || 4);
(async () => {
  fs.mkdirSync('shots', { recursive: true });
  const s = await launch({ size: '1100,760' });
  try {
    await s.goHome(); await s.toMatch({ stopAt: 'setup', timeoutMs: 90000 }); await sleep(1500);
    await s.ev(`(function(){ var b=[].slice.call(document.querySelectorAll('button')).filter(function(x){return /^change$/i.test(x.innerText.trim());})[0]; b.click(); })()`); await sleep(5000);
    for (const team of TEAMS) {
      // the card: the smallest clickable block whose text starts with the team number
      const find = `(function(){ var all=[].slice.call(document.querySelectorAll('button,[role=button],a,div')).filter(function(e){ var t=(e.innerText||'').trim(); var r=e.getBoundingClientRect(); return new RegExp('^${team}\\\\b').test(t) && t.length < 140 && r.width > 120 && r.width < 400; }); if(!all.length) return null; all.sort(function(a,b){return a.getBoundingClientRect().width*a.getBoundingClientRect().height-b.getBoundingClientRect().width*b.getBoundingClientRect().height;}); var e=all[all.length-1]; e.scrollIntoView({block:'center'}); var r=e.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2,l:r.left,t:r.top,w:r.width,h:r.height}; })()`;
      let c = await s.ev(find); if (!c) { console.log(team, 'card not found'); continue; }
      await sleep(400); c = await s.ev(find); await s.realClick(c.x, c.y); await sleep(2800); c = await s.ev(find);
      // the selected card grows a 3D preview above its text: shoot the top part of the card
      const r = await s.send('Page.captureScreenshot', { format: 'png', clip: { x: c.l, y: c.t, width: c.w, height: c.h, scale: SCALE } });
      fs.writeFileSync('shots/picker-' + team + '.png', Buffer.from(r.data, 'base64')); console.log('shots/picker-' + team + '.png', Math.round(c.w) + 'x' + Math.round(c.h));
    }
    console.log('mod errors:', await s.ev('JSON.stringify((globalThis.__nixMods||{}).errors||[])'));
  } finally { s.close(); }
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
