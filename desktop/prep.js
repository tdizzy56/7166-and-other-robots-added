'use strict';
// Copies the built page script of the extension into desktop/resources so the app can embed it.   node desktop/prep.js
// Run node tools/build-all.js first (it makes mods/extension). The copy is not committed.
const fs = require('fs'), path = require('path');
const from = path.join(__dirname, '..', 'mods', 'extension', 'guard.js'), to = path.join(__dirname, 'resources', 'guard.js');
if (!fs.existsSync(from)) { console.error('missing ' + from + ': run node tools/build-all.js first'); process.exit(1); }
fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to);
console.log('guard.js -> desktop/resources (' + (fs.statSync(to).size / 1024).toFixed(0) + ' KB)');
