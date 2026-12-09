'use strict';
// Dev helper: opens the singleplayer setup screen (with the extension's guard.js and optionally a bots config), prints the starting-spot
// map's own robot marker markup and saves a screenshot, so the bot picker can be styled to match the game.
//   node tools/dev-setup-map.js [out.png] [--bots]
const fs = require('fs'), path = require('path');
const { launch } = require('./rebuilt-session');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const EXT = path.join(__dirname, '..', 'mods', 'extension'), out = process.argv.find(a => /\.png$/.test(a)) || path.join(__dirname, '..', 'shots', 'setup-map.png');
const PAGE = `(function () {
  var svg = document.querySelector('svg.touch-none'); if (!svg) return 'no svg';
  var NL = String.fromCharCode(10);
  return [].slice.call(svg.querySelectorAll('g[transform]')).filter(function (x) { return /rotate/.test(x.getAttribute('transform')); })
    .map(function (x) { return x.outerHTML; }).join(NL + '---' + NL);
})()`;
(async () => {
  const s = await launch({ size: '1400,900', cache: false });
  try {
    await s.send('Page.addScriptToEvaluateOnNewDocument', { source: fs.readFileSync(path.join(EXT, 'guard.js'), 'utf8') });
    await s.goHome();
    if (process.argv.includes('--bots')) await s.ev('localStorage.setItem("nixBots",JSON.stringify({on:true,mine:[254,1678],theirs:[1323,971,2910],pos:{},diff:{}}))');
    await s.goHome(); await sleep(2000);
    await s.ev('__rb.click("^single.?player$")'); await sleep(4000);
    console.log(await s.ev(PAGE));
    fs.mkdirSync(path.dirname(out), { recursive: true }); await s.shot(out); console.log('shot', out);
  } finally { await s.close(); }
})().catch(e => { console.error(e); process.exit(1); });
