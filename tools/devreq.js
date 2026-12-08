'use strict';
// require() for the dev tools' optional packages (acorn, prettier). They are installed on demand into tools/.dev (gitignored) so the repo has no
// package.json dependencies:   node tools/dev.js deps
const path = require('path'), fs = require('fs');
const DIR = path.join(__dirname, '.dev');
module.exports = name => {
  try { return require(name); } catch (e) { /* not installed globally */ }
  try { return require(path.join(DIR, 'node_modules', name)); } catch (e) { /* not installed locally either */ }
  console.error(`missing package "${name}": run  node tools/dev.js deps  once`); process.exit(2);
};
module.exports.DIR = DIR; module.exports.installed = () => fs.existsSync(path.join(DIR, 'node_modules', 'acorn'));
