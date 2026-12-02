'use strict';
/*
 * Graphics before/after shots and frame times (docs/GRAPHICS-PLAN.md, phase 0).
 *
 *   node tools/gfx-shot.js --preset golden          # graphics on, golden-hour preset
 *   node tools/gfx-shot.js --preset daylight        # graphics on, daylight preset
 *   node tools/gfx-shot.js --preset off             # vanilla reference (Graphics off)
 *
 * Loads mods/extension into a throwaway headless browser (so the real guard.js + patch rules run, not the local
 * asset-cache copies), sets localStorage.nixGfx before the game loads, takes the setup preview and three in-match
 * camera shots, and measures rAF frame times. Output: results/gfx/<preset>/ (png + frame-times.json) and a summary line.
 *
 * Options: --out <dir>, --size WxH (default 1280x760), --scale N (device pixel ratio, default 1),
 *          --seconds N (frame-time window, default 8), --keep-open (do not close the browser).
 */
const fs = require('fs'), path = require('path');
// Chrome no longer loads an extension from the command line; Edge still does (see tools/open-frs.js)
if (!process.env.FRS_BROWSER) {
  const edge = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(p => fs.existsSync(p));
  if (edge) process.env.FRS_BROWSER = edge;
}
const { launch } = require('./rebuilt-session');

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf('--' + name); return i >= 0 ? (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true) : def; };
const preset = String(opt('preset', 'golden'));
const size = String(opt('size', '1280x760')).split('x').map(Number);
const scale = Number(opt('scale', 1));
const seconds = Number(opt('seconds', 8));
const root = path.join(__dirname, '..');
const EXT = path.join(root, 'mods', 'extension');
const OUT = path.resolve(String(opt('out', path.join(root, 'results', 'gfx', preset))));

const sleep = ms => new Promise(r => setTimeout(r, ms));
const PRESETS = Object.assign({ off: { on: false } }, require('./gfx-presets'));
if (!PRESETS[preset]) { console.error('unknown preset "' + preset + '" (off, golden, daylight)'); process.exit(1); }
if (!fs.existsSync(path.join(EXT, 'manifest.json'))) { console.error('mods/extension is missing: run  node tools/build-all.js  first.'); process.exit(1); }
fs.mkdirSync(OUT, { recursive: true });

async function frameTimes(ev, ms) {
  return ev(`new Promise(function(res){
    var t0=performance.now(),last=t0,gaps=[],frames=0;
    function step(now){ frames++; gaps.push(now-last); last=now;
      if(now-t0<${ms}) requestAnimationFrame(step);
      else { gaps.sort(function(a,b){return a-b;}); var sum=gaps.reduce(function(a,b){return a+b;},0);
        res({ frames:frames, ms:Math.round(now-t0), fps:+(1000*frames/(now-t0)).toFixed(1), avg:+(sum/gaps.length).toFixed(2),
              p50:+(gaps[Math.floor(gaps.length*.5)]||0).toFixed(2), p95:+(gaps[Math.floor(gaps.length*.95)]||0).toFixed(2),
              max:+(gaps[gaps.length-1]||0).toFixed(2) }); } }
    requestAnimationFrame(step);
  })`);
}

(async () => {
  const s = await launch({ extension: EXT, cache: false, size: size[0] + ',' + size[1], flags: ['--use-angle=default'] });
  const config = JSON.stringify(JSON.stringify(Object.assign({}, PRESETS[preset], process.env.GFX_OVERRIDE ? JSON.parse(process.env.GFX_OVERRIDE) : {})));
  // localStorage is available at document_start on the site's origin; the guard reads it before the game loads
  await s.send('Page.addScriptToEvaluateOnNewDocument', { source: `try{localStorage.setItem('nixGfx', ${config})}catch(e){}` });
  await s.send('Emulation.setDeviceMetricsOverride', { width: size[0], height: size[1], deviceScaleFactor: scale, mobile: false }).catch(() => { });
  try {
    if (!(await s.goHome())) throw new Error('the site did not load');
    // wait for the mod's own signal: rules chosen + the match scene patched (or a clear failure)
    let status = null;
    for (let i = 0; i < 40; i++) {
      status = await s.ev(`(function(){var S=window.__nixMods||{};return JSON.stringify({rules:S.rules||null,chunks:S.chunks||{},errors:(S.errors||[]).slice(0,3),gfx:window.__nixGfx||null})})()`).catch(() => null);
      const j = status && JSON.parse(status);
      if (j && j.rules && /08a891|patched/.test(JSON.stringify(j.chunks))) break;
      await sleep(500);
    }
    const statusObj = status ? JSON.parse(status) : null;
    console.log('rules:', statusObj && statusObj.rules);
    console.log('gfx  :', statusObj && JSON.stringify({ on: statusObj.gfx && statusObj.gfx.on, preset: statusObj.gfx && statusObj.gfx.preset, sunElev: statusObj.gfx && statusObj.gfx.sunElevDeg }));
    console.log('sets :', statusObj && JSON.stringify(statusObj.chunks));
    if (statusObj && statusObj.errors && statusObj.errors.length) console.log('errors:', statusObj.errors);

    // 1. the setup preview (fixed camera, the most comparable shot)
    const setup = await s.toMatch({ stopAt: 'setup', timeoutMs: 60000 });
    if (!setup.ok) throw new Error('could not reach the setup screen');
    await sleep(1500);
    await s.shot(path.join(OUT, 'setup.png'));
    const setupFrames = await frameTimes(s.ev, seconds * 1000);
    console.log('setup', JSON.stringify(setupFrames));
    await s.send('Emulation.setDeviceMetricsOverride', { width: size[0], height: size[1], deviceScaleFactor: 2, mobile: false });
    await sleep(900); await s.shot(path.join(OUT, 'setup@2x.png'));
    await s.send('Emulation.setDeviceMetricsOverride', { width: size[0], height: size[1], deviceScaleFactor: scale, mobile: false });
    await sleep(500);

    // 2. start the match; take three camera angles once the countdown is running
    const m = await s.toMatch({ timeoutMs: 90000 });
    if (!m.ok) throw new Error('could not start a match');
    await sleep(1200);
    const matchFrames = await frameTimes(s.ev, seconds * 1000);
    console.log('match', JSON.stringify(matchFrames));
    const shots = ['match-cam1.png', 'match-cam2.png', 'match-cam3.png'];
    for (let i = 0; i < shots.length; i++) {
      await s.shot(path.join(OUT, shots[i]));
      await s.tap('v');
      await sleep(700);
    }
    const info = await s.ev(`(function(){var c=document.createElement('canvas');var gl=c.getContext('webgl2')||c.getContext('webgl');var d=gl&&gl.getExtension('WEBGL_debug_renderer_info');return gl?gl.getParameter(d?d.UNMASKED_RENDERER_WEBGL:gl.RENDERER):'no webgl'})()`).catch(() => 'unknown');
    const after = JSON.parse(await s.ev(`(function(){var S=window.__nixMods||{};return JSON.stringify({chunks:S.chunks||{},errors:(S.errors||[]).slice(0,3)})})()`));
    console.log('sets after the match:', JSON.stringify(after.chunks));
    const sceneMarker = await s.ev(`!!window.__nixGfxScene`).catch(() => false);
    console.log("DBG " + await s.ev("JSON.stringify(window.__nixPostDbg||null)").catch(() => "?"));
    const scenePatched = sceneMarker || Object.keys(after.chunks).some(k => /^1tczjl_b52ugt/.test(k) && /^patched/.test(after.chunks[k]));
    if (PRESETS[preset].on && !scenePatched) throw new Error('the match scene edits were not applied: ' + JSON.stringify(after));
    const report = { preset, config: PRESETS[preset], when: new Date().toISOString(), viewport: { width: size[0], height: size[1], scale }, gpu: info, status: Object.assign({}, statusObj, { after }), setupFrames, matchFrames };
    fs.writeFileSync(path.join(OUT, 'frame-times.json'), JSON.stringify(report, null, 1));
    console.log('gpu  :', info);
    console.log('wrote', OUT);
  } finally {
    if (!opt('keep-open', false)) s.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
