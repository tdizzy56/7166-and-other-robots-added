'use strict';
// Copies the app's own Android sources into the generated project (gen/ is not committed) and adds the network-state permission.
//   cargo tauri android init   (once)   then   node desktop/prep-android.js   then   cargo tauri android build ...
const fs = require('fs'), path = require('path');
const gen = path.join(__dirname, 'gen', 'android', 'app', 'src', 'main');
const pkg = path.join(gen, 'java', 'org', 'team10989', 'frsmods');
if (!fs.existsSync(pkg)) { console.error('run: cargo tauri android init'); process.exit(1); }
for (const f of ['MainActivity.kt', 'OfflineClient.kt']) fs.copyFileSync(path.join(__dirname, 'android', f), path.join(pkg, f));
const mf = path.join(gen, 'AndroidManifest.xml'); let x = fs.readFileSync(mf, 'utf8');
if (!/ACCESS_NETWORK_STATE/.test(x)) { x = x.replace(/(<manifest[^>]*>)/, '$1\n    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />'); fs.writeFileSync(mf, x); }
console.log('android sources copied');
