# FRS Mods Desktop (prototype, v0.2.0)

The FRC REBUILT simulator (https://rebuilt.frsim.com) in its own window, with the FRS Mods built in. Windows only for now.

- Loads the real site, so the game, your saved settings and multiplayer behave as in a browser. **Nothing of the game is bundled.**
- Same mods as the browser extension: custom robots (10989, 484, 293), runtime patching, graphics overhaul, scouting, singleplayer bots (the bot AI is a separate download, see the main README).
- Frameless window with its own bar (drag the top edge, buttons at the top right). The bar draws over the page, so it follows any background.
- **Discord Rich Presence:** off by default. The round dot in the bar turns it on. It shows only "In a match / In the menus" and "Mods on", never names or rooms.
- Requires the WebView2 runtime (already on Windows 10/11).

## Run
Unzip and run `frs-mods.exe`. Not code signed, so Windows SmartScreen may warn: More info, Run anyway.

## Discord overlay (the in-game overlay)
Discord's overlay hooks games by name and by graphics API, and a WebView2 window is a browser. Try it yourself: Discord, User Settings, Registered Games, Add It, pick `frs-mods.exe`, then toggle the overlay. It probably will not attach. If it does not, use Discord's own window sharing or a second monitor.

## Build
`node tools/build-all.js`, `node desktop/prep.js`, then in `desktop/`: `cargo build --release`.

## New in 0.2.0
- **Offline mode (Windows):** while online the app keeps its own copy of the game's files in your local app data (FRS Mods\cache). Start it with no connection and single-player runs from that copy. Play once online first. The copy is yours and is never part of the app.
- **Spectate button (optional):** the triangle in the bar adds a Spectate link to your Discord status, pointing at the page you are on while in a match. Off by default. I could not verify that the game's page address is a joinable spectate link, so treat it as experimental.
- **Update check:** the app looks for a newer desktop release and shows a green Update pill in the bar; click to open the release page. Nothing installs by itself.
- **Android (debug APK, untested on a device):**  (arm64). Build: install the Android SDK/NDK, then in desktop/: , . Offline mode, Rich Presence and the window bar are desktop-only.

## Not done yet
Code signing, a store-ready Android build, offline mode on Android.
