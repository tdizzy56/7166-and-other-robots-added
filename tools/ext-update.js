// Self-update page (extension page). The browser will not update a sideloaded extension by itself, so this page does it:
//  1. you pick the extension's own folder once (File System Access picker; the handle is kept in this extension's IndexedDB),
//  2. it downloads the latest release zip from GitHub, checks it, writes every file into that folder, then reloads the extension.
// Nothing leaves your machine except the GitHub download. The zip is only accepted when its manifest.json names the same extension
// and a newer version than the one running.
(function () {
  var REPO = 'vrobot-2/nix-10989-rebuilt-sim', API = 'https://api.github.com/repos/' + REPO + '/releases/latest', ASSET = 'nix-extension.zip';
  var $ = function (id) { return document.getElementById(id); };
  var cmp = function (a, b) { a = String(a).replace(/^v/, '').split('.').map(Number); b = String(b).replace(/^v/, '').split('.').map(Number); for (var i = 0; i < 3; i++) { if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) - (b[i] || 0); } return 0; };
  var cur = chrome.runtime.getManifest(), latest = null, handle = null, busy = false;

  // ---- folder handle store ----
  function db() { return new Promise(function (res, rej) { var r = indexedDB.open('nix-update', 1); r.onupgradeneeded = function () { r.result.createObjectStore('kv'); }; r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; }); }
  function kvGet(k) { return db().then(function (d) { return new Promise(function (res) { var q = d.transaction('kv').objectStore('kv').get(k); q.onsuccess = function () { res(q.result); }; q.onerror = function () { res(null); }; }); }); }
  function kvSet(k, v) { return db().then(function (d) { return new Promise(function (res, rej) { var t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = res; t.onerror = function () { rej(t.error); }; }); }); }

  function log(msg, kind) { var d = document.createElement('div'); d.className = 'ln ' + (kind || ''); d.textContent = msg; $('log').appendChild(d); $('log').scrollTop = 1e9; }
  function state(t) { $('state').textContent = t; }

  // ---- zip reading (stored or deflate; the release zip is made by PowerShell's Compress-Archive) ----
  function u16(b, o) { return b[o] | (b[o + 1] << 8); }
  function u32(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }
  async function inflate(data) {
    var ds = new DecompressionStream('deflate-raw'), w = ds.writable.getWriter(); w.write(data); w.close();
    return new Uint8Array(await new Response(ds.readable).arrayBuffer());
  }
  async function unzip(buf) {
    var b = new Uint8Array(buf), eocd = -1;
    for (var i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (u32(b, i) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('not a zip file');
    var n = u16(b, eocd + 10), off = u32(b, eocd + 16), out = [];
    for (var k = 0; k < n; k++) {
      if (u32(b, off) !== 0x02014b50) throw new Error('bad zip directory');
      var method = u16(b, off + 10), csize = u32(b, off + 20), usize = u32(b, off + 24), nl = u16(b, off + 28), el = u16(b, off + 30), cl = u16(b, off + 32), lh = u32(b, off + 42);
      var name = new TextDecoder().decode(b.subarray(off + 46, off + 46 + nl)).replace(/\\/g, '/');
      off += 46 + nl + el + cl;
      if (/\/$/.test(name)) continue;
      if (u32(b, lh) !== 0x04034b50) throw new Error('bad zip entry');
      var ds = lh + 30 + u16(b, lh + 26) + u16(b, lh + 28), raw = b.subarray(ds, ds + csize), data;
      if (method === 0) data = raw; else if (method === 8) data = await inflate(raw); else throw new Error('unsupported zip method ' + method);
      if (data.length !== usize) throw new Error('size mismatch in ' + name);
      out.push({ name: name, data: data });
    }
    return out;
  }
  function safe(name) { return name && !/^([a-zA-Z]:|\/)/.test(name) && name.split('/').every(function (p) { return p && p !== '.' && p !== '..'; }); }

  async function sha256(buf) { var h = new Uint8Array(await crypto.subtle.digest('SHA-256', buf)); return Array.prototype.map.call(h, function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }

  async function writeFile(dir, path, data) {
    var parts = path.split('/'), d = dir;
    for (var i = 0; i < parts.length - 1; i++) d = await d.getDirectoryHandle(parts[i], { create: true });
    var fh = await d.getFileHandle(parts[parts.length - 1], { create: true }), w = await fh.createWritable();
    await w.write(data); await w.close();
  }

  async function checkFolder(h) {
    var f;
    try { f = await (await h.getFileHandle('manifest.json')).getFile(); } catch (e) { throw new Error('no manifest.json in that folder'); }
    var m = JSON.parse(await f.text());
    if (m.name !== cur.name) throw new Error('that folder holds "' + m.name + '", not this extension');
    return m;
  }

  async function perm(h, ask) {
    var o = { mode: 'readwrite' };
    if ((await h.queryPermission(o)) === 'granted') return true;
    return ask && (await h.requestPermission(o)) === 'granted';
  }

  async function getLatest() {
    var r = await fetch(API, { headers: { Accept: 'application/vnd.github+json' } });
    if (!r.ok) throw new Error('GitHub answered ' + r.status);
    var j = await r.json(), a = (j.assets || []).filter(function (x) { return x.name === ASSET; })[0];
    if (!a) throw new Error('the latest release has no ' + ASSET);
    return { tag: j.tag_name, url: a.browser_download_url, digest: a.digest || null, notes: j.name || '' };
  }

  async function pickFolder() {
    try {
      var h = await window.showDirectoryPicker({ id: 'frs-mods', mode: 'readwrite' });
      await checkFolder(h); await kvSet('dir', h); handle = h; log('Folder set: ' + h.name, 'ok'); render();
    } catch (e) { if (e && e.name !== 'AbortError') log(String(e.message || e), 'bad'); }
  }

  async function update() {
    if (busy) return; busy = true; $('go').disabled = true;
    try {
      if (!handle) throw new Error('choose the extension folder first');
      if (!(await perm(handle, true))) throw new Error('write access to the folder was not allowed');
      await checkFolder(handle);
      state('Downloading ' + latest.tag + '...'); log('Downloading ' + latest.url);
      var r = await fetch(latest.url); if (!r.ok) throw new Error('download failed (' + r.status + ')');
      var buf = await r.arrayBuffer();
      if (latest.digest && /^sha256:/.test(latest.digest)) {
        var got = await sha256(buf); if (got !== latest.digest.slice(7)) throw new Error('the download does not match its published checksum');
        log('Checksum matches', 'ok');
      }
      state('Checking...'); var files = await unzip(buf);
      var mf = files.filter(function (f) { return f.name === 'manifest.json'; })[0];
      if (!mf) throw new Error('the release has no manifest.json');
      var nm = JSON.parse(new TextDecoder().decode(mf.data));
      if (nm.name !== cur.name) throw new Error('the release is a different extension');
      if (cmp(nm.version, cur.version) <= 0) throw new Error('the release (' + nm.version + ') is not newer than this one (' + cur.version + ')');
      if (files.some(function (f) { return !safe(f.name) || /\.(pem|crx)$/i.test(f.name); })) throw new Error('the release has an unsafe file name');
      state('Installing ' + nm.version + '...');
      // everything except the manifest first, the manifest last: an interrupted update then leaves the old version loadable
      var rest = files.filter(function (f) { return f !== mf; });
      for (var i = 0; i < rest.length; i++) await writeFile(handle, rest[i].name, rest[i].data);
      await writeFile(handle, 'manifest.json', mf.data);
      log('Wrote ' + files.length + ' files', 'ok'); state('Updated to ' + nm.version + '. Reloading...');
      chrome.storage.local.remove('nixUpdate');
      setTimeout(function () { chrome.runtime.reload(); }, 800);
    } catch (e) { log(String(e && e.message || e), 'bad'); state('Update failed'); busy = false; $('go').disabled = false; }
  }

  function render() {
    $('cur').textContent = 'v' + cur.version;
    $('latest').textContent = latest ? latest.tag : '...';
    var newer = latest && cmp(latest.tag, cur.version) > 0;
    $('folder').textContent = handle ? handle.name : 'not chosen';
    $('pick').textContent = handle ? 'Change folder' : 'Choose folder';
    $('go').style.display = newer ? '' : 'none';
    $('go').disabled = busy || !handle;
    if (!latest) state('Checking for updates...');
    else if (!newer) state('You are up to date');
    else state(handle ? 'Update available: ' + latest.tag : 'Update available: choose the extension folder to install it');
  }

  async function init() {
    $('pick').onclick = pickFolder; $('go').onclick = update; render();
    try { handle = (await kvGet('dir')) || null; } catch (e) { }
    if (handle) { try { await checkFolder(handle); } catch (e) { handle = null; log('The saved folder no longer works: ' + e.message, 'bad'); } }
    render();
    try { latest = await getLatest(); } catch (e) { log('Could not check for updates: ' + e.message, 'bad'); state('Could not check for updates'); return; }
    render();
    // opened from the menu's update button: go ahead when the folder is already allowed (no click needed)
    if (location.hash === '#go' && handle && latest && cmp(latest.tag, cur.version) > 0 && (await perm(handle, false))) update();
  }
  window.__nixUpdate = { unzip: unzip, writeFile: writeFile, safe: safe, cmp: cmp };   // used by the build test
  init();
})();
