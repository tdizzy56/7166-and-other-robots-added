> ## Download: Grapefruit (7166) + the 2026 FIM State Championship field winners
>
> **[⬇ Download the extension (zip)](https://github.com/tdizzy56/7166-and-other-robots-added/raw/master/download/frs-mods-fim-field-winners.zip)**  ·  23 MB  ·  [download folder](download/)
>
> This copy of the mod adds team **7166 Red Thunder Robotics' Grapefruit** (from its CAD), the **10 other FIM State Championship field winners** (27, 2337, 2586, 2767, 3538, 3668, 4327, 6090, 7197, 8280; 2767 from its CAD, the rest built from their photos).
>
> **Install**
> 1. Download the zip above. If you have another FRS Mods extension installed, remove it first (only one can run).
> 2. Right-click the zip → **Extract All**.
> 3. Open `chrome://extensions` (or `edge://extensions`), turn on **Developer mode**, click **Load unpacked** and pick the extracted folder (the one with `manifest.json` in it).
> 4. Open [rebuilt.frsim.com](https://rebuilt.frsim.com/) and reload once. The pill next to the logo should say **Mods loaded successfully**.
>
> **Mod leaderboard:** finish a full singleplayer match and a card at the bottom left asks for your name to post the run to the FRS Mods leaderboard, which only people with this mod see. It ranks by margin (your score minus the opponent's, like the game's boards). **BOARD** on the setup screen shows each player's best run with each robot. The game's own leaderboard stays blocked while a mod robot is in use.
>
> **Version 1.0.0** works with the December game update (build `ccbb4c16`) and brings the original author's rebuilt AI bots. **BOTS** and **BOARD** now sit between the game's new **BACK** button and **RULES**. If you have an older copy loaded, remove it, extract the new zip and load that folder.
>
> When the game updates and the pill turns red, this copy needs a rebuild (it does not take the original author's automatic fixes).

<div align="center">
  <img src="tools/brand/icons/icon128.png" width="76" alt="FRS Mods">
  <h1>FRS Mods</h1>
  <p><b>Custom robots, AI opponents and an optional golden-hour look<br>for the FRC REBUILT simulator.</b></p>
  <p>
    <a href="https://github.com/vrobot-2/nix-10989-rebuilt-sim/releases/latest"><img src="https://img.shields.io/github/v/release/vrobot-2/nix-10989-rebuilt-sim?style=for-the-badge&label=download&color=facc15" alt="Latest release"></a>
    <a href="https://github.com/vrobot-2/nix-10989-rebuilt-sim/releases"><img src="https://img.shields.io/github/downloads/vrobot-2/nix-10989-rebuilt-sim/total?style=for-the-badge&label=downloads&color=0c0c0d&labelColor=facc15" alt="Total downloads"></a>
    <a href="https://rebuilt.frsim.com/"><img src="https://img.shields.io/badge/play-rebuilt.frsim.com-2563eb?style=for-the-badge" alt="FRC REBUILT sim"></a>
    <a href="https://frsmods.team10989.org"><img src="https://img.shields.io/badge/website-frsmods.team10989.org-0c0c0d?style=for-the-badge&labelColor=facc15&color=0c0c0d" alt="FRS Mods website"></a>
  </p>
  <p>
    <img src="docs/screenshots/hero-match.webp" width="100%" alt="A REBUILT match with the mods loaded">
  </p>
</div>

> **[FRS Mods website](https://frsmods.team10989.org)** — screenshots, install steps and the full changelog in one page.

A browser extension for [FRC REBUILT](https://rebuilt.frsim.com/) that adds three CAD-accurate robots, single-player AI bots, and a cinematic graphics mode. It is a fan project, built for practice and fun.

> **Not affiliated with FIRST or FRS.** Do not submit scores with a modded robot or with bots on — the extension's result guard is there to make sure you can't.

## Download

Every release carries every platform. Get it from the [latest release](https://github.com/vrobot-2/nix-10989-rebuilt-sim/releases/latest):

| Platform | File | Notes |
|---|---|---|
| Edge, Chrome, Brave | `nix-extension.zip` | unzip somewhere permanent, then load it unpacked |
| Windows | `frs-mods-desktop-windows-*.zip` or `install.ps1` | the app has offline play, Discord Rich Presence and an update notice; the exe is not code-signed yet |
| Linux, macOS | `frs-mods-desktop-linux-*.tar.gz`, `frs-mods-desktop-macos-*.tar.gz` | no offline mode yet; not tested on real hardware |
| Android | `frs-mods-android-*.apk` | signed, with offline play |

Developing or fixing a game update: see [docs/DEV-TOOLS.md](docs/DEV-TOOLS.md).

## What's inside

### Three robots, built from the teams' own CAD

| Robot | Team | What it is |
|---|---|---|
| **Phoenix** | **10989** BLAST Robotics · Berwyn, PA | Swerve, 4.3 m/s, ~50-ball open-top hopper, 12 balls/s shooter, shoot-on-the-move slowdown |
| **Bruiser** | **484** Roboforce · Havertown, PA | 360° turret, four-bar intake, hooded shooter, 105 lb |
| **SPIKE [Afterburner]**  | **293** · Pennington, NJ | Corner turret over a spinning Spindexer hopper, sliding-element hood, MK4 swerve |
| **Grapefruit** | **7166** Red Thunder Robotics · Laingsburg, MI | Slide-out intake with an expanding 90-ball hopper, sloped roller floor, drum shooter with a hood on the drum shaft, WCP X2St swerve; little to no shoot-on-the-move |

Each robot is drawn from the team's published CAD, with moving swerve modules, intakes, hoods and turrets driven by the game's own joint positions. The physics spec is the closest matching in-game robot, with every value the simulator exposes overridden from the team's code and CAD. SPIKE is off by default while its numbers are still being checked.

<p align="center">
  <img src="docs/screenshots/bruiser-484.webp" width="49%" alt="Bruiser 484 intaking">
  <img src="docs/screenshots/spike-293.webp" width="49%" alt="SPIKE 293 shooting">
</p>

### AI bots in singleplayer

A **BOTS** button on the setup screen adds up to two AI teammates and three opponents, picked from any team in the roster. They drive themselves, cycle game pieces, shoot and pass. Bots stay off until you add them, the result guard turns on while they play, and the button is hidden in multiplayer.

The driver is the [FRSim learning bot by **tdizzy56**](https://github.com/tdizzy56/FRSIM-ai-by-claude), used with permission. Its decision code is unchanged; the mod gives each bot its own view of the match, a virtual keyboard and private memory so several can run at once.

### Optional graphics overhaul

The mod menu's **Graphics** section switches on the cinematic renderer that is still hiding in the game: a warm low sun, long shadows fitted to the whole field, a real sky with a sun disc, and a sky-based environment so the metal parts catch the sun and the shadows turn cool blue. Bloom and a colour grade (warm highlights, cool shadows, saturation, contrast, vignette) sit on top. Two looks are included, **Golden hour** and **Daylight**, plus **Custom** with sliders for sun direction and height, sun strength, exposure, sky light, haze distance, bloom, saturation, contrast, warmth and vignette.

Graphics is **off by default** and changes only rendering (physics, replays and scoring are untouched). Switching it on or off and moving the sliders updates the running match live, with no reload. Every patched value falls back to the game's own when it is off.

<p align="center">
  <img src="docs/screenshots/gfx-compare.webp" width="100%" alt="Vanilla, Golden hour and Daylight compared">
</p>

### Scouting inside the game

A **SCOUTING** button on the multiplayer menu opens [First Pick](https://firstpicks.github.io/) data in the game's own style: top drivers, best robots, best partners and matchups, looked up automatically for your FRSim username. Data and rankings are First Pick's, used with their OK.

<p align="center"><img src="docs/img/scouting.png" width="80%" alt="Scouting panel"></p>

### Vanilla whenever you want

"Mods on" off leaves the game byte-for-byte unmodified. The result guard blocks leaderboard writes once a modded robot is in use, and all game edits are applied in memory at load time — the real site is never changed.

## Screenshots

| Robot picker | Match start |
|---|---|
| <img src="docs/screenshots/picker.png" width="100%" alt="Robot picker with Phoenix, Bruiser and SPIKE"> | <img src="docs/screenshots/match-start.webp" width="100%" alt="Match start"> |

| Open-top hopper | Shooting |
|---|---|
| <img src="docs/screenshots/match-intake.webp" width="100%" alt="Balls overflowing the hopper"> | <img src="docs/screenshots/match-shooting.webp" width="100%" alt="Shooting at the hub"> |

<p align="center">
  <img src="docs/screenshots/mod-menu.webp" width="420" alt="The mod menu">
</p>

## Site

A one-page overview lives in [docs/index.html](docs/index.html) (served by GitHub Pages if enabled: Settings → Pages → `/docs`).

## Install

1. Download **`nix-extension.zip`** from the [latest release](https://github.com/vrobot-2/nix-10989-rebuilt-sim/releases/latest) and unzip it somewhere permanent.
2. Open `chrome://extensions` (or `edge://extensions`), turn on **Developer mode**, choose **Load unpacked**, and pick the unzipped folder.
3. Open [rebuilt.frsim.com](https://rebuilt.frsim.com/) and reload once. The status pill next to the site logo should say **Mods loaded successfully**.
4. Click the toolbar icon to choose robots, bots and graphics. Some changes need a reload.

Chrome no longer installs a `.crx` from disk outside the Web Store, so use the unpacked folder. On Edge, unpacked extensions work the same way.

## Build it yourself

Needs Node 22. There are no npm packages.

```powershell
node tools/build-all.js                  # local extension -> mods/extension (load unpacked)
node tools/build-all.js --release 0.8.4  # also writes dist/patches.json and packs the .zip
```

To run the simulator against a local copy of the game files instead of the live site:

```powershell
node tools/fetch-live.js                 # game files -> site-js-live/ (not committed)
node tools/robot-build.js                # CAD -> model data (needs the Onshape exports in mods/raw/)
node tools/mod-build.js                  # patched files -> mods/patched/
$env:FRC_VISIBLE=1; node tools/frsim-preview.js
```

The extension contains none of the game's code, only the edits. It hooks the game's module loader and applies shape-matched patches, so small game updates that rename minified variables usually keep working. When a patch cannot be found, the game is left unmodified and the status pill says which part failed. See [`docs/KNOWLEDGE-BASE.md`](docs/KNOWLEDGE-BASE.md) for the full architecture.

## Credits

This project only exists because other people published their work:

- **FRC teams 10989 BLAST Robotics, 484 Roboforce and [293](https://github.com/Team293/Rebuilt)** — the CAD and robot code they published, which make the robots look and behave the way they do.
- **[tdizzy56](https://github.com/tdizzy56/FRSIM-ai-by-claude)** — the FRSim learning bot behind single-player bots, used with permission.
- **The FRS team** — the REBUILT simulator and its community.
- **FRC teams 2910, 2056 and 1323** — their in-game robots are the physics baselines for Phoenix, Bruiser and SPIKE.
- **Onshape, Chief Delphi and GitLab** — where the teams' CAD and code live.
- **Everyone who tested matches, reported anchor breaks, and put up with "reload and try again".**

Built and maintained by [vrobot-2](https://github.com/vrobot-2). If you are on one of these teams and want something changed or removed, please open an issue.

## Status

- **Bruiser, Phoenix and SPIKE** are playable. SPIKE's intake stow angle and mass are estimates, and its bumper outline comes from the 1323 base robot.
- **Bots** have been tested with five robots in a full match. They have not been stress-tested on slow machines.
- **Graphics** has the cinematic lighting, field-fitted shadows, the sky shader, a sky-based environment, bloom, colour grading and live sliders. Per-part robot materials and photo mode are next — see [`docs/GRAPHICS-PLAN.md`](docs/GRAPHICS-PLAN.md).
- Limelight/odometry auto-aim is not simulated; that logic lives inside the game's compiled physics.

More notes, test commands and the release history are in [`docs/KNOWLEDGE-BASE.md`](docs/KNOWLEDGE-BASE.md). The old README is kept as [`README-OLD.md`](README-OLD.md).

<div align="center">
  <sub>Fan project. No game assets or team CAD are redistributed in this repository.</sub>
</div>
