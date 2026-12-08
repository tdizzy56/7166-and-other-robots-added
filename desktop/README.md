# FRS Mods Desktop (v0.3.0)

The FRC REBUILT simulator (https://rebuilt.frsim.com) in its own window, with the FRS Mods built in. Windows desktop, plus an experimental Android build.

- Loads the real site, so the game, your saved settings and multiplayer behave as in a browser. **Nothing of the game is bundled.**
- Same mods as the browser extension: custom robots (10989, 484, 293), runtime patching, graphics overhaul, scouting, singleplayer bots (the bot AI is a separate download, see the main README).
- Frameless window with its own bar (drag the top edge, buttons at the top right). The bar draws over the page, so it follows any background.
- **Discord Rich Presence:** on by default while Discord is running (the app looks for Discord's local endpoint and connects to nothing else). The gear icon next to minimize opens the panel where you turn it off, and your choice is remembered. It shows only "In the menus / In a match / In a multiplayer match" and "Mods on", never names. (The Spectate button adds your room link; see below.)
- Needs the WebView2 runtime (already on Windows 10/11).

## Install (recommended)
In Windows PowerShell:
```powershell
& ([scriptblock]::Create((irm https://raw.githubusercontent.com/vrobot-2/nix-10989-rebuilt-sim/master/desktop/install.ps1)))
```
A branded installer window downloads the newest release, installs it for your user (no admin rights), adds Start menu and optional desktop shortcuts, and registers an uninstaller in Settings > Apps. Files fetched this way carry no "downloaded from the internet" mark, so SmartScreen stays quiet. Options: `-Silent`, `-Uninstall`, `-InstallDir <path>`, `-NoShortcuts`. Or download `install.ps1` from the release and run it.

## Run without installing
Unzip and run `frs-mods.exe`. The Windows exe is not code signed yet (needs a certificate, see SIGNING.md), so SmartScreen may warn: More info, Run anyway.

## Features
- **Offline mode (Windows):** while online the app keeps its own copy of the game's files in your local app data (`FRS Mods\cache`). Start it with no connection and single-player runs from that copy. Play once online first (include a match). The copy is yours and is never part of the app or its releases.
- **Spectate button:** also on by default while Discord is running. It adds a Spectate link to your Discord status, linking to your multiplayer room (the game's own invite link, `?room=CODE`) while you are in one. Turn it off in the gear panel. Not tested in a live multiplayer room, and whether the invite joins as a spectator is the game's call (it does not offer watching in rollback-netcode rooms).
- **Update check:** the app looks for a newer desktop release and shows a green "Update" pill in the bar; click it to open the release page. Nothing installs by itself.
- **Android:** `frs-mods-android-v0.3.0.apk` (arm64, signed with the project release key; certificate SHA-256 in SIGNING.md). Same mods, and offline mode too: play once online (include a match), then it runs from the app's own copy of the game with no connection. Tested on an emulator only, not a real phone. On this build the pill showed "Bots off" on Android while robots worked. Rich Presence and the window bar are desktop-only.

## Discord overlay (the in-game overlay)
Discord's overlay hooks games by name and graphics API, and a WebView2 window is a browser. To try: Discord, User Settings, Registered Games, Add It, pick `frs-mods.exe`, toggle the overlay. It probably will not attach; if not, use window sharing or a second monitor.

## Build
Windows: `node tools/build-all.js`, `node desktop/prep.js`, then in `desktop/`: `cargo build --release`.
Android: install the Android SDK and NDK, then in `desktop/`: `cargo tauri android init`, `cargo tauri android build --debug --apk --target aarch64`.

## Not done yet
Windows code signing (needs a certificate), a Play Store listing.
