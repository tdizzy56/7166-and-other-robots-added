'use strict';
// Close-up look at 7166 in the game: picker preview (zoomed), then in a match after driving out with the intake down. Checks that the bumper numbers
// and the hopper net are drawn.   node tools/test-7166-look.js     -> shots/7166-look-*.png
const fs = require('fs'), { launch } = require('./rebuilt-session'), STATE = require('./state-hook');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  fs.mkdirSync('shots', { recursive: true });
  const s = await launch({ size: '1100,760', hook: STATE });
  const clip = async (name, x, y, w, h, scale) => { const r = await s.send('Page.captureScreenshot', { format: 'png', clip: { x, y, width: w, height: h, scale: scale || 2 } }); fs.writeFileSync('shots/7166-look-' + name + '.png', Buffer.from(r.data, 'base64')); console.log('shot: shots/7166-look-' + name + '.png'); };
  try {
    await s.goHome(); await s.toMatch({ stopAt: 'setup', timeoutMs: 90000 }); await sleep(1500);
    await s.ev(`(function(){ var b=[].slice.call(document.querySelectorAll('button')).filter(function(x){return /^change$/i.test(x.innerText.trim());})[0]; b.click(); })()`); await sleep(5000);
    const find = `(function(){ var all=[].slice.call(document.querySelectorAll('button,[role=button],a,div')).filter(function(e){ var t=e.innerText||''; var r=e.getBoundingClientRect(); return /Grapefruit/.test(t) && /7166/.test(t) && t.length < 140 && r.width > 0; }); if(!all.length) return null; all.sort(function(a,b){return a.innerText.length-b.innerText.length;}); var e=all[0]; e.scrollIntoView({block:'center'}); var r=e.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2,l:r.left,t:r.top,w:r.width,h:r.height}; })()`;
    let c = await s.ev(find); await sleep(600); c = await s.ev(find); await s.realClick(c.x, c.y); await sleep(3500);
    const cv = await s.ev(`(function(){ var best=null; [].slice.call(document.querySelectorAll('canvas')).forEach(function(cv){ var e=cv, t=''; for(var i=0;i<8&&e;i++){ t=e.innerText||''; if(/7166/.test(t)&&/Grapefruit/.test(t)) break; e=e.parentElement; } var r=cv.getBoundingClientRect(); if(/7166/.test(t)&&r.width>50&&(!best||r.width<best.w)) best={l:r.left,t:r.top,w:r.width,h:r.height}; }); return best; })()`);
    { const card = await s.ev(find); await clip('a-picker', card.l + 4, card.t + 6, card.w - 8, card.h * 0.62, 6); }   // the card's robot preview, zoomed
    const drive = await s.ev(`(function(){ var b=[].slice.call(document.querySelectorAll('button')).filter(function(x){return /^drive /i.test((x.innerText||'').trim());})[0]; var r=b.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; })()`);
    await s.realClick(drive.x, drive.y); await sleep(2500);
    const r = await s.toMatch({ timeoutMs: 120000 }); console.log('match started:', r.ok);
    for (let i = 0; i < 80; i++) { const x = await s.getState(); if (x && x.phase === 'auto' && x.elapsed > 0.5) break; await sleep(200); }
    await sleep(800); await s.shot('shots/7166-look-b-start.png'); console.log('shot: shots/7166-look-b-start.png');
    await s.down('shift'); await sleep(1200); await clip('b-zoom', 455, 205, 200, 170, 6); await s.up('shift');   // the robot at its start spot, intake out
    // what the robot shows besides our model: the game's bumper (with numbers) and the net
    console.log('bumper numbers:', await s.ev(`(function(){ var R=globalThis.__thuR; if(!R) return 'no build'; var out=[]; R.root.traverse(function(o){ if(o.name!=='bumperNumbers') return; var chain=[], p=o.parent; while(p&&chain.length<6){ chain.push(p.name||p.type); p=p.parent; } var n=0, vis=0; o.traverse(function(m){ if(m.isMesh){ n++; if(m.visible) vis++; } }); out.push({parents:chain.join(' < '), meshes:n, visible:vis}); }); return JSON.stringify(out); })()`));
    console.log('kept game meshes:', await s.ev(`(function(){ var R=globalThis.__thuR; if(!R) return 'no build'; var out={}; R.root.traverse(function(o){ if(!o.isMesh||!o.visible) return; var p=o, inModel=false; while(p){ if(p.name==='thunder-model'){inModel=true;break;} p=p.parent; } if(inModel) return; var k=o.name||(o.parent&&o.parent.name)||'?'; out[k]=(out[k]||0)+1; }); return JSON.stringify(out); })()`));
    // intake down and drive a little so the slide is out
    await s.down('shift'); await s.down('s'); await sleep(700); await s.up('s'); await sleep(900);
    await s.shot('shots/7166-look-c-intake.png'); console.log('shot: shots/7166-look-c-intake.png');
    for (const k of ['v', 'v', 'v']) { await s.down(k); await sleep(80); await s.up(k); await sleep(900); await s.shot('shots/7166-look-d-cam-' + k + Date.now() % 1000 + '.png'); }
    console.log('camera shots:', fs.readdirSync('shots').filter(f => /7166-look-d-cam/.test(f)).join(' ')); await s.up('shift');
    console.log('status', await s.ev('JSON.stringify(globalThis.__thuStatus)'));
  } finally { s.close(); }
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
