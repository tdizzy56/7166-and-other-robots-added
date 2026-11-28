# NIX 10989 for the FRC REBUILT sim

A mod that adds a full custom robot, team 10989 **NIX** (BLAST Robotics' REBUILT robot "Phoenix"), to the real [REBUILT sim](https://rebuilt.frsim.com/). It uses the team's Onshape CAD for the look and numbers read from the team's robot code for how it behaves.

This is for fun and practice. It never submits scores to the leaderboard. Do not submit scores with the modded robot.

## Screenshots

| Robot picker | Match start |
|---|---|
| ![picker](docs/screenshots/picker.png) | ![start](docs/screenshots/match-start.webp) |

| Shooting | Open-top hopper |
|---|---|
| ![shooting](docs/screenshots/match-shooting.png) | ![intake](docs/screenshots/match-intake.png) |

## What the robot has

- **Look:** the CAD model with swerve modules that steer and spin, intake arm and rollers, hood, shooter drum, sliding hopper, bumpers in the alliance colour, and the NIX plate.
- **Speed and weight:** 110 lb (49.9 kg). Drive feel like team 6329's robot (max 4.3 m/s, turn rate 9, acceleration 8), swerve gearing from the code.
- **Intake:** about 10 balls per second, arm swings about 130 degrees and takes about 0.75 s to deploy or stow.
- **Shooter:** about 12 balls per second, hood travel 27.5 degrees. Shot spread is 30% worse than 2910's: pitch 1.3 degrees, yaw 1.04 degrees, speed 7.8%.
- **Open top:** hopper holds about 50 balls and then overflows over the top, so the intake never stops.
- **Shooting while moving:** drive speed is cut to 25% and turning to 30% while the shoot key is held. Shoot-on-move shows as 10% in the spec panel.
- **Range rules:** from 3 m to 4 m from the hub the fire rate drops, to about 40% of normal at 4 m and beyond. Shot power also stops rising past 3 m, so far shots fall short.

The body underneath (frame, drivetrain, trench clearance, feeding) is 2910's, because the game's physics needs a complete robot spec. Everything the game lets us set is NIX's own.

## How it works

The game is a Next.js app with the physics in compiled Rust (WASM). The mod does not change the game's physics. Instead `tools/mod-build.js` makes patched copies of four game files and `tools/asset-cache.js` serves them to a browser session that the tools launch themselves:

1. **Roster:** adds 10989 to the allowed list and builds the NIX spec from a copy of 2910's spec plus `mods/robot-overrides.json`.
2. **Spec panel:** shows NIX's numbers, including shoot-on-move.
3. **Robot builder:** injects `mods/nix-render.js`, which hides the game's robot meshes and draws the CAD model, animated from the game's own joint positions.
4. **Player input:** the shoot slowdown and the 3 m to 4 m range rules.

Nothing is uploaded and the real site is never changed. Sessions run from a local copy of the game files.

## Setup

Needs Node 22 and Chrome. No npm packages.

```powershell
node tools/fetch-live.js        # download the game files into site-js-live/ (not in this repo)
node tools/robot-build.js       # CAD -> model data (needs the Onshape export in mods/raw/, not in this repo)
node tools/mod-build.js         # write the patched files into mods/patched/
$env:FRC_VISIBLE=1; node tools/frsim-preview.js   # open a Chrome window with NIX selected
```

`node tools/test-custom.js` picks NIX, starts a match, and prints the spec panel and top speed.

The patcher finds game code by anchor text and stops with an error if the game updates and an anchor changes. It is built for one game build at a time.

## Second robot: team 484 Roboforce "Bruiser"

The same machinery adds Bruiser (a turret robot: 4-bar intake, hooded shooter, 4 swerve modules) from its public CAD (Chief Delphi release, Onshape export as one assembly GLB) and public code (GitLab, read for numbers).

- `tools/robot-build-484.js <V2 Assembly.glb>` splits the assembly into mechanism groups (swerve, turret, hood, four-bar arms and front frame, spinning wheels and pulleys) and computes all game-frame geometry (module positions, turret pivot, shooter axle, the turn that aims the ball out of the back at yaw 0). Output: `mods/preview-484/robot.json|bin`.
- `tools/viewer-484.html` (served with `node tools/preview-server.js 8803 mods/preview-484`) is a viewer with hover ids, turret, hood and steer sliders, for checking the split.
- `mods/robot-overrides-484.json` holds the numbers: 105 lb, 4.42 m/s (the code's 14.5 ft/s), 8 balls/s out, 15 in, 360 degree turret, ~50 ball hopper. The physics base is 2056 "Desperate Measures" (a turret robot with the same bumper size); the module positions, turret pivot, shooter axle and hopper/feed lane are overridden from the CAD. Shot power uses 2056's proven table.
- `mods/bruiser-render.js` draws the CAD in the game and drives it from the game's own joints (steer, wheel spin, turret yaw, hood, intake slide -> four-bar).

Open items: the shot spread is a placeholder, the four-bar stowed pose is an estimate, and the hood direction is chosen so the hood rises as its angle grows.

## Third robot: team 293 SPIKE

Corner turret over a Dye Rotor (spinning-fin hopper floor), sliding-element hood, dropdown intake, MK4 swerve. Sources: their CAD (`Top Level Assembly.glb`) and code (github.com/Team293/Rebuilt).

- `node tools/robot-build-293.js "<Top Level Assembly.glb>"` writes `mods/preview-293/robot.json|bin` (865k triangles, served as `/__nix/robot-293.*`). The CAD has few real colours, so colours come from part names (`COLOURS` in the script). Motors and swerve internals are simplified harder. Bearing balls, hardware, game pieces and parts outside the robot are dropped.
- CAD frame: -y is the intake side, -x is right, +z up. Game = ((y-cy), z, (x-cx)) / 1000.
- Physics base: 1323 (the only game robot with a spindexer bowl and rotor). `custom293` in `tools/mod-build.js` moves the turret to 293's corner (CAD inner-race centre, about 0.12 m back and 0.20 m right; their code says (-0.3, -0.2)), moves the bowl to the rotor's centre, spins it at 3 rev/s (Findexer.java), sets the turret range to ±180° (TurretIOTalonFX), and uses top speed 3.70 m/s and the 1.95 in wheels (TunerConstants). It keeps 1323's brain and shot tables. Preload seats inside the turret column are dropped, so it starts with 6 balls rather than 8.
- `mods/spike-render.js` (generated by `tools/mk-spike-render.js` from `bruiser-render.js`) draws the model. The game's turret shoots along its +x at yaw 0, so the model is turned 180° (`alignDeg`).
- Tests: `node tools/test-293.js SPIKE 293` (pick, shoot, aim probe) and `node tools/test-leak.js SPIKE 293` (no balls left outside the bumper).

Open items: the robot name ("SPIKE 293") and mass are placeholders. The intake stow angle (75°) is an estimate. The hood swing is 20°. The bumper outline is 1323's. The extension popup has no hide switch for 293 yet.

## Bots in singleplayer

On the singleplayer setup screen a **BOTS** button (bottom bar, next to RULES) opens a panel where you add AI robots to your alliance (up to 2) and to the opposing alliance (up to 3), picking any team from the roster, including the custom robots. They start beside you and across the field and drive themselves. Bots are off until you add some. Results are not submitted while bots are on (the result guard turns on), and the button hides in multiplayer.

How it works: the game's singleplayer match has one robot, but its physics engine already runs several robots from a list and takes one input per robot each step. Patches in `tools/mod-build.js` ("bots in singleplayer") add the bots to that list and feed their inputs to the engine; `tools/ext-bots.js` (config, start spots, the worker hook), `tools/ext-bots-ai.js` (the driver) and `tools/ext-bots-ui.js` (the panel) run in the page.

**The AI** is the FRSim learning bot by **tdizzy56** ([FRSIM-ai-by-claude](https://github.com/tdizzy56/FRSIM-ai-by-claude), `frsim-rebuilt-bot.user.js`), used with the owner's permission (tdizzy56 confirmed in Discord on 27 Nov 2026 that it can be included in this mod). That repo has no license file, so its source is **not committed here**; it is bundled into the released extension: `tools/mk-bot-ai.js` reads a local clone (`git clone https://github.com/tdizzy56/FRSIM-ai-by-claude mods/frsim-ai-src`) and generates `mods/bots/frsim-ai.js`, a factory that makes one driver per bot. Its decision code runs unchanged; the generator replaces how it finds the game (each bot gets its own view of the match), its keyboard (a virtual one, read as the bot's input) and its memory (in memory, per bot), and removes everything that touches the page. Every edit is asserted, so a new AI version fails loudly. `node tools/build-all.js` includes it when the generated file exists; `NO_BOT_AI=1` leaves it out of a build.

Checked in the live game with 5 bots (2 + 3): a full auto and the first shift played out, the bots collected, went to the hub, shot and passed, and both alliances scored. Not tested: the leaderboard guard against a real submit, and performance on slow machines.

## Graphics (optional)

The mod menu's **Graphics** section can switch on a golden-hour look for the match: a warm low sun, long shadows across the whole field, a real sky gradient with a sun disc, environment colour and exposure controls. Two looks are included, **Golden hour** and **Daylight**; it is off by default, applies on the next page reload, and only changes rendering (physics, replays and scoring are untouched). With it off every patch falls back to the game's own values.

This uses the leftover cinematic renderer found in the game (sun constants, field-fitted shadow camera) and adds our own sky shader and settings. Files: `tools/ext-gfx.js` (settings), `tools/gfx-presets.js` (looks), `tools/gfx-shot.js` (before/after shots and frame times). Details and the roadmap (sky reflections, bloom, live sliders): [`docs/GRAPHICS-PLAN.md`](docs/GRAPHICS-PLAN.md).

## Chrome extension

Build everything with one command:

- `node tools/build-all.js` builds the local extension with every robot into `mods/extension` (load unpacked).
- `node tools/build-all.js --release 0.8.0` makes a release: it also writes `dist/patches.json` and packs `mods/nix-extension.zip` and `mods/extension.crx` (`tools/package-ext.js`). SPIKE (293) is included but off by default in the menu (beta). Commit and push `dist/patches.json`, then attach the zip and crx to a GitHub release.

The extension does **not** contain the game's code, only our edits. In the page, `guard.js` hooks the game's module loader (`globalThis.TURBOPACK`) and patches each module as it registers, so file names don't matter. Each edit is tried as exact text first and then by shape (`tools/ext-autopatch.js`: short minified names become wildcards), so small game updates that only rename variables keep working. Today's edits were checked against the previous game build and all of them were found. Anything that can't be found leaves the game unmodified, and the status pill says which part.

Updates come in three levels:

1. **Small game updates:** nothing to do, the shape matching handles renames.
2. **Patch fixes:** rebuild with `--release` at the **same** version and push `dist/patches.json`. Installed extensions fetch it from GitHub (at most every 30 minutes) and use it on the next page load, as long as it was built for their version.
3. **Breaking changes** (new robots, model files, big game rewrites): make a new release with a higher version. The status pill turns yellow and links to it.

`node tools/check-frs.js` opens Edge with the extension on the live site and prints the status pill.
### Mod menu and retry button

The extension's toolbar icon opens a small **mod menu** (`tools/ext-popup.html`): the status of the open FRS tab, a master "Mods on" switch (off leaves the game unmodified, applies after a reload), per-robot switches that hide Phoenix or Bruiser in the robot picker, a switch for the status badge, a locked "Result guard" row, the Graphics switch and look selector, Reload page and Open FRS. Its settings are carried into the page by `tools/ext-bridge.js`. Next to the status badge on the page there is a **↻ retry** button that reloads the page and tries the mods again. `node tools/check-menu.js` opens a window and checks the badge, the retry button, the popup and a switch.

### Safety guard

The extension also loads `tools/nix-guard.js` into the page before the game. Once NIX is in use (the setup screen shows Robot 10989, or a match starts with it) the guard blocks every non-GET request except preference saving, `sendBeacon`, WebSocket and WebTransport until the page is reloaded, so a result cannot be sent to the leaderboard. It also hides the NIX card on screens whose text looks like multiplayer or ranked. The blocking was tested in a local session. The multiplayer hiding is a text heuristic and was not tested against the real multiplayer screen. I could not find the exact leaderboard request, so the guard blocks all writes instead.

### CRX

`mods/extension.crx` and `mods/nix-extension.zip` are build outputs and are not committed; they are attached to the GitHub release. Current Chrome will not install a .crx from disk outside the Web Store or a managed policy, so use the unpacked folder (or the unzipped zip) with Load unpacked.

## Layout

- `mods/robot-overrides.json` - every NIX number, the main file to edit
- `mods/nix-render.js` - the renderer injected into the game
- `mods/phoenix-facts.md` - numbers read from the team's code (branch `viratScaffold` of the team's repository)
- `tools/mod-build.js`, `tools/asset-cache.js`, `tools/rebuilt-session.js` - the patcher, file server and Chrome session driver
- `tools/robot-build.js` - turns the CAD export into the model data
- `tools/test-*.js` - checks that launch a match and measure things
- `tools/build-diff-extension.js` (the extension), `tools/build-userscript.js`, `tools/mod-server.js` - the extension builder, plus an old Tampermonkey experiment that does not work (it cannot replace scripts already in the page).
- `NOTES.md` - longer notes and the steps to port to a new game build

## What is not in this repo

The game's files, anything copied from them, the CAD export and model data, and the team's code. They are either not ours to share or are rebuilt by the scripts above.

## Known gaps

- The Limelight and odometry auto-aim simulation is not built. Auto-aim runs inside the game's compiled physics.
- The hopper slide uses its own motion, not the game's hopper part.
- The 4 second intake dip while shooting in the team's code is not reproduced.
