// FRS Mods – Robot sound engine (page-side, bundled into guard.js)
// Positional audio: drive whine, flywheel, intake rollers, gearboxes, belts,
// shot pops, bumper hits, ball bounce, plus match cues (start, teleop, endgame,
// hub power-up, tower climb, win/lose) and the Kraken screech Easter egg.
// Sounds are served from the extension's sounds/ directory (web_accessible_resources).
// Credits: CC0 from freesound.org (see tools/sounds/CREDITS.md). Team recordings from
// TylerHandel/rebuilt-sim-2026 used with awareness of origin. Event cues without a
// recording are synthesized by tools/gen-sounds.js.
//
// Data source (the real game store, exposed as window.__nixGame by tools/mod-build.js):
//   game.view.robots[i] = { id, team, alliance, pos:[x,y,z], vel:[x,y,z], quat:[x,y,z,w],
//                           state:string, hopperFuel, hopperCapacity, local }
//   game.view.phase  ('pre'|'countdown'|'auto'|'gap'|'transition'|'shift1'..'shift4'|'endgame'|'settle'|'done'|'post')
//   game.view.score  { blue:{total,...}, red:{...} }
//   game.view.hubs   { blue:{active,...}, red:{...} }
//   game.localId
//
// Architecture:
//  - bridge.js stamps data-nix-ext-id on <html> so we can build chrome-extension:// URLs here.
//  - AudioContext created on first user gesture (browser autoplay policy).
//  - One looping AudioBufferSourceNode per mechanism voice, re-used and re-tuned each frame.
//  - Positional: HRTF PannerNode per voice; the listener rides the local robot.
//  - Frame ticker: our own requestAnimationFrame loop (reads the store each frame).
//
(function () {
  'use strict';

  // ── wait for game + extension ID ──────────────────────────────────────────
  function extBase() {
    const id = document.documentElement.getAttribute('data-nix-ext-id');
    return id ? 'chrome-extension://' + id + '/sounds/' : null;
  }

  function getGame() {
    return window.__nixGame || null;
  }

  // ── config ────────────────────────────────────────────────────────────────
  const MASTER = 1.0;   // overall volume multiplier

  // Sounds bundled in extension/sounds/
  // WAV for seamless loops (no MP3 encoding silence), MP3 for one-shots
  const SND = {
    // ── looping mechanism sounds ──
    drive:    { file: 'drive.wav',     loop: true  },   // swerve motor whine (pitch ∝ speed)
    flywheel: { file: 'flywheel.mp3',  loop: true  },   // shooter flywheel spool
    motor:    { file: 'motor.wav',     loop: true  },   // intake/indexer rollers
    gears:    { file: 'gears.wav',     loop: true  },   // gearboxes
    belt:     { file: 'belt.wav',      loop: true  },   // belts
    // ── one-shot sounds ──
    'shot-1': { file: 'shot-1.mp3',   loop: false },
    'shot-2': { file: 'shot-2.mp3',   loop: false },
    'shot-3': { file: 'shot-3.mp3',   loop: false },
    bump:     { file: 'bump.mp3',     loop: false },
    bounce:   { file: 'bounce.mp3',   loop: false },
    // ── match cues ──
    'match-start':   { file: 'match-start.mp3',   loop: false },
    'teleop-start':  { file: 'teleop-start.mp3',  loop: false },
    endgame:         { file: 'endgame.mp3',        loop: false },
    'hub-on':        { file: 'hub-on.wav',         loop: false },   // a hub powers up (synthesized)
    climb:           { file: 'climb.wav',          loop: false },   // tower climb (synthesized)
    win:             { file: 'win.wav',            loop: false },   // match won (synthesized)
    lose:            { file: 'lose.wav',           loop: false },   // match lost (synthesized)
    // ── Easter eggs ──
    kraken:   { file: 'kraken.wav',   loop: false },   // Kraken X60 high-pitched motor screech
  };

  // ── global state ──────────────────────────────────────────────────────────
  let ctx = null;           // AudioContext
  let masterGain = null;    // GainNode at the end of the chain
  const buffers = {};       // name → AudioBuffer (loaded)
  const loading = new Set();
  let base = null;          // extension sounds/ URL base

  // Per-robot voice state (index-aligned with view.robots)
  const voices = [];
  let prevPhase = null;     // last seen match phase
  let inited = false;       // skip the first frame's transitions
  let prevHub = { blue: false, red: false };
  let matchResolved = false;

  // ── small math helpers ────────────────────────────────────────────────────
  const TAU = Math.PI * 2;
  const yawOf = (q) => Math.atan2(2 * (q[3] * q[1] + q[0] * q[2]), 1 - 2 * (q[1] * q[1] + q[2] * q[2]));
  const wrap = (a) => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const hubPos = (alliance) => ({ x: alliance === 'blue' ? -4.25 : 4.25, y: 1.2, z: 0 });

  // ── AudioContext init (on first user gesture) ─────────────────────────────
  function ensureCtx() {
    if (ctx) return true;
    if (!base) return false;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      masterGain = ctx.createGain();
      masterGain.gain.value = MASTER;
      masterGain.connect(ctx.destination);
      // a small room: a short generated impulse on a send bus so every cue sits in a space
      try {
        const len = Math.round(ctx.sampleRate * 0.55), ir = ctx.createBuffer(2, len, ctx.sampleRate);
        for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
        const conv = ctx.createConvolver(); conv.buffer = ir;
        const wet = ctx.createGain(); wet.gain.value = 0.14;
        masterGain.connect(conv); conv.connect(wet); wet.connect(ctx.destination);
      } catch (e) {}
      return true;
    } catch (e) {
      return false;
    }
  }

  // ── load a sound buffer ───────────────────────────────────────────────────
  function load(name) {
    if (buffers[name] || loading.has(name)) return;
    // Local preview / tools/test-sound.js can supply base64 data inline
    // (window.__nixSoundData[file]); avoids the page's CSP blocking fetches.
    const data = window.__nixSoundData && window.__nixSoundData[SND[name].file];
    if (data && ctx) {
      loading.add(name);
      try {
        const bin = atob(data), arr = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        ctx.decodeAudioData(arr.buffer)
          .then(buf => { buffers[name] = buf; loading.delete(name); })
          .catch(() => loading.delete(name));
      } catch (e) { loading.delete(name); }
      return;
    }
    if (!base) return;
    loading.add(name);
    const url = base + SND[name].file;
    fetch(url)
      .then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status))
      .then(ab => ctx ? ctx.decodeAudioData(ab) : Promise.reject('no ctx'))
      .then(buf => { buffers[name] = buf; loading.delete(name); })
      .catch(() => loading.delete(name));
  }

  function loadAll() {
    for (const name of Object.keys(SND)) load(name);
  }

  // ── play a one-shot sound with optional 3D position ──────────────────────
  function playOnce(name, opts) {
    if (!ctx || !buffers[name]) return;
    opts = opts || {};
    const src = ctx.createBufferSource();
    src.buffer = buffers[name];
    src.playbackRate.value = opts.rate || 1;
    const g = ctx.createGain();
    g.gain.value = (opts.gain !== undefined ? opts.gain : 1) * MASTER;
    if (opts.pos) {
      const pan = ctx.createPanner();
      pan.panningModel = 'HRTF';
      pan.distanceModel = 'inverse';
      pan.refDistance = opts.near || 5;
      pan.maxDistance = 60;
      pan.rolloffFactor = 1.2;
      pan.positionX.value = opts.pos.x || 0;
      pan.positionY.value = opts.pos.y || 0;
      pan.positionZ.value = opts.pos.z || 0;
      src.connect(g); g.connect(pan); pan.connect(masterGain);
    } else {
      src.connect(g); g.connect(masterGain);
    }
    src.start();
  }

  // ── create/update a looping voice ─────────────────────────────────────────
  // voice = { src, g, pan } or null
  function loopVoice(voice, name, gain, rate, pos) {
    if (!ctx || !buffers[name]) return voice;
    const now = ctx.currentTime;
    if (!voice || !voice.src) {
      const src = ctx.createBufferSource();
      src.buffer = buffers[name];
      src.loop = true;
      src.playbackRate.value = clamp(rate, 0.05, 4);
      const g = ctx.createGain();
      g.gain.value = 0;
      let pan = null;
      if (pos) {
        pan = ctx.createPanner();
        pan.panningModel = 'HRTF';
        pan.distanceModel = 'inverse';
        pan.refDistance = 5;
        pan.maxDistance = 60;
        pan.rolloffFactor = 1.2;
        pan.positionX.value = pos.x || 0; pan.positionY.value = pos.y || 0; pan.positionZ.value = pos.z || 0;
        src.connect(g); g.connect(pan); pan.connect(masterGain);
      } else {
        src.connect(g); g.connect(masterGain);
      }
      src.start();
      voice = { src, g, pan };
    }
    voice.g.gain.setTargetAtTime(Math.max(0, gain) * MASTER, now, 0.05);
    voice.src.playbackRate.setTargetAtTime(clamp(rate, 0.05, 4), now, 0.05);
    if (voice.pan && pos) {
      voice.pan.positionX.setTargetAtTime(pos.x || 0, now, 0.04);
      voice.pan.positionY.setTargetAtTime(pos.y || 0, now, 0.04);
      voice.pan.positionZ.setTargetAtTime(pos.z || 0, now, 0.04);
    }
    return voice;
  }

  function silenceVoice(voice) {
    if (!voice || !ctx) return voice;
    voice.g.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
    return voice;
  }

  // ── move the listener onto the local robot (cockpit-style) ───────────────
  function updateListener(robot) {
    if (!ctx || !robot) return;
    const p = robot.pos || [0, 0, 0];
    const L = ctx.listener;
    if (!L) return;
    try {
      if (L.positionX) {
        L.positionX.value = p[0] || 0;
        L.positionY.value = p[1] || 0;
        L.positionZ.value = p[2] || 0;
      } else if (L.setPosition) {
        L.setPosition(p[0] || 0, p[1] || 0, p[2] || 0);
      }
    } catch (e) {}
  }

  // ── Kraken Easter egg ─────────────────────────────────────────────────────
  // Fires when any robot exceeds ~5 m/s AND hasn't screeched recently.
  const krakenCooldown = {};
  function maybeKraken(robotIndex, speed, now) {
    if (speed < 5.0) return;
    const last = krakenCooldown[robotIndex] || -99;
    if (now - last < 15) return;
    krakenCooldown[robotIndex] = now;
    if (Math.random() > 0.25) return;   // rare surprise (1 in 4)
    playOnce('kraken', { gain: 0.4, rate: 0.9 + 0.2 * Math.random() });
  }

  // ── per-frame update ──────────────────────────────────────────────────────
  function tick(game) {
    if (!ctx) return;
    if (ctx.state === 'suspended') { ctx.resume().catch(() => {}); return; }

    const view = game && game.view;
    if (!view || !view.robots) return;
    const robots = view.robots;
    const now = ctx.currentTime;

    // listener rides the local robot (fallback: the first robot)
    let listener = null;
    for (let i = 0; i < robots.length; i++) { if (robots[i].local) { listener = robots[i]; break; } }
    if (!listener && game.localId != null) listener = robots[game.localId] || null;
    if (!listener) listener = robots[0];
    updateListener(listener);

    // ── update each robot's sounds ─────────────────────────────────────────
    robots.forEach((robot, ri) => {
      let v = voices[ri];
      if (!v) {
        v = voices[ri] = {
          drive: null, flywheel: null, motor: null, gears: null, belt: null,
          lastShot: -99, lastHit: -99, lastBounce: -99, lastClimb: -99,
          shots: 0, prevHop: 0, prevVx: 0, prevVz: 0, prevYaw: null, t: now, started: false,
        };
      }

      const pos = robot.pos || [0, 0, 0];
      const vel = robot.vel || [0, 0, 0];
      const px = pos[0] || 0, py = pos[1] || 0, pz = pos[2] || 0;
      const vx = vel[0] || 0, vz = vel[2] || 0;
      const speed = Math.hypot(vx, vz);
      const wpos = { x: px, y: py, z: pz };

      // heading & turn rate (for the gearbox whine)
      const yaw = robot.quat ? yawOf(robot.quat) : 0;
      const dt = Math.max(1e-3, now - v.t);
      const yawRate = v.prevYaw == null ? 0 : clamp(wrap(yaw - v.prevYaw) / dt, -6, 6);
      v.prevYaw = yaw; v.t = now;

      const state = (robot.state || '').toUpperCase();
      const shooting = /SHOOT|SCOR|AIM|FIRING|FIRE/.test(state);
      const climbing = /CLIMB|HANG|TOWER|LIFT/.test(state);
      const hop = robot.hopperFuel || 0;
      const collecting = hop > v.prevHop;                 // hopper filling = intake working

      // ── drive motor whine – pitch & volume scale with ground speed ──────
      const driveGain = Math.min(1.4, speed * 0.55);
      const driveRate = 0.4 + speed * 0.18;
      v.drive = loopVoice(v.drive, 'drive', driveGain, driveRate, wpos);

      // Kraken screech Easter egg at high speed
      maybeKraken(ri, speed, now);

      // ── flywheel – spooling while the robot is in a firing state ────────
      const flywheelGain = shooting ? 0.9 : 0;
      const flywheelRate = 0.35 + (shooting ? 0.8 : 0);
      v.flywheel = loopVoice(v.flywheel, 'flywheel', flywheelGain, flywheelRate, wpos);

      // ── intake rollers & mechanisms (motor.wav) ─────────────────────────
      const intakeOn = collecting || /INTAKE|COLLECT|SCOOP|GRAB|PICK/.test(state);
      v.motor = loopVoice(v.motor, 'motor', intakeOn ? 0.7 : 0, intakeOn ? 1.0 : 0.6, wpos);

      // ── gearboxes (gears.wav – swerve modules, turret) ──────────────────
      const gearGain = Math.min(0.8, speed * 0.3 + Math.abs(yawRate) * 0.12 + (shooting ? 0.25 : 0));
      const gearRate = 0.5 + speed * 0.12 + Math.abs(yawRate) * 0.05;
      v.gears = loopVoice(v.gears, 'gears', gearGain, gearRate, wpos);

      // ── belt loops ───────────────────────────────────────────────────────
      const beltGain = Math.min(0.6, (speed > 0.1 ? 0.3 : 0) + (intakeOn ? 0.3 : 0) + (shooting ? 0.3 : 0));
      const beltRate = Math.max(0.4 + speed * 0.1, shooting ? 0.9 : 0);
      v.belt = loopVoice(v.belt, 'belt', beltGain, beltRate, wpos);

      // ── shot pops: each fuel that leaves the hopper is a shot ───────────
      if (v.started && hop < v.prevHop && now - v.lastShot > 0.04) {
        const n = Math.min(3, Math.max(1, Math.round(v.prevHop - hop)));
        for (let i = 0; i < n; i++) {
          const shotName = 'shot-' + (1 + Math.floor(Math.random() * 3));
          playOnce(shotName, { pos: wpos, gain: 0.55, rate: 0.9 + 0.18 * Math.random() });
        }
        v.lastShot = now;
      }

      // ── ball bounce: a clump of fuel clattering into the hopper ─────────
      if (v.started && hop - v.prevHop >= 2 && now - v.lastBounce > 0.4) {
        v.lastBounce = now;
        playOnce('bounce', { pos: wpos, gain: 0.35, rate: 0.9 + 0.2 * Math.random() });
      }

      // ── bumper hit (sudden velocity change) ─────────────────────────────
      const dv = Math.hypot(vx - v.prevVx, vz - v.prevVz);
      if (v.started && dv > 1.6 && now - v.lastHit > 0.3) {
        v.lastHit = now;
        playOnce('bump', { pos: wpos, gain: Math.min(1, dv / 4), rate: 0.85 + 0.3 * Math.random() });
      }

      // ── tower climb ────────────────────────────────────────────────────
      if (v.started && climbing && now - v.lastClimb > 2.5) {
        v.lastClimb = now;
        playOnce('climb', { pos: wpos, gain: 0.6 });
      }

      v.prevHop = hop; v.prevVx = vx; v.prevVz = vz; v.started = true;
    });

    // ── silence voices for robots that no longer exist ─────────────────────
    for (let ri = robots.length; ri < voices.length; ri++) {
      const v = voices[ri];
      if (!v) continue;
      for (const k of ['drive', 'flywheel', 'motor', 'gears', 'belt']) silenceVoice(v[k]);
      v.started = false;
    }

    // ── hub power-up cues (inactive → active) ─────────────────────────────
    const hubs = view.hubs || {};
    ['blue', 'red'].forEach((a) => {
      const on = !!(hubs[a] && hubs[a].active);
      if (inited && on && !prevHub[a]) playOnce('hub-on', { pos: hubPos(a), gain: 0.6 });
      prevHub[a] = on;
    });

    // ── match phase cues ───────────────────────────────────────────────────
    const phase = view.phase;
    if (inited && phase !== prevPhase) {
      if (phase === 'auto') playOnce('match-start', { gain: 0.7 });
      else if (phase === 'shift1' && prevPhase !== 'shift1') playOnce('teleop-start', { gain: 0.6 });
      else if (phase === 'endgame') playOnce('endgame', { gain: 0.6 });
      else if ((phase === 'settle' || phase === 'done' || phase === 'post') && !matchResolved) {
        matchResolved = true;
        const myA = listener ? listener.alliance : 'blue';
        const oppA = myA === 'blue' ? 'red' : 'blue';
        const mine = (view.score && view.score[myA] && view.score[myA].total) || 0;
        const theirs = (view.score && view.score[oppA] && view.score[oppA].total) || 0;
        playOnce(mine >= theirs ? 'win' : 'lose', { gain: 0.7 });
      }
      // a fresh match re-arms the result cue
      if (phase === 'pre' || phase === 'countdown') { matchResolved = false; prevHub = { blue: false, red: false }; }
    }
    prevPhase = phase;
    inited = true;
  }

  // ── small diagnostic (like __nixStatus / __nixMods.errors), used by tools/test-sound.js ──
  window.__nixSound = {
    state: () => ({
      ctx: ctx && ctx.state,
      base: !!base,
      loaded: Object.keys(buffers),
      voices: voices.filter(Boolean).length,
      phase: prevPhase,
      errors: ((window.__nixMods && window.__nixMods.errors) || []).filter(e => /^sound:/.test(e)),
    }),
    resume: () => { try { return ctx && ctx.resume(); } catch (e) { return null; } },
  };

  // ── RAF loop ──────────────────────────────────────────────────────────────
  let running = false;
  function startLoop() {
    if (running) return;
    running = true;
    function frame() {
      requestAnimationFrame(frame);
      if (!ctx) return;
      try { tick(getGame()); }
      catch (e) { try { (window.__nixMods.errors || []).push('sound: ' + String(e && e.message || e)); } catch (x) {} }
    }
    requestAnimationFrame(frame);
  }

  // ── bootstrap ─────────────────────────────────────────────────────────────
  function init() {
    // Real install: the extension's sounds/ dir. Local preview / tools/test-sound.js
    // can point this at an http(s) URL by setting window.__nixSoundBase first.
    base = (typeof window.__nixSoundBase === 'string' && window.__nixSoundBase) || extBase();
    if (!base) { setTimeout(init, 200); return; }   // ext ID not stamped yet

    // Create AudioContext on the first user interaction (browser autoplay policy)
    const startAudio = () => {
      if (ensureCtx()) {
        loadAll();
        startLoop();
        document.removeEventListener('click', startAudio, true);
        document.removeEventListener('keydown', startAudio, true);
      }
    };
    document.addEventListener('click', startAudio, true);
    document.addEventListener('keydown', startAudio, true);

    // Also try immediately in case a gesture already happened
    if (ensureCtx()) { loadAll(); startLoop(); }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();