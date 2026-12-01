/* Injected next to nix-render.js and bruiser-render.js into the game's robot-builder module by tools/mod-build.js. `t` is the game's three.js namespace there.
 * __spikePost(result, spec, alliance) is called (from __nixPost) for team 293 SPIKE. It hides the game's own meshes except its bumper and net, adds 293's CAD model,
 * and animates it from the game's joints every frame: swerve steer / wheel spin, corner-turret yaw, hood angle (about the flywheel axle), dropdown intake
 * (from the game's drawer slide), and the spins of the Dye Rotor, trigger roller, flywheel and intake rollers.
 * Geometry comes from the model file's "game" section (written by tools/robot-build-293.js): CAD mm -> game metres is
 *   game = ( (y - cy), z, (x - cx) ) / 1000   (CAD -y is the intake side; a proper rotation, no mirroring).
 * Generated from bruiser-render.js; edit tools/mk-spike-render.js's output by hand only if you mean to stop regenerating.
 */
var __spkP = null, __spkGeo = {}, __spkLut = (function () { var a = new Float32Array(256); for (var i = 0; i < 256; i++) a[i] = Math.pow(i / 255, 2.2); return a; })();
function __spkLoad() { if (!__spkP) __spkP = Promise.all([fetch('/__nix/robot-293.json').then(function (r) { return r.json(); }), fetch('/__nix/robot-293.bin').then(function (r) { return r.arrayBuffer(); })]).then(function (a) { return { m: a[0], b: a[1] }; }); return __spkP; }
function __spikePost(R, c, H) {
  try {
    var G = new t.C9(); G.name = 'spike-model'; R.parts[0].add(G); globalThis.__spkR = R;
    var inG = function (o) { while (o) { if (o === G) return true; o = o.parent; } return false; };
    // the game's bumper is a group of meshes under the chassis part that is not itself one of the robot's parts: keep it visible
    var idx0 = function (n) { for (var i = 0; i < c.parts.length; i++) if (c.parts[i].name === n) return i; return -1; };
    var gameBumper = idx0('bumpers') >= 0 ? R.parts[idx0('bumpers')] : null;                      // the game's own bumper part (alliance colour and the number live here)
    var netPart = idx0('net') >= 0 ? R.parts[idx0('net')] : null;                                         // Bruiser has a net over its hopper: keep the game's net visible
    var inNet = function (o) { if (o.name === "hopper netting") return true; while (o) { if (o === netPart) return true; o = o.parent; } return false; };   // the net is a mesh named "hopper netting"
    var numMat = null; var isNum0 = function (o) { while (o) { if (o.name === 'bumperNumbers' || /^bumperNumber/.test(o.name || '')) return true; o = o.parent; } return false; };
    var isNum = isNum0; R.root.traverse(function (o) { if (o.isMesh && !numMat && isNum0(o)) numMat = o.material; }); var clothMat = null; var inBumper = function (o) { var q = o; while (q) { if (q === gameBumper) { if (isNum0(o) && o.isMesh && !numMat) numMat = o.material; if (o.isMesh && !clothMat) clothMat = o.material; return false; } q = q.parent; } return false; };
    var hideGame = function () { R.root.traverse(function (o) { if ((o.isMesh || o.isLine || o.isPoints || o.isSprite) && !inG(o) && !inBumper(o)) { o.visible = false; o.layers.disableAll(); o.layers.enable(31); } }); };
    hideGame();
    var idx = function (n) { for (var i = 0; i < c.parts.length; i++) if (c.parts[i].name === n) return i; return -1; };
    var jointProgress = function (name, st) {
      var i = idx(name); if (i < 0) return null; var j = c.joints && c.joints[i] && c.joints[i].joint; if (!j || j.type === 'fixed') return null; var lo = j.range[0], hi = j.range[1]; if (!(hi > lo) || !isFinite(hi - lo)) return null;
      var o = R.parts[i], ax = j.axis, ang;
      if (j.type === 'revolute') { var q = o.quaternion, s = q.w < 0 ? -1 : 1; ang = 2 * Math.atan2(s * (q.x * ax[0] + q.y * ax[1] + q.z * ax[2]), s * q.w); } else { var p = o.position, og = j.origin; ang = (p.x - og[0]) * ax[0] + (p.y - og[1]) * ax[1] + (p.z - og[2]) * ax[2]; }
      var v = (ang - lo) / (hi - lo); if (st.rest === undefined) st.rest = v; var far = st.rest < 0.5 ? 1 : 0; return Math.min(1, Math.abs(v - st.rest) / Math.max(1e-6, Math.abs(far - st.rest)));
    };
    var yawOf = function (name) { var i = idx(name); if (i < 0) return 0; var q = R.parts[i].quaternion, s = q.w < 0 ? -1 : 1; return 2 * Math.atan2(s * q.y, s * q.w); };
    var spinAngle = function (name) { var i = idx(name); if (i < 0) return null; var q = R.parts[i].quaternion, j = c.joints && c.joints[i] && c.joints[i].joint, ax = (j && j.axis) || [0, 0, 1], s = q.w < 0 ? -1 : 1; return 2 * Math.atan2(s * (q.x * ax[0] + q.y * ax[1] + q.z * ax[2]), s * q.w); };
    var wrap = function (d) { while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
    var __t0b = performance.now();
    __spkLoad().then(function (d) {
      var __tLoaded = performance.now();
      var M = d.m, B = d.b, GM = M.game, byName = {}; M.groups.forEach(function (g) { byName[g.name] = g; });
      var Std = __nixStdClass(); if (!Std) { __nixModsSet('293', 'failed: MeshStandardMaterial not found'); console.warn('spike model: MeshStandardMaterial not found'); return; }
      __nixModsSet('293', 'ok');
      var cx = GM.centreCad[0], cy = GM.centreCad[1];
      var V = function (x, y, z) { return new t.cE(x, y, z); };
      var mainMat = new Std({ vertexColors: true, roughness: 0.55, metalness: 0.2, flatShading: true, side: 2 });
      mainMat.onBeforeCompile = function (sh) {
        sh.uniforms.uNoEnv = { value: 0 }; mainMat.userData.uni = sh.uniforms;
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNoEnv;').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix(metalnessFactor, min(metalnessFactor, 0.2), uNoEnv);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * 0.85 * uNoEnv;');
      };
      var glassMat = new Std({ color: 0xd6ecf6, transparent: true, opacity: 0.16, roughness: 0.12, metalness: 0, depthWrite: false, side: 2, polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 4 });
      var toGame = function (g) { var n = g.vertices, src = new Float32Array(B, g.pos, n * 3), out = new Float32Array(n * 3); for (var i = 0; i < n; i++) { out[i * 3] = (src[i * 3 + 1] - cy) / 1000; out[i * 3 + 1] = src[i * 3 + 2] / 1000; out[i * 3 + 2] = (src[i * 3] - cx) / 1000; } return out; };
      var mesh = function (g) {
        var geo = __spkGeo[g.name];                                                                           // geometry is built once and shared by every robot build (picker preview, match, replay)
        if (!geo) {
          geo = new t.ld(); geo.setAttribute('position', new t.f5(toGame(g), 3));
          var cu = new Uint8Array(B, g.col, g.vertices * 3), cf = new Float32Array(g.vertices * 3), lut = __spkLut; for (var ci = 0; ci < cf.length; ci++) cf[ci] = lut[cu[ci]];
          geo.setAttribute('color', new t.f5(cf, 3)); geo.setIndex(new t.f5(new Uint32Array(B, g.idx, g.triangles * 3), 1));
          if (g.name === 'glass') geo.computeVertexNormals();                                                   // everything else is flat shaded: no normals needed
          __spkGeo[g.name] = geo;
        }
        var glass = g.name === 'glass'; var m = new t.kE(geo, glass ? glassMat : mainMat); if (glass) m.renderOrder = 2; else { m.castShadow = true; m.receiveShadow = true; } m.frustumCulled = false; return m;
      };
      var cad2g = function (p) { return V((p[1] - cy) / 1000, p[2] / 1000, (p[0] - cx) / 1000); };       // CAD mm point -> game metres
      var dir2g = function (d) { return V(d[1], d[2], d[0]).normalize(); };                              // CAD direction -> game direction
      var neg = function (v) { return v.clone().multiplyScalar(-1); };
      var add = function (parent, name, off) { var g = byName[name]; if (!g) return null; var m = mesh(g); if (off) m.position.copy(off); parent.add(m); return m; };
      var spinners = [];                                                                                    // { grp, ax(Vector3), src (game part name), sign, acc, last }
      var addSpin = function (parent, name, parentOrigin, src, sign) {
        var sp = M.spinners && M.spinners[name], g = byName[name]; if (!sp || !g) return;
        var ctr = cad2g(sp.centre), p = new t.C9(); p.position.copy(ctr).sub(parentOrigin); var m = mesh(g); m.position.copy(neg(ctr)); p.add(m); parent.add(p);
        spinners.push({ grp: p, ax: dir2g(sp.axis), src: src, sign: sign || -1, acc: 0, last: null });
      };
      var spinsOf = function (re) { return M.groups.map(function (g) { return g.name; }).filter(function (n) { return re.test(n); }); };
      var ZERO = V(0, 0, 0);
      if (globalThis.__spkMarkers) { [[-0.7, 0xff0000], [0.7, 0x00ff00]].forEach(function (q) { var mk = new t.kE(new t.o1(0.05, 0.05, 0.6, 12), new Std({ color: q[1], emissive: q[1] })); mk.position.set(q[0], 0.3, 0); G.add(mk); }); var ml = new t.kE(new t.o1(0.05, 0.05, 0.6, 12), new Std({ color: 0x0000ff, emissive: 0x0000ff })); ml.position.set(0, 0.3, 0.6); G.add(ml); }
      // ---- static: body, glass ----
      add(G, 'body'); add(G, 'glass');
      // ---- bumpers: one full rectangle (frame to bumper outline), in the game's own bumper cloth so it keeps the alliance colour ----
      (function () { var bl = c.bumper.length / 2, bw = c.bumper.width / 2, fl = c.frame.length / 2, fw = c.frame.width / 2, y0 = c.bumper.bottom, y1 = c.bumper.top, P = [], I = [];
        var box = function (a, b) { var F = [[0, 1, 2], [1, 2, 0], [2, 0, 1]]; F.forEach(function (q) { [0, 1].forEach(function (sd) { var base = P.length / 3; [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(function (d) { var p = []; p[q[0]] = d[0] ? b[q[0]] : a[q[0]]; p[q[1]] = d[1] ? b[q[1]] : a[q[1]]; p[q[2]] = sd ? b[q[2]] : a[q[2]]; P.push(p[0], p[1], p[2]); }); if (sd) I.push(base, base + 1, base + 2, base, base + 2, base + 3); else I.push(base, base + 2, base + 1, base, base + 3, base + 2); }); }); };
        box([fl, y0, -bw], [bl, y1, bw]); box([-bl, y0, -bw], [-fl, y1, bw]); box([-fl, y0, fw], [fl, y1, bw]); box([-fl, y0, -bw], [fl, y1, -fw]);
        var geo = new t.ld(); geo.setAttribute('position', new t.f5(new Float32Array(P), 3)); geo.setIndex(new t.f5(new Uint32Array(I), 1)); geo.computeVertexNormals();
        var bm = new t.kE(geo, clothMat || new Std({ color: H === 'red' ? 0xc0392b : 0x1d4fd6, roughness: 0.9, metalness: 0 })); bm.name = 'spike-bumper'; bm.castShadow = true; bm.receiveShadow = true; G.add(bm);
        // numbers: the game's own numeral texture on flat panels, at the left end of every side (seen from outside)
        var bn = c.bumperNumber; if (numMat && bn) { var nh = bn.layout.height, pad = 0.08 + (bn.numeral.embolden || 0) / 2, pw = (bn.numeral.width + 2 * pad) * nh, ph = (1 + 2 * pad) * nh, yc = y0 + (y1 - y0) * (bn.layout.centre || 0.5), ins = bn.layout.inset || 0.05;
          [[1, 0, bl, bw], [-1, 0, bl, bw], [0, 1, bw, bl], [0, -1, bw, bl]].forEach(function (q) { var nx = q[0], nz = q[1], out = q[2] + 0.002, half = q[3], th = Math.atan2(nx, nz), rx = Math.cos(th), rz = -Math.sin(th), along = -(half - ins - pw / 2);
            var pm = new t.kE(new t.CQ(pw, ph), numMat); pm.position.set(nx * out + rx * along, yc, nz * out + rz * along); pm.rotation.y = th; pm.renderOrder = 3; pm.name = 'spike-bumper-number'; G.add(pm); }); } })();
      // ---- Dye Rotor (spins about the vertical through its hub) and the trigger roller ----
      spinsOf(/^rotor/).forEach(function (n) { addSpin(G, n, ZERO, 'rotor', 1); });
      spinsOf(/^trigger_roller/).forEach(function (n) { addSpin(G, n, ZERO, 'feeder_roller_1'); });
      // ---- swerve modules ----
      var swerves = [];
      GM.modules.forEach(function (mo) {
        var si = idx('swerve_' + mo.name + '_steer'), wi = idx('swerve_' + mo.name + '_wheel'), gs = byName['swerve' + mo.k + '_steer'], gw = byName['swerve' + mo.k + '_wheel']; if (si < 0 || wi < 0 || !gs || !gw) return;
        var cen = V(mo.steer[0], 0, mo.steer[2]), S = new t.C9(); S.position.copy(cen); G.add(S);
        var sm = mesh(gs); sm.position.copy(neg(cen)); S.add(sm);
        var Wg = new t.C9(); Wg.position.set(0, mo.wheelHeight, 0); S.add(Wg); var wm = mesh(gw); wm.position.copy(neg(cen)).sub(V(0, mo.wheelHeight, 0)); Wg.add(wm);
        var axG = V(mo.wheelAxis[0], mo.wheelAxis[1], mo.wheelAxis[2]).normalize();
        var align = Math.atan(-axG.x / (Math.abs(axG.z) < 1e-6 ? 1e-6 : axG.z));                            // turn the CAD module so its axle lies along the robot's lateral axis at zero steer
        var jx = c.joints && c.joints[wi] && c.joints[wi].joint, ga = (jx && jx.axis) || [0, 0, 1];
        var ca = Math.cos(align), sa = Math.sin(align), rx = axG.x * ca + axG.z * sa, rz = -axG.x * sa + axG.z * ca, sgn = (rx * ga[0] + axG.y * ga[1] + rz * ga[2]) < 0 ? -1 : 1;
        swerves.push({ S: S, Wg: Wg, ax: axG.clone().multiplyScalar(sgn), align: align, si: si, wi: wi, last: null, acc: 0 });
      });
      // ---- corner turret: yaw from the game's turret joint ----
      var T = V(GM.turret.pivot[0], GM.turret.pivot[1], GM.turret.pivot[2]), theta = GM.turret.alignDeg * Math.PI / 180;
      var Tg = new t.C9(); Tg.position.copy(T); G.add(Tg);
      var Al = new t.C9(); Al.rotation.y = theta; Tg.add(Al);
      add(Al, 'turret', neg(T));
      var axleCad = V(GM.shooter.axleGame[0], GM.shooter.axleGame[1], GM.shooter.axleGame[2]);
      var axleAxis = V(GM.shooter.axisGame[0], GM.shooter.axisGame[1], GM.shooter.axisGame[2]).normalize();
      spinsOf(/^shooter_wheel/).forEach(function (n) { addSpin(Al, n, T, 'flywheel'); });
      var Hd = new t.C9(); Hd.position.copy(axleCad).sub(T); Al.add(Hd);
      add(Hd, 'hood', neg(axleCad));
      var hoodSign = 1; { var hg = byName.hood; if (hg) { var hb = hg.box, hc = cad2g([(hb[0] + hb[3]) / 2, (hb[1] + hb[4]) / 2, (hb[2] + hb[5]) / 2]).sub(axleCad), dl = axleAxis.clone().cross(hc); hoodSign = dl.y >= 0 ? 1 : -1; } }
      var hoodRange = 20 * Math.PI / 180;                                                                   // 293's hood travels 25-45 deg (ShotData): 20 deg of swing
      // ---- dropdown intake: one rigid group pivoting about the game z axis through the pivot hubs; CAD pose = deployed ----
      var RAD = Math.PI / 180, IP = V(GM.intake.pivot[0], GM.intake.pivot[1], 0);
      var In = new t.C9(); In.position.copy(IP); G.add(In);
      add(In, 'intake', neg(IP));
      spinsOf(/^intake_roller/).forEach(function (n) { addSpin(In, n, IP, 'intake_roller'); });
      var Lv = new t.C9(); Lv.position.copy(IP); G.add(Lv); add(Lv, 'intake_lever', neg(IP));                       // second stage: the lever arms, on the same pivot hubs
      var setBar = function (pa) { In.rotation.z = -GM.intake.stowDeg * RAD * (1 - pa); Lv.rotation.z = -(GM.intake.leverStowDeg != null ? GM.intake.leverStowDeg : GM.intake.stowDeg) * RAD * (1 - pa); };
      // ---- side nets: diamond-mesh strands around the hopper, from the wall tops up to the game's net (they stretch as the net rises) ----
      var NY0 = 0.11, netI = idx('net'), netY0 = netI >= 0 ? (c.joints[netI].joint.origin[1]) : 0.46, netH = Math.max(0.05, netY0 - NY0), A = 0.335, SP = 0.065, W2 = 0.0026;
      var nv = [], ni = [];
      var quad = function (p, q, nrm) { var dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1, ox = -dy / L * W2, oy = dx / L * W2, b = nv.length / 3; [[p[0] + ox, p[1] + oy], [q[0] + ox, q[1] + oy], [q[0] - ox, q[1] - oy], [p[0] - ox, p[1] - oy]].forEach(function (u) { var w = nrm(u[0], u[1]); nv.push(w[0], w[1], w[2]); }); ni.push(b, b + 1, b + 2, b, b + 2, b + 3); };
      var panel = function (w, h, nrm) { var c0; for (c0 = -h; c0 < w; c0 += SP) { var x0 = Math.max(0, c0), x1 = Math.min(w, c0 + h); if (x1 > x0) quad([x0, x0 - c0], [x1, x1 - c0], nrm); } for (c0 = SP; c0 < w + h; c0 += SP) { var a0 = Math.max(0, c0 - h), a1 = Math.min(w, c0); if (a1 > a0) quad([a0, c0 - a0], [a1, c0 - a1], nrm); } quad([0, h], [w, h], nrm); quad([0, 0], [w, 0], nrm); };
      var XB = GM.turret.pivot[0] - 0.16, L = XB + A;                                                     // the nets wrap the hopper only, ending in front of the corner turret / shooter
      panel(L, netH, function (u, v) { return [-A + u, v, -A]; }); panel(L, netH, function (u, v) { return [-A + u, v, A]; });
      panel(2 * A, netH, function (u, v) { return [-A, v, -A + u]; }); panel(2 * A, netH, function (u, v) { return [XB, v, -A + u]; });
      panel(L, 2 * A, function (u, v) { return [-A + u, netH, -A + v]; });                                // the top net, over the hopper only (the game's own net sheet is 1323's, wider than 293 and over its turret)
      var ngeo = new t.ld(); ngeo.setAttribute('position', new t.f5(new Float32Array(nv), 3)); ngeo.setIndex(new t.f5(new Uint32Array(ni), 1));
      var Net = new t.kE(ngeo, new Std({ color: 0x0d0d0f, roughness: 0.95, metalness: 0, side: 2 })); Net.position.y = NY0; Net.scale.y = 1; Net.frustumCulled = false; G.add(Net);
      var netFollow = function () { if (netI < 0) return; var y = R.parts[netI].getWorldPosition ? R.parts[netI].position.y : netY0; Net.scale.y = Math.max(0.05, y - NY0) / netH; };
      var driver = G.children[0]; var nFrame = 0, tPrev = 0, t0v = performance.now(), seenPose = false, stSlide = {}, stHood = {};
      driver.onBeforeRender = function (renderer, scene) {
        if (mainMat.userData.uni) mainMat.userData.uni.uNoEnv.value = (scene && scene.environment) ? 0 : 1;
        var now = performance.now(); if (now - tPrev < 4) return; tPrev = now; if ((++nFrame % 20) === 1) hideGame();                     // the net and other late-built game meshes appear after the first frame
        Tg.rotation.y = yawOf('turret'); if (globalThis.__spkStatus) { globalThis.__spkStatus.yawDeg = +(Tg.rotation.y * 180 / Math.PI).toFixed(1); }
        var ph = jointProgress('hood', stHood); Hd.quaternion.setFromAxisAngle(axleAxis, hoodSign * (ph === null ? 0 : ph) * hoodRange);
        var pa = jointProgress('drawer', stSlide); if (globalThis.__spkStatus) { globalThis.__spkStatus.pa = pa; globalThis.__spkStatus.ph = ph; } if (pa !== null && pa > 0.02) seenPose = true; if (!seenPose && now - t0v > 900) pa = 1;   // setup preview: show the intake out
        setBar(pa === null ? 1 : pa); netFollow();
        swerves.forEach(function (w) {
          var q = R.parts[w.si].quaternion, sg = q.w < 0 ? -1 : 1; w.S.rotation.y = w.align + 2 * Math.atan2(sg * q.y, sg * q.w);
          var a3 = spinAngle(c.parts[w.wi].name); if (a3 !== null) { if (w.last !== null) w.acc += wrap(a3 - w.last); w.last = a3; }
          w.Wg.quaternion.setFromAxisAngle(w.ax, w.acc);
        });
        spinners.forEach(function (s) { var a2 = spinAngle(s.src); if (a2 === null) return; if (s.last !== null) s.acc += wrap(a2 - s.last); s.last = a2; s.grp.quaternion.setFromAxisAngle(s.ax, s.sign * s.acc); });
      };
      globalThis.__spkStatus = { loadMs: Math.round(__tLoaded - __t0b), buildMs: Math.round(performance.now() - __tLoaded), firstBuildMs: (globalThis.__spkStatus && globalThis.__spkStatus.firstBuildMs) || Math.round(performance.now() - __tLoaded), swerves: swerves.length, spinners: spinners.length, hoodSign: hoodSign, hoodRangeDeg: hoodRange / RAD };
    }).catch(function (e) { __nixModsSet('293', 'failed: ' + String(e && e.message || e)); console.warn('spike model failed', e); });
  } catch (e) { console.warn('spike model setup failed', e); }
  return R;
}
