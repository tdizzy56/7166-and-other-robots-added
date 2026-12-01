/* Injected next to nix-render.js into the game's robot-builder module by tools/mod-build.js. `t` is the game's three.js namespace there.
 * __thunderPost(result, spec, alliance) is called (from __nixPost) for team 7166 Red Thunder. The physics base is 7558 (Vanguard): same layout
 * (slide-out intake with an expanding hopper, sloped roller floor, kicker, drum with a hood that pivots on the drum shaft and carries two rollers).
 * It hides the game's own meshes except its bumper group (alliance colour and the number 7166 keep working), adds the CAD model, and animates it
 * from the game's own joints, read every frame: swerve steer / wheel spin, intake slide, hood angle, and the roller spins.
 * Geometry comes from the model file's "game" section (written by tools/robot-build-7166.js): CAD mm -> game metres is
 *   game = ( (y - cy), z, (x - cx) ) / 1000   (CAD +y is the launcher side; a proper rotation, no mirroring).
 */
var __thuP = null, __thuGeo = {}, __thuLut = (function () { var a = new Float32Array(256); for (var i = 0; i < 256; i++) a[i] = Math.pow(i / 255, 2.2); return a; })();
function __thuLoad() { if (!__thuP) __thuP = Promise.all([fetch('/__nix/robot-7166.json').then(function (r) { return r.json(); }), fetch('/__nix/robot-7166.bin').then(function (r) { return r.arrayBuffer(); })]).then(function (a) { return { m: a[0], b: a[1] }; }); return __thuP; }
function __thunderPost(R, c, H) {
  try {
    var G = new t.C9(); G.name = 'thunder-model'; R.parts[0].add(G); globalThis.__thuR = R;
    var inG = function (o) { while (o) { if (o === G) return true; o = o.parent; } return false; };
    var idx = function (n) { for (var i = 0; i < c.parts.length; i++) if (c.parts[i].name === n) return i; return -1; };
    var gameBumper = idx('bumpers') >= 0 ? R.parts[idx('bumpers')] : null;                                  // the game's own bumper part (alliance colour and the number live here)
    var inBumper = function (o) { while (o) { if (o === gameBumper || o.name === 'bumperNumbers') return true; o = o.parent; } return false; };   // the numbers hang off the chassis, not the bumper part
    var netPart = idx('net') >= 0 ? R.parts[idx('net')] : null;                                            // 7166 has a net over its hopper: keep the game's (7558's) net, which rides the slide and rises as the hopper fills
    var inNet = function (o) { if (o.name === 'hopper netting') return true; while (o) { if (o === netPart) return true; o = o.parent; } return false; };
    var hideGame = function () { R.root.traverse(function (o) { if ((o.isMesh || o.isLine || o.isPoints || o.isSprite) && !inG(o) && !inBumper(o) && !inNet(o)) { o.visible = false; o.layers.disableAll(); o.layers.enable(31); } }); };
    hideGame();
    var jointOf = function (i) { return c.joints && c.joints[i] && c.joints[i].joint; };
    var spinAngle = function (name) { var i = idx(name); if (i < 0) return null; var q = R.parts[i].quaternion, j = jointOf(i), ax = (j && j.axis) || [0, 0, 1], s = q.w < 0 ? -1 : 1; return 2 * Math.atan2(s * (q.x * ax[0] + q.y * ax[1] + q.z * ax[2]), s * q.w); };
    var slideOut = function () { var i = idx('slide'); if (i < 0) return null; var j = jointOf(i); if (!j || j.type !== 'prismatic') return null; var p = R.parts[i].position, og = j.origin, ax = j.axis; return (p.x - og[0]) * ax[0] + (p.y - og[1]) * ax[1] + (p.z - og[2]) * ax[2]; };
    var wrap = function (d) { while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
    var __t0 = performance.now();
    __thuLoad().then(function (d) {
      var __tLoaded = performance.now();
      var M = d.m, B = d.b, GM = M.game, byName = {}; M.groups.forEach(function (g) { byName[g.name] = g; });
      var Std = __nixStdClass(); if (!Std) { __nixModsSet('7166', 'failed: MeshStandardMaterial not found'); console.warn('7166 model: MeshStandardMaterial not found'); return; }
      __nixModsSet('7166', 'ok');
      var cx = GM.centreCad[0], cy = GM.centreCad[1];
      var V = function (x, y, z) { return new t.cE(x, y, z); };
      var mainMat = new Std({ vertexColors: true, roughness: 0.55, metalness: 0.2, flatShading: true, side: 2 });
      mainMat.onBeforeCompile = function (sh) {
        sh.uniforms.uNoEnv = { value: 0 }; mainMat.userData.uni = sh.uniforms;
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNoEnv;').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix(metalnessFactor, min(metalnessFactor, 0.2), uNoEnv);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * 0.85 * uNoEnv;');
      };
      var tint = (c.nixGlass) || { color: '#050505', opacity: 1 };                                          // the hopper and intake panels: pitch black (opacity 1 = solid), or tinted when opacity < 1
      var solid = !(tint.opacity < 1);
      var glassMat = new Std({ color: parseInt(String(tint.color).replace('#', ''), 16), transparent: !solid, opacity: solid ? 1 : tint.opacity, roughness: 0.25, metalness: 0.05, depthWrite: solid, side: 2, polygonOffset: !solid, polygonOffsetFactor: 4, polygonOffsetUnits: 4 });
      var isGlass = function (n) { return /glass$/.test(n); };
      var toGame = function (g) { var n = g.vertices, src = new Float32Array(B, g.pos, n * 3), out = new Float32Array(n * 3); for (var i = 0; i < n; i++) { out[i * 3] = (src[i * 3 + 1] - cy) / 1000; out[i * 3 + 1] = src[i * 3 + 2] / 1000; out[i * 3 + 2] = (src[i * 3] - cx) / 1000; } return out; };
      var mesh = function (g) {
        var geo = __thuGeo[g.name];                                                                           // geometry is built once and shared by every robot build (picker preview, match, replay)
        if (!geo) {
          geo = new t.ld(); geo.setAttribute('position', new t.f5(toGame(g), 3));
          var cu = new Uint8Array(B, g.col, g.vertices * 3), cf = new Float32Array(g.vertices * 3), lut = __thuLut; for (var ci = 0; ci < cf.length; ci++) cf[ci] = lut[cu[ci]];
          geo.setAttribute('color', new t.f5(cf, 3)); geo.setIndex(new t.f5(new Uint32Array(B, g.idx, g.triangles * 3), 1));
          if (isGlass(g.name)) geo.computeVertexNormals();                                                     // everything else is flat shaded: no normals needed
          __thuGeo[g.name] = geo;
        }
        var glass = isGlass(g.name); var m = new t.kE(geo, glass ? glassMat : mainMat); if (glass && !solid) m.renderOrder = 2; else { m.castShadow = true; m.receiveShadow = true; } m.frustumCulled = false; return m;
      };
      var cad2g = function (p) { return V((p[1] - cy) / 1000, p[2] / 1000, (p[0] - cx) / 1000); };          // CAD mm point -> game metres
      var dir2g = function (dv) { return V(dv[1], dv[2], dv[0]).normalize(); };                              // CAD direction -> game direction
      var neg = function (v) { return v.clone().multiplyScalar(-1); };
      var add = function (parent, name, off) { var g = byName[name]; if (!g) return null; var m = mesh(g); if (off) m.position.copy(off); parent.add(m); return m; };
      var spinners = [];                                                                                    // { grp, ax, src (game part name), sign, acc, last }
      var addSpin = function (parent, name, parentOrigin, src, sign) {
        var sp = M.spinners && M.spinners[name], g = byName[name]; if (!sp || !g) return;
        var ctr = cad2g(sp.centre), p = new t.C9(); p.position.copy(ctr).sub(parentOrigin); var m = mesh(g); m.position.copy(neg(ctr)); p.add(m); parent.add(p);
        spinners.push({ grp: p, ax: dir2g(sp.axis), src: src, sign: sign || 1, acc: 0, last: null });
      };
      var spinsOf = function (re) { return M.groups.map(function (g) { return g.name; }).filter(function (n) { return re.test(n); }); };
      var ZERO = V(0, 0, 0);
      // ---- static: body, glass; rollers that stay in the frame ----
      add(G, 'body'); add(G, 'glass');
      spinsOf(/^floor_roller_/).forEach(function (n) { addSpin(G, n, ZERO, 'floor_roller_1'); });
      addSpin(G, 'feed_roller_1', ZERO, 'floor_roller_5');
      addSpin(G, 'kicker_1', ZERO, 'feeder_roller_1');
      addSpin(G, 'drum_1', ZERO, 'drum');
      // ---- intake slide: the CAD pose is fully out; the game's slide joint says how far out it is now ----
      var travel = (function () { var i = idx('slide'), j = i >= 0 && jointOf(i); return j && isFinite(j.range[1]) ? j.range[1] : 0.2855; })();
      var Sg = new t.C9(); G.add(Sg); add(Sg, 'slide'); add(Sg, 'slide_glass'); addSpin(Sg, 'intake_roller_1', ZERO, 'intake_roller');
      // ---- hood: pivots on the drum shaft and carries the two hood rollers and their idler; it copies the game's hood joint rotation ----
      var HP = V(GM.hood.pivot[0], GM.hood.pivot[1], GM.hood.pivot[2]), Hd = new t.C9(); Hd.position.copy(HP); G.add(Hd);
      add(Hd, 'hood', neg(HP)); add(Hd, 'hood_glass', neg(HP));
      spinsOf(/^hood_roller_[12]$/).forEach(function (n) { addSpin(Hd, n, HP, 'hood_roller_lower'); });
      addSpin(Hd, 'hood_roller_3', HP, 'hood_roller_upper');
      var hoodAxis = (function () { var i = idx('hood'), j = i >= 0 && jointOf(i); var a = (j && j.axis) || [0, 0, -1]; return V(a[0], a[1], a[2]).normalize(); })();
      // ---- swerve modules ----
      var swerves = [];
      GM.modules.forEach(function (mo) {
        var si = idx('swerve_' + mo.name + '_steer'), wi = idx('swerve_' + mo.name + '_wheel'), gs = byName['swerve' + mo.k + '_steer'], gw = byName['swerve' + mo.k + '_wheel']; if (si < 0 || wi < 0 || !gs || !gw) return;
        var cen = V(mo.steer[0], 0, mo.steer[2]), S = new t.C9(); S.position.copy(cen); G.add(S);
        var sm = mesh(gs); sm.position.copy(neg(cen)); S.add(sm);
        var Wg = new t.C9(); Wg.position.set(0, mo.wheelHeight, 0); S.add(Wg); var wm = mesh(gw); wm.position.copy(neg(cen)).sub(V(0, mo.wheelHeight, 0)); Wg.add(wm);
        var axG = V(mo.wheelAxis[0], mo.wheelAxis[1], mo.wheelAxis[2]).normalize();
        var align = Math.atan(-axG.x / (Math.abs(axG.z) < 1e-6 ? 1e-6 : axG.z));                            // turn the CAD module so its axle lies along the robot's lateral axis at zero steer
        var jx = jointOf(wi), ga = (jx && jx.axis) || [0, 0, 1];
        var ca = Math.cos(align), sa = Math.sin(align), rx = axG.x * ca + axG.z * sa, rz = -axG.x * sa + axG.z * ca, sgn = (rx * ga[0] + axG.y * ga[1] + rz * ga[2]) < 0 ? -1 : 1;
        swerves.push({ S: S, Wg: Wg, ax: axG.clone().multiplyScalar(sgn), align: align, si: si, wi: wi, last: null, acc: 0 });
      });
      var driver = G.children[0]; var nFrame = 0, tPrev = 0, t0v = performance.now(), seenPose = false;
      driver.onBeforeRender = function (renderer, scene) {
        if (mainMat.userData.uni) mainMat.userData.uni.uNoEnv.value = (scene && scene.environment) ? 0 : 1;
        var now = performance.now(); if (now - tPrev < 4) return; tPrev = now; if ((++nFrame % 20) === 1) hideGame();                     // late-built game meshes (net, cover) appear after the first frame
        var so = slideOut(); if (so !== null && so > 0.01) seenPose = true; if (!seenPose && now - t0v > 900) so = travel;                // setup preview: show the intake out
        so = so === null ? travel : Math.max(0, Math.min(travel, so)); Sg.position.x = travel - so;
        var ha = spinAngle('hood'); Hd.quaternion.setFromAxisAngle(hoodAxis, ha === null ? 0 : ha);
        swerves.forEach(function (w) {
          var q = R.parts[w.si].quaternion, sg = q.w < 0 ? -1 : 1; w.S.rotation.y = w.align + 2 * Math.atan2(sg * q.y, sg * q.w);
          var a3 = spinAngle(c.parts[w.wi].name); if (a3 !== null) { if (w.last !== null) w.acc += wrap(a3 - w.last); w.last = a3; }
          w.Wg.quaternion.setFromAxisAngle(w.ax, w.acc);
        });
        spinners.forEach(function (s) { var a2 = spinAngle(s.src); if (a2 === null) return; if (s.last !== null) s.acc += wrap(a2 - s.last); s.last = a2; s.grp.quaternion.setFromAxisAngle(s.ax, s.sign * s.acc); });
        if (globalThis.__thuStatus) { globalThis.__thuStatus.slide = +so.toFixed(3); globalThis.__thuStatus.hoodDeg = ha === null ? null : +(ha * 180 / Math.PI).toFixed(1); }
      };
      globalThis.__thuStatus = { loadMs: Math.round(__tLoaded - __t0), buildMs: Math.round(performance.now() - __tLoaded), swerves: swerves.length, spinners: spinners.length, travel: travel };
    }).catch(function (e) { __nixModsSet('7166', 'failed: ' + String(e && e.message || e)); console.warn('7166 model failed', e); });
  } catch (e) { console.warn('7166 model setup failed', e); }
  return R;
}
