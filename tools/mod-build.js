'use strict';
/*
 * Builds the patched game chunk that adds the custom robot (team 10989) to the single-player roster.   node tools/mod-build.js
 * Reads site-js/2p1v4ku4-wni6.js (the chunk that holds every robot definition and the roster) and writes mods/patched/2p1v4ku4-wni6.js.
 * tools/asset-cache.js serves that file in place of the live one, in the browsers this project launches (nobody else's, nothing is uploaded).
 *
 * Patches (each is asserted, so a changed game build fails loudly instead of silently patching nothing):
 *   1. the roster's allowed-teams list gets 10989;
 *   2. after the roster has been normalised, a robot built from 2910's normalised spec is pushed, with team 10989's own name and numbers.
 */
const fs = require('fs'), path = require('path');
const SRCDIR = path.join(__dirname, '..', process.env.SRC_DIR || 'site-js-live'), OUT = process.env.OUT_DIR ? path.resolve(process.env.OUT_DIR) : path.join(__dirname, '..', 'mods', 'patched');
const FILES = fs.readdirSync(SRCDIR).filter(f => f.endsWith('.js'));
// find the one chunk that contains an anchor (chunk file names change with every game build; the code text does not, unless the game changed that code)
function chunkWith(anchor, what) { const hit = FILES.filter(f => fs.readFileSync(path.join(SRCDIR, f), 'utf8').includes(anchor)); if (hit.length !== 1) throw new Error(`chunk for "${what}": expected 1 file, found ${hit.length}`); return hit[0]; }
fs.mkdirSync(OUT, { recursive: true }); for (const f of fs.readdirSync(OUT)) fs.unlinkSync(path.join(OUT, f));   // stale patched chunks from an older build must not linger
fs.mkdirSync(OUT, { recursive: true });
const ROSTER = (() => { const hit = FILES.filter(f => /let \w+=\[2910,7558,1690,/.test(fs.readFileSync(path.join(SRCDIR, f), 'utf8'))); if (hit.length !== 1) throw new Error('chunk for roster: expected 1 file, found ' + hit.length); return hit[0]; })(); let s = fs.readFileSync(path.join(SRCDIR, ROSTER), 'utf8'); console.log('roster chunk:', ROSTER);
const spec = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'mods', 'robot-overrides.json'), 'utf8'));
function patch(find, repl, what) { const n = s.split(find).length - 1; if (n !== 1) throw new Error(`patch "${what}": expected 1 match, found ${n}`); s = s.replace(find, () => repl); console.log('patched:', what); }

// FIM 2026 field winners without CAD: restyled in-game robots (tools/fim-looks.js -> mods/fim/<team>.json)
const FIMDIR = path.join(__dirname, '..', 'mods', 'fim');
const FIM = process.env.NO_FIM || !fs.existsSync(FIMDIR) ? [] : fs.readdirSync(FIMDIR).filter(f => /^\d+\.json$/.test(f)).map(f => JSON.parse(fs.readFileSync(path.join(FIMDIR, f), 'utf8')));
// 1. allowed teams
// the game's minified names change between builds: find the allow-list and the robot array by shape
const AL = /let (\w+)=\[2910,7558,/.exec(s)[1], TM = /(\w+)\.forEach\(\(e,a,(\w)\)=>\2\[a\]=\{\.\.\.e,skins:\(0,([\w$]+)\.R\)\(e\.skins\)\}\),\1\.forEach\(\(e,a,\2\)=>\2\[a\]=e\)[;,]/.exec(s), ARR = TM[1]; console.log('roster names: allow-list', AL, 'robots', ARR);
patch('let ' + AL + '=[2910,7558,', 'let ' + AL + '=[7166,293,484,10989,' + FIM.map(o => o.number + ',').join('') + '2910,7558,', 'roster allow-list');
// 2. the robot itself
const D = '$';
const tail = TM[0];
const custom = `;en.push((()=>{let b=en.find(e=>e.number===${spec.baseTeam||2910}),o=${JSON.stringify(spec)},sc=(v,f)=>Array.isArray(v)?v.map(x=>sc(x,f)):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,k==='mass'&&typeof x==='number'?x*f:k==='inertia'&&Array.isArray(x)?x.map(y=>y*f):sc(x,f)])):v;` +
  `globalThis.__nixdbg={keys:Object.keys(b.mass||{}),m:b.mass&&b.mass.mass,t:typeof b.mass,drv:Object.keys(b.drive).join(','),mu:b.drive.wheelMu,ps:b.drive.pushShare,dr:b.drive.driveRatio,wr:b.drive.wheelRadius};return {...b,look:{...b.look,numberAs:{...b.look.numberAs,number:10989}},number:10989,shownAs:{number:10989,version:o.version||''},name:o.name,robotName:o.robotName,region:o.region,colors:o.colors,` +
  `mass:sc(b.mass,o.massKg/b.mass.mass),drive:{...b.drive,feel:o.drive.feel,maxSpeed:o.drive.feel.maxSpeed,driveRatio:o.drive.driveRatio||b.drive.driveRatio,steerRatio:o.drive.steerRatio||b.drive.steerRatio,drive:{...b.drive.drive,...(o.drive.motor||{})},steer:{...b.drive.steer,...(o.drive.steer||{})}},intake:{...b.intake,...o.intake,surfaceSpeed:o.surfaceSpeed||b.intake.surfaceSpeed,arm:{...b.intake.arm,range:[0,(o.armRangeDeg||114.3)*Math.PI/180],downDeg:o.armDownDeg||b.intake.arm.downDeg,cruise:o.armCruise||b.intake.arm.cruise,accel:o.armAccel||b.intake.arm.accel}},feed:{...b.feed,...o.feed},bumper:o.bumper?{...b.bumper,...o.bumper}:b.bumper,brain:o.brain?{...en.find(e=>e.number===60026).brain,...o.brain}:b.brain,hopper:{...b.hopper,capacity:o.hopperCapacity||b.hopper.capacity,...(o.hopperWidthScale?{halfWide:b.hopper.halfWide*o.hopperWidthScale,narrow:b.hopper.narrow&&{...b.hopper.narrow,half:b.hopper.narrow.half*o.hopperWidthScale}}:{}),...(o.hopperSpillFrom?{spill:!0,spillFrom:o.hopperSpillFrom,roofMat:void 0,net:void 0}:{})},shooter:{...b.shooter,...o.shooter,ratio:b.shooter.ratio*(o.powerScale||1),hood:{...b.shooter.hood,range:[0,(o.hoodTravelDeg||40)*Math.PI/180],cruise:o.hoodCruise||b.shooter.hood.cruise,accel:o.hoodAccel||b.shooter.hood.accel},motors:{...b.shooter.motors,...(o.shooterMotors||{})}}}})())`;

// ---- team 484 Bruiser: built from 2056's spec (turret robot of the same size); its geometry (module positions, turret pivot, shooter axle) comes from the CAD build ----
const spec484 = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'mods', 'robot-overrides-484.json'), 'utf8'));
const G484 = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'mods', 'preview-484', 'robot.json'), 'utf8')).game;
const custom484 = `;en.push((()=>{let b=en.find(e=>e.number===2056),o=${JSON.stringify(spec484)},G=${JSON.stringify(G484)},sc=(v,f)=>Array.isArray(v)?v.map(x=>sc(x,f)):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,k==='mass'&&typeof x==='number'?x*f:k==='inertia'&&Array.isArray(x)?x.map(y=>y*f):sc(x,f)])):v;` +
  `let T=G.turret.pivot,A=G.shooter.axleAligned,R=G.shooter.rollersAligned,mod=n=>G.modules.find(m=>m.name===n),sub=(p,q)=>[p[0]-q[0],p[1]-q[1],p[2]-q[2]];` +
  `let jn=b.joints.map(j=>{let n=j.name,m;if(m=/^swerve_(..)_steer$/.exec(n))return {...j,joint:{...j.joint,origin:mod(m[1]).steer}};if(m=/^swerve_(..)_wheel$/.exec(n))return {...j,joint:{...j.joint,origin:[0,mod(m[1]).wheelHeight,0]}};` +
  `if(n==='turret')return {...j,joint:{...j.joint,origin:T,range:[-Math.PI,Math.PI]}};if(n==='shooter_wheel'||n==='hood')return {...j,joint:{...j.joint,origin:sub(A,T)}};if(n==='backspin_wheels')return {...j,joint:{...j.joint,origin:sub(R,A)}};return j;});` +
  `return {...b,joints:jn,parts:b.parts,look:{...b.look,team:484,numberAs:{number:484}},bumperNumber:void 0,number:484,shownAs:{number:484,version:''},name:o.name,robotName:o.robotName,region:o.region,` +
  `mass:sc(b.mass,o.massKg/b.mass.mass),frame:{length:o.frame.length,width:o.frame.width},bumper:{...b.bumper,length:o.bumper.length,width:o.bumper.width},` +
  `drive:{...b.drive,modules:[[G.modules[3].steer[0],G.modules[1].steer[2]],[G.modules[3].steer[0],-G.modules[1].steer[2]],[-G.modules[3].steer[0],G.modules[1].steer[2]],[-G.modules[3].steer[0],-G.modules[1].steer[2]]],maxSpeed:o.drive.feel.maxSpeed,feel:{...b.drive.feel,maxSpeed:o.drive.feel.maxSpeed}},` +
  `intake:{...b.intake,rate:o.intake.rate},feed:{...b.feed,lanes:[T[2]],places:b.feed.places.map(p=>[p[0]+T[0]-.13335,p[1],-p[2]])},` +
  `hopper:{...b.hopper,capacity:o.hopperCapacity,safeSpot:[b.hopper.safeSpot[0],b.hopper.safeSpot[1],-b.hopper.safeSpot[2]],net:{...b.hopper.net,covers:b.hopper.net.covers.map((c,k)=>k===0?{...c,circle:[T[0],T[2],c.circle[2]]}:(c.z?{...c,z:[-c.z[1],-c.z[0]]}:c))}},` +
  `brain:{...b.brain,...(o.brain||{})},...(o.trenchCut?{trenchCut:o.trenchCut}:{}),shooter:{...b.shooter,axis:[A[0],A[1]],fireRate:o.shooter.fireRate,turret:{...b.shooter.turret,pivot:[T[0],T[2]],range:[-Math.PI,Math.PI]}}};})());`;
// The drawer's flat floor is driven toward the bowl (293's intake rollers do this): 1323 sweeps balls in by retracting the drawer, 293's
// intake stays out, so without it balls stop on that floor and never reach the rotor.
// 293's shots must not touch the net: the roof net gets a square hole (net.turretHole, half-size in m) around the corner turret and the net
// does not rise (net.expand 0), since a raised net sat right over the turret's shot path.
// ---- team 293 SPIKE: built from 1323's spec (spindexer bowl + rotor and a turret); the turret moves to 293's corner, the bowl to the Dye Rotor's centre ----
const spec293 = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'mods', 'robot-overrides-293.json'), 'utf8'));
const G293 = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'mods', 'preview-293', 'robot.json'), 'utf8')).game;
const custom293 = `;en.push((()=>{let b=en.find(e=>e.number===1323),o=${JSON.stringify(spec293)},G=${JSON.stringify(G293)};` +
  `let NR=o.net.roof,NX=o.net.expand,KG=o.massKg/b.mass.mass,TY=b.joints.find(j=>j.name==='turret').joint.origin[1],T=[G.turret.pivot[0],TY,G.turret.pivot[2]],A=o.shooterAxle==='base'?[T[0]+b.shooter.axis[0]-b.shooter.turret.pivot[0],b.shooter.axis[1],T[2]]:[2*G.turret.pivot[0]-G.shooter.axleAligned[0],G.shooter.axleAligned[1],2*G.turret.pivot[2]-G.shooter.axleAligned[2]],Rc=G.rotor.centre,mod=n=>G.modules.find(m=>m.name===n),sub=(p,q)=>[p[0]-q[0],p[1]-q[1],p[2]-q[2]],ox=b.shooter.turret.pivot[0],dx=T[0]-ox,rx=Rc[0]-b.feed.turntable.x;` +
  `let jn=b.joints.map(j=>{let n=j.name,m;if(m=/^swerve_(..)_steer$/.exec(n))return {...j,joint:{...j.joint,origin:mod(m[1]).steer}};if(m=/^swerve_(..)_wheel$/.exec(n))return {...j,joint:{...j.joint,origin:[0,mod(m[1]).wheelHeight,0]}};` +
  `if(n==='flywheel'||n==='hood')return {...j,joint:{...j.joint,origin:sub(A,T)}};if(n==='turret')return {...j,joint:{...j.joint,origin:T,range:[-Math.PI,Math.PI]}};if(n==='bowl'||n==='rotor')return {...j,joint:{...j.joint,origin:[Rc[0],j.joint.origin[1],Rc[2]]}};if(n==='net')return {...j,joint:{...j.joint,origin:[j.joint.origin[0],NR,j.joint.origin[2]],range:[0,NX]}};return j;});` +
  `let hp=b.hopper;return {...b,joints:jn,parts:b.parts,look:{...b.look,team:293,numberAs:{number:293}},bumperNumber:o.bumperNumber,number:293,shownAs:{number:293,version:''},name:o.name,robotName:o.robotName,region:o.region,colors:{primary:"#1e4ec8",secondary:"#111111",accent:"#ffffff"},` +
  `frame:{length:o.frame.length,width:o.frame.width},bumper:{...b.bumper,length:o.bumper.length,width:o.bumper.width},` +
  `drive:{...b.drive,modules:[mod('FL'),mod('FR'),mod('BL'),mod('BR')].map(m=>[m.steer[0],-m.steer[2]]),wheelRadius:o.drive.wheelRadius,driveRatio:o.drive.driveRatio,steerRatio:o.drive.steerRatio,maxSpeed:o.drive.feel.maxSpeed,feel:{...b.drive.feel,maxSpeed:o.drive.feel.maxSpeed,turnRate:o.drive.feel.turnRate||b.drive.feel.turnRate}},` +
  `feed:{...b.feed,lanes:[T[2]],places:b.feed.places.map(p=>[p[0]+dx,p[1]]),pickup:{...b.feed.pickup,x:b.feed.pickup.x+dx},turntable:{...b.feed.turntable,x:Rc[0],z:Rc[2],speed:-2*Math.PI*3},drivenFloor:[[b.hopper.entryX-.15,b.hopper.ridgeX+.03]]},` +
  `cover:[],hull:b.hull.flatMap(h=>{if(h.name!=='roof')return [h];let H=o.net.turretHole||.24,x0=h.centre[0]-h.half[0],x1=h.centre[0]+h.half[0],z0=h.centre[2]-h.half[2],z1=h.centre[2]+h.half[2],hx0=T[0]-H,hx1=T[0]+H,hz0=T[2]-H,hz1=T[2]+H;if(x1<=hx0||x0>=hx1||z1<=hz0||z0>=hz1)return [h];let out=[],R=(a,c,d,e)=>{if(c-a>.005&&e-d>.005)out.push({...h,centre:[(a+c)/2,h.centre[1],(d+e)/2],half:[(c-a)/2,h.half[1],(e-d)/2]});},ax=Math.max(x0,hx0),bx=Math.min(x1,hx1);R(x0,ax,z0,z1);R(bx,x1,z0,z1);R(ax,bx,z0,Math.max(z0,hz0));R(ax,bx,Math.min(z1,hz1),z1);return out;}),mass:{...b.mass,mass:o.massKg,inertia:b.mass.inertia.map(v=>v*KG)},hopper:{...hp,capacity:o.capacity,roof:NR,boardTop:[hp.boardTop[0],NR],net:{...hp.net,max:NR+NX,covers:hp.net.covers.filter(c=>c.rides)},pillars:[{...hp.pillars[0],x:T[0],z:T[2]}],bowlWall:{...hp.bowlWall,cx:Rc[0],cz:Rc[2]}},` +
  `preloadSeats:(b.preloadSeats||[]).map(p=>[p[0]+rx,p[1],p[2]+Rc[2]]).filter(p=>Math.hypot(p[0]-T[0],p[2]-T[2])>hp.pillars[0].radius+.09),` +
  `shooter:{...b.shooter,axis:[A[0],A[1]],turret:{...b.shooter.turret,pivot:[T[0],T[2]],range:[-Math.PI,Math.PI],cruise:o.turret.cruise,accel:o.turret.accel},fireRate:o.fireRate||b.shooter.fireRate,spread:{...b.shooter.spread,...o.spread}},intake:{...b.intake,rate:o.intakeRate||b.intake.rate,entrySpeed:o.intakeJump.entrySpeed,kickSpeed:o.intakeJump.kickSpeed},brain:{...b.brain,hubShot:{...b.brain.hubShot,rpm:b.brain.hubShot.rpm.map(v=>v*(o.shotSpeedScale||1))},maxShotSpeed:o.drive.feel.maxSpeed*(o.shootOnMovePct!=null?o.shootOnMovePct/100:1),shownOnMove:o.shootOnMovePct!=null?o.shootOnMovePct/100:void 0,rpmTolerance:o.rpmTolerance}};})());`;
// ---- team 7166 Red Thunder: built from 7558's spec (same layout: slide-out intake + expanding hopper, sloped roller floor, kicker, drum with a hood on the drum shaft) ----
// Module positions and wheel size come from the CAD build; the drive ratio is scaled with the wheel so the top speed stays at 7558's. The shooter, hood
// and ball path stay 7558's: 7166's drum sits where 7558's does along the robot (0.273 m), about 5 cm higher.
const spec7166 = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'mods', 'robot-overrides-7166.json'), 'utf8'));
const G7166 = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'mods', 'preview-7166', 'robot.json'), 'utf8')).game;
const custom7166 = `;en.push((()=>{let b=en.find(e=>e.number===${spec7166.baseTeam||7558}),o=${JSON.stringify(spec7166)},G=${JSON.stringify(G7166)},KG=o.massKg/b.mass.mass,mod=n=>G.modules.find(m=>m.name===n),WR=o.drive.wheelRadius||b.drive.wheelRadius,staged=b.feed.lanes.length*b.feed.places.length;` +
  `let jn=b.joints.map(j=>{let n=j.name,m;if(m=/^swerve_(..)_steer$/.exec(n))return {...j,joint:{...j.joint,origin:mod(m[1]).steer}};if(m=/^swerve_(..)_wheel$/.exec(n))return {...j,joint:{...j.joint,origin:[0,WR,0]}};return j;});` +
  `return {...b,joints:jn,parts:b.parts,look:{...b.look,team:7166,numberAs:{number:7166}},bumperNumber:o.bumperNumber,nixGlass:o.glassTint,number:7166,shownAs:{number:7166,version:''},name:o.name,robotName:o.robotName,region:o.region,colors:o.colors||b.colors,` +
  `mass:{...b.mass,mass:o.massKg,inertia:b.mass.inertia.map(v=>v*KG)},frame:{...b.frame,length:o.frame.length,width:o.frame.width},bumper:{...b.bumper,length:o.bumper.length,width:o.bumper.width},` +
  `drive:{...b.drive,modules:[mod('FL'),mod('FR'),mod('BL'),mod('BR')].map(m=>[m.steer[0],-m.steer[2]]),wheelRadius:WR,driveRatio:b.drive.driveRatio*WR/b.drive.wheelRadius,maxSpeed:b.drive.maxSpeed,feel:{...b.drive.feel,maxSpeed:o.drive.feel.maxSpeed}},` +
  `intake:{...b.intake,rate:o.intakeRate||b.intake.rate},hopper:{...b.hopper,capacity:(o.shownCapacity||b.hopper.capacity+staged)-staged},shooter:{...b.shooter,fireRate:o.fireRate||b.shooter.fireRate},` +
  `brain:{...b.brain,maxShotSpeed:o.maxShotSpeed!=null?o.maxShotSpeed:b.brain.maxShotSpeed}};})());`;

// Each FIM robot: the base robot's spec with the team's identity and bumper numbers, and its blocks restyled by the look's rules (drawn-only
// copies; the originals stay for physics as "reach"), plus the look's added drawn-only blocks. A robot that fails to build is reported, not fatal.
const customFim = FIM.length ? `;(${JSON.stringify(FIM)}).forEach(o=>{try{let b=en.find(e=>e.number===o.base);if(!b)throw Error("base robot "+o.base+" is not in the roster");` +
  `let ctr=k=>{if(k.shape==="box"||k.shape==="cylinder")return k.pos||null;if(k.shape==="plate"){let xs=k.outline.map(q=>q[0]),ys=k.outline.map(q=>q[1]),a=(Math.min(...xs)+Math.max(...xs))/2,c=(Math.min(...ys)+Math.max(...ys))/2,z=(k.z[0]+k.z[1])/2,n=k.normal||"z";return n==="z"?[a,c,z]:n==="x"?[z,a,c]:[c,z,a]}return null};` +
  `let inR=(v,r)=>!r||(v>=r[0]&&v<=r[1]),one=(w,v)=>w===void 0||(Array.isArray(w)?w.includes(v):w===v);` +
  `let hit=(w,k)=>{if(!one(w.part,k.part)||!one(w.finish,k.finish)||!one(w.shape,k.shape))return!1;if(w.normal!==void 0&&(k.normal||"z")!==w.normal)return!1;if(w.x||w.y||w.z||w.absZ){let c=ctr(k);if(!c)return!1;if(!inR(c[0],w.x)||!inR(c[1],w.y)||!inR(c[2],w.z)||!inR(Math.abs(c[2]),w.absZ))return!1}return!0};` +
  `let blocks=[];for(let k of b.look.blocks){let r=k.role==="reach"?null:(o.rules||[]).find(r=>hit(r.when,k));if(!r){blocks.push(k);continue}if(k.role!=="look")blocks.push({...k,role:"reach"});if(!r.hide)blocks.push({...k,...r.set,role:"look"})}` +
  `for(let k of o.add||[])blocks.push(k);` +
  // o.raise {parts, dy, joint}: lift a mechanism (e.g. a turret with its hood and wheels): its blocks, its joint's origin and the shot origin
  `let RZ=o.raise,up=(q,i)=>q.map(p=>p.map((v,j)=>j===i?v+RZ.dy:v));let sh=k=>{if(k.shape==="box"||k.shape==="cylinder")return{...k,pos:[k.pos[0],k.pos[1]+RZ.dy,k.pos[2]]};if(k.shape!=="plate")return k;let n=k.normal||"z";if(n==="y")return{...k,z:[k.z[0]+RZ.dy,k.z[1]+RZ.dy]};let i=n==="z"?1:0;return{...k,outline:up(k.outline,i),holes:(k.holes||[]).map(h=>up(h,i))}};` +
  // RZ.physics false: only the drawn mechanism goes up (its physics stays where it was, e.g. to keep fitting under the trench)
  `if(RZ)blocks=blocks.flatMap(k=>{if(!RZ.parts.includes(k.part))return[k];if(RZ.physics!==false)return[sh(k)];if(k.role==="reach")return[k];if(k.role==="look")return[sh(k)];return[{...k,role:"reach"},{...sh(k),role:"look"}]});` +
  // the shooter: raised with the mechanism (o.raise), o.fireRate balls a second, and o.turretRange [lo, hi] radians for the turret and its twin (e.g. a full turn)
  `let SH=b.shooter;if(RZ&&SH)SH={...SH,axis:[SH.axis[0],SH.axis[1]+RZ.dy]};if(o.fireRate&&SH)SH={...SH,fireRate:o.fireRate};if(o.turretRange&&SH&&SH.turret)SH={...SH,turret:{...SH.turret,range:o.turretRange,...(SH.turret.twin?{twin:{...SH.turret.twin,range:o.turretRange}}:{})}};` +
  `en.push({...b,number:o.number,shownAs:{number:o.number,version:""},name:o.name,robotName:o.robotName,region:o.region,colors:o.colors||b.colors,look:{...b.look,team:o.number,numberAs:{number:o.number},blocks,...(o.net?{net:{...(b.look.net||{}),...o.net}}:{})},` +
  `bumperNumber:o.bumperNumber?{...(b.bumperNumber||{}),numeral:o.bumperNumber.numeral,layout:o.bumperNumber.layout||(b.bumperNumber&&b.bumperNumber.layout)}:void 0,` +
  // o.net: merged into the look's net (the drawn mesh over the hopper, e.g. its colour); o.hopper: merged into the base hopper (its net merged too), e.g. a taller roof and more capacity; o.hullTop: raise the named hull boxes' tops
  `...(o.hopper?{hopper:{...b.hopper,...o.hopper,net:o.hopper.net&&b.hopper.net?{...b.hopper.net,...o.hopper.net}:b.hopper.net}}:{}),` +
  `shooter:SH,...(RZ?{joints:b.joints.map(j=>j&&[].concat(RZ.joint).includes(j.name)?{...j,joint:{...j.joint,origin:[j.joint.origin[0],j.joint.origin[1]+RZ.dy,j.joint.origin[2]]}}:j)}:{}),` +
  `...(o.hullTop?{hull:b.hull.map(h=>o.hullTop.names.includes(h.name)?{...h,centre:[h.centre[0],(h.centre[1]-h.half[1]+o.hullTop.top)/2,h.centre[2]],half:[h.half[0],(o.hullTop.top-(h.centre[1]-h.half[1]))/2,h.half[2]]}:h)}:{}),...(o.spec||{})})` +
  `}catch(x){(globalThis.__nixMods=globalThis.__nixMods||{chunks:{},models:{},errors:[]}).errors.push("robot "+o.number+": "+String(x&&x.message||x));try{console.warn("[nix] robot "+o.number+" failed to build:",x)}catch(y){}}});` : '';
const wrapTry = x => 'try{' + x.replace(/^;/, '') + '}catch(e){(globalThis.__nixMods=globalThis.__nixMods||{chunks:{},models:{},errors:[]}).errors.push(String(e&&e.message||e));try{console.warn("[nix] a custom robot failed to build:",e)}catch(x){}}';
// the robots are pushed right after the skins/identity normalisation passes; the tail ends in ';' (old builds) or ',' (newer builds, more passes follow)
const inject = ('globalThis.__nixRoster=en;' + wrapTry(custom) + ';' + wrapTry(custom484) + ';' + (process.env.NO293 ? '' : wrapTry(custom293) + ';') + wrapTry(custom7166) + ';' + customFim).replace(/\ben\.(push|find)\(/g, ARR + '.$1(').replace('__nixRoster=en;', '__nixRoster=' + ARR + ';');
patch(tail, tail.endsWith(';') ? tail + inject : tail + '(()=>{' + inject + '})(),', 'custom robots 10989, 484, 293 and 7166');
fs.writeFileSync(path.join(OUT, ROSTER), s);
// the spec panel (chunk 0rqolpxmcn8e6.js): shoot-on-move is derived from the AI brain; show the robot's own number for 10989
{ const pn = chunkWith('moving:"generic"===e.brain.kind&&void 0!==e.brain.shownOnMove', 'spec panel'); let t = fs.readFileSync(path.join(SRCDIR, pn), 'utf8'); const find = 'moving:"generic"===e.brain.kind&&void 0!==e.brain.shownOnMove', n = t.split(find).length - 1; if (n !== 1) throw new Error('panel patch: expected 1 match, found ' + n);
  t = t.replace(find, () => 'moving:e.number===10989?' + (spec.shootOnMovePct / 100) + ':"generic"===e.brain.kind&&void 0!==e.brain.shownOnMove'); fs.writeFileSync(path.join(OUT, pn), t); console.log('patched: spec panel shoot-on-move (' + pn + ')'); }
// the robot builder (chunk 2ljj0tdpkjpca.js, module 71568): inject mods/nix-render.js and wrap the builder's return value
const BHDR = /e\.s\(\["k",0,function\(e,(\w+),(\w+)\)\{let \w+=new Map\(\1\.parts/;
{ const bn = (() => { const hit = FILES.filter(f => BHDR.test(fs.readFileSync(path.join(SRCDIR, f), 'utf8'))); if (hit.length !== 1) throw new Error('chunk for robot builder: expected 1 file, found ' + hit.length); return hit[0]; })(); let t = fs.readFileSync(path.join(SRCDIR, bn), 'utf8'); const inj = fs.readFileSync(path.join(__dirname, '..', 'mods', 'nix-render.js'), 'utf8') + String.fromCharCode(10) + fs.readFileSync(path.join(__dirname, '..', 'mods', 'bruiser-render.js'), 'utf8') + String.fromCharCode(10) + fs.readFileSync(path.join(__dirname, '..', 'mods', 'spike-render.js'), 'utf8') + String.fromCharCode(10) + fs.readFileSync(path.join(__dirname, '..', 'mods', 'thunder-render.js'), 'utf8') + String.fromCharCode(10) + fs.readFileSync(path.join(__dirname, '..', 'mods', 'stryke-render.js'), 'utf8');
  const rep = (find, to, what) => { const n = t.split(find).length - 1; if (n !== 1) throw new Error(`builder patch "${what}": expected 1 match, found ${n}`); t = t.replace(find, () => to); console.log('patched:', what); };
  const hdr = BHDR.exec(t), HD = hdr[0], RB = hdr[1], RC = hdr[2]; rep(HD, inj + '\n' + HD, 'inject renderer');
  { const m = /let (\w+)=new Map;return\{root:(\w+),parts:(\w+),/.exec(t); if (!m) throw new Error('builder return not found'); rep(m[0], 'let ' + m[1] + '=new Map;return __nixPost({root:' + m[2] + ',parts:' + m[3] + ',', 'wrap builder return (open)'); }
  { const m = /(\w+\?\.traverse\(e=>e\.isMesh&&e\.geometry\.dispose\(\)\))\}\}\},"z"/.exec(t); if (!m) throw new Error('builder close not found'); rep(m[0], m[1] + '}},' + RB + ',' + RC + ')},"z"', 'wrap builder return (close)'); }
  fs.writeFileSync(path.join(OUT, bn), t); }

// distance rules for 10989: accuracy falls off linearly from range.fromM to range.maxM (extra random turn wobble + occasional dropped trigger), and beyond maxM the shooter cannot fire
function nixRange(t) {
  const R = spec.range || { fromM: 3, maxM: 4, hubX: 4.24 };
  const helper = 'globalThis.__nixShot=function(e,k){if(e&&(e.team===484||e.team===293||e.team===7166' + FIM.map(o => '||e.team===' + o.number).join('') + '))globalThis.__nixActive=true;if(!e||e.team!==10989)return 0;globalThis.__nixActive=true;var hx=(e.alliance=="blue"?-1:1)*' + R.hubX + ',d=Math.hypot(e.pos[0]-hx,e.pos[2]);globalThis.__nixDist=d;var u=Math.min(1,Math.max(0,(d-' + R.fromM + ')/(' + R.maxM + '-' + R.fromM + ')));return u};';
  const f1 = 'turn:s,intake:m,score:w,', f2 = '{input:{x:n,y:a,';
  const IA = /\{input:\{x:(\w+),y:(\w+),turn:(\w+),intake:(\w+),score:(\w+),/g, hits = t.match(IA) || []; if (hits.length !== 1) throw new Error('range patch: input anchor found ' + hits.length + ' times');   // every variable name here changes between builds, so match by shape
  t = t.replace(IA, (m0, vx, vy, vt, vi, v) => '{input:{x:' + vx + ',y:' + vy + ',turn:' + vt + ',intake:' + vi + ',score:' + v + '&&!(performance.now()%600/600>1-.6*(globalThis.__nixShot||(' + helper.replace(/;$/, '') + '))(e,"u")),');   // defined inline so the edit stays inside the module
  return t;
}

// Team 10989's shot power stops growing at range.maxM: its brain is 2910's program, whose shot rpm is a table of distance to the hub. Past maxM the rpm stays at the maxM value, so far shots fall short.
{ const bc = chunkWith('setShotConditions(t,e){this.flywheel.desiredRpm=t,this.hood.desired=e}', 'superstructure'); let t = fs.readFileSync(path.join(SRCDIR, bc), 'utf8'); const R = spec.range || { maxM: 4 };
  const a1 = 'this.hub=i.R[e]}', a2 = 'setShotConditions(t,e){this.flywheel.desiredRpm=t,'; if (t.split(a1).length !== 2 || t.split(a2).length !== 2) throw new Error('power cap: anchors not unique');
  t = t.replace(a1, () => 'this.hub=i.R[e],this.nixCap=t.number===10989}').replace(a2, () => 'setShotConditions(t,e){if(this.nixCap){let c=u(' + R.maxM + ')*(1+i.b/100);t>c&&(t=c)}this.flywheel.desiredRpm=t,');
  fs.writeFileSync(path.join(OUT, bc), t); console.log('patched: shot power cap at ' + R.maxM + ' m (' + bc + ')'); }
// the player-input chunk: per-team 'shooting limits' (speed and turn percent while the shoot key is held). Team 10989 defaults to the code's kShootDriveScale.
{ const SL = /function (\w+)\(e\)\{return (\w+)\(\)\[String\(e\)\]\?\?(\w+)\}/, ibs = FILES.filter(f => SL.test(fs.readFileSync(path.join(SRCDIR, f), 'utf8'))); if (ibs.length !== 1) throw new Error('shooting limit chunk: expected 1, found ' + ibs.length); const ib = ibs[0];  const SM = SL.exec(fs.readFileSync(path.join(SRCDIR, ib), 'utf8')), FN = SM[1], GN = SM[2], DN = SM[3]; let t = fs.readFileSync(path.join(SRCDIR, ib), 'utf8'); const find = SM[0], n = t.split(find).length - 1; if (n !== 1) throw new Error('shoot-limit patch: expected 1 match, found ' + n);
  t = t.replace(find, () => 'function ' + FN + '(e){return ' + GN + '()[String(e)]??(e===10989?{speed:' + spec.shootLimit.speed + ',turn:' + spec.shootLimit.turn + '}:' + DN + ')}'); t = nixRange(t); fs.writeFileSync(path.join(OUT, ib), t); console.log('patched: shooting limit for 10989 (' + ib + ')'); }
console.log('wrote', path.join(OUT, ROSTER), (s.length / 1e6).toFixed(2), 'MB');

// ---- vanity bumpers: add 10989 (Phoenix), 484 (Bruiser) and 293 (SPIKE) to the vanity bumper table ----
{ const vb = chunkWith('118:{cloth:"#f2f2ee"', 'vanity bumpers'); let t = fs.readFileSync(path.join(SRCDIR, vb), 'utf8');
  const find = '118:{cloth:"#f2f2ee",ink:"#b89a4c"},';
  if (t.split(find).length !== 2) throw new Error('vanity bumpers patch: expected 1 match, found ' + (t.split(find).length - 1));
  t = t.replace(find, () => find + '10989:{cloth:"#151515"},484:{cloth:"#2563eb"},293:{cloth:"#1e4ec8"},7166:{cloth:"' + (spec7166.vanityCloth || '#d7141a') + '"},' + FIM.filter(o => o.vanityCloth).map(o => o.number + ':{cloth:"' + o.vanityCloth + '"},').join(''));
  fs.writeFileSync(path.join(OUT, vb), t); console.log('patched: vanity bumpers for 10989, 484 and 293 (' + vb + ')'); }

// ---- bots in singleplayer ----
// The match config for a solo match has one robot. The page (tools/ext-bots.js) adds `nixBots` [{team, alliance, start}] to the worker's prepare/create
// messages and `nixBotIn` {robotId: input} to its input messages; these patches add those robots to the match and feed their inputs to the engine.
// Every anchor is matched by SHAPE (a regex that captures the game's minified names), so a game update that renames variables does not break them.
{
  const findChunk = (re, what) => { const hit = FILES.filter(f => re.test(fs.readFileSync(path.join(SRCDIR, f), 'utf8'))); if (hit.length !== 1) throw new Error(`bots: chunk for "${what}": expected 1 file, found ${hit.length}`); return hit[0]; };
  // physics worker: tz(create message, team) picks the engine; step loop; input message
  const TZ = /(async )?function (\w+)\(t,e\)\{return"wasm"===t\.engine\?\(0,(\w+)\.(\w+)\)\(t,e\):\(0,(\w+)\.(\w+)\)\(t,e\)\}/;
  const STEP = /else (\w+)\.log&&(\w+)\.set\(\1\.robot,\1\.log\.step\((\w+)\)\),(\w+)\.step\(\2\),(\w+)\(\1,\4\)/;
  const INPUT = /case"input":(\w+)=(\w+)\.input,/;
  const KEY = /!0===t\.troll,t\.engine\?\?null((?:,!0===t\.ice)?)\]\)/;
  const STORE = /let (\w+)=\{view:null,prev:\[\],(?:(?!\};).)*?halves:new Map\};/;
  let WK = null, ST = null;
  try { WK = findChunk(TZ, 'physics worker'); } catch (e) { console.log('patched: skipping bots (' + e.message + ')'); }
  try { ST = findChunk(KEY, 'game store'); } catch (e) { console.log('patched: skipping bots (' + e.message + ')'); }
  if (!WK || !ST) { console.log('patched: bots block skipped'); } else {
    const fix = (name, list) => {
      let t = fs.readFileSync(path.join(SRCDIR, name), 'utf8');
      for (const [re, repl, what] of list) {
        const all = t.match(new RegExp(re.source, 'g')) || []; if (all.length !== 1) throw new Error(`bots patch "${what}": expected 1 match, found ${all.length}`);
        t = t.replace(re, repl); console.log('patched:', what);
      }
      fs.writeFileSync(path.join(OUT, name), t);
    };
    const teamAlias = (/\(0,(\w+)\.teamByNumber\)\(\w+\.team\)/.exec(fs.readFileSync(path.join(SRCDIR, WK), 'utf8')) || [])[1];
    if (!teamAlias) throw new Error('bots: the worker\'s roster alias (teamByNumber) was not found');
    fix(WK, [
      [TZ, (m, as, fn, a1, b1, a2, b2) => `${as || ''}function ${fn}(t,e){if(t.nixBots&&t.nixBots.length){let b=[];for(let x of t.nixBots)try{b.push({...x,team:(0,${teamAlias}.teamByNumber)(x.team)})}catch(z){}t={...t,nixBots:b}}return"wasm"===t.engine?(0,${a1}.${b1})(t,e):(0,${a2}.${b2})(t,e)}`, 'bots: resolve bot teams in the worker'],
      [INPUT, (m, a, h) => `case"input":${a}=${h}.input,globalThis.__nixBotIn=${h}.nixBotIn||null,`, 'bots: take the bots\' inputs from the page'],
      [STEP, (m, i, tn, n, h, tx) => `else ${i}.log&&${tn}.set(${i}.robot,${i}.log.step(${n})),(()=>{let b=globalThis.__nixBotIn;if(b)for(let k in b)${tn}.set(+k,b[k])})(),${h}.step(${tn}),${tx}(${i},${h})`, 'bots: feed their inputs to each step']]);
    fix(ST, [
      [KEY, (m, ice) => `!0===t.troll,t.engine??null${ice},t.nixBots??null])`, 'bots: part of the prepared-match key'],
      [STORE, (m, v) => m + `globalThis.__nixGame=${v};`, 'bots: expose the game store']]);
  }
}

// ---- bots: add them to the match ----
// This build builds the singleplayer robots array inside the wasm engine factory (module 57960, in the wasm-loader
// chunks the worker importScripts) — iV(t,e) / the inline {robots:[{id:0,team:e,...}]} — not in the page message. Append
// the bots to that array. t.nixBots has already been resolved to team objects by the worker's tz() patch above. There are
// a few engine builds (simd / nosimd); patch every chunk that contains the builder.
{
  const ADD = ',...(t.nixBots||[]).map((b,k)=>({id:k+1,team:b.team,alliance:b.alliance,start:b.start,preload:8,local:!1}))';
  const A = 'robots:[{id:0,team:e,alliance:t.alliance,start:t.start,preload:8,local:!0,...t.practice?{practice:t.practice}:{},...t.troll&&!t.freeplay&&!t.builderAuto&&e.troll?{troll:e.troll}:{}}]';
  const B = 'robots:[{id:0,team:e,alliance:t.alliance,start:t.start,preload:8,local:!0,...i?{troll:!0}:{},...t.practice?{practice:t.practice}:{}}]';
  let patched = 0;
  for (const f of FILES) {
    let t = fs.readFileSync(path.join(SRCDIR, f), 'utf8'); const orig = t;
    for (const full of [A, B]) if (t.includes(full)) t = t.replace(full, () => full.slice(0, -1) + ADD + ']');
    if (t !== orig) { fs.writeFileSync(path.join(OUT, f), t); patched++; console.log('patched: bots in the engine factory (' + f + ')'); }
  }
  if (!patched) console.log('patched: bots in engine factory not found (skipped)');
}

// ---- bots: the game's own legal-start-pose rules ----
// The game's starting-spot picker clamps a pose so the robot's bumper footprint (size and heading), the walls, the hub, the trench posts,
// the bump and (through the trench-clearance check) the robot's height are respected. Expose that function so the bot picker can use the
// very same rules: globalThis.__nixFit = { clamp(alliance, spec, pose), box(spec, headingDeg) }.
{
  const SHAPE = /(\w+)\.s\(\["(\w+)",0,(\w+),"(\w+)",0,function\((\w+),(\w+),(\w+)\)\{return (\w+)\(\6,\7,\(0,(\w+)\.u\)\(\7,\5,\6\)\)\},"(\w+)",0,(\w+),"(\w+)",0,(\w+),"(\w+)",0,/;
  let fitChunk = null;
  for (const f of FILES) { const src = fs.readFileSync(path.join(SRCDIR, f), 'utf8'); if (SHAPE.test(src) && src.includes('trenchCut')) { fitChunk = f; break; } }
  if (!fitChunk) console.log('patched: skipping start-pose helpers (shape not found)');
  else {
    const file = fs.existsSync(path.join(OUT, fitChunk)) ? path.join(OUT, fitChunk) : path.join(SRCDIR, fitChunk);
    let t = fs.readFileSync(file, 'utf8'); const m = SHAPE.exec(t);
    t = t.replace(m[0], () => 'globalThis.__nixFit={clamp:' + m[11] + ',box:' + m[13] + '};' + m[0]);
    fs.writeFileSync(path.join(OUT, fitChunk), t); console.log('patched: expose the start-pose clamp (' + fitChunk + ')');
  }
}

// ---- graphics overhaul (docs/GRAPHICS-PLAN.md, phase 0/1) ----
// The game keeps the leftovers of a compiled-out cinematic renderer (warm low sun, shadow camera fitted to the field,
// a stripped sky material). These edits switch that path on behind globalThis.__nixGfx (tools/ext-gfx.js) and give the
// stripped sky material a gradient + sun shader. Everything is read through __nixGfx with the game's values as fallbacks,
// so with Graphics off the scene is exactly the vanilla one. Render-only: no physics, no worker.
{
  const gf = chunkWith('cinematic:!1,dark:', 'match scene');
  let t = fs.readFileSync(path.join(SRCDIR, gf), 'utf8');
  const rep = (find, to, what) => {
    const n = t.split(find).length - 1;
    if (n === 1) { t = t.replace(find, () => to); console.log('patched:', what); return; }
    // the game renamed minified names: match the anchor's shape and carry the new names into the replacement
    const sh = n === 0 ? require('./shape-rep').replaceShape(t, find, to) : null;
    if (sh) { t = sh; console.log('patched:', what, '(by shape)'); return; }
    console.log('patched: ' + what + ' skipped (found ' + n + ')');
  };
  // the same, found by shape: minified names in these anchors change between game builds (rc -> rf, n2 -> n5 in build 11d2d6aa)
  const repRe = (re, to, what) => { const hits = t.match(new RegExp(re.source, 'g')) || []; if (hits.length !== 1) { console.log('patched: ' + what + ' skipped (found ' + hits.length + ')'); return; } t = t.replace(re, (...m) => to(...m)); console.log('patched:', what); };
  const G = '(globalThis.__nixGfx||{})';
  const SKY_FRAG = ['uniform vec3 top;uniform vec3 horizon;uniform vec3 sunColor;uniform vec3 sunDir;uniform float glow;varying vec3 vDir;',
    'void main(){',
    '  vec3 d=normalize(vDir);',
    '  float k=smoothstep(0.0,0.45,max(d.y,0.0));',
    '  vec3 c=mix(horizon,top,k);',
    '  float s=max(dot(d,normalize(sunDir)),0.0);',
    '  c+=sunColor*(pow(s,1200.0)*3.0+pow(s,16.0)*glow*0.6);',
    '  c=mix(c,horizon*1.06,pow(1.0-abs(d.y),7.0)*0.45);',
    '  gl_FragColor=vec4(c,1.0);',
    '  #include <colorspace_fragment>',
    '}'].join('\n');
  // 1. the cinematic switch itself (was hard-coded false)
  rep('cinematic:!1,dark:', `cinematic:!!${G}.on,dark:`, 'cinematic switch');
  rep('o=(0,u.useMemo)(()=>(0,n1.S)(a,n1.D),[a]),s=(0,u.useMemo)(()=>(0,n1.S)(a,n1.H),[a])',
    `o=(0,u.useMemo)(()=>{let g=${G};return(0,n1.S)(g.on&&g.azimuth!=null?g.azimuth:a,g.on?(g.sunElevRad==null?(g.sunElevDeg==null?n1.D:g.sunElevDeg*Math.PI/180):g.sunElevRad):n1.D)},[a,${G}.rev]),s=(0,u.useMemo)(()=>{let g=${G};return(0,n1.S)(g.on&&g.azimuth!=null?g.azimuth:a,g.on?(g.shadowElevRad==null?(g.shadowElevDeg==null?n1.H:g.shadowElevDeg*Math.PI/180):g.shadowElevRad):n1.H)},[a,${G}.rev])`,
    'sun directions');
  // 3. shadow light: use the game's own cinematic branch, which fits the shadow camera to the field
  rep('if(e)if(1){let t;', `if(e)if(!${G}.on){let t;`, 'shadow camera fitted to the field');
  // 4. tone mapping and exposure
  rep('t.toneMapping=y.x8,t.toneMappingExposure=1', `let g=${G};t.toneMapping=g.on&&g.toneMapping!=null?g.toneMapping:y.x8,t.toneMappingExposure=g.on&&g.exposure!=null?g.exposure:1;globalThis.__nixGfxPostApply&&globalThis.__nixGfxPostApply(y,t)`, 'tone mapping, exposure and post-processing');
  // 5. the stripped sky material (an empty ShaderMaterial) becomes a gradient + sun disc; its uniforms update every frame
  rep('let o=(0,u.useMemo)(()=>new y.Zg,[]);return(0,u.useEffect)(()=>()=>{a.dispose(),o.dispose()',
    `let o=(0,u.useMemo)(()=>{globalThis.__nixGfxScene=1;let g=${G};return new y.Zg({side:y.tw,depthWrite:!1,fog:!1,uniforms:{top:{value:new y.Es(g.skyTop||"#2f5d99")},horizon:{value:new y.Es(g.skyHorizon||"#ffc48a")},sunColor:{value:new y.Es(g.sunColor||"#ffb066")},sunDir:{value:new y.cE(1,.07,0)},glow:{value:g.skyGlow==null?.8:g.skyGlow}},vertexShader:"varying vec3 vDir;void main(){vDir=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}",fragmentShader:${JSON.stringify(SKY_FRAG)}})},[]);return(0,u.useEffect)(()=>()=>{a.dispose(),o.dispose()`,
    'sky shader');
  rep('(0,s.f)(t=>{e&&(n0.sunDir.value.copy(n),n0.time.value=t.clock.elapsedTime)})',
    `(0,s.f)(t=>{e&&(n0.sunDir.value.copy(n),n0.time.value=t.clock.elapsedTime);let g=${G};if(o&&o.uniforms&&g.on){o.uniforms.sunDir.value.copy(n);o.uniforms.top.value.set(g.skyTop||"#2f5d99");o.uniforms.horizon.value.set(g.skyHorizon||"#ffc48a");o.uniforms.sunColor.value.set(g.sunColor||"#ffb066");o.uniforms.glow.value=g.skyGlow==null?.8:g.skyGlow}})`,
    'sky uniforms');
  // 6. lights, fog and background follow the settings (vanilla values when a setting is absent; dark mode still wins)
  rep('(0,i.jsx)("hemisphereLight",{color:re,groundColor:rt,intensity:r?.008:.75})',
    `(0,i.jsx)("hemisphereLight",{color:(${G}.on&&${G}.hemiSky)||re,groundColor:(${G}.on&&${G}.hemiGround)||rt,intensity:r?.008:(${G}.on?(${G}.hemiInt??.75):.75)})`, 'hemisphere light');
  rep('(0,i.jsx)("ambientLight",{intensity:.45*!r})', `(0,i.jsx)("ambientLight",{intensity:(${G}.on?(${G}.ambient??.45):.45)*!r})`, 'ambient light');
  rep('color:n9,intensity:r?.02:2.1', `color:(${G}.on&&${G}.sunColor)||n9,intensity:r?.02:(${G}.on?(${G}.sunIntensity??2.1):2.1)`, 'sun light');
  rep('(0,i.jsx)("fog",{attach:"fog",args:[r?ri:n8,26,85]})',
    `(0,i.jsx)("fog",{attach:"fog",args:[r?ri:((${G}.on&&${G}.fogColor)||n8),${G}.on?(${G}.fogNear??26):26,${G}.on?(${G}.fogFar??85):85]})`, 'fog');
  rep('(0,i.jsx)("color",{attach:"background",args:[r?ri:n6]})', `(0,i.jsx)("color",{attach:"background",args:[r?ri:((${G}.on&&${G}.skyTop)||n6)]})`, 'background');
  // 7. ground material and environment intensity
  rep('color:n1.i,roughness:n1.b,metalness:0,envMap:r,envMapIntensity:n1.L',
    `color:(${G}.on&&${G}.groundColor)||n1.i,roughness:${G}.on?(${G}.groundRough??n1.b):n1.b,metalness:0,envMap:r,envMapIntensity:${G}.on?(${G}.envIntensity??n1.L):n1.L`, 'ground material');
  rep('.3*!r', `(${G}.on?(${G}.sceneEnv??.6):.3)*!r`, 'environment intensity');
  // 8. phase 2: the environment maps come from our sky (tools/ext-gfx.js) instead of the game's studio scenes.
  //    The game builds two maps once per renderer: `reflection` (everything except metals) and `metal`; metals take `shine` from material userData.
  const REACT = (/\(0,(\w+)\.useMemo\)\(/.exec(t) || [])[1]; if (!REACT) throw new Error('react alias not found');   // the game's name for React changes between builds
  rep('function rc(){let e=(0,l.f)(e=>e.get),',
    'function rc(){let __fx=(0,' + REACT + '.useReducer)(x=>x+1,0)[1];(0,' + REACT + '.useEffect)(()=>{let h=()=>__fx();addEventListener("nix-gfx",h);return()=>removeEventListener("nix-gfx",h)},[]);let e=(0,l.f)(e=>e.get),',
    'live updates: re-render the scene when a setting changes');
  rep('if(ro&&ro.renderer===e)return ro;let t=new nZ.f,n=new nY.c(e),r=n.fromScene(t,.04).texture,i=(0,n3.f)(n).texture;n.dispose();let a=new nY.P(32,{type:y.HN});new y.pg(.1,100,a).update(e,t);let o=nK.fromCubeRenderTarget(e,a).then(e=>e.sh).finally(()=>{a.dispose(),t.dispose()});return ro={renderer:e,reflection:r,metal:i,probe:o}',
    'let K=globalThis.__nixGfxEnvKey?globalThis.__nixGfxEnvKey():"off";if(ro&&ro.renderer===e&&ro.key===K)return ro;let P=ro,t=new nZ.f,n=new nY.c(e),X=K!=="off",S1=X?globalThis.__nixGfxSky(y,2.2):null,S2=X?globalThis.__nixGfxSky(y,9):null,r=n.fromScene(X?S1:t,.04).texture,i=X?n.fromScene(S2,.03).texture:(0,n3.f)(n).texture;n.dispose();let a=new nY.P(32,{type:y.HN});new y.pg(.1,100,a).update(e,X?S1:t);let o=nK.fromCubeRenderTarget(e,a).then(e=>e.sh).finally(()=>{a.dispose(),t.dispose(),S1&&S1.userData.nixDispose(),S2&&S2.userData.nixDispose()});return P&&P.renderer===e&&setTimeout(()=>{try{P.reflection.dispose(),P.metal.dispose()}catch(z){}},800),ro={renderer:e,reflection:r,metal:i,probe:o,key:K}',
    'sky environment maps');
  rep('let o=!0;return(c?c.probe:i.probe).then(', 'let o=!0;return i.fx||(i.fx=!0,typeof __fx=="function"&&__fx()),(c?c.probe:i.probe).then(', 'refresh the ground once the environment exists');   // typeof: never a ReferenceError if the live-updates edit was skipped
  rep('n.intensity=r?0:c?n1.q:.3', `n.intensity=r?0:c?n1.q:(${G}.on?(${G}.probe??.5):.3)`, 'light probe intensity');
  repRe(/\(\)=>\{o=!1,\(0,([\w$]{1,3})\.m\)\(null,null,0\)\}\},\[(\w+(?:,\w+)*)\]\);/, (m0, M, D) => '()=>{o=!1,(0,' + M + '.m)(null,null,0)}},[' + D + ',' + G + '.rev]);', 'rebuild lighting when settings change');
  rep('plainEnv:c?.reflection.texture??null', `plainEnv:c?.reflection.texture??(${G}.on&&ro?ro.reflection:null)`, 'ground reflects the sky');
  fs.writeFileSync(path.join(OUT, gf), t);
}
