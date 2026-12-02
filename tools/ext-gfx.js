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
    groundRough: 0.5,
    // post-processing (phase 3): bloom, then a colour grade, in linear HDR before the game's tone mapping
    ao: 0,                 // ambient occlusion strength; 0 = off
    aoRadius: 0.6,         // metres
    bloom: 0,              // strength; 0 = off
    bloomThreshold: 1.0,   // linear brightness where glow starts (the sun disc and glints are above 1)
    bloomRadius: 0.7,      // how far it spreads (weight of the lower-resolution levels)
    saturation: 1.0,
    contrast: 1.0,
    warmth: 0,             // -1 cool .. +1 warm (white balance)
    vignette: 0,
    shadowTint: '#ffffff', // multiplies dark areas
    highlightTint: '#ffffff', // multiplies bright areas
    toneAmount: 0          // 0..1 how strongly the two tints apply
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
    if (persist) { try { G.dispatchEvent(new CustomEvent('nix-gfx-save', { detail: JSON.stringify(core(o)) })); } catch (e) { } }   // bridge writes chrome.storage so the menu and the attribute agree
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

  // ---- post-processing (phase 3): bloom + colour grade ----
  // The game's renderer draws the scene into an offscreen half-float (HDR) target and tone-maps in a final output step; effect passes given to
  // renderer.setEffects() run before that step on the linear HDR colour. One combined pass: bright-pass, a chain of downsamples, a tent-filter
  // upsample chain (bloom), then the grade (white balance, split-toning tints, saturation, contrast, vignette). Render-only, off with Graphics off.
  var PV = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}';
  var PF = {
    pre: 'uniform sampler2D tex;uniform vec2 d;uniform float threshold;uniform float knee;varying vec2 vUv;' +
      'void main(){vec3 c=0.25*(texture2D(tex,vUv+d*vec2(-1.0,-1.0)).rgb+texture2D(tex,vUv+d*vec2(1.0,-1.0)).rgb+texture2D(tex,vUv+d*vec2(-1.0,1.0)).rgb+texture2D(tex,vUv+d*vec2(1.0,1.0)).rgb);' +
      'float br=max(c.r,max(c.g,c.b));float soft=clamp(br-threshold+knee,0.0,2.0*knee);soft=soft*soft/(4.0*knee+1e-4);float k=max(soft,br-threshold)/max(br,1e-4);gl_FragColor=vec4(c*k,1.0);}',
    down: 'uniform sampler2D tex;uniform vec2 d;varying vec2 vUv;' +
      'void main(){gl_FragColor=vec4(0.25*(texture2D(tex,vUv+d*vec2(-1.0,-1.0)).rgb+texture2D(tex,vUv+d*vec2(1.0,-1.0)).rgb+texture2D(tex,vUv+d*vec2(-1.0,1.0)).rgb+texture2D(tex,vUv+d*vec2(1.0,1.0)).rgb),1.0);}',
    up: 'uniform sampler2D texHi;uniform sampler2D texLow;uniform vec2 d;uniform float radius;varying vec2 vUv;' +
      'void main(){vec3 s=texture2D(texLow,vUv+vec2(-d.x,-d.y)).rgb+2.0*texture2D(texLow,vUv+vec2(0.0,-d.y)).rgb+texture2D(texLow,vUv+vec2(d.x,-d.y)).rgb' +
      '+2.0*texture2D(texLow,vUv+vec2(-d.x,0.0)).rgb+4.0*texture2D(texLow,vUv).rgb+2.0*texture2D(texLow,vUv+vec2(d.x,0.0)).rgb' +
      '+texture2D(texLow,vUv+vec2(-d.x,d.y)).rgb+2.0*texture2D(texLow,vUv+vec2(0.0,d.y)).rgb+texture2D(texLow,vUv+vec2(d.x,d.y)).rgb;' +
      'gl_FragColor=vec4(texture2D(texHi,vUv).rgb+s/16.0*radius,1.0);}',
    // ambient occlusion: view-space positions rebuilt from the scene depth, 14 spiral samples (rotated per pixel), then a depth-aware blur
    ao: 'uniform sampler2D tDepth;uniform vec2 res;uniform float near;uniform float far;uniform float p00;uniform float p11;uniform float radius;varying vec2 vUv;' +
      'float lin(float d){float z=d*2.0-1.0;return 2.0*near*far/(far+near-z*(far-near));}' +
      'vec3 posAt(vec2 uv){float vz=lin(texture2D(tDepth,uv).x);vec2 nd=uv*2.0-1.0;return vec3(nd.x*vz/p00,nd.y*vz/p11,-vz);}' +
      'float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(0.06711056,0.00583715))));}' +
      'void main(){float d0=texture2D(tDepth,vUv).x;if(d0>=0.99999){gl_FragColor=vec4(1.0);return;}' +
      'vec3 P=posAt(vUv);vec3 n=normalize(cross(dFdx(P),dFdy(P)));if(dot(n,P)>0.0)n=-n;' +
      'float rpx=clamp(radius*p11*0.5*res.y/(-P.z),3.0,90.0);float ang=ign(gl_FragCoord.xy)*6.2831853;float occ=0.0;' +
      'for(int i=0;i<14;i++){float t=(float(i)+0.5)/14.0;float rr=mix(0.1,1.0,t)*rpx;float a=ang+float(i)*2.399963;vec2 o=vec2(cos(a),sin(a))*rr/res;' +
      'vec3 v=posAt(vUv+o)-P;float vv=dot(v,v);occ+=max(0.0,dot(v,n)-0.02)/(vv+0.01)*(1.0-clamp(vv/(radius*radius),0.0,1.0));}' +
      'float ao=clamp(1.0-occ*radius/14.0*1.6,0.0,1.0);gl_FragColor=vec4(vec3(ao),1.0);}',
    blur: 'uniform sampler2D tAO;uniform sampler2D tDepth;uniform vec2 dir;uniform float near;uniform float far;varying vec2 vUv;' +
      'float lin(float d){float z=d*2.0-1.0;return 2.0*near*far/(far+near-z*(far-near));}' +
      'void main(){float c=texture2D(tAO,vUv).r;float dc=lin(texture2D(tDepth,vUv).x);float sum=c,w=1.0;' +
      'for(int i=1;i<=5;i++){float g=1.0-float(i)/6.0;for(int s=0;s<2;s++){vec2 uv=vUv+dir*float(i)*(s==0?1.0:-1.0);float dd=lin(texture2D(tDepth,uv).x);' +
      'float wt=g*exp(-abs(dd-dc)/(0.04*dc+0.03));sum+=texture2D(tAO,uv).r*wt;w+=wt;}}gl_FragColor=vec4(vec3(sum/w),1.0);}',
    comp: 'uniform sampler2D tDiffuse;uniform sampler2D tBloom;uniform sampler2D tAO;uniform float aoOn;uniform float bloom;uniform float warmth;uniform float sat;uniform float contrast;uniform float vig;uniform float aspect;' +
      'uniform vec3 shadowTint;uniform vec3 highTint;uniform float toneAmt;varying vec2 vUv;' +
      'void main(){vec3 c=texture2D(tDiffuse,vUv).rgb*mix(1.0,texture2D(tAO,vUv).r,aoOn)+texture2D(tBloom,vUv).rgb*bloom;' +
      'c*=vec3(1.0+warmth*0.18,1.0,1.0-warmth*0.18);' +
      'float l=dot(c,vec3(0.2126,0.7152,0.0722));' +
      'float sh=1.0-smoothstep(0.0,0.6,l);float hi=smoothstep(0.6,2.5,l);' +
      'c=mix(c,c*shadowTint,sh*toneAmt);c=mix(c,c*highTint,hi*toneAmt);' +
      'l=dot(c,vec3(0.2126,0.7152,0.0722));c=mix(vec3(l),c,sat);' +
      'c=0.18*pow(max(c,vec3(0.0))/0.18,vec3(contrast));' +
      'vec2 q=(vUv-0.5)*vec2(aspect,1.0);c*=1.0-vig*smoothstep(0.25,0.95,length(q));' +
      'gl_FragColor=vec4(c,1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'
  };
  var LEVELS = 5;
  function gradeActive(g) { return (g.ao || 0) > 0.005 || Math.abs((g.saturation == null ? 1 : g.saturation) - 1) > 0.005 || Math.abs((g.contrast == null ? 1 : g.contrast) - 1) > 0.005 || Math.abs(g.warmth || 0) > 0.005 || (g.vignette || 0) > 0.005 || ((g.toneAmount || 0) > 0.005); }
  // The game creates its renderer with 8-bit output, so renderer.setEffects() (which needs a half-float output) does nothing here. Instead the patched
  // game hands us its renderer and we wrap render(): while post-processing is on, the match scene is drawn into our own half-float target (4x MSAA),
  // the bloom chain and grade run on it, and the last draw goes to the screen with the renderer's own tone mapping and colour space (as three's OutputPass does).
  function makePost(y, gl) {
    var C = function (h) { return new y.Es(h || '#ffffff'); };
    var geo = new y.ld();
    geo.setAttribute('position', new y.f5(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    geo.setAttribute('uv', new y.f5(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
    var cam = new y.Sc(-1, 1, 1, -1, 0, 1);
    var mk = function (frag, uniforms) { return new y.Zg({ uniforms: uniforms, vertexShader: PV, fragmentShader: frag, depthTest: false, depthWrite: false }); };
    var T = function () { return { value: null }; }, V2 = function () { return { value: new y.cE(0, 0, 0) }; };   // a Vector3 stands in for vec2 (only x and y are read)
    var m = {
      pre: mk(PF.pre, { tex: T(), d: V2(), threshold: { value: 1 }, knee: { value: 0.5 } }),
      ao: mk(PF.ao, { tDepth: T(), res: V2(), near: { value: 0.1 }, far: { value: 100 }, p00: { value: 1 }, p11: { value: 1 }, radius: { value: 0.6 } }),
      blur: mk(PF.blur, { tAO: T(), tDepth: T(), dir: V2(), near: { value: 0.1 }, far: { value: 100 } }),
      down: mk(PF.down, { tex: T(), d: V2() }),
      up: mk(PF.up, { texHi: T(), texLow: T(), d: V2(), radius: { value: 0.7 } }),
      comp: mk(PF.comp, { tDiffuse: T(), tBloom: T(), tAO: T(), aoOn: { value: 0 }, bloom: { value: 0 }, warmth: { value: 0 }, sat: { value: 1 }, contrast: { value: 1 }, vig: { value: 0 }, aspect: { value: 1 }, shadowTint: { value: C() }, highTint: { value: C() }, toneAmt: { value: 0 } })
    };
    var quad = new y.kE(geo, m.comp); quad.frustumCulled = false;
    var rts = [], ups = [], scene = null, W = 0, H = 0, cfg = {}, aoA = null, aoB = null, cam3 = null;
    // the scene's depth is needed for ambient occlusion; find three's DepthTexture class by its flag (minified export names change between builds)
    var DT = null; try { Object.keys(y).some(function (k) { var f = y[k]; if (typeof f !== 'function' || !f.prototype) return false; try { var t = new f(2, 2); if (t && t.isDepthTexture === true) { DT = f; if (t.dispose) t.dispose(); return true; } } catch (e) { } return false; }); } catch (e) { }
    var orig = gl.render.bind(gl), inside = false;
    var mkRT = function (w, h, opt) { return new y.qL(w, h, Object.assign({ type: y.HN, depthBuffer: false, stencilBuffer: false }, opt || {})); };
    function size(w, h) {
      W = w; H = h;
      if (scene) { scene.dispose(); if (scene.depthTexture) scene.depthTexture.dispose(); scene = null; }
      scene = mkRT(w, h, { depthBuffer: true, samples: 4 });
      if (DT) { try { scene.depthTexture = new DT(w, h); } catch (e) { DT = null; } }
      if (!aoA) { aoA = mkRT(w, h); aoB = mkRT(w, h); } else { aoA.setSize(w, h); aoB.setSize(w, h); }
      for (var i = 0; i < LEVELS; i++) {
        var lw = Math.max(1, w >> (i + 1)), lh = Math.max(1, h >> (i + 1));
        if (!rts[i]) { rts[i] = mkRT(lw, lh); ups[i] = mkRT(lw, lh); } else { rts[i].setSize(lw, lh); ups[i].setSize(lw, lh); }
      }
    }
    function draw(material, target) { quad.material = material; gl.setRenderTarget(target); orig(quad, cam); }
    function post() {
      var bl = cfg.bloom > 0.001, useAO = false && cfg.ao > 0.005 && !!DT && !!scene.depthTexture && !!cam3 && cam3.isPerspectiveCamera;
      var dg = G.__nixPostDbg; if (dg) { dg.useAO = useAO; dg.hasDT = !!DT; dg.hasDepth = !!(scene && scene.depthTexture); dg.persp = !!(cam3 && cam3.isPerspectiveCamera); dg.aoCfg = cfg.ao; }
      if (useAO) {
        var P = cam3.projectionMatrix.elements, ua = m.ao.uniforms, ub = m.blur.uniforms;
        ua.tDepth.value = scene.depthTexture; ua.res.value.x = W; ua.res.value.y = H; ua.near.value = cam3.near; ua.far.value = cam3.far; ua.p00.value = P[0]; ua.p11.value = P[5]; ua.radius.value = cfg.aoRadius;
        draw(m.ao, aoA);
        ub.tDepth.value = scene.depthTexture; ub.near.value = cam3.near; ub.far.value = cam3.far;
        ub.tAO.value = aoA.texture; ub.dir.value.x = 1 / W; ub.dir.value.y = 0; draw(m.blur, aoB);
        ub.tAO.value = aoB.texture; ub.dir.value.x = 0; ub.dir.value.y = 1 / H; draw(m.blur, aoA);
        m.comp.uniforms.tAO.value = aoA.texture;
      }
      m.comp.uniforms.aoOn.value = useAO ? Math.min(1, cfg.ao) : 0;
      if (bl) {
        m.pre.uniforms.tex.value = scene.texture; m.pre.uniforms.d.value.x = 0.5 / W; m.pre.uniforms.d.value.y = 0.5 / H;
        m.pre.uniforms.threshold.value = cfg.threshold; m.pre.uniforms.knee.value = Math.max(0.05, cfg.threshold * 0.5);
        draw(m.pre, rts[0]);
        for (var i = 1; i < LEVELS; i++) { m.down.uniforms.tex.value = rts[i - 1].texture; m.down.uniforms.d.value.x = 1 / rts[i - 1].width; m.down.uniforms.d.value.y = 1 / rts[i - 1].height; draw(m.down, rts[i]); }
        var low = rts[LEVELS - 1];
        for (var j = LEVELS - 2; j >= 0; j--) {
          m.up.uniforms.texHi.value = rts[j].texture; m.up.uniforms.texLow.value = low.texture; m.up.uniforms.d.value.x = 1 / low.width; m.up.uniforms.d.value.y = 1 / low.height; m.up.uniforms.radius.value = cfg.radius;
          draw(m.up, ups[j]); low = ups[j];
        }
        m.comp.uniforms.tBloom.value = ups[0].texture;
      } else m.comp.uniforms.tBloom.value = rts[0].texture;
      var u = m.comp.uniforms; u.tDiffuse.value = scene.texture; u.bloom.value = bl ? cfg.bloom : 0;
      u.warmth.value = cfg.warmth; u.sat.value = cfg.sat; u.contrast.value = cfg.contrast; u.vig.value = cfg.vig; u.aspect.value = W / H;
      u.shadowTint.value.set(cfg.shadowTint); u.highTint.value.set(cfg.highTint); u.toneAmt.value = cfg.toneAmt;
      draw(m.comp, null);
    }
    var st = {
      active: false,
      update: function (g) {
        cfg = { ao: g.ao || 0, aoRadius: g.aoRadius == null ? 0.6 : g.aoRadius, bloom: g.bloom || 0, threshold: g.bloomThreshold == null ? 1 : g.bloomThreshold, radius: g.bloomRadius == null ? 0.7 : g.bloomRadius, warmth: g.warmth || 0, sat: g.saturation == null ? 1 : g.saturation, contrast: g.contrast == null ? 1 : g.contrast, vig: g.vignette || 0, shadowTint: g.shadowTint || '#ffffff', highTint: g.highlightTint || '#ffffff', toneAmt: g.toneAmount || 0 };
      },
      dispose: function () { try { geo.dispose(); for (var k in m) m[k].dispose(); [scene, aoA, aoB].concat(rts, ups).forEach(function (r) { r && r.dispose(); }); } catch (e) { } }
    };
    gl.render = function (sc, camera) {
      // only the main scene on the screen: nested renders (environment maps, shadow passes use their own path) already have a render target set
      if (!st.active || inside || gl.getRenderTarget() !== null) return orig(sc, camera);
      inside = true;
      try {
        var cw = gl.domElement.width, ch = gl.domElement.height;
        if (!scene || W !== cw || H !== ch) size(Math.max(1, cw), Math.max(1, ch));
        cam3 = camera; gl.setRenderTarget(scene); orig(sc, camera);
        post();
      } catch (e) {
        st.active = false; try { console.warn('[nix] post-processing failed, running without it:', e); } catch (x) { }
        (G.__nixPostDbg = G.__nixPostDbg || {}).error = String(e && e.stack || e).slice(0, 400);
        gl.setRenderTarget(null); orig(sc, camera);
      } finally { inside = false; gl.setRenderTarget(null); }
    };
    return st;
  }
  // called by the patched game's scene effect (with the game's three namespace and renderer) whenever settings change
  G.__nixGfxPostApply = function (y, gl) {
    var dbg = G.__nixPostDbg = G.__nixPostDbg || { calls: 0 }; dbg.calls++;
    try {
      var g = G.__nixGfx || {}, want = !!g.on && ((g.bloom || 0) > 0.001 || gradeActive(g)), st = gl.__nixPost;
      dbg.want = want; dbg.on = !!g.on; dbg.bloom = g.bloom;
      if (!want) { if (st) st.active = false; dbg.active = false; return; }
      if (!st) st = gl.__nixPost = makePost(y, gl);
      st.update(g); st.active = true; dbg.active = true;
    } catch (e) {
      dbg.error = String(e && e.stack || e).slice(0, 400);
      try { console.warn('[nix] post-processing failed, running without it:', e); if (gl.__nixPost) gl.__nixPost.active = false; } catch (x) { }
    }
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
