// Engine loops from a physical-style model. Nothing here is recorded or drawn by hand:
//   1. gas flow through each exhaust valve (choked blowdown, then the piston pushing out what is left),
//   2. one pulse per firing event, in the real order and spacing, each a little early/late and strong/weak,
//   3. reflections in the header primaries, one length per cylinder, summed per bank,
//   4. pressure waves that steepen on their way down the pipe (this is where rasp comes from),
//   5. collector, muffler and tailpipe resonances, turbulence riding on the pulses,
//   6. intake runners breathing on their own strokes, and a block that ticks and knocks.
// Every loop holds a whole number of engine cycles and is filtered in the frequency domain, so there is no seam.
import { SR, TAU, clamp, lerp, rng, gauss, hash, fft, rmsOf, peakOf } from './dsp.js';

/*
 fire   crank angle of each firing event inside a 720 degree cycle
 bank   which exhaust the event goes down (0 or 1)
 prim   header primary length in metres for that cylinder. Unequal lengths give a flat-four its rumble
 amp    fixed strength of that cylinder
 vd     litres per cylinder. p: cylinder pressure in bar when the exhaust valve opens at full load
 evo    exhaust valve opening, degrees after firing. dur: how long it stays open
 rasp   how far waves steepen. hiss: turbulence. muff/leak: muffler corner in Hz and what gets past it
 pipe   collector and tailpipe lengths in metres
 intake level, runner length. knock/tick: block noise from combustion and from the valve gear
 rad    corner of the tailpipe's rising radiation curve: low keeps the bass, high makes it scream
 bal    how loud the far exhaust is against the near one. far: its extra length. lag: its delay in ms. skew: its lag in degrees
 grit   how hard the loud end of the range saturates
 vary   cycle-to-cycle spread at idle. cam: extra lope at idle. pop: overrun crackle baked into the loops
 on/off reference speeds, in rpm, for the full-load and closed-throttle loops
*/
const base = { vd: 0.5, p: 4.6, evo: 135, dur: 250, rasp: 0.7, hiss: 0.5, muff: 930, leak: 0.16, pipe: [1.5, 0.75], intake: 0.5, runner: 0.38, knock: 0.35, tick: 0.35, vary: 0.13, cam: 0, pop: 0.35, skew: 0, grit: 0.4, rad: 560, bal: 0.85, far: 1.1, lag: 0.8, modes: [1150, 1850, 2700, 3900] };
export const LAYOUTS = {
  i3: { ...base, fire: [0, 240, 480], bank: [0, 0, 0], prim: [0.36, 0.42, 0.38], amp: [1, 0.93, 1.05], vd: 0.36, p: 4.4, rasp: 0.75, muff: 1400, leak: 0.18, pipe: [1.2, 0.5], intake: 0.75, runner: 0.33, knock: 0.45, tick: 0.45, vary: 0.15, rad: 640, on: [850, 1350, 2000, 2850, 3900, 5200, 6700, 8400], off: [850, 1320, 2060, 3220, 5010, 7810], modes: [1400, 2150, 3100, 4600] },
  i4: { ...base, fire: [0, 180, 360, 540], bank: [0, 0, 0, 0], prim: [0.46, 0.4, 0.42, 0.48], amp: [1, 0.95, 1.04, 0.97], rasp: 1.1, muff: 1900, leak: 0.26, pipe: [1.2, 0.48], intake: 0.65, rad: 760, p: 5.2, dur: 242, on: [800, 1300, 1950, 2800, 3850, 5150, 6700, 8500], off: [800, 1260, 2000, 3160, 5000, 7900] },
  f4: { ...base, fire: [0, 180, 360, 540], bank: [0, 0, 1, 1], prim: [0.55, 0.62, 0.98, 1.12], amp: [1.08, 0.9, 1, 0.84], skew: 5, p: 5.4, rasp: 0.85, muff: 1400, leak: 0.2, pipe: [1.7, 0.7], intake: 0.45, vary: 0.16, rad: 640, on: [750, 1200, 1800, 2600, 3600, 4800, 6200, 7900], off: [750, 1180, 1870, 2950, 4650, 7350] },
  i6: { ...base, fire: [0, 120, 240, 360, 480, 600], bank: [0, 1, 0, 1, 0, 1], prim: [0.62, 0.58, 0.6, 0.63, 0.57, 0.61], amp: [1, 0.97, 1.03, 0.96, 1.02, 0.98], p: 5, rasp: 1.05, muff: 1400, leak: 0.24, pipe: [1.7, 0.6], intake: 0.6, runner: 0.42, on: [750, 1200, 1800, 2600, 3600, 4800, 6300, 8200], off: [750, 1190, 1900, 3020, 4800, 7630] },
  v6: { ...base, fire: [0, 120, 240, 360, 480, 600], bank: [0, 1, 0, 1, 0, 1], prim: [0.5, 0.78, 0.55, 0.84, 0.52, 0.8], amp: [1.06, 0.88, 1, 0.9, 1.04, 0.86], skew: 7, p: 5.4, rasp: 1.1, muff: 1400, leak: 0.26, pipe: [1.35, 0.6], intake: 0.5, on: [800, 1300, 1950, 2800, 3850, 5150, 6700, 8600], off: [800, 1270, 2010, 3180, 5050, 8000] },
  f6: { ...base, fire: [0, 120, 240, 360, 480, 600], bank: [0, 1, 0, 1, 0, 1], prim: [0.42, 0.5, 0.44, 0.52, 0.41, 0.49], amp: [1.05, 0.92, 1, 0.94, 1.04, 0.9], skew: 11, vd: 0.62, p: 4.7, rasp: 1.0, muff: 1470, leak: 0.3, rad: 800, bal: 0.72, far: 1.1, lag: 0.7, pipe: [0.7, 0.42], intake: 0.85, runner: 0.36, tick: 0.55, on: [800, 1300, 1950, 2850, 4000, 5400, 7100, 9100], off: [800, 1280, 2060, 3290, 5280, 8460], modes: [1300, 2050, 2950, 4300] },
  v8x: { ...base, fire: [0, 90, 180, 270, 360, 450, 540, 630], bank: [0, 1, 0, 1, 1, 0, 1, 0], prim: [0.72, 0.68, 0.84, 0.76, 0.9, 0.7, 0.8, 0.88], amp: [1, 0.96, 0.9, 1.06, 0.92, 1.05, 1, 0.94], vd: 0.78, p: 4.9, rasp: 0.95, muff: 1500, leak: 0.26, pipe: [1.9, 0.85], intake: 0.5, runner: 0.45, knock: 0.3, vary: 0.2, cam: 0.3, pop: 0.5, rad: 440, bal: 0.5, far: 1.3, lag: 1.6, on: [620, 1000, 1500, 2150, 2950, 3950, 5150, 6700], off: [620, 980, 1560, 2480, 3930, 6230], modes: [900, 1500, 2300, 3300] },
  v8f: { ...base, fire: [0, 90, 180, 270, 360, 450, 540, 630], bank: [0, 1, 0, 1, 0, 1, 0, 1], prim: [0.5, 0.47, 0.52, 0.49, 0.51, 0.46, 0.53, 0.48], amp: [1.03, 0.96, 1, 0.98, 1.02, 0.95, 1.01, 0.97], skew: 2, vd: 0.52, p: 4.6, rasp: 1.25, muff: 1880, leak: 0.4, rad: 1000, bal: 0.92, far: 1.014, lag: 0.08, pipe: [0.95, 0.45], intake: 0.7, runner: 0.26, vary: 0.12, on: [900, 1450, 2200, 3200, 4400, 5800, 7400, 9300], off: [900, 1420, 2230, 3500, 5500, 8650], modes: [1450, 2300, 3300, 4700] },
  v10: { ...base, fire: [0, 72, 144, 216, 288, 360, 432, 504, 576, 648], bank: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1], prim: [0.5, 0.46, 0.52, 0.48, 0.49, 0.53, 0.47, 0.51, 0.5, 0.45], amp: [1, 0.95, 1.03, 0.97, 1, 1.04, 0.96, 1.02, 0.98, 1], skew: 0.8, vd: 0.52, p: 4.7, rasp: 1.2, muff: 2020, leak: 0.42, rad: 1050, bal: 0.95, far: 1.008, lag: 0.04, pipe: [0.9, 0.42], intake: 0.8, runner: 0.25, vary: 0.11, on: [850, 1400, 2150, 3150, 4350, 5700, 7300, 9100], off: [850, 1350, 2130, 3380, 5340, 8460], modes: [1400, 2250, 3200, 4600] },
  v12: { ...base, fire: [0, 60, 120, 180, 240, 300, 360, 420, 480, 540, 600, 660], bank: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1], prim: [0.52, 0.5, 0.54, 0.51, 0.53, 0.49, 0.55, 0.5, 0.52, 0.48, 0.54, 0.51], amp: [1, 0.97, 1.02, 0.98, 1.01, 0.96, 1.02, 0.99, 1, 0.97, 1.03, 0.98], skew: 0.5, vd: 0.54, p: 4.6, rasp: 1.05, muff: 1720, leak: 0.36, rad: 1000, bal: 0.96, far: 1.006, lag: 0.02, pipe: [1.1, 0.5], intake: 0.9, runner: 0.27, vary: 0.1, on: [800, 1300, 2000, 2950, 4100, 5450, 7050, 8900], off: [800, 1280, 2040, 3250, 5190, 8280], modes: [1350, 2150, 3050, 4400] },
  rotary: { ...base, rotary: true, fire: [0, 180, 360, 540], bank: [0, 0, 0, 0], prim: [0.42, 0.5, 0.42, 0.5], amp: [1.03, 0.97, 1.03, 0.97], vd: 0.65, p: 7.2, evo: 118, dur: 285, rasp: 1.5, hiss: 0.8, muff: 1650, leak: 0.45, rad: 900, pipe: [1.25, 0.55], intake: 0.8, runner: 0.3, knock: 0.12, tick: 0.1, vary: 0.24, cam: 0.45, pop: 0.8, on: [900, 1450, 2200, 3200, 4400, 5850, 7500, 9400], off: [900, 1420, 2230, 3520, 5550, 8740] },
  // motorcycles: a slow uneven vee, an even parallel twin and a single
  v2: { ...base, fire: [0, 315], bank: [0, 1], prim: [0.85, 0.98], amp: [1.05, 0.92], vd: 0.95, p: 5.4, dur: 262, rasp: 0.75, muff: 1050, leak: 0.34, pipe: [1.6, 0.6], intake: 0.55, runner: 0.42, knock: 0.7, tick: 0.8, vary: 0.24, cam: 0.25, pop: 0.8, rad: 420, bal: 0.45, far: 1.25, lag: 1.4, on: [560, 860, 1260, 1760, 2380, 3140, 4060, 5300], off: [560, 860, 1320, 2030, 3120, 4800], modes: [820, 1420, 2250, 3400] },
  p2: { ...base, fire: [0, 360], bank: [0, 1], prim: [0.62, 0.66], amp: [1, 0.95], vd: 0.55, p: 5.0, rasp: 1.0, muff: 1500, leak: 0.34, pipe: [1.3, 0.55], intake: 0.8, runner: 0.36, knock: 0.6, tick: 0.9, vary: 0.2, pop: 0.6, rad: 560, bal: 0.8, on: [700, 1120, 1700, 2450, 3350, 4450, 5800, 7300], off: [700, 1120, 1790, 2860, 4580, 7000], modes: [1100, 1900, 2900, 4200] },
  s1: { ...base, fire: [0], bank: [0], prim: [0.55], amp: [1], vd: 0.42, p: 5.8, rasp: 1.35, hiss: 0.7, muff: 1700, leak: 0.42, pipe: [1.1, 0.4], intake: 0.9, runner: 0.28, knock: 0.7, tick: 0.8, vary: 0.2, pop: 0.7, rad: 700, on: [1000, 1650, 2500, 3500, 4700, 6200, 8000, 10200], off: [1000, 1600, 2560, 4100, 6500, 9800], modes: [1300, 2250, 3400, 4900] },
  // slow-turning fours and sixes: compression ignition, so the block clatters louder than the pipe
  i4d: { ...base, fire: [0, 180, 360, 540], bank: [0, 0, 0, 0], prim: [0.4, 0.36, 0.38, 0.42], amp: [1, 0.9, 1.07, 0.95], vd: 0.6, p: 4.6, rasp: 0.2, hiss: 0.45, muff: 620, leak: 0.1, pipe: [1.7, 0.95], intake: 0.4, runner: 0.5, knock: 2.3, tick: 0.9, vary: 0.07, pop: 0, rad: 430, on: [600, 880, 1230, 1680, 2230, 2900, 3700, 4700], off: [600, 890, 1310, 1940, 2870, 4250], modes: [1180, 1760, 2540, 3650, 5100] },
  i6d: { ...base, fire: [0, 120, 240, 360, 480, 600], bank: [0, 1, 0, 1, 0, 1], prim: [0.42, 0.4, 0.44, 0.41, 0.39, 0.43], amp: [1, 0.95, 1.04, 0.93, 1.05, 0.98], vd: 0.66, p: 4.7, rasp: 0.25, hiss: 0.45, muff: 640, leak: 0.1, pipe: [1.9, 0.9], intake: 0.4, runner: 0.5, knock: 1.9, tick: 0.7, vary: 0.06, pop: 0, rad: 400, on: [560, 830, 1180, 1620, 2160, 2830, 3640, 4900], off: [560, 850, 1280, 1930, 2900, 4400], modes: [1050, 1600, 2350, 3400, 4800] },
  ev: { ev: true, on: [1200, 3600, 8000, 15000], off: [1200, 1960, 3200, 5230, 8540, 13950] },
};
/** The names a car may use. Diesels are picked automatically for fours and sixes that never rev past 5200. */
export const LAYOUT_IDS = ['i3', 'i4', 'f4', 'i6', 'v6', 'f6', 'v8x', 'v8f', 'v10', 'v12', 'rotary', 'ev', 'v2', 'p2', 's1'];
export const BANK_IDS = [...LAYOUT_IDS, 'i4d', 'i6d'];
export const bankFor = (layout, redline) => (redline < 5200 && LAYOUTS[layout + 'd'] ? layout + 'd' : layout);
/** How bright a car should sound when nobody says: short-shifting engines are duller, high idles mean race cams, turbos muffle. */
export function toneFor(layout, redline, idle, turbo) {
  const l = LAYOUTS[layout]; if (l.ev || bankFor(layout, redline) !== layout) return 0.46;
  return clamp(0.56 + (redline / l.on[l.on.length - 1] - 0.92) * 1.3 + (idle - 850) * 0.0005 - 0.16 * turbo, 0.08, 0.92);
}
/** Firing (or, for the motor, electrical) events per crank turn. rpm / 60 times this is the note you hear. */
export const eventsPerRev = id => (id === 'ev' ? 8 : LAYOUTS[id].fire.length / 2);

const GAMMA = 1.33, GAS = 287, CRIT = Math.pow(2 / (GAMMA + 1), GAMMA / (GAMMA - 1));
const CHOKED = Math.sqrt(GAMMA) * Math.pow(2 / (GAMMA + 1), (GAMMA + 1) / (2 * (GAMMA - 1)));
function orifice(pr) {
  if (pr <= CRIT) return CHOKED;
  if (pr > 0.995) return (1 - pr) * 19.96; // straight line through equilibrium keeps the integration stable
  return Math.sqrt(2 * GAMMA / (GAMMA - 1) * (Math.pow(pr, 2 / GAMMA) - Math.pow(pr, (GAMMA + 1) / GAMMA)));
}
/** Mass flow out of one cylinder, one value per half degree of crank from the moment the valve cracks open. */
export function exhaustPulse(d, rpm, pEvo, tEvo) {
  const step = 0.5, n = Math.round(d.dur / step), q = new Float64Array(n + 1), sub = rpm < 2500 ? 6 : 3, dt = step / sub / (6 * rpm);
  const area = 1.05e-3 * Math.pow(d.vd / 0.5, 2 / 3) * (d.rotary ? 1.5 : 1), rod = 3.4;
  const vol = a => d.vd * 1e-3 * (1 / 9.5 + 0.5 * (1 + rod - Math.cos(a) - Math.sqrt(rod * rod - Math.sin(a) ** 2)));
  const p0 = pEvo * 1e5, v0 = vol(d.evo * Math.PI / 180), m0 = p0 * v0 / (GAS * tEvo), pb = 1.08e5, tb = 760;
  let m = m0;
  for (let i = 0; i <= n; i++) {
    // A ported (rotary) exhaust snaps open, a poppet valve ramps open.
    const u = i / n, lift = d.rotary ? Math.min(1, u * 9) * Math.pow(Math.max(0, Math.cos(u * Math.PI / 2)), 0.6) : Math.pow(Math.sin(Math.PI * u), 0.9);
    const v = vol((d.evo + i * step) * Math.PI / 180);
    let f = 0;
    for (let s = 0; s < sub; s++) {
      const p = p0 * Math.pow(m / m0 * v0 / v, GAMMA);
      if (p > pb) f = lift * area * p / Math.sqrt(GAS * tEvo * Math.pow(p / p0, (GAMMA - 1) / GAMMA)) * orifice(pb / p);
      else f = -lift * area * pb / Math.sqrt(GAS * tb) * orifice(p / pb);
      m = Math.max(m0 * 0.02, m - f * dt);
    }
    q[i] = f;
  }
  return q;
}

const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** One pulse after its trip through a header primary: the pulse itself plus inverted, duller echoes. Table runs at 8x rate. */
const OS = 8;
function primaryKernel(pulse, dur, rpm, prim, on) {
  const degPer = 6 * rpm / (SR * OS), len = Math.ceil(dur / degPer), c = on ? 610 : 500, gap = Math.round(2 * prim / c * SR * OS);
  const echoes = 5, k = new Float32Array(len + gap * echoes + 64), src = new Float32Array(k.length);
  for (let i = 0; i < len; i++) { const x = i * degPer * 2, j = x | 0; src[i] = j + 1 < pulse.length ? lerp(pulse[j], pulse[j + 1], x - j) : 0; }
  const a = 1 - Math.exp(-TAU * 2600 / (SR * OS)); let g = 1;
  for (let e = 0; e <= echoes; e++) {
    const o = e * gap; for (let i = 0; i + o < k.length; i++) k[i + o] += g * src[i];
    let y = 0; for (let i = 0; i < src.length; i++) { y += a * (src[i] - y); src[i] = y; }
    g *= on ? -0.44 : -0.36;
  }
  return k;
}
function addKernel(x, k, pos, amp) {
  const n = x.length, mask = n - 1, step = OS / 2; // x runs at 2x
  const i0 = Math.ceil(pos), f = Math.round((i0 - pos) * step), m = ((k.length - f) / step) | 0;
  for (let i = 0, j = f; i < m; i++, j += step) x[(i0 + i) & mask] += amp * k[j];
}
/** Loud parts of a wave travel faster, so fronts steepen. depth is the lead of a full-size peak, in samples. */
function steepen(x, depth) {
  const n = x.length, y = new Float64Array(n), pad = 4096; let mean = 0; for (let i = 0; i < n; i++) mean += x[i]; mean /= n;
  let pt = -Infinity, pv = 0;
  for (let i = -pad; i < n + pad; i++) {
    const v = x[i & (n - 1)] - mean; let t = i - clamp(depth * v, -pad / 2, pad / 2); if (t < pt + 0.02) t = pt + 0.02; // a shock: no overtaking
    if (t > 0 && pt < n) for (let j = Math.max(0, Math.ceil(pt)); j < t && j < n; j++) y[j] = pv + (v - pv) * (j - pt) / (t - pt);
    pt = t; pv = v;
  }
  return y;
}
/** Transfer functions for both exhausts, intake and block, sampled on the FFT bins of an n-sample loop. */
function* responses(d, n, on, seed) {
  const h = n / 2, C = () => [new Float64Array(h + 1), new Float64Array(h + 1)], out = { ex: [C(), C()], int: C(), mec: C() };
  // a short burst of scattered reflections: mostly shared, a little different for each exhaust
  const body = [0, 1].map(j => {
    const re = new Float64Array(n), im = new Float64Array(n), g = gauss(seed), u = gauss(seed + 7919 * (j + 1));
    re[0] = 1; for (let i = 24; i < 2200; i++) re[i] = (0.055 * g() + 0.02 * u()) * Math.exp(-i / 300) * Math.min(1, (i - 24) / 50);
    fft(n).forward(re, im); return [re, im];
  });
  yield;
  const cx = on ? 500 : 430, fm = d.muff * (on ? 1 : 0.72), leak = d.leak * (on ? 1 : 0.55);
  let ar, ai, t;
  const mul = (cr, ci) => { t = ar * cr - ai * ci; ai = ar * ci + ai * cr; ar = t; };
  const div = (cr, ci) => { const m = 1 / (cr * cr + ci * ci); t = (ar * cr + ai * ci) * m; ai = (ai * cr - ar * ci) * m; ar = t; };
  const high = (f, fc) => { const x = f / fc, m = 1 / (1 + x * x); mul(x * x * m, x * m); };
  const low = (f, fc) => { const x = f / fc, m = 1 / (1 + x * x); mul(m, -x * m); };
  for (let k = 1; k <= h; k++) {
    if (!(k & 8191)) yield;
    const f = k * SR / n;
    for (let j = 0; j < 2; j++) {
      // muffler plus what leaks past it, collector (stopped pipe), tailpipe (open pipe), radiation from the tip, body
      const lc = d.pipe[0] * (j ? d.far : 1), lt = d.pipe[1] * (j ? 1 + 1.1 * (d.far - 1) : 1), x = f / fm, m = 1 / (1 + x * x);
      ar = m + leak; ai = -x * m;
      let q = 0.42 * Math.exp(-f / 1500); t = TAU * f * 2 * lc / cx; div(1 + q * Math.cos(t), -q * Math.sin(t));
      q = 0.55 * Math.exp(-f / 2400); t = TAU * f * 2 * lt / cx; div(1 - q * Math.cos(t), q * Math.sin(t));
      high(f, d.rad); high(f, 30); low(f, 3800); low(f, 9000);
      mul(body[j][0][k], body[j][1][k]);
      if (j) { t = -TAU * f * d.lag * 1e-3; const g = d.bal; mul(g * Math.cos(t), g * Math.sin(t)); }
      out.ex[j][0][k] = ar; out.ex[j][1][k] = ai;
    }
    // intake: runner as a stopped pipe, soft top, a different reflection pattern
    ar = 1; ai = 0;
    const q = 0.62 * Math.exp(-f / 1700); t = TAU * f * 2 * d.runner / 345; div(1 + q * Math.cos(t), -q * Math.sin(t));
    low(f, 2300); low(f, 9000); high(f, 90); high(f, 260);
    mul(body[1][0][k], -body[1][1][k]);
    out.int[0][k] = ar; out.int[1][k] = ai;
    // block: a handful of ringing modes
    ar = 0; ai = 0;
    d.modes.forEach((fk, i) => { const u = f / fk, r = 1 - u * u, v = u / (4 + i), w = (1 - i * 0.17) / (r * r + v * v); ar += r * w * 0.1; ai -= v * w * 0.1; });
    high(f, 700); low(f, 9000);
    out.mec[0][k] = ar; out.mec[1][k] = ai;
  }
  return out;
}
const power = (re, im) => { let s = 0; for (let k = 1; k < re.length; k++) s += re[k] * re[k] + im[k] * im[k]; return Math.sqrt(s) || 1; };

/** Build one loop. on: 1 at full load, 0 with the throttle shut. Yields between heavy steps. */
function* engineLoop(d, want, on, seed, n, H) {
  const n2 = n * 2, cycles = Math.max(3, Math.round(n / SR * want / 120)), rpm = cycles * 120 * SR / n, per = n2 / cycles;
  const g = gauss(seed), r = rng(seed ^ 0x51ed), idle = 1 - smoothstep(750, 1700, rpm), N = d.fire.length;
  const pE = on ? d.p * lerp(0.6, 1, smoothstep(600, 2800, rpm)) * lerp(1, 0.88, smoothstep(6000, 9500, rpm)) : lerp(0.5, 1.8, idle);
  const pulse = exhaustPulse(d, rpm, pE, on ? 1280 : lerp(640, 950, idle));
  const ref = 0.23 * Math.pow(d.vd / 0.5, 2 / 3) * (d.rotary ? 2.6 : 1); for (let i = 0; i < pulse.length; i++) pulse[i] /= ref;
  const kern = d.prim.map(p => primaryKernel(pulse, d.dur, rpm, p, on));
  yield;
  const bank = [new Float64Array(n2), new Float64Array(n2)], intake = new Float64Array(n), block = new Float64Array(n);
  // slow periodic wander of timing and strength across the loop, on top of the per-event scatter
  const w1 = 1 + (r() * 2 | 0), w2 = 3 + (r() * 3 | 0), p1 = r() * TAU, p2 = r() * TAU, lope = Math.max(1, Math.round(cycles / lerp(2.4, 3.6, r()))), p3 = r() * TAU;
  const sAmp = (on ? 0.045 : 0.1) + idle * d.vary, sDeg = (on ? 0.55 : 1) + idle * 2.2;
  const knee = d.knock * (on ? 1 : lerp(0.2, 0.7, idle)), tick = d.tick * lerp(0.5, 1, clamp(rpm / 6000, 0, 1));
  for (let c = 0; c < cycles; c++) {
    if (c && !(c % 12)) yield;
    const u = c / cycles, drift = 1.3 * Math.sin(TAU * w1 * u + p1) + 0.8 * Math.sin(TAU * w2 * u + p2), swell = 1 + 0.03 * Math.sin(TAU * w2 * u + p1);
    const hunt = 1 + d.cam * idle * 0.55 * Math.sin(TAU * lope * u + p3);
    for (let e = 0; e < N; e++) {
      const deg = d.fire[e] + (d.bank[e] ? d.skew : 0) + drift + g() * sDeg;
      let a = d.amp[e] * swell * hunt * Math.max(0.15, 1 + g() * sAmp);
      if (idle > 0.3 && r() < d.cam * 0.16) a *= 0.3; // the odd weak fire from a big cam
      if (!on && rpm > 1500 && r() < d.pop * 0.1) a *= -(1 + 1.4 * r()); // unburnt charge lighting in the pipe; the loud ones are fired live by the voice
      addKernel(bank[d.bank[e]], kern[e], ((c * 720 + deg + d.evo) / 720 * per) % n2, a);
      // intake stroke: a pull of air from about 350 to 580 degrees after firing
      const s0 = (c * 720 + deg + 348) / 720 * per / 2, sl = 232 / 720 * per / 2, ia = -(1 + 0.06 * g());
      for (let i = Math.ceil(s0); i < s0 + sl; i++) { const v = Math.sin(Math.PI * (i - s0) / sl); intake[i & (n - 1)] += ia * v * Math.sqrt(v); }
      // block: combustion knock, exhaust and intake valves landing, injector
      for (const [at, lv] of [[14, knee * (1 + 0.35 * g())], [371, tick * (0.8 + 0.4 * g())], [584, tick * (0.8 + 0.4 * g())], [690, tick * 0.4 * (1 + 0.4 * g())]]) {
        const p = (c * 720 + deg + at) / 720 * per / 2, i = Math.floor(p), f = p - i;
        block[i & (n - 1)] += lv * (1 - f); block[(i + 1) & (n - 1)] += lv * f;
      }
    }
  }
  yield;
  // how far fronts lean over: 1 turns the steepest front of an average cycle vertical, more than that makes a shock
  let slope = 0, seen = 0;
  for (const x of bank) for (let c = 0; c < cycles; c++) { let m = 0; for (let i = Math.floor(c * per), e = Math.min(n2 - 1, i + per); i < e; i++) m = Math.max(m, x[i + 1] - x[i]); if (m > 0) { slope += m; seen++; } }
  const depth = (on ? (0.45 + d.rasp) * lerp(0.9, 1.15, smoothstep(1500, 6000, rpm)) : 0.35 + 0.5 * d.rasp) / (slope / seen);
  // turbulence rides on the flow, then the whole wave steepens on its way to the muffler
  for (const x of bank) {
    yield;
    let env = 0; const a = 1 - Math.exp(-TAU * 900 / (SR * 2)), hiss = d.hiss * (on ? lerp(0.14, 0.4, idle) : lerp(0.36, 0.6, idle));
    for (let pass = 0; pass < 2; pass++) for (let i = pass ? 0 : n2 - 2048; i < n2; i++) { env += a * (Math.abs(x[i]) - env); if (pass) x[i] += hiss * g() * Math.pow(env, 1.25); }
  }
  yield;
  const b0 = steepen(bank[0], depth); yield;
  const b1 = d.bank.includes(1) ? steepen(bank[1], depth) : new Float64Array(n2);
  yield;
  fft(n2).forward(b0, b1);
  yield;
  { let env = 0; for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) { env += 0.12 * (Math.abs(intake[i]) - env); if (pass) intake[i] += 0.55 * g() * env * env; } }
  fft(n).forward(intake, block);
  yield;
  // unpack the two real signals from each complex transform and apply the pipes
  const h = n / 2, eR = new Float64Array(h + 1), eI = new Float64Array(h + 1), iR = new Float64Array(h + 1), iI = new Float64Array(h + 1), mR = new Float64Array(h + 1), mI = new Float64Array(h + 1);
  const [[xr, xi], [yr, yi]] = H.ex, [nr, ni] = H.int, [kr, ki] = H.mec;
  for (let k = 1; k <= h; k++) {
    const q = n2 - k, ar = (b0[k] + b0[q]) / 2, ai = (b1[k] - b1[q]) / 2, br = (b1[k] + b1[q]) / 2, bi = (b0[q] - b0[k]) / 2;
    eR[k] = ar * xr[k] - ai * xi[k] + br * yr[k] - bi * yi[k]; eI[k] = ar * xi[k] + ai * xr[k] + br * yi[k] + bi * yr[k];
    const p = (n - k) & (n - 1), cr = (intake[k] + intake[p]) / 2, ci = (block[k] - block[p]) / 2, dr = (block[k] + block[p]) / 2, di = (intake[p] - intake[k]) / 2;
    iR[k] = cr * nr[k] - ci * ni[k]; iI[k] = cr * ni[k] + ci * nr[k];
    mR[k] = dr * kr[k] - di * ki[k]; mI[k] = dr * ki[k] + di * kr[k];
  }
  const ge = 1 / power(eR, eI), gi = d.intake * (on ? lerp(0.35, 0.6, smoothstep(1500, 6500, rpm)) : 0.16) / power(iR, iI);
  const gm = (on ? lerp(0.16, 0.07, smoothstep(1000, 5000, rpm)) : lerp(0.16, 0.24, idle)) * (d.knock + d.tick) * 1.4 / power(mR, mI);
  const oR = new Float64Array(n), oI = new Float64Array(n);
  for (let k = 1; k < h; k++) { oR[k] = eR[k] * ge + iR[k] * gi + mR[k] * gm; oI[k] = eI[k] * ge + iI[k] * gi + mI[k] * gm; oR[n - k] = oR[k]; oI[n - k] = -oI[k]; }
  fft(n).inverse(oR, oI);
  yield;
  // a little saturation, as a microphone near a loud pipe would give
  const out = new Float32Array(n); let s = 0; for (let i = 0; i < n; i++) s += oR[i] * oR[i];
  const pre = (on ? d.grit * lerp(0.75, 1, smoothstep(2000, 6000, rpm)) : 0.32) / Math.sqrt(s / n), bias = 0.2; let mean = 0;
  for (let i = 0; i < n; i++) mean += out[i] = Math.tanh(oR[i] * pre + bias);
  mean /= n; for (let i = 0; i < n; i++) out[i] -= mean;
  const k = Math.min(0.2 / rmsOf(out), 0.97 / peakOf(out)); for (let i = 0; i < n; i++) out[i] *= k;
  return { rpm, cycles, on: !!on, data: out };
}

/** Electric drive: pole-pass and slot orders of the motor, two gear meshes and a little bearing hiss, drawn straight into the spectrum. */
const EV_ON = [[1, 0.1], [2, 0.3], [4, 0.42], [6, 0.1], [8, 1], [12, 0.16], [16, 0.5], [23, 0.42], [24, 0.5], [32, 0.2], [46, 0.2], [48, 0.42], [69, 0.1], [72, 0.2], [96, 0.14]];
const EV_OFF = [[1, 0.08], [2, 0.16], [4, 0.22], [6, 0.22], [8, 0.7], [12, 0.34], [16, 0.22], [23, 0.6], [24, 0.2], [36, 0.2], [46, 0.3], [48, 0.18], [69, 0.12], [72, 0.08]];
function* evLoop(want, on, seed, n) {
  const cycles = Math.max(2, Math.round(n / SR * want / 120)), rpm = cycles * 120 * SR / n, re = new Float64Array(n), im = new Float64Array(n), g = gauss(seed), r = rng(seed ^ 77);
  const put = (bin, a, ph) => { if (bin < 1 || bin >= n / 2) return; re[bin] += a * Math.cos(ph); im[bin] += a * Math.sin(ph); };
  const housing = f => (0.35 + 1.1 * Math.exp(-(((f - 1150) / 520) ** 2)) + 0.8 * Math.exp(-(((f - 2600) / 800) ** 2)) + 0.5 * Math.exp(-(((f - 4700) / 1100) ** 2))) / Math.sqrt(1 + (f / 5200) ** 4) * Math.min(1, 0.5 + f / 700);
  for (const [order, lv] of on ? EV_ON : EV_OFF) {
    const bin = order * 2 * cycles, f = bin * SR / n, a = lv * housing(f), ph = (order * 2.399) % TAU; // same phase in every loop, so blends add up
    if (f > 11500) continue;
    put(bin, a, ph);
    for (let k = 1; k <= 7; k++) for (const s of [-1, 1]) put(bin + s * k, a * 0.2 * g() / k, r() * TAU); // slow flutter
    for (const s of [-2, 2, -4, 4]) put(bin + s * cycles, a * 0.055 * (0.6 + r()), r() * TAU); // shaft runout: one and two per turn
  }
  for (let k = 1; k < n / 2; k++) { const f = k * SR / n, m = (on ? 0.0032 : 0.0042) * Math.min(1, f / 250) / (1 + (f / 2400) ** 2); re[k] += m * g(); im[k] += m * g(); }
  for (let k = 1; k < n / 2; k++) { re[n - k] = re[k]; im[n - k] = -im[k]; }
  yield;
  fft(n).inverse(re, im);
  const data = Float32Array.from(re), k = 0.2 / rmsOf(data); for (let i = 0; i < n; i++) data[i] *= k;
  return { rpm, cycles, on: !!on, data };
}

/** Average cycle of a loop, resampled to m points, used to line loops up with each other. */
function meanCycle(l, m = 1024) {
  const o = new Float64Array(m), n = l.data.length, per = n / l.cycles;
  for (let i = 0; i < n; i++) o[((i % per) / per * m) | 0] += l.data[i];
  let s = 0; for (let i = 0; i < m; i++) s += o[i] * o[i]; s = 1 / Math.sqrt(s || 1); for (let i = 0; i < m; i++) o[i] *= s;
  return o;
}
/** Rotate loop b so its firing pattern coincides with loop a. Voices keep all loops phase locked, so blends then add up. */
function align(a, b) {
  const m = 1024, p = meanCycle(a, m), q = meanCycle(b, m); let best = -9, at = 0;
  for (let s = 0; s < m; s++) { let c = 0; for (let i = 0; i < m; i++) c += p[i] * q[(i + s) & (m - 1)]; if (c > best) { best = c; at = s; } }
  const n = b.data.length, shift = Math.round(at / m * n / b.cycles) % n;
  if (shift) { const c = b.data.slice(); for (let i = 0; i < n; i++) b.data[i] = c[(i + shift) % n]; }
  return best;
}
/** Generator: yields often, returns { id, loops:[{rpm, on, cycles, data}] } sorted by rpm within on and off. */
export function* buildEngineBank(id) {
  const d = LAYOUTS[id], loops = [], sizes = new Map(), seed = hash('engine/' + id);
  for (const on of [1, 0]) {
    const list = on ? d.on : d.off;
    for (let i = 0; i < list.length; i++) {
      const n = list[i] < 1250 && !d.ev ? 131072 : 65536, key = n + '/' + on;
      if (d.ev) { loops.push(yield* evLoop(list[i], on, seed + i * 977 + on * 31, n)); yield; continue; }
      if (!sizes.has(key)) sizes.set(key, yield* responses(d, n, on, seed));
      const l = yield* engineLoop(d, list[i], on, seed + i * 977 + on * 31, n, sizes.get(key));
      const prev = on ? loops[loops.length - 1] : loops.filter(x => x.on).reduce((a, b) => (Math.abs(Math.log(b.rpm / l.rpm)) < Math.abs(Math.log(a.rpm / l.rpm)) ? b : a));
      if (prev) l.match = align(prev, l);
      loops.push(l); yield;
    }
  }
  return { id, loops };
}
export function run(gen) { let r; do r = gen.next(); while (!r.done); return r.value; }
