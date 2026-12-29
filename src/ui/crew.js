// The characters of the players: what they wear just now, and the figure that sits at the wheel or on the motorcycle in place of the driver that is built into
// every vehicle. How somebody looks is in src/game/look.js, how they sit in src/game/lift.js, drawing them is up to src/render/people.js.
import { wear, handsOf } from '../render/people.js';
import { hull, driver } from '../game/lift.js';
import { seated, headroom } from '../game/board.js';
import { clamp } from '../core/math.js';

const NONE = {}, PLANE = { car: { k: {} } }, rgb = c => [c.r, c.g, c.b];
export class Crew {
  constructor(game) { this.g = game; this.seats = [null, null]; /* the figures at the wheel: { e, w, H, gaze } */ this.was = [false, false]; /* on foot until just now */ }
  /** Is this vehicle one of those where it cannot be done without a helmet, as most people see it? */
  _risky(e) { const g = this.g; return !!(e.car.k.bike || g.race || g.versus); }
  helmet(i, e) { const h = this.g.pf.look(i).helmet; return h === 'always' || (h === 'ride' && !!e && this._risky(e)); }
  /** Put clothes on a figure of player i. at: the vehicle they sit in, if any; trial: 'helmet' to try it on, 'bare' without a hat. Only does something when something has changed. */
  dress(w, i, at = null, trial = '') {
    const g = this.g, e = g.players[i]?.e, o = g.pf.look(i), helmet = trial === 'helmet' || this.helmet(i, at), U = e?.vis?.u, P = U && rgb(U.uPaint.value), Q = U && rgb(U.uPaint2.value), tint = P ? P[0] + P[1] * 7 + P[2] * 49 + Q[0] * 343 + Q[1] * 2401 : 0, k = w._wear ||= {}; w.star = i;
    if (k.o === o && k.helmet === helmet && k.at === (at?.spec?.id || !!at) && k.vis === e?.vis && k.trial === trial && k.c === tint) return w; Object.assign(k, { o, helmet, trial, at: at?.spec?.id || !!at, vis: e?.vis, c: tint });
    const S = e?.car.k.bike && U.uSuit.value.map(rgb), L = wear(w, trial === 'bare' && o.hat !== 'none' ? { ...o, hat: 'none' } : o, { helmet, riding: !!at, room: at?.spec ? headroom(at.spec) : 0, ...(P && { shell: P.map(v => .396 + v * .45), stripe: Q }), ...(S && { suit: S[0], trim: S[1], legs: S[2] }) }); w.size = L.scale; return w;
  }
  /** Can their figure take the place of the driver in the car? */
  _can(p) { const E = this.g.engine; return !p.foot && !!E.people.stars[p.i] && p.e.vis?.shown && !!seated(p.e.spec); }
  /** At the start of a frame: the figures at the wheel, for the renderer. */
  figures(L) { for (const p of this.g.players) { const s = this.seats[p.i], on = this._can(p) && s?.e === p.e; p.e.vis.figure = on; if (on) L.push(s.w); } return L; }
  /** Once the vehicles are where they will be drawn: everybody into place, hands on the wheel. */
  settle(dt) {
    const g = this.g, C = g.engine.cockpit; for (const p of g.players) {
      if (p.foot) { this.was[p.i] = true; const w = p.foot.w, q = w.seq, f = q?.film; /* the hat and the bag come off halfway through the door */ this.dress(w, p.i, w.car ? g.sim.cars.find(e => e.vis === w.car) || PLANE : w.within ? PLANE : f && (q.out || q.t >= 0) && q.t > f.T * .34 ? q.e : null); continue; } if (!this._can(p)) continue;
      const e = p.e, V = e.vis, s = this.seats[p.i]?.e === e ? this.seats[p.i] : this.seats[p.i] = { e, w: g.afoot.walker(p), H: undefined, gaze: [0, 0], side: 0, ahead: 0, t: 9 }, w = s.w, I = p.inp || NONE, c = e.car, k = 1 - Math.exp(-7 * dt), G = s.gaze, look = clamp((I.glance || 0) + (I.lx || 0), -1, 1); this.dress(w, p.i, e); s.H = hull(e, V.p, V.q, s.H);
      G[0] += (clamp((c.steer || 0) * (c.k.bike ? .9 : .55) - look * 1.15, -1.2, 1.2) - G[0]) * k; G[1] += ((c.k.bike ? .02 : -.05) - G[1]) * k; const seat = C.seats[p.i], live = seat?.vis === V && seat.posed && !c.k.bike, q = 1 - Math.exp(-4 * dt); /* bends push them outwards, the brakes forwards */ s.side += ((c.k.bike ? 0 : clamp(c.w[1] * c.speed, -12, 12) * -.0021) - s.side) * q; s.ahead += ((c.k.bike ? 0 : clamp(c.af || 0, -12, 9) * -.0032) - s.ahead) * q; driver(w, s.H, e.spec, live ? seat.act : null, G, s.side, s.ahead); w.car = V; w.t += dt; if (this.was[p.i]) { this.was[p.i] = false; s.t = 0; } s.t += dt; if (!live) this._steer(w, e, V); const D = seated(e.spec).pull; if (D && s.t < .5) { const u = s.t / .5, m = u * u * (3 - 2 * u); for (let j = 0; j < 9; j++) w.rig[D.o + j] = D.v[j] + (w.rig[D.o + j] - D.v[j]) * m; } /* from the door to the wheel */
    }
  }
  /** Where the hands go when nobody watches them from inside: round with the wheel, or along with the handlebars. */
  _steer(w, e, V) {
    const r = w.rig, S = seated(e.spec), c = e.car, L = V.moto?.L?.elements; if (L) { for (const o of [21, 30]) { const x = r[o] + S.at[0], y = r[o + 1] + S.at[1], z = r[o + 2] + S.at[2]; r[o] = L[0] * x + L[4] * y + L[8] * z + L[12] - S.at[0]; r[o + 1] = L[1] * x + L[5] * y + L[9] * z + L[13] - S.at[1]; r[o + 2] = L[2] * x + L[6] * y + L[10] * z + L[14] - S.at[2]; } return; }
    const a = clamp((c.steer || 0) / (c.k.maxSteer || .6), -1, 1) * .42, m = [0, 1, 2].map(i => (r[21 + i] + r[30 + i]) / 2), sn = Math.sin(a), cs = Math.cos(a); for (const o of [21, 30]) { const u = r[o] - m[0], y = r[o + 1] - m[1], z = r[o + 2] - m[2], v = y * .92 + z * .39, n = z * .92 - y * .39, U = u * cs - v * sn, W = u * sn + v * cs; r[o] = m[0] + U; r[o + 1] = m[1] + W * .92 - n * .39; r[o + 2] = m[2] + W * .39 + n * .92; }
  }
  /** What a view needs to know: looking out of their own eyes, a player sees their legs, but not the head in the way; and their hands and sleeves are those of src/render/cockpit.js. */
  view(p, o) { const s = this.seats[p.i]; if (p.foot || !s || !p.e.vis.figure) return; if (o.cockpit) { o.hide = s.w; s.w.legs = true; const L = s.w._lk; if (s.L !== L) { s.L = L; s.hands = handsOf(L); } o.hands = s.hands; } else s.w.legs = false; }
}
