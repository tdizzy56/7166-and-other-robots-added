'use strict';
/*
 * Bots smoke test: load guard.js into the live game (cache:false, the real
 * extension path), add one bot on our alliance, start a match and check the
 * physics worker actually created the extra robot.
 *
 *   node tools/test-bots.js [team=10989]
 */
const fs = require('fs'), path = require('path');
const { launch } = require('./rebuilt-session');
const STATE = require('./state-hook');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const EXT = path.join(__dirname, '..', 'mods', 'extension');
const BRIDGE = fs.readFileSync(path.join(EXT, 'bridge.js'), 'utf8');
const GUARD = fs.readFileSync(path.join(EXT, 'guard.js'), 'utf8');
const FULL = process.argv.includes('--full'), TEAM = +(process.argv.find(a => /^d+$/.test(a)) || 10989);   // --full: 3 v 3 (you + 2 bots against 3 bots), also checks the start poses

(async () => {
  const s = await launch({ size: '900,640', cache: false, hook: STATE });
  try {
    // inject only guard.js (bridge.js needs chrome.runtime.id, which only exists in a real extension)
    await s.send('Page.addScriptToEvaluateOnNewDocument', { source: GUARD });
    await s.goHome();
    await sleep(1500);
    const diag = await s.ev(`JSON.stringify({nixMods:typeof window.__nixMods,nixGame:typeof window.__nixGame,nixBots:typeof window.__nixBots,errs:(window.__nixMods&&window.__nixMods.errors)||null,chunks:window.__nixMods?Object.keys(window.__nixMods.chunks||{}):null,expected:window.__nixMods?window.__nixMods.expected:null,status:document.documentElement.getAttribute('data-nix-status')})`).catch(e => 'diag err ' + e);
    console.log('diag:', diag);
    const set = await s.ev(`(function(){ if(!window.__nixBots) return 'no __nixBots'; window.__nixBots.set(${FULL ? "{on:true,mine:[254,1678],theirs:[1323,971,2910]}" : `{on:true,mine:[${TEAM}],theirs:[]}`}); return JSON.stringify(window.__nixBots.cfg()); })()`);
    console.log('bots cfg:', set);
    const r = await s.toMatch({ timeoutMs: 90000 });
    console.log('match started:', r.ok);

    let workerRobots = 0, viewRobots = 0;
    for (let i = 0; i < 60; i++) {
      const w = await s.workerEval('self.__st && self.__st.meta && self.__st.meta.robots ? self.__st.meta.robots.length : 0');
      workerRobots = Math.max(workerRobots, ...w.map(x => x.value || 0));
      viewRobots = await s.ev('(window.__nixGame && __nixGame.view && __nixGame.view.robots) ? __nixGame.view.robots.length : 0').catch(() => 0);
      if (workerRobots >= (FULL ? 6 : 2) && viewRobots >= (FULL ? 6 : 2)) break;
      await sleep(300);
    }
    console.log('worker robots:', workerRobots, '| view robots:', viewRobots);
    const dbg = await s.workerEval('JSON.stringify(globalThis.__nixBotDbg||null)');
    console.log('worker __nixBotDbg:', dbg.map(x => x.value || x.err).join(' | '));
    let ok = workerRobots >= (FULL ? 6 : 2) && viewRobots >= (FULL ? 6 : 2);
    if (FULL && ok) {   // no two robots may start overlapping (their bumper boxes are about 0.9 m, so centres must be well apart)
      const poses = JSON.parse(await s.ev('JSON.stringify(__nixGame.view.robots.map(r=>({id:r.id,x:r.pos[0],z:r.pos[2]})))')); let min = 1e9;
      for (let i = 0; i < poses.length; i++) for (let j = i + 1; j < poses.length; j++) min = Math.min(min, Math.hypot(poses[i].x - poses[j].x, poses[i].z - poses[j].z));
      console.log('closest pair of robot centres: ' + min.toFixed(2) + ' m'); ok = min > 0.9;
    }
    console.log(ok ? `PASS: ${workerRobots} robots in the match (human + bot)` : 'FAIL: bot was not added to the match');
    process.exit(ok ? 0 : 1);
  } finally { s.close(); }
})().catch(e => { console.error(e); process.exit(1); });