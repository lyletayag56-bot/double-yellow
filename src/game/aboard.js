// Riding along in the island hopper and in the helicopter: the seats, the way up the steps, where a passenger's eyes are, and what the captain says on the way.
// Pure sums, no DOM, no three.js. src/ui/ride.js has the keys and the picture, src/render/cabin.js the cabin, src/game/flights.js does the flying.
import { clamp, lerp, hypot2, smooth, wrapPi, damp, hash2 } from '../core/math.js';
import { posture } from './sit.js';

/** Everything on board, counted from the ground between the wheels: u to the left, h up, f ahead.
 *  floor: its height. foot, door: the bottom and the top of the steps, [u, f]. mine: the seats of the players, [u, f]. seats: all the others. pilot: where the captain sits. reach: how far to the side the eyes go for the window. out: how far away the camera is outside. */
export const CRAFT = {
  hop: { floor: .92, foot: [2.55, -3.05], door: [.66, -3.05], steps: [1.98, .86], mine: [[.50, -.98], [-.50, -.98]], seats: [1.78, .86, -.06, -.98, -1.90].flatMap(f => [[.50, f], [-.50, f]]), pilot: [.39, 3.16], reach: .15, out: 21, up: 5.5, wins: true },
  heli: { floor: .80, foot: [1.95, .12], door: [.62, .12], steps: [1.35, .95], mine: [[.42, .34], [.42, -.62]], seats: [[.42, .34], [.42, -.62], [-.42, -.62]], pilot: [-.42, .34], reach: .16, out: 15, up: 4, wins: false }
};

/** The directions of left, up and ahead of a plane, three numbers each. */
export function axes(f, M = new Float64Array(9)) { const sy = Math.sin(f.yaw), cy = Math.cos(f.yaw), sp = Math.sin(f.pitch || 0), cp = Math.cos(f.pitch || 0), sr = Math.sin(f.roll || 0), cr = Math.cos(f.roll || 0); M[0] = cy * cr - sy * sp * sr; M[1] = cp * sr; M[2] = -sy * cr - cy * sp * sr; M[3] = -sy * sp * cr - cy * sr; M[4] = cp * cr; M[5] = -cy * sp * cr + sy * sr; M[6] = sy * cp; M[7] = sp; M[8] = cy * cp; return M; }
/** Where the place u, h, a of plane f is in the world. M: its axes. */
export function spot(f, M, u, h, a, o = [0, 0, 0]) { o[0] = f.x + M[0] * u + M[3] * h + M[6] * a; o[1] = f.y + M[1] * u + M[4] * h + M[7] * a; o[2] = f.z + M[2] * u + M[5] * h + M[8] * a; return o; }

/** What there is to see from the air: name, a line about it, x, z, how near one has to be, and how high it is. */
export const VIEWS = [
  ['Port Lantern', 'The harbour town', 330, 1480, 900, 20], ['Longspan Bridge', 'Nearly eight hundred metres over the water', 1490, 1548, 900, 30], ['Gull Key', 'It has a beach and no traffic light', 1968, 1950, 900, 20], ['Saltmarsh Ring', 'Three and a half kilometres of kerbs', -710, 1550, 760, 5], ['Mount Orrin', 'The road goes all the way to the top', -390, -1315, 2700, 600],
  ['Kettle Lake', 'It is cold in there', 760, -640, 900, 78], ['The copper mine', 'You can drive right through it', -1478, 96, 700, 60], ['West cape wind farm', 'Every lamp on the island hangs on these', -1700, -1180, 1200, 60], ['Fennimore', 'Fields, a church and very good bread', -110, 420, 900, 60], ['Tall Pines', 'Woods, a lake and a waterfall that ate a hat', 2560, -2500, 1500, 80]
];

let SIT = null; const chair = () => SIT ||= { easy: posture('chair', 'easy'), yoke: posture('chair', 'table') };
/** Somebody in a seat, as people.js draws them: w gets the place, the tilt and the posture. */
export function seat(w, f, M, u, a, how = 'easy') { const C = CRAFT[f.t], S = chair()[how], o = spot(f, M, u + S.x, C.floor, a + S.z, w._sp ||= [0, 0, 0]); w.x = o[0]; w.y = o[1]; w.z = o[2]; w.yaw = f.yaw; w.act = 'rig'; w.rig = S.rig; w.fit = 1; w.frame = M; w.within = f; w.indoor = true; w.v = 0; w.look = undefined; return w; }
/** And out of it again. */
export function free(w) { w.frame = w.within = w.gaze = null; w.fit = 0; w.rig = null; w.act = 'stand'; w.indoor = false; w.vx = w.vz = 0; }

const P = [0, 0, 0];
/** One player's flight, from the bottom of the steps on one airfield to the bottom of the steps on the other. */
export class Trip {
  /** air: Flights, f: the aircraft, n: which of the two seats, from: { x, z } where they stand now. */
  constructor(air, f, n, from, places = VIEWS) {
    this.air = air; this.f = f; this.n = n; this.M = axes(f); this.home = f.at; this.to = f.t === 'heli' ? null : f.at === 'pan' ? 'gull' : 'pan'; this.tour = f.t === 'heli'; this.stage = 'up'; this.t = 0; this.s = 0; this.yaw = 0; this.pitch = -.06; this.idle = 9; this.out = false; this.oy = .5; this.op = -.16; this.oh = f.yaw; this.bump = 0; this.flew = false; this.places = places; this.said = new Set(); this.next = 0; this.way = this._steps(from); f.hold = true;
  }
  get C() { return CRAFT[this.f.t]; }
  /** Which side of the aircraft this seat is on: 1 left, -1 right. */
  get side() { return Math.sign(this.C.mine[this.n][0]); }
  get flying() { const p = this.f.phase; return p !== 'gate'; }
  /** The way from where they stand to the door, in the world: [x, y, z, metres so far]. */
  _steps(from) { const { f, M, C } = this, L = [], add = p => { const o = L.at(-1); L.push([p[0], p[1], p[2], o ? o[3] + Math.hypot(p[0] - o[0], p[1] - o[1], p[2] - o[2]) : 0]); }, g = spot(f, M, C.foot[0], 0, C.foot[1], P); if (from && hypot2(from.x - g[0], from.z - g[2]) > .12) add([from.x, f.y, from.z]); add(g); add(spot(f, M, C.steps[0], 0, C.foot[1], P)); add(spot(f, M, C.steps[1], C.floor, C.door[1], P)); add(spot(f, M, C.door[0], C.floor, C.door[1], P)); return L; }
  /** The place s metres along that way. */
  _on(s, o) { const L = this.way; let i = 1; while (i < L.length - 1 && L[i][3] < s) i++; const a = L[i - 1], b = L[i], t = clamp((s - a[3]) / (b[3] - a[3] || 1), 0, 1); o.x = lerp(a[0], b[0], t); o.y = lerp(a[1], b[1], t); o.z = lerp(a[2], b[2], t); o.yaw = Math.atan2(b[0] - a[0], b[2] - a[2]); return o; }
  /** One step on foot, up (d 1) or down (-1). True when they are there. */
  climb(dt, w, d = 1) {
    const len = this.way.at(-1)[3], v = 1.55, q = this._q ||= {}; this.s = clamp(this.s + dt * v, 0, len); this._on(d > 0 ? this.s : len - this.s, q); const yaw = d > 0 ? q.yaw : q.yaw + Math.PI; w.yaw = wrapPi(w.yaw + clamp(wrapPi(yaw - w.yaw), -dt * 7, dt * 7)); w.x = q.x; w.y = q.y; w.z = q.z; w.v = v; w.d = (w.d || 0) + v * dt; w.act = 'walk'; w.look = undefined; const n = Math.floor(this.s / .62); if (n !== this.tread) { this.tread = n; w.onStep?.(1); } return this.s >= len - (d > 0 ? .34 : 0); /* behind the door it gets dark */
  }
  /** In the seat, the belt is on. */
  sit(w) { this.stage = 'in'; this.t = 0; this.s = 0; w.seq = w.sat = null; this.yaw = this.side * (this.tour ? .35 : .55); this.fresh = !this.tour; this.pitch = -.05; this.f.ride = true; this.place(w); }
  /** Every frame after the planes have moved. crowd: 1 when somebody who may still want to come along stands near the steps, 2 when they are on them. */
  update(dt, w, crowd = 0) {
    const f = this.f; if (this.stage !== 'in') return; this.t += dt; f.ride = true; axes(f, this.M); if (f.phase === 'gate' && !this.flew) { const wait = crowd > 1 || (crowd > 0 && this.t < 25); f.hold = wait; if (!wait && this.t > 1.6) for (const h of this.tour ? [f] : this.air.hoppers) if (h.wait > 1.2 && !h.hold) h.wait = 1.2; } if (f.air) this.flew = true;
    this.oh = wrapPi(this.oh + wrapPi(f.yaw - this.oh) * (1 - Math.exp(-dt * 1.8))); const rough = f.air ? .10 + .25 * smooth(20, 4, f.y - this.floorY()) : clamp(f.v / 26, 0, 1); this.bump = damp(this.bump, rough, 3, dt); this.idle += dt; this.place(w);
  }
  floorY() { return this.f.x < 0 ? 7 : 22.5; }
  place(w) { const C = this.C, [u, a] = C.mine[this.n], f = this.f; seat(w, f, this.M, u, a); w.gaze = this._g ||= [0, 0]; w.gaze[0] = this.out ? 0 : this.yaw; w.gaze[1] = this.out ? 0 : this.pitch; const s = f.back ? -1 : 1; w.vx = this.M[6] * f.v * s; w.vz = this.M[8] * f.v * s; }
  /** Is this flight over? */
  get there() { const f = this.f; return this.stage === 'in' && this.flew && f.phase === 'gate' && f.door > .55; }
  /** Turn the head, in radians: to the left, and up. Outside, the camera goes round. */
  look(dy, dp) { if (!dy && !dp) return; this.idle = 0; if (this.out) { this.oy = wrapPi(this.oy + dy); this.op = clamp(this.op + dp, -.95, .45); } else { this.yaw = clamp(this.yaw + dy, -2.75, 2.75); this.pitch = clamp(this.pitch + dp, -1.25, 1.0); } }
  /** Across the aisle, to the other window. taken: the seats of others. */
  cross(taken) { const n = 1 - this.n; if (taken.includes(n) || this.tour) return false; this.n = n; this.yaw = -this.yaw; return true; }

  /** What they see: { p: where from, d: which way, up, fov }. ground(x, z, y): how high the ground is. */
  view(time, aspect, o, ground) {
    const { f, M, C } = this, wide = aspect > 2.2, tall = aspect < 1.1; if (this.fresh) { this.fresh = false; if (aspect < .75) this.yaw = this.side * 1.2; /* so narrow a picture shows either the cabin or the window: the window */ } if (this.out) {
      const a = this.oh + this.oy, cp = Math.cos(this.op), D = C.out * (tall ? 1.15 : 1), h = 1.9, x = f.x - Math.sin(a) * cp * D, z = f.z - Math.cos(a) * cp * D; let y = f.y + h - Math.sin(this.op) * D; const g = ground ? ground(x, z, Math.max(y, f.y + 3)) + 1.2 : -1e9; if (y < g) y = g; o.p[0] = x; o.p[1] = y; o.p[2] = z; o.d[0] = f.x - x; o.d[1] = f.y + h - y; o.d[2] = f.z - z; o.up[0] = 0; o.up[1] = 1; o.up[2] = 0; o.fov = wide ? 42 : tall ? 64 : 52; return o;
    }
    const S = chair().easy, [u0, a0] = C.mine[this.n], sd = this.side, w = Math.cos(this.yaw - sd * Math.PI / 2), k = smooth(.15, .95, w), q = smooth(.2, .95, -w), j = this.bump * (f.air ? .0035 : .006), sh = j * (Math.sin(time * 23.7) + .7 * Math.sin(time * 31.1 + 1.3)), roll = j * .5 * Math.sin(time * 11.3), y = this.yaw + j * .25 * Math.sin(time * 7.1), p = this.pitch + j * .4 * Math.sin(time * 9.7 + 2), cp = Math.cos(p), d0 = Math.sin(y) * cp, d1 = Math.sin(p), d2 = Math.cos(y) * cp;
    spot(f, M, u0 + S.eye[0] + sd * k * C.reach - sd * q * .12, C.floor + S.eye[1] - .03 * k + sh, a0 + S.eye[2] + .05 + .05 * Math.cos(this.yaw) * k, o.p); for (let i = 0; i < 3; i++) { o.d[i] = M[i] * d0 + M[3 + i] * d1 + M[6 + i] * d2; o.up[i] = M[3 + i] + M[i] * roll; } o.fov = wide ? 50 : tall ? 74 : 63; return o;
  }

  /** What the captain has to say right now: [title, text], or null. */
  remark() {
    const f = this.f, M = this.M; if (this.stage !== 'in' || !f.air || this.t < this.next) return null; const over = f.y - this.floorY(); if (over < 45) return null;
    for (const [t, say, x, z, r, h] of this.places) { if (this.said.has(t)) continue; const dx = x - f.x, dz = z - f.z, d = hypot2(dx, dz); if (d > r) continue; const l = hypot2(M[6], M[8]) || 1, a = (dx * M[6] + dz * M[8]) / l, u = (dx * M[8] - dz * M[6]) / l, g = Math.atan2(Math.abs(u), a); if (g < .5 || g > 1.75) continue; this.said.add(t); this.next = this.t + 9; return [t, `On the ${u > 0 ? 'left' : 'right'}. ${say}`]; }
    return null;
  }
  /** Seconds until the wheels touch the ground, as far as anybody can tell; null while it is not in the air. */
  eta() { const f = this.f; if (this.tour) { const R = this.air._tour; return f.phase === 'tour' && R ? (R.len - f.s) / 46 : null; } return f.air && f.s1 ? Math.max(0, f.s1 - f.s) / clamp(f.v, 30, 56) : null; }
  /** Out of the seat and to the door. s: how far down the steps they are already. */
  rise(w, s = 0) { this.stage = 'down'; axes(this.f, this.M); this.way = this._steps(null); this.s = s; this.out = false; free(w); this.climb(0, w, -1); w.yaw = Math.atan2(this.M[0], this.M[2]); }
  /** Everything as it was before, whatever happens now. */
  end(w) { this.f.hold = false; this.f.ride = false; if (w) free(w); }
}

/** Who else is on board: the captain, and people in some of the seats nobody of the players uses. */
export function crowd(f, taken) { const C = CRAFT[f.t], L = [{ seed: 41 + f.id * 7, role: 'office', pilot: true, u: C.pilot[0], a: C.pilot[1] }]; C.seats.forEach(([u, a], i) => { if (C.mine.some((m, n) => m[0] === u && m[1] === a)) return; if (hash2(i + f.id * 3, 17) < (f.t === 'heli' ? .8 : .46)) L.push({ seed: 300 + i * 13 + f.id, role: ['tourist', 'walker', 'old', 'office'][i % 4], light: true, u, a, i }); /* light: their bags are in the hold */ }); return L; }
/** Put them in their seats, and let them look about. */
export function settle(L, f, M, t) { for (const p of L) { seat(p, f, M, p.u, p.a, p.pilot ? 'yoke' : 'easy'); const k = Math.sin(t * .21 + p.seed) + .6 * Math.sin(t * .13 + p.seed * 2.3); p.gaze ||= [0, 0]; p.gaze[0] = p.pilot ? .35 * clamp(k * 1.6 - 1, -1, 1) : Math.sign(p.u) * clamp(k * 1.5, -.2, 1.15); p.gaze[1] = p.pilot ? -.1 : -.12 - .12 * Math.abs(k); } }
