# FRS (rebuilt.frsim.com) simulator and modding: knowledge base

Everything learned while building the FRS Mods extension (custom robots 10989 / 484 / 293, auto-patching, models from GitHub, bots in singleplayer). Written 2026-11-28, at extension v0.7.0, game build `4ed1b885`.
Companion: [`NOTES.md`](../NOTES.md) (older notes on driving the sim with scripted key programs, speed and parallel instances). The README has the user-facing summary.

Conventions: **measured** = checked in the running game; **read** = taken from the game's or a team's code; **assumed** = not verified. Paths are relative to `rebuilt-bot/`.

---

## 1. The sim

### 1.1 What it is
- Site: https://rebuilt.frsim.com ("FRS Simulator", presented by WCP Canada), the 2026 FRC game **REBUILT**. Single page app: **Next.js with Turbopack** chunks, **three.js** via react-three-fiber, zustand stores.
- **Physics runs in a web worker.** Two engines: a **Rust engine compiled to WebAssembly** (`frs_match.wasm`, plus a `_nosimd` variant picked with a feature test; reports itself as "frs-phys (Rust, WASM)") and a TypeScript/Rapier fallback ("TS (Rapier)"). The wasm engine is the default. Fixed timestep (240 Hz steps). Singleplayer is simulated locally; multiplayer rooms use a server plus client prediction.
- The worker posts a frame (`{t:"frame", meta, buf, events...}`) after each batch of steps; the page decodes it into a store (`view`, `prev`, `alpha`, `localId`, `input`...) and renders it. The page posts `{t:"input", input, lead, at}` messages, `prepare` / `create` (start a match), `predict` / `rollback` (multiplayer), `hold`, `salt`.
- Game files are served as many hashed chunks under `/_next/static/chunks/`. **Chunk file names and the minified identifiers change with every game build.** Code text around the things we patch has been stable, which is why shape-based matching works (section 3.3).
- The game was updated on 2026-11-27 (build `b2b1aba4` to `4ed1b885`); that renamed identifiers and chunk files and broke every exact-text patch. A lot of the auto-patch work exists because of that.

### 1.1b Rendering (summary; details in GRAPHICS-PLAN.md)
- Match canvas: `shadows:"percentage"`, antialias on, fov 60, quality tiers (`frc-sim.graphics`: auto/low/medium/high: dpr 1 to 1.5 / shadow map 2048 / 1024 / 512) with a frame-time governor for resolution; scene = dark sky gradient, fog 26 to 85 m, one directional light (shadow camera +-12 x +-9 m), hemisphere + ambient light, a PMREM environment at 0.3, Neutral tone mapping, exposure 1.
- **Optional graphics overhaul** (mod menu -> Graphics, phase 0 done): switches on the game's compiled-out cinematic path and adds a sky shader, warm low sun, field-fitted shadows and menu presets. Render-only. Files and details: `tools/ext-gfx.js`, `tools/gfx-presets.js`, `tools/gfx-shot.js`, section 0 of GRAPHICS-PLAN.md.

### 1.2 Field and coordinates
- Field 16.541 m x 8.069 m. Game **world frame**: x along the field, z across, y up. Blue wall at x = -8.270, red at +8.270. Blue hub at world x = -3.645 (red mirrored). Origin is the field centre.
- **Start poses** (`start`) are in absolute field coordinates `{fx, fy, headingDeg}` with the origin at the blue corner; red is the mirror (`fx' = 16.541 - fx`, `fy' = 8.069 - fy`, heading + 180).
- Robot-local frame in specs (and in our CAD builds): game metres, robot front is -x... see section 5.2 for how each CAD frame maps to it.
- Robot pose in a view: `pos` [x, y, z], `quat` [x, y, z, w]. Yaw about +y: `atan2(2(wy + xz), 1 - 2(y^2 + z^2))`. Positive yaw rotates the robot's +x axis toward -z.

### 1.3 Match and scoring (read; see NOTES.md for measured details)
- 166 s: Auto 20 s, 3 s gap, Transition 10 s, four 25 s Shifts, End game 30 s, 3 s settle. Phases in the view: `pre`, `countdown`, `auto`, `transition`, `shift1`..`shift4`, `endgame`, `settle`, `done`.
- 1 point per fuel in an active hub; tower climb L1/L2/L3 for 10-15/20/30. 504 fuel on the field, 8 preloaded per robot. Hubs alternate active/inactive by shift. Fuel must be brought into your own zone before shooting; outside it "score" becomes a pass.
- The in-game **human players** score on their own: an idle robot's alliance still gets points (a score of 3-3 early in a match with idle robots is the human players, not robots).
- A solo match has **one robot** (id 0). Rooms (multiplayer) list many robots with `solo: false`.

### 1.4 Engine input (measured)
Per step, per robot id, an object read as 11 numbers: `x, y, turn, intake, score, outtake, climb, block, stow, fieldRelative, hood`.
- **Alliance-relative:** `y = +1` drives toward the opponents for both alliances, `x = +1` goes to the driver's right. (Blue `y=+1` moves +world x, red moves -world x.) Send `fieldRelative: true`.
- **Turn:** `turn = +1` is the same direction as the key **J** (counter-clockwise, increasing yaw). A first calibration run suggested the opposite; a recording of a closed heading loop showed it is +1 = +yaw. Trust closed-loop data.
- Magnitudes are 0..1 floats; the page's keyboard code adds a deadzone remap, a "fine" curve and speed caps, none of which apply when you feed the engine directly.
- Default keys (page code): W/Up forward, S/Down back, A left, D right, J/Left rotate left, L/Right rotate right, Shift/F intake, Space/H score, Q outtake, G climb, X block/blocker/lid toggle, E stow, Z hood, 1/2/3 speed caps, V/C camera, B breakdown, R reset, Esc pause, Y fullscreen. Gamepad is mapped too.

### 1.5 Robot specs (roster)
- The roster chunk holds an allow-list array of team numbers (`[2910,7558,1690,...]`) and the robot array (about 23 robots; shape-found by `.forEach(... skins ...)` normalisation passes). We expose the array as `globalThis.__nixRoster` and push our robots into it.
- A robot spec has: `number, name, robotName, region, colors, look` (render blocks), `leds`, `joints` (named parts with revolute/prismatic joints: `swerve_XX_steer`, `swerve_XX_wheel`, `turret`, `hood`, `flywheel`, `drawer`, `net`, `bowl`, `rotor`, `blocker`...), `parts`, `frame`, `bumper` (length, width, bottom, top), `bumperNumber` (numeral SVG path + layout), `mass` (mass, com, inertia), `drive` (modules, wheelRadius, driveRatio, steerRatio, `feel{maxSpeed,turnRate,accel}`), `hull` (collision boxes), `reach`, `intake` (rate, mouth, zone, path...), `hopper` (capacity, `net{part,max,covers}`, `roof`, `pillars`, `bowlWall`...), `feed` (lanes, places, pickup, turntable), `shooter` (axis, `turret{pivot,range,cruise,accel}`, hood, fireRate, squeeze, spread), `spin`, `preloadSeats`, `blocker`, `trenchCut`, `cover`, `brain`, `skins`.
- `brain.kind` is `generic` (shot tables `hubShot{distance,hoodDeg,rpm,tof}`, `maxShotSpeed`, `rpmTolerance`, aim settings) or `reblitz` (2910's program, a separate superstructure class).
- The game's shot physics (ball model, squeeze, spread) is tuned to the base robots' shooter geometry. Moving a robot's shooter axle off the base robot's placement broke shot power (section 5.5).

### 1.6 Page store and match start
- The game store (`view`, `prev`, `alpha`, `coast`, `input`, `localId`...) is a module-level object; we expose it as `globalThis.__nixGame` (patch in `tools/mod-build.js`).
- `prepare` messages pre-build a match on the setup screen; `create` reuses it when its key (`T.D`: team, alliance, start, seed, auto, event...) matches. We add `nixBots` to the key.
- The match config builders (`i$` for wasm, `a` for the TS engine, in the engine chunk) return `robots: [{id:0, team, alliance, start, preload:8, local:true}]`; the wasm `create(t)` maps that list to the engine. Everything the multiplayer path does with several robots already works in the engine.

---

## 2. Repository layout (rebuilt-bot/)

| Path | What |
|---|---|
| `tools/build-all.js` | one command: recolour, patch game chunks, build the extension, (release) pack |
| `tools/mod-build.js` | patches the live game chunks: roster (custom robots), builder (renderers), shot cap, shooting limits, bots patches. Writes `mods/patched/` |
| `tools/build-diff-extension.js` | diffs patched vs live chunks into edits, verifies them, writes `mods/extension/` (guard.js, patches.json, popup, fonts, icons, models for local builds) |
| `tools/package-ext.js` | zip + .crx (signed with `mods/extension.pem`); refuses a zip containing the key or a .crx |
| `tools/ext-autopatch.js` | edit finder: exact text, then by shape (minified names become wildcards) |
| `tools/ext-hook.js` | hooks `globalThis.TURBOPACK`, patches modules as they register (page and worker) |
| `tools/ext-worker-shim.js` | runs first in the physics worker: resolves relative URLs in a blob worker |
| `tools/nix-guard.js` | page guard: Worker wrapper, request blocker, status pill, M logo, font, service-worker removal |
| `tools/ext-models.js` | serves `/__nix/<model>` from cache or GitHub |
| `tools/ext-gfx.js`, `tools/gfx-presets.js` | graphics settings (`globalThis.__nixGfx`) and the shared Golden hour / Daylight presets |
| `tools/gfx-shot.js` | before/after graphics shots and rAF frame times into `results/gfx/<preset>/` |
| `tools/ext-bridge.js` | isolated-world bridge: settings, published rules, update check |
| `tools/ext-popup.html/.js`, `tools/fonts/`, `tools/brand/` | mod menu, bundled fonts (Archivo, IBM Plex Mono, OFL), the M logo and icons |
| `tools/ext-bots.js`, `ext-bots-ai.js`, `ext-bots-ui.js`, `mk-bot-ai.js` | bots in singleplayer (section 6) |
| `tools/robot-build-293.js` (+ `-484.js`, `robot-build.js`) | CAD (GLB) to model groups, axes, game-frame geometry |
| `tools/recolour-293.js`, `mods/preview-293/colours*.js(on)`, `mods/preview-293/index.html` | colour rules and the 293 viewer |
| `mods/robot-overrides*.json` | per-robot numbers (mass, drive, turret, rates, net, bumper numbers) |
| `mods/nix-render.js`, `bruiser-render.js`, `spike-render.js` | in-game renderers for 10989 / 484 / 293 (injected into the robot-builder chunk) |
| `mods/preview*/robot.json,bin` | model data (committed; `dist/models` is the published copy) |
| `dist/patches.json`, `dist/models/` | published rules and content-hashed model files (fetched from GitHub) |
| `site-js-live/` (not committed) | the live game's chunks (`tools/fetch-live.js`); `cache/build.json` records the build hash |
| `mods/extension/` (not committed) | the unpacked extension; `mods/patched/` the patched chunks |
| `mods/frsim-ai-src/`, `mods/bots/` (not committed) | the third-party AI and its generated per-bot build |
| `NOTES.md`, `docs/` | notes; this file |

Test and probe scripts live in `tools/` (`test-*.js`, `probe-*.js`, `check-*.js`, `dbg-*.js`); several take a team name and number (`node tools/test-293.js SPIKE 293`).

---

## 3. The extension

### 3.1 Shape (Manifest V3)
- Content scripts on `https://rebuilt.frsim.com/*`: **`guard.js`** (MAIN world, `document_start`) and **`bridge.js`** (isolated world). Popup `popup.html/js` is the mod menu. Permissions: `declarativeNetRequest` (kept for the on/off ruleset; `rules.json` is empty now), `storage`, `scripting`; host permission for the site. `web_accessible_resources`: `files/*`, `fonts/*`.
- **`guard.js` is a concatenation**, in this order: `var __nixBundled = <rules>`, ext-autopatch, ext-hook, gfx-presets, ext-gfx, `var __nixWorkerSrc = <shim + autopatch + hook>`, nix-guard, ext-models, ext-bots, [third-party AI, ext-bots-ai], ext-bots-ui.
- Graphics settings live under `chrome.storage.local.nixGfx` (menu writes, bridge mirrors to `<html data-nix-gfx>`, `ext-gfx` falls back to `localStorage.nixGfx`). Default off.
- Dev builds default to version `0.7.0` (`EXT_VERSION` overrides); a release passes `--release X.Y.Z`.
- `localStorage` keys on the site: `nixModsOff` ("1" = mods off), `nixBots` (bots config). `chrome.storage.local`: `nixSettings` (badge, phoenix, bruiser, spike (default **true**; a one-time migration (`v: 2`) turns a saved beta-era `spike: false` back on), mods, v), `nixPatches` (published rules), `nixUpdate`, `nixChecked`.

### 3.2 Safety guard (keep it)
- **Never submit scores with a mod robot or bots.** `window.__nixActive` becomes true when the setup screen shows a mod robot (text scan `Robot 10989|484|293`), when a custom robot's builder runs, or when bots are configured. While active, `fetch`/XHR with a non-GET method (except `/account/prefs`), `sendBeacon`, `WebSocket` and `WebTransport` are blocked.
- The NIX robot cards are hidden on screens whose text looks like multiplayer/ranked (a text heuristic, not tested against the real multiplayer screen). The BOTS button only exists on the singleplayer setup screen.
- The site's own service worker is unregistered and its caches deleted (except ours: `nix-*`) so cached game files can't bypass patching; `serviceWorker.register` is rejected.

### 3.3 Auto-patching (the core mechanism)
1. `mod-build.js` writes patched copies of changed chunks to `mods/patched/`.
2. `build-diff-extension.js` diffs each chunk against `site-js-live/`, merges nearby edits, and grows each edit's context until it is unique. `ext-autopatch.js` then adds a **shape form** to each edit: its short minified identifiers (<= 2 chars, not keywords, not after `.`) become regex capture groups and the replacement gets the captured names. At runtime an edit is found exactly first, otherwise by shape; it must match **exactly once**.
3. The build verifies in Node that patching **module by module** (each module function's source) reproduces the patched file. This exposes a limit: an **edit must lie inside a single module function**. Edits whose context crosses a module boundary (for example right at the start of a module, or an edit that prepends text to a whole chunk) fail the build. Fix by moving the edit deeper into a module (the game-store patch anchors on `shoved:[],near:[],halves:new Map};`), or defining helpers inline.
4. In the page, `ext-hook.js` wraps `globalThis.TURBOPACK` (an array of chunk registrations; the hook patches `push` and also existing entries). For each module function it takes `Function.prototype.toString`, applies any not-yet-done edits, and evals the result. File names don't matter. A set is reported `patched` (or `patched (by shape)`) when all its edits are done. If an edit can't be found the module runs unmodified; the pill says which set failed after ~12 s.
5. Verified: yesterday's game build (`b2b1aba4`) still took all 9 edits (two by shape, in a differently named file).
6. **Rules selection:** bundled rules are used unless published rules (`data-nix-patches`, from `dist/patches.json`) have the same `shell` number and `rev` >= the bundled `rev`. Rules also list the model files. `shell` (currently 1) is bumped when the extension's own code changes incompatibly with older published rules.

### 3.4 The physics worker
- The page starts the worker from the game's tiny loader (`turbopack-worker-*.js`) with `#params=<json>` in the URL hash: a list of chunk URLs to `importScripts`, plus base path, asset suffix, deployment id.
- To patch inside the worker, the guard's `Worker` wrapper builds a **Blob worker**: `[self.__nixRules, shim, autopatch, hook, then a copy of the game's loader steps]`. Lessons (each cost a release):
  - Keep `TURBOPACK_CHUNK_BASE_PATH` **exactly as the game gives it** (relative). Making it absolute made the loader's relative chunk bookkeeping never match: every chunk loaded but the sim never started ("the sim sent no step in 8 seconds", for every robot). v0.5.0 forgot the worker entirely ("team 484 is not on the REBUILT roster": the worker has its own copy of the roster); v0.5.1 had the absolute-path bug; v0.5.2 fixed it.
  - In a blob worker relative URLs don't resolve; `ext-worker-shim.js` resolves relative `fetch`, XHR, `importScripts` and nested `Worker` URLs against the site origin.
  - The worker reports its patched sets to the page over a `BroadcastChannel('nix-mods')` so the status pill sees worker-only chunks.
  - The shim records worker errors in `self.__nixWorkerErrors`.

### 3.5 Models (robot CAD data)
- Three model pairs (`robot.json/bin` = 10989, `robot-484.*`, `robot-293.*`, about 56 + 35 + 27 MB). Renderers fetch `/__nix/<name>`. `tools/ext-models.js` wraps `fetch`: it answers from **Cache Storage `nix-models`** (keyed by content hash) or downloads once, checks the size, stores it, and deletes entries the current rules no longer list.
- A release publishes them as `dist/models/<name>.<hash>.<ext>` in the repo (raw.githubusercontent.com sends `Access-Control-Allow-Origin: *`); local builds copy them into the extension (`url: "ext:files/<name>"`). The published rules carry `{url, size, hash}`. This made the extension about 0.2 MB.
- GitHub warns about the 56 MB Phoenix file but accepts it (limit is 100 MB per file).

### 3.6 Updates (three levels)
1. Small game updates: shape matching, nothing to do.
2. Rule/model/robot-code fixes: `node tools/build-all.js --release X.Y.Z` writes `dist/patches.json` (+ `dist/models`); push; installed extensions fetch it from GitHub at most every 30 minutes and use it on the next load (same shell, rev >=).
3. Changes to the extension shell (guard, hook, bridge, popup, new UI): new release; the status pill/popup show "update vX available" (GitHub releases API, every 30 min). A separate "updater extension" is not possible (extensions can't write to each other). Store publishing (Edge Add-ons, Chrome Web Store) is the only true auto-update and was not done.

### 3.7 UI
- **Mod menu** (toolbar popup): flat, blocky, animated; Archivo + IBM Plex Mono bundled (no CDN); status card with a per-part checklist, robot rows (10989, 484, 293), settings (Mods on, status pill, result guard locked on), Graphics (on/off, Golden hour | Daylight look), update chip, Reload/Open FRS. `node tools/check-menu.js` opens it and screenshots to `results/popup.png`.
- **Status pill** next to the logo; **M logo** (`tools/brand/m-logo.svg`, white tile the height of the FRS letters) inserted after the site logo; icons 16/32/48/128 in `tools/brand/icons`. Icon PNGs were rendered with headless Edge.
- **BOTS button + panel** on the setup screen (section 6).
- "Mods on" off: `nixModsOff` stops the hook and bots UI on the next load; v0.5.0 lacks this.

---

## 4. Build, test and release

### 4.1 Commands
```
node tools/build-all.js                         # dev build with every robot -> mods/extension (load unpacked)
node tools/build-all.js --release 0.7.1         # + dist/patches.json, dist/models, mods/nix-extension.zip, mods/extension.crx
  env: NO293=1 (leave 293 out), NO_BOT_AI=1 (leave the third-party AI out), EXT_VERSION=x.y.z
node tools/open-frs.js                          # Edge app window with the extension (throwaway profile; FRS_TABS=1 for a tabbed window; FRS_DEBUG_PORT=n)
node tools/check-frs.js                         # opens it, prints the status pill after 3 loads
node tools/gfx-shot.js --preset golden          # graphics shots + frame times -> results/gfx/golden/ (also off, daylight)
node tools/probe-roster.js                      # roster contents and mod errors
node tools/test-293.js SPIKE 293                # picks the team, starts a match, drives/shoots, prints status
node tools/fetch-live.js                        # re-download the live game chunks to site-js-live/ (after a game update)
node tools/gfx-shot.js --preset golden|daylight|off   # graphics screenshots from fixed cameras + frame times -> results/gfx/<preset>/
node tools/png-to-webp.js in.png out.webp [--strip ...]    # README screenshots (headless Edge, no packages)
MENU_GFX=1 node tools/check-menu.js             # menu screenshot with Graphics on (shows the sliders)
```
Release: build with `--release`, commit (`dist/` included), push, then `gh release create vX mods/nix-extension.zip mods/extension.crx --title ... --notes ...`, then rebuild dev (`build-all.js`) so local testing matches. **Only push or release when the owner of the project says so.**

### 4.2 After a game update
`node tools/fetch-live.js` -> `node tools/build-all.js`. If `mod-build.js` throws "expected 1 match", an anchor changed: find the new shape (anchors are mostly regexes with captured names; see the top of the roster block). Look at `site-js-live` for the surrounding code. If only names changed, published/bundled shape forms may already cope.

### 4.3 Local game cache
`tools/asset-cache.js` (used by the test sessions in `rebuilt-session.js`) serves game files from `cache/` pinned to a build. To unpin after a game update: empty `mods/patched` temporarily and call its `checkNow`. The tests that use `launch()` start their own Chrome/Edge (`FRS_BROWSER` selects the exe).

### 4.4 Testing recipes
- Drive a real browser over the DevTools protocol (WebSocket on `--remote-debugging-port`); click buttons by text with `new RegExp('^LABEL$','i')` on `button,[role=button],a,div` filtered to visible elements (position:fixed elements have `offsetParent === null`, so query ours by id).
- Menu path: `SINGLEPLAYER` -> (optional `CHANGE`, pick a card) -> `START MATCH`. The game store is `window.__nixGame` (`view.phase`, `view.robots`, `view.score`).
- **Give the test window focus** (`Emulation.setFocusEmulationEnabled`, `Page.bringToFront`) or the match can sit in `pre` forever (hidden windows don't run animation frames, which drive the countdown).
- **Pick a fresh debug port per run** and close your own browser (`Browser.close`); a window left from an earlier run on the same port makes later runs test old code.
- Attach to the worker with `Target.setAutoAttach` (flatten) to see its console, exceptions and network.
- Closed-loop checks beat reading minified code: record a bot's yaw, target and commands for a few seconds and see whether the error shrinks.
- Match speed-up (scaling `performance.now`/`Date.now`/timers in page and worker) is covered in NOTES.md.

---

## 5. Custom robots

### 5.1 Robots, bases and files
| Robot | Base spec | Renderer | Notes |
|---|---|---|---|
| 10989 Phoenix (BLAST Robotics, Berwyn PA) | 2910 (`reblitz` brain) | `mods/nix-render.js` | accuracy falls off between `range.fromM` and `maxM`, no fire beyond `maxM`; shot rpm capped at `maxM`; shoot-on-move shown from its own number; shooting limits default |
| 484 Bruiser (Roboforce, Havertown PA) | 2056 (turret robot) | `mods/bruiser-render.js` | CAD from the team's model; intake 30 bps and shooting 7 bps (v0.4.1) |
| 293 SPIKE (Pennington NJ) | 1323 (MadTown: spindexer bowl + rotor, turret) | `mods/spike-render.js` (generated by `tools/mk-spike-render.js` from the Bruiser renderer) | playable, on by default (since v0.8.2) |
| 7166 Grapefruit (Red Thunder Robotics, Laingsburg MI) | 7558 (ALT-F4 Vanguard: slide-out intake + expanding hopper, roller floor, kicker, drum + hood on the drum shaft) | `mods/thunder-render.js` | CAD `Robot V2.0` -> `node tools/robot-build-7166.js <glb>` -> `mods/preview-7166` (viewer: `node tools/preview-server.js 8807 mods/preview-7166`). 7166's drum sits where 7558's does along the robot (0.273 m, ~5 cm higher), so 7558's shooter, hood and ball path are kept. Overrides `mods/robot-overrides-7166.json`: 130 lb, 90 balls shown (82 hopper + 8 staged), intake 50 bps (estimate: "faster than 7558"), fire 22, fires only below 0.25 m/s, X2St 3.5 in wheels at +-0.292 m (drive ratio scaled with the wheel so top speed stays 7558's). Tests: `tools/test-7166.js`, `tools/test-7166-intake.js [seconds] [team] [name]` (same script on 7558 for comparison) |

A custom robot = a spec object built in `mod-build.js` by copying a base robot and overriding joints, numbers and geometry, pushed into the roster; a renderer injected into the robot builder (`__nixPost`) that hides the base meshes, adds the CAD model groups and animates them from the game's joints each frame (`driver.onBeforeRender`).

### 5.2 CAD pipeline
1. A team's Onshape/CAD export (GLB, millimetres) -> `tools/robot-build-<team>.js`: walks the node tree, drops hardware (screws, bearings, wire...), tiny and stray parts, assigns each part to a **group** by name/path (`body`, `bumper`, `turret`, `hood`, `intake`, `intake_lever`, `intake_roller_1/2`, `rotor_1`, `trigger_roller_1`, `shooter_wheel_1`, `glass`, `swerveK_steer`, `swerveK_wheel`), decimates (extra for motors/swerve internals), and bakes vertex colours. It also fits axes (PCA, circle fits) for spinners, the turret ring (circle fit of the inner race), the swerve steering axes and the shooter axle, and writes `game{...}` (game-frame geometry) into `robot.json`.
2. `robot.json` (groups, spinners, swerve, game) + `robot.bin` (positions, colours, material codes, indices, part ids) -> `mods/preview-<team>/` (committed) -> `dist/models` (published).
3. **293 frame:** CAD is -y front, -x right, +z up. `game = ((y - cy), z, (x - cx)) / 1000` (a proper rotation); game front is -x, right is -z. Build also writes `robot.orig.bin` (the colours before the rules).
4. The renderer places everything from `game{}`: swerve modules (steer about the Colson wheel centre, wheel axle level), turret (pivot from the ring fit), hood (about the flywheel axle), intake (pivot), spinners.

### 5.3 Colours and materials
- Vertex colours only, one material for the whole robot (plus a glass material for `glass`); there is no per-part roughness/metalness in-game. Per-part texturing would need the renderer to support more materials.
- **Colour rules** (`mods/preview-293/colours-293.json`): an ordered list, later rules win; a rule matches on `part` (regex on "Assembly > part", case-insensitive), `group`, `pids`; effects `color`, `mul`, `keep`; optional `zone {axis, from, to}` (a slice of the part's own bounding box). `node tools/recolour-293.js` bakes them from `robot.orig.bin`. The viewer (`mods/preview-293/index.html`, serve with `node tools/preview-server.js 8802 mods/preview-293`) applies the same rules live; "Colour picked part" appends a rule; "Save rules" downloads the file.
- 293 palette from their photos: aluminium 80/20 and plates, black 3D-printed parts / motors / belts, blue bumper, tan intake rollers, steel gears and shafts. The CAD has no colours of its own. Yellow roller cords, the black net and the white bumper numbers are not in the CAD (the net is added in code; numbers use the game's numeral system).
- Simplified CAD motors, battery and PDH are single big triangles: **vertex-colour bands blur into gradients**. A stand-in model experiment (clean boxes/cylinders, `USE_STANDINS` in `robot-build-293.js`) worked technically but the user preferred the CAD meshes, so it is off.

### 5.4 Per-robot facts: 293 SPIKE
- Base 1323 with the turret moved to 293's corner (CAD ring fit about (-189.7, 118.1) mm CAD) and the bowl/rotor to the rotor centre. Dye Rotor spins 3 rev/s (`Findexer.java`: 3 x 36 rps at the motor).
- Numbers (`mods/robot-overrides-293.json`): 125 lb (56.7 kg, user's figure; their PathPlanner file says 74.1 kg), capacity 50 (45 with the net down, more expanded), frame 0.686 m, bumper 0.889 m, max speed 3.70 m/s, turn 4.71 rad/s, drive 8.142857:1, steer 12.8:1, wheel radius 0.04953 m, turret cruise 6 / accel 40 (rad/s, rad/s^2; faster than their code), intake 12 bps, fire 8 bps, `rpmTolerance` 360, net roof 0.5461 m expanding 0.15 m, shot spread pitch 3 / yaw 2.5-3.5 / speed 8-12 % (the "unreliability").
- Intake is **two parts** on the same pivot: `intake` (plates, rollers) and `intake_lever` (lever arms + crossbar); both fold 75 degrees from the CAD (deployed) pose. Unnamed roller wheels (parts 472, 481) are forced into the roller groups.
- Drawn turret yaw is turned a further 180 degrees (`alignDeg` 360 in the model) after a visual check; the physics axle stays where the base robot's ball path expects it.
- Bumpers: the renderer draws **full-rectangle bumpers** in the game's bumper cloth (so alliance colour works) and four number panels ("293" in block digits, white, at the left end of each side seen from outside) using the game's own numeral texture/material. The game's projected numbers were clipped by 1323's cut-out bumper outline, so they are hidden.
- Side nets: black diamond mesh on three sides (two long sides plus the front end), ending in front of the turret, stretching with the game's net joint.

### 5.5 What worked and what didn't (shooter geometry)
- **Shot power depends on the shooter axle placement**: with the physics axle moved to 293's real flywheel (0.47 m high, in front of the turret pivot) shots were weak and balls piled up the turret column (probe: balls reached ~0.8 m and left slowly and sideways). Putting the axle where the base robot's ball path expects it (behind the pivot) restores full power: with spread off the test scored 7-9 against 1323's 10-11. The drawn flywheel then sits ~17 cm from the launch point; no rotation of a rigid model lines both up.
- Probing launches in the worker (ball position relative to the turret at launch, speed, direction) was noisy; **scoring in the standard test with spread off** (2 runs) was the reliable metric.
- Dropping shots with an input gate (`score` off for part of every 0.6 s cycle) made the flywheel and hood cycle ("hood goes back and forth", weak shots). Misses now come from spread instead.
- Removing 1323's aluminium cover plate over the hopper and the two tall back-corner posts is fine; trimming the polycarbonate walls lets balls roll out the back. Removing the base net's cover patches over the hopper keeps forward shots (intake facing the hub) from clipping the net.
- The base turret column (pillar) is kept; lowering its top did not help.
- Net roof lower than the shooter exit (0.46 m) blocks shots; the original 0.546 m with extra expansion is right.

### 5.6 Team 293's code (read, github.com/Team293/Rebuilt, 2026)
- Swerve (Phoenix 6 / CTRE `TunerConstants`): 3.70 m/s at 12 V (a second unused file says 3.79), angular 0.75 rot/s, drive 8.142857, steer 12.8, couple ratio 3.5714, wheel 1.95 in; steer stator 60 A, slip 120 A; **no acceleration or slew limits in teleop**; field-centric with a 180 degree flip for red; deadbands 0.05 (controller) plus 10 % in the request; linear stick curve; right bumper slow mode (translation x0.2, rotation x0.5); left-stick press reverses driver input; Y/B/A/X snap heading to 0/270/180/90 with a heading PID (6/0/0.2); left trigger X-brakes and stops the shooter.
- Turret: 84:10 gear; Motion Magic cruise 3.5 rot/s, accel 10 rot/s^2 at the motor (about 150 deg/s, 428 deg/s^2 at the turret); soft limits about +-180 degrees with wrap-and-unwind at the seam; pose offset (-0.3, -0.2) m, 51.8 degrees from forward; aim tolerance 40 degrees (very loose); feed gate: turret within tolerance AND flywheel within 6 RPS AND launch requested.
- Shot map (distance m: rpm / hood deg): 2.0: 2000/25, 2.5: 2150/25, 3.0: 2200/25, 3.5: 2400/27, 4.0: 2500/27, 4.5: 2600/27, 4.9: 2700/29, 5.88: 3000/35, 17.07: 5000/45. Hood range 15-45 degrees, drops to its floor unless launch is held. Shoot-on-move projects the pose ahead by v x time-of-flight (table 1 m: 0.8 s ... 10 m: 4.0 s) with median/IIR filtering.
- Indexer ("Findexer"): -108 RPS only while feeding; no anti-jam or ball counting. Intake 70 RPS, toggled; deploy is autos-only (servo).
- PathPlanner: mass 74.088 kg, MOI 6.883, defaults 3 m/s and 3 m/s^2; 13 autos. The PathPlanner file disagrees with TunerConstants on gearing/speed; treat 3.7 m/s as real.
- Not yet mimicked in the sim: the 40 degree aim tolerance, the hood dropping between shots, turret lag when the robot spins, their shot map (the sim keeps the base shot tables).

---

## 6. Bots in singleplayer

- **UI:** a BOTS button (a clone of the RULES button, so it matches) in the setup bottom bar opens a panel: Bots on switch; your alliance (up to 2) and opponents (up to 3); search the roster by number or name (custom robots follow the menu switches; 293 only when enabled). Saved in `localStorage.nixBots` `{on, mine:[teams], theirs:[teams]}`.
- **Match plumbing:** `ext-bots.js` wraps the page's worker `postMessage`: on `prepare`/`create` it adds `nixBots` `[{team, alliance, start}]` (same-alliance bots staggered beside you, opponents on the mirrored side) and sets `__nixActive`; on `input` it adds `nixBotIn` `{robotId: input}`. Worker patches (`mod-build.js` "bots in singleplayer"): resolve bot teams with `teamByNumber`, add `...(t.nixBots||[]).map(...)` to the robots list in both match builders (ids 1..n), take `nixBotIn` from the input message, and `tn.set(id, input)` for each bot before every `step`. The prepared-match key includes `nixBots`.
- **Driver:** the FRSim learning bot by **tdizzy56** (https://github.com/tdizzy56/FRSIM-ai-by-claude, `frsim-rebuilt-bot.user.js`, v2.2.3), included with the author's permission (confirmed by them in Discord on 2026-11-27). It has no license file, so the source is **not committed**; `tools/mk-bot-ai.js` generates `mods/bots/frsim-ai.js` from a local clone (`git clone ... mods/frsim-ai-src`): one factory that makes an instance per bot. The AI's decision code is unchanged. Replaced: finding the game (each instance gets `{view, localId}`), the keyboard (a virtual one; `axis()` passes analog values; key sets are read as the bot's input), memory/settings (in memory, learning off), and everything touching the page (menu clicking, leaderboard guard, the AI's own panel). Every edit is asserted.
- **Host** (`ext-bots-ai.js`): per bot an AI instance and a per-bot copy of the view in which that robot is `local` and the human's isn't; ticks about every 30 ms; turns the virtual keys into the engine input (`fwd/side` analog, `J - L` for turn, Shift intake, Space score...). Alliance mapping is identity (section 1.4).
- **Observed:** with 5 bots (2 + 3) a full auto and the first shift played out; bots go collecting, to-hub, shooting, to pass point, passing; both alliances scored. The first version shook (turn sign wrong); fixed by recording one bot's heading loop.
- Not tested: real leaderboard-submit blocking, performance on slow machines, bots with every custom robot type, multiplayer (the button hides there).

---

## 7. Pitfalls and lessons

**Shell and editing**
- Git Bash rewrites arguments that start with `/` (`"/^SINGLEPLAYER$/"` became a file path). Pass plain labels and build the regex inside the script.
- Backslashes get eaten: `\n` inside `node -e "..."`, heredocs, and edit scripts turns into real newlines or loses escapes (`\d`, `\u0001`). Write non-trivial scripts as files, or use explicit `String.fromCharCode(92)`.
- `Compress-Archive` **adds to an existing zip**; a stale zip once carried `extension.pem`, the signing key, into a release zip (caught before upload). `package-ext.js` now deletes the zip first and refuses a zip containing a key or .crx. All earlier release zips were checked and are clean.
- Never force-close all Edge processes: it closes the user's own windows. Launch with a throwaway profile and close your own browser by its debug port.
- PowerShell 5.1: no `&&`; use `;` and `if ($?)`.

**Game and patches**
- Edit contexts must stay inside one module (3.3). Helpers added at chunk start don't work; define them inline.
- Anchors with minified names must be shape-based; test against both game builds if you can.
- Two files named like our ids can differ in what they hold: the game's *page* chunks and *worker* chunks overlap but aren't equal; a patch in a worker-only chunk is invisible to the page (use the BroadcastChannel report).
- Resolve and **keep the game's own relative paths** when re-hosting the worker.
- Turbopack modules are functions `(t,e,...)=>{...}`; names inside differ per module, so don't assume `t.i(NNNN)` ids across builds.
- Minified `teamByNumber` throws for unknown teams; custom robots must be pushed into the roster array and the allow-list.

**Robots**
- Don't trust one calibration run for control signs; confirm in a closed loop (the turn sign was wrong once and right the other way round).
- Inherited colliders (base robot's cover plate, corner posts, walls, net patches) can sit in a different robot's shot path.
- Vertex colours can't have sharp bands on decimated meshes; use separate parts or accept gradients.

**Testing**
- Hidden windows stall the match countdown; use focus emulation.
- Random debug ports per run; close what you open.
- Score noise is large (0-9 on the same settings with spread on). Turn spread off to compare variants, run twice.
- Chrome stable no longer loads an extension from `--load-extension`; use Edge (`FRS_BROWSER`) for extension-path tests. `tools/gfx-shot.js` picks Edge itself. The setup preview uses a separate studio renderer, so the match scene's graphics changes only show in a match.

---

## 8. Working agreements with the project owner
- Don't ask questions you can answer from code or sensible defaults; decide and say what you chose.
- Push and release only when asked; never submit scores to the leaderboard; keep the result guard on for mod robots and bots.
- Commit messages end with the attribution line given for the session; releases note SPIKE (293) is on by default (it can be turned off in the mod menu).
- Keep the third-party AI out of git; releases may bundle it (permission recorded in the README).
- Testing is slow in this environment; the owner often tests in their own browser and reports (their reports have been right every time: trust them over a clean automated run).

## 9. Open items and ideas
- **Graphics overhaul:** see [`GRAPHICS-PLAN.md`](GRAPHICS-PLAN.md). Shipped: the cinematic path, sky shader, field-fitted shadows, a sky-based environment, live menu sliders, and (next release) bloom and colour grading. Next: per-part robot materials, photo mode / video export. The production build still contains the leftovers of a compiled-out **cinematic mode** (settings `cinematic`, `sunAzimuth`, `motionBlur`; a stripped sky shader and environment), which is what the mod switches on. The game's tone mapping is Neutral; its three.js has a `setEffects` hook, but the game's renderer has 8-bit output, which that hook rejects, so bloom and grading wrap `renderer.render` and draw the scene into our own half-float target (see `ext-gfx.js`).
- Formalise robots as `robots/<team>/` folders (spec, model, renderer, colours) with one build command (adding 293 touched ~8 files).
- Store publishing for true auto-update (review risk: a mod that edits another site's game code, bundled CAD).
- Mimic more of 293's code quirks (section 5.6) if scoring behaviour should match their robot.
- Per-part materials (roughness/metalness) need renderer support.
- Possible: bots with the game's own autos; bot difficulty/learning toggles; bots in multiplayer practice.
- A `SHELL` bump is needed if a future guard change is incompatible with already-published rules.

## 10. Release history
v0.2.0 Phoenix (10989) extension; v0.3.0 Bruiser (484); v0.4.0 mod menu and status badge; v0.4.1 Bruiser rates; v0.4.2 for game build 4ed1b885 (no 293); v0.5.0 auto-patching (page only; broke matches for mod robots); v0.5.1 worker patched, 293 off by default, new menu (bug: matches never started); v0.5.2 fix; v0.6.0 models from GitHub (about 0.2 MB), published rules, M logo; v0.7.0 bots in singleplayer with the FRSim AI; v0.8.0 optional graphics overhaul (phase 0: cinematic lighting, sky shader, Golden hour / Daylight); v0.8.1 sky-based environment reflections, bloom and colour grading, live sliders in mod menu and Settings > Display, clickable version changelog; v0.8.2 SPIKE (293) out of beta and on by default (hub accuracy, shots clear the net, faster drive, 22 bps intake, 6 bps fire).
