// Every non-engine sound, synthesised from scratch: loops (tyres, weather, places) and one-shots (interface, crashes, horns).
// Loops are drawn on a circle, so the last sample always runs into the first. No DOM or Web Audio in this file.
import { SR, TAU, clamp, lerp, smooth, rng, gauss, hash, fft, shapeLoop, biquad, sweepFilter, peakOf, rmsOf, scale, fade } from './dsp.js';

const S = s => Math.max(1, Math.round(s * SR)), buf = s => new Float32Array(S(s));
const bell = (f, c, w) => Math.exp(-((Math.log2(f / c) / w) ** 2)); // hump on a log frequency axis, w in octaves
const note = m => 440 * Math.pow(2, (m - 69) / 12);

// ---- building blocks for one-shots -------------------------------------------------------------------------
/** Decaying partial. bend: starts this fraction sharp (or flat) and settles within bt seconds. */
function ping(x, t0, f, a, d, { bend = 0, bt = 0.03, att = 0.0015, ph = 0 } = {}) {
  let p = ph; const i0 = S(t0) - (t0 ? 0 : 1), n = Math.min(x.length - i0, S(d * 7));
  for (let i = 0; i < n; i++) {
    const t = i / SR; p += TAU * f * (1 + bend * Math.exp(-t / bt)) / SR;
    if (i + i0 >= 0) x[i + i0] += a * Math.sin(p) * Math.exp(-t / d) * Math.min(1, t / att);
  }
  return x;
}
/** Noise burst through one band. curve > 1 falls faster at first. */
function burst(x, t0, dur, a, seed, { type = 'bp', f = 1000, f2 = 0, q = 0.8, att = 0.002, curve = 2.5 } = {}) {
  const g = gauss(seed), n = S(dur), y = new Float32Array(n);
  for (let i = 0; i < n; i++) y[i] = g();
  sweepFilter(y, type, f2 ? (t => f * Math.pow(f2 / f, t / dur)) : f, q);
  const o = S(t0) - 1;
  for (let i = 0; i < n && i + o < x.length; i++) { const u = i / n; if (i + o >= 0) x[i + o] += a * y[i] * Math.pow(1 - u, curve) * Math.min(1, i / SR / att); }
  return x;
}
/** Several ringing modes hit at once: [frequency, level, decay]. */
function strike(x, t0, modes, a = 1, seed = 1, spread = 0) { const r = rng(seed); for (const [f, l, d] of modes) ping(x, t0, f * (1 + (r() - 0.5) * spread), a * l, d, { ph: r() * TAU, att: 0.0008 }); return x; }
const mallet = (x, t0, f, a, d = 0.16) => strike(x, t0, [[f, 1, d], [f * 3.98, 0.28, d * 0.28], [f * 9.6, 0.08, d * 0.09]], a);
const chime = (x, t0, f, a, d = 0.7) => strike(x, t0, [[f, 1, d], [f * 2.001, 0.42, d * 0.7], [f * 2.76, 0.2, d * 0.42], [f * 5.41, 0.12, d * 0.2], [f * 8.2, 0.05, d * 0.1]], a);
/** Band-limited brassy tone, read from a one-cycle table built for that note. */
function reed(x, t0, dur, f, a, { bright = 12, att = 0.02, rel = 0.06, vib = 0, glide = 0, detune = 0 } = {}) {
  const i0 = S(t0) - 1, n = Math.min(S(dur + rel), x.length - i0), H = Math.min(40, Math.floor(15000 / f)), W = 1024, tab = new Float32Array(W + 1); let p = 0;
  for (let h = 1; h <= H; h++) { const k = 1 / h / Math.sqrt(1 + (h / bright) ** 4); for (let i = 0; i <= W; i++) tab[i] += k * Math.sin(TAU * h * i / W); }
  for (let i = 0; i < n; i++) {
    const t = i / SR, e = Math.min(1, t / att) * (t > dur ? Math.max(0, 1 - (t - dur) / rel) ** 1.5 : 1);
    p += f * (1 + detune) * (1 + glide * Math.exp(-t / 0.05) + vib * Math.sin(TAU * 5.3 * t) * Math.min(1, t / 0.25)) / SR; p -= Math.floor(p);
    const u = p * W, j = u | 0; if (i + i0 >= 0) x[i + i0] += a * e * (tab[j] + (tab[j + 1] - tab[j]) * (u - j));
  }
  return x;
}
/** Ask for a small stereo room around a sound. The work happens in reverb(), one ear per step. */
const room = (x, opt = {}) => ({ x, ...opt });
function* reverb({ x, time = 1.2, mix = 0.25, bright = 5000, tail = time }, seed = 5) {
  fade(x, 0, 0.06); const len = x.length + S(tail); let n = 1; while (n < len) n *= 2;
  const out = [], xr = new Float64Array(n), xi = new Float64Array(n); xr.set(x); fft(n); yield; fft(n).forward(xr, xi);
  for (let c = 0; c < 2; c++) {
    yield;
    const g = gauss(seed + c * 101), h = new Float32Array(S(Math.min(time * 1.2, n / SR))); let lp = 0;
    for (let i = 0; i < h.length; i++) { const t = i / SR, k = 1 - Math.exp(-TAU * bright * Math.exp(-t * 1.6 / time) / SR); lp += k * (g() - lp); h[i] = lp * Math.exp(-6.2 * t / time) * Math.min(1, t / 0.006); }
    let e = 0; for (const v of h) e += v * v; e = 1 / Math.sqrt(e);
    const hr = new Float64Array(n), hi = new Float64Array(n); for (let i = 0; i < h.length; i++) hr[i] = h[i] * e;
    fft(n).forward(hr, hi); yield;
    for (let k = 0; k < n; k++) { const a = xr[k] * hr[k] - xi[k] * hi[k]; hi[k] = xr[k] * hi[k] + xi[k] * hr[k]; hr[k] = a; }
    fft(n).inverse(hr, hi);
    const y = new Float32Array(len); for (let i = 0; i < len; i++) y[i] = (i < x.length ? x[i] : 0) + mix * hr[i];
    out.push(y);
  }
  return out;
}

// ---- one-shots ---------------------------------------------------------------------------------------------
// Each returns a mono Float32Array or [left, right]. `level` is the target loudness, applied by finish().
const SHOTS = {
  // Interface: small wooden mallets and the double tap of a tyre crossing a cat's eye.
  ui_move: [-24, () => { const x = buf(0.09); mallet(x, 0, 1180, 0.5, 0.022); burst(x, 0, 0.012, 0.35, 3, { f: 3600, q: 1.2, att: 0.0005 }); return x; }],
  ui_select: [-20, () => { const x = buf(0.4); mallet(x, 0, note(81), 0.6, 0.07); mallet(x, 0.062, note(88), 0.8, 0.12); burst(x, 0, 0.014, 0.4, 4, { f: 3000, att: 0.0005 }); burst(x, 0.062, 0.014, 0.4, 5, { f: 3800, att: 0.0005 }); return x; }],
  ui_back: [-22, () => { const x = buf(0.36); mallet(x, 0, note(81), 0.7, 0.07); mallet(x, 0.066, note(74), 0.8, 0.11); burst(x, 0, 0.014, 0.4, 6, { f: 2400, att: 0.0005 }); return x; }],
  ui_error: [-20, () => { const x = buf(0.42); for (const t of [0, 0.13]) { reed(x, t, 0.075, 147, 0.4, { bright: 5, att: 0.004, rel: 0.05 }); reed(x, t, 0.075, 156, 0.35, { bright: 5, att: 0.004, rel: 0.05 }); } burst(x, 0, 0.05, 0.2, 8, { type: 'lp', f: 400 }); return x; }],
  page: [-24, () => { const x = buf(0.26); burst(x, 0, 0.2, 0.8, 9, { f: 1500, f2: 5200, q: 0.9, att: 0.05, curve: 1.6 }); burst(x, 0.12, 0.05, 0.5, 10, { f: 2600, q: 0.7, att: 0.002 }); return x; }],
  buy: [-18, () => {
    const x = buf(1.3), r = rng(11); burst(x, 0, 0.05, 0.8, 12, { f: 700, q: 0.9 }); ping(x, 0, 118, 0.7, 0.05, { bend: 0.6 });
    for (let i = 0; i < 9; i++) { const t = 0.05 + 0.02 * i + 0.03 * r() + (i > 5 ? 0.06 : 0), f = 3100 + 3300 * r(); strike(x, t, [[f, 0.16, 0.05], [f * 1.53, 0.1, 0.03], [f * 2.2, 0.05, 0.02]], 1, i); }
    chime(x, 0.1, note(88), 0.42, 0.45); chime(x, 0.175, note(95), 0.5, 0.6); return room(x, { time: 0.7, mix: 0.16 });
  }],
  spray: [-20, () => {
    const x = buf(1.05), r = rng(21); for (let i = 0; i < 5; i++) { const t = 0.02 + i * 0.055 + r() * 0.012; strike(x, t, [[2350, 0.5, 0.012], [3720, 0.4, 0.009], [5300, 0.25, 0.006]], 0.7, i, 0.08); burst(x, t, 0.01, 0.4, 30 + i, { f: 2800, att: 0.0004 }); }
    const y = buf(0.72), g = gauss(22); for (let i = 0; i < y.length; i++) y[i] = g(); biquad(y, 'hp', 2600, 0.7); biquad(y, 'peak', 6200, 0.9, 7); biquad(y, 'lp', 11000);
    for (let i = 0; i < y.length; i++) { const t = i / SR; x[i + S(0.32)] += 0.34 * y[i] * Math.min(1, t / 0.03) * (t < 0.5 ? 1 : Math.exp(-(t - 0.5) / 0.05)) * (0.9 + 0.1 * Math.sin(TAU * 23 * t)); }
    return x;
  }],
  wrench: [-18, () => {
    const x = buf(0.85), r = rng(31); for (let i = 0; i < 8; i++) { const t = 0.01 + i * 0.043 + r() * 0.004, a = 0.5 + 0.07 * i; strike(x, t, [[1850, 0.5, 0.012], [2930, 0.6, 0.014], [4480, 0.5, 0.01], [6900, 0.3, 0.006]], a, 31 + i, 0.03); burst(x, t, 0.008, 0.5 * a, 40 + i, { f: 4200, att: 0.0003 }); }
    strike(x, 0.42, [[742, 0.55, 0.05], [1260, 0.5, 0.07], [2180, 0.55, 0.11], [3390, 0.4, 0.09], [5120, 0.25, 0.05]], 1.1, 60); burst(x, 0.42, 0.03, 0.9, 61, { f: 1400, att: 0.0005 }); ping(x, 0.42, 150, 0.6, 0.03, { bend: 0.8 }); return room(x, { time: 0.45, mix: 0.12, bright: 3800 });
  }],
  // Race control
  count: [-17, () => { const x = buf(0.42), f = 622; ping(x, 0, f, 0.8, 0.13, { att: 0.004 }); ping(x, 0, f * 2, 0.35, 0.1, { att: 0.004 }); ping(x, 0, f * 3, 0.16, 0.06); mallet(x, 0, f / 2, 0.5, 0.06); return x; }],
  go: [-14, () => { const x = buf(1.15); for (const [m, a] of [[75, 0.8], [79, 0.5], [82, 0.5], [87, 0.6]]) { reed(x, 0, 0.34, note(m), a * 0.35, { bright: 4, att: 0.004, rel: 0.4 }); ping(x, 0, note(m), a * 0.5, 0.3, { att: 0.003 }); } ping(x, 0, 78, 0.9, 0.1, { bend: 1.6, bt: 0.03 }); burst(x, 0, 0.12, 0.4, 71, { type: 'hp', f: 3500 }); return room(x, { time: 1, mix: 0.2 }); }],
  checkpoint: [-17, () => { const x = buf(0.9); chime(x, 0, note(83), 0.7, 0.22); chime(x, 0.075, note(88), 0.9, 0.38); burst(x, 0, 0.32, 0.16, 81, { f: 1800, f2: 7000, q: 0.8, att: 0.08, curve: 1.4 }); return room(x, { time: 0.8, mix: 0.2 }); }],
  lap: [-15, function* () { const x = buf(1.7); for (const [i, [m, t]] of [[76, 0], [80, 0.085], [83, 0.17], [88, 0.255]].entries()) { chime(x, t, note(m), 0.55 + i * 0.12, 0.3 + i * 0.12); reed(x, t, 0.1 + (i === 3 ? 0.35 : 0), note(m - 12), 0.12, { bright: 5, rel: 0.2 }); yield; } ping(x, 0, 92, 0.6, 0.08, { bend: 1 }); return room(x, { time: 1.2, mix: 0.24 }); }],
  finish_win: [-13, function* () {
    // Four chords rising in E major with a turn at the top, brass over bells.
    const x = buf(3.5), T = [0, 0.17, 0.34, 0.68, 0.85, 1.19], C = [[64, 71, 76, 80], [64, 71, 76, 80], [66, 73, 78, 81], [69, 73, 76, 81], [71, 75, 78, 83], [64, 71, 76, 80, 88]], D = [0.12, 0.12, 0.28, 0.13, 0.28, 1.2];
    for (let i = 0; i < T.length; i++) { yield; const t = T[i]; for (const m of C[i]) { if (i === 5) yield; reed(x, t, D[i], note(m), 0.2, { bright: 7, att: 0.014, rel: i === 5 ? 0.9 : 0.08, vib: i === 5 ? 0.004 : 0 }); reed(x, t, D[i], note(m), 0.13, { bright: 6, att: 0.02, rel: i === 5 ? 0.9 : 0.08, detune: 0.004 }); } ping(x, t, note(C[i][0] - 24), 0.7, i === 5 ? 0.5 : 0.12, { bend: 0.5 }); burst(x, t, 0.12, 0.35, 90 + i, { type: 'hp', f: 2500 }); }
    yield;
    for (const [i, m] of [88, 92, 95, 100, 104].entries()) { chime(x, 1.19 + i * 0.07, note(m), 0.24, 0.6); yield; } burst(x, 1.19, 1.6, 0.34, 99, { type: 'hp', f: 5200, curve: 2.2 }); return room(x, { time: 2, mix: 0.3, tail: 1.2 });
  }],
  finish_ok: [-15, function* () { const x = buf(2.4); let i = -1; for (const [t, c] of [[0, [64, 68, 71]], [0.22, [66, 69, 73]], [0.44, [64, 71, 76]]]) { i++; for (const m of c) { yield; chime(x, t, note(m + 12), 0.3, i === 2 ? 0.7 : 0.25); reed(x, t, i === 2 ? 0.8 : 0.16, note(m), 0.12, { bright: 4, att: 0.02, rel: 0.4 }); } ping(x, t, note(c[0] - 24), 0.5, 0.2); } return room(x, { time: 1.5, mix: 0.26, tail: 0.8 }); }],
  event_fail: [-16, () => { const x = buf(2); [[0, 67], [0.24, 63], [0.48, 58]].forEach(([t, m], i) => { reed(x, t, i === 2 ? 0.7 : 0.18, note(m), 0.3, { bright: 3.5, att: 0.02, rel: 0.4, glide: i === 2 ? 0.03 : 0 }); reed(x, t, i === 2 ? 0.7 : 0.18, note(m - 12), 0.25, { bright: 3, att: 0.02, rel: 0.4 }); ping(x, t, note(m - 24), 0.5, 0.16); }); return room(x, { time: 1.4, mix: 0.24, bright: 2600, tail: 0.7 }); }],
  stripe: [-15, () => { // a loaded roller lays one stroke of paint, then the rating rings
    const x = buf(1.2); burst(x, 0, 0.2, 0.7, 101, { f: 500, f2: 2600, q: 0.8, att: 0.09, curve: 0.9 }); burst(x, 0.19, 0.03, 0.9, 102, { f: 900, att: 0.0006 }); ping(x, 0.19, 105, 1, 0.07, { bend: 1.2 }); chime(x, 0.19, note(83), 0.55, 0.42); chime(x, 0.19, note(90), 0.4, 0.5); return room(x, { time: 0.9, mix: 0.22 });
  }],
  cone: [-16, function* () { const x = buf(1.6); for (const [i, m] of [79, 83, 86, 91, 95, 98].entries()) { chime(x, i * 0.052, note(m), 0.35 + i * 0.07, 0.22 + i * 0.09); yield; } const r = rng(111); for (let i = 0; i < 14; i++) ping(x, 0.3 + 0.7 * r(), 4200 + 5200 * r(), 0.05, 0.05 + 0.06 * r()); burst(x, 0, 0.4, 0.12, 112, { type: 'hp', f: 6000, att: 0.15, curve: 1.2 }); return room(x, { time: 1.3, mix: 0.28 }); }],
  flow_bank: [-17, () => { const x = buf(1); burst(x, 0, 0.26, 0.35, 121, { f: 700, f2: 5200, q: 1.1, att: 0.16, curve: 0.8 }); [76, 83, 88].forEach((m, i) => { mallet(x, 0.16 + i * 0.045, note(m), 0.7, 0.16); ping(x, 0.16 + i * 0.045, note(m + 12), 0.2, 0.2); }); ping(x, 0.16, 82, 0.9, 0.09, { bend: 1.1 }); return room(x, { time: 0.7, mix: 0.16 }); }],
  flow_lost: [-19, () => { const x = buf(0.75); ping(x, 0, 330, 0.6, 0.14, { bend: 0.35, bt: 0.09 }); ping(x, 0.09, 247, 0.7, 0.2, { bend: 0.3, bt: 0.1 }); burst(x, 0, 0.36, 0.3, 131, { f: 2200, f2: 260, q: 0.9, att: 0.02, curve: 1.4 }); ping(x, 0.09, 74, 0.6, 0.1, { bend: 0.6 }); return x; }],
  near_miss: [-18, () => { const x = buf(0.62), g = gauss(141), y = buf(0.6); for (let i = 0; i < y.length; i++) y[i] = g(); sweepFilter(y, 'bp', t => 420 + 2500 * Math.exp(-(((t - 0.2) / 0.1) ** 2)) * (t < 0.2 ? 1 : 0.75), 1.1); for (let i = 0; i < y.length; i++) { const t = i / SR - 0.21; x[i] += y[i] * Math.exp(-((t / (t < 0 ? 0.085 : 0.14)) ** 2)); } ping(x, 0.15, 96, 0.35, 0.07, { att: 0.05, bend: 0.4 }); return x; }],
  // Collisions
  impact_light: [-16, () => { const x = buf(0.42); ping(x, 0, 128, 1, 0.045, { bend: 0.9, bt: 0.012 }); burst(x, 0, 0.07, 1, 151, { f: 640, q: 0.7, att: 0.0008 }); burst(x, 0, 0.03, 0.5, 152, { f: 2600, att: 0.0004 }); strike(x, 0, [[312, 0.35, 0.05], [545, 0.28, 0.045], [905, 0.2, 0.035], [1490, 0.12, 0.025]], 1, 153); burst(x, 0.05, 0.16, 0.16, 154, { f: 1500, q: 0.6 }); return x; }],
  impact_heavy: [-11, function* () {
    const x = buf(1.35), r = rng(161); ping(x, 0, 58, 1.5, 0.16, { bend: 1.6, bt: 0.02 }); ping(x, 0.004, 41, 0.8, 0.2, { bend: 0.6 }); burst(x, 0, 0.16, 1.8, 162, { type: 'lp', f: 1300, q: 0.8, att: 0.0006 }); burst(x, 0, 0.05, 1.2, 163, { f: 2700, q: 0.6, att: 0.0003 });
    for (let i = 0; i < 26; i++) { if (i % 9 === 8) yield; const t = 0.012 + 0.36 * r() * r(), f = 240 + 2600 * r() * r(); strike(x, t, [[f, 0.22, 0.03 + 0.05 * r()], [f * 1.47, 0.16, 0.03], [f * 2.31, 0.1, 0.02]], 0.5 + 0.7 * r(), 170 + i); burst(x, t, 0.02 + 0.03 * r(), 0.45 * r(), 200 + i, { f: 700 + 3000 * r(), q: 1, att: 0.0004 }); }
    for (let i = 0; i < 9; i++) ping(x, 0.25 + 0.75 * r(), 2400 + 3500 * r(), 0.045, 0.02 + 0.03 * r()); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * 0.9); return x;
  }],
  scrape: [-17, () => { const x = buf(0.9), g = gauss(171), r = rng(172); let a = 0; for (let i = 0; i < x.length; i++) { if (r() < 0.0022) a = 0.4 + 0.9 * r(); a *= 0.9991; x[i] = g() * (0.25 + a); } const y = x.slice(); biquad(x, 'bp', 2100, 3.2); biquad(y, 'bp', 3650, 5); const z = noiseBand(x.length, 173, 480, 1.2); for (let i = 0; i < x.length; i++) { const t = i / SR; x[i] = Math.tanh((x[i] * 1.6 + y[i] * 1.3 + z[i] * 0.3) * 1.4) * Math.min(1, t / 0.02) * Math.min(1, (0.9 - t) / 0.25); } return x; }],
  glass: [-16, function* () { const x = buf(1.3), r = rng(181); burst(x, 0, 0.05, 1.1, 182, { type: 'hp', f: 3200, att: 0.0003 }); burst(x, 0.002, 0.3, 0.3, 183, { type: 'hp', f: 5200, curve: 3 }); for (let i = 0; i < 70; i++) { if (i % 24 === 23) yield; const t = 0.9 * r() ** 2.4, f = 2300 + 7800 * r(); strike(x, t, [[f, 0.16, 0.012 + 0.05 * r()], [f * 1.34, 0.08, 0.02]], (1 - t * 0.7) * (0.3 + r()), 190 + i); } return x; }],
  smash_wood: [-14, () => { const x = buf(0.85), r = rng(211); ping(x, 0, 96, 0.9, 0.06, { bend: 1.1 }); for (let i = 0; i < 15; i++) { const t = i ? 0.3 * r() ** 1.8 : 0, a = i ? 0.35 + 0.5 * r() : 1.1, f = 380 + 1100 * r(); burst(x, t, 0.012 + 0.03 * r(), a, 212 + i, { f, q: 2.2, att: 0.0003, curve: 3 }); strike(x, t, [[f * 0.8, 0.4, 0.014], [f * 1.9, 0.25, 0.009], [f * 3.1, 0.16, 0.006]], a, 230 + i); } for (let i = 0; i < 12; i++) burst(x, 0.15 + 0.6 * r(), 0.008, 0.14 * r(), 250 + i, { f: 1500 + 2500 * r(), q: 2, att: 0.0003 }); return x; }],
  smash_metal: [-14, () => { const x = buf(1.6); ping(x, 0, 84, 0.9, 0.08, { bend: 1 }); burst(x, 0, 0.05, 1, 261, { f: 1700, q: 0.6, att: 0.0004 }); strike(x, 0, [[214, 0.35, 0.22], [367, 0.4, 0.3], [588, 0.42, 0.34], [811, 0.32, 0.3], [1147, 0.34, 0.26], [1689, 0.28, 0.2], [2390, 0.24, 0.16], [3480, 0.18, 0.1], [5020, 0.1, 0.06]], 0.75, 262); strike(x, 0.16, [[420, 0.3, 0.12], [930, 0.3, 0.1], [1710, 0.25, 0.1], [2980, 0.2, 0.06]], 0.5, 263); strike(x, 0.27, [[510, 0.3, 0.08], [1090, 0.25, 0.08], [2210, 0.2, 0.05]], 0.3, 264); return room(x, { time: 0.6, mix: 0.12 }); }],
  // Underground: a drop falling into still water, and something very large calling a long way off
  drip: [-24, () => { const x = buf(0.5), r = rng(277); ping(x, 0, 1180, 0.7, 0.035, { bend: -0.35, bt: 0.03 }); ping(x, 0.018, 1720, 0.45, 0.05, { bend: -0.2, bt: 0.05 }); ping(x, 0.03, 860, 0.3, 0.09); burst(x, 0, 0.006, 0.3, 278, { f: 4200, att: 0.0003 }); if (r() > 0) ping(x, 0.115, 1430, 0.12, 0.04, { bend: -0.25, bt: 0.04 }); return x; }],
  whale: [-21, function* () { const x = buf(5.2), P = [[0, 1.9, 96, 178, 122, 1], [2.1, 1.2, 210, 150, 262, 0.7], [3.5, 1.5, 128, 92, 70, 0.8]]; for (const [t, d, a, b, c, g] of P) { yield; let p = 0; const n = S(d), o = S(t); for (let i = 0; i < n && o + i < x.length; i++) { const u = i / n, f = u < 0.5 ? a + (b - a) * (1 - Math.cos(Math.PI * u * 2)) / 2 : b + (c - b) * (1 - Math.cos(Math.PI * (u * 2 - 1))) / 2; p += TAU * f * (1 + 0.006 * Math.sin(TAU * 5.2 * i / SR)) / SR; const e = Math.sin(Math.PI * Math.min(1, u * 1.02)) ** 0.8 * g; x[o + i] += e * (0.6 * Math.sin(p) + 0.26 * Math.sin(2 * p + 0.4) + 0.13 * Math.sin(3 * p + 1.1) + 0.06 * Math.sin(5 * p)); } } biquad(x, 'lp', 900, 0.7); return room(x, { time: 3.2, mix: 0.55, bright: 1100, tail: 2.4 }); }],
  splash: [-15, () => { const x = buf(1.3), r = rng(271); burst(x, 0, 0.9, 0.9, 272, { f: 900, f2: 2600, q: 0.6, att: 0.02, curve: 2.6 }); burst(x, 0.03, 1.1, 0.45, 273, { type: 'hp', f: 3500, att: 0.06, curve: 2.4 }); ping(x, 0, 88, 0.9, 0.08, { bend: 0.8 }); for (let i = 0; i < 38; i++) { const t = 0.08 + 1.0 * r(), f = 420 + 1500 * r(); ping(x, t, f, 0.16 * (1.2 - t), 0.012 + 0.018 * r(), { bend: -0.35, bt: 0.012 }); } return x; }],
  thunder: [-13, function* () {
    const n = S(5.2), x = new Float32Array(n), g = gauss(281), r = rng(282), env = new Float32Array(n); let e = 0;
    const hits = [[0, 1], [0.09, 0.8], [0.21, 0.9]]; for (let i = 0; i < 16; i++) hits.push([0.3 + 3.6 * r() ** 1.3, 0.2 + 0.7 * r()]);
    for (const [t, a] of hits) { if (a < 0.45) yield; const o = S(t), d = 0.12 + 0.35 * r() + t * 0.16; for (let i = o; i < n; i++) env[i] += a * Math.exp(-(i - o) / SR / d) * Math.min(1, (i - o) / SR / (0.004 + t * 0.03)); }
    yield; for (let i = 0; i < n; i++) x[i] = g(); const lo = x.slice(); sweepFilter(x, 'lp', t => 90 + 2600 * Math.exp(-t / 0.35), 0.8); yield; sweepFilter(lo, 'lp', t => 60 + 150 * Math.exp(-t / 1.4), 1); yield;
    for (let i = 0; i < n; i++) { const t = i / SR; e = env[i] * Math.exp(-t / 2.6); x[i] = Math.tanh((x[i] * 1.2 + lo[i] * 4.5) * e * 1.1) * smooth(5.2, 4.2, t); }
    burst(x, 0, 0.18, 0.5, 283, { type: 'hp', f: 1800, att: 0.001, curve: 3 }); return room(x, { time: 2.4, mix: 0.35, bright: 900, tail: 0.6 });
  }],
  camera: [-19, () => { const x = buf(0.4); for (const [t, a, f] of [[0, 0.8, 2600], [0.075, 1, 1900]]) { burst(x, t, 0.014, a, 291 + t * 100, { f, q: 1, att: 0.0003 }); strike(x, t, [[1480, 0.3, 0.008], [3150, 0.35, 0.007], [5400, 0.2, 0.005]], a, 293); ping(x, t, 210, 0.4 * a, 0.012); } const y = buf(0.17); const g = gauss(295); for (let i = 0; i < y.length; i++) y[i] = g() * (0.6 + 0.4 * Math.sin(TAU * 118 * i / SR)); biquad(y, 'bp', 3300, 2.2); for (let i = 0; i < y.length; i++) x[S(0.11) + i] += 0.35 * y[i] * Math.sin(Math.PI * i / y.length); return x; }],
  // Horns: a proper two-tone, a city-car peep and a freight chord
  horn_a: [-13, () => { const x = buf(0.95); for (const [f, a] of [[415, 0.5], [522, 0.46]]) { reed(x, 0, 0.72, f, a, { bright: 11, att: 0.018, rel: 0.08, glide: -0.03 }); } biquad(x, 'peak', 2500, 0.9, 7); biquad(x, 'hp', 260); return x; }],
  horn_b: [-15, () => { const x = buf(0.62); for (const t of [0, 0.19]) for (const [f, a] of [[698, 0.5], [880, 0.3]]) reed(x, t, t ? 0.24 : 0.1, f, a, { bright: 6, att: 0.008, rel: 0.05, glide: -0.05 }); biquad(x, 'peak', 3100, 1.1, 8); biquad(x, 'hp', 480); return x; }],
  horn_c: [-12, () => { const x = buf(1.5); for (const [m, a] of [[50, 0.42], [57, 0.4], [62, 0.38], [66, 0.32], [69, 0.24]]) reed(x, 0, 1.15, note(m) * (1 + (m % 5 - 2) * 0.0012), a, { bright: 9, att: 0.05, rel: 0.16, glide: -0.05 }); biquad(x, 'peak', 1300, 0.8, 5); const g = gauss(301); const y = new Float32Array(x.length); for (let i = 0; i < y.length; i++) y[i] = g(); biquad(y, 'bp', 1800, 0.7); for (let i = 0; i < x.length; i++) x[i] += 0.05 * y[i] * Math.min(1, i / 2000) * (i < S(1.2) ? 1 : 0); return room(x, { time: 0.9, mix: 0.14, bright: 3000 }); }],
  rewind: [-18, () => { const x = buf(1.05), r = rng(311); let p = 0; const g = gauss(312); let lp = 0; for (let i = 0; i < x.length; i++) { const t = i / SR, u = t / 1.05, sp = 0.4 + 2.6 * Math.sin(Math.PI * Math.min(1, u * 1.05)) ** 0.7; const q = Math.floor(t * 21 * (0.6 + 0.5 * sp)); const f = 520 * sp * (1 + 0.45 * Math.sin(q * 2.4) + 0.2 * Math.sin(q * 5.1)); p += TAU * f / SR; lp += 0.35 * (g() - lp); x[i] = (0.32 * Math.sin(p) + 0.14 * Math.sin(2.01 * p) + 0.22 * lp * (0.5 + 0.5 * Math.sin(TAU * 21 * t))) * Math.sin(Math.PI * u) ** 0.5; } biquad(x, 'hp', 300); biquad(x, 'lp', 7000); for (const t of [0, 0.98]) burst(x, t, 0.02, 0.9, 313 + t, { f: 1500, att: 0.0005 }); return x; }],
  // Not in the public list, used by the engine and radio code
  static: [-20, () => { const x = buf(0.62), g = gauss(321), r = rng(322); let hold = 0, p = 0; for (let i = 0; i < x.length; i++) { const t = i / SR; if (r() < 0.0011) hold = 0.3 + r(); hold *= 0.9994; p += TAU * (900 + 1700 * Math.sin(t * 9) ** 2) / SR; x[i] = g() * (0.35 + 0.5 * hold) + 0.16 * Math.sin(p) * smooth(0.62, 0.2, t); if (r() < 0.0006) x[i] += (r() - 0.5) * 5; } biquad(x, 'hp', 420); biquad(x, 'lp', 5200); biquad(x, 'peak', 1700, 0.8, 4); return fade(x, 0.02, 0.18); }],
  bov: [-16, () => { const x = buf(0.62); burst(x, 0, 0.55, 1, 331, { f: 5200, f2: 1700, q: 0.9, att: 0.012, curve: 1.7 }); burst(x, 0, 0.3, 0.5, 332, { type: 'hp', f: 6500, att: 0.01, curve: 2 }); ping(x, 0, 2100, 0.1, 0.09, { bend: 0.5, bt: 0.1, att: 0.01 }); return x; }],
  flutter: [-16, () => { const x = buf(0.6); for (let i = 0, t = 0; i < 9; i++) { burst(x, t, 0.05, 0.9 * Math.exp(-i * 0.22), 341 + i, { f: 2500 - i * 130, q: 1.5, att: 0.003, curve: 2 }); burst(x, t, 0.03, 0.4 * Math.exp(-i * 0.2), 351 + i, { f: 5200, att: 0.002 }); t += 0.036 + i * 0.0035; } return x; }],
  // The airport: tyres that touch the runway, the chime before an announcement, the bell of the seat belt sign.
  touchdown: [-15, () => { const x = buf(1.1); for (const [t, a, f] of [[0, 1, 940], [0.085, 0.8, 1010], [0.34, 0.45, 870]]) { reed(x, t, 0.075, f, 0.3 * a, { bright: 4, att: 0.006, rel: 0.11, glide: 0.16 }); reed(x, t + 0.004, 0.06, f * 1.07, 0.22 * a, { bright: 4, att: 0.006, rel: 0.1, glide: 0.2 }); burst(x, t, 0.26, 0.9 * a, 371 + t * 100, { f: 1900, f2: 900, q: 1.1, att: 0.006, curve: 2 }); ping(x, t, 58, 0.8 * a, 0.09, { bend: 0.5 }); } burst(x, 0.02, 0.9, 0.35, 379, { type: 'lp', f: 320, att: 0.05, curve: 1.6 }); return x; }],
  gong: [-19, () => { const x = buf(3); chime(x, 0, note(79), 0.7, 0.8); chime(x, 0.4, note(83), 0.7, 0.85); chime(x, 0.8, note(86), 0.8, 1.2); return room(x, { time: 1.7, mix: 0.34, bright: 3000 }); }],
  belt: [-22, () => { const x = buf(1.6); chime(x, 0, note(86), 0.8, 0.5); chime(x, 0.0, note(74), 0.35, 0.5); return room(x, { time: 0.4, mix: 0.12, bright: 2600 }); }],
  clunk: [-19, () => { const x = buf(0.16); ping(x, 0, 172, 0.8, 0.018, { bend: 0.7 }); burst(x, 0, 0.022, 0.9, 361, { f: 820, q: 1.2, att: 0.0005 }); strike(x, 0.002, [[1240, 0.25, 0.012], [2310, 0.2, 0.009]], 1, 362); burst(x, 0.034, 0.016, 0.5, 363, { f: 1300, q: 1.4, att: 0.0005 }); return x; }],

  // on foot: one step on every kind of ground, doors, the stand of a motorcycle, and the key in the pocket
  // The woods: an owl, a loon that calls across the lake and one that laughs, a woodpecker, a deer that has seen you; a marshmallow, a bed.
  owl: [-20, () => { const x = buf(3.1), hoo = (t0, d, f, a) => { let p = 0; const i0 = S(t0), n = S(d); for (let i = 0; i < n && i0 + i < x.length; i++) { const u = i / n; p += TAU * f * (1 + 0.035 * Math.sin(Math.PI * Math.min(1, u * 1.4)) - 0.05 * u * u) / SR; x[i0 + i] += a * Math.sin(Math.PI * u) ** 0.75 * (Math.sin(p) + 0.16 * Math.sin(2 * p) + 0.05 * Math.sin(3 * p)); } }; hoo(0.02, 0.30, 318, 0.8); hoo(0.50, 0.15, 322, 0.55); hoo(0.70, 0.17, 326, 0.7); hoo(1.18, 0.46, 316, 1); hoo(1.92, 0.40, 306, 0.8); burst(x, 1.18, 0.4, 0.02, 811, { f: 700, q: 0.7, att: 0.1, curve: 1 }); return room(x, { time: 1.9, mix: 0.42, bright: 2600 }); }],
  loon: [-19, () => { const x = buf(2.6); let p = 0; const n = x.length, at = t => t < 0.45 ? 610 + 30 * smooth(0, 0.4, t) : t < 1.55 ? lerp(640, 905, smooth(0.45, 0.66, t)) : lerp(905, 590, smooth(1.55, 1.85, t)); for (let i = 0; i < n; i++) { const t = i / SR; p += TAU * at(t) * (1 + 0.004 * Math.sin(TAU * 5.5 * t)) / SR; const e = smooth(0, 0.16, t) * (1 - smooth(2.0, 2.45, t)) * (0.62 + 0.38 * smooth(0.45, 0.8, t)); x[i] = e * (Math.sin(p) + 0.22 * Math.sin(2 * p + 0.4) + 0.06 * Math.sin(3 * p)); } return room(x, { time: 2.7, mix: 0.55, bright: 3600 }); }],
  loon_laugh: [-19, () => { const x = buf(2.2); let p = 0; for (let i = 0; i < x.length; i++) { const t = i / SR, k = t * 6.4 % 1, f = (880 + 230 * Math.sin(Math.PI * smooth(0, 1, k))) * (1 + 0.12 * Math.sin(Math.PI * Math.min(1, t / 1.8))); p += TAU * f / SR; x[i] = smooth(0, 0.06, t) * (1 - smooth(1.55, 1.95, t)) * (0.45 + 0.55 * Math.sin(Math.PI * k)) * (Math.sin(p) + 0.25 * Math.sin(2 * p)); } return room(x, { time: 2.5, mix: 0.5, bright: 3600 }); }],
  woodpecker: [-23, () => { const x = buf(1.3), r = rng(821); for (let k = 0, t = 0; k < 17; k++, t += 0.052 - 0.0009 * k) { const a = (0.7 + 0.3 * Math.sin(Math.PI * (k + 1) / 18)) * (0.9 + 0.2 * r()); ping(x, t, 1120, a, 0.009, { bend: 0.15, bt: 0.004, att: 0.0004 }); ping(x, t, 640, a * 0.8, 0.013, { att: 0.0004 }); burst(x, t, 0.006, a * 0.4, 822 + k, { f: 3200, q: 1, att: 0.0003 }); } return room(x, { time: 1.1, mix: 0.3, bright: 3600 }); }],
  snort: [-22, () => { const x = buf(0.5); burst(x, 0, 0.24, 1, 841, { f: 1900, f2: 900, q: 0.8, att: 0.012, curve: 1.8 }); burst(x, 0.01, 0.2, 0.5, 842, { f: 420, q: 1.1, att: 0.02, curve: 1.6 }); burst(x, 0.27, 0.12, 0.35, 843, { f: 1500, f2: 800, q: 0.8, att: 0.02 }); return x; }],
  flare: [-20, () => { const x = buf(1.3), r = rng(851); burst(x, 0, 0.9, 1, 852, { f: 300, f2: 900, q: 0.6, att: 0.09, curve: 1.7 }); burst(x, 0.05, 1.0, 0.3, 853, { type: 'hp', f: 4200, att: 0.12, curve: 1.8 }); for (let k = 0; k < 22; k++) burst(x, 0.05 + 0.9 * r(), 0.006, 0.3 + 0.4 * r(), 860 + k, { f: 2200 + 4200 * r(), q: 1.6, att: 0.0004 }); return x; }],
  munch: [-23, () => { const x = buf(0.9), r = rng(871); for (const t of [0, 0.27, 0.52]) { for (let k = 0; k < 9; k++) burst(x, t + 0.09 * r(), 0.014, 0.4 + 0.4 * r(), 872 + k, { f: 900 + 1500 * r(), q: 1.4, att: 0.001 }); burst(x, t, 0.12, 0.6, 890, { f: 420, q: 0.9, att: 0.01 }); } return x; }],
  bed: [-21, () => { const x = buf(0.9); ping(x, 0, 74, 1, 0.06, { bend: 0.4, bt: 0.02 }); burst(x, 0, 0.3, 0.7, 881, { f: 520, q: 0.6, att: 0.02, curve: 2 }); burst(x, 0.12, 0.5, 0.3, 882, { f: 2400, f2: 1500, q: 0.6, att: 0.12, curve: 1.6 }); ping(x, 0.10, 415, 0.12, 0.09, { bend: -0.12, bt: 0.05, att: 0.02 }); ping(x, 0.31, 372, 0.07, 0.08, { bend: 0.1, bt: 0.05, att: 0.02 }); return x; }],
  step_hard: [-22, () => { const x = buf(0.2); burst(x, 0, 0.014, 0.9, 701, { f: 2300, q: 0.9, att: 0.0005 }); ping(x, 0, 132, 1, 0.02, { bend: 0.6, bt: 0.008 }); burst(x, 0.002, 0.045, 0.5, 702, { f: 820, q: 0.9 }); burst(x, 0.06, 0.075, 0.16, 703, { f: 3100, q: 0.7, att: 0.02, curve: 1.6 }); return x; }],
  step_wood: [-21, () => { const x = buf(0.3); ping(x, 0, 148, 1, 0.034, { bend: 0.35, bt: 0.01 }); ping(x, 0.002, 236, 0.5, 0.026, { bend: 0.2 }); ping(x, 0, 540, 0.22, 0.012); burst(x, 0, 0.016, 0.5, 705, { f: 1700, q: 0.9, att: 0.0005 }); burst(x, 0.05, 0.09, 0.12, 706, { f: 2300, q: 0.7, att: 0.02, curve: 1.6 }); return x; }],
  step_dirt: [-22, () => { const x = buf(0.26), r = rng(711); ping(x, 0, 96, 0.7, 0.024, { bend: 0.5, bt: 0.01 }); for (let i = 0; i < 26; i++) { const t = 0.15 * r() ** 1.3; burst(x, t, 0.006 + 0.012 * r(), (0.25 + 0.5 * r()) * (1 - t * 4), 712 + i, { f: 1500 + 3800 * r(), q: 1.6, att: 0.0004 }); } burst(x, 0, 0.13, 0.35, 740, { f: 1100, q: 0.6, att: 0.008 }); return x; }],
  step_grass: [-24, () => { const x = buf(0.28); ping(x, 0, 88, 0.55, 0.026, { bend: 0.4, bt: 0.01 }); burst(x, 0, 0.16, 0.5, 741, { f: 2600, f2: 4200, q: 0.7, att: 0.025, curve: 1.8 }); burst(x, 0.05, 0.16, 0.3, 742, { f: 5200, q: 0.8, att: 0.04, curve: 1.6 }); burst(x, 0, 0.05, 0.3, 743, { f: 600, q: 0.8, att: 0.003 }); return x; }],
  step_snow: [-22, () => { const x = buf(0.34), r = rng(751); for (let i = 0; i < 34; i++) { const t = 0.2 * (i / 34) ** 0.9 + 0.012 * r(); burst(x, t, 0.012, (0.35 + 0.4 * r()) * (1 - t * 2.6), 752 + i, { f: 950 + 900 * r(), q: 2.4, att: 0.0006 }); } burst(x, 0, 0.22, 0.4, 790, { f: 3400, f2: 1800, q: 0.7, att: 0.03, curve: 1.5 }); ping(x, 0, 84, 0.6, 0.03, { bend: 0.4, bt: 0.01 }); return x; }],
  // what the wheels throw up: small stones against the floor of the car, and a wheel in a puddle
  stone_1: [-25, () => { const x = buf(0.16); strike(x, 0, [[2350, 0.8, 0.011], [3920, 0.45, 0.006], [610, 0.7, 0.020]], 1, 821); burst(x, 0, 0.02, 0.4, 822, { f: 3100, q: 1, att: 0.0004 }); return x; }],
  stone_2: [-25, () => { const x = buf(0.18); strike(x, 0, [[1720, 0.9, 0.014], [2980, 0.4, 0.008], [430, 0.8, 0.026]], 1, 823); strike(x, 0.045, [[2100, 0.35, 0.009], [560, 0.25, 0.015]], 1, 824); burst(x, 0, 0.018, 0.35, 825, { f: 2500, q: 1, att: 0.0004 }); return x; }],
  stone_3: [-25, () => { const x = buf(0.14); strike(x, 0, [[3240, 0.7, 0.007], [5100, 0.3, 0.004], [820, 0.6, 0.014]], 1, 826); burst(x, 0, 0.014, 0.45, 827, { f: 4300, q: 1, att: 0.0003 }); return x; }],
  puddle: [-18, () => { const x = buf(0.75), r = rng(831); burst(x, 0, 0.42, 0.9, 832, { f: 620, f2: 2300, q: 0.6, att: 0.014, curve: 2.2 }); burst(x, 0.02, 0.6, 0.42, 833, { type: 'hp', f: 3300, att: 0.04, curve: 2.6 }); ping(x, 0, 92, 0.55, 0.05, { bend: 0.7 }); for (let i = 0; i < 22; i++) { const t = 0.06 + 0.52 * r(); ping(x, t, 520 + 1700 * r(), 0.2 * (0.75 - t), 0.010 + 0.014 * r(), { bend: -0.35, bt: 0.012 }); } return x; }],
  step_water: [-21, () => { const x = buf(0.5), r = rng(791); burst(x, 0, 0.26, 0.8, 792, { f: 1000, f2: 2600, q: 0.7, att: 0.01, curve: 2.4 }); burst(x, 0.01, 0.3, 0.3, 793, { type: 'hp', f: 3800, att: 0.03, curve: 2.4 }); for (let i = 0; i < 12; i++) { const t = 0.04 + 0.3 * r(); ping(x, t, 500 + 1300 * r(), 0.48 * (0.42 - t), 0.014 + 0.014 * r(), { bend: -0.35, bt: 0.012 }); } return x; }],
  door_open: [-19, () => { const x = buf(0.5); burst(x, 0, 0.012, 0.9, 801, { f: 2600, q: 1.1, att: 0.0004 }); strike(x, 0, [[1480, 0.4, 0.012], [2650, 0.3, 0.009], [640, 0.35, 0.02]], 1, 802); ping(x, 0.028, 190, 0.6, 0.022, { bend: 0.5 }); burst(x, 0.03, 0.02, 0.6, 803, { f: 1200, q: 1.1, att: 0.0005 }); burst(x, 0.05, 0.3, 0.28, 804, { f: 480, f2: 900, q: 0.8, att: 0.06, curve: 1.4 }); return x; }],
  door_close: [-15, () => { const x = buf(0.55); burst(x, 0, 0.07, 0.22, 811, { f: 700, q: 0.7, att: 0.04, curve: 1 }); ping(x, 0.07, 82, 1.2, 0.05, { bend: 0.7, bt: 0.012 }); ping(x, 0.07, 151, 0.7, 0.03, { bend: 0.4, bt: 0.01 }); burst(x, 0.07, 0.06, 0.9, 812, { f: 420, q: 0.7, att: 0.0008 }); burst(x, 0.072, 0.012, 0.5, 813, { f: 2100, q: 1, att: 0.0004 }); strike(x, 0.078, [[930, 0.2, 0.016], [1720, 0.14, 0.012]], 1, 814); burst(x, 0.1, 0.14, 0.14, 815, { f: 300, q: 0.7, att: 0.01 }); return x; }],
  bike_stand: [-19, () => { const x = buf(0.4); strike(x, 0, [[2240, 0.25, 0.03], [3310, 0.16, 0.022], [5120, 0.08, 0.014]], 1, 821); burst(x, 0.02, 0.06, 0.2, 822, { f: 3000, q: 1.2, att: 0.01 }); ping(x, 0.11, 240, 0.8, 0.02, { bend: 0.5 }); burst(x, 0.11, 0.018, 0.9, 823, { f: 1700, q: 1, att: 0.0004 }); strike(x, 0.11, [[1180, 0.4, 0.04], [2870, 0.25, 0.03], [4300, 0.12, 0.02]], 1, 824); return x; }],
  key_beep: [-15, () => { const x = buf(0.42); for (const t of [0, 0.15]) { reed(x, t, 0.06, 1865, 0.5, { bright: 2.2, att: 0.004, rel: 0.02 }); ping(x, t, 2794, 0.2, 0.05, { att: 0.004 }); } return x; }],

  // the phone, and work: somebody calls, a paper bag, the bell and the door of a house, a shop's doors, and money
  phone_out: [-24, () => { const x = buf(0.32); burst(x, 0, 0.17, 0.7, 851, { f: 1300, f2: 3600, q: 0.8, att: 0.05, curve: 1.5 }); ping(x, 0.15, 1318, 0.4, 0.05, { att: 0.004 }); ping(x, 0.2, 1976, 0.35, 0.05, { att: 0.004 }); return x; }],
  phone_away: [-25, () => { const x = buf(0.3); burst(x, 0.02, 0.2, 0.7, 852, { f: 3000, f2: 900, q: 0.8, att: 0.03, curve: 1.6 }); ping(x, 0, 1568, 0.35, 0.04, { att: 0.004 }); ping(x, 0.05, 1175, 0.3, 0.05, { att: 0.004 }); return x; }],
  phone_open: [-24, () => { const x = buf(0.16); ping(x, 0, 1568, 0.6, 0.028, { att: 0.002, bend: -0.12, bt: 0.02 }); burst(x, 0, 0.012, 0.35, 853, { f: 4200, q: 1.1, att: 0.0005 }); return x; }],
  phone_ring: [-17, () => { const x = buf(1.15); for (const [i, m] of [76, 81, 85, 88].entries()) { mallet(x, i * 0.095, note(m), 0.7, 0.16); ping(x, i * 0.095, note(m + 12), 0.14, 0.09, { att: 0.004 }); } for (const [i, m] of [81, 88].entries()) mallet(x, 0.5 + i * 0.095, note(m), 0.55, 0.22); return room(x, { time: 0.5, mix: 0.12, bright: 5200 }); }],
  speak: [-27, () => { const x = buf(0.14); ping(x, 0, 392, 0.7, 0.03, { att: 0.006, bend: 0.2, bt: 0.03 }); ping(x, 0.045, 494, 0.55, 0.03, { att: 0.006 }); return x; }],
  bag: [-21, () => { const x = buf(0.62), r = rng(861); for (let i = 0; i < 46; i++) { const t = 0.46 * r() ** 1.2; burst(x, t, 0.006 + 0.02 * r(), (0.25 + 0.75 * r()) * (1 - t), 862 + i, { f: 1900 + 5200 * r(), q: 1.1 + 2 * r(), att: 0.0006 }); } burst(x, 0, 0.3, 0.22, 909, { f: 2600, q: 0.6, att: 0.04, curve: 1.4 }); return x; }],
  // the summits: the big bell, what the mountain sends back of it, and the doors of the cable car
  bell: [-13, () => { const x = buf(7); strike(x, 0, [[98, 0.85, 3.2], [196, 1, 2.5], [235, 0.72, 1.8], [294, 0.42, 1.2], [392, 0.8, 1.05], [494, 0.26, 0.66], [588, 0.36, 0.56], [784, 0.25, 0.36], [1046, 0.15, 0.2], [1568, 0.1, 0.1]], 1, 951); strike(x, 0, [[98.7, 0.45, 3.2], [197.1, 0.5, 2.5], [393, 0.35, 1]], 1, 952); burst(x, 0, 0.03, 0.5, 953, { f: 1900, q: 0.8, att: 0.0004 }); return room(x, { time: 1.1, mix: 0.14, bright: 3200 }); }],
  bell_far: [-22, () => { const x = buf(6.5); for (const [t, a] of [[0, 1], [0.21, 0.5], [0.38, 0.36]]) for (const [f, l, d] of [[98, 0.7, 2.2], [196, 1, 1.9], [235, 0.6, 1.3], [392, 0.4, 0.7]]) ping(x, t, f, a * l, d, { att: 0.09, ph: f }); return room(x, { time: 2.8, mix: 0.6, bright: 900 }); }],
  // the car show: a crowd that likes what it sees, one that likes it very much, and the DJ's horn
  cheer: [-15, () => shouting(2.6, 991, 16, 80)], roar: [-12, () => shouting(4.2, 1013, 30, 230)],
  airhorn: [-15, () => { const x = buf(1.5); for (const [t, d] of [[0, 0.13], [0.19, 0.13], [0.38, 0.62]]) for (const [f, a] of [[466, 0.5], [554, 0.42], [698, 0.36]]) reed(x, t, d, f, a, { bright: 16, att: 0.008, rel: 0.05, glide: -0.06 }); return room(x, { time: 0.9, mix: 0.2, bright: 5200 }); }],
  sky_door: [-22, () => { const x = buf(1.1); burst(x, 0, 0.6, 0.7, 961, { f: 3000, f2: 1500, q: 0.6, att: 0.03, curve: 1.3 }); burst(x, 0.05, 0.75, 0.3, 962, { f: 420, q: 0.8, att: 0.12, curve: 1.2 }); ping(x, 0.74, 118, 0.9, 0.04, { bend: 0.5, bt: 0.012 }); burst(x, 0.74, 0.03, 0.6, 963, { f: 900, q: 1, att: 0.0006 }); return x; }],
  doorbell: [-17, () => { const x = buf(1.9); chime(x, 0, note(76), 0.9, 0.7); chime(x, 0.52, note(72), 0.9, 0.95); return room(x, { time: 0.6, mix: 0.18, bright: 3400 }); }],
  home_open: [-20, () => { const x = buf(0.7); burst(x, 0, 0.012, 0.9, 911, { f: 1900, q: 1, att: 0.0004 }); strike(x, 0, [[1180, 0.4, 0.02], [2210, 0.24, 0.012]], 1, 912); ping(x, 0.01, 210, 0.5, 0.03, { bend: 0.4 }); for (let i = 0; i < 9; i++) ping(x, 0.12 + i * 0.045, 420 + i * 21, 0.10 - i * 0.006, 0.016, { bend: 0.3, bt: 0.01, att: 0.003 }); burst(x, 0.08, 0.4, 0.18, 913, { f: 420, f2: 760, q: 0.8, att: 0.1, curve: 1.3 }); return x; }],
  home_shut: [-17, () => { const x = buf(0.6); ping(x, 0.02, 104, 1.1, 0.055, { bend: 0.6, bt: 0.014 }); ping(x, 0.02, 188, 0.7, 0.035, { bend: 0.4, bt: 0.01 }); burst(x, 0.02, 0.05, 0.8, 915, { f: 620, q: 0.8, att: 0.0008 }); strike(x, 0.05, [[1320, 0.3, 0.018], [2480, 0.18, 0.012]], 1, 916); burst(x, 0.05, 0.014, 0.5, 917, { f: 2400, q: 1, att: 0.0004 }); return x; }],
  // ---- eating and drinking, and what goes on at a counter
  bite_soft: [-26, () => { const x = buf(1.15), r = rng(1301); ping(x, 0, 205, 0.45, 0.03, { bend: -0.3 }); burst(x, 0, 0.1, 0.9, 1302, { f: 620, f2: 380, q: 0.9, att: 0.006 }); for (let k = 0; k < 6; k++) burst(x, 0.01 + 0.06 * r(), 0.01, 0.1 + 0.25 * r(), 1303 + k, { f: 1400 + 1400 * r(), q: 1.4, att: 0.001 }); for (const [i, t] of [0.37, 0.67, 0.93].entries()) { burst(x, t, 0.13, 0.42 - 0.08 * i, 1310 + i, { f: 430, f2: 300, q: 0.9, att: 0.025 }); for (let k = 0; k < 3; k++) burst(x, t + 0.08 * r(), 0.012, 0.12 * r(), 1320 + i * 5 + k, { f: 1100 + 900 * r(), q: 1.5, att: 0.001 }); } return x; }],
  bite_crisp: [-25, () => { const x = buf(1.15), r = rng(1341); ping(x, 0, 240, 0.35, 0.025, { bend: -0.3 }); burst(x, 0, 0.09, 0.6, 1342, { f: 800, f2: 500, q: 0.9, att: 0.004 }); for (let k = 0; k < 15; k++) burst(x, 0.075 * r() ** 1.3, 0.004 + 0.008 * r(), 0.25 + 0.5 * r(), 1343 + k, { f: 1800 + 2600 * r(), q: 1.5, att: 0.0005 }); for (const [i, t] of [0.34, 0.63, 0.9].entries()) { burst(x, t, 0.11, 0.3 - 0.06 * i, 1370 + i, { f: 480, q: 0.9, att: 0.02 }); for (let k = 0; k < 6; k++) burst(x, t + 0.09 * r(), 0.007, (0.3 - 0.07 * i) * r(), 1380 + i * 7 + k, { f: 1500 + 2200 * r(), q: 1.4, att: 0.0008 }); } return x; }],
  bite_crunch: [-24, () => { const x = buf(1.2), r = rng(1411); ping(x, 0, 165, 0.6, 0.02, { bend: 0.4 }); burst(x, 0, 0.05, 0.7, 1412, { f: 1100, q: 0.7, att: 0.0008 }); for (let k = 0; k < 34; k++) burst(x, 0.17 * r() ** 1.4, 0.003 + 0.007 * r(), 0.3 + 0.7 * r(), 1413 + k, { f: 1600 + 4800 * r() ** 1.3, q: 1.6, att: 0.0004 }); for (const [i, t] of [0.35, 0.64, 0.92].entries()) { burst(x, t, 0.1, 0.25, 1460 + i, { f: 620, q: 0.9, att: 0.015 }); for (let k = 0; k < 13 - 3 * i; k++) burst(x, t + 0.11 * r(), 0.006, (0.55 - 0.13 * i) * (0.2 + 0.8 * r()), 1470 + i * 16 + k, { f: 1500 + 3600 * r(), q: 1.5, att: 0.0005 }); } return x; }],
  slurp: [-26, () => { const x = buf(0.95), w = rng(1521); burst(x, 0, 0.66, 1, 1522, { f: 640, f2: 2350, q: 2.1, att: 0.09, curve: 0.45 }); burst(x, 0.05, 0.6, 0.35, 1523, { f: 2600, f2: 4200, q: 1, att: 0.1, curve: 0.6 }); let p = 0; for (let i = 0; i < S(0.68); i++) { p += TAU * (24 + 10 * (i / S(0.68))) * (1 + 0.5 * (w() - 0.5)) / SR; x[i] *= 0.42 + 0.58 * Math.abs(Math.sin(p)); } burst(x, 0.69, 0.02, 0.7, 1524, { f: 1500, q: 1.1, att: 0.001 }); ping(x, 0.82, 175, 0.5, 0.035, { bend: 0.8, bt: 0.03 }); return x; }],
  sip: [-28, () => { const x = buf(0.75); burst(x, 0, 0.3, 0.7, 1531, { f: 1300, f2: 2900, q: 1.5, att: 0.06, curve: 0.7 }); for (let i = 0; i < S(0.3); i++) x[i] *= 0.6 + 0.4 * Math.sin(TAU * 31 * i / SR); ping(x, 0.42, 185, 0.8, 0.045, { bend: 0.9, bt: 0.03 }); ping(x, 0.49, 320, 0.3, 0.03, { bend: -0.35, bt: 0.03 }); burst(x, 0.41, 0.03, 0.25, 1532, { f: 700, q: 1.2, att: 0.003 }); return x; }],
  gulp: [-25, () => { const x = buf(1.2); for (const [i, t] of [0.04, 0.38, 0.71].entries()) { ping(x, t, 168 - 8 * i, 0.9 - 0.15 * i, 0.055, { bend: 1, bt: 0.035 }); ping(x, t + 0.085, 300 + 20 * i, 0.4, 0.035, { bend: -0.4, bt: 0.035 }); burst(x, t, 0.05, 0.3, 1541 + i, { f: 620, f2: 300, q: 1.1, att: 0.006 }); } burst(x, 0.9, 0.22, 0.12, 1545, { f: 1100, f2: 700, q: 0.9, att: 0.06, curve: 1.2 }); return x; }],
  straw: [-27, () => { const x = buf(0.8), r = rng(1551); burst(x, 0, 0.62, 0.55, 1552, { f: 900, f2: 1500, q: 1.8, att: 0.05, curve: 0.4 }); for (let i = 0; i < S(0.62); i++) x[i] *= 0.45 + 0.55 * Math.abs(Math.sin(TAU * 11.5 * i / SR)); for (let k = 0; k < 20; k++) ping(x, 0.58 * r(), 520 + 700 * r(), 0.28 * r(), 0.008 + 0.01 * r(), { bend: -0.4, bt: 0.012 }); ping(x, 0.68, 180, 0.5, 0.04, { bend: 0.8, bt: 0.03 }); return x; }],
  lick: [-29, () => { const x = buf(0.4); burst(x, 0, 0.17, 0.7, 1561, { f: 640, f2: 1500, q: 1.7, att: 0.04, curve: 0.9 }); burst(x, 0.18, 0.016, 0.6, 1562, { f: 1900, q: 1.1, att: 0.0008 }); burst(x, 0.26, 0.06, 0.2, 1563, { f: 420, q: 1, att: 0.01 }); return x; }],
  can_open: [-21, () => { const x = buf(0.95); strike(x, 0, [[3150, 0.5, 0.018], [5230, 0.4, 0.012], [1480, 0.35, 0.02]], 0.7, 1571); burst(x, 0.085, 0.018, 1, 1572, { f: 2500, q: 0.7, att: 0.0005 }); ping(x, 0.085, 780, 0.5, 0.012, { bend: 0.5, bt: 0.006 }); burst(x, 0.09, 0.55, 0.75, 1573, { type: 'hp', f: 3600, q: 0.6, att: 0.004, curve: 2.4 }); strike(x, 0.33, [[2890, 0.22, 0.02], [4710, 0.16, 0.014]], 0.7, 1574); for (let k = 0; k < 7; k++) ping(x, 0.4 + k * 0.06, 2600 + 700 * (k % 3), 0.05, 0.006, { bend: -0.3, bt: 0.01 }); return x; }],
  bottle_open: [-24, () => { const x = buf(0.6); for (const [i, t] of [0, 0.026, 0.05, 0.071, 0.09].entries()) { burst(x, t, 0.007, 0.8 - 0.06 * i, 1581 + i, { f: 3200 + 300 * i, q: 1, att: 0.0004 }); ping(x, t, 1850, 0.2, 0.006); } burst(x, 0.11, 0.17, 0.3, 1588, { type: 'hp', f: 3000, q: 0.6, att: 0.008, curve: 2 }); for (const t of [0.26, 0.34, 0.42]) burst(x, t, 0.05, 0.16, 1589 + t * 100, { f: 2100, q: 1.4, att: 0.012 }); return x; }],
  bag_open: [-23, () => { const x = buf(0.85), r = rng(1601); for (let i = 0; i < 24; i++) burst(x, 0.34 * r(), 0.005 + 0.016 * r(), 0.2 + 0.5 * r(), 1602 + i, { f: 2600 + 5200 * r(), q: 1.5, att: 0.0005 }); burst(x, 0.36, 0.05, 1, 1630, { f: 950, q: 0.6, att: 0.0008 }); ping(x, 0.36, 130, 0.7, 0.03, { bend: 0.5 }); for (let i = 0; i < 20; i++) burst(x, 0.38 + 0.34 * r() ** 1.4, 0.004 + 0.012 * r(), 0.15 + 0.5 * r(), 1640 + i, { f: 3000 + 5000 * r(), q: 1.5, att: 0.0005 }); return x; }],
  tray: [-20, () => { const x = buf(0.5); burst(x, 0, 0.035, 0.9, 1661, { f: 540, q: 0.7, att: 0.0006 }); ping(x, 0, 158, 0.75, 0.035, { bend: 0.25 }); strike(x, 0.003, [[742, 0.45, 0.03], [1310, 0.28, 0.022], [2120, 0.16, 0.016]], 0.9, 1662); strike(x, 0.055, [[690, 0.2, 0.025], [1480, 0.14, 0.02]], 0.8, 1663); strike(x, 0.09, [[4120, 0.1, 0.045], [6230, 0.06, 0.035]], 0.9, 1664); return x; }],
  pick: [-27, () => { const x = buf(0.16); burst(x, 0, 0.06, 0.7, 1671, { f: 880, f2: 1300, q: 0.8, att: 0.012 }); ping(x, 0.035, 230, 0.35, 0.018); return x; }],
  order_up: [-17, () => { const x = buf(1.9); for (const [t, a] of [[0, 1], [0.2, 0.5]]) { burst(x, t, 0.005, 0.5 * a, 1681, { f: 5200, q: 0.8, att: 0.0003 }); strike(x, t, [[2093, 1, 0.5], [4228, 0.42, 0.3], [6290, 0.2, 0.17], [8820, 0.09, 0.09], [1046, 0.14, 0.12]], a, 1682); } return room(x, { time: 0.6, mix: 0.1, bright: 7000 }); }],
  beep: [-20, () => { const x = buf(0.34); for (const [t, d, f] of [[0, 0.075, 1568], [0.105, 0.15, 2093]]) for (let i = 0, n = S(d), o = S(t); i < n; i++) x[i + o] += Math.min(1, i / 180, (n - i) / 260) * (Math.sin(TAU * f * i / SR) + 0.16 * Math.sin(TAU * 3 * f * i / SR)); return x; }],
  coffee: [-23, () => { const x = buf(3.5); reed(x, 0, 0.92, 112, 0.42, { bright: 22, att: 0.06, rel: 0.1, glide: -0.3 }); burst(x, 0, 1, 0.5, 1691, { f: 2300, q: 0.7, att: 0.05, curve: 0.25 }); ping(x, 1.06, 190, 0.5, 0.03); burst(x, 1.06, 0.02, 0.5, 1692, { f: 1500, q: 0.8, att: 0.001 }); reed(x, 1.2, 1.9, 52, 0.3, { bright: 9, att: 0.1, rel: 0.12 }); burst(x, 1.25, 2, 0.24, 1693, { f: 3600, q: 0.8, att: 0.12, curve: 0.3 }); burst(x, 1.5, 1.7, 0.42, 1694, { f: 620, f2: 1500, q: 1.5, att: 0.2, curve: 0.5 }); for (let k = 0; k < 5; k++) ping(x, 3.16 + 0.07 * k + 0.02 * (k % 2), 1250 + 210 * k, 0.16 - 0.025 * k, 0.02, { bend: -0.3, bt: 0.02 }); return x; }],
  fridge: [-23, () => { const x = buf(0.75); burst(x, 0, 0.05, 0.9, 1701, { f: 260, q: 0.7, att: 0.002 }); ping(x, 0, 88, 0.7, 0.045, { bend: 0.4 }); burst(x, 0.03, 0.4, 0.38, 1702, { f: 760, f2: 420, q: 0.7, att: 0.06, curve: 1.3 }); strike(x, 0.19, [[2350, 0.16, 0.055], [3920, 0.09, 0.04]], 0.9, 1703); strike(x, 0.27, [[2630, 0.1, 0.045], [4350, 0.05, 0.03]], 0.9, 1704); return x; }],
  wash: [-22, () => { const x = buf(1.9), r = rng(1711); for (const t of [0, 0.36, 0.7]) burst(x, t, 0.22, 0.75, 1712 + t * 10, { type: 'hp', f: 2500, q: 0.6, att: 0.02, curve: 0.8 }); for (const [i, t] of [1.02, 1.2, 1.38, 1.58].entries()) { ping(x, t, 1750 + 220 * (i % 2), 0.28, 0.05, { bend: -0.28, bt: 0.07, att: 0.015 }); burst(x, t, 0.13, 0.3, 1720 + i, { f: 1100 + 500 * r(), q: 0.8, att: 0.03 }); } return x; }],
  wrench: [-20, () => { const x = buf(1.2); for (let k = 0; k < 9; k++) { const t = k * 0.058 + (k > 4 ? 0.13 : 0); burst(x, t, 0.006, 0.6, 1731 + k, { f: 2700, q: 1, att: 0.0004 }); strike(x, t, [[1830, 0.26, 0.009], [3410, 0.14, 0.006]], 0.8, 1740 + k); } strike(x, 0.78, [[812, 0.6, 0.085], [1905, 0.42, 0.07], [3330, 0.25, 0.05], [5120, 0.1, 0.03]], 0.9, 1750); burst(x, 0.78, 0.02, 0.5, 1751, { f: 1400, q: 0.7, att: 0.0005 }); return x; }],
  sparkle: [-29, () => { const x = buf(0.66), r = rng(1771); burst(x, 0, 0.64, 0.35, 1772, { type: 'hp', f: 4200, q: 0.6, att: 0.06, curve: 0.5 }); for (let i = 0; i < 70; i++) burst(x, 0.6 * r(), 0.003 + 0.005 * r(), 0.2 + 0.8 * r() ** 2, 1773 + i, { f: 3200 + 5600 * r(), q: 1.5, att: 0.0003 }); return x; }],
  brolly: [-20, () => { const x = buf(0.5); strike(x, 0, [[1560, 0.35, 0.014], [2870, 0.2, 0.01]], 0.9, 1761); burst(x, 0.03, 0.17, 0.6, 1762, { f: 480, f2: 1500, q: 0.6, att: 0.06, curve: 0.9 }); burst(x, 0.19, 0.1, 1, 1763, { f: 300, q: 0.6, att: 0.002 }); ping(x, 0.19, 82, 0.8, 0.05, { bend: 0.4 }); return x; }],
  shop_door: [-22, () => { const x = buf(1.5); burst(x, 0, 0.42, 0.5, 921, { f: 520, f2: 1150, q: 0.9, att: 0.1, curve: 1.1 }); burst(x, 0.05, 0.3, 0.16, 922, { f: 3600, q: 0.8, att: 0.09, curve: 1.2 }); chime(x, 0.12, note(88), 0.5, 0.4); chime(x, 0.3, note(84), 0.5, 0.55); return x; }],
  cash: [-15, () => { const x = buf(1.6), r = rng(931); burst(x, 0, 0.03, 0.8, 932, { f: 900, q: 0.9, att: 0.0005 }); ping(x, 0, 150, 0.8, 0.03, { bend: 0.5 }); strike(x, 0.05, [[2637, 0.8, 0.30], [3951, 0.45, 0.22], [5274, 0.3, 0.16], [7040, 0.14, 0.08]], 0.8, 933); strike(x, 0.17, [[3520, 0.8, 0.42], [5274, 0.4, 0.26], [7902, 0.16, 0.12]], 0.75, 934); for (let i = 0; i < 9; i++) ping(x, 0.24 + 0.34 * r(), 3800 + 3600 * r(), 0.16 * r() + 0.05, 0.03 + 0.03 * r(), { att: 0.0006 }); return room(x, { time: 0.5, mix: 0.1, bright: 6000 }); }],
};
function noiseBand(n, seed, f, q) { const g = gauss(seed), x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = g(); return biquad(x, 'bp', f, q); }

/** Exhaust pops: a steep pressure step through a short pipe, with a scattering of late crackle. Seeds differ in size and timing. */
function pop(seed) {
  const r = rng(hash('pop' + seed)), x = buf(0.42), f0 = 95 + 70 * r(), n = seed % 3 === 0 ? 3 : seed % 3;
  for (let i = 0, t = 0; i < n; i++) { const a = i ? 0.35 + 0.5 * r() : 1; burst(x, t, 0.045 + 0.05 * r(), a * 1.5, 400 + seed * 10 + i, { type: 'lp', f: 2600 + 2200 * r(), f2: 500, q: 0.8, att: 0.0003, curve: 3.5 }); ping(x, t, f0 * (1 + 0.2 * r()), a * 1.1, 0.032, { bend: 1.3, bt: 0.008, att: 0.0006 }); ping(x, t, f0 * 3.1, a * 0.5, 0.02, { bend: 0.4, bt: 0.01 }); t += 0.024 + 0.05 * r(); }
  const d = S(0.0031); for (let i = d; i < x.length; i++) x[i] -= 0.42 * x[i - d]; // tailpipe
  for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * 1.3);
  return biquad(x, 'hp', 60);
}
for (let i = 1; i <= 6; i++) SHOTS['pop' + i] = [-13, () => pop(i)];

export const SHOT_IDS = Object.keys(SHOTS);
/** Loudest 50 ms, roughly weighted towards what the ear hears, in dB. */
function loudness(x) { const y = biquad(biquad(Float32Array.from(x), 'hp', 90, 0.6), 'hs', 1700, 0.7, 4), w = Math.min(y.length, S(0.05)); let s = 0, m = 0; for (let i = 0; i < y.length; i++) { s += y[i] * y[i]; if (i >= w) s -= y[i - w] * y[i - w]; if (s > m) m = s; } return 10 * Math.log10(m / w + 1e-12); }
/** Build a one-shot: { channels:[Float32Array...] }, level matched, trimmed and peak limited to 0.97. */
export function* buildShot(id) {
  const [level, make] = SHOTS[id]; let ch = make(); if (ch.next) ch = yield* ch; yield;
  ch = ch.x ? yield* reverb(ch) : [ch]; yield;
  const mono = ch.length > 1 ? ch[0].map((v, i) => (v + ch[1][i]) / 2) : ch[0], g = Math.pow(10, (level + 6 - loudness(mono)) / 20);
  let end = 0; for (const x of ch) { scale(x, g); for (let i = x.length - 1; i > end; i--) if (Math.abs(x[i]) > 0.0004) { end = i; break; } }
  ch = ch.map(x => { const y = x.slice(0, Math.min(x.length, end + 400)); for (let i = 0; i < y.length; i++) { const a = Math.abs(y[i]); if (a > 0.7) y[i] = Math.sign(y[i]) * (0.7 + 0.27 * Math.tanh((a - 0.7) / 0.27)); } return fade(y, 0.0002, 0.008); });
  return { channels: ch, sr: SR };
}

// ---- loops -------------------------------------------------------------------------------------------------
/** Slow random curve around a loop, 0..1, with roughly `rate` wobbles per second. */
function wander(n, seed, rate, sr = SR) {
  const secs = n / sr, K = Math.max(2, Math.round(rate * secs)), r = rng(seed), p = [], q = [], out = new Float32Array(n); let m = 0;
  for (let k = 1; k <= K; k++) { p.push(r() * TAU); q.push((0.4 + r()) / Math.sqrt(k)); m += q[k - 1] * q[k - 1]; }
  m = 1 / Math.sqrt(m * 0.5 || 1);
  const step = 64; const pts = new Float32Array(n / step + 1); for (let i = 0; i < pts.length; i++) { let v = 0; const u = (i * step / n) % 1; for (let k = 1; k <= K; k++) v += q[k - 1] * Math.sin(TAU * k * u + p[k - 1]); pts[i] = v * m; }
  for (let i = 0; i < n; i++) { const j = i / step | 0, f = (i % step) / step; out[i] = clamp(0.5 + 0.22 * lerp(pts[j], pts[j + 1], f), 0, 1); }
  return out;
}
/** noiseLoop in steps, so a long one never holds the thread. */
function* nl(n, seed, mag, rms = 0.2, sr = SR) {
  const g = gauss(seed), re = new Float64Array(n), im = new Float64Array(n);
  for (let k = 1; k < n / 2; k++) { if (!(k & 32767)) yield; const m = mag(k * sr / n), a = g() * m, b = g() * m; re[k] = a; im[k] = b; re[n - k] = a; im[n - k] = -b; }
  yield; const plan = fft(n); yield; plan.inverse(re, im); yield;
  const out = Float32Array.from(re); return scale(out, rms / (rmsOf(out) || 1));
}
/** Scatter short grains around a loop: rate per second, each a noisy tick with its own pitch, size and length. */
function* grains(n, seed, rate, make, sr = SR) {
  const x = new Float32Array(n), r = rng(seed), count = Math.round(rate * n / sr);
  for (let c = 0; c < count; c++) { if (c % 300 === 299) yield; const at = r() * n | 0, g = make(r), len = g.length; for (let i = 0; i < len; i++) x[(at + i) % n] += g[i]; }
  return x;
}
const click = (f, d, a, sr = SR) => r => { const F = f[0] * Math.pow(f[1] / f[0], r()), D = d[0] + (d[1] - d[0]) * r(), A = a * Math.pow(r(), 2.2), n = Math.round(D * 5 * sr), y = new Float32Array(n), p = r() * TAU; for (let i = 0; i < n; i++) { const t = i / sr; y[i] = A * Math.exp(-t / D) * (Math.sin(TAU * F * t + p) + 0.7 * (r() - 0.5)) * Math.min(1, i / 6); } return y; };
/** Tone with a wandering pitch that still closes on itself: total phase is rounded to whole turns. */
function wobbleTone(n, f, depth, seed, rate, wave, sr = SR) {
  const w = wander(n, seed, rate, sr), x = new Float32Array(n); let tot = 0; for (let i = 0; i < n; i++) tot += f * (1 + depth * (w[i] - 0.5) * 2) / sr;
  const k = Math.round(tot) / tot; let p = 0; for (let i = 0; i < n; i++) { p += f * (1 + depth * (w[i] - 0.5) * 2) / sr * k; x[i] = wave(TAU * p); } return x;
}
/** One bubble or drop: it rings a little higher as it closes. */
const drop = (f, d, a) => r => { const F = f[0] * Math.pow(f[1] / f[0], r()), D = d[0] + (d[1] - d[0]) * r(), A = a * Math.pow(r(), 2.6), b = 0.25 + 0.7 * r(), n = Math.round(D * 5 * HALF), y = new Float32Array(n); let p = 0; for (let i = 0; i < n; i++) { const t = i / HALF; p += TAU * F * (1 + b * Math.min(1.6, t / D / 2)) / HALF; y[i] = A * Math.exp(-t / D) * Math.sin(p) * Math.min(1, i / 14); } return y; };
const mixIn = (x, y, a) => { for (let i = 0; i < x.length; i++) x[i] += a * y[i]; return x; };
const N16 = 65536, N17 = 131072, N18 = 262144, HALF = SR / 2;

const LOOPS = {
  // Tyres on tarmac: stick-slip squeal in two pitches, the scrub under it, the hiss of a wet slide.
  squeal_a: () => squeal(N17, 770, 1), squeal_b: () => squeal(N17, 1090, 2),
  scrub: function* () { const x = yield* nl(N17, 41, f => bell(f, 300, 1.1) + 0.35 * bell(f, 1100, 0.8)), w = wander(N17, 42, 14), j = wander(N17, 43, 55); for (let i = 0; i < N17; i++) x[i] *= 0.35 + 0.8 * w[i] + 0.7 * j[i]; return [x, 0.2]; },
  wet: function* () { const x = yield* nl(N17, 51, f => bell(f, 2700, 1.7) + 0.3 * bell(f, 6500, 0.9)), w = wander(N17, 52, 9); for (let i = 0; i < N17; i++) x[i] *= 0.6 + 0.8 * w[i]; return [x, 0.16]; },
  // Rolling and sliding on everything else
  roll_asphalt: function* () { const x = yield* nl(N17, 61, f => 1.6 * bell(f, 105, 1) + bell(f, 760, 0.95) + 0.26 * bell(f, 2300, 1.1)), w = wander(N17, 62, 6); for (let i = 0; i < N17; i++) x[i] *= 0.8 + 0.4 * w[i]; return [x, 0.18]; },
  roll_gravel: function* () { const x = yield* grains(N17, 71, 900, click([700, 5200], [0.0012, 0.005], 1)); yield; mixIn(x, yield* grains(N17, 72, 60, click([260, 900], [0.004, 0.012], 2.2)), 1); mixIn(x, yield* nl(N17, 73, f => bell(f, 170, 1.1) + 0.4 * bell(f, 1500, 1.2)), 0.7); return [x, 0.19]; },
  roll_dirt: function* () { const x = yield* nl(N17, 81, f => 1.5 * bell(f, 130, 1.2) + 0.7 * bell(f, 620, 1) + 0.2 * bell(f, 2600, 1)), w = wander(N17, 82, 20); for (let i = 0; i < N17; i++) x[i] *= 0.45 + 1.1 * w[i]; mixIn(x, yield* grains(N17, 83, 260, click([420, 2300], [0.002, 0.008], 1)), 0.32); return [x, 0.19]; },
  roll_grass: function* () { const x = yield* nl(N17, 91, f => bell(f, 160, 1) + 0.55 * bell(f, 3300, 1.1)), w = wander(N17, 92, 13); for (let i = 0; i < N17; i++) x[i] *= 0.4 + 1.2 * w[i]; mixIn(x, yield* grains(N17, 93, 90, click([1800, 5200], [0.003, 0.01], 0.8)), 0.25); return [x, 0.17]; },
  roll_sand: function* () { const x = yield* nl(N17, 101, f => 0.8 * bell(f, 140, 1) + bell(f, 2100, 1.4)), w = wander(N17, 102, 7); for (let i = 0; i < N17; i++) x[i] *= 0.6 + 0.8 * w[i]; return [x, 0.17]; },
  roll_snow: function* () { const x = yield* nl(N17, 111, f => bell(f, 190, 1) + 0.6 * bell(f, 1250, 0.9)), w = wander(N17, 112, 24); for (let i = 0; i < N17; i++) x[i] *= 0.3 + 1.4 * w[i] * w[i]; mixIn(x, yield* grains(N17, 113, 420, click([900, 2600], [0.0015, 0.006], 1)), 0.3); return [x, 0.17]; },
  roll_water: function* () { const x = yield* nl(N17, 121, f => bell(f, 480, 1.4) + 0.7 * bell(f, 3000, 1.2)), w = wander(N17, 122, 11); for (let i = 0; i < N17; i++) x[i] *= 0.35 + 1.2 * w[i]; mixIn(x, yield* grains(N17, 123, 160, click([380, 1500], [0.004, 0.016], 1)), 0.4); return [x, 0.19]; },
  // Air over the car
  rush: function* () { const x = yield* nl(N17, 131, f => bell(f, 210, 1.5) + 0.42 * bell(f, 950, 1.3) + 0.1 * bell(f, 3800, 1.2)), w = wander(N17, 132, 3), b = wander(N17, 133, 16); for (let i = 0; i < N17; i++) x[i] *= 0.65 + 0.5 * w[i] + 0.25 * b[i]; return [x, 0.18]; },
  // Forced induction
  whistle: function* () { const n = N16, x = wobbleTone(n, 5200, 0.006, 141, 9, p => Math.sin(p) + 0.12 * Math.sin(2 * p)); mixIn(x, yield* nl(n, 142, f => bell(f, 5200, 0.12) + 0.22 * bell(f, 4200, 0.9)), 2.2); return [x, 0.15]; },
  // Twin-screw blower, pitched for 4000 crank rpm: meshes 9.5 times per turn. Whole cycles, so it can be locked to the engine.
  blower: function* () { const n = N16, cyc = Math.round(n / SR * 4000 / 120), re = new Float64Array(n), im = new Float64Array(n), r = rng(151), g = gauss(152); for (let h = 1; h <= 9; h++) { const b = 19 * cyc * h, a = [0, 1, 0.75, 0.36, 0.42, 0.2, 0.16, 0.1, 0.08, 0.05][h]; if (b >= n / 2) break; const p = r() * TAU; re[b] = a * Math.cos(p); im[b] = a * Math.sin(p); for (const s of [-4, -2, 2, 4]) { const q = r() * TAU; re[b + s * cyc] = 0.13 * a * Math.cos(q); im[b + s * cyc] = 0.13 * a * Math.sin(q); } for (let k = -4; k <= 4; k++) if (k) { re[b + k] += 0.1 * a * g() / Math.abs(k); im[b + k] += 0.1 * a * g() / Math.abs(k); } } for (let k = 1; k < n / 2; k++) { const f = k * SR / n, m = 0.007 * bell(f, 1500, 1.6); re[k] += m * g(); im[k] += m * g(); re[n - k] = re[k]; im[n - k] = -im[k]; } fft(n).inverse(re, im); return [Float32Array.from(re), 0.16]; },
  // Drive inverter: switching tones that stay put while the motor sweeps past them
  inverter: function* () { const n = N16, x = new Float32Array(n), r = rng(155); for (const [f, a] of [[4800, 1], [5040, 0.3], [4560, 0.3], [9600, 0.24], [2400, 0.12]]) mixIn(x, wobbleTone(n, f * (1 + 0.004 * r()), 0.0012, 156 + f, 6, p => Math.sin(p)), a); mixIn(x, yield* nl(n, 158, f => bell(f, 5200, 0.7)), 0.25); return [x, 0.12]; },
  // Rev limiter: a control curve, 0 while firing and 1 while the spark is cut
  cutter: function* () { const n = N16, x = new Float32Array(n), r = rng(161), cuts = 25; for (let c = 0; c < cuts; c++) { const a = (c + 0.16 * r()) / cuts * n, w = n / cuts * (0.42 + 0.14 * r()), e = 90; for (let i = 0; i < w; i++) x[(a + i | 0) % n] = Math.min(1, i / e, (w - i) / e); } return [x, 0]; },
  // Planes: the fan and the compressor of a jet whine, its exhaust roars, two propellers drone and drift past each other, a rotor beats the air.
  jet_fan: function* () { const n = N17, x = new Float32Array(n); for (const [f, a, d, h] of [[2900, 1, 0.0022, 0.3], [2236, 0.55, 0.003, 0.2], [4180, 0.3, 0.0018, 0], [724, 0.16, 0.004, 0.5]]) { mixIn(x, wobbleTone(n, f, d, 241 + f, 7, p => Math.sin(p) + h * Math.sin(2 * p + 0.7)), a); yield; } mixIn(x, yield* nl(n, 246, f => bell(f, 2900, 0.16) + 0.7 * bell(f, 2236, 0.16) + 0.35 * bell(f, 4180, 0.2) + 0.16 * bell(f, 1900, 1.6), 0.45), 1); const w = wander(n, 247, 5); for (let i = 0; i < n; i++) x[i] *= 0.75 + 0.5 * w[i]; return [x, 0.14]; },
  jet_roar: function* () { const n = N18, x = yield* nl(n, 251, f => 1.25 * bell(f, 95, 1.15) + bell(f, 330, 1.25) + 0.34 * bell(f, 1250, 1.3) + 0.08 * bell(f, 4000, 1.1), 0.2, HALF); yield; const w = wander(n, 252, 1.3, HALF), v = wander(n, 253, 17, HALF), c = wander(n, 254, 60, HALF); for (let i = 0; i < n; i++) x[i] *= 0.45 + 0.5 * w[i] + 0.45 * v[i] + 0.6 * c[i] * c[i]; return [x, 0.2, HALF]; },
  prop: function* () {
    const n = N17, re = new Float64Array(n), im = new Float64Array(n), r = rng(261), g = gauss(262), k0 = Math.round(102 * n / SR);
    for (const [k, a] of [[k0, 1], [k0 + 1, 0.85]]) for (let h = 1; h <= 26; h++) { const b = k * h, A = a * Math.pow(h, -0.62) * Math.exp(-h / 9) * (h === 1 ? 1.25 : 1), p = 1.1 * (r() - 0.5) + h * 0.4 * (a < 1); re[b] += A * Math.cos(p); im[b] += A * Math.sin(p); for (const j of [-2, -1, 1, 2]) { re[b + j] += 0.09 * A * g() / Math.abs(j); im[b + j] += 0.09 * A * g() / Math.abs(j); } }
    yield; const plan = fft(n); yield; plan.inverse(re, im); yield; const x = Float32Array.from(re); scale(x, 0.2 / rmsOf(x)); const y = yield* nl(n, 263, f => bell(f, 520, 1.3) + 0.5 * bell(f, 2100, 1.2)); for (let i = 0; i < n; i++) x[i] += 0.55 * y[i] * (0.3 + 1.1 * (0.5 + 0.5 * Math.cos(TAU * k0 * i / n)) ** 3); return [x, 0.19];
  },
  rotor: function* () {
    const n = N17, beats = 44, x = yield* nl(n, 271, f => bell(f, 420, 1.2) + 0.4 * bell(f, 1500, 1)), y = new Float32Array(n), r = rng(272); for (let i = 0; i < n; i++) { const u = (i * beats / n) % 1; x[i] *= 0.16 + 1.5 * Math.exp(-(((u - 0.13) / 0.1) ** 2)); }
    for (let b = 0; b < beats; b++) { const at = Math.round((b + 0.012 * r()) * n / beats), a = 0.8 + 0.35 * r(); let p = 0; for (let i = 0; i < 5600; i++) { const t = i / SR; p += TAU * (60 + 78 * Math.exp(-t / 0.012)) / SR; y[(at + i) % n] += a * Math.sin(p) * Math.exp(-t / 0.03) * Math.min(1, t / 0.0025) * Math.min(1, (5600 - i) / 900); } } yield;
    mixIn(y, x, 1.5); mixIn(y, wobbleTone(n, 88 * beats / 44, 0.0015, 273, 4, p => Math.sin(p) + 0.6 * Math.sin(2 * p + 0.5) + 0.45 * Math.sin(3 * p + 1) + 0.3 * Math.sin(5 * p)), 0.09); return [y, 0.2];
  },
  // The cable car: a big motor that hums, tyres that whirr along the beam, and the clatter of a grip that runs over one roller after the other
  lift: function* () { const n = N17, x = new Float32Array(n), w = wander(n, 281, 2); for (const [f, a] of [[50, 0.8], [100, 1], [150, 0.4], [200, 0.45], [300, 0.22], [412, 0.16], [618, 0.1]]) mixIn(x, wobbleTone(n, f, 0.001, 282 + f, 3, p => Math.sin(p)), a); yield; const y = yield* nl(n, 289, f => bell(f, 900, 0.9) + 0.35 * bell(f, 2600, 1)), r = rng(290), secs = n / SR, beats = Math.round(secs * 9); for (let i = 0; i < n; i++) x[i] = x[i] * (0.8 + 0.3 * w[i]) + 1.5 * y[i] * (0.5 + 0.8 * (0.5 + 0.5 * Math.sin(TAU * beats * i / n)) ** 3); r(); return [x, 0.12]; },
  lift_roll: function* () { const n = N17, x = yield* nl(n, 291, f => bell(f, 110, 1.1) + 0.4 * bell(f, 520, 1)), r = rng(292), secs = n / SR, hits = Math.round(secs * 8.4); for (let h = 0; h < hits; h++) { const at = Math.round((h + 0.05 * r()) * n / hits), a = 0.7 + 0.5 * r(); for (let i = 0; i < 2600; i++) { const t = i / SR; x[(at + i) % n] += a * (2.6 * Math.sin(TAU * 92 * t) * Math.exp(-t / 0.018) + 0.7 * Math.sin(TAU * 640 * t) * Math.exp(-t / 0.006)) * Math.min(1, t / 0.0012); } } return [x, 0.18]; },
  // Places and weather, at half rate because nothing in them needs the top octave
  wind: function* () { const n = N18, x = yield* nl(n, 171, f => bell(f, 230, 1.5) + 0.2 * bell(f, 1100, 1), 0.2, HALF), y = yield* nl(n, 172, f => bell(f, 620, 0.35), 0.2, HALF); yield; const w = wander(n, 173, 0.6, HALF), u = wander(n, 174, 0.9, HALF); for (let i = 0; i < n; i++) x[i] = x[i] * (0.3 + 1.3 * w[i] * w[i]) + 0.55 * y[i] * u[i] * u[i] * u[i]; return [x, 0.15, HALF]; },
  sea: function* () { const n = N18, x = new Float32Array(n), lo = yield* nl(n, 181, f => bell(f, 180, 1.6), 0.2, HALF), hi = yield* nl(n, 182, f => bell(f, 1500, 1.9), 0.2, HALF); yield; const secs = n / HALF, r = rng(183), T = [0.2, 3.4, 5.9, 9.1]; for (const t0 of T) { yield; const a = 0.7 + 0.5 * r(); for (let i = 0; i < n; i++) { let t = i / HALF - t0; if (t < 0) t += secs; const e = a * (t < 1.1 ? (t / 1.1) ** 2 : Math.exp(-(t - 1.1) / 1.5)), b = a * (t < 1.25 ? (t / 1.25) ** 5 : Math.exp(-(t - 1.25) / 1.15)); x[i] += lo[i] * (0.8 * e) + hi[i] * 1.1 * b; } } for (let i = 0; i < n; i++) x[i] += 0.32 * lo[i] + 0.1 * hi[i]; for (const [t, p] of [[2.3, 1], [2.75, 0.94], [7.4, 1.08]]) gull(x, t, p, 0.13); return [x, 0.14, HALF]; },
  city: function* () { const n = N18, x = yield* nl(n, 191, f => bell(f, 95, 1.3) + 0.35 * bell(f, 480, 1.2) + 0.08 * bell(f, 1900, 1), 0.2, HALF), r = rng(192); const w = wander(n, 193, 0.5, HALF); for (let i = 0; i < n; i++) x[i] *= 0.7 + 0.5 * w[i]; for (let c = 0; c < 5; c++) { yield; const t0 = r() * n, d = (1.6 + 1.6 * r()) * HALF, f = 420 + 500 * r(), y = yield* nl(n, 195 + c, q => bell(q, f, 0.9), 0.2, HALF); for (let i = 0; i < n; i++) { let t = i - t0; if (t > n / 2) t -= n; if (t < -n / 2) t += n; x[i] += 0.55 * y[i] * Math.exp(-((t / d) ** 2) * 3); } } mixIn(x, wobbleTone(n, 119.9, 0.002, 199, 0.4, p => Math.sin(p) + 0.4 * Math.sin(2 * p), HALF), 0.035); return [x, 0.14, HALF]; },
  birds: () => birds(N18),
  crickets: function* () { const n = N18, x = new Float32Array(n), r = rng(211), secs = n / HALF; for (let c = 0; c < 9; c++) { const f = 3900 + 1500 * r(), per = secs / Math.round(secs / (0.36 + 0.3 * r())), a = 0.25 + 0.75 * r(), puls = 3 + (r() * 3 | 0), t0 = r() * per; for (let t = t0; t < secs + t0 - 0.001; t += per) { if (r() < 0.12) continue; for (let k = 0; k < puls; k++) { const o = (t + k * 0.031) * HALF, m = Math.round(0.017 * HALF), fk = f * (1 + 0.012 * k); for (let i = 0; i < m; i++) x[Math.round(o + i) % n] += a * Math.sin(TAU * fk * i / HALF) * Math.sin(Math.PI * i / m); } } } yield; const y = yield* nl(n, 212, f => bell(f, 4600, 0.25), 0.2, HALF), w = wander(n, 213, 2, HALF); for (let i = 0; i < n; i++) x[i] += y[i] * 0.3 * w[i]; return [x, 0.1, HALF]; },
  rain: function* () { const n = N18, x = yield* nl(n, 221, f => bell(f, 5200, 1.9) + 0.35 * bell(f, 700, 1.3)); yield; mixIn(x, yield* grains(n, 222, 520, click([1600, 7800], [0.0008, 0.0035], 1)), 0.55); mixIn(x, yield* grains(n, 223, 45, click([500, 1500], [0.003, 0.009], 1.4)), 0.5); return [x, 0.14]; },
  crowd: () => crowd(N18),
  // Tall Pines: a river that falls 58 metres, the same river on its way through stones, a fire of split logs, small waves on a jetty, and a lake full of frogs.
  falls: function* () { const n = N18, x = yield* nl(n, 241, f => 0.95 * bell(f, 105, 1.2) + 0.8 * bell(f, 480, 1.6) + 0.3 * bell(f, 3000, 1.6)), y = yield* nl(n, 242, f => bell(f, 820, 1.2)); yield; const w = wander(n, 243, 1.1), u = wander(n, 244, 6); for (let i = 0; i < n; i++) x[i] = x[i] * (0.8 + 0.4 * w[i]) + 0.8 * y[i] * u[i] * u[i]; mixIn(x, yield* grains(n, 245, 190, click([900, 5600], [0.002, 0.007], 1)), 0.3); return [x, 0.16]; },
  brook: function* () { const n = N18, x = yield* nl(n, 251, f => bell(f, 640, 1.5) + 0.3 * bell(f, 3400, 1.2), 0.2, HALF); yield; const w = wander(n, 252, 1.6, HALF); for (let i = 0; i < n; i++) x[i] *= 0.24 + 0.3 * w[i]; mixIn(x, yield* grains(n, 253, 58, drop([330, 1500], [0.011, 0.034], 1.15), HALF), 0.95); mixIn(x, yield* grains(n, 254, 5, drop([190, 420], [0.03, 0.06], 1.5), HALF), 0.9); return [x, 0.1, HALF]; },
  fire: function* () {
    const n = N18, x = yield* nl(n, 261, f => bell(f, 135, 1.2) + 0.22 * bell(f, 700, 1.2)), y = yield* nl(n, 262, f => bell(f, 5200, 1.2)); yield; const w = wander(n, 263, 7), u = wander(n, 264, 1.3); for (let i = 0; i < n; i++) x[i] = x[i] * (0.18 + 0.9 * w[i] * w[i]) + 0.10 * y[i] * (0.4 + u[i]);
    const r = rng(265); mixIn(x, yield* grains(n, 266, 24, click([1300, 7600], [0.0006, 0.0028], 1.5)), 0.9); for (let c = 0; c < 9; c++) { yield; /* a log cracks: one snap and its small change */ let t = r() * n | 0; for (let k = 0; k < 5 + r() * 9; k++) { const g = click([700, 4200], [0.001, 0.005], k ? 1.4 : 2.6)(r); for (let i = 0; i < g.length; i++) x[(t + i) % n] += g[i]; t += Math.round((0.006 + 0.06 * r()) * SR); } } return [x, 0.075];
  },
  lap: function* () { const n = N18, x = new Float32Array(n), lo = yield* nl(n, 271, f => bell(f, 420, 1.3), 0.2, HALF), secs = n / HALF, r = rng(272); yield; for (let c = 0; c < 8; c++) { const t0 = secs * (c + 0.7 * r()) / 8, a = 0.4 + 0.6 * r(), d = 0.35 + 0.4 * r(); for (let i = 0; i < n; i++) { let t = i / HALF - t0; if (t < 0) t += secs; x[i] += lo[i] * a * (t < d ? (t / d) ** 1.6 : Math.exp(-(t - d) / 0.5)); } } mixIn(x, yield* grains(n, 273, 7, drop([240, 800], [0.018, 0.045], 1), HALF), 0.6); return [x, 0.07, HALF]; },
  frogs: function* () {
    const n = N18, x = new Float32Array(n), r = rng(281), secs = n / HALF, put = (t, m, f) => { const o = Math.round(t * HALF); for (let i = 0; i < m; i++) x[(o + i) % n] += f(i / HALF, i / m); };
    // peepers on the reeds: one short whistle after the other, each with its own pitch and patience
    for (let c = 0; c < 7; c++) { yield; const f = 2650 + 560 * r(), per = secs / Math.round(secs / (0.62 + 0.5 * r())), a = 0.10 + 0.24 * r(), off = r() * per; for (let t = off; t < secs + off - 0.001; t += per) { if (r() < 0.16) continue; let p = 0; put(t + 0.05 * r(), Math.round(0.11 * HALF), (s, u) => { p += TAU * f * (0.985 + 0.05 * u) / HALF; return a * Math.sin(Math.PI * u) ** 0.8 * Math.sin(p); }); } }
    // and two old ones who only say something now and then: a plucked string and a jug
    for (const [f, a, per, m, d] of [[205, 0.55, 2.95, 0.34, 0.055], [92, 0.8, 5.9, 0.62, 0.17]]) for (let t = 0.8; t < secs - 0.7; t += per * (0.8 + 0.4 * r())) for (let k = 0; k < (f < 100 ? 2 : 1 + r() * 2.4); k++) put(t + k * (f < 100 ? 0.75 : 0.3), Math.round(m * HALF), (s, u) => { let v = 0; for (let h = 1; h < 9; h++) v += Math.sin(TAU * f * h * (1 - 0.05 * u) * s + h) / (1 + Math.abs(h - (f < 100 ? 3 : 2.4))); return a * 0.42 * v * Math.min(1, s / 0.012) * Math.exp(-s / d) * (1 - u); });
    const y = x.slice(); for (const [d, g] of [[0.09, 0.22], [0.17, 0.16], [0.29, 0.10]]) { const o = Math.round(d * HALF); for (let i = 0; i < n; i++) x[(i + o) % n] += g * y[i]; } return [x, 0.07, HALF];
  },
};
function* squeal(n, f, seed) {
  // Rubber sticks and lets go hundreds of times a second. The pitch hunts, the grip flickers, and the body of the car rounds it off.
  const saw = p => Math.sin(p) + 0.5 * Math.sin(2 * p + 0.6) + 0.34 * Math.sin(3 * p + 1.1) + 0.16 * Math.sin(4 * p) + 0.09 * Math.sin(5 * p);
  const x = wobbleTone(n, f, 0.09, 11 + seed, 6, saw), y = wobbleTone(n, f * 1.043, 0.11, 21 + seed, 9, saw); yield; const w = wander(n, 31 + seed, 7), v = wander(n, 35 + seed, 38), h = yield* nl(n, 39 + seed, q => bell(q, f * 1.6, 0.9) + 0.25 * bell(q, f * 5, 0.8));
  for (let i = 0; i < n; i++) x[i] = (x[i] * (0.35 + w[i]) + y[i] * (1.1 - w[i])) * (0.35 + 1.1 * v[i]) * 0.85 + h[i] * (0.7 + 1.3 * v[i]);
  shapeLoop(x, q => (q < 150 ? q / 150 : 1) / Math.sqrt(1 + (q / 5200) ** 4)); return [x, 0.17];
}
function gull(x, t0, pitch, a) { const n = x.length, d = Math.round(0.42 * HALF); let p = 0; for (let i = 0; i < d; i++) { const u = i / d, f = pitch * (900 + 620 * Math.sin(Math.PI * Math.min(1, u * 1.5)) - 260 * u); p += TAU * f / HALF; const e = Math.sin(Math.PI * u) ** 0.7; x[(Math.round(t0 * HALF) + i) % n] += a * 0.2 * e * (Math.sin(p) + 0.7 * Math.sin(2 * p) + 0.5 * Math.sin(3 * p) + 0.3 * Math.sin(4 * p)); } }
function* birds(n) {
  const x = new Float32Array(n), r = rng(201), secs = n / HALF;
  const chirp = (t, d, f0, f1, a, shape = 1, trill = 0) => { const m = Math.round(d * HALF), o = Math.round(t * HALF); let p = 0; for (let i = 0; i < m; i++) { const u = i / m, f = f0 * Math.pow(f1 / f0, Math.pow(u, shape)) * (1 + trill * Math.sin(TAU * 28 * i / HALF)); p += TAU * f / HALF; x[(o + i) % n] += a * Math.sin(Math.PI * u) ** 0.8 * (Math.sin(p) + 0.12 * Math.sin(2 * p)); } };
  for (let c = 0; c < 17; c++) {
    if (c % 6 === 5) yield;
    const t = secs * (c + r()) / 17, a = 0.12 + 0.88 * r() ** 2, kind = r() * 5 | 0;
    if (kind === 0) for (let k = 0; k < 4 + r() * 4; k++) chirp(t + k * 0.085, 0.06, 4900 - k * 130, 3500 - k * 90, a * (1 - k * 0.08));
    else if (kind === 1) { chirp(t, 0.16, 2900, 3150, a); chirp(t + 0.21, 0.24, 2450, 2380, a * 0.9); }
    else if (kind === 2) for (let k = 0; k < 9; k++) chirp(t + k * 0.052, 0.034, 5600, 6500, a * 0.55);
    else if (kind === 3) { chirp(t, 0.3, 3300, 4300, a * 0.8, 0.6, 0.05); chirp(t + 0.36, 0.14, 4600, 2900, a); }
    else for (let k = 0; k < 3; k++) { chirp(t + k * 0.2, 0.07, 3700, 4700, a * 0.8); chirp(t + k * 0.2 + 0.08, 0.06, 4300, 3300, a * 0.7); }
  }
  // the same birds, further off, by way of the trees
  const y = x.slice(); for (const [d, g] of [[0.047, 0.26], [0.083, 0.2], [0.131, 0.15], [0.197, 0.1]]) { const o = Math.round(d * HALF); for (let i = 0; i < n; i++) x[(i + o) % n] += g * y[i]; }
  mixIn(x, yield* nl(n, 202, f => bell(f, 1900, 1.6), 0.2, HALF), 0.07); return [x, 0.075, HALF];
}
/** People who whoop, clap and whistle for a moment. */
function shouting(secs, seed, voices, claps) {
  const x = buf(secs + 0.4), r = rng(seed), V = [[760, 1180], [640, 1050], [820, 1500], [560, 960]]; for (let c = 0; c < voices; c++) {
    const t0 = 0.42 * r() * r() * secs, len = (0.5 + 0.9 * r()) * Math.min(1.5, secs * 0.45), f = (r() < 0.5 ? 165 + 60 * r() : 270 + 130 * r()), i0 = S(t0), n = Math.min(S(len), x.length - i0), y = new Float32Array(n), rise = 0.25 + 0.5 * r(), a = 0.35 + 0.65 * r(), wob = 4 + 3 * r(); let p = r();
    for (let i = 0; i < n; i++) { const u = i / n; p += f * (1 + rise * Math.sin(Math.PI * Math.min(1, u * 1.25)) + 0.02 * Math.sin(TAU * wob * i / SR)) / SR; const s = p - Math.floor(p); y[i] = Math.sin(Math.PI * u) ** 0.7 * ((s < 0.34 ? Math.sin(Math.PI * s / 0.34) ** 2 : 0) - 0.17 + 0.07 * (r() - 0.5)); }
    const v = V[r() * V.length | 0], z = y.slice(), w = y.slice(); biquad(y, 'bp', v[0] * (0.9 + 0.25 * r()), 4.5); biquad(z, 'bp', v[1] * (0.9 + 0.25 * r()), 6); biquad(w, 'bp', 2700, 5); for (let i = 0; i < n; i++) x[i0 + i] += a * (y[i] + 0.7 * z[i] + 0.25 * w[i]);
  }
  const k = 0.16 / rmsOf(x); scale(x, k); for (let c = 0; c < claps; c++) burst(x, 0.1 + (secs - 0.4) * r(), 0.018 + 0.012 * r(), 0.10 + 0.22 * r(), seed + 40 + c, { f: 900 + 900 * r(), q: 1.2, att: 0.0006 });
  for (let c = 0; c < voices / 12; c++) { const t = 0.2 + r() * secs * 0.5, f = 2300 + 700 * r(); ping(x, t, f, 0.10, 0.09, { bend: -0.25, bt: 0.05, att: 0.02 }); ping(x, t + 0.2, f * 1.15, 0.12, 0.16, { bend: 0.18, bt: 0.09, att: 0.02 }); } fade(x, 0, 0.5); return room(x, { time: 0.8, mix: 0.14, bright: 3600 });
}
function* crowd(n) {
  // Thirty voices chatting, whooping and clapping. Each is a buzzing source through two vowel resonances, gated by syllables.
  const x = new Float32Array(n), r = rng(231), V = [[730, 1090], [530, 1840], [390, 1990], [570, 840], [440, 1020], [660, 1720]];
  for (let c = 0; c < 30; c++) {
    if (c % 2) yield;
    const y = new Float32Array(n + 4000), base = r() < 0.5 ? 105 + 50 * r() : 185 + 90 * r(), whoop = c % 6 === 0; let t = Math.floor(r() * 6000), p = r();
    while (t < n) { const len = Math.floor(HALF * (whoop ? 0.55 + 0.5 * r() : 0.09 + 0.16 * r())), f = base * (0.85 + 0.4 * r()) * (whoop ? 1.7 : 1), a = 0.4 + r(); for (let i = 0; i < len && t + i < y.length; i++) { const u = i / len; p += f * (whoop ? 1 + 0.5 * Math.sin(Math.PI * u) : 1.06 - 0.14 * u) / HALF; const s = p - Math.floor(p); y[t + i] += a * Math.sin(Math.PI * u) * ((s < 0.32 ? Math.sin(Math.PI * s / 0.32) ** 2 : 0) - 0.16 + 0.05 * (r() - 0.5)); } t += len + Math.floor(HALF * (whoop ? 1.6 * r() + 0.8 : r() < 0.18 ? 0.5 * r() : 0.03 * r())); }
    const v = V[r() * V.length | 0], z = y.slice(); biquad(y, 'bp', v[0] * (0.92 + 0.2 * r()), 5, 0, HALF); biquad(z, 'bp', v[1] * (0.92 + 0.2 * r()), 7, 0, HALF); const g = (whoop ? 1.5 : 1) * (0.35 + 0.65 * r());
    for (let i = 0; i < y.length; i++) x[i % n] += g * (y[i] + 0.55 * z[i]);
  }
  const k = 0.12 / rmsOf(x); scale(x, k); mixIn(x, yield* grains(n, 232, 52, q => click([900, 1700], [0.003, 0.007], 1.3, HALF)(q), HALF), 0.35);
  const w = wander(n, 233, 0.35, HALF); for (let i = 0; i < n; i++) x[i] *= 0.7 + 0.6 * w[i];
  mixIn(x, yield* nl(n, 234, f => bell(f, 560, 1.1), 0.2, HALF), 0.16); return [x, 0.14, HALF];
}
export const LOOP_IDS = Object.keys(LOOPS);
/** Build a loop: { channels:[Float32Array], sr }. Control loops (level 0) are left as drawn. */
export function* buildLoop(id) {
  let made = LOOPS[id](); if (made.next) made = yield* made; yield;
  const [x, level, sr = SR] = made;
  if (level) { let m = 0; for (let i = 0; i < x.length; i++) m += x[i]; m /= x.length; for (let i = 0; i < x.length; i++) x[i] -= m; scale(x, level / rmsOf(x)); const p = peakOf(x); if (p > 0.98) for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > 0.6) x[i] = Math.sign(x[i]) * (0.6 + 0.38 * Math.tanh((a - 0.6) / 0.38)); } }
  return { channels: [x], sr };
}

/** Impulse response that gives a car its body: scattered reflections off the road and panels, different for each ear. */
export function buildBody(seed, { bright = 5200, size = 1 } = {}) {
  const n = 2048, out = [];
  for (let c = 0; c < 2; c++) {
    const g = gauss(hash('body' + seed) + c * 613), r = rng(hash('tap' + seed) + c * 17), h = new Float32Array(n); let lp = 0;
    for (let i = 40; i < n; i++) { lp += 0.42 * (g() - lp); h[i] = 0.075 * lp * Math.exp(-i / (330 * size)) * Math.min(1, (i - 40) / 80); }
    h[0] = 0.9; for (let k = 0; k < 5; k++) h[Math.round((60 + 520 * r()) * size)] += (r() < 0.6 ? -1 : 1) * (0.3 * r() + 0.08) * Math.exp(-k * 0.3);
    biquad(h, 'hs', bright, 0.7, -5); out.push(fade(h, 0.00001, 0.006));
  }
  return { channels: out, sr: SR };
}
