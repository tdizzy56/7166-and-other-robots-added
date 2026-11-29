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
const TEAM = +(process.argv[2] || 10989);

(async () => {
  const s = await launch({ size: '900,640', cache: false, hook: STATE });
  try {
    // inject only guard.js (bridge.js needs chrome.runtime.id, which only exists in a real extension)
    await s.send('Page.addScriptToEvaluateOnNewDocument', { source: GUARD });
    await s.goHome();
    await sleep(1500);
    const diag = await s.ev(`JSON.stringify({nixMods:typeof window.__nixMods,nixGame:typeof window.__nixGame,nixBots:typeof window.__nixBots,errs:(window.__nixMods&&window.__nixMods.errors)||null,chunks:window.__nixMods?Object.keys(window.__nixMods.chunks||{}):null,expected:window.__nixMods?window.__nixMods.expected:null,status:document.documentElement.getAttribute('data-nix-status')})`).catch(e => 'diag err ' + e);
    console.log('diag:', diag);
    const set = await s.ev(`(function(){ if(!window.__nixBots) return 'no __nixBots'; window.__nixBots.set({on:true,mine:[${TEAM}],theirs:[]}); return JSON.stringify(window.__nixBots.cfg()); })()`);
    console.log('bots cfg:', set);
    const r = await s.toMatch({ timeoutMs: 90000 });
    console.log('match started:', r.ok);

    let workerRobots = 0, viewRobots = 0;
    for (let i = 0; i < 60; i++) {
      const w = await s.workerEval('self.__st && self.__st.meta && self.__st.meta.robots ? self.__st.meta.robots.length : 0');
      workerRobots = Math.max(workerRobots, ...w.map(x => x.value || 0));
      viewRobots = await s.ev('(window.__nixGame && __nixGame.view && __nixGame.view.robots) ? __nixGame.view.robots.length : 0').catch(() => 0);
      if (workerRobots >= 2 && viewRobots >= 2) break;
      await sleep(300);
    }
    console.log('worker robots:', workerRobots, '| view robots:', viewRobots);
    const dbg = await s.workerEval('JSON.stringify(globalThis.__nixBotDbg||null)');
    console.log('worker __nixBotDbg:', dbg.map(x => x.value || x.err).join(' | '));
    const ok = workerRobots >= 2 && viewRobots >= 2;
    console.log(ok ? `PASS: ${workerRobots} robots in the match (human + bot)` : 'FAIL: bot was not added to the match');
    process.exit(ok ? 0 : 1);
  } finally { s.close(); }
})().catch(e => { console.error(e); process.exit(1); });