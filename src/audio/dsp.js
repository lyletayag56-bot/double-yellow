// Small DSP toolkit shared by every sound generator. No DOM and no Web Audio in here, so it runs the same
// in a Web Worker, on the main thread and in Node.
export const SR = 44100;
export const TAU = Math.PI * 2;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** Seeded uniform random numbers in 0..1 (mulberry32), so every build of a sound is identical. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Seeded normal random numbers, mean 0 and deviation 1. */
export function gauss(seed) {
  const r = typeof seed === 'function' ? seed : rng(seed);
  let spare = 0, has = false;
  return () => {
    if (has) { has = false; return spare; }
    let u, v, s;
    do { u = r() * 2 - 1; v = r() * 2 - 1; s = u * u + v * v; } while (s >= 1 || s === 0);
    const m = Math.sqrt(-2 * Math.log(s) / s);
    spare = v * m; has = true;
    return u * m;
  };
}
export function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return h >>> 0; }

// ---- FFT: in place, power of two, radix-4 passes with one radix-2 pass when needed ------------------------
class FFT {
  constructor(n) {
    this.n = n; this.bits = Math.log2(n) | 0;
    this.cos = new Float64Array(n); this.sin = new Float64Array(n);
    for (let i = 0; i < n; i++) { this.cos[i] = Math.cos(TAU * i / n); this.sin[i] = Math.sin(TAU * i / n); }
    this.rev = new Uint32Array(n);
    for (let i = 0; i < n; i++) { let r = 0; for (let b = 0, x = i; b < this.bits; b++) { r = (r << 1) | (x & 1); x >>= 1; } this.rev[i] = r; }
  }
  /** Forward transform, exp(-j). Pass (im, re) swapped for the inverse, then divide by n. */
  forward(re, im) {
    const n = this.n, rev = this.rev, C = this.cos, S = this.sin;
    for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    let len = 1;
    if (this.bits & 1) {
      for (let i = 0; i < n; i += 2) {
        const ar = re[i], ai = im[i], br = re[i + 1], bi = im[i + 1];
        re[i] = ar + br; im[i] = ai + bi; re[i + 1] = ar - br; im[i + 1] = ai - bi;
      }
      len = 2;
    }
    for (; len < n; len *= 4) {
      const step = n / (len * 4), l2 = len * 2, l3 = len * 3;
      for (let k = 0; k < len; k++) {
        const t1 = k * step, t2 = t1 * 2, t3 = t1 * 3;
        const c1 = C[t1], s1 = -S[t1], c2 = C[t2], s2 = -S[t2], c3 = C[t3], s3 = -S[t3];
        for (let i = k; i < n; i += len * 4) {
          // Bit-reversed order swaps the middle two quarters of a radix-4 butterfly.
          const i1 = i + len, i2 = i + l2, i3 = i + l3;
          const ar = re[i], ai = im[i];
          const br = re[i2] * c1 - im[i2] * s1, bi = re[i2] * s1 + im[i2] * c1;
          const cr = re[i1] * c2 - im[i1] * s2, ci = re[i1] * s2 + im[i1] * c2;
          const dr = re[i3] * c3 - im[i3] * s3, di = re[i3] * s3 + im[i3] * c3;
          const pr = ar + cr, pi = ai + ci, qr = ar - cr, qi = ai - ci;
          const ur = br + dr, ui = bi + di, vr = br - dr, vi = bi - di;
          re[i] = pr + ur; im[i] = pi + ui;
          re[i1] = qr + vi; im[i1] = qi - vr;
          re[i2] = pr - ur; im[i2] = pi - ui;
          re[i3] = qr - vi; im[i3] = qi + vr;
        }
      }
    }
  }
  inverse(re, im) {
    this.forward(im, re);
    const k = 1 / this.n;
    for (let i = 0; i < this.n; i++) { re[i] *= k; im[i] *= k; }
  }
}
const plans = new Map();
export function fft(n) { let p = plans.get(n); if (!p) plans.set(n, p = new FFT(n)); return p; }

/**
 * Filter a loop in place with an arbitrary magnitude curve mag(freqHz). Works on the whole buffer as one
 * period, so the result still loops without a seam. Length must be a power of two.
 */
export function shapeLoop(x, mag, sr = SR) {
  const n = x.length, re = Float64Array.from(x), im = new Float64Array(n), p = fft(n);
  p.forward(re, im);
  for (let k = 0; k <= n / 2; k++) {
    const g = mag(k * sr / n);
    re[k] *= g; im[k] *= g;
    if (k && k < n / 2) { re[n - k] *= g; im[n - k] *= g; }
  }
  p.inverse(re, im);
  for (let i = 0; i < n; i++) x[i] = re[i];
  return x;
}
// ---- Time-domain pieces used by the one-shot sounds --------------------------------------------------------
/** RBJ biquad run over a Float32Array in place. type: lp hp bp notch peak ls hs */
export function biquad(x, type, f, q = 0.707, gainDb = 0, sr = SR) {
  const [b0, b1, b2, a1, a2] = biquadCoefs(type, f, q, gainDb, sr);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i], y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y;
  }
  return x;
}
export function biquadCoefs(type, f, q = 0.707, gainDb = 0, sr = SR) {
  const w = TAU * clamp(f, 5, sr * 0.49) / sr, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q), A = Math.pow(10, gainDb / 40);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
  else if (type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
  else if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
  else if (type === 'notch') { b0 = 1; b1 = -2 * c; b2 = 1; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
  else if (type === 'peak') { b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * c; a2 = 1 - al / A; }
  else {
    const r = 2 * Math.sqrt(A) * al, k = type === 'ls' ? 1 : -1;
    b0 = A * ((A + 1) - k * (A - 1) * c + r); b1 = k * 2 * A * ((A - 1) - k * (A + 1) * c); b2 = A * ((A + 1) - k * (A - 1) * c - r);
    a0 = (A + 1) + k * (A - 1) * c + r; a1 = k * -2 * ((A - 1) + k * (A + 1) * c); a2 = (A + 1) + k * (A - 1) * c - r;
  }
  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}
/** State-variable filter with a cutoff that can move every sample. mode: lp bp hp */
export function sweepFilter(x, mode, cutoff, q = 1, sr = SR) {
  let a = 0, b = 0; const k = 1 / q, fixed = typeof cutoff === 'number';
  let g = 0;
  for (let i = 0; i < x.length; i++) {
    if (!fixed || i === 0) g = Math.tan(Math.PI * clamp(fixed ? cutoff : cutoff(i / sr, i), 10, sr * 0.46) / sr);
    const v = x[i], h = 1 / (1 + g * (g + k)), v3 = v - b, v1 = h * (a + g * v3), v2 = b + g * v1;
    a = 2 * v1 - a; b = 2 * v2 - b;
    x[i] = mode === 'lp' ? v2 : mode === 'bp' ? v1 * k : v - k * v1 - v2;
  }
  return x;
}
export function peakOf(x) { let m = 0; for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > m) m = a; } return m; }
export function rmsOf(x) { let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i]; return Math.sqrt(s / x.length); }
export function scale(x, k) { for (let i = 0; i < x.length; i++) x[i] *= k; return x; }
export function normalise(x, peak = 0.9) { const m = peakOf(x); return m > 0 ? scale(x, peak / m) : x; }
/** Short raised-cosine fades so a one-shot never starts or ends on a step. */
export function fade(x, inS = 0.001, outS = 0.01, sr = SR) {
  const a = Math.min(x.length, Math.round(inS * sr)), b = Math.min(x.length, Math.round(outS * sr));
  for (let i = 0; i < a; i++) x[i] *= 0.5 - 0.5 * Math.cos(Math.PI * i / a);
  for (let i = 0; i < b; i++) x[x.length - 1 - i] *= 0.5 - 0.5 * Math.cos(Math.PI * i / b);
  return x;
}
