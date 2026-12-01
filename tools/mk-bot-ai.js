'use strict';
// Turns the FRSim learning bot (https://github.com/tdizzy56/FRSIM-ai-by-claude, frsim-rebuilt-bot.user.js) into a factory that makes one driver per bot.
//   git clone https://github.com/tdizzy56/FRSIM-ai-by-claude mods/frsim-ai-src      (once; not committed)
//   node tools/mk-bot-ai.js [path/to/frsim-rebuilt-bot.user.js]                     -> mods/bots/frsim-ai.js
// The AI's own decision code runs unchanged. What is replaced: finding the game (each bot is handed its own view of the match), the keyboard
// (a virtual one: its key presses are read as the bot's input instead of being sent to the page), its memory (in memory, per bot), and everything that
// touches the page (menu clicking, the leaderboard guard, the on-screen panel). Every edit is asserted, so a changed AI version fails loudly.
// The AI is by tdizzy56 and is used here with the owner's permission (per the project owner); see README.
const fs = require('fs'), path = require('path');
const IN = process.argv[2] || path.join(__dirname, '..', 'mods', 'frsim-ai-src', 'frsim-rebuilt-bot.user.js');
const OUT = path.join(__dirname, '..', 'mods', 'bots', 'frsim-ai.js');
if (!fs.existsSync(IN)) { console.error('missing ' + IN + '\nclone it first: git clone https://github.com/tdizzy56/FRSIM-ai-by-claude mods/frsim-ai-src'); process.exit(1); }
let src = fs.readFileSync(IN, 'utf8').replace(/\r\n/g, '\n');
const version = (/const VERSION = '([^']+)'/.exec(src) || [])[1];
const open = src.indexOf('(() => {'), close = src.lastIndexOf('})();');
if (open < 0 || close < open) throw new Error('cannot find the script wrapper');
let body = src.slice(open + '(() => {'.length, close);
const rep = (find, repl, what) => { const n = body.split(find).length - 1; if (n !== 1) throw new Error('edit "' + what + '": expected 1 match, found ' + n); body = body.replace(find, () => repl); };
const cut = (from, to, repl, what) => { const a = body.indexOf(from), b = to === null ? body.length : body.indexOf(to, a + from.length); if (a < 0 || b < 0) throw new Error('cut "' + what + '": markers not found'); body = body.slice(0, a) + repl + body.slice(b); };
const RULE = '  // ---------------------------------------------------------------------------\n';

// 1. no other-copy check, no leaderboard guard, no module-loader hooks: each bot is given its game state by the host
rep("const OTHER_COPY = window.__frsimBot && window.__frsimBot.version !== VERSION ? (window.__frsimBot.version || 'older') : null;", 'const OTHER_COPY = null;', 'other copy');
cut(RULE + '  // 0. Bot runs never go on the leaderboard', '  const robotCfgCache', [
  '  const NO_POST = { drove: false, blocked: 0, shown: 0 };   // (the host blocks result submission itself)',
  '  const GAME = env.game;                                    // { view, localId }: this bot\'s own view of the match',
  '  const findGame = () => GAME;',
  '  const probeLoader = () => {};',
  '  const exportValues = function* () {};',
  ''].join('\n'), 'game access');
// 2. robot specs come from the game\'s roster
cut('  const findRobotConfig = (team) => {', RULE + '  // 2. Field geometry', [
  '  const findRobotConfig = (team) => {',
  '    if (robotCfgCache.has(team)) return robotCfgCache.get(team);',
  '    const c = (globalThis.__nixRoster || []).find((r) => r && r.number === team && r.intake && r.intake.mouth) || null;',
  '    if (c) robotCfgCache.set(team, c);',
  '    return c;',
  '  };',
  '',
  ''].join('\n'), 'robot specs');
// 3. settings and memory: fixed, in memory, nothing saved or imported
rep("let SETTINGS = { enabled: false, autoReplay: true, explore: true, panelOpen: true, defense: true, autoReady: true, defenseOnly: false, bumpOnly: false, copyPros: true, replicatePros: false, difficulty: 'max' };\n  try { Object.assign(SETTINGS, JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {}); } catch (_) {}",
  'let SETTINGS = { enabled: true, autoReplay: false, explore: false, panelOpen: false, defense: true, autoReady: false, defenseOnly: false, bumpOnly: false, copyPros: false, replicatePros: false, ...(env.settings || {}) };', 'settings');
rep('const saveSettings = () => { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(SETTINGS)); } catch (_) {} };', 'const saveSettings = () => {};', 'saveSettings');
rep('try { MEM = JSON.parse(localStorage.getItem(STORE)); } catch (_) { MEM = null; }', 'MEM = null;', 'loadMem');
rep('const saveMem = () => { try { localStorage.setItem(STORE, JSON.stringify(MEM)); } catch (_) {} };', 'const saveMem = () => {};', 'saveMem');
rep("try { B.multiplayer = sessionStorage.getItem('frsimBot.mp') === '1'; } catch (_) { B.multiplayer = false; }", 'B.multiplayer = false;', 'multiplayer memory');
// 4. virtual keyboard: key presses are read as the bot's input. axis() passes the analog value through, so no key pulsing is needed for movement.
cut('  const sendKey = (code, down) => {', '  const releaseAll', [
  '  const sendKey = (code, down) => { if (down) held.add(code); else held.delete(code); };',
  '  const ANALOG = { fwd: 0, side: 0 };',
  ''].join('\n'), 'sendKey');
cut('  const axis = (name, value, posKey, negKey) => {', RULE + '  // 5. Helpers', [
  '  const axis = (name, value, posKey, negKey) => {',
  '    if (name === \'fwd\' || name === \'side\') { ANALOG[name] = Math.abs(value) < 0.02 ? 0 : clamp(value, -1, 1); return; }',
  '    sendKey(posKey, value > 0.02); sendKey(negKey, value < -0.02);',
  '  };',
  '',
  ''].join('\n'), 'axis');
// 5. nothing clicks menus, reads the lobby or saves replays
for (const n of ['sniffRoom', 'tryMenus', 'trySaveReplay', 'closePauseMenu']) rep('const ' + n + ' = ', 'const ' + n + '0 = ', n);
// 6. no panel, no boot; return the handle the host uses
cut(RULE + '  // 7. On-screen panel', null, [
  '  const sniffRoom = () => {}, tryMenus = () => {}, trySaveReplay = () => false, closePauseMenu = () => false;',
  '  return {',
  '    tick: () => { try { tick(); } catch (e) { console.error(\'[nix bot]\', e); releaseAll(); } },',
  '    B, SETTINGS, held, releaseAll,',
  '    input: () => ({ fwd: ANALOG.fwd, side: ANALOG.side, turn: (held.has(\'KeyJ\') ? 1 : 0) - (held.has(\'KeyL\') ? 1 : 0), intake: held.has(\'ShiftLeft\') || held.has(\'KeyF\'), score: held.has(\'Space\') || held.has(\'KeyH\'), outtake: held.has(\'KeyQ\'), climb: held.has(\'KeyG\'), block: held.has(\'KeyX\'), stow: held.has(\'KeyE\'), hood: held.has(\'KeyZ\') }),',
  '  };',
  ''].join('\n'), 'panel');
// the generated file must not touch the page any more
for (const bad of ['window.', 'document.', 'localStorage']) if (body.includes(bad)) { const i = body.indexOf(bad); console.warn('note: "' + bad + '" is still in the generated AI, near: ' + body.slice(Math.max(0, i - 40), i + 60).replace(/\n/g, ' ')); }

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, '// GENERATED by tools/mk-bot-ai.js from tdizzy56/FRSIM-ai-by-claude (frsim-rebuilt-bot.user.js v' + version + '). Used with the owner\'s permission. Do not edit.\n' +
  'window.__nixBotAI = { version: ' + JSON.stringify(version) + ', make: function (env) {\n' + body + '\n} };\n');
console.log('wrote', OUT, (fs.statSync(OUT).size / 1024).toFixed(0) + ' KB, AI v' + version);
