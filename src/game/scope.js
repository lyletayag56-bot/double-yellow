// Looking through a telescope: where it points, how much it magnifies, what stands in the middle of the picture, and which sights have been found.
// Pure maths. The game says what the player's hands do and gets a camera back; ui/scope.js does the rest.
import { clamp, damp, smooth, wrapPi, hypot2 } from '../core/math.js';
import { cells } from './walk.js';

/** h: height of the lens above the foot of the post, out: how far in front of the post, min and max magnification, how far it swings to either side, down and up. */
export const LENS = { h: 1.47, out: .42, min: 3, max: 40, side: 1.45, down: -.72, up: .49 };
const EYE = Math.tan(Math.PI / 6), FAR = 9000, HOLD = .75; // half the picture without a telescope, one metre away; seconds a sight has to stay in the middle
/** The angle of the picture from top to bottom, in degrees, for a magnification. */
export const fovOf = m => Math.atan(EYE / m) * 360 / Math.PI;
/** Eight winds, for a bearing in degrees from north over east. */
export const wind = d => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round((d % 360 + 360) % 360 / 45) % 8];

/** The round picture two eyepieces give in a window that is a times as wide as it is high: radius and half the distance between the circles, in heights of the window. A narrow window has room for one circle only. */
export function glass(a) { const r = Math.min(.47, a * .48); return { r, gap: clamp(a * .485 - r, 0, r * .75) }; }

export class Lens {
  /** o: { x, y, z, yaw }, the foot of the post and the way it faces. */
  constructor(world, o) {
    this.w = world; this.o = o; this.yaw = o.yaw; this.pitch = -.05; this.m = this.M = 5; this.vx = this.vy = 0; this.t = 0; this.still = 0; this.f = [0, 0, 1]; this.p = [0, 0, 0]; this.at = [0, 0, 0]; this.d = 1000; this.far = Infinity; this.sea = false; this.hold = null; this.seen = new Map(); this.aim();
  }
  /** Height of the picture as an angle. */
  get tall() { return 2 * Math.atan(EYE / this.M); }
  /** Where the lens is and which way it looks. */
  aim() {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), q = Math.cos(this.pitch), f = this.f, p = this.p; f[0] = s * q; f[1] = Math.sin(this.pitch); f[2] = c * q; p[0] = this.o.x + s * LENS.out; p[1] = this.o.y + LENS.h; p[2] = this.o.z + c * LENS.out;
  }
  /** Turn to a point at once, magnified m times. */
  to(x, y, z, m) { const dx = x - this.o.x, dz = z - this.o.z; this.yaw = this.o.yaw + clamp(wrapPi(Math.atan2(dx, dz) - this.o.yaw), -LENS.side, LENS.side); this.pitch = clamp(Math.atan2(y - this.o.y - LENS.h, hypot2(dx, dz)), LENS.down, LENS.up); if (m) this.m = this.M = clamp(m, LENS.min, LENS.max); this.vx = this.vy = 0; this.aim(); this.look(1); }
  /** One moment. q: { x, y: how hard it is pushed to the right and up, turn: [left, up] by mouse or finger, zoom: -1 out .. 1 in, notch: clicks of the wheel }. */
  update(dt, q) {
    this.t += dt; const was = this.M; if (q.zoom) this.m *= Math.exp(1.55 * q.zoom * dt); if (q.notch) this.m *= 1.2 ** q.notch; this.m = clamp(this.m, LENS.min, LENS.max); this.M = Math.exp(damp(Math.log(was), Math.log(this.m), 9, dt));
    const T = this.tall, k = a => Math.sign(a) * Math.abs(a) ** 1.4 * 1.05; this.vx = damp(this.vx, k(q.x || 0), 8, dt); this.vy = damp(this.vy, k(q.y || 0), 8, dt); const y0 = this.yaw, p0 = this.pitch; let turn = -this.vx * T * dt, tip = this.vy * T * dt; if (q.turn) { turn += q.turn[0] / this.M; tip += q.turn[1] / this.M; }
    this.yaw = this.o.yaw + clamp(wrapPi(this.yaw + turn - this.o.yaw), -LENS.side, LENS.side); this.pitch = clamp(this.pitch + tip, LENS.down, LENS.up); const v = hypot2(wrapPi(this.yaw - y0), this.pitch - p0) / T / Math.max(dt, 1e-4); this.still = v < .10 ? this.still + dt : 0; this.aim(); this.look(dt);
  }
  /** Ground, sea or lake below a point. */
  _low(x, z, y) { const w = this.w; if (Math.abs(x) > 2558 || Math.abs(z) > 2558) return 0; const g = w.terrain(x, z); return y - g < 60 ? Math.max(g, w.waterLevel(x, z)) : Math.max(g, 0); }
  /** Is this point inside a building? */
  _wall(x, y, z) { const w = this.w; if (w.boxCells) for (const id of cells(w.boxCells, x, z, 32, .1)) { const B = w.boxes[id]; if (y > B.y + B.h || y < B.y) continue; const dx = x - B.x, dz = z - B.z; if (Math.abs(dx * B.c - dz * B.s) < B.hx && Math.abs(dx * B.s + dz * B.c) < B.hz) return true; } return false; }
  /** How far it is along a direction until something solid; Infinity when that is the sky. */
  reach(dx, dy, dz, far = FAR) {
    const [x, y, z] = this.p; let a = 0, t = 4; for (let i = 0; i < 900 && t < far; i++) {
      const X = x + dx * t, Y = y + dy * t, Z = z + dz * t; if (Math.abs(X) > 2560 || Math.abs(Z) > 2560) return dy < -1e-5 ? Math.max(t, -y / dy) : Infinity; const h = Y - this._low(X, Z, Y), low = h < 55 && t > 60; if (h <= 0 || (low && this._wall(X, Y, Z))) { for (let k = 0; k < 9; k++) { const m = (a + t) / 2, U = x + dx * m, V = y + dy * m, W = z + dz * m; if (V - this._low(U, W, V) <= 0 || (low && this._wall(U, V, W))) t = m; else a = m; } return t; }
      a = t; if (dy > 0 && Y > 780) return Infinity; t += clamp(h * .45, 1.6 + t * .0012, low ? 7 : 80);
    } return dy < -1e-5 ? Math.max(t, -y / dy) : Infinity;
  }
  /** What the picture shows, for the detail far away, the shadows and the people there: the spot in its middle, or something lower in it when the middle is sky. */
  look(dt) {
    const f = this.f, T = this.tall; this.far = this.reach(...f); let d = this.far, x = f[0], y = f[1], z = f[2]; if (d > FAR) for (const k of [.22, .48]) { const p = this.pitch - T * k, q = Math.cos(p), r = [Math.sin(this.yaw) * q, Math.sin(p), Math.cos(this.yaw) * q], l = this.reach(...r); if (l < FAR) { d = l; [x, y, z] = r; break; } }
    if (d > FAR) d = 2600; const p = this.p, A = this.at, s = dt >= 1 ? 1 : 1 - Math.exp(-10 * dt), to = [p[0] + x * d, p[1] + y * d, p[2] + z * d]; for (let i = 0; i < 3; i++) A[i] += (to[i] - A[i]) * s; this.d += (d - this.d) * s; return this;
  }
  /** How wide the picture is at the spot, in metres. */
  get wide() { return 2 * this.d * EYE / this.M; }

  // ---- sights
  /** Where a point is in the picture: x to the right and y up from the middle, in heights of the picture; d how far away. */
  spot(x, y, z, o = {}) {
    const f = this.f, p = this.p, X = x - p[0], Y = y - p[1], Z = z - p[2], l = hypot2(f[0], f[2]) || 1, rx = -f[2] / l, rz = f[0] / l, d = X * f[0] + Y * f[1] + Z * f[2], T = 2 * EYE / this.M; o.d = Math.sqrt(X * X + Y * Y + Z * Z); o.front = d > 1; const k = 1 / (Math.max(d, 1) * T); o.x = (X * rx + Z * rz) * k; o.y = (X * -rz * f[1] + Y * l + Z * rx * f[1]) * k; return o;
  }
  /** Is nothing in the way of something with this size at that place? */
  clear(x, y, z, r = 0) {
    const [a, b, c] = this.p, W = this.w, dx = x - a, dy = y - b, dz = z - c, L = Math.sqrt(dx * dx + dy * dy + dz * dz), e = Math.max(0, L - r * 1.05); let t = 3; for (let i = 0; i < 700 && t < e; i++) {
      const k = t / L, X = a + dx * k, Y = b + dy * k, Z = c + dz * k; if (Math.abs(X) > 2560 || Math.abs(Z) > 2560) return true; let h = Y - this._low(X, Z, Y); if (h < 0) return false; const M = W.topAt?.(X, Z); if (M) { const g = M.floor(X, Z); if (M.hides(X, Y, Z) || (g === g && Y < g)) return false; h = Math.min(h, 3); } const low = h < 55 && t > 60; if (low && this._wall(X, Y, Z)) return false; t += clamp(h * .45, 1.6 + t * .0012, low ? 7 : 80);
    } return true;
  }
  /** Keep an eye on what could be seen. S: what sightsOf() in sights.js gives, done: the ids found before, most: how far one can see in this weather. Gives the sight that has just been found, or null; names: the list for the labels. */
  seek(dt, S, done, most = Infinity) {
    let best = null, bd = 9; const T = 2 * EYE / this.M, N = this.names = []; for (const s of S) {
      const P = s.at(); if (!P) continue; const q = this.seen.get(s.k) || { ok: false, next: 0 }; this.seen.set(s.k, q); this.spot(P[0], P[1], P[2], q); q.next -= dt; const size = q.size = s.r / (q.d * T), off = hypot2(q.x, q.y), near = q.front && off < .62 && q.d < Math.max(most, s.far || 0) && !(s.plain && q.d < 300) /* not the name of the hill they stand on */; if (near && q.next <= 0) { q.next = .22; q.ok = this.clear(P[0], P[1], P[2], s.r); } if (!near) { q.ok = false; continue; }
      const mid = q.ok && size > .022 && off < .10 + Math.min(size * .75, .30); if (mid && !s.plain && off - size < bd && !done.includes(s.id)) { bd = off - size; best = s; } N.push({ s, q, off, big: size > .010, mid, found: done.includes(s.id) });
    }
    if (best) { if (this.hold?.s !== best) this.hold = { s: best, t: 0 }; this.hold.t += dt; if (this.hold.t > HOLD) { this.hold = null; return best; } } else if (this.hold && (this.hold.t -= dt * 2) <= 0) this.hold = null; return null;
  }
  /** How far the one in the middle has got, 0 to 1. */
  get got() { return this.hold ? clamp(this.hold.t / HOLD, 0, 1) : 0; }
  /** The first thing somebody sees: the finest sight in front of this telescope, a little off the middle, so that there is something left to do. */
  first(S) {
    let b = null, bd = 1e9; for (const s of S) { if (s.moves) continue; const P = s.at(); if (!P) continue; const a = Math.abs(wrapPi(Math.atan2(P[0] - this.o.x, P[2] - this.o.z) - this.o.yaw)), d = hypot2(P[0] - this.o.x, P[2] - this.o.z); if (a > 1.1 || d > FAR) continue; const c = a + (s.show ? -.5 : 0) + smooth(2600, 4200, d) * .4; if (c < bd && this.clear(P[0], P[1], P[2], s.r)) { bd = c; b = s; } }
    if (b) { const P = b.at(), d = Math.hypot(P[0] - this.p[0], P[1] - this.p[1], P[2] - this.p[2]); this.to(P[0], P[1], P[2], clamp(.10 * 2 * EYE * d / b.r, 4, 7)); this.yaw += .24 * this.tall; this.pitch -= .1 * this.tall; this.aim(); this.look(1); return b; }
    let far = 0, yaw = this.o.yaw; for (let a = -1.2; a < 1.21; a += .1) { const d = Math.min(this.reach(Math.sin(this.o.yaw + a), -.012, Math.cos(this.o.yaw + a)), 5000) * (1.2 - Math.abs(a) * .2); if (d > far) { far = d; yaw = this.o.yaw + a; } } /* nothing much to see: along the longest gap between the houses */ this.yaw = yaw; this.pitch = -.012; this.m = this.M = 4; this.aim(); this.look(1); return null;
  }
}
