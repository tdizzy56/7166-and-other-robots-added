// Injects the FRS Mods changelog into FRSim's own changelog dialog when opened by clicking the game's version number.
(function () {
  var G = typeof window !== 'undefined' ? window : globalThis;
  if (!G.document) return;
  var ID = 'nix-changelog-section';

  function build() {
    var data = G.__nixChangelog || { version: '0.8.1', entries: [] };
    var wrap = document.createElement('section');
    wrap.id = ID;
    wrap.className = 'mb-5 rounded-xl border border-line bg-paper/60 p-3.5';

    var head = document.createElement('div');
    head.className = 'mb-2.5 flex items-center justify-between gap-2';
    var title = document.createElement('div');
    title.className = 'flex items-center gap-2 text-[13px] font-bold uppercase tracking-wider text-ink';
    var badge = document.createElement('span');
    badge.className = 'rounded bg-[#facc15] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#0c0c0d]';
    badge.textContent = 'FRS MODS v' + data.version;
    var sub = document.createElement('span');
    sub.className = 'text-[12px] font-medium normal-case tracking-normal text-ink-3';
    sub.textContent = 'Mod changelog';
    title.appendChild(badge); title.appendChild(sub);
    head.appendChild(title);
    wrap.appendChild(head);

    var list = document.createElement('div');
    list.className = 'flex flex-col gap-2';
    data.entries.forEach(function (entry, idx) {
      var card = document.createElement('div');
      card.className = 'rounded-lg border px-3 py-2 ' + (idx === 0 ? 'border-[#facc15]/60 bg-surface' : 'border-line bg-surface/60');
      var top = document.createElement('div');
      top.className = 'flex items-center gap-2';
      var ver = document.createElement('span');
      ver.className = 'font-mono text-[11px] font-bold ' + (idx === 0 ? 'text-[#facc15]' : 'text-ink-2');
      ver.textContent = 'v' + entry.v;
      var t = document.createElement('span');
      t.className = 'text-[12.5px] font-semibold text-ink';
      t.textContent = entry.t;
      top.appendChild(ver); top.appendChild(t); card.appendChild(top);

      var ul = document.createElement('ul');
      ul.className = 'mt-1.5 space-y-1 pl-3.5 text-[12px] leading-snug text-ink-2 list-disc';
      entry.items.forEach(function (txt) {
        var li = document.createElement('li');
        li.textContent = txt;
        ul.appendChild(li);
      });
      card.appendChild(ul);
      list.appendChild(card);
    });
    wrap.appendChild(list);
    return wrap;
  }

  function tick() {
    try {
      var off = false; try { off = localStorage.getItem('nixModsOff') === '1'; } catch (e) { }
      var h = document.getElementById('changelog-title');
      var cur = document.getElementById(ID);
      if (!h || off) { if (cur && cur.parentNode) cur.parentNode.removeChild(cur); return; }
      var dlg = h.closest('[role="dialog"]');
      if (!dlg) return;
      var body = dlg.querySelector('.overflow-y-auto') || dlg.children[1];
      if (!body || cur) return;
      body.insertBefore(build(), body.firstChild);
    } catch (e) { }
  }
  setInterval(tick, 300);
})();
