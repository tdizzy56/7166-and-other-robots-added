'use strict';
// Cheap game-update check: asks the live game which build it is serving and compares with the build our published rules were made for.
//   node tools/watch-build.js          prints one line; exit 0 = same build, exit 10 = the game has changed, exit 1 = could not check
// In GitHub Actions it also writes changed / live / mine to $GITHUB_OUTPUT.
const fs = require('fs'), path = require('path');
(async () => {
  const mine = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'dist', 'patches.json'), 'utf8')).build;
  const r = await fetch('https://rebuilt.frsim.com/version', { headers: { 'user-agent': 'frs-mods-watcher' } });
  if (!r.ok) throw new Error('version endpoint answered ' + r.status);
  const live = (await r.json()).build;
  if (!live) throw new Error('no build id in the answer');
  const changed = live !== mine;
  console.log((changed ? 'CHANGED' : 'same') + ' live=' + live.slice(0, 8) + ' ours=' + String(mine).slice(0, 8));
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, 'changed=' + changed + '\nlive=' + live + '\nmine=' + mine + '\n');
  process.exit(changed ? 10 : 0);
})().catch(e => { console.error('could not check: ' + e.message); process.exit(1); });
