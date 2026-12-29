// A lift: somebody in the seat beside the driver, or behind the rider of a motorcycle. How they sit there while the vehicle moves, and what they see.
// Where that seat is and the way into it are planned in board.js; the keys, the words and the picture are in src/ui/guest.js. No DOM, no three.js.
import { guest, seated } from './board.js';
import { rot } from './camera.js';
import { clamp, damp, smooth, lerp, wrapPi } from '../core/math.js';

/** Left, up and ahead of a vehicle as it is drawn (p and q from sim.pose), and the point on the ground under its middle. */
export function hull(e, p, q, H = { M: new Float64Array(9), o: [0, 0, 0] }) {
  const { M, o } = H, k = e.car.k, l = rot(q, 1, 0, 0), u = rot(q, 0, 1, 0), f = rot(q, 0, 0, 1); for (let i = 0; i < 3; i++) { M[i] = l[i]; M[3 + i] = u[i]; M[6 + i] = f[i]; o[i] = p[i] - u[i] * k.h - f[i] * k.cgz; } return H;
}
/** A place in the vehicle's own frame, in the world. */
export function at(H, x, y, z, r = [0, 0, 0]) { const { M, o } = H; for (let i = 0; i < 3; i++) r[i] = o[i] + M[i] * x + M[3 + i] * y + M[6 + i] * z; return r; }

/** Put a figure into its seat S (from board.js), swaying along: side is how far the head goes to the left, ahead how far forwards, in metres. */
export function settle(w, H, S, side = 0, ahead = 0) {
  const r = w.own ||= new Float32Array(S.rig.length), P = w._sp ||= [0, 0, 0]; r.set(S.rig); r[1] += ahead * .7; r[3] += ahead * .8; r[2] -= side * .7; r[5] -= side * .8; at(H, ...S.at, P); w.x = P[0]; w.y = P[1]; w.z = P[2]; w.yaw = Math.atan2(H.M[6], H.M[8]); w.act = 'rig'; w.rig = r; w.frame = H.M; w.indoor = true; w.look = undefined; w.v = w.vx = w.vz = 0; w.low = w.ex = w.ez = 0; w.fit = 1; /* the seat decides */ return w;
}
/** And out of it again. */
export function free(w) { w.frame = w.gaze = w.car = null; w.fit = 0; w.rig = null; w.act = 'stand'; w.indoor = false; w.vx = w.vz = 0; }

const YAW = 2.6, DOWN = -1.15, UP = .95;
export class Lift {
  /** spec: of the vehicle. */
  constructor(spec) { this.H = hull({ car: { k: { h: 0, cgz: 0 } } }, [0, 0, 0], [0, 0, 0, 1]); this.yaw = 0; this.pitch = 0; this.side = this.ahead = this.kick = this.idle = 0; this.free = [0, 0]; /* the camera outside: round the vehicle, and up */ this.out = 0; /* 1 or 2 while they look on from outside */ this.on(spec); }
  /** They sit in this kind of vehicle from now on. False when it has no seat for them. */
  on(spec) { const S = guest(spec); if (!S) return false; this.S = S; this.spec = spec; this.bike = spec.kind === 'bike'; this.w = Math.sign(S.eye[0]) || 0; /* which side their window is on: 1 left, -1 right, 0 no window */ this.pitch = this.level = this.bike ? -.06 : -.085; this.yaw = 0; return true; }
  /** Turn the head, in radians: to the left, and up. Outside, the camera goes round instead. */
  look(dy, dp) { if (!dy && !dp) return; this.idle = 0; if (this.out) { const F = this.free; F[0] += dy; F[1] = clamp(F[1] - dp * 1.6, -.6, 2.6); } else { this.yaw = clamp(this.yaw + dy, -YAW, YAW); this.pitch = clamp(this.pitch + dp, DOWN, UP); } }
  /** Left alone for a while on the move, the view comes back to the road ahead: from outside always, out of the seat only after a small glance. */
  rest(dt, v) { this.idle += dt; if (v < 5 || this.idle < 3) return; const F = this.free; if (this.out) { F[0] = damp(wrapPi(F[0]), 0, 1.8, dt); F[1] = damp(F[1], 0, 1.8, dt); } else if (Math.abs(this.yaw) < .45) { this.yaw = damp(this.yaw, 0, 1.6, dt); this.pitch = damp(this.pitch, this.level, 1.6, dt); } }
  /** Every frame, once the vehicle is where it will be drawn: w is the figure in the seat. */
  ride(w, e, p, q, dt) {
    const c = e.car, v = c.speed, H = hull(e, p, q, this.H), G = w.gaze = this._g ||= [0, 0]; this.side = damp(this.side, this.bike ? 0 : clamp(c.w[1] * v, -12, 12) * -.0021, 4, dt); /* a bend pushes them outwards */ this.ahead = damp(this.ahead, clamp(c.af, -12, 9) * -.0032, 4, dt); this.kick = damp(this.kick, 0, 7, dt); G[0] = this.out ? 0 : this.yaw; G[1] = this.out ? 0 : this.pitch; return settle(w, H, this.S, this.side, this.ahead);
  }
  /** What they see out of their own eyes: { p: where from, t: where to, up, fov, near }. */
  view(e, time, aspect, o) {
    const { H, S, w, bike } = this, M = H.M, c = e.car, v = c.speed, wide = aspect > 2.2, tall = aspect < 1.1, sn = Math.sin(this.yaw), cs = Math.cos(this.yaw), out = w ? smooth(.2, .95, sn * w) : 0 /* out of their window */, back = smooth(.1, .9, -cs), rough = (c.grounded ? smooth(4, 40, v) * (c.surface ? .55 : .10) : 0) + this.kick, sh = (Math.sin(time * 41.3) + Math.sin(time * 29.1)) * .0036 * rough;
    let x = S.eye[0] + this.side + w * (out * .05 - back * .07), y = S.eye[1] + sh - .02 * out, z = S.eye[2] + this.ahead + .03 * out; if (bike) { /* past the helmet in front of them, on the side they look to */ const s = sn < -.12 ? -1 : sn > .12 ? 1 : this.past || 1; this.past = s; this.px = lerp(this.px ?? s, s, .08); const k = smooth(-.2, .5, cs); x += this.px * .20 * k; y += .10 * k; z += .06 * k; }
    const P = at(H, x, y, z, o.p), pt = this.pitch, cp = Math.cos(pt), a = sn * cp, b = Math.sin(pt), d = cs * cp, lv = bike ? .58 : .30, up = M[4] > .3; for (let i = 0; i < 3; i++) { o.t[i] = P[i] + (M[i] * a + M[3 + i] * b + M[6 + i] * d) * 10; o.up[i] = up ? lerp(M[3 + i], i === 1 ? 1 : 0, lv) : M[3 + i]; } o.fov = (wide ? 47 : tall ? 76 : 61) * (bike ? 1.12 : 1); return o;
  }
}
/** Whoever drives, for the one beside them: H is the hull, act the two hands of the cockpit ({ pos } in the frame of the vehicle) while there is one. */
export function driver(w, H, spec, act, gaze, side = 0, ahead = 0) {
  const S = seated(spec); if (!S) return null; settle(w, H, S, side, ahead); if (act) for (const i of [0, 1]) { const q = act[i].pos, k = 21 + i * 9; w.rig[k] = q.x - S.at[0]; w.rig[k + 1] = q.y - S.at[1]; w.rig[k + 2] = q.z - S.at[2]; } w.gaze = gaze; return w;
}
