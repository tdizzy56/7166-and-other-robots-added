// Graphics settings for the optional graphics overhaul (docs/GRAPHICS-PLAN.md, phase 0 + 1).
// Runs in the page (inside guard.js, before the game) and exposes globalThis.__nixGfx, which the game patches read.
// Sources, lowest priority first: built-in defaults, localStorage.nixGfx, <html data-nix-gfx> (written by the mod menu / bridge).
// Default is off: with Graphics off (or Mods off) the game renders exactly as it did before.
(function () {
  'use strict';
  var G = typeof globalThis !== 'undefined' ? globalThis : self;
  if (G.__nixGfx) return;

  var DEF = {
    on: false,
    preset: 'golden',
    // sun: azimuth from the game's own list, elevation in degrees for the visible disc and the shadow light
    azimuth: 45,
    sunElevDeg: 4,
    shadowElevDeg: 15,
    sunColor: '#ffb066',
    sunIntensity: 2.6,
    // sky shader
    skyTop: '#2f5d99',
    skyHorizon: '#ffc48a',
    skyGlow: 0.8,
    // atmosphere
    fogColor: '#e3bd97',
    fogNear: 45,
    fogFar: 140,
    // fill lighting
    hemiSky: '#d9e6ff',
    hemiGround: '#6b5240',
    hemiInt: 0.55,
    ambient: 0.28,
    // rendering
    toneMapping: 7,       // three.js: 0 none, 1 linear, 2 reinhard, 3 cineon, 4 ACES Filmic, 6 AgX, 7 Neutral
    exposure: 1.05,
    envIntensity: 0.6,    // ground material's reflection strength
    envGain: 3.0,         // brightness of the sky as a light source for the environment maps (a sky is dim next to the game's studio lights)
    sceneEnv: 0.6,        // robots and props: strength of the sky environment (the game uses 0.3)
    probe: 0.5,           // ambient light probe strength (the game uses 0.3)
    groundColor: '#97897a',
    groundRough: 0.5
  };

  var PRESETS = G.__nixGfxPresets || {};   // tools/gfx-presets.js, inlined before this file in guard.js

  function copy(o) { var r = {}; for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) r[k] = o[k]; return r; }
  function merge(into, from) { if (!from || typeof from !== 'object') return into; for (var k in from) if (Object.prototype.hasOwnProperty.call(from, k)) into[k] = from[k]; return into; }
  function core(o) { var c = copy(o || {}); delete c.rev; return c; }
  function readStorage() { try { var raw = localStorage.getItem('nixGfx'); return raw ? JSON.parse(raw) : null; } catch (e) { return null; } }
  function readAttr() { try { var a = document.documentElement && document.documentElement.getAttribute('data-nix-gfx'); return a ? JSON.parse(a) : null; } catch (e) { return null; } }
  // attribute wins over localStorage (the mod menu writes chrome.storage, the bridge mirrors it to the attribute)
  function read() { return merge(merge(copy(DEF), readStorage()), readAttr()); }

  var cur = read();
  cur.rev = 0;
  G.__nixGfx = cur;
  G.__nixGfxDefaults = DEF;
  G.__nixGfxPresets = PRESETS;

  function apply(next, persist) {
    var o = copy(DEF);
    merge(o, next || {});
    o.rev = (G.__nixGfx && G.__nixGfx.rev || 0) + 1;
    G.__nixGfx = o;
    if (persist) { try { localStorage.setItem('nixGfx', JSON.stringify(core(o))); } catch (e) { } }
    try { G.dispatchEvent(new CustomEvent('nix-gfx', { detail: o })); } catch (e) { }
    return o;
  }
  // ---- sky environment (phase 2) ----
  // The game lights robots and the ground from a studio-style environment. With Graphics on, the patched game builds both of its
  // environment maps (the general one and the one metals use) from this sky instead, so aluminium shows the sun glint and the ground
  // and polycarbonate pick up the sky. __nixGfxEnvKey() changes whenever something the sky depends on changes (the game then rebuilds
  // the maps); __nixGfxSky(three, boost) returns a scene holding the sky (boost scales the sun, higher for the metal map).
  var SKY_VERT = 'varying vec3 vDir;void main(){vDir=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}';
  var SKY_FRAG = ['uniform vec3 top;uniform vec3 horizon;uniform vec3 ground;uniform vec3 sunColor;uniform vec3 sunDir;uniform float glow;uniform float boost;uniform float gain;varying vec3 vDir;',
    'void main(){',
    '  vec3 d=normalize(vDir);vec3 sd=normalize(sunDir);',
    '  vec3 c=mix(horizon,top,smoothstep(0.0,0.45,max(d.y,0.0)));',
    '  float s=max(dot(d,sd),0.0);',
    '  c+=sunColor*(pow(s,1200.0)*3.0*boost+pow(s,16.0)*glow*0.6+pow(s,4.0)*0.12*boost);',
    '  c=mix(c,horizon*1.06,pow(1.0-abs(d.y),7.0)*0.45);',
    '  vec3 g=ground*(0.3+0.7*max(sd.y,0.0))*mix(vec3(1.0),sunColor,0.25);',
    '  c=mix(c,g,smoothstep(0.0,-0.3,d.y));',
    '  gl_FragColor=vec4(c*gain,1.0);',
    '  #include <colorspace_fragment>',
    '}'].join('\n');
  function sunDirOf(g) {
    var az = (g.azimuth == null ? 45 : g.azimuth) * Math.PI / 180, el = (g.sunElevDeg == null ? 4 : g.sunElevDeg) * Math.PI / 180;
    return [Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)];
  }
  G.__nixGfxEnvKey = function () {
    var g = G.__nixGfx || {};
    if (!g.on) return 'off';
    return JSON.stringify([g.skyTop, g.skyHorizon, g.groundColor, g.sunColor, g.azimuth, g.sunElevDeg, g.skyGlow, g.envGain]);
  };
  G.__nixGfxSky = function (y, boost) {
    var g = G.__nixGfx || {}, d = sunDirOf(g), C = function (h) { return new y.Es(h); };
    var geo = new y.Gu(50, 48, 24);
    var mat = new y.Zg({
      side: y.tw, depthWrite: false, fog: false,
      uniforms: { top: { value: C(g.skyTop || '#2f5d99') }, horizon: { value: C(g.skyHorizon || '#ffc48a') }, ground: { value: C(g.groundColor || '#97897a') }, sunColor: { value: C(g.sunColor || '#ffb066') }, sunDir: { value: new y.cE(d[0], d[1], d[2]) }, glow: { value: g.skyGlow == null ? 0.8 : g.skyGlow }, boost: { value: boost }, gain: { value: g.envGain == null ? 3 : g.envGain } },
      vertexShader: SKY_VERT, fragmentShader: SKY_FRAG
    });
    var scene = new y.P6();
    scene.add(new y.kE(geo, mat));
    scene.userData.nixDispose = function () { try { geo.dispose(); mat.dispose(); } catch (e) { } };
    return scene;
  };

  // dev / test API: __nixGfxSet({ on:true, ... }) merges a patch and stores it for the next load
  G.__nixGfxSet = function (patch) { return apply(merge(core(G.__nixGfx), patch), true); };
  G.__nixGfxPreset = function (name) {
    if (!PRESETS[name]) return G.__nixGfx;
    var p = copy(PRESETS[name]); p.preset = name;
    return apply(merge(core(DEF), p), true);
  };
  G.__nixGfxReset = function () { return apply(copy(DEF), true); };

  // follow the attribute (mod menu) and localStorage (dev API) without reloading; a change bumps rev so patched
  // components that keep a memo can pick it up on their next render
  var last = JSON.stringify(core(cur));
  setInterval(function () {
    var next = read(), key = JSON.stringify(core(next));
    if (key === last) return;
    last = key;
    apply(next, false);
  }, 800);
})();
