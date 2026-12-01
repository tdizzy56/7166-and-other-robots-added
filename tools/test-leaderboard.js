'use strict';
// End-to-end check of the mod's leaderboard against tools/leaderboard-mock.js: build the extension with the mock's address, open the BOARD
// panel on the setup screen, play a full singleplayer match, submit it from the card at the end, and check the mock got it.
//   node tools/test-leaderboard.js      (rebuilds mods/extension with the mock's address: run tools/build-all.js again afterwards)
const { chromium } = require('playwright'), { execFileSync } = require('child_process');
const path = require('path'), fs = require('fs'), os = require('os'), mock = require('./leaderboard-mock');
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = path.join(__dirname, '..'), EXT = path.join(ROOT, 'mods', 'extension');
(async () => {
  fs.mkdirSync(path.join(ROOT, 'shots'), { recursive: true });
  const m = await mock.start(8787, [{ player: 'Seed One', team: 254, robot: 'Cheesy', score: 120, opponent: 40 }, { player: 'Seed Two', team: 7166, robot: 'Grapefruit', score: 90, opponent: 60, mode: 'bots' }]);
  const cfg = path.join(os.tmpdir(), 'lb-test.json'); fs.writeFileSync(cfg, JSON.stringify({ url: m.url, key: 'test-anon-key' }));
  execFileSync('node', [path.join(__dirname, 'build-diff-extension.js')], { cwd: ROOT, env: Object.assign({}, process.env, { LEADERBOARD_JSON: cfg, REMOTE_MODELS: '1', EXT_SHELL: '7166', EXT_VERSION: process.env.EXT_VERSION || '0.9.0' }), stdio: 'ignore' });
  fs.rmSync(path.join(EXT, '_metadata'), { recursive: true, force: true });
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'frs-lb-')), { channel: 'chromium', headless: true, viewport: { width: 1200, height: 800 }, args: ['--disable-extensions-except=' + EXT, '--load-extension=' + EXT] });
  const page = await ctx.newPage(); page.on('pageerror', e => { if (!/#418/.test(String(e))) console.log('pageerror:', String(e).slice(0, 200)); });
  const click = re => page.evaluate(src => { const R = new RegExp(src, 'i'); const b = [...document.querySelectorAll('button,a,[role=button]')].find(x => R.test((x.innerText || '').trim()) && x.getBoundingClientRect().width > 0); if (b) { b.click(); return true; } return false; }, re);
  try {
    await page.goto('https://rebuilt.frsim.com/', { waitUntil: 'domcontentloaded' }); await sleep(9000); await click('^single\\s*player'); await sleep(5000);
    console.log('status:', await page.evaluate(() => (document.getElementById('nix-mods-badge') || {}).innerText), '| BOARD button:', await page.evaluate(() => !!document.getElementById('nix-lb-btn')));
    await page.evaluate(() => document.getElementById('nix-lb-btn').click()); await sleep(2500);
    console.log('board rows:', await page.evaluate(() => document.querySelectorAll('#nix-lb-panel .lb-e:not(.h)').length), '|', await page.evaluate(() => [...document.querySelectorAll('#nix-lb-panel .lb-e:not(.h)')].map(e => e.innerText.replace(/\s+/g, ' ')).join(' / ')));
    await page.screenshot({ path: 'shots/lb-board-before.png' });
    await page.keyboard.press('Escape'); await sleep(500);
    await click('^start match$'); const t0 = Date.now();
    let cardUp = false; for (let i = 0; i < 130; i++) { await sleep(2000); cardUp = await page.evaluate(() => !!document.getElementById('nix-lb-card')); if (cardUp) break; }
    console.log('end-of-match card:', cardUp, 'after', Math.round((Date.now() - t0) / 1000), 's |', await page.evaluate(() => { const c = document.getElementById('nix-lb-card'); return c ? c.innerText.replace(/\s+/g, ' ') : '-'; }));
    if (cardUp) {
      await page.fill('#nix-lb-card input', 'Test Driver'); await page.click('#nix-lb-card .lb-go:not(.sec)'); await sleep(2500);
      console.log('after submit:', await page.evaluate(() => document.querySelector('#nix-lb-card .lb-st').textContent), '| mock got:', JSON.stringify(m.rows[m.rows.length - 1] && Object.fromEntries(Object.entries(m.rows[m.rows.length - 1]).filter(([k]) => k !== 'details'))));
      await page.screenshot({ path: 'shots/lb-card.png' });
      await page.click('#nix-lb-card .lb-go.sec'); await sleep(2500);
      console.log('board after:', await page.evaluate(() => [...document.querySelectorAll('#nix-lb-panel .lb-e:not(.h)')].map(e => e.innerText.replace(/\s+/g, ' ')).join(' / ')));
      await page.screenshot({ path: 'shots/lb-board-after.png' });
    }
    console.log('mod errors:', await page.evaluate(() => JSON.stringify((globalThis.__nixMods || {}).errors || [])));
  } finally { await ctx.close(); m.close(); }
})().catch(e => { console.error('FAILED', e); process.exit(1); });
