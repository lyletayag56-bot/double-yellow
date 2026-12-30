// Riding the cable car: the seats, the way through the door of a cabin that creeps past, where a passenger's eyes are, and what there is to say on the way.
// Built like a flight in aboard.js, so that src/ui/ride.js can treat both alike. Pure sums, no DOM, no three.js; where a cabin is comes from src/world/cable.js.
import { clamp, lerp, hypot2, smooth, wrapPi, damp } from '../core/math.js';
import { axes, spot, free } from './aboard.js';
import { posture } from './sit.js';
import { CABIN, SEATS, HALL, Cable } from '../world/cable.js';

const HOW = ['easy', 'cross', 'lean', 'easy'], SITS = {}, sits = how => SITS[how] ||= posture('bench', how), O = [0, 0, 0];
/** Somebody on a bench in cabin f, as people.js draws them. n: which seat, M: the axes of the cabin, F: nine numbers for the axes of whoever sits there. */
export function sitIn(w, f, M, n, F, how = 'easy') { const [u, a, d] = SEATS[n], S = sits(how), o = spot(f, M, u + d * S.x, CABIN.floor, a + d * S.z, O); for (let i = 0; i < 3; i++) { F[i] = M[i] * d; F[3 + i] = M[3 + i]; F[6 + i] = M[6 + i] * d; } w.x = o[0]; w.y = o[1]; w.z = o[2]; w.yaw = f.yaw + (d < 0 ? Math.PI : 0) + (S.yaw || 0); w.act = 'rig'; w.rig = S.rig; w.fit = 1; w.frame = F; w.within = f; w.indoor = true; w.v = 0; w.look = undefined; return w; }

/** One player's ride, from the platform on one summit to the platform on the other, or back again without getting out. */
export class SkyTrip {
  /** cable: the plan of the cable car, f: the cabin, n: which seat, from: { x, z } where they stand now. */
  constructor(cable, f, n, from) { this.cable = cable; this.f = f; this.n = n; this.M = axes(f); this.home = f.hall; this.to = null; this.tour = false; this.sky = true; this.stage = 'up'; this.t = 0; this.s = 0; this.k = 0; this.from = from && [from.x, from.z]; this.yaw = 0; this.pitch = -.08; this.idle = 9; this.out = false; this.oy = .7; this.op = -.12; this.oh = f.yaw; this.bump = 0; this.flew = false; this.said = new Set(); this.next = 0; this.F = new Float64Array(9); }
  /** Between the stations, or at one of them with the doors shut. */
  get flying() { return !this.docked; }
  /** The doors stand open: { hall, left }, or null. */
  get docked() { const N = this.cable.next(this.f.at); return this.f.hall >= 0 && N.open && this.f.door > .6 ? N : null; }
  /** They never have to get out: the cabin goes round and takes them back. */
  get there() { return false; }
  get side() { return Math.sign(SEATS[this.n][0]); }
  /** One step on foot: from the platform through the door (d 1), or out again (-1). True when they are there. */
  climb(dt, w, d = 1) {
    const f = this.f, M = axes(f, this.M), door = spot(f, M, -CABIN.hw - .62, 0, 0, [0, 0, 0]), inn = spot(f, M, -.25, CABIN.floor, 0, [0, 0, 0]), H = this.cable.halls[f.hall] || this.cable.halls[this.home], W = d > 0 ? this.way ||= this._way(H, door) : null, L1 = W ? W.L : .55, L2 = 1.55, len = L1 + L2, v = L1 > 7 && this.s < L1 - 1.2 ? 3.2 : 1.75; this.s = Math.min(len, this.s + dt * v); let x, y, z; const q = this._q ||= [w.x, w.z];
    if (d > 0) { if (this.s < L1) { const { P, S } = W; let i = 1; while (i < P.length && this.s > S[i]) i++; const a = P[i - 1], b = P[i] || [door[0], door[2]], t = (this.s - S[i - 1]) / Math.max(.01, S[i] - S[i - 1]); x = lerp(a[0], b[0], t); z = lerp(a[1], b[1], t); y = H.y; } else { const t = (this.s - L1) / L2; x = lerp(door[0], inn[0], t); z = lerp(door[2], inn[2], t); y = H.y + CABIN.floor * smooth(.25, .5, t); } }
    else { const t = Math.min(1, this.s / L2); x = lerp(inn[0], door[0], t); z = lerp(inn[2], door[2], t); y = H.y + CABIN.floor * smooth(.7, .45, t); if (this.s > L2) { const u = (this.s - L2) / L1; if (!this.off) { this.off = [x, z]; const [a, b] = H.local(x, z); this.goal = H.at(a, Math.sign(b) * Math.min(Math.abs(b) + .55, HALL.hw - .9)); } x = lerp(this.off[0], this.goal[0], u); z = lerp(this.off[1], this.goal[1], u); y = H.y; } }
    const dx = x - q[0], dz = z - q[1]; q[0] = x; q[1] = z; if (hypot2(dx, dz) > 1e-4) { const yaw = Math.atan2(dx, dz); w.yaw = wrapPi(w.yaw + clamp(wrapPi(yaw - w.yaw), -dt * 9, dt * 9)); } w.x = x; w.y = y; w.z = z; w.v = v; w.d = (w.d || 0) + v * dt; w.act = v > 2.5 ? 'run' : 'walk'; w.look = undefined; const n = Math.floor(this.s / (v > 2.5 ? 1.1 : .62)); if (n !== this.tread) { this.tread = n; w.onStep?.(1); } return this.s >= len - (d > 0 ? .5 : 1e-6); /* the last steps are taken in the dark */
  }
  /** Over the platform to the door, not across the track: the corners of the way, and how many metres it is to each of them. */
  _way(H, door) { const P = this.from ? [this.from, ...H.round(...this.from, door[0], door[2])] : [[door[0], door[2]]], S = [0]; for (let i = 1; i <= P.length; i++) { const a = P[i - 1], b = P[i] || [door[0], door[2]]; S.push(S[i - 1] + hypot2(b[0] - a[0], b[1] - a[1])); } const L = S[P.length] = Math.max(this.from ? .3 : .01, S[P.length]); return { P, S, L }; }
  /** On the bench. */
  sit(w) { this.stage = 'in'; this.t = 0; this.s = 0; w.seq = w.sat = null; this.yaw = this.side * .35; this.pitch = -.08; this.oh = this.f.yaw; this.place(w); }
  /** Every frame after the cabins have moved. */
  update(dt, w) { const f = this.f; if (this.stage !== 'in') return; this.t += dt; axes(f, this.M); if (f.hall < 0) { this.flew = true; this.to = f.yaw === undefined ? null : this.cable.next(f.at).hall; } this.oh = wrapPi(this.oh + wrapPi(f.yaw - this.oh) * (1 - Math.exp(-dt * 1.6))); const rough = f.hall >= 0 ? .10 : f.u < 38 ? .75 : .07; this.bump = damp(this.bump, rough * this.cable.rate, 5, dt); this.idle += dt; this.place(w); }
  place(w) { const f = this.f; sitIn(w, f, this.M, this.n, this.F); w.gaze = this._g ||= [0, 0]; w.gaze[0] = this.out ? 0 : clamp(this.yaw, -1.3, 1.3); w.gaze[1] = this.out ? 0 : clamp(this.pitch, -.7, .6); w.vx = this.M[6] * f.v; w.vz = this.M[8] * f.v; }
  look(dy, dp) { if (!dy && !dp) return; this.idle = 0; if (this.out) { this.oy = wrapPi(this.oy + dy); this.op = clamp(this.op + dp, -1.25, .75); } else { this.yaw = clamp(this.yaw + dy, -2.9, 2.9); this.pitch = clamp(this.pitch + dp, -1.35, 1.15); } }
  /** To the next free place: across, over to the other bench, and back. taken: the seats of others. */
  cross(taken) { for (let i = 1; i < SEATS.length; i++) { const n = (this.n + i) % SEATS.length; if (taken.includes(n)) continue; const a = SEATS[this.n][2], b = SEATS[n][2]; /* they go on looking the same way when the bench faces the other way */ this.n = n; this.yaw = a === b ? -this.yaw : clamp(wrapPi(this.yaw + Math.PI) * .4, -1.2, 1.2); return true; } return false; }

  /** What they see: { p: where from, d: which way, up, fov }. ground(x, z, y): how high the ground is. */
  view(time, aspect, o, ground) {
    const { f, M, F } = this, wide = aspect > 2.2, tall = aspect < 1.1; if (this.out) {
      const a = this.oh + this.oy, cp = Math.cos(this.op), D = tall ? 14.5 : 12, h = 1.6, x = f.x - Math.sin(a) * cp * D, z = f.z - Math.cos(a) * cp * D; let y = f.y + h - Math.sin(this.op) * D; const g = ground ? ground(x, z, Math.max(y, f.y + 2)) + .7 : -1e9; if (y < g) y = g; o.p[0] = x; o.p[1] = y; o.p[2] = z; o.d[0] = f.x - x; o.d[1] = f.y + h - y; o.d[2] = f.z - z; o.up[0] = 0; o.up[1] = 1; o.up[2] = 0; o.fov = wide ? 44 : tall ? 66 : 54; return o;
    }
    const S = sits('easy'), [u0, a0, dir] = SEATS[this.n], s = Math.sin(this.yaw), c = Math.cos(this.yaw), j = this.bump * .010, sh = j * (Math.sin(time * 27.7) + .7 * Math.sin(time * 41.1 + 1.3)), y = this.yaw + j * .2 * Math.sin(time * 17.1), p = this.pitch + j * .5 * Math.sin(time * 23.7 + 2), cp = Math.cos(p), d0 = Math.sin(y) * cp, d1 = Math.sin(p), d2 = Math.cos(y) * cp;
    /* whoever looks out leans over a little, but never through the glass */ const lx = clamp(u0 + dir * (S.eye[0] + s * .16), -.86, .86), down = smooth(-.55, -1.1, this.pitch), lz = clamp(a0 + dir * (S.eye[2] + .04 + c * .06 + down * .34), -1.42, 1.42); spot(f, M, lx, CABIN.floor + S.eye[1] - .10 * down + sh, lz, o.p); for (let i = 0; i < 3; i++) { o.d[i] = F[i] * d0 + F[3 + i] * d1 + F[6 + i] * d2; o.up[i] = F[3 + i]; } o.fov = wide ? 52 : tall ? 76 : 66; return o;
  }

  /** What is worth a look right now: [title, text], or null. h: how high above the ground they are. */
  remark(h = 0) {
    const f = this.f, C = this.cable; if (this.stage !== 'in' || this.t < this.next) return null; const up = C.next(f.at), east = up.hall === 1, half = f.at < C.T / 2, far = half ? f.far : 1 - f.far, say = (k, t, s) => { if (this.said.has(k)) return null; this.said.add(k); this.next = this.t + 8; return [t, s]; }, trip = Math.floor((C.clock + f.k * C.T / C.n) / C.T * 2);
    if (f.hall < 0) { if (far > .09 && far < .3) return say('floor' + trip, 'Look down', 'There is a window in the floor. It is stronger than it looks.'); if (far > .42 && far < .56) return say('half' + trip, 'Halfway', `Orrin Pass runs ${Math.round(h / 5) * 5} metres below you.`); if (far > .66 && far < .8) return say('lake' + trip, east ? 'On the right' : 'On the left', 'Kettle Lake, and behind it the lights of Port Lantern.'); return null; }
    if (this.flew && this.docked && f.u < 12) { const H = C.halls[f.hall]; return say('stop' + trip, H.name, 'Get out here, or stay in your seat and ride back.'); } return null;
  }
  /** Seconds until the doors open. */
  eta() { const N = this.cable.next(this.f.at); return N.open ? null : N.left; }
  /** Up from the bench and through the door. */
  rise(w) { this.stage = 'down'; axes(this.f, this.M); this.out = false; free(w); this.s = 0; this.off = null; const o = spot(this.f, this.M, -.25, CABIN.floor, 0); this._q = [o[0], o[2]]; w.yaw = this.f.yaw - Math.PI / 2; this.climb(0, w, -1); }
  end(w) { if (w) free(w); }
}

/** The people in a cabin besides the players: figures for people.js. */
export function company(f) { return f.crew ||= Cable.crew(f.k).map((p, i) => ({ ...p, how: HOW[(f.k + i) % HOW.length], F: new Float64Array(9), M: new Float64Array(9) })); }
/** Put them on their benches and let them look about. out: seats the players have taken. */
export function seatThem(f, L, t, taken = []) { for (const p of L) { if (taken.includes(p.n)) { const n = [2, 3, 4, 5].find(n => !taken.includes(n) && !L.some(q => q.n === n)); if (n === undefined) continue; p.n = n; } sitIn(p, f, axes(f, p.M), p.n, p.F, p.how); const k = Math.sin(t * .23 + p.seed) + .6 * Math.sin(t * .14 + p.seed * 2.3); p.gaze ||= [0, 0]; p.gaze[0] = clamp(k * 1.5, -1.25, 1.25); p.gaze[1] = -.10 - .16 * Math.abs(k); } }
