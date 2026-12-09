# Development tools

Everything runs from one entry point: `node tools/dev.js <command>`. Run it without a command to list them. Packages are only needed for the diff and split tools: `node tools/dev.js deps` installs `acorn` and `prettier` into `tools/.dev` (gitignored).

## When the game updates (the common case)
The nightly watcher opens an issue when the live build id changes. Then:

```
node tools/dev.js watch      # a few KB: has the live build id changed? (exit 10 when it has)
node tools/dev.js update     # fetch the new chunks, keep the old ones as a snapshot, check every patch, diff old against new
node tools/dev.js check      # just: do all patches apply? (offline, seconds, names the failing patch and the line)
node tools/dev.js diff <old> # structural diff of two builds, names the changed modules and marks our patched ones
node tools/dev.js find "<text or regex>" [--re]   # where does this code live now? (re-finds an anchor)
node tools/dev.js build && node tools/dev.js test
```

Patch anchors in `tools/mod-build.js` match by shape (regexes that capture the game's minified names), so renames alone do not break them. A real code change in a patched spot shows up in `diff` with the marker "one of our patched chunks", and `check` names the patch that no longer matches.

## Commands
| command | what it does |
| --- | --- |
| `status` | live build vs ours, and whether the patches apply |
| `watch` | only compares build ids (no browser) |
| `fetch` | records the chunks the live game loads into `site-js-live/` (needs Chrome) |
| `snapshot` | copies `site-js-live` to `cache/builds/<build>` for later diffs |
| `diff <id\|dir> [new]` | module-by-module diff, normalised for minification |
| `check [dir]` | runs the patcher without writing anything; exit 1 on a failure or skip |
| `find "<text>" [--re]` | searches all chunks and shows the module and context |
| `module <id>` | prints an annotated module from the local `re/` tree |
| `split` | rebuilds `re/`, the local annotated source (gitignored, never published) |
| `build` | patches the game files and builds the extension into `mods/extension` |
| `test` | smoke test against the live game plus the 3 v 3 bots test |
| `bots` | bots only: a full 3 v 3 match, checks that no two robots start overlapping |
| `map [out.png]` | screenshot of the setup map with bots (checks the picker's look) |
| `shot <port> <out.png>` | screenshot of the running desktop app (started with `--remote-debugging-port`) |
| `release` | prints the versions that have to move together |

## Other scripts
`tools/smoke.js` (end-to-end checks, `--attach PORT` tests the desktop app), `tools/test-bots.js`, `tools/rebuilt-session.js` (a DevTools-protocol session that can reach the start of a match), `tools/check-build.js`, `tools/diff-builds.js`, `tools/find-code.js`, `tools/show-module.js`, `tools/re-split.js`, `tools/dev-setup-map.js`.

## The annotated source
`re/` holds the game's modules, beautified and annotated. It is local only: the game's code is not ours to publish. The public description is [GAME-INTERNALS.md](GAME-INTERNALS.md).
