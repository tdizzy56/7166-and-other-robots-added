'use strict';
// Synthesizes the FRS Mods event sounds that have no CC0 / team recording:
// hub-on, climb, win, lose. Pure Node (no packages), 44.1 kHz mono 16-bit PCM
// to match the other WAVs in this folder. Deterministic: same output every run.
//
//   node tools/gen-sounds.js
//
// The generated files are committed; this script only needs re-running when the
// sound design changes. See tools/sounds/CREDITS.md.
//
// Design notes (why these sound produced, not like beeps):
//  - FM bells (inharmonic partials) instead of stacked sines for the chimes.
//  - Filtered noise bursts + a rising saw servo for the climb ratchet.
//  - Detuned saws through a moving low-pass for the win/lose stingers.
//  - A small Schroeder reverb (comb + allpass) so every cue sits in a space.
const fs = require('fs');
const path = require('path');

const SR = 44100;                 // sample rate (matches drive.wav / motor.wav)
const OUT = path.join(__dirname, 'sounds');
const TAU = Math.PI * 2;

// ── WAV writer (mono, 16-bit PCM) ───────────────────────────────────────────
function writeWav(name, samples) {
  const n = samples.length;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 2, 28);
  buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    let s = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(s * 32767), 44 + i * 2);
  }
  fs.writeFileSync(path.join(OUT, name), buf);
  console.log('wrote', name, '(' + n + ' samples, ' + (n / SR).toFixed(2) + ' s)');
}

// ── deterministic noise ─────────────────────────────────────────────────────
let _seed = 0x2f6e2b1;
function rnd() { _seed ^= _seed << 13; _seed ^= _seed >>> 17; _seed ^= _seed << 5; return ((_seed >>> 0) / 4294967295) * 2 - 1; }

// ── helpers ─────────────────────────────────────────────────────────────────
const env = (t, a, d) => t < a ? t / a : Math.exp(-(t - a) / d);   // attack + exp decay
const sine = (t, f) => Math.sin(TAU * f * t);
const tri = (t, f) => 2 * Math.abs(2 * (t * f - Math.floor(t * f + 0.5))) - 1;
const saw = (t, f) => 2 * (t * f - Math.floor(t * f + 0.5));
const fm = (t, f, ratio, index) => Math.sin(TAU * f * t + index * Math.sin(TAU * f * ratio * t));

// one-pole low-pass with a per-sample cutoff (cutoff in Hz)
function lpMake(cut) { let z = 0; return (x, c) => { const a = 1 - Math.exp(-TAU * (c || cut) / SR); z += a * (x - z); return z; }; }

// mix a tone into a buffer at a start time
function addTone(buf, start, dur, fn) {
  const s0 = Math.round(start * SR), n = Math.round(dur * SR);
  for (let i = 0; i < n; i++) {
    const idx = s0 + i;
    if (idx >= buf.length) break;
    buf[idx] += fn(i / SR, i / n);
  }
}

// Schroeder reverb: 4 parallel combs + 2 series allpass. Cheap, deterministic.
function reverb(buf, mix) {
  mix = mix == null ? 0.28 : mix;
  const combs = [1116, 1188, 1277, 1356].map(d => ({ d, buf: new Float32Array(d), i: 0, fb: 0.78 }));
  const aps = [556, 441].map(d => ({ d, buf: new Float32Array(d), i: 0 }));
  const out = new Float32Array(buf.length);
  for (let n = 0; n < buf.length; n++) {
    const x = buf[n];
    let y = 0;
    for (const c of combs) { const o = c.buf[c.i]; c.buf[c.i] = x + o * c.fb; c.i = (c.i + 1) % c.d; y += o; }
    y *= 0.25;
    for (const a of aps) { const o = a.buf[a.i]; const nx = y + o * 0.5; a.buf[a.i] = nx; y = o - nx * 0.5; a.i = (a.i + 1) % a.d; }
    out[n] = x * (1 - mix) + y * mix;
  }
  return out;
}

// ── hub-on: a rising FM power-up chime with shimmer ─────────────────────────
function hubOn() {
  const dur = 1.3, buf = new Float32Array(Math.round(dur * SR));
  // two FM bells (C5 then G5), inharmonic index gives a metallic "energy" tone
  addTone(buf, 0.00, 0.7, (t) => {
    const e = env(t, 0.006, 0.30);
    return e * (fm(t, 523.25, 2.01, 3.2) + 0.4 * fm(t, 1046.5, 3.0, 1.5)) * 0.42;
  });
  addTone(buf, 0.30, 0.95, (t) => {
    const e = env(t, 0.006, 0.46);
    return e * (fm(t, 783.99, 2.0, 3.6) + 0.4 * fm(t, 1567.98, 3.0, 1.6)) * 0.5;
  });
  // rising airy shimmer (filtered noise sweeping up)
  const lp = lpMake(400);
  addTone(buf, 0.30, 0.7, (t, u) => { const c = 400 + 5000 * u; return lp(rnd(), c) * env(t, 0.05, 0.4) * 0.10; });
  // a low swell underneath
  addTone(buf, 0.30, 0.6, (t) => env(t, 0.03, 0.35) * sine(t, 392) * 0.10);
  return reverb(buf, 0.30);
}

// ── climb: a ratcheting servo whir rising in pitch, with a top clunk ────────
function climb() {
  const dur = 1.5, buf = new Float32Array(Math.round(dur * SR));
  const lp = lpMake(1200);
  // rising saw servo through a low-pass that opens as it climbs
  addTone(buf, 0, dur, (t, u) => {
    const f = 150 + 760 * u;                          // rising whine
    const e = env(t, 0.04, 1.2) * (0.8 + 0.2 * Math.sin(TAU * 3 * t));
    return lp(saw(t, f) * 0.6 + sine(t, f) * 0.4, 500 + 2600 * u) * e * 0.34;
  });
  // ratchet clicks: short filtered noise ticks that speed up (11 → 22 /s)
  const ticks = 26;
  for (let k = 0; k < ticks; k++) {
    const u = k / ticks, at = dur * 0.9 * u * (0.6 + 0.4 * u);
    addTone(buf, at, 0.03, (t) => env(t, 0.0015, 0.008) * lp(rnd(), 2600) * 0.5);
  }
  // a soft clunk at the top
  addTone(buf, dur - 0.20, 0.20, (t) => env(t, 0.003, 0.05) * (sine(t, 120) + 0.4 * lp(rnd(), 900)) * 0.5);
  return reverb(buf, 0.22);
}

// ── win: a bright triumphant arpeggio into a held major chord ───────────────
function win() {
  const dur = 2.0, buf = new Float32Array(Math.round(dur * SR));
  const lp = lpMake(3000);
  const notes = [523.25, 659.25, 783.99, 1046.5];   // C5 E5 G5 C6
  notes.forEach((f, k) => addTone(buf, k * 0.15, 0.55, (t) => {
    const e = env(t, 0.005, 0.32);
    // two detuned saws -> a fat, bright lead
    return lp(saw(t, f * 1.003) + saw(t, f * 0.997), 1800 + 4000 * (1 - t / 0.55)) * e * 0.22;
  }));
  // held C major swelling after the arpeggio (detuned saw pad)
  const chordT = 0.62;
  [523.25, 659.25, 783.99, 1046.5].forEach((f) => addTone(buf, chordT, dur - chordT, (t) => {
    const e = env(t, 0.06, 1.0);
    return lp(saw(t, f * 1.004) + saw(t, f * 0.996), 2400) * e * 0.10;
  }));
  // a cymbal-ish noise swell on the downbeat
  const lpn = lpMake(6000);
  addTone(buf, chordT, 0.5, (t) => lpn(rnd(), 6000) * env(t, 0.01, 0.22) * 0.12);
  return reverb(buf, 0.26);
}

// ── lose: a mellow descending minor line, closing down ──────────────────────
function lose() {
  const dur = 1.8, buf = new Float32Array(Math.round(dur * SR));
  const notes = [440.0, 349.23, 293.66];            // A4 F4 D4
  const lp = lpMake(2200);
  notes.forEach((f, k) => addTone(buf, k * 0.44, 0.7, (t) => {
    const vib = 1 + 0.006 * sine(t, 5);            // gentle vibrato
    const e = env(t, 0.02, 0.45);
    // detuned saws through a closing low-pass -> a warm, sad swell
    return lp(saw(t, f * vib * 1.004) + saw(t, f * vib * 0.996), 2200 - 1200 * (t / 0.7)) * e * 0.20;
  }));
  return reverb(buf, 0.30);
}

// ── go ──────────────────────────────────────────────────────────────────────
fs.mkdirSync(OUT, { recursive: true });
writeWav('hub-on.wav', hubOn());
writeWav('climb.wav', climb());
writeWav('win.wav', win());
writeWav('lose.wav', lose());
console.log('done');