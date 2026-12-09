'use strict';
// Pack mods/extension into mods/nix-extension.zip (for "Load unpacked"). Windows.
// The zip holds only the extension's own files; the check below refuses a zip with the signing key or a .crx in it.
const { execFileSync } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os');
const mods = path.join(__dirname, '..', 'mods'), ext = path.join(mods, 'extension'), zip = path.join(mods, 'nix-extension.zip'), crx = path.join(mods, 'extension.crx'), pem = path.join(mods, 'extension.pem');
const edge = ['ProgramFiles(x86)', 'ProgramFiles'].map(v => process.env[v] && path.join(process.env[v], 'Microsoft', 'Edge', 'Application', 'msedge.exe')).find(p => p && fs.existsSync(p));
const ps = (cmd, env) => execFileSync('powershell.exe', ['-NoProfile', '-Command', cmd], { env: { ...process.env, ...env } }).toString();

fs.rmSync(zip, { force: true });                                     // Compress-Archive adds to an existing zip, so start from nothing
// bsdtar (tar.exe, ships with Windows 10+) writes forward-slash paths; Compress-Archive wrote backslashes, which break unzip on Mac/Linux
execFileSync(process.env.SystemRoot ? path.join(process.env.SystemRoot, 'System32', 'tar.exe') : 'tar', ['-a', '-cf', zip, '-C', ext, ...fs.readdirSync(ext)]);
const list = ps('Add-Type -AssemblyName System.IO.Compression.FileSystem; $z = [IO.Compression.ZipFile]::OpenRead($env:NIX_ZIP); $z.Entries | ForEach-Object { $_.FullName }; $z.Dispose()', { NIX_ZIP: zip }).trim().split(/\r?\n/);
if (list.some(n => /\.(pem|crx)$/i.test(n)) || !list.includes('manifest.json')) { fs.rmSync(zip, { force: true }); throw new Error('the zip has the wrong contents: ' + list.join(', ')); }
console.log('zip holds ' + list.length + ' files, manifest at the top, no key');

// the .crx is no longer built or published: Chrome and Edge will not install it from disk, so it only confused people
for (const f of [zip]) if (fs.existsSync(f)) console.log(path.basename(f).padEnd(18), (fs.statSync(f).size / 1e6).toFixed(1) + ' MB');
