// What stands in front hides what is behind. For one camera the land and the houses become a horizon: for every direction, and
// for every distance in that direction, how steep a line of sight may be and still end in the ground or in a wall before it gets
// that far. Whatever stays under that line cannot be seen and is not drawn. It is worked out anew for every picture, so nothing
// ever shows up late, and wherever it is not sure it says "in sight". No three.js in here: tools/test/occlude.test.mjs runs it.

import { N as SIDE, PX, X0, X1, Z0, Z1 } from '../world/size.js';
const N = 512, G = 8, M = N / G; // directions across the picture, and in groups of eight
/** How far the rings reach, in metres. */
const RINGS = (() => { const r = [4]; while (r[r.length - 1] < 7400) r.push(r[r.length - 1] + Math.max(2.5, r[r.length - 1] * .07)); return Float64Array.from(r); })(), K = RINGS.length, FAR = RINGS[K - 1];
/** The last ring that is not farther away than so many metres. */
const RING = (() => { const a = new Uint8Array(Math.ceil(FAR) + 2); for (let d = 0, j = 0; d < a.length; d++) { while (j < K - 1 && RINGS[j + 1] <= d) j++; a[d] = j; } return a; })();
const OPEN = -1e9;
/** With one view on screen: so far beside the picture (1 is a quarter turn) things still throw their shadows into the maps. */
export const SPARE = .1;

/** A direction as one number: 0 straight ahead, 1 to the right, -1 to the left, 2 and -2 behind. q to the right, f ahead. No trigonometry needed. */
const turn = (q, f) => f >= 0 ? q / ((q < 0 ? -q : q) + f || 1e-9) : q >= 0 ? 2 - q / (q - f) : -2 + q / (q + f);

/** The lowest ground in squares of 10 m, 20 m, 40 m … Each square counts its own edge, so nothing drawn inside it can lie lower, however coarse. */
export class Lowlands {
  constructor(H) {
    const n = this.n = SIDE; this.H = H; this.L = []; const S = 4; let sz = n / S, a = new Float32Array(sz * sz);
    for (let j = 0; j < sz; j++) for (let i = 0; i < sz; i++) { let m = 1e9; for (let y = 0; y <= S; y++) { const w = Math.min(n - 1, j * S + y) * n; for (let x = 0; x <= S; x++) { const h = H[w + Math.min(n - 1, i * S + x)]; if (h < m) m = h; } } a[j * sz + i] = m - .02; }
    this.L.push(a); this.sz = sz; this._up();
  }
  _up() { this.L.length = 1; let sz = this.sz, a = this.L[0]; while (sz > 8) { const o = sz, p = a; sz >>= 1; a = new Float32Array(sz * sz); for (let j = 0; j < sz; j++) for (let i = 0; i < sz; i++) { const k = j * 2 * o + i * 2; a[j * sz + i] = Math.min(p[k], p[k + 1], p[k + o], p[k + o + 1]); } this.L.push(a); } }
  /** Where the ground is cut open (the way into a tunnel) it hides nothing. */
  open(points) { const a = this.L[0], sz = this.sz; for (const [x, z] of points) { const u = this.u(x) / 4, v = this.v(z) / 4; for (const i of [Math.floor(u - .1), Math.floor(u + .1)]) for (const j of [Math.floor(v - .1), Math.floor(v + .1)]) if (i >= 0 && j >= 0 && i < sz && j < sz) a[j * sz + i] = OPEN; } this._up(); }
  /** Metres to height samples, eastwards and southwards. */
  u(x) { return (x - X0) / PX - .5; }
  v(z) { return (z - Z0) / PX - .5; }
  /** Lowest ground in a rectangle, at squares of 10 · 2^l metres. */
  low(x0, z0, x1, z1, l) {
    const a = this.L[l], sz = this.sz >> l, k = 1 / (4 << l); let i0 = Math.floor(this.u(x0) * k), i1 = Math.floor(this.u(x1) * k), j0 = Math.floor(this.v(z0) * k), j1 = Math.floor(this.v(z1) * k), m = 1e9; if (i0 < 0 || j0 < 0 || i1 >= sz || j1 >= sz) return OPEN;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const h = a[j * sz + i]; if (h < m) m = h; } return m;
  }
  height(x, z) { const n = this.n, H = this.H, u = Math.min(n - 1.001, Math.max(0, this.u(x))), v = Math.min(n - 1.001, Math.max(0, this.v(z))), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * n + i; return (H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + n] * (1 - a) + H[k + n + 1] * a) * b; }
}

export class Horizon {
  /** land: Lowlands. walls: [{ x, z, hx, hz, yaw, y0, y1, ox, oz }], solid blocks that stand on the ground and are drawn as such. ox, oz: half the size of the widest part below. */
  constructor(land, walls = []) {
    this.land = land; this.on = false; this.H = new Float32Array(N * K); this.B = new Float32Array(N * K); this.L = new Float32Array(M * K); this.T = new Float32Array(M * K); this.ex = new Float64Array(N + 1); this.ez = new Float64Array(N + 1); this.ti = new Float64Array(N + 1); this.to = new Float64Array(N + 1); this.asked = this.gone = this.rim = 0; this.setWalls(walls);
  }
  setWalls(W) { const n = this.nw = W.length, A = this.W = new Float64Array(n * 10); W.forEach((w, i) => A.set([w.x, w.z, w.hx - .03, w.hz - .03, Math.cos(w.yaw), Math.sin(w.yaw), w.y1 - .03, Math.hypot(w.hx, w.hz), w.ox ?? w.hx, w.oz ?? w.hz], i * 10)); }
  /**
   * Look at the world from here. p: the camera. f, u: where it looks and which way is up for it (unit vectors). tx, ty: half the picture's
   * width and height at one metre. r0: up to how many metres the ground is drawn at its finest. reach: how far houses count.
   */
  look(p, f, u, tx, ty, r0 = 150, reach = 700) {
    this.on = false; this.asked = this.gone = 0; const cx = this.cx = p.x, cy = this.cy = p.y, cz = this.cz = p.z, land = this.land; if (!(cy > land.height(cx, cz) + .05)) return null; /* under the ground, in a tunnel */
    // the picture's own directions: ahead and to the right on the map
    let l = Math.hypot(f.x, f.z), full = false; const rx = f.y * u.z - f.z * u.y, ry = f.z * u.x - f.x * u.z, rz = f.x * u.y - f.y * u.x; if (l < .05) { full = true; l = 1; this.fx = 0; this.fz = 1; } else { this.fx = f.x / l; this.fz = f.z / l; } const fx = this.fx, fz = this.fz, qx = this.qx = -fz, qz = this.qz = fx;
    let a = 9, b = -9; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const x = f.x + rx * tx * i + u.x * ty * j, z = f.z + rz * tx * i + u.z * ty * j, t = turn(x * qx + z * qz, x * fx + z * fz); if (t < a) a = t; if (t > b) b = t; }
    { /* straight up or down in the picture: it shows every direction */ const d = Math.abs(f.y); if (d > .02 && Math.abs(ry) <= tx * d * 1.02 && Math.abs(u.y) <= ty * d * 1.02) full = true; } if (full || b - a > 3) { a = -2; b = 2; } const e = (b - a) / N; if (!(a <= -2 && b >= 2)) { a -= e; b += e; } const w = this.w = (b - a) / N, t0 = this.t0 = a; this.full = full; this.iw = 1 / w;
    const { ex, ez, H, B, L, T, W, ti, to } = this; for (let i = 0; i <= N; i++) { const t = t0 + w * i, s = t < 0 ? -1 : 1, m = t * s, q = m <= 1 ? t : s * (2 - m), g = 1 - m, k = 1 / Math.sqrt(q * q + g * g); ex[i] = (qx * q + fx * g) * k; ez[i] = (qz * q + fz * g) * k; }
    this._land(r0); B.fill(OPEN); const near = 1.5, wide = w * 2 > .05 ? Math.cos(w * 2) : 1 - w * w * 2;
    for (let i = 0, k = 0; i < this.nw; i++, k += 10) {
      const dx = W[k] - cx, dz = W[k + 1] - cz, R = W[k + 7], d2 = dx * dx + dz * dz; if (d2 > (reach + R) * (reach + R)) continue; const F = dx * fx + dz * fz; if (!this.full && F < -R) continue; const hx = W[k + 2], hz = W[k + 3], c = W[k + 4], s = W[k + 5], px = -(dx * c - dz * s), pz = -(dx * s + dz * c); /* the camera as the house sees it */ if (Math.abs(px) < W[k + 8] + near && Math.abs(pz) < W[k + 9] + near) continue; /* so close that the picture's front edge may cut a wall open */
      let p0 = 9, p1 = -9; for (let j = 0; j < 4; j++) { const X = j & 1 ? hx : -hx, Z = j & 2 ? hz : -hz, x = dx + X * c + Z * s, z = dz - X * s + Z * c, t = turn(x * qx + z * qz, x * fx + z * fz); if (t < p0) p0 = t; if (t > p1) p1 = t; } if (p1 - p0 > 2) continue; /* it stands behind */
      const c0 = Math.max(0, Math.ceil((p0 - t0) * this.iw + 1e-6)), c1 = Math.min(N, Math.floor((p1 - t0) * this.iw - 1e-6)); if (c1 <= c0) continue; const top = W[k + 6] - cy;
      for (let j = c0; j <= c1; j++) { let vx = ex[j] * c - ez[j] * s, vz = ex[j] * s + ez[j] * c; if (vx < 1e-7 && vx > -1e-7) vx = 1e-7; if (vz < 1e-7 && vz > -1e-7) vz = 1e-7; const ix = 1 / vx, iz = 1 / vz, x0 = (-hx - px) * ix, x1 = (hx - px) * ix, z0 = (-hz - pz) * iz, z1 = (hz - pz) * iz, i0 = Math.max(x0 < x1 ? x0 : x1, z0 < z1 ? z0 : z1), i1 = Math.min(x0 > x1 ? x0 : x1, z0 > z1 ? z0 : z1); ti[j] = i0; to[j] = i0 < i1 && i0 > 0 ? i1 : -1; }
      for (let j = c0; j < c1; j++) { if (to[j] < 0 || to[j + 1] < 0) continue; let at, m; if (top > 0) { at = Math.max(ti[j], ti[j + 1]); m = top / at; } else { at = Math.max(to[j], to[j + 1]); m = top / (Math.min(to[j], to[j + 1]) * wide); } if (at >= FAR - 1) continue; let r = RING[at | 0]; while (RINGS[r] < at) r++; r = r * N + j; if (m > B[r]) B[r] = m; }
    }
    // the farther away, the more has come in between
    for (let j = 0, k = 0, g = 0; j < K; j++) { const o = j ? k - N : -1; for (let m = 0; m < M; m++, g++) { const t = T[g]; let lo = 1e9; for (let i = 0; i < G; i++, k++) { let h = B[k]; if (t > h) h = t; if (o >= 0 && H[k - N] > h) h = H[k - N]; H[k] = h; if (h < lo) lo = h; } L[g] = lo; } }
    this.on = true; return this;
  }
  /** The ground itself: walk outwards in every eighth direction and remember the steepest line that has met it. */
  _land(r0) {
    const { land, ex, ez, T, cx, cy, cz } = this, px4 = PX * 4, top = land.L.length - 1; this._lv ??= new Uint8Array(K); this._n ??= new Uint8Array(K); if (this._r0 !== r0) { this._r0 = r0; for (let j = 1; j < K; j++) { let s = PX * 2, l = 0; for (let d = r0; d < RINGS[j]; d *= 2) s *= 2; /* the drawn triangles grow with the distance */ while (px4 * (1 << l) < s && l < top) l++; this._lv[j] = l; this._n[j] = Math.max(1, Math.ceil((RINGS[j] - RINGS[j - 1]) / (px4 * (1 << l)))); } }
    const bulge = (this.w * G) ** 2 * .5; for (let g = 0; g < M; g++) {
      const ax = ex[g * G], az = ez[g * G], bx = ex[g * G + G], bz = ez[g * G + G]; let best = OPEN, gone = false; T[g] = OPEN;
      for (let j = 1; j < K; j++) { if (!gone) { const l = this._lv[j], n = this._n[j], r1 = RINGS[j - 1], s = (RINGS[j] - r1) / n; for (let i = 0; i < n; i++) { const a = r1 + s * i, b = a + s, e = b * bulge, x0 = Math.min(ax * a, bx * a, ax * b, bx * b) - e, x1 = Math.max(ax * a, bx * a, ax * b, bx * b) + e, z0 = Math.min(az * a, bz * a, az * b, bz * b) - e, z1 = Math.max(az * a, bz * a, az * b, bz * b) + e; if (cx + x0 < X0 || cx + x1 > X1 || cz + z0 < Z0 || cz + z1 > Z1) { gone = true; break; } const h = land.low(cx + x0, cz + z0, cx + x1, cz + z1, l); if (h < -900) continue; const v = h - cy, m = v > 0 ? v / a : v / b; if (m > best) best = m; } } T[j * M + g] = best; }
    }
  }
  /** Everything between two directions, from d metres on, under a line this steep. */
  _under(a, b, d, s) {
    d = d * .99 - .3; /* roads are drawn a little nearer than they are, so that no ground shows through them */ if (d < RINGS[0]) return false; a = (a - this.t0) * this.iw; b = (b - this.t0) * this.iw; const rim = this.rim; if (rim && !this.full && (a < 0 && b > -rim || b >= N && a < N + rim)) return false; if (b < 0 || a >= N) return true; /* beside the picture */ this.asked++; const c0 = a > 0 ? a | 0 : 0, c1 = b < N ? b | 0 : N - 1, r = RING[d < FAR ? d | 0 : FAR | 0];
    if (c1 - c0 > 20) { const L = this.L, k = r * M; for (let g = c0 >> 3, e = c1 >> 3; g <= e; g++) if (L[k + g] < s) return false; } else { const H = this.H, k = r * N; for (let c = c0; c <= c1; c++) if (H[k + c] < s) return false; } this.gone++; return true;
  }
  /** Is a ball out of sight? */
  ball(x, y, z, r) {
    if (!this.on) return false; r += .12; const dx = x - this.cx, dz = z - this.cz, d = Math.sqrt(dx * dx + dz * dz); if (d < r * 1.2 + 3) return false; const sn = r / d, cs = Math.sqrt(1 - sn * sn), f = dx * this.fx + dz * this.fz, q = dx * this.qx + dz * this.qz, a = turn(q * cs - f * sn, f * cs + q * sn), b = turn(q * cs + f * sn, f * cs - q * sn); if (b < a) return false; const t = y + r - this.cy; return this._under(a, b, d - r, t > 0 ? t / (d - r) : t / (d + r));
  }
  /** Is an upright box out of sight? Only its top counts. */
  box(x0, z0, x1, z1, y1) {
    if (!this.on) return false; const cx = this.cx, cz = this.cz; x0 -= cx + .1; x1 -= cx - .1; z0 -= cz + .1; z1 -= cz - .1; const nx = x0 > 0 ? x0 : x1 < 0 ? -x1 : 0, nz = z0 > 0 ? z0 : z1 < 0 ? -z1 : 0, d = Math.sqrt(nx * nx + nz * nz); if (d < 3) return false; const t = y1 + .1 - this.cy;
    let ax, az, bx, bz; if (x0 > 0) { ax = z0 > 0 ? x1 : x0; az = z0; bx = z1 < 0 ? x1 : x0; bz = z1; } else if (x1 < 0) { ax = z0 > 0 ? x0 : x1; az = z0; bx = z1 < 0 ? x0 : x1; bz = z1; } else { ax = x0; bx = x1; az = bz = z0 > 0 ? z0 : z1; }
    const { fx, fz, qx, qz } = this; let a = turn(ax * qx + az * qz, ax * fx + az * fz), b = turn(bx * qx + bz * qz, bx * fx + bz * fz); if (a > b) { const c = a; a = b; b = c; } if (b - a > 2) return false; if (t > 0) return this._under(a, b, d, t / d); const X = Math.max(-x0, x1), Z = Math.max(-z0, z1); return this._under(a, b, d, t / Math.sqrt(X * X + Z * Z));
  }
  /**
   * Is a ball out of sight, and with it all of the shadow it throws? s: the direction to the sun. spare: how far beside the picture it still counts
   * as in sight, for shadow maps that are used again in the next pictures: the camera may turn a little meanwhile (see Shadows.render).
   */
  shade(x, y, z, r, s, spare = 0) {
    if (!this.on || s.y < .02) return false; const land = this.land; let ex = x, ez = z, low = y - r; for (let i = 0; ; i++) { const h = land.low(Math.min(x, ex) - r, Math.min(z, ez) - r, Math.max(x, ex) + r, Math.max(z, ez) + r, 2); if (h < -900) return false; if (i && h >= low) break; if (i > 3) return false; low = Math.min(low, h); const t = (y + r - low) / s.y; ex = x - s.x * t; ez = z - s.z * t; if (Math.abs(ex - x) + Math.abs(ez - z) > 400) return false; } this.rim = spare * this.iw; const gone = this.box(Math.min(x, ex) - r, Math.min(z, ez) - r, Math.max(x, ex) + r, Math.max(z, ez) + r, y + r); this.rim = 0; return gone;
  }
}
export { N as WAYS, K as STEPS, RINGS };
