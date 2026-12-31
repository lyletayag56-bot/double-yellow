// Who else lives on the island: deer that graze at the edge of the woods and run when somebody comes too close, and loons on Loon Lake.
// Sums only, no DOM and no three.js: src/render/wild.js draws them, tools/test/woods.test.mjs watches them.
import { Walker } from './walk.js';
import { X0, Z0, X1, Z1, cellOf, onMap } from '../world/size.js';
import { clamp, damp, hypot2, lerp, rng, smooth, wrapPi } from '../core/math.js';

const NEAR = 235, GONE = 340, FAST = 11.8, STRIDE = 4.3, STEP = 1.05, HERDS = 46, LOON = { y: 36, at: [[2650, -2215, 52, 45], [2880, -2225, 46, 38], [2745, -2285, 74, 22]] };
/** How far off somebody is noticed: on foot it depends on how fast one walks, a car is heard from further away. */
export const alarm = q => q.npc ? 12.5 : q.car ? 24 + Math.min(46, q.v * 1.15) : 5.5 + q.v * 2.7;

export class Wild {
  constructor(world, random = Math.random) {
    this.w = world; this.r = random; this.W = new Walker(world, { cars: () => [], folk: () => [], seats: () => [], id: -77, seed: 1 }); this.t = 0; this.list = []; this.run = 0; /* how many have just begun to run */ this.at = [0, 0, 0];
    this.herds = this._meadows(); this.loons = [0, 1, 2].map(i => ({ i, a: i * 2.3 + .4, x: 0, y: LOON.y, z: 0, yaw: 0, pitch: 0, sink: 0, t: 30 + i * 37, turn: 0, v: 0 })); for (const l of this.loons) this._swim(l, 0);
  }
  /** Good places for deer: grass at the edge of the trees, level, with a road not far away, and nobody's garden. */
  _meadows() {
    const w = this.w, R = rng(4417), C = w.control, L = [], o = {}, B = w.props?.buildings || []; for (let i = 0; i < 26000 && L.length < HERDS; i++) {
      const x = X0 + 60 + R() * (X1 - X0 - 120), z = Z0 + 60 + R() * (Z1 - Z0 - 120), k = cellOf(x, z), can = C.can[k] / 255, gh = C.gh[k] / 255, north = x > 1500 && z < -1600; if (can < .05 || gh < .11 || (can > .75 && (!north || R() < .7))) continue; const y = w.terrain(x, z); if (y < 5 || y > 330 || w.waterLevel(x, z) > y - .4 || w.inCity(x, z, 120)) continue; if (Math.abs(w.terrain(x + 7, z) - w.terrain(x - 7, z)) + Math.abs(w.terrain(x, z + 7) - w.terrain(x, z - 7)) > 4.4) continue;
      const n = w.nearest(x, z, o); if (!n.road || n.d < 18 || n.d > 130 || (!north && R() < .5)) continue; if (L.some(h => hypot2(h.x - x, h.z - z) < (north ? 240 : 400)) || B.some(b => Math.abs(b.x - x) < 70 && Math.abs(b.z - z) < 70)) continue; L.push({ x, z, n: 2 + (R() * 3.4 | 0), on: false, wary: false });
    } return L;
  }
  _enter(H) { const r = this.r; H.on = true; H.scared = 0; H.dir = 0; H.who = []; for (let i = 0; i < H.n; i++) { const a = r() * 6.283, d = i ? 3 + r() * 7 : 0, O = { x: H.x + Math.sin(a) * d, y: 0, z: H.z + Math.cos(a) * d }; O.y = this.w.terrain(O.x, O.z); for (let k = 0; k < 4 && this.W.out(O, 'cars', .5); k++); /* not in a rock */ const { x, z } = O, y = this._floor(x, z, null); if (y === null) continue; const b = { herd: H, x, y, z, yaw: r() * 6.283, v: 0, ph: r(), run: 0, move: 0, head: 1, gaze: 0, pitch: 0, size: i === 0 ? 1.08 : .84 + r() * .14, buck: i === 0 && r() < .7 ? 1 : 0, tone: r(), s: 'graze', t: r() * 6, T: 4 + r() * 8, step: 0, dir: 0, side: r() < .5 ? 1 : -1, late: r() * .55 }; H.who.push(b); this.list.push(b); } }
  _leave(H) { H.on = false; this.list = this.list.filter(b => b.herd !== H); H.who = []; }
  /** The ground there, or null where no deer would go: in water, over the edge. */
  _floor(x, z, y) { if (!onMap(x, z, 20)) return null; const g = this.w.ground(x, z, y === null ? 1e9 : y + 2, this._g ||= {}).y; return g < 1.2 || this.w.waterLevel(x, z) > g + .32 ? null : g; }

  /** who: [{ x, y, z, v, car, npc }], the players, and whoever else drives about near them (npc). */
  update(dt, who) {
    this.t += dt; this.run = 0; for (const H of this.herds) { let d = 1e9; for (const q of who) if (!q.npc) d = Math.min(d, hypot2(q.x - H.x, q.z - H.z)); if (!H.on) { if (d < NEAR && !H.wary) this._enter(H); else if (d > GONE) H.wary = false; } else if (d > GONE) this._leave(H); }
    for (let i = this.list.length - 1; i >= 0; i--) this._deer(this.list[i], dt, who); for (const l of this.loons) this._swim(l, dt);
  }
  _deer(b, dt, who) {
    const H = b.herd; let D = 1e9, Q = null, near = 1e9; for (const q of who) { if (Math.abs(q.y - b.y) > 26) continue; const d = hypot2(q.x - b.x, q.z - b.z), k = d - alarm(q); if (q.npc && d > 40) continue; if (!q.npc) near = Math.min(near, d); if (k < D) { D = k; Q = q; } } b.t += dt;
    if (b.s !== 'flee' && Q && (D < 0 || (H.scared > 0 && this.t - H.scared < 1.2 && this.t - H.scared > b.late))) { if (!(H.scared > 0)) { H.scared = this.t; H.dir = Math.atan2(b.x - Q.x, b.z - Q.z) + (this.r() - .5) * .5; this.run++; this.at = [b.x, b.y + 1, b.z]; H.wary = true; } b.s = 'flee'; b.t = 0; b.T = 5 + this.r() * 3.5; b.dir = H.dir + (this.r() - .5) * .5; }
    else if (b.s === 'graze' && D < 16) { b.s = 'look'; b.t = 0; b.T = 2.5 + this.r() * 2; } else if (b.s === 'look' && b.t > b.T && D > 9) { b.s = 'graze'; b.t = 0; b.T = 5 + this.r() * 9; }
    else if (b.s === 'graze' && b.t > b.T) { b.t = 0; if (this.r() < .45) { b.s = 'look'; b.T = 1.8 + this.r() * 2.6; } else { b.T = 5 + this.r() * 8; b.step = 1 + this.r() * 1.6; b.dir = b.yaw + (this.r() - .5) * 1.5; const back = hypot2(b.x - H.x, b.z - H.z); if (back > 13) b.dir = Math.atan2(H.x - b.x, H.z - b.z); } }
    else if (b.s === 'flee' && b.t > b.T) { if (near > 46) { b.s = 'look'; b.t = 0; b.T = 3 + this.r() * 3; H.x = b.x; H.z = b.z; H.scared = 0; } else { b.t = 0; b.T = 2.5; if (Q) b.dir = Math.atan2(b.x - Q.x, b.z - Q.z); } }
    const flee = b.s === 'flee', want = flee ? FAST * lerp(.92, 1.06, b.tone) : b.step > 0 ? .62 : 0; if (b.step > 0) b.step -= dt; b.v += clamp(want - b.v, -9 * dt, (flee ? 17 : 1.6) * dt);
    if (b.v > .04) {
      const s = Math.sin(b.yaw), c = Math.cos(b.yaw), l = flee ? 5.5 : 1.4, g = this._floor(b.x + s * l, b.z + c * l, b.y + 3), steep = g !== null && Math.abs(g - b.y) > l * .85; if (g === null || steep) { b.dir = b.yaw + b.side * 1.3; b.stop = (b.stop || 0) + dt; if (b.stop > 1.2) { b.side = -b.side; b.stop = 0; b.dir = b.yaw + Math.PI; } } else b.stop = 0;
      const a = wrapPi(b.dir - b.yaw); b.yaw = wrapPi(b.yaw + clamp(a, -1, 1) * (flee ? 4.2 : 1.6) * dt * clamp(Math.abs(a) * 3, .1, 1)); let x = b.x + Math.sin(b.yaw) * b.v * dt, z = b.z + Math.cos(b.yaw) * b.v * dt; const P = this._p ||= { x: 0, y: 0, z: 0 }; P.x = x; P.y = b.y; P.z = z; if (this.W.out(P, 'cars', .42)) { const px = P.x - x, pz = P.z - z, side = px * Math.cos(b.yaw) - pz * Math.sin(b.yaw); b.dir = b.yaw + (Math.abs(side) > 1e-4 ? Math.sign(side) : b.side) * .55; x = P.x; z = P.z; } /* round the trunk */
      const y = this._floor(x, z, b.y); if (y === null) { b.v *= .5; b.dir = b.yaw + b.side * 1.6; } else { b.ph = (b.ph + hypot2(x - b.x, z - b.z) / lerp(STEP, STRIDE, b.run)) % 1; b.x = x; b.z = z; b.y = damp(b.y, y, 16, dt); }
    }
    const S = Math.sin(b.yaw), C = Math.cos(b.yaw), f = this.w.terrain(b.x + S * .55, b.z + C * .55), k = this.w.terrain(b.x - S * .55, b.z - C * .55); b.pitch = damp(b.pitch, clamp(Math.atan2(f - k, 1.1), -.6, .6), 8, dt); b.run = damp(b.run, smooth(2.2, 6, b.v), 7, dt); b.move = damp(b.move, clamp(b.v / .5, 0, 1), 9, dt); b.head = damp(b.head, b.s === 'graze' && b.v < 1 ? 1 : 0, b.s === 'graze' ? 1.7 : 6, dt); const G = Q && b.s === 'look' ? clamp(wrapPi(Math.atan2(Q.x - b.x, Q.z - b.z) - b.yaw), -1.25, 1.25) : b.s === 'graze' ? .25 * Math.sin(this.t * .5 + b.tone * 20) : 0; b.gaze = damp(b.gaze, G, 4.5, dt);
  }
  /** Slowly round the lake, and under it now and then. */
  _swim(l, dt) {
    l.t -= dt; const down = l.t < 0 && l.t > -11; if (l.t < -11) l.t = 45 + this.r() * 70; const v = down ? 1.5 : .42; l.v = v; const [X, Z, rx, rz] = LOON.at[l.i], s = Math.sin(l.a), c = Math.cos(l.a); l.a += v * dt / hypot2(c * rx, s * rz); l.x = X + s * rx; l.z = Z + c * rz; l.yaw = Math.atan2(c * rx, -s * rz); l.sink = damp(l.sink, down && l.t > -9.6 ? 1 : 0, down ? 1.7 : 3, dt); l.pitch = damp(l.pitch, down ? l.t > -1.6 ? -.75 : l.t > -9.6 ? -.1 : .25 : 0, 3.2, dt); l.y = LOON.y + .012 * Math.sin(this.t * 1.7 + l.i * 2) - l.sink * 1.6; l.turn = .5 * Math.sin(this.t * .23 + l.i * 2.1) * (1 - l.sink);
  }
  /** One of the loons that can be seen just now. */
  loon() { const L = this.loons.filter(l => l.sink < .2); return L.length ? L[Math.random() * L.length | 0] : null; }
}
