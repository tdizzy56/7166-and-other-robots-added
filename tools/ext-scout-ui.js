// Scouting screen (page side, MAIN world): a SCOUTING button on the multiplayer menu opens First Pick (firstpicks.github.io)
// full screen inside the game, so you can look teams up while you wait for a room. The iframe is created on the first open and
// kept (hidden) afterwards so the page keeps its state; Esc or CLOSE returns to the game.
(function () {
  var G = typeof window !== 'undefined' ? window : globalThis;
  if (!G.document || G.__nixScout) return;
  var URL_ = 'https://firstpicks.github.io/#profile', BTN = 'nix-scout-btn', OV = 'nix-scout';
  G.__nixScout = { url: URL_ };

  var css = '#' + OV + '{position:fixed;inset:0;z-index:2147482500;display:none;flex-direction:column;background:#0c0c0d;color:#f2f2f0;font:700 11px/1 ui-monospace,Consolas,monospace}' +
    '#' + OV + '.open{display:flex}' +
    '#' + OV + ' .bar{display:flex;align-items:center;gap:10px;height:46px;flex:none;padding:0 14px 0 400px;border-bottom:1px solid #28282c;letter-spacing:.08em;text-transform:uppercase}' +
    '#' + OV + ' .bar b{flex:1;font-size:12px}#' + OV + ' .bar b span{color:#8a8a90;font-weight:600;margin-left:8px}' +
    '#' + OV + ' .bar a,#' + OV + ' .bar button{padding:8px 12px;border:1px solid #3a3a40;background:transparent;color:#f2f2f0;font:inherit;letter-spacing:inherit;text-transform:inherit;text-decoration:none;cursor:pointer}' +
    '#' + OV + ' .bar a:hover,#' + OV + ' .bar button:hover{border-color:#facc15;color:#facc15}' +
    '#' + OV + ' iframe{flex:1;width:100%;border:0;background:#fff}' +
    '#' + OV + ' .fail{display:none;flex:1;align-items:center;justify-content:center;flex-direction:column;gap:12px;color:#8a8a90}';
  var styled = false;
  function ensureStyle() {
    if (styled || document.getElementById('nix-scout-style')) { styled = true; return; }
    var host = document.head || document.documentElement; if (!host) return;
    var st = document.createElement('style'); st.id = 'nix-scout-style'; st.textContent = css; host.appendChild(st); styled = true;
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  var ov = null, frame = null;
  function build() {
    ov = el('div'); ov.id = OV;
    var bar = el('div', 'bar'), t = el('b', null, 'Scouting'); t.appendChild(el('span', null, 'First Pick'));
    var open = el('a', null, 'Open in new tab'); open.href = URL_; open.target = '_blank'; open.rel = 'noopener';
    var close = el('button', null, 'Close  Esc'); close.type = 'button'; close.onclick = hide;
    bar.appendChild(t); bar.appendChild(open); bar.appendChild(close); ov.appendChild(bar);
    document.documentElement.appendChild(ov);
  }
  function show() {
    ensureStyle(); if (!ov) build();
    if (!frame) {
      frame = document.createElement('iframe'); frame.src = URL_; frame.title = 'First Pick scouting';
      frame.setAttribute('allow', 'clipboard-write; fullscreen'); frame.setAttribute('referrerpolicy', 'no-referrer');
      ov.appendChild(frame);
    }
    ov.classList.add('open');
  }
  function hide() { if (ov) ov.classList.remove('open'); }
  G.addEventListener('keydown', function (e) { if (e.key === 'Escape' && ov && ov.classList.contains('open')) { e.stopPropagation(); hide(); } }, true);

  // the multiplayer menu: find the BROWSE ROOMS entry and add a SCOUTING entry with the game's own classes beneath its group
  function find(text) {
    var bs = document.querySelectorAll('button');
    for (var i = 0; i < bs.length; i++) if ((bs[i].innerText || '').trim().toUpperCase() === text && bs[i].offsetParent !== null) return bs[i];
    return null;
  }
  function tick() {
    try {
      var off = false; try { off = localStorage.getItem('nixModsOff') === '1'; } catch (e) { }
      var cur = document.getElementById(BTN), browse = off ? null : find('BROWSE ROOMS');
      if (!browse) { if (cur && cur.parentNode) cur.parentNode.removeChild(cur); return; }
      ensureStyle();
      if (cur && cur.previousElementSibling !== null && cur.parentNode === browse.parentNode) return;
      if (cur && cur.parentNode) cur.parentNode.removeChild(cur);
      var b = browse.cloneNode(true); b.id = BTN; b.type = 'button';
      // replace the label text node inside the clone (the game's markup keeps it in a span next to a chevron)
      var w = document.createTreeWalker(b, NodeFilter.SHOW_TEXT), n, done = false;
      while ((n = w.nextNode())) if (/browse rooms/i.test(n.nodeValue)) { n.nodeValue = 'SCOUTING'; done = true; break; }
      if (!done) b.textContent = 'SCOUTING';
      b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); show(); });
      var host = browse.parentNode; host.insertBefore(b, browse.nextSibling);
    } catch (e) { }
  }
  setInterval(tick, 500);
})();
