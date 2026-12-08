# Game internals (summary)

What we learned by reading the FRC REBUILT simulator (rebuilt.frsim.com, build 66c3c153) for the FRS Mods project. This is a description in our own words. It contains none of the game's code. The annotated source (about 560 beautified modules with notes) lives in a local `re/` folder that is gitignored and never published; `node tools/re-split.js` rebuilds it from `tools/fetch-live.js` output (needs `prettier` and `acorn` on `NODE_PATH`).

Everything here was found by static reading only. Items marked *inferred* were not tested. See also [KNOWLEDGE-BASE.md](KNOWLEDGE-BASE.md).

## Layout
A Next.js (Turbopack) app: about 560 modules in 60 chunks (React UI, a three.js / react-three-fiber scene, stores, a physics web worker), plus a Rust physics engine compiled to WebAssembly (`frs_match.wasm`, with a no-SIMD twin; about 2,150 functions, 90 exports, function names kept).

## Running a match
1. The menu asks the worker to *prepare* a match (the engine loads early, keyed by the match options) and the match screen then sends *create*.
2. The worker builds a config with a helper that returns **one robot with id 0**, then hands it to the wasm engine as JSON strings. The same helper exists for the older TypeScript engine, which the page no longer selects (it is reachable only if the `engine` value is changed).
3. The engine steps at a fixed 240 Hz. Each step the page writes 11 doubles per robot (x, y, turn, intake, score, outtake, climb, block, stow, fieldRelative, hood) and reads back pose and field buffers. The worker only feeds input for robot 0, and everything else gets neutral input.

## Several robots in one match
- The wasm engine itself accepts a `robots` list of any length, indexed by position. `solo` is stored but never branches the logic (*high confidence*), so a solo match with several robots should work.
- Rules the engine and page enforce: unique ids, preload 0 to 8, every team must resolve through the game's own roster, and an upper bound near 250 robots (*low confidence*).
- Catches for adding bots: the worker's input map covers only robot 0, the prepared-match key must include the extra robots, and the server checkpoint hash covers every robot's pose.
- There is **no built-in AI driver** for non-player robots. Each team's "brain" is its robot code (inputs to actuator commands). Auto routines are match-wide (the same one runs for every robot), and any input above a small threshold cancels it, so bots should send neutral input during auto if the game's auto is wanted (*inferred*).
- Our earlier note that the game "dropped the robots array" was wrong: it is built in JavaScript one layer below where our old patch hooked in. Bots in singleplayer were rebuilt on this (tested: a 3 v 3 solo match runs six robots with legal, non-overlapping starts; up to 3 per alliance including you).
- The game's own start-pose clamp (bumper footprint at the robot's heading, walls, hub, trench posts, bump, trench clearance for the robot's height) is reused by the bot position picker, so bots start where the game would allow a robot to start.

## Robot roster
24 robot specs (23 allow-listed teams plus a variant), post-processed by a chain of passes (cover derivation, cosmetic skins). The picker uses the allow-list; lookup by team number uses the full list. Stock robots are normalised to one mass (61.235 kg). A spec holds mass and inertia, swerve drive, intake, superstructure (shooter, hood), climber, joints, parts, look and colours, and a brain kind. Our mods inject after the early passes, so they skip the first cover and skin steps.

## Multiplayer
Rooms use a 4-character code from `A-H J-N P-Z 2-9`, in `?room=CODE` (legacy `?r=`). A WebSocket upgrades to WebTransport. Spectating is a seat state (no alliance) and works in server-authoritative rooms, friend watch and ranked watch, but not in rollback-netcode matches. `?spectate=` takes a friend, not a room.

## Run validation (client side)
A solo run is registered only for plain matches (not free play, builder auto, practice or ice). The page records an input log, sends state-hash checkpoints (every 60 ticks), gets a server salt and run id, and uploads the log for server re-simulation. Versions are locked by the wasm hash and a rollback wire version. What the server verifies is not visible from the client. The game also has a console guard that reloads the page when it detects DevTools.

## Intro and UI
The intro is a React overlay that only shows on the main game routes, opens after about 2.75 s (4.3 s at most) and is skipped by any key, click or gamepad button. The 1018x318 SVG is the site wordmark, not the intro. Telemetry goes to the game's own endpoints; no third-party analytics SDK was found. Settings and run data persist in localStorage and IndexedDB.

## Wasm engine
Export families: `fs_*` runs a match, `fo_*` is the room and prediction API, `fg_*` plays replays, `fx_*` handles save and restore and errors, and four small test worlds (`ff_*`, `fm_*`, `fp_*`, `fr_*`). Setup errors are plain strings read through an error export; `fs_new` returns 0 on failure and `fs_step` a negative value.

## Open questions
Whether Rust applies the same cancel-auto rule as the TypeScript engine, what the four test worlds are for, the exact robot limit, and whether the server accepts non-default run options.
