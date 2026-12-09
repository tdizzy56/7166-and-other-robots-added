'use strict';
// Print one game module from the local annotated tree (re/, built by node tools/dev.js split), with its // NOTE comments.
//   node tools/show-module.js <module-id> [--head N]
const fs = require('fs'), path = require('path');
const id = process.argv[2], hi = process.argv.indexOf('--head'), head = hi > 0 ? +process.argv[hi + 1] : 0, root = path.join(__dirname, '..', 're', 'src');
if (!id) { console.error('usage: node tools/show-module.js <module-id> [--head N]'); process.exit(2); }
if (!fs.existsSync(root)) { console.error('re/ does not exist: run node tools/dev.js split'); process.exit(2); }
const hits = []; for (const d of fs.readdirSync(root)) { const f = path.join(root, d, id + '.js'); if (fs.existsSync(f)) hits.push(f); }
if (!hits.length) { console.error('module ' + id + ' not found'); process.exit(1); }
for (const f of hits) { const t = fs.readFileSync(f, 'utf8').split('\n'); console.log('=== ' + path.relative(path.join(__dirname, '..'), f) + ' (' + t.length + ' lines)'); console.log((head ? t.slice(0, head) : t).join('\n')); }
