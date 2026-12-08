// Shared changelog entries for the mod menu (popup.html) and the in-game FRSim changelog dialog (ext-changelog-ui.js).
(function (root) {
  var C = {
    version: '1.0.1',
    entries: [
      { v: '1.0.1', t: 'Rich Presence on by default', items: [
        'Desktop app: Discord Rich Presence and the Spectate button are now on by default while Discord is running; turn them off in the gear panel and the choice is remembered',
        'The app finds Discord by its local connection point and connects to nothing else; the status still shows only the menu or match state and "Mods on"'
      ] },
      { v: '1.0.0', t: 'FRS Mods 1.0: one release for every platform', items: [
        'One release now carries everything: the browser extension, the Windows, Linux and macOS desktop app, and the Android app',
        'Fixed: bots in singleplayer work again after the latest game update (up to 3 per alliance, you included)',
        'New bot position picker: markers look like the game\'s own, and a bot can only be placed where the game allows a robot to start (robot size, heading, walls, hub, trench height) and never inside another robot',
        'Patches now find their place in the game by shape, so most game updates no longer break them',
        'Desktop app: settings gear next to minimize opens the Rich Presence panel; taller window bar; Rich Presence now actually sends',
        'Restyled status pill that stays under the game\'s intro animation',
        'New development tools (node tools/dev.js): build diffing, offline patch check and a one-command update check, see docs/DEV-TOOLS.md'
      ] },
      { v: '0.8.8', t: 'Works with the latest game update, sturdier loader', items: [
        'Fixed: the 29 Nov game update stopped the mods from loading; patches now match the new build',
        'Each feature is compile-checked on its own: if one cannot be applied it is switched off and the rest keep working',
        'A feature that fails is never left half applied, and the status pill names it',
        'Crash-loop breaker: after three failed loads in ten minutes the mods pause and the game runs unmodified',
        'New loader test (node tools/test-hook.js)'
      ] },
      { v: '0.8.7', t: 'Native scouting, clearer status, site', items: [
        'Scouting panel rebuilt in the game own style: finds your FRSim username automatically, shows best robots, partners and matchups',
        'Graphics overhaul controls now live in Settings > Display',
        'Status pill shows which feature failed (graphics or bots) instead of one generic error; a game update takes priority over a mod error',
        'Fixed a React hydration warning caused by the status mark',
        'New website: frsmods.team10989.org',
        'Built-in smoke test (node tools/smoke.js) for checking every feature after a game update'
      ] },
      { v: '0.8.6', t: 'Scouting, bots on the map, sturdier patching', items: [
        'Multiplayer menu: new SCOUTING button opens First Pick (firstpicks.github.io) inside the game',
        'Bots on the singleplayer starting-spot map are drawn as robot footprints with a heading arrow, like your own robot',
        'Patches survive more game updates: renamed minified names are matched by shape, and the worker files are tracked',
        'Robot sounds are parked outside the build'
      ] },
      { v: '0.8.5', t: 'Bot start positions, rotation and difficulty', items: [
        'Drag each bot on the starting-spot map to place it anywhere on the field',
        'Drag a bot\'s dot to set its facing; double-click a bot to reset it',
        'Positions are saved with the bot list and follow your blue/red alliance',
        'Pick a difficulty per bot: Max, Pro, Amateur or Rookie',
        'Bundled bot AI updated to FRSim AI v2.2.9'
      ] },
      { v: '0.8.4', t: 'New game build and bot AI v2.2.8', items: [
        'Works with the latest FRSim update (graphics, worker and bots patches re-anchored)',
        'Bundled learning bot updated to tdizzy56\'s v2.2.8'
      ] },
      { v: '0.8.3', t: 'Patched for the new game build', items: [
        'Works with the latest FRSim update (roster, physics worker and bots patches re-anchored)',
        'Vanity bumpers for 10989, 484 and 293'
      ] },
      { v: '0.8.2', t: 'SPIKE (293) out of beta', items: [
        'SPIKE (293) is out of beta and on by default in the mod menu',
        'Shots clear the net at every heading and land in the hub (about 94% from 3 m)',
        'Faster drive (4.6 m/s), 22 bps intake with no stuck balls, 6 bps fire, 83% shoot-on-move'
      ] },
      { v: '0.8.1', t: 'Live graphics, bloom & changelog', items: [
        'Sky-based environment reflections and cool blue shadows when Graphics is on',
        'Bloom and colour grading post pass (warmth, saturation, contrast, vignette)',
        'Live sliders in the mod menu and in Settings > Display (no reload needed)',
        'Custom look, Reset button, and clickable version changelog in the mod menu & game'
      ] },
      { v: '0.8.0', t: 'Optional graphics overhaul', items: [
        'Graphics section in the mod menu with Golden hour and Daylight looks (off by default)',
        'Warm low sun, field-fitted shadows, and sky-gradient + sun-disc shader'
      ] },
      { v: '0.7.0', t: 'Bots in singleplayer', items: [
        'BOTS panel on the setup screen for up to 2 AI teammates and 3 opponents',
        'Driven by the FRSim learning bot by tdizzy56 (with permission); result guard active',
        'Status pill also reports physics worker patches'
      ] },
      { v: '0.6.0', t: 'GitHub models & auto-updating rules', items: [
        'Robot models download from GitHub on first use and cache (~0.2 MB extension)',
        'Auto-updating patch rules and new M logo in the menu, icon, and site navbar'
      ] },
      { v: '0.5.2', t: 'Worker path fix', items: [
        'Kept relative loader paths in the blob physics worker so matches start reliably'
      ] },
      { v: '0.5.1', t: 'Worker patching & SPIKE beta', items: [
        'Physics worker auto-patched; SPIKE (293) beta included (off by default)',
        'Redesigned mod menu'
      ] },
      { v: '0.5.0', t: 'Shape-based auto-patching', items: [
        'Hooks Turbopack and matches edits by shape across small game updates'
      ] },
      { v: '0.4.2', t: 'Game build 4ed1b885', items: [
        'Updated patch anchors for the 2026-11-27 game update'
      ] },
      { v: '0.4.1', t: 'Bruiser tuning', items: [
        'Bruiser (484) intake set to 30 bps and shooting to 7 bps'
      ] },
      { v: '0.4.0', t: 'Mod menu & status badge', items: [
        'Toolbar mod menu, site status pill, and leaderboard result guard'
      ] },
      { v: '0.3.0', t: 'Bruiser (484)', items: [
        'Added Roboforce 484 Bruiser from team CAD'
      ] },
      { v: '0.2.0', t: 'Phoenix (10989)', items: [
        'Initial extension adding BLAST Robotics 10989 Phoenix'
      ] }
    ]
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = C;
  else root.__nixChangelog = C;
})(typeof globalThis !== 'undefined' ? globalThis : this);
