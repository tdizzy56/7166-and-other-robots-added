'use strict';
// One command for the whole extension build.
//   node tools/build-all.js                      local build with every robot (load mods/extension unpacked)
//   node tools/build-all.js --release 0.5.1      release build: writes dist/patches.json and packs nix-extension.zip + extension.crx
//   add --no293 to leave SPIKE (293) out (releases include it since v0.8.2)
// Steps: recolour the 293 model, patch the game files (mod-build), build the extension (build-diff-extension), and for a release pack it.
const { execFileSync } = require('child_process'), path = require('path');
const args = process.argv.slice(2), has = f => args.includes(f), ri = args.indexOf('--release'), version = ri >= 0 ? args[ri + 1] : null;
if (ri >= 0 && !/^\d+\.\d+\.\d+$/.test(version || '')) { console.error('usage: node tools/build-all.js [--release X.Y.Z] [--no293]'); process.exit(1); }
const env = { ...process.env };
if (has('--no293')) env.NO293 = '1';
if (version) { env.RELEASE = '1'; env.EXT_VERSION = version; }
const run = (script, ...a) => { console.log('\n> node tools/' + script, a.join(' ')); execFileSync(process.execPath, [path.join(__dirname, script), ...a], { stdio: 'inherit', env }); };
if (!has('--no293')) run('recolour-293.js');
run('mod-build.js');
run('build-diff-extension.js');
if (version) run('package-ext.js');
console.log('\ndone' + (version ? ': v' + version + ' packed in mods/ (nix-extension.zip, extension.crx) and dist/patches.json updated' : ': mods/extension is ready to load unpacked'));
