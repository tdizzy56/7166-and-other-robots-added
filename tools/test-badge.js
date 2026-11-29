'use strict';
/* Mimic launch-edge (cache on, inject bridge+guard) and print what the badge sees. */
const fs = require('fs'), path = require('path');
const { launch } = require('./rebuilt-session');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const EXT = path.join(__dirname, '..', 'mods', 'extension');
const BRIDGE = fs.readFileSync(path.join(EXT, 'bridge.js'), 'utf8');
const GUARD = fs.readFileSync(path.join(EXT, 'guard.js'), 'utf8');

(async () => {
  const s = await launch({ size: '900,640', cache: true });
  try {
    await s.send('Page.addScriptToEvaluateOnNewDocument', { source: BRIDGE + '\n' + GUARD });
    await s.goHome();
    await sleep(6000);
    const d = await s.ev(`JSON.stringify({chunks:window.__nixMods?window.__nixMods.chunks:null,expected:window.__nixMods?window.__nixMods.expected:null,status:document.documentElement.getAttribute('data-nix-status')})`).catch(e => 'err ' + e);
    console.log('badge state:', d);
    process.exit(0);
  } finally { s.close(); }
})().catch(e => { console.error(e); process.exit(1); });