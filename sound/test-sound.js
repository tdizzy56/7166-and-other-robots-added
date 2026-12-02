'use strict';
/*
 * Sound demo: run a match with the patched game (served by asset-cache, which
 * exposes window.__nixGame) and the sound engine (sound/ext-sound.js) injected
 * into the page, then drive a short scripted demo and check the engine came up,
 * loaded its buffers and ticked without errors.
 *
 *   node sound/test-sound.js
 *
 * The unpacked extension can't be loaded via --load-extension on modern Chrome
 * (removed), so this injects ext-sound.js directly and hands it the sound bytes
 * inline (window.__nixSoundData, base64) — the HTTPS game page's CSP blocks
 * fetching them over the network. Audio is muted by the launcher but Web Audio
 * still runs (--autoplay-policy=no-user-gesture-required), so this verifies the
 * wiring and that the ticker reads the real game.view without throwing; it does
 * not check speaker output.
 */
const fs = require('fs'), path = require('path');
const { launch } = require('./rebuilt-session');
const STATE = require('./state-hook');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SOUNDS = path.join(__dirname, 'sounds');
const ENGINE = fs.readFileSync(path.join(__dirname, 'ext-sound.js'), 'utf8');

// base64 of every bundled sound, keyed by file name (what the engine loads)
const SOUND_DATA = {};
for (const f of fs.readdirSync(SOUNDS)) {
  if (/\.(wav|mp3)$/.test(f)) SOUND_DATA[f] = fs.readFileSync(path.join(SOUNDS, f)).toString('base64');
}

(async () => {
  const s = await launch({ size: '900,640', hook: STATE, flags: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    // inject the engine at document start, with the sound bytes inline (base is a
    // truthy placeholder; the data path is used instead of fetch)
    const prelude = `window.__nixSoundBase='http://inline/sounds/';window.__nixSoundData=${JSON.stringify(SOUND_DATA)};\n`;
    await s.send('Page.addScriptToEvaluateOnNewDocument', { source: prelude + ENGINE });
    await s.goHome();
    const r = await s.toMatch({ timeoutMs: 90000 });
    console.log('match started:', r.ok);

    for (let i = 0; i < 50; i++) { const st = await s.getState().catch(() => null); if (st && st.phase === 'auto' && st.elapsed > 1.0) break; await sleep(200); }
    await s.ev('window.__nixSound && window.__nixSound.resume()').catch(() => {});

    // short scripted demo: drive, intake, then shoot
    await s.down('w'); await sleep(1200);
    await s.down('shift'); await sleep(1200);
    await s.up('shift'); await s.up('w');
    await s.down('space'); await sleep(1500); await s.up('space');
    await sleep(800);

    const snd = await s.ev('window.__nixSound ? window.__nixSound.state() : null');
    const st = await s.getState().catch(() => null);
    console.log('sound engine:', JSON.stringify(snd));
    console.log('robot moved to:', st && st.pos && st.pos.map(v => +v.toFixed(2)).join(','), '| phase', st && st.phase);

    const loaded = snd && snd.loaded ? snd.loaded.length : 0;
    const soundErrs = (snd && snd.errors) || [];
    const ok = snd && snd.ctx === 'running' && loaded >= 15 && soundErrs.length === 0 && snd.voices > 0;
    console.log(ok
      ? `PASS: ctx=${snd.ctx}, ${loaded} buffers loaded, ${snd.voices} voices, no sound errors`
      : `FAIL: ctx=${snd && snd.ctx}, loaded=${loaded}, voices=${snd && snd.voices}, errors=${JSON.stringify(soundErrs)}`);
    process.exit(ok ? 0 : 1);
  } finally {
    s.close();
  }
})().catch(e => { console.error(e); process.exit(1); });