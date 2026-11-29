'use strict';
/*
 * Open Microsoft Edge with the rebuilt extension and keep the window open.
 *   node tools/launch-edge.js            (visible Edge window; close it to exit)
 *
 * Tries the real unpacked load first (--load-extension). Modern Edge/Chrome (137+)
 * removed that switch, so if the content script did not inject, this falls back to
 * injecting the extension's own bridge.js + guard.js at document start — the mods
 * then apply exactly as the unpacked extension would, just without the toolbar icon.
 */
const fs = require('fs'), path = require('path');
const { launch } = require('./rebuilt-session');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const EXT = path.join(__dirname, '..', 'mods', 'extension');
const BRIDGE = fs.readFileSync(path.join(EXT, 'bridge.js'), 'utf8');
const GUARD = fs.readFileSync(path.join(EXT, 'guard.js'), 'utf8');

(async () => {
  // FRS_BROWSER picks Edge; FRC_VISIBLE=1 (set by the caller) opens a normal window.
  // Unmute + allow audio autoplay so the sound engine is actually audible (a click also unlocks it).
  const s = await launch({ size: '1280,900', extension: EXT, muteAudio: false, flags: ['--autoplay-policy=no-user-gesture-required'] });
  const probe = () => s.ev(`JSON.stringify({ extId: document.documentElement.getAttribute('data-nix-ext-id'), nixMods: typeof window.__nixMods, nixGame: typeof window.__nixGame })`).catch(() => null);
  try {
    await s.goHome();
    await sleep(5000);
    let d = await probe();
    console.log('load via --load-extension:', d);
    if (!d || JSON.parse(d).nixMods === 'undefined') {
      console.log('--load-extension blocked; injecting bridge.js + guard.js at document start');
      await s.send('Page.addScriptToEvaluateOnNewDocument', { source: BRIDGE + '\n' + GUARD });
      await s.goHome();
      await sleep(6000);
      d = await probe();
      console.log('after injection:', d);
    }
    const ok = d && JSON.parse(d).nixMods !== 'undefined';
    console.log(ok ? 'Edge is up with the rebuilt mods loaded. Close the window to exit.' : 'Mods did not load; see diagnostics above.');
    setInterval(() => {}, 1 << 30);   // keep the window open
  } catch (e) {
    console.error(e);
    s.close();
    process.exit(1);
  }
})().catch(e => { console.error(e); process.exit(1); });