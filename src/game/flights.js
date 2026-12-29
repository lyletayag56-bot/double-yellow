// Planes: where they fly, how they taxi, park, are pushed back, take off and land, and how they keep clear of cars and of each other.
// Pure simulation: src/render/planes.js draws the list, src/world/airport.js has the places, src/data/planes.js the machines.
import { clamp, lerp, hypot2, smooth, wrapPi, hash2, damp } from '../core/math.js';
import { Y, RUNWAY, TAXI, STANDS, HOPPER, PAD, STRIP } from '../world/airport.js';
import { PLANES, LINES, TOWNS, solids } from '../data/planes.js';

const STEP = 3, EAST = TAXI.links[3], MID = TAXI.links[1], HOLD = 1119, P0 = {}, P1 = {}, RZ = RUNWAY.z;
const soft = (d, a) => d > 0 ? Math.sqrt(d * d + a * a) - a : 0, smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4; };

/** A way along the ground: straights with round corners, [x, z, radius of the bend there]. */
export class Route {
  constructor(P) {
    const raw = [[P[0][0], P[0][1]]]; for (let i = 1; i < P.length - 1; i++) {
      const [ax, az] = P[i - 1], [bx, bz, r = 10] = P[i], [cx, cz] = P[i + 1], lu = hypot2(ax - bx, az - bz), lv = hypot2(cx - bx, cz - bz), ux = (ax - bx) / lu, uz = (az - bz) / lu, vx = (cx - bx) / lv, vz = (cz - bz) / lv, half = Math.acos(clamp(ux * vx + uz * vz, -1, 1)) / 2; if (half > Math.PI / 2 - .004) { raw.push([bx, bz]); continue; }
      const t = Math.min(r / Math.tan(half), lu * (i === 1 ? .98 : .5), lv * (i === P.length - 2 ? .98 : .5)), R = t * Math.tan(half), m = R / Math.sin(half) / hypot2(ux + vx, uz + vz), ox = bx + (ux + vx) * m, oz = bz + (uz + vz) * m, a = Math.atan2(bz + uz * t - oz, bx + ux * t - ox), da = wrapPi(Math.atan2(bz + vz * t - oz, bx + vx * t - ox) - a), n = Math.max(3, Math.ceil(Math.abs(da) * R / STEP)); for (let q = 0; q <= n; q++) raw.push([ox + Math.cos(a + da * q / n) * R, oz + Math.sin(a + da * q / n) * R]);
    }
    raw.push([P.at(-1)[0], P.at(-1)[1]]); const S = [0]; for (let i = 1; i < raw.length; i++) S[i] = S[i - 1] + hypot2(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]); this.len = S.at(-1); const n = this.n = Math.max(3, Math.round(this.len / STEP) + 1); this.h = this.len / (n - 1); this.X = new Float64Array(n); this.Z = new Float64Array(n);
    for (let i = 0, k = 0; i < n; i++) { const s = i * this.h; while (k < S.length - 2 && S[k + 1] < s) k++; const t = clamp((s - S[k]) / (S[k + 1] - S[k] || 1), 0, 1); this.X[i] = lerp(raw[k][0], raw[k + 1][0], t); this.Z[i] = lerp(raw[k][1], raw[k + 1][1], t); }
  }
  /** The place s metres along, and which way it runs there. Beyond the ends it goes straight on. */
  at(s, o) { const n = this.n, q = clamp(s / this.h, 0, n - 1.0001), i = q | 0, t = q - i, { X, Z } = this, dx = X[i + 1] - X[i], dz = Z[i + 1] - Z[i], l = hypot2(dx, dz) || 1, over = s < 0 ? s : s > this.len ? s - this.len : 0; o.tx = dx / l; o.tz = dz / l; o.x = X[i] + dx * t + o.tx * over; o.z = Z[i] + dz * t + o.tz * over; return o; }
  /** How far along is the place nearest to x, z? Looks only between a and b. */
  near(x, z, a = 0, b = this.len) { let best = 1e18, r = a; for (let i = Math.max(0, Math.floor(a / this.h)); i <= Math.min(this.n - 1, Math.ceil(b / this.h)); i++) { const d = (this.X[i] - x) ** 2 + (this.Z[i] - z) ** 2; if (d < best) { best = d; r = i * this.h; } } return r; }
  /** How sharply it bends, in 1/m, positive to the left. */
  bend(s) { const e = 9; this.at(s - e, P0); this.at(s + e, P1); return wrapPi(Math.atan2(P1.tx, P1.tz) - Math.atan2(P0.tx, P0.tz)) / (2 * e); }
}

/** What stands on a board: a line for every flight. */
const flightNo = (l, n) => `${LINES[l].id} ${100 + n}`;

export class Flights {
  constructor(world, sim) {
    this.w = world; this.sim = sim; this.t = 0; this.movers = world.movers = []; this.walkers = []; this.closed = false; this.rwy = null; this.wait = 4; this.n = 0; this.log = []; this.heard = []; this.things = []; this.eyes = []; this.tick = 0; const add = (t, line, o = {}) => { const T = PLANES[t], f = { id: this.list.length, t, T, line, phase: 'away', x: 0, y: -900, z: 0, yaw: 0, pitch: 0, roll: 0, v: 0, s: 0, rpm: 0, gear: 1, flap: 0, spin: 0, wait: 0, lights: 0, door: 0, fade: 1, air: false, hit: 0, solid: solids(t, 0, 0, 0, 0), riders: 0, ...o }; this.list.push(f); return f; };
    this.list = []; add('jet', 0); add('prop', 2); add('jet', 1); add('jet', 2); add('prop', 0); this.big = this.list.slice(); this.hoppers = [add('hop', 0, { at: 'pan' }), add('hop', 4, { at: 'gull' })]; this.heli = add('heli', 0); this.tugs = STANDS.map(S => ({ S, f: null, x: 0, z: 0, yaw: 0, v: 0, box: { hx: 1.15, hz: 2.3, h: 1.5, h0: 0, kind: 'plane' } })); this.reset();
  }
  /** Everybody to their stands: at the start, and behind a dark screen. */
  reset() {
    this.rwy = null; this.wait = 5; const L = this.list; [0, 1, 2, null, null].forEach((k, i) => { const f = L[i]; f.stand = k; k === null ? this._away(f, 6 + i * 9) : this._park(f, k, 14 + i * 34); }); this.hoppers.forEach((f, i) => { f.at = i ? 'gull' : 'pan'; f.to = null; this._hopPark(f); f.wait = 42 + i * 3; }); const h = this.heli; Object.assign(h, { phase: 'gate', wait: 30, x: PAD.x, z: PAD.z, y: Y, yaw: Math.PI, pitch: 0, roll: 0, v: 0, vy: 0, rpm: 0, air: false, r: null }); for (const t of this.tugs) this._tugHome(t); this._boxes();
  }
  /** Behind a dark screen: ready for a job, and until done() nobody else comes or goes. hop: both island hoppers wait at their gates. jet: an airliner stands at the start of the runway. closed: nobody uses the runway at all; the only one of the three that moves nothing. */
  stage(k) {
    this.done(); if (k === 'closed') { this.closed = true; return; } this.reset(); this.only = k; if (k === 'hop') { for (const h of this.hoppers) h.wait = 1e9; return; }
    const f = this.big[0], T = f.T; this._out(f); const s = f.go; f.r.at(s, P0); const x = P0.x + T.wb, r = f.r; this._set(f, x, RZ, -Math.PI / 2, Y); f.r = r; f.s = s; f.go = s; f.gates = [{ s, ok: () => this.off }]; f.door = 0; f.rpm = .3; f.flap = .5; f.lights = 3; this.rwy = f; this._boxes();
  }
  /** The one that waits for it leaves now; the hopper so that it stands at the other gate t seconds from now. */
  launch(t) { this.off = true; if (this.only === 'hop') for (const h of this.hoppers) h.wait = Math.max(0, t - Flights.HOP); }
  /** The job is over: business as usual. */
  done() { if (!this.only && !this.closed) return; if (this.only === 'hop') for (const h of this.hoppers) if (h.phase === 'gate') h.wait = Math.min(h.wait, 20); this.only = null; this.off = this.closed = false; }
  /** Seconds from the moment the island hopper leaves its stand until it stands at the other gate. */
  static HOP = 168.5;
  /** Behind a dark screen: the island hoppers have landed. The one that stood at the gate with somebody in it has made its flight, too; the other one came the other way. */
  jump() {
    const H = this.hoppers, up = H.some(f => f.phase !== 'gate'), other = a => a === 'pan' ? 'gull' : 'pan'; for (const f of H) if (f.phase === 'gate' ? !up : true) f.at = f.phase === 'gate' ? other(f.at) : f.to || other(f.at); if (H[0].at === H[1].at) { const k = H[0].ride ? 1 : 0; H[k].at = other(H[k].at); }
    for (const f of H) { f.to = null; f.sure = f.abort = false; f.stuck = 0; if (this.rwy === f) this.rwy = null; f.x = 1e6; this._hopPark(f); f.ease = null; f.door = 1; f.lights = 0; } this._boxes();
  }
  /** The same for the helicopter. */
  home() { const h = this.heli; Object.assign(h, { phase: 'gate', wait: 75, x: PAD.x, z: PAD.z, y: Y, yaw: Math.PI, pitch: 0, roll: 0, v: 0, vy: 0, rpm: 0, air: false, r: null, door: 1, lights: 0 }); this._boxes(); }
  _away(f, wait) { f.phase = 'away'; f.wait = wait; f.y = -900; f.v = 0; f.r = null; f.air = false; f.rpm = 0; f.stand = null; }
  _new(f) { f.no = flightNo(f.line, 100 + (this.n * 37 + f.id * 111) % 780); f.town = TOWNS[(this.n * 5 + f.id * 3) % TOWNS.length]; this.n++; f.late = 0; }
  /** Stands here from now on. When it is nearly there already it settles in without a jump. */
  _stop(f, x, z, yaw, y) { const dx = f.x - x, dz = f.z - z, da = wrapPi(f.yaw - yaw), near = dx * dx + dz * dz < 1; this._set(f, x, z, yaw, y); f.ease = near ? { x, z, yaw, dx, dz, da, k: 1 } : null; if (near) this._ease(f, 0); }
  _ease(f, dt) { const e = f.ease, T = f.T; e.k = Math.max(0, e.k - dt / 1.6); const k = smooth(0, 1, e.k); f.x = e.x + e.dx * k; f.z = e.z + e.dz * k; f.yaw = e.yaw + e.da * k; f.nx = f.x + Math.sin(f.yaw) * T.wb; f.nz = f.z + Math.cos(f.yaw) * T.wb; if (!e.k) f.ease = null; }
  _set(f, x, z, yaw, y) { f.x = x; f.z = z; f.yaw = yaw; f.y = y; f.nx = x + Math.sin(yaw) * f.T.wb; f.nz = z + Math.cos(yaw) * f.T.wb; f.pitch = f.roll = f.v = 0; f.air = false; f.r = null; }
  _park(f, k, wait) { const S = STANDS[k], T = f.T; f.stand = k; f.phase = 'gate'; f.wait = wait; f.gear = 1; f.flap = 0; f.rpm = 0; f.gate = S.gate; this._new(f); this._stop(f, S.x, S.z - T.nose, 0, Y); }
  /** Where its nose points and its wheels stand on this place. */
  _pose(f) { if (f.t !== 'hop') { const S = STANDS[f.stand]; return { x: S.x, z: S.z - f.T.nose, yaw: 0 }; } return f.to === 'pan' ? HOPPER : STRIP.stand; }
  _hopPark(f) { const pan = f.at === 'pan', S = pan ? HOPPER : STRIP.stand, y = pan ? Y : this.w.terrain(S.x, S.z); f.phase = 'gate'; f.wait = 46; f.gear = 1; f.flap = 0; f.rpm = 0; this._new(f); f.gate = 1; f.town = pan ? 'Gull Key' : 'Port Lantern'; this._stop(f, S.x, S.z, S.yaw, y); }

  // ---- the ways they take. marks: from s to e no faster than v, braking for it with b. gates: places where somebody has to say yes first.
  _mark(f, s, e, v, b) { f.marks.push({ s, e, v, b }); }
  _go(f, P, phase, o = {}) { f.r = new Route(P); f.s = 0; f.phase = phase; f.marks = []; f.gates = []; f.back = false; f.s0 = f.s1 = undefined; f.top = 1e9; Object.assign(f, o); return f.r; }
  /** The end of a flight: from the first wheels on the ground to the stand. xt: where that is, dir: 1 rolling east. */
  _down(f, xt, zt, dir, yt, from = 0) { const R = f.r, T = f.T; f.s1 = R.near(xt, zt, from) + T.wb; f.y1 = yt; f.xt = xt; f.dir = dir; this._mark(f, f.s1 - 1100, f.s1 - 200, T.app, .7); this._mark(f, f.s1, f.s1 + 1, T.touch, .8); }
  _land(f, k) {
    const T = f.T, S = STANDS[k], xt = RUNWAY.x0 + 142, cx = xt - 1450 - T.bank, side = this.side = -(this.side || 1); f.stand = k; this._new(f); f.gear = 0; f.flap = .5; f.rpm = .45; f.arr = true;
    const R = this._go(f, [[cx, RZ + side * 2700], [cx, RZ, T.bank], [EAST, RZ, 21], [EAST, TAXI.z, 21], [S.x, TAXI.z, 19], [S.x, S.z - T.nose + T.wb]], 'land', { v: T.climb, air: true, top: 330 }); this._down(f, xt, RZ, 1, Y); this._in(f, S); R.at(0, P0); this._set(f, P0.x - P0.tx * T.wb, P0.z - P0.tz * T.wb, Math.atan2(P0.tx, P0.tz), 0); f.r = R; f.v = T.climb * .92; f.air = true; f.y = this._h(f);
  }
  /** From the runway to the stand. */
  _in(f, S) { const R = f.r, T = f.T, a = R.near(EAST - 21, RZ, f.s1 + 60), b = R.near(EAST, RZ + 24, a, a + 80), c = R.near(EAST - 21, TAXI.z, b, b + 120), d = R.near(S.x + 22, TAXI.z, c); this._mark(f, a, c, 8, T.brake * .8); this._mark(f, c, d, T.taxi, 1); this._mark(f, d, R.len, 4.6, .8); this._mark(f, R.len, R.len + 99, 0, .45); f.off = b; }
  _push(f) { const S = STANDS[f.stand], T = f.T; this._go(f, [[f.x, f.z], [S.x, TAXI.z, 15], [S.x - 30, TAXI.z]], 'push', { back: true }); this._mark(f, 0, f.r.len, 2.4, .3); this._mark(f, f.r.len, f.r.len + 9, 0, .3); }
  _out(f) {
    const T = f.T, n = this.side = -(this.side || 1), R = this._go(f, [[f.nx, f.nz], [f.nx + 8, TAXI.z, 60], [EAST, TAXI.z, 20], [EAST, RZ, 20], [-2150, RZ, 1150], [-4500, RZ + n * 2500]], 'taxi'); const c = R.near(EAST - 20, TAXI.z), h = R.near(EAST, HOLD), g = R.near(EAST - 24, RZ, h);
    this._mark(f, 0, c, T.taxi, 1); this._mark(f, c, g, 6.5, .9); f.gates.push({ s: h, ok: () => this._clear(f, 62) }, { s: g, ok: () => this._ready(f) }); f.go = g; f.stand = null; f.arr = false;
  }
  /** The island hopper: up over the north side of the city to Gull Key, back along the harbour. */
  _hop(f) {
    const T = f.T, K = STRIP, A = HOPPER; f.arr = false; f.top = 150; if (f.at === 'pan') {
      const R = this._go(f, [[f.nx, f.nz], [A.x, 1160, 8.5], [MID, 1146, 9], [MID, RZ, 14], [-60, RZ, 700], [620, 960, 700], [1010, 1210, 420], [1050, K.z, 390], [K.x0 + 196, K.z, 40], [K.x0 + 214, K.z - 6.6, 12], [K.x0 + 232, K.z - 6.6, 6.6], [K.x0 + 232, K.z + 7, 6.6], [1966, K.z + 7, 9], [1955, K.stand.z, 9], [K.stand.x - T.wb, K.stand.z]], 'taxi', { top: 150, to: 'gull' }), x = R.near(A.x, 1171, 0, 30), h = R.near(MID, HOLD, 0, 120), g = R.near(MID + 20, RZ, h, h + 90);
      this._mark(f, 0, h, 5, .8); this._mark(f, h, g, 5, .8); f.gates.push({ s: x, ok: () => this._alpha(f) }, { s: h, ok: () => this._clear(f, 34) }, { s: g, ok: () => this._ready(f) }); f.go = g; this._down(f, K.x0 + 22, K.z, 1, K.y, g + 400); const e = R.near(K.x0 + 196, K.z, f.s1); this._mark(f, e, e + 62, 5, 2.4); this._mark(f, e + 62, R.near(1974, K.z + 7, e + 40), 8, .8); this._mark(f, R.near(1972, K.z + 7, e + 40), R.len, 4, .7); this._mark(f, R.len, R.len + 99, 0, .5); f.off = R.near(1964, K.z + 9, e + 40);
    } else this._leave(f, [[f.nx, f.nz], [1909, K.stand.z, 8], [1909, K.z + 7, 8]]);
  }
  /** From the grass of Gull Key, after this start P, to its stand at the airport. */
  _leave(f, P) {
    const T = f.T, K = STRIP, A = HOPPER, xt = RUNWAY.x1 - 42, R = this._go(f, [...P, [K.x0 + 268, K.z + 7, 6.6], [K.x0 + 268, K.z - 6.6, 6.6], [K.x0 + 246, K.z - 6.6, 30], [K.x0 + 206, K.z, 60], [760, 1990, 1200], [10, 1970, 520], [-235, RZ, 380], [MID, RZ, 14], [MID, 1201, 8], [A.x, 1201, 8], [A.x, A.z - T.wb]], 'taxi', { top: 150, to: 'pan' }), u = R.near(K.x0 + 250, K.z + 7, 0, 600), g = R.near(K.x0 + 238, K.z - 6.4, u, u + 90);
    this._mark(f, 0, u, 8, .8); this._mark(f, 0, 40, 4, .8); this._mark(f, u, g, 4, .8); if (P[0][1] > K.z + 12) f.gates.push({ s: R.near(1909, K.stand.z - 6, 0, 60), ok: () => this._grass(f) }); f.gates.push({ s: g, ok: () => this._grass(f) && this._ready(f) }); f.go = g; this._down(f, xt, RZ, -1, Y, g + 400); const e = R.near(MID + 16, RZ, f.s1), c = R.near(MID, 1118, e); const u0 = R.near(MID, 1184, c); this._mark(f, e, c, 5, 1.2); this._mark(f, c, u0, 8, .8); this._mark(f, u0, R.len, 3, .8); /* round on the stand */ this._mark(f, f.s1 + 210, e, 18, 1.5); this._mark(f, R.len, R.len + 99, 0, .5); f.gates.push({ s: c, ok: () => this._alpha(f) }); f.off = R.near(MID, 1114, e);
  }
  /** Round again: over the runway, a wide circle to the south, and back to the same final approach. */
  _round(f) {
    const T = f.T, d = f.dir, r = T.bank, y = f.y, v = f.v, xt = f.xt, zt = f.to === 'gull' ? STRIP.z : RZ, tail = f.r, s = f.s1, was = f.marks.filter(m => m.s >= s - 1), gates = f.gates.filter(g => g.s > s), off = f.off - s, side = f.to === 'gull' ? -1 : 1, z2 = zt + side * 2 * r, P = [[f.nx, f.nz], [xt + d * 900, zt, 200], [xt + d * (900 + r), zt, r], [xt + d * (900 + r), z2, r], [xt - d * (1250 + r), z2, r], [xt - d * (1250 + r), zt, r], [xt - d * 700, zt, 100]]; for (let q = s - T.wb; q <= tail.len + 1; q += STEP) { tail.at(q, P0); P.push([P0.x, P0.z, .5]); }
    const R = this._go(f, P.slice(0, 7), 'round', { top: Math.max(170, y + 60), v, air: true }); this._join(R, tail, s - T.wb); const lead = f.lead = R.lead; f.s0 = 0; f.y0 = y; f.s1 = lead + T.wb; f.y1 = f.to === 'gull' ? STRIP.y : Y; for (const m of was) this._mark(f, m.s - s + f.s1, m.e - s + f.s1, m.v, m.b); this._mark(f, f.s1 - 1100, f.s1 - 200, T.app, .7); for (const g of gates) f.gates.push({ s: g.s - s + f.s1, ok: g.ok }); f.off = off + f.s1; f.late++; this.log.push({ t: this.t, what: 'round', f }); }
  /** Goes on along another way from its place s. */
  _join(R, B, s) { const m = Math.max(2, Math.round((B.len - s) / R.h) + 1), X = [...R.X], Z = [...R.Z]; B.at(s, P0); const ex = R.X[R.n - 1], ez = R.Z[R.n - 1], gap = hypot2(P0.x - ex, P0.z - ez), k = Math.max(1, Math.round(gap / R.h)); for (let i = 1; i <= k; i++) { X.push(lerp(ex, P0.x, i / k)); Z.push(lerp(ez, P0.z, i / k)); } const n0 = X.length; for (let i = 1; i < m; i++) { B.at(s + i * R.h, P1); X.push(P1.x); Z.push(P1.z); } let l = 0; const S = [0]; for (let i = 1; i < X.length; i++) S.push(l += hypot2(X[i] - X[i - 1], Z[i] - Z[i - 1])); const n = Math.round(l / STEP) + 1, h = l / (n - 1); R.lead = S[n0 - 1]; R.X = new Float64Array(n); R.Z = new Float64Array(n); for (let i = 0, q = 0; i < n; i++) { const a = i * h; while (q < S.length - 2 && S[q + 1] < a) q++; const t = clamp((a - S[q]) / (S[q + 1] - S[q] || 1), 0, 1); R.X[i] = lerp(X[q], X[q + 1], t); R.Z[i] = lerp(Z[q], Z[q + 1], t); } R.n = n; R.h = h; R.len = l; }

  // ---- who may go
  /** Seconds until this one touches down on the runway; 1e9 when it is not on its way there. */
  _eta(f) { if (f.s1 === undefined || f.to === 'gull' || f.t === 'heli' || f.phase === 'away' || f.phase === 'gate' || f.phase === 'push') return 1e9; if (!f.air) return f.phase === 'land' ? 1e9 : (f.s1 - f.s) / 45 + 12; return (f.s1 - f.s) / Math.max(30, f.v); }
  /** Is anything between these two places on the runway, or on the grass strip, that should not be there? */
  _empty(x0, x1, z = RZ, w = 15, me) { const a = Math.min(x0, x1), b = Math.max(x0, x1), y = z === RZ ? Y : STRIP.y; for (const o of this.things) if (o.f !== me && o.x > a && o.x < b && Math.abs(o.z - z) < w + o.r && Math.abs(o.y - y) < 9) return false; return true; }
  /** Before going onto the runway: nobody there, and nobody touching down within s seconds. */
  _clear(f, s) { if (this.closed || (this.rwy && this.rwy !== f)) return false; for (const o of this.list) if (o !== f && this._eta(o) < s) return false; if (!this._empty(RUNWAY.x0 - 10, RUNWAY.x1 + 10, RZ, 15, f)) return false; this.rwy = f; return true; }
  /** Lined up: engines up, a moment of quiet, and nobody in the way. */
  _ready(f) { if (f.v > .3) return false; f.pause = (f.pause || 0) + this.dt; f.rpm = Math.max(f.rpm, Math.min(.5, f.rpm + this.dt * .2)); if (f.pause < 2.4) return false; const gull = f.t === 'hop' && f.at === 'gull', d = f.t === 'hop' && !gull ? 1 : -1; if (!this._empty(f.nx + d * 6, gull ? STRIP.x0 - 10 : d < 0 ? RUNWAY.x0 - 24 : f.nx + 330, gull ? STRIP.z : RZ, 13, f)) return false; f.pause = 0; return true; }
  /** The hopper crosses the taxiway: nobody there, nobody coming, nobody being pushed back in front of it? */
  _alpha(f) { for (const o of this.big) if (o.phase !== 'gate' && o.phase !== 'away' && !o.air && ((Math.abs(o.z - TAXI.z) < 17 && o.x > MID - 50 && o.x < MID + 50) || (o.phase === 'push' && o.stand === 0) || (o.v > .2 && Math.abs(o.z - TAXI.z) < 17 && Math.abs(o.x - MID) < 130 && (MID - o.x) * Math.sin(o.yaw) * (o.back ? -1 : 1) > 0))) return false; return true; }
  _grass(f) { for (const o of this.hoppers) if (o !== f && o.to === 'gull' && o.phase !== 'gate' && o.s1 - o.s < 900) return false; return this._empty(STRIP.x0 - 8, STRIP.x1 + 8, STRIP.z, 13, f); }
  /** The last moment to decide: may it land? */
  _may(f) {
    if (f.to === 'gull') { const o = this.hoppers.find(q => q !== f); return !(o.at === 'gull' && !o.air && o.phase !== 'land' && o.phase !== 'gate') && this._empty(STRIP.x0 - 6, STRIP.x1 - 40, STRIP.z, 11, f); }
    if (this.closed || (this.rwy && this.rwy !== f)) return false; if (f.t === 'hop' && !this._empty(MID - 9, MID + 9, 1126, 18, f)) return false; /* somebody waits where it wants to leave the runway */ if (!(f.t === 'hop' ? this._empty(RUNWAY.x1 + 10, MID - 20, RZ, 13, f) : this._empty(RUNWAY.x0 - 10, RUNWAY.x1 + 10, RZ, 14, f))) return false; this.rwy = f; return true;
  }
  /** Somebody drove in front of a plane that is about to touch down. */
  _late(f) { return f.to === 'gull' ? !this._empty(STRIP.x0 - 30, STRIP.x0 + 190, STRIP.z, 9, f) : !this._empty(f.xt - f.dir * 60, f.xt + f.dir * 420, RZ, 12, f); }

  // ---- every step
  update(dt, walkers = this.walkers) {
    dt = this.dt = Math.min(dt, .1); this.t += dt; this.walkers = walkers; if (--this.tick <= 0) { this.tick = 6; this._look(); } this._plan(dt); for (const f of this.list) f.t === 'heli' ? this._heli(f, dt) : this._fly(f, dt); for (const t of this.tugs) this._tug(t, dt); this._boxes();
  }
  /** Everything a plane has to look out for, a few times a second. */
  _look() { const L = this.things; L.length = 0; const seen = (x, z) => (x > -1720 && x < -860 && z > 1040 && z < 1230) || (x > 1750 && x < 2110 && z > 1920 && z < 2000); for (const e of this.sim?.cars || []) { const p = e.car.p; if (seen(p[0], p[2]) && !e.ghost) L.push({ x: p[0], y: p[1], z: p[2], r: Math.max(1.1, e.car.k.hz * .8), e }); const t = e.trailer?.p; if (t && seen(t[0], t[2])) L.push({ x: t[0], y: t[1], z: t[2], r: 4, e }); } for (const w of this.walkers) if (seen(w.x, w.z)) L.push({ x: w.x, y: w.y, z: w.z, r: .6, w }); for (const f of this.list) if (f.phase !== 'away' && f.y < 60) { const s = Math.sin(f.yaw), c = Math.cos(f.yaw); for (const d of [f.T.nose - 4, 0, 4 - f.T.tail]) L.push({ x: f.x + s * d, y: f.y, z: f.z + c * d, r: 3, f }); } }
  /** Who comes and who goes next: of the big ones never more than one at a time, because they share the way between runway and stands. */
  _plan(dt) {
    for (const f of this.list) if (f.phase === 'away' || f.phase === 'gate') f.wait -= dt; if ((this.wait -= dt) > 0 || this.closed) return; this.wait = .5; const big = this.big, next = (k, ok) => big.filter(f => f.phase === k && f.wait <= 0 && ok(f)).sort((p, q) => p.wait - q.wait)[0];
    if (!this.only && !big.some(f => f.phase === 'land' || f.phase === 'round' || f.phase === 'push' || (f.phase === 'taxi' && f.s < f.go - 2))) {
      const held = new Set(big.map(f => f.stand)), free = f => STANDS.find(S => !!S.jet === (f.t === 'jet') && !held.has(S.k)), a = next('away', f => free(f) && this.hoppers.every(h => Math.abs(this._eta(h) - 62) > 45)); if (a) this._land(a, free(a).k); else { const d = next('gate', f => this._behind(f)); if (d) this._push(d); }
    }
    const [p, q] = this.hoppers; if (p.phase === 'gate' && q.phase === 'gate' && p.wait <= 0 && q.wait <= 0 && !p.hold && !q.hold && p.at !== q.at && (p.ride || q.ride || this._quiet(75))) { this._hop(p); this._hop(q); }
  }
  /** Will the runway stay free for s seconds? */
  _quiet(s) { return !this.rwy && this.list.every(o => this._eta(o) > s) && !this.big.some(o => o.phase === 'taxi' && o.s > o.go - 260); }
  /** Is there room behind it to be pushed back? */
  _behind(f) { for (const o of this.things) if (o.f !== f && o.f?.phase !== 'gate' && o.x > f.x - 60 && o.x < f.x + 11 + o.r && o.z < f.z && o.z > TAXI.z - 14) return false; return !this.hoppers.some(h => h.phase !== 'gate' && !h.air && h.x < 0 && h.z > 1112 && f.stand === 0); }
  /** How far the way in front of it is free, up to D metres. */
  _gap(f, D) { const T = f.T, R = f.r, lead = f.back ? 0 : T.nose - T.wb, tail = f.back ? T.tail : 0; let gap = D; for (const o of this.things) { if (o.f === f || Math.abs(o.y - f.y) > 8) continue; const dx = o.x - f.x, dz = o.z - f.z; if (dx * dx + dz * dz > (D + 34) ** 2) continue; for (let q = 0; q < gap + lead + tail; q += 3) { R.at(f.s + q, P0); const ex = o.x - P0.x, ez = o.z - P0.z, a = ex * P0.tx + ez * P0.tz; if (Math.abs(a) < 2.4 && Math.abs(ex * P0.tz - ez * P0.tx) < T.hw + o.r) { gap = Math.min(gap, q - lead - tail - o.r); break; } } } return Math.max(0, gap); }
  /** Height of its main wheels while it flies. */
  _h(f) { const T = f.T, up = f.s0 === undefined ? 1e9 : f.y0 + T.up * soft(f.s - f.s0, 75), down = f.s1 === undefined ? 1e9 : f.y1 + T.gs * soft(f.s1 - f.s, T.gs > .1 ? 46 : 85); return smin(up, smin(down, f.top, 50), 14); }

  /** How fast it goes: marks on the way, bends in the air, gates that are still shut, somebody in front. */
  _pace(f, dt) {
    const T = f.T, R = f.r, slow = !f.air && !(f.phase === 'land' && f.s < f.off), end = f.air ? (f.s1 ?? 0) + 1 : 1e9; let v = f.air ? T.climb : slow ? T.taxi : 99, brake = 1.2;
    for (const m of f.marks) { if (m.e < f.s || m.s > end) continue; const d = m.s - f.s, q = d <= 0 ? m.v : Math.sqrt(m.v * m.v + 2 * m.b * d); if (q < v) { v = q; brake = Math.max(brake, m.b * 1.6); } }
    if (f.air) { const k = Math.abs(R.bend(f.s + f.v * 2)); if (k > 1e-4) v = Math.min(v, Math.max(T.app, Math.sqrt(5.2 / k))); }
    else if (f.phase !== 'land' || f.s > f.s1 + 30) { const D = 14 + f.v * f.v / 3.2, g = this._gap(f, D); if (g < D) { const q = Math.sqrt(3.2 * Math.max(0, g - 7)); if (q < v) { v = q; brake = 3.4; } f.stuck = f.v < .3 ? (f.stuck || 0) + dt : 0; } else f.stuck = 0; }
    const G = f.gates[0]; if (G) { if (f.s >= G.s - .6 - f.v * f.v / 1.8 - f.v * .25 && G.ok()) { f.gates.shift(); if (G.s === f.go) f.phase = 'roll'; } else v = Math.min(v, Math.sqrt(1.7 * Math.max(0, G.s - f.s - .3))); }
    const a = f.acc = clamp((v - f.v) / .55, -brake, f.air ? 2.2 : 1.1), hard = f.phase === 'land' && !f.air && f.v > 24, w = f.phase === 'climb' ? f.s - f.s0 < 1600 ? 1 : .8 : f.air ? f.phase === 'land' ? .42 : .7 : hard ? f.t === 'hop' ? .3 : .85 : f.back ? .2 : .24 + (a > .3 ? .14 : 0); f.rpm += clamp(w - f.rpm, -dt * .4, dt * .4); f.v = Math.max(0, f.v + a * dt);
  }
  /** Take-off: full power, unless there is somebody on the runway and still time to stop. */
  _roll(f, dt) {
    const T = f.T, d = Math.sign(Math.sin(f.yaw)) || -1, z = f.at === 'gull' && f.t === 'hop' ? STRIP.z : RZ, x = f.nx + d * 5; if (f.v < T.lift * .8 && !f.abort && !this._empty(x, x + d * Math.max(70, f.v * f.v / (2 * T.brake) + 40), z, 10, f)) f.abort = true;
    if (f.abort) { f.acc = f.v > 0 ? -T.brake : 0; f.rpm = Math.max(.24, f.rpm - dt); f.v = Math.max(0, f.v - T.brake * dt); f.stuck = f.v ? 0 : (f.stuck || 0) + dt; if (!f.v && this._empty(x, x + d * 300, z, 11, f)) { f.abort = false; f.stuck = 0; const left = Math.abs((z === RZ ? d < 0 ? RUNWAY.x0 : RUNWAY.x1 : STRIP.x0 - 6) - f.nx); if (left < T.lift * T.lift / (2 * T.go) + 60) this._again(f); } return; }
    f.rpm = Math.min(1, f.rpm + dt * .4); f.acc = T.go * smooth(.2, 1, f.rpm); f.v += f.acc * dt; if (f.v > T.lift) { f.air = true; f.phase = 'climb'; f.s0 = f.s; f.y0 = f.y; }
  }
  /** It had to stop and there is not enough runway left: back to where it started. */
  _again(f) {
    if (f.t === 'hop') { if (f.at === 'gull') { const K = STRIP, x = Math.max(f.nx - 16, K.x0 + 6); this._leave(f, [[f.nx, f.nz], [x, K.z, 6.6], [x, K.z + 13.2, 6.6], [f.nx + 24, K.z + 13.2, 30], [f.nx + 60, K.z + 7, 30]]); } return; }
    const T = f.T, w = TAXI.links[0], n = this.side || 1, R = this._go(f, [[f.nx, f.nz], [w, RZ, 21], [w, TAXI.z, 21], [EAST, TAXI.z, 20], [EAST, RZ, 20], [-2150, RZ, 1150], [-4500, RZ + n * 2500]], 'taxi'), a = R.near(w, TAXI.z), c = R.near(EAST - 20, TAXI.z, a), h = R.near(EAST, HOLD, c), g = R.near(EAST - 24, RZ, h);
    this._mark(f, 0, a, 8, 1); this._mark(f, a, c, T.taxi, 1); this._mark(f, c, g, 6.5, .9); f.gates.push({ s: R.near(w, RZ + 26, 0, a), ok: () => { if (this.rwy === f) this.rwy = null; return true; } }, { s: h, ok: () => this._clear(f, 62) }, { s: g, ok: () => this._ready(f) }); f.go = g;
  }

  _fly(f, dt) {
    const T = f.T; if (f.phase === 'away') return; if (f.phase === 'gate') { if (f.ease) this._ease(f, dt); f.rpm = Math.max(0, f.rpm - dt * .12); f.spin += f.rpm * dt; f.v = f.acc = f.steer = 0; f.door = Math.min(1, f.door + dt * .4); f.lights = f.rpm > .02 ? 1 : 0; return; }
    f.door = Math.max(0, f.door - dt * .7); f.phase === 'roll' ? this._roll(f, dt) : this._pace(f, dt); const R = f.r, was = f.yaw, y0 = f.y; f.s += f.v * dt; f.spin += f.rpm * dt; R.at(f.s, P0);
    // the nose wheel follows the way and the others follow the nose; pushed back it is the other way round
    const dx = f.back ? f.nx - P0.x : P0.x - f.x, dz = f.back ? f.nz - P0.z : P0.z - f.z, l = hypot2(dx, dz) || 1, ux = dx / l * T.wb, uz = dz / l * T.wb; if (f.back) { f.x = P0.x; f.z = P0.z; f.nx = P0.x + ux; f.nz = P0.z + uz; } else { f.nx = P0.x; f.nz = P0.z; f.x = P0.x - ux; f.z = P0.z - uz; }
    const left = R.len - f.s; if (f.phase === 'land' && !f.air && left < 11) { const Q = this._pose(f), k = smooth(11, 1, left); f.x = lerp(f.x, Q.x - Math.sin(Q.yaw) * left, k); f.z = lerp(f.z, Q.z - Math.cos(Q.yaw) * left, k); }
    f.yaw = Math.atan2(f.nx - f.x, f.nz - f.z); f.turn = wrapPi(f.yaw - was) / Math.max(dt, 1e-4); f.steer = f.air ? 0 : wrapPi(Math.atan2(P0.tx, P0.tz) - f.yaw + (f.back ? Math.PI : 0));
    if (f.air) {
      f.y = this._h(f); const g = clamp((f.y - y0) / Math.max(f.v * dt, .01), -.3, .4), e = (f.s1 ?? 1e9) - f.s, down = e < 1900, out = f.phase === 'climb' ? f.s - f.s0 : 0, want = f.phase === 'climb' ? g + .06 : e < 260 ? .085 : f.phase === 'land' && e < 1400 ? g + .1 : g + .035; f.pitch += clamp(want - f.pitch, -dt * .11, dt * .11); f.roll += clamp(-clamp(Math.atan(f.v * f.v * R.bend(f.s) / 9.81), -.55, .55) - f.roll, -dt * .22, dt * .22);
      if (f.t !== 'hop') f.gear = clamp(f.gear + (down ? dt : out > 170 || f.phase === 'round' ? -dt : 0) / 5, 0, 1); f.flap = clamp(f.flap + (down ? dt : out > 700 || (f.phase === 'land' && e > 2600) ? -dt : 0) / 8, 0, 1); if (e <= 1) { f.air = false; f.y = f.y1; f.phase = 'land'; this.heard.push({ k: 'touch', f }); }
    } else { const run = f.phase === 'roll'; f.y = f.x < 0 ? Y : this.w.terrain(f.x, f.z); f.pitch += clamp((run && f.v > T.lift * .9 ? .13 : 0) - f.pitch, -dt * .07, dt * .08); f.roll += clamp(-f.roll, -dt * .3, dt * .3); f.flap = clamp(f.flap + clamp((f.phase === 'taxi' || run ? .5 : f.v < 12 ? 0 : f.flap) - f.flap, -dt / 6, dt / 6), 0, 1); }
    f.lights = f.air || f.phase === 'roll' || (f.phase === 'taxi' && f.s > f.go - 40) || (f.phase === 'land' && f.s < f.off) ? 3 : f.v > .1 || f.rpm > .15 ? 2 : 1; f.fade = f.phase === 'land' && f.t !== 'hop' ? clamp(f.s / 260, 0, 1) : f.phase === 'climb' && f.t !== 'hop' ? clamp(left / 300, 0, 1) : 1;

    // who holds the runway, and what comes next
    if (f.phase === 'land' || f.phase === 'round') {
      const e = f.s1 - f.s, last = T.app * 15; if (f.air) { if (f.phase === 'round' && e < last + 40) f.phase = 'land'; if (f.phase === 'land' && e < last && e > 130) { if (!f.sure) { if (!(f.sure = this._may(f))) return this._round(f); } else if (this.tick === 6 && this._late(f)) { if (this.rwy === f) this.rwy = null; return this._round(f); } } }
      else { if (f.s > f.off && this.rwy === f) this.rwy = null; if (left < .4 && f.v < .3) { f.sure = false; if (f.t === 'hop') { f.at = f.to; f.to = null; this._hopPark(f); } else this._park(f, f.stand, 70 + hash2(this.n, f.id) * 60); f.rpm = .24; } }
    } else if (f.phase === 'push') { if (left < .3 && (f.pause = (f.pause || 0) + dt) > 6) { f.pause = 0; this._out(f); } }
    else if (f.phase === 'climb') { if (f.s > f.s0 + 260 && this.rwy === f) this.rwy = null; if (f.t === 'hop') { if (f.s > f.s0 + 900) { f.phase = 'land'; f.sure = false; } } else if (left < 5) this._away(f, 14 + hash2(this.n, f.id, 3) * 26); }
    // left standing by somebody who parked in front of it: move on once nobody is looking
    if (f.stuck > 45 && !f.ride && !this.eyes.some(q => hypot2(q.x - f.x, q.z - f.z) < 500)) { f.stuck = 0; f.abort = f.sure = false; if (this.rwy === f) this.rwy = null; if (f.t === 'hop') { const o = this.hoppers.find(q => q !== f); if (f.phase === 'land') { f.at = f.to; f.to = null; this._hopPark(f); } else if (o.phase === 'gate') this._hopPark(Object.assign(f, { to: null })); else { f.at = f.to; f.to = null; this._hopPark(f); } } else this._away(f, 20); }
  }

  // ---- the tugs that push planes back
  _tugHome(t) { t.f = null; t.v = 0; t.x = t.S.x + 5.6; t.z = 1209.4; t.yaw = Math.PI; t.go = null; }
  _tug(t, dt) {
    const f = this.big.find(q => q.stand === t.S.k && (q.phase === 'push' || (q.phase === 'gate' && q.wait < 14))), T = f?.T; if (f && f.phase === 'push') { const u = wrapPi(Math.atan2(f.r.at(f.s, P0).tx, P0.tz)), dx = f.nx - (t.px ?? f.nx), dz = f.nz - (t.pz ?? f.nz), m = hypot2(dx, dz); if (m > 1e-4) t.dir = Math.atan2(dx, dz); t.dir ??= u; t.px = f.nx; t.pz = f.nz; t.yaw += clamp(wrapPi(t.dir - t.yaw), -dt * .6, dt * .6); t.x = f.nx - Math.sin(t.yaw) * 4.7; t.z = f.nz - Math.cos(t.yaw) * 4.7; t.v = f.v; t.f = f; return; }
    t.px = t.pz = t.dir = undefined; t.f = null; const X = f ? f.nx : t.S.x + 5.6, Z = f ? f.nz + 4.7 : 1209.4, far = hypot2(X - t.x, Z - t.z); if (far < .25) { t.v = 0; t.yaw += clamp(wrapPi(Math.PI - t.yaw), -dt, dt); return; }
    // drive there: forwards when it lies ahead, backwards when it is near and behind
    const side = far < 9 && !f ? 1 : f ? 1 : 0, a = Math.atan2(X - t.x, Z - t.z), back = side && Math.abs(wrapPi(a - t.yaw)) > 1.7, h = back ? wrapPi(a + Math.PI) : a, v = Math.min(back ? 1.6 : 5, .4 + far * .7) * clamp(1.25 - Math.abs(wrapPi(h - t.yaw)), .3, 1); t.v += clamp(v - t.v, -dt * 2, dt * 1.4); t.yaw += clamp(wrapPi(h - t.yaw), -dt * .8, dt * .8) * clamp(t.v, 0, 1); const s = back ? -1 : 1; t.x += Math.sin(t.yaw) * t.v * dt * s; t.z += Math.cos(t.yaw) * t.v * dt * s; if (far < 1.2) { t.x += (X - t.x) * Math.min(1, dt * 2); t.z += (Z - t.z) * Math.min(1, dt * 2); }
  }

  // ---- the helicopter: straight up, a tour of the island, straight down
  static TOUR = [[PAD.x, PAD.z, 30], [-1500, 900, 80], [-1330, 250, 270], [-960, -560, 500], [-640, -1060, 668], [-430, -1180, 676], [-180, -1290, 678], [-250, -1500, 690], [-520, -1480, 690], [-560, -1250, 640], [40, -820, 420], [700, -560, 230], [880, 200, 170], [640, 1120, 150], [560, 1700, 130], [120, 1960, 95], [-420, 1720, 95], [-1000, 1400, 80], [PAD.x, PAD.z, 30]];
  _heli(f, dt) {
    const T = f.T, R = this._tour ||= (() => { const P = Flights.TOUR, r = new Route(P.map(([x, z], i) => [x, z, 230])); r.K = P.map(([x, z, y], i) => [i ? i === P.length - 1 ? r.len : r.near(x, z, (r.len / P.length) * (i - 3), (r.len / P.length) * (i + 4)) : 0, y]); for (let i = 1; i < r.K.length; i++) if (r.K[i][0] < r.K[i - 1][0] + 40) r.K[i][0] = r.K[i - 1][0] + 40; return r; })(), hgt = s => { const K = R.K; let i = 0; while (i < K.length - 2 && K[i + 1][0] < s) i++; const t = clamp((s - K[i][0]) / (K[i + 1][0] - K[i][0]), 0, 1); return lerp(K[i][1], K[i + 1][1], t * t * (3 - 2 * t)); };
    const head = (to, max, w = 0) => { f.w = damp(f.w || 0, clamp(w + wrapPi(to - f.yaw) * 1.4, -max, max), 3, dt); f.yaw = wrapPi(f.yaw + f.w * dt); }; f.spin += f.rpm * dt; f.lights = f.rpm > .1 ? f.air ? 3 : 2 : 1; const near = (r, h) => this.things.some(o => o.f !== f && hypot2(o.x - PAD.x, o.z - PAD.z) < r && Math.abs(o.y - Y) < h);
    if (f.phase === 'gate') { f.door = Math.min(1, f.door + dt * .6); f.rpm = Math.max(0, f.rpm - dt * .07); if (f.wait <= 0 && !f.hold && !this.closed && !near(9, 4)) { f.phase = 'start'; this._new(f); } return; } f.door = Math.max(0, f.door - dt);
    if (f.phase === 'start') { f.rpm = Math.min(1, f.rpm + dt * .11); if (f.rpm >= 1 && !near(8, 4)) { f.phase = 'up'; f.air = true; f.vy = 0; } return; }
    if (f.phase === 'up') { f.vy += clamp(3 - f.vy, -dt * 1.5, dt * 1.1); f.y += f.vy * dt; head(Math.atan2(R.X[4] - PAD.x, R.Z[4] - PAD.z), .4); if (f.y > 29) { f.phase = 'tour'; f.s = 0; f.v = 0; } return; }
    if (f.phase === 'tour') { const left = R.len - f.s, v = Math.min(T.climb, Math.sqrt(2 * 1.2 * Math.max(0, left - 1)) + .5, Math.abs(f.s - R.K[6][0]) < 520 ? 21 : 99, 8.5 / Math.max(.05, Math.abs(hgt(f.s + 30) - hgt(f.s - 30)) / 60)), a = clamp((v - f.v) * (left < 900 ? 2 : .5), -2.2, 2.4); f.v += a * dt; f.s += f.v * dt; R.at(f.s, P0); f.x = P0.x; f.z = P0.z; const y = hgt(f.s); f.vy += clamp((hgt(f.s + f.v * .6) - y) / .6 + (y - f.y) * .9 - f.vy, -dt * 4, dt * 4); f.y += f.vy * dt; const c = Math.atan2(P0.tx, P0.tz), k = R.bend(f.s), b = clamp(Math.atan(f.v * f.v * k / 9.81), -.5, .5); head(c, .6, k * f.v); f.rr = damp(f.rr || 0, clamp((-b - f.roll) * 1.6, -.45, .45), 4, dt); f.roll += f.rr * dt; f.pitch = damp(f.pitch, -a * .07 - f.v * .0022, 1.6, dt); if (left < 1.2) f.phase = 'down'; return; }
    f.roll = damp(f.roll, 0, 1.5, dt); f.pitch = damp(f.pitch, 0, 1.2, dt); f.v = damp(f.v, 0, 2, dt); f.x = damp(f.x, PAD.x, 2, dt); f.z = damp(f.z, PAD.z, 2, dt); head(Math.PI, .4); const h = f.y - Y, stop = h < 16 && h > 5 && near(8.5, 5), v = stop ? 0 : -Math.max(.7, Math.min(3, h * .22)); f.vy += clamp(v - f.vy, -dt * 1.5, dt * 2); f.y += f.vy * dt; if (f.y <= Y) { f.y = Y; f.v = f.vy = f.w = f.rr = f.roll = f.pitch = 0; f.air = false; f.phase = 'gate'; f.wait = 75; this.heard.push({ k: 'skids', f }); }
  }

  // ---- what cars feel of it
  /** The hulls of everything near the ground, for the physics: boxes that move. */
  _boxes() { const M = this.movers; M.length = 0; for (const f of this.list) { if (f.phase === 'away' || f.y > (f.x < 0 ? Y : STRIP.y) + 9) continue; const s = Math.sin(f.yaw), c = Math.cos(f.yaw), vx = f.back ? -s * f.v : s * f.v, vz = f.back ? -c * f.v : c * f.v; for (const b of f.solid) { b.x = f.x + c * b.u + s * b.f; b.z = f.z - s * b.u + c * b.f; b.y = f.y + b.h0; b.yaw = f.yaw; b.c = c; b.s = s; b.r ||= hypot2(b.hx, b.hz); b.vx = vx; b.vz = vz; b.mover = f; M.push(b); } } for (const t of this.tugs) { const b = t.box, s = Math.sin(t.yaw), c = Math.cos(t.yaw); b.x = t.x; b.z = t.z; b.y = Y; b.yaw = t.yaw; b.c = c; b.s = s; b.r = 2.6; b.vx = t.v * s; b.vz = t.v * c; M.push(b); } }
  /** The wind behind an engine: how hard it pushes at this place, in m/s², into o. */
  blast(x, y, z, o) { o.x = o.z = 0; let hit = false; for (const f of this.list) { if (f.air || f.rpm < .3 || f.phase === 'away' || Math.abs(y - f.y) > 5 || f.t === 'heli') continue; const s = Math.sin(f.yaw), c = Math.cos(f.yaw), dx = x - f.x, dz = z - f.z, b = -(dx * s + dz * c), u = Math.abs(dx * c - dz * s), far = f.t === 'jet' ? 85 : 38; if (b < 1 || b > far) continue; const w = (f.t === 'jet' ? 5.5 : 3.6) + b * .13, a = (f.t === 'jet' ? 15 : 6) * (f.rpm - .25) * (1 - b / far) * Math.exp(-((Math.max(0, u - w * .5) / w * 2) ** 2)); if (a < .05) continue; o.x -= s * a; o.z -= c * a; hit = true; } return hit; }
  /** In every step of the physics: the wind blows loose cars about. */
  push(dt) { if (!this.list.some(f => !f.air && f.rpm > .42 && f.phase !== 'away')) return; for (const e of this.sim.cars) { const p = e.car.p; if (e.frozen || e.ghost || !this.w.airport.at(p[0], p[2])) continue; if (this.blast(p[0], p[1], p[2], P1)) { const k = Math.min(1.6, 1400 / e.car.k.m) * dt; e.car.v[0] += P1.x * k; e.car.v[2] += P1.z * k; } } }

  // ---- the board
  /** Rows for the board in the terminal: time in seconds from now, flight, town, gate, state. */
  board() {
    const L = []; for (const f of this.list) { if (f.t === 'heli' || f.phase === 'away') continue; const hop = f.t === 'hop'; if (hop && f.at !== 'pan' && !(f.to === 'pan')) continue; if (f.phase === 'land' || f.phase === 'round') { if (hop && f.to !== 'pan') { if (f.air && f.s - f.s0 < 700) L.push({ f, in: 0, no: f.no, town: f.town, gate: 1, what: 'Departed', dep: 1 }); continue; } const e = f.air ? (f.s1 - f.s) / Math.max(25, f.v) : 0; L.push({ f, in: e, no: f.no, town: hop ? 'Gull Key' : f.town, gate: hop ? 1 : STANDS[f.stand].gate, what: f.phase === 'round' ? 'Delayed' : f.air ? e < 40 ? 'Landing' : 'On time' : 'Landed', dep: 0 }); continue; }
      const e = f.phase === 'gate' ? Math.max(0, f.wait) : 0; L.push({ f, in: e, no: f.no, town: f.town, gate: f.gate, what: f.phase === 'gate' ? this.closed ? 'Delayed' : e > 45 ? 'On time' : e > 12 ? 'Boarding' : e > 0 ? 'Last call' : 'Gate closed' : f.phase === 'climb' ? 'Departed' : f.stuck > 6 || (f.gates?.length && f.v < .1 && f.phase === 'taxi') ? 'Waiting' : 'Gate closed', dep: 1 }); }
    return L.sort((a, b) => a.in - b.in);
  }
}
