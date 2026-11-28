'use strict';
// Print SPIKE (293)'s physics spec as the patched game built it: drawer hull pieces (solid or fuel-only), bowl, turntable, turret column.   node tools/test-293-spec.js
const { launch } = require('./rebuilt-session');
(async () => { const s = await launch({ size: '900,700' }); try { await s.goHome(); await new Promise(r => setTimeout(r, 5000));
  const out = await s.ev(`(function(){var r=globalThis.__nixRoster,m=globalThis.__nixMods;var b=r&&r.find(function(e){return e.number===293});if(!b)return 'no 293; errors '+JSON.stringify(m&&m.errors);
   return JSON.stringify({errors:m&&m.errors,hull:b.hull.filter(function(h){return h.rides==='slide'}).map(function(h){return [h.name,+(h.centre[1]-h.half[1]).toFixed(3),+(h.centre[1]+h.half[1]).toFixed(3),!!h.fuelOnly]}),bowl:[b.hopper.bowlWall.cx,b.hopper.bowlWall.cz,b.hopper.bowlWall.radius],turntable:[b.feed.turntable.x,b.feed.turntable.z],pillar:b.hopper.pillars,seats:b.preloadSeats.length})})()`);
  console.log(out); if (/^no 293/.test(out) || /"errors":\[[^\]]/.test(out)) { console.error('FAIL: SPIKE missing or the mods reported errors'); process.exitCode = 1; }
} finally { s.close(); } process.exit(process.exitCode || 0); })().catch(e => { console.error(e); process.exit(1); });
