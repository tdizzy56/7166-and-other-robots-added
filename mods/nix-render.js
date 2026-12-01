/* Injected into the game's robot-builder module (2ljj0tdpkjpca.js, module 71568) by tools/mod-build.js. `t` is the game's three.js namespace there.
 * After the game has built a robot, __nixPost(result, spec) is called. For team 10989 it hides the game's own (2910) meshes except the bumper group
 * (so alliance colours and the number keep working), adds the CAD model, and animates it from the game's own joints:
 *   - intake arm  <- the game's "intake_arm" joint progress (stowed -> deployed), mapped to 0 .. -130 degrees
 *   - hood        <- the game's "hood" joint progress, mapped to 0 .. -27.5 degrees
 *   - rollers     <- the game's "intake_roller" and "drum" spin; hood rollers run 1.5x the drum
 *   - hopper      <- pushed out by the arm's real swept geometry, ratcheting, never pulled back (computed here)
 * CAD frame (mm): +x forward, +y left, +z up, origin of the file; game robot frame (m): intake side is -x, y up, floor y = 0, chassis centre x = z = 0.
 *   game = ( -(x - 1150), (z - 1207), (y + 108) ) / 1000
 */
var __nixP = null, __nixGeo = {};
function __nixModsSet(k, v) { try { var S = globalThis.__nixMods = globalThis.__nixMods || { chunks: {}, models: {}, errors: [] }; S.models[k] = v; } catch (e) { } }
function __nixLoad() { if (!__nixP) __nixP = Promise.all([fetch('/__nix/robot.json').then(function (r) { return r.json(); }), fetch('/__nix/robot.bin').then(function (r) { return r.arrayBuffer(); })]).then(function (a) { return { m: a[0], b: a[1] }; }); return __nixP; }
var __nixStd = null;
try { if (typeof requestIdleCallback === 'function') requestIdleCallback(function () { try { __nixLoad().catch(function () { }); if (typeof __bruLoad === 'function') __bruLoad().catch(function () { }); if (typeof __thuLoad === 'function') __thuLoad().catch(function () { }); } catch (e) { } }, { timeout: 5000 }); } catch (e) { }
function __nixStdClass() { if (__nixStd) return __nixStd; for (var k in t) { var v = t[k]; if (typeof v !== 'function' || !v.prototype) continue; try { var o = new v(); if (o && o.type === 'MeshStandardMaterial') { __nixStd = v; break; } } catch (e) { } } return __nixStd; }
function __nixPost(R, c, H) {
  if (c && typeof __cadPost === "function" && globalThis.__nixCadHas && globalThis.__nixCadHas(c.number)) return __cadPost(R, c, H);   // CAD uploaded in the game wins
  if (c && c.number === 484 && typeof __bruPost === "function") return __bruPost(R, c, H);
  if (c && c.number === 293 && typeof __spikePost === "function") return __spikePost(R, c, H);
  if (c && c.number === 7166 && typeof __thunderPost === "function") return __thunderPost(R, c, H);
  if (!c || c.number !== 10989) return R;
  try {
    // 1. hide the game's own meshes (keep groups: the bumper is a group of meshes)
    var G = new t.C9(); G.name = 'nix-model'; R.parts[0].add(G);
    var inG = function (o) { while (o) { if (o === G) return true; o = o.parent; } return false; };
    R.root.traverse(function (o) { if (o.isMesh && !inG(o)) o.visible = false; });
    var idx = function (n) { for (var i = 0; i < c.parts.length; i++) if (c.parts[i].name === n) return i; return -1; };
    var jointProgress = function (name, st) {                                     // 0 at the joint's rest pose .. 1 at the far end
      var i = idx(name); if (i < 0) return null; var j = c.joints && c.joints[i] && c.joints[i].joint; if (!j || j.type === 'fixed') return null; var lo = j.range[0], hi = j.range[1]; if (!(hi > lo) || !isFinite(hi - lo)) return null;
      var o = R.parts[i], ax = j.axis, ang;
      if (j.type === 'revolute') { var q = o.quaternion, s = q.w < 0 ? -1 : 1; ang = 2 * Math.atan2(s * (q.x * ax[0] + q.y * ax[1] + q.z * ax[2]), s * q.w); } else { var p = o.position, og = j.origin; ang = (p.x - og[0]) * ax[0] + (p.y - og[1]) * ax[1] + (p.z - og[2]) * ax[2]; }
      var v = (ang - lo) / (hi - lo); if (st.rest === undefined) st.rest = v; var far = st.rest < 0.5 ? 1 : 0; return Math.min(1, Math.abs(v - st.rest) / Math.max(1e-6, Math.abs(far - st.rest)));
    };
    var spinAngle = function (name) { var i = idx(name); if (i < 0) return null; var q = R.parts[i].quaternion, j = c.joints && c.joints[i] && c.joints[i].joint, ax = (j && j.axis) || [0, 0, 1], s = q.w < 0 ? -1 : 1; return 2 * Math.atan2(s * (q.x * ax[0] + q.y * ax[1] + q.z * ax[2]), s * q.w); };
    __nixLoad().then(function (d) {
      var M = d.m, B = d.b, byName = {}; M.groups.forEach(function (g) { byName[g.name] = g; });
      var Std = __nixStdClass(); if (!Std) { __nixModsSet('10989', 'failed: MeshStandardMaterial not found'); console.warn('nix model: MeshStandardMaterial not found'); return; }
      __nixModsSet('10989', 'ok');
      var mainMat = new Std({ vertexColors: true, roughness: 0.55, metalness: 0.2, flatShading: true, side: 2 });
      mainMat.onBeforeCompile = function (sh) {
        sh.uniforms.uNoEnv = { value: 0 }; mainMat.userData.uni = sh.uniforms;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float matc;\nvarying float vMat;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMat = matc;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vMat;\nuniform float uNoEnv;').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n float mc = floor(vMat+0.5);\n if(mc==1.){metalnessFactor=0.92;roughnessFactor=0.34;} else if(mc==2.){metalnessFactor=0.7;roughnessFactor=0.42;} else if(mc==3.){metalnessFactor=0.0;roughnessFactor=0.85;} else if(mc==4.){metalnessFactor=1.0;roughnessFactor=0.26;} else if(mc==7.){metalnessFactor=0.0;roughnessFactor=0.92;} else if(mc==5.){metalnessFactor=0.0;roughnessFactor=0.3;} else {metalnessFactor=0.2;roughnessFactor=0.55;}\n metalnessFactor = mix(metalnessFactor, min(metalnessFactor, 0.2), uNoEnv);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n if(floor(vMat+0.5)==5.) totalEmissiveRadiance += diffuseColor.rgb*0.9;\n totalEmissiveRadiance += diffuseColor.rgb * 0.85 * uNoEnv;');
      };
      var glassMat = function (hop) { return new Std({ color: hop ? 0x0a0d11 : 0xd6ecf6, transparent: true, opacity: hop ? 0.5 : 0.16, roughness: 0.12, metalness: 0, depthWrite: false, side: 2, polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 4 }); };
      var white = new Std({ color: 0xf3f5f7, transparent: true, opacity: 0.72, roughness: 0.35, metalness: 0, depthWrite: false, side: 0, polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 4 });
      var flatBlack = new Std({ color: 0x141518, roughness: 0.88, metalness: 0 });
      var toGame = function (g) {                                                    // CAD mm -> game metres
        var n = g.vertices, src = new Float32Array(B, g.pos, n * 3), out = new Float32Array(n * 3);
        for (var i = 0; i < n; i++) { out[i * 3] = -(src[i * 3] - 1150) / 1000; out[i * 3 + 1] = (src[i * 3 + 2] - 1207) / 1000; out[i * 3 + 2] = (src[i * 3 + 1] + 108) / 1000; } return out;
      };
      var mesh = function (g) {
        var geo = __nixGeo[g.name];                                                       // built once, shared by every robot build
        if (!geo) { geo = new t.ld(); geo.setAttribute('position', new t.f5(toGame(g), 3)); geo.setAttribute('color', new t.f5(new Uint8Array(B, g.col, g.vertices * 3), 3, true)); geo.setAttribute('matc', new t.f5(new Uint8Array(B, g.mat, g.vertices), 1));
          geo.setIndex(new t.f5(new Uint32Array(B, g.idx, g.triangles * 3), 1)); if (/_glass$|_tube$|^bumper_fabric$/.test(g.name)) geo.computeVertexNormals(); __nixGeo[g.name] = geo; }
        var glass = /_glass$/.test(g.name), bedTube = /^intake_roller_\d+_tube$/.test(g.name);
        var m = new t.kE(geo, bedTube ? white : glass ? glassMat(/^hopper/.test(g.name)) : mainMat); if (glass || bedTube) m.renderOrder = 2; else { m.castShadow = true; m.receiveShadow = true; } m.frustumCulled = false; return m;
      };
      var centre = function (g) { var b = g.box, cx = (b[0] + b[3]) / 2, cy = (b[1] + b[4]) / 2, cz = (b[2] + b[5]) / 2; return new t.cE(-(cx - 1150) / 1000, (cz - 1207) / 1000, (cy + 108) / 1000); };
      var spinners = [];
      var addSpinner = function (parent, g, origin, kind) {
        var ctr = centre(g), p = new t.C9(); p.position.copy(ctr).sub(origin); var m = mesh(g); m.position.copy(ctr).multiplyScalar(-1); p.add(m);
        var tn = byName[g.name + '_tube'];
        if (tn) { var tm = mesh(tn); tm.position.copy(ctr).multiplyScalar(-1); p.add(tm); }
        else if (/^intake_roller/.test(g.name)) { var cg = new t.o1(0.0143, 0.0143, 0.5588, 32, 1); cg.rotateX(Math.PI / 2); var cm = new t.kE(cg, white); cm.renderOrder = 2; p.add(cm); }
        else if (/^shooter_roller/.test(g.name)) { var cg2 = new t.o1(0.01905, 0.01905, 0.5461, 32, 1); cg2.rotateX(Math.PI / 2); p.add(new t.kE(cg2, flatBlack)); }
        parent.add(p); spinners.push({ grp: p, kind: kind });
      };
      // the game's own bumper (2910's shape, number and alliance cloth): hide it, but read its colour so our fabric follows the alliance
      var gameBumper = null; R.parts[0].children.forEach(function (ch) { if (ch.isGroup && R.parts.indexOf(ch) < 0 && ch.name !== 'nix-model') gameBumper = ch; });
      var gameCloth = null; if (gameBumper) gameBumper.traverse(function (o) { if (!gameCloth && o.isMesh && o.material && o.material.color) gameCloth = o; });
      var fabricMat = new Std({ color: H === 'red' ? 0xb91c1c : 0x1d4ed8, roughness: 0.92, metalness: 0 }); var fabricHex = -1;
      if (gameBumper) gameBumper.traverse(function (o) { if (o.isMesh) o.visible = false; });
      if (byName.bumper_fabric) { var fm = mesh(byName.bumper_fabric); fm.material = fabricMat; fm.userData.fabric = true; G.add(fm); }
      if (byName.bumper_marks) G.add(mesh(byName.bumper_marks));
      globalThis.__nixH = (function () { try { return JSON.stringify(H, function (k, v) { return typeof v === 'function' ? 'fn' : v; }); } catch (e) { return String(H); } })();
      var ZERO = new t.cE(0, 0, 0);
      G.add(mesh(byName.body)); if (byName.hopper_glass) G.add(mesh(byName.hopper_glass));
      M.groups.forEach(function (g) { if (/^intake_roller_\d+$/.test(g.name)) addSpinner(G, g, ZERO, 'intake'); else if (/^shooter_roller_\d+$/.test(g.name)) addSpinner(G, g, ZERO, 'drum'); });
      var AP = new t.cE(-(1462 - 1150) / 1000, (1398 - 1207) / 1000, 0), arm = new t.C9(); arm.position.copy(AP); G.add(arm);
      ['intake_arm', 'intake_glass'].forEach(function (n) { if (byName[n]) { var m = mesh(byName[n]); m.position.copy(AP).multiplyScalar(-1); arm.add(m); } });
      M.groups.forEach(function (g) { if (/^arm_roller_\d+$/.test(g.name)) addSpinner(arm, g, AP, 'intake'); });
      var HP = new t.cE(-(870 - 1150) / 1000, (1663 - 1207) / 1000, 0), hood = new t.C9(); hood.position.copy(HP); G.add(hood);
      { var hm = mesh(byName.hood); hm.position.copy(HP).multiplyScalar(-1); hood.add(hm); }
      M.groups.forEach(function (g) { if (/^hood_roller_\d+$/.test(g.name)) addSpinner(hood, g, HP, 'hood'); });
      var slide = new t.C9(); ['hopper_slide', 'hopper_slide_glass'].forEach(function (n) { if (byName[n]) slide.add(mesh(byName[n])); }); G.add(slide);
      // swerve modules: each CAD module is matched to the game's nearest swerve joint pair; the steer group turns about the vertical axis through the wheel centre, the wheel spins about its own axle
      var swerves = [], usedCorner = {}, corners = ['FL', 'FR', 'BL', 'BR'], swm = M.swerve || {};
      Object.keys(swm).forEach(function (k) {
        var m = swm[k], gs = byName['swerve' + k + '_steer'], gw = byName['swerve' + k + '_wheel']; if (!gs || !gw) return;
        var cen = new t.cE(-(m.c[0] - 1150) / 1000, (m.c[2] - 1207) / 1000, (m.c[1] + 108) / 1000), axG = new t.cE(-m.axle[0], m.axle[2], m.axle[1]).normalize(), best = null;
        corners.forEach(function (co) { if (usedCorner[co]) return; var si = idx('swerve_' + co + '_steer'), wi = idx('swerve_' + co + '_wheel'); if (si < 0 || wi < 0) return; var pp = R.parts[si].position, d = Math.hypot(pp.x - cen.x, pp.z - cen.z); if (!best || d < best.d) best = { co: co, si: si, wi: wi, d: d }; });
        if (!best) return; usedCorner[best.co] = 1;
        var S = new t.C9(); S.position.copy(cen); G.add(S);
        var sm = mesh(gs); sm.position.copy(cen).multiplyScalar(-1); S.add(sm);
        var Wg = new t.C9(); S.add(Wg); var wm = mesh(gw); wm.position.copy(cen).multiplyScalar(-1); Wg.add(wm);
        var align = Math.atan2(-axG.x, axG.z); if (align > Math.PI / 2) align -= Math.PI; else if (align < -Math.PI / 2) align += Math.PI;     // turn the CAD module so its axle lies along the robot's lateral axis at zero steer
        var jx = c.joints && c.joints[best.wi] && c.joints[best.wi].joint, ga = (jx && jx.axis) || [0, 0, 1];
        var ca = Math.cos(align), sa = Math.sin(align), rx = axG.x * ca + axG.z * sa, rz = -axG.x * sa + axG.z * ca, sgn = (rx * ga[0] + axG.y * ga[1] + rz * ga[2]) < 0 ? -1 : 1;
        swerves.push({ S: S, Wg: Wg, ax: axG.clone().multiplyScalar(sgn), align: align, si: best.si, wi: best.wi, last: null, acc: 0 });
      });
      globalThis.__nixStatus = { swerves: swerves.length, spinners: spinners.length, matched: swerves.map(function (w) { return c.parts[w.si].name; }) };
      // hopper: swept-arm contact table (CAD frame), as in the preview: it starts retracted and is only ever pushed out
      var pts = []; ['intake_arm', 'intake_glass'].forEach(function (n) { var g = byName[n]; if (!g) return; var a = new Float32Array(B, g.pos, g.vertices * 3), st = Math.max(1, Math.floor(g.vertices / 6000)); for (var i = 0; i < g.vertices; i += st) pts.push(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]); });
      var boxes = M.slideBoxes || [], big = null; boxes.forEach(function (b) { var ar = (b[4] - b[1]) * (b[5] - b[2]); if (!big || ar > big.a) big = { a: ar, b: b }; });
      var F = big ? big.b : [1799, -446, 1433, 1805, 230, 1738], tab = new Float32Array(181), RAD = Math.PI / 180;
      for (var k = 0; k <= 180; k++) { var a = -k * RAD, ca = Math.cos(a), sa = Math.sin(a), X = -1e9; for (var i = 0; i < pts.length; i += 3) { var rx = pts[i] - 1462, rz = pts[i + 2] - 1398, x = 1462 + rx * ca + rz * sa, z = 1398 - rx * sa + rz * ca, y = pts[i + 1]; if (y > F[1] && y < F[4] && z > F[2] && z < F[5] && x > X) X = x; } tab[k] = X; }
      var armFront = function (ang) { var kk = Math.max(0, Math.min(180, -ang)), i0 = Math.floor(kk), f = kk - i0; return Math.max(tab[i0], tab[Math.min(180, i0 + 1)]) * f + tab[i0] * (1 - f); };
      // per-frame update, driven from a mesh that is always drawn
      var seenPose = false, t0v = performance.now(), stArm = {}, stHood = {}, hop = 312.4, last = { intake: null, drum: null }, acc = { intake: 0, drum: 0 }, armDeg = -130, tPrev = 0;
      var wrap = function (d) { while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
      var driver = G.children[0]; driver.onBeforeRender = function (renderer, scene) {
        if (mainMat.userData.uni) mainMat.userData.uni.uNoEnv.value = (scene && scene.environment) ? 0 : 1;
        var now = performance.now(); if (now - tPrev < 4) return; tPrev = now;
        var pa = jointProgress('intake_arm', stArm); if (pa !== null) { if (pa > 0.02) seenPose = true; armDeg = -130 * (1 - pa); }
        if (!seenPose && now - t0v > 900) armDeg = 0;     // setup preview: the scene never poses the arm, so show the intake OUT (deployed) like the other robots; the hood stays down
        { var vu = Math.min(1, (now - t0v) / 750), ve = vu * vu * (3 - 2 * vu); armDeg = -130 + (armDeg + 130) * ve; }     // virtual deploy at the start (the legal start is stowed)
        var ph = jointProgress('hood', stHood); var hoodDeg = ph === null ? 0 : -27.5 * ph;
        arm.rotation.z = armDeg * RAD; hood.rotation.z = hoodDeg * RAD;
        var X2 = armFront(armDeg); if (X2 > -1e8) hop = Math.min(hop, Math.max(0, F[0] - X2 - 2.5)); slide.position.x = hop / 1000;
        ['intake', 'drum'].forEach(function (kind) { var nm = kind === 'intake' ? 'intake_roller' : 'drum', a2 = spinAngle(nm); if (a2 === null) return; if (last[kind] !== null) acc[kind] += wrap(a2 - last[kind]); last[kind] = a2; });
        swerves.forEach(function (w) {
          var q = R.parts[w.si].quaternion, sg = q.w < 0 ? -1 : 1; w.S.rotation.y = w.align + 2 * Math.atan2(sg * q.y, sg * q.w);
          var a3 = spinAngle(c.parts[w.wi].name); if (a3 !== null) { if (w.last !== null) w.acc += wrap(a3 - w.last); w.last = a3; }
          w.Wg.quaternion.setFromAxisAngle(w.ax, w.acc);
        });
        if (globalThis.__nixStatus) { globalThis.__nixStatus.wheelAcc = swerves.map(function (w) { return +w.acc.toFixed(2); }); globalThis.__nixStatus.steer = swerves.map(function (w) { return +(w.S.rotation.y - w.align).toFixed(2); }); globalThis.__nixStatus.armDeg = armDeg; globalThis.__nixStatus.hop = hop; globalThis.__nixStatus.pa = pa; globalThis.__nixStatus.rest = stArm.rest; globalThis.__nixStatus.ph = ph; globalThis.__nixStatus.armPart = (function () { var i = idx('intake_arm'); if (i < 0) return null; var q = R.parts[i].quaternion; return [+q.x.toFixed(3), +q.y.toFixed(3), +q.z.toFixed(3), +q.w.toFixed(3)]; })(); globalThis.__nixStatus.armRange = (function () { var i = idx('intake_arm'); return i < 0 ? null : (c.joints[i] && c.joints[i].joint); })(); }
        spinners.forEach(function (s) { s.grp.rotation.z = s.kind === 'intake' ? -acc.intake * 0.5 : s.kind === 'drum' ? -acc.drum : -acc.drum * 1.5; });
      };
    }).catch(function (e) { __nixModsSet('10989', 'failed: ' + String(e && e.message || e)); console.warn('nix model failed', e); });
  } catch (e) { console.warn('nix model setup failed', e); }
  return R;
}
