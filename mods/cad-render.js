/* Injected next to nix-render.js into the game's robot-builder module by tools/mod-build.js. `t` is the game's three.js namespace there.
 * __cadPost(result, spec, alliance) draws a robot CAD that was uploaded in the game (tools/ext-cad.js, the CAD button on the setup screen) in
 * place of the robot's own model: the game's meshes are hidden except its bumper and bumper numbers (alliance colour and team number keep
 * working), and the uploaded mesh is added to the chassis, static. Orientation from the upload's settings: the up axis (Onshape exports are
 * Z up, glTF is Y up), the footprint centred on the robot, standing on the floor, then turned about the vertical by 0/90/180/270 degrees.
 */
var __cadGeo = {}, __cadLut = (function () { var a = new Float32Array(256); for (var i = 0; i < 256; i++) a[i] = Math.pow(i / 255, 2.2); return a; })();
function __cadMesh(pos, col, idx, normals) {
  var geo = new t.ld(); geo.setAttribute('position', new t.f5(new Float32Array(pos), 3));
  var cu = new Uint8Array(col), cf = new Float32Array(cu.length); for (var i = 0; i < cu.length; i++) cf[i] = __cadLut[cu[i]];
  geo.setAttribute('color', new t.f5(cf, 3)); geo.setIndex(new t.f5(new Uint32Array(idx), 1)); if (normals) geo.computeVertexNormals(); geo.computeBoundingSphere(); return geo;
}
function __cadPost(R, c, H) {
  try {
    var team = String(c.number), info = globalThis.__nixCadInfo && globalThis.__nixCadInfo(team); if (!info) return R;
    globalThis.__nixActive = true;                                                                              // a modded look: keep the result guard on
    var G = new t.C9(); G.name = 'cad-model'; R.parts[0].add(G);
    var inG = function (o) { while (o) { if (o === G) return true; o = o.parent; } return false; };
    var idx = function (n) { for (var i = 0; i < c.parts.length; i++) if (c.parts[i].name === n) return i; return -1; };
    var gameBumper = idx('bumpers') >= 0 ? R.parts[idx('bumpers')] : null;
    var keep = function (o) { while (o) { if (o === gameBumper || o.name === 'bumperNumbers') return true; o = o.parent; } return false; };
    var hideGame = function () { R.root.traverse(function (o) { if ((o.isMesh || o.isLine || o.isPoints || o.isSprite) && !inG(o) && !keep(o)) { o.visible = false; o.layers.disableAll(); o.layers.enable(31); } }); };
    hideGame();
    globalThis.__nixCadLoad(team).then(function (m) {
      if (!m) { __nixModsSet('cad ' + team, 'failed: the saved CAD is missing (upload it again)'); return; }
      var Std = __nixStdClass(); if (!Std) { __nixModsSet('cad ' + team, 'failed: MeshStandardMaterial not found'); return; }
      var key = team + ':' + info.at, geo = __cadGeo[key];
      if (!geo) geo = __cadGeo[key] = { main: __cadMesh(m.pos, m.col, m.idx, false), glass: m.gidx && m.gidx.byteLength ? __cadMesh(m.gpos, m.gcol, m.gidx, true) : null };
      var b = m.box, M = new t.nd();
      if (info.up === 'z') M.set(0, 1, 0, -(b[1] + b[4]) / 2, 0, 0, 1, -b[2], 1, 0, 0, -(b[0] + b[3]) / 2, 0, 0, 0, 1);   // game = (y, z, x): a proper rotation
      else M.set(1, 0, 0, -(b[0] + b[3]) / 2, 0, 1, 0, -b[1], 0, 0, 1, -(b[2] + b[5]) / 2, 0, 0, 0, 1);
      var Tn = new t.C9(); Tn.rotation.y = (info.turn || 0) * Math.PI / 180; G.add(Tn);
      var In = new t.C9(); In.matrixAutoUpdate = false; In.matrix.copy(M); In.matrixWorldNeedsUpdate = true; Tn.add(In);
      var mainMat = new Std({ vertexColors: true, roughness: 0.55, metalness: 0.2, flatShading: true, side: 2 });
      var mesh = new t.kE(geo.main, mainMat); mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; In.add(mesh);
      if (geo.glass) { var gm = new Std({ vertexColors: true, transparent: true, opacity: 0.25, roughness: 0.12, metalness: 0, depthWrite: false, side: 2 }); var gmesh = new t.kE(geo.glass, gm); gmesh.renderOrder = 2; gmesh.frustumCulled = false; In.add(gmesh); }
      var n = 0; mesh.onBeforeRender = function () { if ((++n % 30) === 1) hideGame(); };                       // late-built game meshes (net, cover) appear after the first frame
      __nixModsSet('cad ' + team, 'ok');
    }).catch(function (e) { __nixModsSet('cad ' + team, 'failed: ' + String(e && e.message || e)); console.warn('robot CAD failed', e); });
  } catch (e) { console.warn('robot CAD setup failed', e); }
  return R;
}
