# Code signing

## Android (done)
Releases are signed with a release key (`frsmods-release.jks`, certificate "Virat Ponugoti, FRS Mods, Team 10989"). The key and its passwords live **outside the repo** in `%USERPROFILE%\.frsmods-keys\`. Back that folder up: Android will refuse to update an installed app that is signed with a different key, so losing it means users must uninstall and reinstall.

Sign a build:
```
cargo tauri android build --apk --target aarch64
zipalign -f -p 4 app-universal-release-unsigned.apk aligned.apk
apksigner sign --ks frsmods-release.jks --ks-key-alias frsmods --out frs-mods-android.apk aligned.apk
```
Certificate SHA-256 (to compare against a download): `ba779e510dc84f13d35b071ddefbae974a112cab4c6be0b04fb98096f4ef63c6`

## Windows (needs a certificate from you)
Windows only stops warning (SmartScreen) for a certificate issued by a trusted authority to a verified identity. A self-signed certificate does not help, so none is used. Options:

1. **SignPath Foundation** (free for open-source projects): apply at signpath.org/foundation with the GitHub repo. They sign releases from CI.
2. **Azure Trusted Signing** (about $10 a month, identity check, works for individuals in supported countries).
3. A normal code-signing certificate from a CA (paid, identity check).

Once you have a `.pfx`: set `FRSMODS_PFX` and `FRSMODS_PFX_PASSWORD`, then run `desktop/sign.ps1` after `cargo build --release`. New certificates start with little SmartScreen reputation, so a warning can still appear for the first downloads.
