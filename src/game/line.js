// Turns a road route into a drivable path: rounded centre line, racing line inside the road width, curvature, gates.
import { clamp, lerp, smooth, hypot2 } from '../core/math.js';

export class Path {
  /** legs: from World.route; closed: lap circuit. pts may be passed directly for custom courses. */
  constructor(world, raw, closed = false, step = 5) {
    this.closed = closed; let p = raw.map(q => ({ x: q.x, z: q.z, y: q.y, w: q.w, dirt: q.road ? q.road.dirt : !!q.dirt, road: q.road })); p = resample(p, step, closed);
    const X = gauss(p.map(q => q.x), 7 / step, closed), Z = gauss(p.map(q => q.z), 7 / step, closed); p.forEach((q, i) => { q.x = X[i]; q.z = Z[i]; }); p = resample(p, step, closed); const n = this.n = p.length; this.step = 0; const f = () => new Float32Array(n);
    this.cx = f(); this.cz = f(); this.y = f(); this.w = f(); this.dirt = new Uint8Array(n); this.tx = f(); this.tz = f(); this.s = f(); this.off = f(); this.x = f(); this.z = f(); this.k = f(); p.forEach((q, i) => { this.cx[i] = q.x; this.cz[i] = q.z; this.w[i] = q.w; this.dirt[i] = q.dirt ? 1 : 0; });
    for (let i = 0; i < n; i++) { const a = this.i(i - 1), b = this.i(i + 1), dx = this.cx[b] - this.cx[a], dz = this.cz[b] - this.cz[a], l = hypot2(dx, dz) || 1; this.tx[i] = dx / l; this.tz[i] = dz / l; if (i) this.s[i] = this.s[i - 1] + hypot2(this.cx[i] - this.cx[i - 1], this.cz[i] - this.cz[i - 1]); }
    this.len = this.s[n - 1] + (closed ? hypot2(this.cx[0] - this.cx[n - 1], this.cz[0] - this.cz[n - 1]) : 0); const g = {}; for (let i = 0; i < n; i++) this.y[i] = world.ground(this.cx[i], this.cz[i], p[i].y + 2, g).y;
    this._line(); this._k();
  }
  i(i) { return this.closed ? ((i % this.n) + this.n) % this.n : clamp(i, 0, this.n - 1); }
  _line() {
    // first a taut string (shortest way through), then bend it like a steel ruler: wide in, late apex, wide out
    const n = this.n, o = this.off, W = Float32Array.from(this.w, w => Math.max(.4, w - Math.max(1.75, w * .36))), { cx, cz, tx, tz } = this, px = i => cx[i] + tz[i] * o[i], pz = i => cz[i] - tx[i] * o[i], put = (i, x, z, k) => { o[i] = clamp(o[i] + ((x - cx[i]) * tz[i] - (z - cz[i]) * tx[i] - o[i]) * k, -W[i], W[i]); };
    for (const h of [12, 6, 3, 1]) for (let it = 0; it < 60; it++) for (let i = 0; i < n; i++) { const a = this.i(i - h), b = this.i(i + h); if (a !== i && b !== i) put(i, (px(a) + px(b)) / 2, (pz(a) + pz(b)) / 2, .55); }
    for (const [h, m] of [[8, 60], [5, 60], [3, 70], [2, 80], [1, 40]]) for (let it = 0; it < m; it++) for (let q = 0; q < n; q++) { const i = it & 1 ? n - 1 - q : q, a = this.i(i - h), b = this.i(i + h), c = this.i(i - 2 * h), d = this.i(i + 2 * h); if (a === i || b === i || c === a || d === b) continue; put(i, (4 * (px(a) + px(b)) - px(c) - px(d)) / 6, (4 * (pz(a) + pz(b)) - pz(c) - pz(d)) / 6, .9); }
    const s = gauss(Array.from(o), 1.2, this.closed); for (let i = 0; i < n; i++) { o[i] = clamp(s[i], -W[i], W[i]); this.x[i] = px(i); this.z[i] = pz(i); }
  }
  _k() { const n = this.n, k = []; for (let i = 0; i < n; i++) { const a = this.i(i - 2), b = this.i(i + 2), ax = this.x[i] - this.x[a], az = this.z[i] - this.z[a], bx = this.x[b] - this.x[i], bz = this.z[b] - this.z[i], la = hypot2(ax, az), lb = hypot2(bx, bz), c = hypot2(ax + bx, az + bz); k.push(la * lb * c > 1e-3 ? 2 * (az * bx - ax * bz) / (la * lb * c) : 0); } const s = gauss(k, 1.1, this.closed); for (let i = 0; i < n; i++) this.k[i] = s[i]; }
  /** Speed limit per point for a given grip and braking ability. */
  speeds(mu, brake, vmax, dirtMul = .72) { const n = this.n, v = new Float32Array(n); for (let i = 0; i < n; i++) v[i] = Math.min(vmax, Math.sqrt(mu * (this.dirt[i] ? dirtMul : 1) * 9.81 / (Math.abs(this.k[i]) + 1e-4))); for (let r = 0; r < (this.closed ? 2 : 1); r++) for (let i = n - 1; i >= 0; i--) { const j = this.i(i + 1), d = this.len / n; v[i] = Math.min(v[i], Math.sqrt(v[j] * v[j] + 2 * brake * (this.dirt[i] ? dirtMul : 1) * d)); } return v; }
  /** Nearest index to a position, searching around a previous index. */
  find(x, z, near = -1, span = 26) { const n = this.n; let b = 1e12, k = 0; if (near < 0) { for (let i = 0; i < n; i++) { const d = (this.cx[i] - x) ** 2 + (this.cz[i] - z) ** 2; if (d < b) { b = d; k = i; } } return k; } for (let q = -span; q <= span; q++) { const i = this.i(near + q), d = (this.cx[i] - x) ** 2 + (this.cz[i] - z) ** 2; if (d < b) { b = d; k = i; } } return k; }
  /** Exact arc position and lateral offset (left positive) from index k. */
  locate(x, z, k, o = {}) { const dx = x - this.cx[k], dz = z - this.cz[k]; o.s = this.s[k] + dx * this.tx[k] + dz * this.tz[k]; o.u = dx * this.tz[k] - dz * this.tx[k]; return o; }
  at(s, u = 0, o = {}) { if (this.closed) s = ((s % this.len) + this.len) % this.len; else s = clamp(s, 0, this.len); const f = s / this.len * (this.closed ? this.n : this.n - 1); let i = Math.min(this.n - 1, f | 0); while (i > 0 && this.s[i] > s) i--; while (i < this.n - 1 && this.s[i + 1] <= s) i++; const j = this.i(i + 1), t = clamp((s - this.s[i]) / (((j > i ? this.s[j] : this.len) - this.s[i]) || 1), 0, 1); let tx = lerp(this.tx[i], this.tx[j], t), tz = lerp(this.tz[i], this.tz[j], t); const l = hypot2(tx, tz) || 1; tx /= l; tz /= l; o.tx = tx; o.tz = tz; o.x = lerp(this.cx[i], this.cx[j], t) + tz * u; o.z = lerp(this.cz[i], this.cz[j], t) - tx * u; o.y = lerp(this.y[i], this.y[j], t); o.i = i; o.off = lerp(this.off[i], this.off[j], t); o.w = this.w[i]; return o; }
}
export function gauss(a, sig, closed) { const n = a.length, r = Math.ceil(sig * 3), w = []; let t = 0; for (let k = -r; k <= r; k++) { const v = Math.exp(-k * k / (2 * sig * sig)); w.push(v); t += v; } return a.map((_, i) => { let s = 0; for (let k = -r; k <= r; k++) { let j = i + k, v; if (closed) v = a[((j % n) + n) % n]; else if (j < 0) v = 2 * a[0] - a[Math.min(n - 1, -j)]; else if (j >= n) v = 2 * a[n - 1] - a[Math.max(0, 2 * n - 2 - j)]; else v = a[j]; s += v * w[k + r]; } return s / t; }); }
function resample(p, step, closed) { const q = closed ? [...p, p[0]] : p, d = [0]; for (let i = 1; i < q.length; i++) d.push(d[i - 1] + hypot2(q[i].x - q[i - 1].x, q[i].z - q[i - 1].z)); const L = d[d.length - 1], n = Math.max(3, Math.round(L / step)), o = []; let k = 0; for (let i = 0; i < (closed ? n : n + 1); i++) { const s = L * i / n; while (k < d.length - 2 && d[k + 1] < s) k++; const t = (s - d[k]) / (d[k + 1] - d[k] || 1), a = q[k], b = q[k + 1]; o.push({ x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), y: lerp(a.y, b.y, t), w: lerp(a.w, b.w, t), dirt: t < .5 ? a.dirt : b.dirt, road: t < .5 ? a.road : b.road }); } return o; }

/** Build a course from map points: [x,z] snapped to roads, {road,...} whole loops, or free cross-country points. */
export function course(world, def) {
  const closed = !!def.laps, pt = q => { if (typeof q[0] !== 'string') return q; const r = world.byName[q[0]], p = r.point(q[1] < 0 ? r.length + q[1] : q[1]); return [p.x, p.z]; }; let raw = []; if (def.via) def = { ...def, via: def.via.map(pt) };
  if (def.loop) { const r = world.byName[def.loop], n = r.n, o = def.start || 0, dir = def.reverse ? -1 : 1; for (let k = 0; k < n; k++) { const i = ((o + k * dir) % n + n) % n; raw.push({ x: r.x[i], y: r.y[i], z: r.z[i], w: r.hw, road: r }); } }
  else if (def.free) { const P = def.via, c = closed ? [...P, P[0]] : P; for (let i = 0; i < c.length - 1; i++) { const at = q => closed ? P[((q % P.length) + P.length) % P.length] : P[clamp(q, 0, P.length - 1)], [a, b, d, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)], n = Math.ceil(hypot2(d[0] - b[0], d[1] - b[1]) / 6); for (let k = 0; k < n; k++) { const t = k / n, h = m => .5 * (2 * b[m] + (d[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * d[m] - e[m]) * t * t + (3 * b[m] - a[m] - 3 * d[m] + e[m]) * t * t * t); const x = h(0), z = h(1); raw.push({ x, z, y: world.terrain(x, z), w: 9, dirt: true }); } } }
  else { const P = closed ? [...def.via, def.via[0]] : def.via; let head = null; for (let pass = closed ? 0 : 1; pass < 2; pass++) { raw = []; for (let i = 0; i < P.length - 1; i++) { const r = world.route({ x: P[i][0], z: P[i][1] }, { x: P[i + 1][0], z: P[i + 1][1] }, def.dirt ? .6 : 2.2, head); if (!r) throw new Error('no route for ' + def.id); const e = r.legs[r.legs.length - 1]; head = { r: e.e.r, fwd: e.fwd }; const l = world.line(r.legs); if (raw.length) l.shift(); raw.push(...l); } } if (closed) raw.pop(); raw = raw.filter((p, i) => !i || hypot2(p.x - raw[i - 1].x, p.z - raw[i - 1].z) > .5); }
  return new Path(world, raw, closed);
}

/** Cross-country courses get a clear path: remove trees and rocks standing in them. */
export function clearCourses(world, events) {
  // trees and rocks keep a clear verge along every course, wider on the outside of bends where cars run wide; bushes and grass stay
  const P = world.plants, G = world.G, W = world.GW; let cut = 0; for (const e of events) if (!e.runway) {
    const p = course(world, e), n = p.n, kap = i => { const a = p.i(i - 3), b = p.i(i + 3); let d = Math.atan2(p.tx[b], p.tz[b]) - Math.atan2(p.tx[a], p.tz[a]); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d / 30; }, K = Array.from({ length: n }, (_, i) => kap(i));
    for (let i = 0; i < n; i++) {
      let k = 0; for (let j = -6; j <= 2; j++) { const q = K[p.i(i + j)]; if (Math.abs(q) > Math.abs(k)) k = q; } const out = -Math.sign(k), more = Math.min(6, Math.abs(k) * 260), base = p.w[i] + (e.free ? 4 : e.dirt ? 4.6 : 3.2) + (!p.closed && p.s[i] < 280 ? 3 : 0), a = Math.floor((p.cx[i] + 2560) / G), b = Math.floor((p.cz[i] + 2560) / G);
      for (let z = b - 1; z <= b + 1; z++) for (let x = a - 1; x <= a + 1; x++) { const c = z * W + x; if (c < 0 || c >= W * W) continue; for (let q = world.treeIdx[c]; q < world.treeIdx[c + 1]; q++) { const t = world.treeList[q]; if (!P.scale[t]) continue; const dx = P.x[t] - p.cx[i], dz = P.z[t] - p.cz[i], f = dx * p.tx[i] + dz * p.tz[i], u = dx * p.tz[i] - dz * p.tx[i]; if (Math.abs(f) < 4 && Math.abs(u) < base + (u * out > 0 ? more : 0)) { P.scale[t] = 0; cut++; } } }
    }
  } return cut;
}
