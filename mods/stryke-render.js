/* Injected next to nix-render.js into the game's robot-builder module by tools/mod-build.js. `t` is the game's three.js namespace there.
 * __strykePost(result, spec, alliance) is called (from __nixPost) for team 2767 Stryke Force. Its physics base is 2056 (a corner turret and a
 * drawer intake whose hopper grows as it slides out). It hides the game's own meshes except the bumper group (alliance colour and the number
 * 2767 keep working), adds the team's CAD model (tools/robot-build-2767.js) and animates it from the game's own joints, read every frame:
 * the intake and the hopper's front slide out with 2056's drawer, the turret turns with 2056's turret, the swerves steer and roll.
 * The model is re-centred on the wheels with the floor at 0, so CAD mm -> game metres is  game = (y, z, x) / 1000.
 */
var __strP = null, __strGeo = {}, __strLut = (function () { var a = new Float32Array(256); for (var i = 0; i < 256; i++) a[i] = Math.pow(i / 255, 2.2); return a; })();
function __strLoad() { if (!__strP) __strP = Promise.all([fetch('/__nix/robot-2767.json').then(function (r) { return r.json(); }), fetch('/__nix/robot-2767.bin').then(function (r) { return r.arrayBuffer(); })]).then(function (a) { return { m: a[0], b: a[1] }; }); return __strP; }
function __strykePost(R, c, H) {
  try {
    var G = new t.C9(); G.name = 'stryke-model'; R.parts[0].add(G);
    var inG = function (o) { while (o) { if (o === G) return true; o = o.parent; } return false; };
    var idx = function (n) { for (var i = 0; i < c.parts.length; i++) if (c.parts[i].name === n) return i; return -1; };
    var gameBumper = idx('bumpers') >= 0 ? R.parts[idx('bumpers')] : null;
    var inBumper = function (o) { while (o) { if (o === gameBumper || o.name === 'bumperNumbers') return true; o = o.parent; } return false; };
    var hideGame = function () { R.root.traverse(function (o) { if ((o.isMesh || o.isLine || o.isPoints || o.isSprite) && !inG(o) && !inBumper(o)) { o.visible = false; o.layers.disableAll(); o.layers.enable(31); } }); };
    hideGame();
    var jointOf = function (i) { return c.joints && c.joints[i] && c.joints[i].joint; };
    var spinAngle = function (name) { var i = idx(name); if (i < 0) return null; var q = R.parts[i].quaternion, j = jointOf(i), ax = (j && j.axis) || [0, 0, 1], s = q.w < 0 ? -1 : 1; return 2 * Math.atan2(s * (q.x * ax[0] + q.y * ax[1] + q.z * ax[2]), s * q.w); };
    var slideOut = function () { var i = idx('intake_slide'); if (i < 0) return null; var j = jointOf(i); if (!j || j.type !== 'prismatic') return null; var p = R.parts[i].position, og = j.origin, ax = j.axis; return (p.x - og[0]) * ax[0] + (p.y - og[1]) * ax[1] + (p.z - og[2]) * ax[2]; };
    var wrap = function (d) { while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
    __strLoad().then(function (d) {
      var M = d.m, B = d.b, GM = M.game, byName = {}; M.groups.forEach(function (g) { byName[g.name] = g; });
      var Std = __nixStdClass(); if (!Std) { __nixModsSet('2767', 'failed: MeshStandardMaterial not found'); return; }
      __nixModsSet('2767', 'ok');
      var V = function (x, y, z) { return new t.cE(x, y, z); };
      var mainMat = new Std({ vertexColors: true, roughness: 0.55, metalness: 0.2, flatShading: true, side: 2 });
      var glassMat = new Std({ color: 0xcfd6dc, transparent: true, opacity: 0.3, roughness: 0.2, metalness: 0.05, depthWrite: false, side: 2 });   // the polycarbonate
      var isGlass = function (n) { return /glass$/.test(n); };
      var toGame = function (g) { var n = g.vertices, src = new Float32Array(B, g.pos, n * 3), out = new Float32Array(n * 3); for (var i = 0; i < n; i++) { out[i * 3] = src[i * 3 + 1] / 1000; out[i * 3 + 1] = src[i * 3 + 2] / 1000; out[i * 3 + 2] = src[i * 3] / 1000; } return out; };
      var mesh = function (g) {
        var geo = __strGeo[g.name];                                                                          // built once, shared by every robot build (picker, match, replay)
        if (!geo) {
          geo = new t.ld(); geo.setAttribute('position', new t.f5(toGame(g), 3));
          var cu = new Uint8Array(B, g.col, g.vertices * 3), cf = new Float32Array(g.vertices * 3); for (var ci = 0; ci < cf.length; ci++) cf[ci] = __strLut[cu[ci]];
          geo.setAttribute('color', new t.f5(cf, 3)); geo.setIndex(new t.f5(new Uint32Array(B, g.idx, g.triangles * 3), 1));
          if (isGlass(g.name)) geo.computeVertexNormals();
          __strGeo[g.name] = geo;
        }
        var glass = isGlass(g.name), m = new t.kE(geo, glass ? glassMat : mainMat); if (glass) m.renderOrder = 2; else { m.castShadow = true; m.receiveShadow = true; } m.frustumCulled = false; return m;
      };
      var neg = function (v) { return v.clone().multiplyScalar(-1); };
      var add = function (parent, name, off) { var g = byName[name]; if (!g) return null; var m = mesh(g); if (off) m.position.copy(off); parent.add(m); return m; };
      // ---- static: the frame, indexer, spindexer, hopper sides ----
      add(G, 'body'); add(G, 'body_glass');
      // ---- the intake and the hopper's front: the CAD pose is fully out; 2056's drawer joint says how far out it is now ----
      var range = (function () { var i = idx('intake_slide'), j = i >= 0 && jointOf(i); return j && isFinite(j.range[1]) ? j.range[1] : 0.3156; })(), S = (GM.slide && GM.slide.travel) || 0.305;
      var Sg = new t.C9(); G.add(Sg); add(Sg, 'slide'); add(Sg, 'slide_glass');
      // ---- the turret: turns about the Shooter Bearing's vertical axis with 2056's turret joint ----
      var TP = V(GM.turret.pivot[0], 0, GM.turret.pivot[2]), Tg = new t.C9(); Tg.position.copy(TP); G.add(Tg); add(Tg, 'turret', neg(TP));
      var YAW0 = (GM.turret && GM.turret.yaw0) || 0;
      // ---- swerve modules ----
      var swerves = [];
      GM.modules.forEach(function (mo) {
        var si = idx('swerve_' + mo.name + '_steer'), wi = idx('swerve_' + mo.name + '_wheel'), gs = byName['swerve' + mo.k + '_steer'], gw = byName['swerve' + mo.k + '_wheel']; if (si < 0 || wi < 0 || !gs || !gw) return;
        var cen = V(mo.steer[0], 0, mo.steer[2]), Sw = new t.C9(); Sw.position.copy(cen); G.add(Sw);
        var sm = mesh(gs); sm.position.copy(neg(cen)); Sw.add(sm);
        var Wg = new t.C9(); Wg.position.set(0, mo.wheelHeight, 0); Sw.add(Wg); var wm = mesh(gw); wm.position.copy(neg(cen)).sub(V(0, mo.wheelHeight, 0)); Wg.add(wm);
        var axG = V(mo.wheelAxis[0], mo.wheelAxis[1], mo.wheelAxis[2]).normalize();
        var align = Math.atan(-axG.x / (Math.abs(axG.z) < 1e-6 ? 1e-6 : axG.z));                            // turn the CAD module so its axle lies along the robot's lateral axis at zero steer
        var jx = jointOf(wi), ga = (jx && jx.axis) || [0, 0, 1];
        var ca = Math.cos(align), sa = Math.sin(align), rx = axG.x * ca + axG.z * sa, rz = -axG.x * sa + axG.z * ca, sgn = (rx * ga[0] + axG.y * ga[1] + rz * ga[2]) < 0 ? -1 : 1;
        swerves.push({ S: Sw, Wg: Wg, ax: axG.clone().multiplyScalar(sgn), align: align, si: si, wi: wi, last: null, acc: 0 });
      });
      var ti = idx('turret');
      var driver = G.children[0]; var nFrame = 0, tPrev = 0, t0v = performance.now(), seenPose = false;
      driver.onBeforeRender = function () {
        var now = performance.now(); if (now - tPrev < 4) return; tPrev = now; if ((++nFrame % 20) === 1) hideGame();
        var so = slideOut(); if (so !== null && so > 0.01) seenPose = true; if (!seenPose && now - t0v > 900) so = range;              // setup preview: show the intake out
        so = so === null ? range : Math.max(0, Math.min(range, so)); Sg.position.x = S * (1 - so / range);
        if (ti >= 0) { var q = R.parts[ti].quaternion, sg = q.w < 0 ? -1 : 1; Tg.rotation.y = YAW0 + 2 * Math.atan2(sg * q.y, sg * q.w); }
        swerves.forEach(function (w) {
          var q2 = R.parts[w.si].quaternion, sg2 = q2.w < 0 ? -1 : 1; w.S.rotation.y = w.align + 2 * Math.atan2(sg2 * q2.y, sg2 * q2.w);
          var a3 = spinAngle(c.parts[w.wi].name); if (a3 !== null) { if (w.last !== null) w.acc += wrap(a3 - w.last); w.last = a3; }
          w.Wg.quaternion.setFromAxisAngle(w.ax, w.acc);
        });
      };
      globalThis.__strStatus = { swerves: swerves.length, range: range };
    }).catch(function (e) { __nixModsSet('2767', 'failed: ' + String(e && e.message || e)); console.warn('2767 model failed', e); });
  } catch (e) { console.warn('2767 model setup failed', e); }
  return R;
}
