'use strict';
// End-to-end check of the Robot CAD panel with the built extension loaded unpacked (Playwright's Chromium): open the setup screen, press CAD,
// upload a .glb for a team, reload, pick that team and check the CAD is drawn; plus the FIM robots in the picker and the result guard.
//   node tools/test-cad-upload.js <file.glb> [team=2586] [extDir=mods/extension]      -> shots/cad-*.png
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), os = require('os');
const GLB = process.argv[2], TEAM = process.argv[3] || '2586', EXT = path.resolve(process.argv[4] || path.join(__dirname, '..', 'mods', 'extension'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
if (!GLB || !fs.existsSync(GLB)) { console.error('usage: node tools/test-cad-upload.js <file.glb> [team] [extDir]'); process.exit(1); }
(async () => {
  fs.mkdirSync('shots', { recursive: true });
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'frs-cad-')), { channel: 'chromium', headless: true, viewport: { width: 1200, height: 800 }, args: ['--disable-extensions-except=' + EXT, '--load-extension=' + EXT] });
  const page = await ctx.newPage(); page.on('pageerror', e => { if (!/Minified React error #418/.test(String(e))) console.log('pageerror:', String(e).slice(0, 200)); });
  const click = re => page.evaluate(src => { const R = new RegExp(src, 'i'); const b = [...document.querySelectorAll('button,a,[role=button]')].find(x => R.test((x.innerText || '').trim()) && x.getBoundingClientRect().width > 0); if (b) { b.click(); return true; } return false; }, re);
  const toSetup = async () => { await page.goto('https://rebuilt.frsim.com/', { waitUntil: 'domcontentloaded' }); await sleep(9000); await click('^single\\s*player'); await sleep(4000); };
  const pick = async team => {
    await click('^change$'); await sleep(5000);
    const c = await page.evaluate(n => { const all = [...document.querySelectorAll('button,[role=button],a,div')].filter(e => { const t = (e.innerText || '').trim(), r = e.getBoundingClientRect(); return new RegExp('^' + n + '\\b').test(t) && t.length < 140 && r.width > 120 && r.width < 400; }); if (!all.length) return null; all.sort((a, b) => a.getBoundingClientRect().width * a.getBoundingClientRect().height - b.getBoundingClientRect().width * b.getBoundingClientRect().height); const e = all[all.length - 1]; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, l: r.left, t: r.top, w: r.width, h: r.height, text: e.innerText.replace(/\s+/g, ' ').slice(0, 90) }; }, team);
    if (!c) return null; await sleep(500); await page.mouse.click(c.x, c.y); await sleep(3500); return c;
  };
  try {
    await page.goto('https://rebuilt.frsim.com/', { waitUntil: 'domcontentloaded' }); await sleep(4000);
    await toSetup();
    console.log('status:', await page.evaluate(() => { const e = document.getElementById('nix-mods-badge'); return e && e.innerText; }), '| errors:', await page.evaluate(() => JSON.stringify((globalThis.__nixMods || {}).errors || [])));
    console.log('FIM robots in the roster:', await page.evaluate(() => (globalThis.__nixRoster || []).filter(e => [27, 3668, 6090, 2767, 2586, 2337, 8280, 3538, 7197, 4327].includes(e.number)).map(e => e.number).join(' ')));
    console.log('CAD button:', await page.evaluate(() => { const b = document.getElementById('nix-cad-btn'); return b ? (b.innerText || '').trim() + ' ' + (b.style.display !== 'none') : 'missing'; }));
    await page.evaluate(() => document.getElementById('nix-cad-btn').click()); await sleep(800);
    await page.fill('#nix-cad-panel .nc-form input[type=number]', TEAM);
    await page.setInputFiles('#nix-cad-panel input[type=file]', GLB);
    await page.screenshot({ path: 'shots/cad-a-panel.png' });
    const t0 = Date.now(); await page.click('#nix-cad-panel .nc-go');
    let st = ''; for (let i = 0; i < 300; i++) { await sleep(2000); st = await page.evaluate(() => (document.querySelector('#nix-cad-panel .nc-status') || {}).textContent || ''); if (/^Saved|^Could not/.test(st)) break; if (i % 10 === 0) console.log('  ...', st); }
    console.log('upload:', st, '(' + ((Date.now() - t0) / 1000).toFixed(0) + ' s)');
    await page.screenshot({ path: 'shots/cad-b-saved.png' });
    // reload, pick the team: the CAD should replace its model
    page.on('console', m => { if (/CAD|cad|nix/.test(m.text())) console.log('console:', m.type(), m.text().slice(0, 300)); });
    await toSetup(); const c = await pick(TEAM); console.log('picked:', c && c.text);
    for (let i = 0; i < 20; i++) { const m = await page.evaluate(n => ((globalThis.__nixMods || {}).models || {})['cad ' + n], TEAM); if (m) break; await sleep(1000); }
    console.log('cad state:', await page.evaluate(n => JSON.stringify({ model: ((globalThis.__nixMods || {}).models || {})['cad ' + n], info: globalThis.__nixCadInfo && globalThis.__nixCadInfo(n) && { up: globalThis.__nixCadInfo(n).up, tris: globalThis.__nixCadInfo(n).tris }, guard: !!window.__nixActive }), TEAM));
    if (c) { const r = await ctx.pages()[ctx.pages().length - 1]; const shot = await page.screenshot({ clip: { x: c.l, y: c.t, width: c.w, height: c.h }, scale: 'device' }); fs.writeFileSync('shots/cad-c-picker.png', shot); console.log('shots/cad-c-picker.png'); }
    // a FIM robot (no CAD): the result guard must be on once it is picked
    await toSetup(); const c2 = await pick('3668'); console.log('picked FIM robot:', c2 && c2.text); await click('^drive '); await sleep(2500);
    console.log('result guard with 3668 picked:', await page.evaluate(() => !!window.__nixActive));
  } finally { await ctx.close(); }
})().catch(e => { console.error('FAILED', e); process.exit(1); });
