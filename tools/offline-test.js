'use strict';
// Does single-player work from the on-disk cache alone?   node tools/offline-test.js warm      (online: fills cache/ for the live build, starts a solo match)
//                                                         node tools/offline-test.js offline   (every request not on disk fails like a dead connection; starts a solo match)
// Prints how many files came from disk, which requests failed, and whether a match started. Vanilla game (no mods): this tests the game files, not our patches.
process.env.NOPATCH = '1';
const mode = process.argv[2] === 'offline' ? 'offline' : 'warm';
if (mode === 'offline') process.env.NIX_OFFLINE = '1';
const { launch } = require('./rebuilt-session'), cache = require('./asset-cache');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  if (mode === 'warm') console.log(JSON.stringify(await cache.checkNow(m => console.log(m))));
  const s = await launch({ size: '1100,760' });
  let res = null, err = '';
  try { await s.goHome(); await sleep(1500); res = await s.toMatch({ timeoutMs: 90000 }); await sleep(8000); } catch (e) { err = String(e && e.message || e); }
  let text = ''; try { text = String(await s.ev('document.body.innerText')).replace(/\s+/g, ' ').slice(0, 160); } catch (e) { }
  const st = cache.stats();
  console.log(mode, '| match start:', JSON.stringify(res), err ? '| error: ' + err : '', '| page: ' + text);
  console.log('files from disk', st.hit, '| fetched', st.miss, '| faked', st.faked, '| failed', st.failed.length);
  [...new Set(st.failed)].slice(0, 25).forEach(f => console.log('  FAILED ' + f));
  s.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
