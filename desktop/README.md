# FRS Mods Desktop (v0.2.0)

The FRC REBUILT simulator (https://rebuilt.frsim.com) in its own window, with the FRS Mods built in. Windows desktop, plus an experimental Android build.

- Loads the real site, so the game, your saved settings and multiplayer behave as in a browser. **Nothing of the game is bundled.**
- Same mods as the browser extension: custom robots (10989, 484, 293), runtime patching, graphics overhaul, scouting, singleplayer bots (the bot AI is a separate download, see the main README).
- Frameless window with its own bar (drag the top edge, buttons at the top right). The bar draws over the page, so it follows any background.
- **Discord Rich Presence:** off by default. The round dot in the bar turns it on. It shows only "In a match / In the menus" and "Mods on", never names or rooms.
- Needs the WebView2 runtime (already on Windows 10/11).

## Run
Unzip and run `frs-mods.exe`. Not code signed, so Windows SmartScreen may warn: More info, Run anyway.

## New in 0.2.0
- **Offline mode (Windows):** while online the app keeps its own copy of the game's files in your local app data (`FRS Mods\cache`). Start it with no connection and single-player runs from that copy. Play once online first (include a match). The copy is yours and is never part of the app or its releases.
- **Spectate button (optional):** the triangle in the bar adds a Spectate link to your Discord status, pointing at the page you are on while in a match. Off by default. Not verified that the game's page address is a joinable spectate link, so treat it as experimental.
- **Update check:** the app looks for a newer desktop release and shows a green "Update" pill in the bar; click it to open the release page. Nothing installs by itself.
- **Android (debug APK, not tested on a device):** `frs-mods-android-debug.apk`, arm64. Rich Presence, the window bar and offline mode are desktop-only.

## Discord overlay (the in-game overlay)
Discord's overlay hooks games by name and graphics API, and a WebView2 window is a browser. To try: Discord, User Settings, Registered Games, Add It, pick `frs-mods.exe`, toggle the overlay. It probably will not attach; if not, use window sharing or a second monitor.

## Build
Windows: `node tools/build-all.js`, `node desktop/prep.js`, then in `desktop/`: `cargo build --release`.
Android: install the Android SDK and NDK, then in `desktop/`: `cargo tauri android init`, `cargo tauri android build --debug --apk --target aarch64`.

## Not done yet
Code signing, a store-ready Android build, offline mode on Android.
