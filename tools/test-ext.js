'use strict';
// End-to-end check of the built extension, loaded unpacked in Playwright's Chromium: the mods load, the FIM robots are in the roster, there is
// no CAD button, 7166 and the FIM robots draw, and the result guard is on with a FIM robot.   node tools/test-ext.js [extDir=mods/extension]
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), os = require('os');
const EXT = path.resolve(process.argv[2] || path.join(__dirname, '..', 'mods', 'extension'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  fs.mkdirSync('shots', { recursive: true });
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'frs-ext-')), { channel: 'chromium', headless: true, viewport: { width: 1200, height: 800 }, deviceScaleFactor: 2, args: ['--disable-extensions-except=' + EXT, '--load-extension=' + EXT] });
  const page = await ctx.newPage(); page.on('pageerror', e => { if (!/#418/.test(String(e))) console.log('pageerror:', String(e).slice(0, 200)); });
  const click = re => page.evaluate(src => { const R = new RegExp(src, 'i'); const b = [...document.querySelectorAll('button,a,[role=button]')].find(x => R.test((x.innerText || '').trim()) && x.getBoundingClientRect().width > 0); if (b) { b.click(); return true; } return false; }, re);
  const toSetup = async () => { await page.goto('https://rebuilt.frsim.com/', { waitUntil: 'domcontentloaded' }); await sleep(9000); await click('^single\\s*player'); await sleep(4000); };
  const card = team => page.evaluate(n => { const all = [...document.querySelectorAll('button,[role=button],a,div')].filter(e => { const t = (e.innerText || '').trim(), r = e.getBoundingClientRect(); return new RegExp('^' + n + '\\b').test(t) && t.length < 140 && r.width > 120 && r.width < 400; }); if (!all.length) return null; all.sort((a, b) => a.getBoundingClientRect().width * a.getBoundingClientRect().height - b.getBoundingClientRect().width * b.getBoundingClientRect().height); const e = all[all.length - 1]; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, l: r.left, t: r.top, w: r.width, h: r.height }; }, team);
  const pick = async team => { await click('^change$'); await sleep(5000); let c = await card(team); if (!c) return null; await sleep(500); c = await card(team); await page.mouse.click(c.x, c.y); await sleep(3500); return await card(team); };
  const shoot = async (c, name) => { for (const k of [1, 2, 3, 4, 5, 6, 7, 8]) { await page.screenshot({ path: 'shots/ext-' + name + '-' + k + '.png', clip: { x: c.l, y: c.t, width: c.w, height: c.h * 0.72 } }); await sleep(700); } };
  try {
    await page.goto('https://rebuilt.frsim.com/', { waitUntil: 'domcontentloaded' }); await sleep(4000); await toSetup();
    console.log('status:', await page.evaluate(() => { const e = document.getElementById('nix-mods-badge'); return e && e.innerText; }), '| errors:', await page.evaluate(() => JSON.stringify((globalThis.__nixMods || {}).errors || [])));
    console.log('FIM robots in the roster:', await page.evaluate(() => (globalThis.__nixRoster || []).filter(e => [27, 3668, 6090, 2767, 2586, 2337, 8280, 3538, 7197, 4327].includes(e.number)).map(e => e.number).join(' ')));
    console.log('CAD button:', await page.evaluate(() => { const b = document.getElementById('nix-cad-btn') || [...document.querySelectorAll('button')].find(x => /^cad$/i.test((x.innerText || '').trim())); return b ? 'PRESENT' : 'gone'; }));
    // the mod's leaderboard: the BOARD button opens the board and it loads from the configured project
    const lb = await page.evaluate(() => !!document.getElementById('nix-lb-btn'));
    if (lb) { await page.evaluate(() => document.getElementById('nix-lb-btn').click()); await sleep(4000);
      console.log('leaderboard board:', await page.evaluate(() => { const p = document.getElementById('nix-lb-panel'); return p ? (p.querySelector('.lb-list') || p).innerText.replace(/\s+/g, ' ').slice(0, 160) : 'no panel'; }));
      await page.screenshot({ path: 'shots/ext-board.png' }); await page.keyboard.press('Escape'); await sleep(500); }
    else console.log('leaderboard: BOARD button missing');
    for (const team of ['7166', '3538', '2767']) { await toSetup(); const c = await pick(team); let model = '-'; for (let i = 0; i < 30 && c; i++) { model = await page.evaluate(n => ((globalThis.__nixMods || {}).models || {})[n] || '-', team); if (model !== '-' || !/^(7166|2767)$/.test(team)) break; await sleep(500); }   // the CAD models load in the background
      console.log('picked', team + ':', c ? 'ok' : 'NOT FOUND', '| model:', model); if (c) await shoot(c, team); }
    // a FIM robot: the result guard must be on once it is picked
    await toSetup(); await pick('3668'); await click('^drive '); await sleep(2500);
    console.log('result guard with 3668 picked:', await page.evaluate(() => !!window.__nixActive));
  } finally { await ctx.close(); }
})().catch(e => { console.error('FAILED', e); process.exit(1); });
