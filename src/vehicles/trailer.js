// A semi-trailer: its nose rides on the truck's hitch and its wheels can only roll, never slide sideways, so it follows a tighter
// line than the truck, straightens when pulled and folds when pushed. It bumps into things and passes the knock on to the truck.
import { Car, G } from './physics.js'; import { clamp, wrapPi } from '../core/math.js';
const FOLD = 1.42; // how far it may fold against the truck, in radians
export class Trailer {
  /** spec: { id, dims, pin: [z, y] kingpin, axle: z of the axle group, mass }. Its own space: +Z forward, origin on the ground under the middle of its length. */
  constructor(spec, truck) {
    const d = spec.dims, R = d.wheelRR; Object.assign(this, { spec, truck, p: [0, 0, 0], v: [0, 0, 0], w: [0, 0, 0], q: [0, 0, 0, 1], f: [0, 0, 1], u: [0, 1, 0], l: [1, 0, 0], pp: [0, 0, 0], pq: [0, 0, 0, 1], events: [], damage: 0, steer: 0, gr: {}, speed: 0, roll: 0, ya: 0, solid: true }); this.L = spec.pin[0] - spec.axle; this.R = [0, 0];
    this.k = { h: 0, cgz: 0, ride: 0, m: spec.mass, hx: d.width / 2 * .97, hz: d.length / 2 * .98, iy: spec.mass / 12 * (d.width ** 2 + d.length ** 2), wheel: [0, 1, 2, 3].map(i => ({ x: (i % 2 ? -1 : 1) * d.trackR / 2, z: spec.axle, R, x0: 0, F: i < 2 })) }; this.wheels = this.k.wheel.map(() => ({ w: 0, a: 0, x: 0, on: true, cx: 0, cy: 0, cz: 0, surf: 0, slip: 0, slipX: 0, slipY: 0 }));
  }
  get yaw() { return Math.atan2(this.f[0], this.f[2]); }
  hook() { const c = this.truck, k = c.k, h = c.spec.hitch, y = h[1] - k.h, z = h[2] - k.cgz; return [0, 1, 2].map(i => c.p[i] + c.u[i] * y + c.f[i] * z); }
  /** Straight out behind the truck, standing still. */
  reset(world) { const c = this.truck, H = this.hook(), n = Math.hypot(c.f[0], c.f[2]) || 1; this.R = [H[0] - c.f[0] / n * this.L, H[2] - c.f[2] / n * this.L]; this.roll = 0; this.ya = 0; this.fresh = true; this.step(0, world); this.pp = [...this.p]; this.pq = [...this.q]; this.v = [0, 0, 0]; this.w = [0, 0, 0]; this.fresh = false; }
  step(dt, world) {
    const c = this.truck, s = this.spec, H = this.hook(), old = [...this.p], yaw0 = this.yaw; if (dt) { this.pp = [...this.p]; this.pq = [...this.q]; }
    let dx = H[0] - this.R[0], dz = H[2] - this.R[1], n = Math.hypot(dx, dz) || 1, a = Math.atan2(dx, dz); const cy = c.yaw, fold = wrapPi(a - cy); this.fold = fold; if (Math.abs(fold) > FOLD) { a = cy + Math.sign(fold) * FOLD; this.R = [H[0] - Math.sin(a) * this.L, H[2] - Math.cos(a) * this.L]; } else this.R = [H[0] - dx / n * this.L, H[2] - dz / n * this.L];
    const sx = Math.sin(a), sz = Math.cos(a), t = s.dims.trackR / 2, top = H[1] + 1, yl = world.ground(this.R[0] + sz * t, this.R[1] - sx * t, top, this.gr).y, surf = this.gr.surface, yr = world.ground(this.R[0] - sz * t, this.R[1] + sx * t, top, this.gr).y, k = dt ? Math.min(1, dt * 14) : 1; this.gy = this.gy === undefined || this.fresh ? (yl + yr) / 2 : this.gy + ((yl + yr) / 2 - this.gy) * k;
    // it leans a little out of the bend and follows the camber
    const lat = dt ? wrapPi(a - yaw0) / dt * this.speed : 0; this.ya += (clamp(lat, -8, 8) - this.ya) * (dt ? Math.min(1, dt * 2.5) : 1); const want = Math.atan2(yl - yr, t * 2) + this.ya * .0055; this.roll += (want - this.roll) * (dt ? Math.min(1, dt * 7) : 1);
    const base = H[1] - s.pin[1], f = [H[0] - this.R[0], base - this.gy, H[2] - this.R[1]], l = Math.hypot(...f); for (let i = 0; i < 3; i++) this.f[i] = f[i] / l; const cr = Math.cos(this.roll), sr = Math.sin(this.roll), ln = Math.hypot(this.f[0], this.f[2]), lx = this.f[2] / ln, lz = -this.f[0] / ln, u0 = [this.f[1] * lz, this.f[2] * lx - this.f[0] * lz, -this.f[1] * lx]; for (let i = 0; i < 3; i++) { const li = [lx, 0, lz][i]; this.l[i] = li * cr + u0[i] * sr; this.u[i] = u0[i] * cr - li * sr; } quat(this.q, this.l, this.u, this.f);
    for (let i = 0; i < 3; i++) this.p[i] = [this.R[0], this.gy, this.R[1]][i] - this.f[i] * s.axle; if (!dt) return;
    for (let i = 0; i < 3; i++) this.v[i] = (this.p[i] - old[i]) / dt; this.w[1] = wrapPi(this.yaw - yaw0) / dt; const vf = this.v[0] * this.f[0] + this.v[2] * this.f[2]; this.speed = Math.abs(vf); this.wheels.forEach((w, i) => { w.w = vf / s.dims.wheelRR; w.a += w.w * dt; const e = i % 2 ? -t : t; w.cx = this.R[0] + this.l[0] * e; w.cz = this.R[1] + this.l[2] * e; w.cy = i % 2 ? yr : yl; w.surf = surf; });
    if (this.solid) this.knock(() => this._static(world));
  }
  /** Run something that may shove the trailer, then share the shove: sideways it swings, lengthways it stops the truck. */
  knock(fn) {
    const x = this.p[0], z = this.p[2], v0 = this.v[0], v2 = this.v[2]; fn(); const ex = this.p[0] - x, ez = this.p[2] - z, dx = this.v[0] - v0, dz = this.v[2] - v2; if (!ex && !ez && !dx && !dz) return; this.R[0] += ex; this.R[1] += ez; const c = this.truck, n = Math.hypot(this.f[0], this.f[2]) || 1, fx = this.f[0] / n, fz = this.f[2] / n, along = ex * fx + ez * fz, m = this.k.m / (this.k.m + c.k.m), j = clamp(dx * fx + dz * fz, -30, 30) * m; c.p[0] += fx * along; c.p[2] += fz * along; c.v[0] += fx * j + dx * .12 * m; c.v[2] += fz * j + dz * .12 * m; if (this.events.length > 8) this.events.length = 8;
  }
}
for (const k of ['_static', '_circle', '_obb', '_wall', '_hit']) Trailer.prototype[k] = Car.prototype[k];
function quat(q, l, u, f) { const m00 = l[0], m10 = l[1], m20 = l[2], m01 = u[0], m11 = u[1], m21 = u[2], m02 = f[0], m12 = f[1], m22 = f[2], t = m00 + m11 + m22; let s; if (t > 0) { s = Math.sqrt(t + 1) * 2; q[3] = s / 4; q[0] = (m21 - m12) / s; q[1] = (m02 - m20) / s; q[2] = (m10 - m01) / s; } else if (m00 > m11 && m00 > m22) { s = Math.sqrt(1 + m00 - m11 - m22) * 2; q[3] = (m21 - m12) / s; q[0] = s / 4; q[1] = (m01 + m10) / s; q[2] = (m02 + m20) / s; } else if (m11 > m22) { s = Math.sqrt(1 + m11 - m00 - m22) * 2; q[3] = (m02 - m20) / s; q[0] = (m01 + m10) / s; q[1] = s / 4; q[2] = (m12 + m21) / s; } else { s = Math.sqrt(1 + m22 - m00 - m11) * 2; q[3] = (m10 - m01) / s; q[0] = (m02 + m20) / s; q[1] = (m12 + m21) / s; q[2] = s / 4; } }
