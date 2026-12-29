// Everyday traffic that has passed its driving test: keeps to its lane and the limit, leaves a gap, stops at red lights and stop signs,
// gives way, indicates, waits for people on crossings and does not block junctions.
// While all is well a car simply rolls along its lane (cheap enough for dozens); touch it, and the full physics takes over until it is back in its lane.
import { clamp, lerp, sat, smooth, hypot2, wrapPi } from '../core/math.js';
import { Network, AMBER } from './lanes.js';
import { Lines } from './buses.js';
import { SURF } from '../world/world.js';
const TICK = 4, G = 9.81, RING = 40, GAP = .5; // drivers think 30 times a second; heights are remembered every half metre
/** pull away, comfortable braking, headway in seconds, gap at a standstill, cornering comfort */
const HANDS = { car: [2.0, 2.1, 1.25, 2.1, 1], bike: [2.6, 2.3, 1.15, 1.9, 1.1], truck: [1.25, 1.7, 1.6, 2.6, .8], semi: [.85, 1.5, 1.9, 3.0, .6], bus: [1.1, 1.5, 1.6, 2.5, .7] };
/** Seconds to cover d metres from speed v, pulling away at a up to top. */
const travel = (d, v, top, a) => { if (d <= 0) return 0; top = Math.max(top, .5); v = Math.min(v, top); const r = (top * top - v * v) / (2 * a); return r >= d ? (Math.sqrt(v * v + 2 * a * d) - v) / a : (top - v) / a + (d - r) / top; };
const P0 = {}, P1 = {}, LT = {}, Q0 = {};
const SWING = [26, 20, 16, 13, 10.5, 8.5, 7, 6, 5.2, 4.5, 4]; // metres in which to swing out, the gentlest first
/** Do two boxes on the ground touch? The first lies at (x, z), pointing along (fx, fz). */
const touch = (x, z, fx, fz, hx, hz, b) => { const dx = b.x - x, dz = b.z - z, c = Math.abs(fx * b.fx + fz * b.fz), s = Math.abs(fx * b.fz - fz * b.fx); return Math.abs(dx * fx + dz * fz) < hz + b.hz * c + b.hx * s && Math.abs(dx * fz - dz * fx) < hx + b.hx * c + b.hz * s && Math.abs(dx * b.fx + dz * b.fz) < b.hz + hz * c + hx * s && Math.abs(dx * b.fz - dz * b.fx) < b.hx + hx * c + hz * s; };

export class Traffic {
  constructor(sim, rnd = Math.random) { this.sim = sim; this.w = sim.world; this.net = sim.world.net ||= new Network(sim.world); this.rnd = rnd; this._lines = null; this.t = rnd() * 48; this.n = 0; this.drivers = new Set(); this.free = []; this.pool = []; this.people = []; this.ban = null; this.lot = null; /* cars parked at the kerb */ this.calm = 1; this.care = 1; /* below 1 when it is wet, white or foggy */ this.onHorn = null; this.before = dt => this.step(dt); sim.before.push(this.before); }
  /** Bus lines, worked out when the first bus needs them. */
  get lines() { return this._lines ||= new Lines(this.w, this.net); }
  dispose() { const i = this.sim.before.indexOf(this.before); if (i >= 0) this.sim.before.splice(i, 1); }
  /** Whoever is not on rails is watched as a body: players, racers, cars that have been hit, trailers. */
  step(dt) {
    this.t += dt; if (this.n++ % TICK) return; const F = this.free, slow = this.n % (TICK * 4) === 1; let n = 0;
    const put = (c, e, lane) => { const b = this.pool[n] ||= {}, k = c.k, l = hypot2(c.f[0], c.f[2]) || 1; if (b.e !== e || b.c !== c) { b.e = e; b.c = c; b.at = undefined; } b.x = c.p[0]; b.y = c.p[1] - k.h; b.z = c.p[2]; b.fx = c.f[0] / l; b.fz = c.f[2] / l; b.vx = c.v[0]; b.vz = c.v[2]; b.v = hypot2(b.vx, b.vz); b.hx = k.hx; b.hz = k.hz; b.human = (e.kind === 'player' && !e.empty) || e.kind === 'ai'; b.id = e.id; if (lane && (slow || b.at === undefined)) { const q = this.near(b.x, b.z, b.fx, b.fz); b.at = q && q.d < 9 ? q : null; } F[n++] = b; };
    for (const e of this.sim.cars) { if (e.ghost || (e.driver?.rail && !e.driver.by?.over) || (e.slot && !e.moved)) continue; put(e.car, e, true); if (e.trailer) put(e.trailer, e, false); } F.length = n;
  }
  /** Nearest lane going roughly the way (fx, fz): { L, s, u, d } or null. */
  near(x, z, fx, fz) {
    const G = this.grid(), k = (Math.floor(x / 64) + 64) * 256 + Math.floor(z / 64) + 64; let best = null, bd = 60; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const C = G.get(k + i * 256 + j); if (C) for (const L of C) { this.net.lane(L); let q = -1, m = (bd + 3) ** 2; for (let a = 0; a < L.n; a++) { const d = (L.x[a] - x) ** 2 + (L.z[a] - z) ** 2; if (d < m && L.tx[a] * fx + L.tz[a] * fz > .35) { m = d; q = a; } } if (q < 0) continue; const c = project(L, x, z, q); if (c.d < bd) { bd = c.d; best = c; best.L = L; } } } return best;
  }
  /** Lanes by 64 m cell, and places to start from. */
  grid() {
    if (this.cells) return this.cells; const G = this.cells = new Map(), S = this.spots = new Map(); for (const L of this.net.lanes) { if (L.r.dirt || L.r.type === 'circuit' || L.r.type === 'runway') continue; const r = L.r, e = L.e; let last = -99; for (let k = 0; k < r.n; k++) { const i = (e.i0 + k) % r.n, key = (Math.floor(r.x[i] / 64) + 64) * 256 + Math.floor(r.z[i] / 64) + 64; let c = G.get(key); if (!c) G.set(key, c = []); if (!c.includes(L)) c.push(L); if (k * 4 - last >= 12) { last = k * 4; let q = S.get(key); if (!q) S.set(key, q = []); q.push({ L, x: r.x[i], z: r.z[i], f: (L.fwd ? k * 4 : e.len - k * 4) / e.len }); } if (k && i === e.i1) break; } } return G;
  }
  /** Can a vehicle of this kind go down there? */
  open(L, D) { return !L.r.dirt && !(L.to.J.n.dead && !L.to.J.turn) && !(D?.semi && !['highway', 'main'].includes(L.r.type)) && !(D?.big && L.r.type === 'pass') && !this.ban?.has(L.r); }
  /** Somewhere to appear: out of sight, in an empty bit of lane. at: [{x, z, fx, fz}] the players and which way they look. */
  spot(at, rmin, rmax, o = {}) {
    this.grid(); const a = o.from || at[this.rnd() * at.length | 0], len = o.len || 5; for (let t = 0; t < (o.tries || 24); t++) {
      const r = Math.sqrt(lerp(rmin * rmin, rmax * rmax, this.rnd())), th = this.rnd() * 6.283, c = this.spots.get((Math.floor((a.x + Math.sin(th) * r) / 64) + 64) * 256 + Math.floor((a.z + Math.cos(th) * r) / 64) + 64); if (!c) continue; const p = c[this.rnd() * c.length | 0], L = this.net.lane(p.L); if (L.len < 24 || !this.open(L, o) || (o.lane !== undefined && L.i !== Math.min(o.lane, L.side.length - 1))) continue; const s = clamp(p.f * L.len + (this.rnd() - .5) * 8, len, L.len - 6); if (o.city !== undefined && o.city !== inTown(L)) continue; if (o.ok && !o.ok(L, s)) continue;
      const q = L.at(s, P0), G = this.w.tunnels; if (G && a.y !== undefined && hypot2(q.x - a.x, q.z - a.z) < 330) { /* nobody sees what drives above a tunnel, or below the hill */ const y = L.r.point(L.r.s[L.e.i0] + (L.fwd ? L.from.trim + s : L.e.len - L.from.trim - s), 0, {}).y; if (!!G.in(q.x, y + 1, q.z) !== !!G.in(a.x, a.y + .5, a.z) && Math.abs(y - a.y) > 9) continue; } if (at.some(b => { const dx = q.x - b.x, dz = q.z - b.z, d = hypot2(dx, dz); return d < rmin || (o.hide !== false && d < (o.see || 150) && (dx * b.fx + dz * b.fz) / (d || 1) > .45); })) continue;
      const room = len + 8 + (o.v ?? 6) * .9; if ([...L.cars, ...L.moving, ...L.tails].some(D => { const w = D.T === L ? D.s : D.on(L) ?? D.s / D.T.len * L.len; return w - D.back < s + room && w > s - room - 4; }) || this.free.some(b => hypot2(b.x - q.x, b.z - q.z) < 12 + len + b.hz)) continue; return { L, s, x: q.x, z: q.z, tx: q.tx, tz: q.tz };
    } return null;
  }
  horn(D, kind) { if (this.t - (this.lastHorn ?? -9) < .35) return; this.lastHorn = this.t; this.onHorn?.(D.e, kind); }
}
/** A stretch of road with a junction of the town at both ends. */
export const inTown = L => !!(L.e.a.city && L.e.b.city);
/** Closest point of a track near sample q: { s, u (left +), d }. */
function project(L, x, z, q) { let best = { d: 1e9, s: 0, u: 0 }; for (let i = Math.max(0, q - 1); i < Math.min(L.n - 1, q + 1); i++) { const ax = L.x[i], az = L.z[i], dx = L.x[i + 1] - ax, dz = L.z[i + 1] - az, h = dx * dx + dz * dz || 1, t = clamp(((x - ax) * dx + (z - az) * dz) / h, 0, 1), ex = x - ax - dx * t, ez = z - az - dz * t, d = hypot2(ex, ez); if (d < best.d) best = { d, s: L.S[i] + Math.sqrt(h) * t, u: (ex * dz - ez * dx) / Math.sqrt(h) }; } return best; }

export class Driver {
  /** L: lane to start on, s: how far along it. */
  constructor(sys, e, L, s, o = {}) {
    const k = e.car.k, spec = e.spec, rnd = sys.rnd, T = e.trailer, type = o.type || (T ? 'semi' : spec.id === 'citybus' ? 'bus' : spec.kind === 'truck' ? 'truck' : k.bike ? 'bike' : 'car'), h = HANDS[type]; Object.assign(this, { sys, net: sys.net, e, c: e.car, type, A: h[0] * lerp(.85, 1.2, rnd()), B: h[1], H: h[2] * lerp(.85, 1.25, rnd()), S0: h[3] * lerp(.85, 1.25, rnd()), pace: lerp(.90, 1.04, rnd()), turnF: h[4], rnd, id: sys.id = (sys.id || 0) + 1, big: type === 'bus' || type === 'truck', semi: type === 'semi' });
    this.wb = k.wb; this.nose = k.hz - k.wheel[0].z; this.back = k.hz + k.wheel[0].z; if (T) this.back = spec.dims.wheelbase / 2 - (spec.hitch[2] - T.spec.pin[0] - T.spec.dims.length / 2); this.len = this.nose + this.back; this.hx = k.hx; this.tick = this.id % TICK; this.rail = false; this.ry = new Float32Array(RING); this.rb = new Float32Array(RING); this.trail = []; this.plan = []; this.dyn = [0, 0, 0, 0]; this.O = {}; this.mode = 'rail'; this.ind = 0; this.line = o.line || null; this.route = this.line ? W => this.line.get(W.from.side) === W.to.side : o.route || null; this.pull = this.halt = this.last = null; sys.drivers.add(this); this.board(L, s, o.v ?? 0); this.pose(1 / 120, true);
  }
  /** Get onto a lane. keep: the car is already there and only needs to be picked up smoothly. */
  board(L, s, v, keep) {
    const net = this.net, c = this.c; net.use(net.lane(L)); this.T = L; this.s = s; this.v = v; this.a = 0; this.want = 0; this.dist = 1000; this.urgent = false; this.off = 0; this.lc = null; this.goal = null; this.ok = null; this.turnOk = null; this.wait = 0; this.still = 0; this.block = null; this.by = null; this.held = 0; this._shut(); L.cars.push(this); this.trail.length = 0; this.plan.length = 0; this.choose(); const p = L.at(s, this.O);
    if (keep) { const f = c.f, w = c.k.wheel, fx = c.p[0] + f[0] * w[0].z, fz = c.p[2] + f[2] * w[0].z, l = hypot2(f[0], f[2]) || 1; this.off = (fx - p.x) * p.tz - (fz - p.z) * p.tx; this.ease = { u: this.off, d: 0, D: Math.max(9, Math.abs(this.off) * 9) }; this.rx = fx - f[0] / l * this.wb; this.rz = fz - f[2] / l * this.wb; } else { this.ease = null; const q = L.at(Math.max(0, s - this.wb), P1); this.rx = q.x - q.tx * Math.max(0, this.wb - s); this.rz = q.z - q.tz * Math.max(0, this.wb - s); }
    for (let i = 0; i < RING; i++) { const q = L.at(Math.max(0, s - i * GAP), P1), j = (((this.dist / GAP | 0) - i) % RING + RING) % RING; this.ry[j] = q.y; this.rb[j] = q.b; } this.rail = true; this.mode = 'rail'; this.e.frozen = true;
  }
  /** Leave the rails: hand the car over to the physics. */
  leave() { if (!this.rail) return; this._shut(); this._home(); this.rail = false; this.e.frozen = false; this._out(this.T); if (this.lc) this.lc.from.moving.delete(this); for (const t of this.trail) t.T.tails.delete(this); this.trail.length = 0; this.lc = null; this.ok = this.turnOk = null; this.goal = null; }
  gone() { this.leave(); this.sys.drivers.delete(this); }
  _out(T) { const i = T.cars.indexOf(this); if (i >= 0) T.cars.splice(i, 1); }

  // ---- where to
  /** Pick a way out of the junction ahead, and be in the right lane for it. */
  choose() {
    const { net, sys } = this, L = this.T; if (!L.lane) return; const J = L.to.J; net.ways(J); const opt = [], easy = this.semi || this.big; if (this.line) { if (!this.line.has(L.side)) { const o = sys.lines.through(L.side); if (o.length) this.line = o[this.rnd() * o.length | 0]; } if (!this.pull) this.halt = sys.lines.ahead(L.side, this.s + this.nose, this.last); } for (const M of L.side) { if (this.line && M !== L.side.at(-1)) continue; net.lane(M); for (const W of M.next || []) { if (!sys.open(W.to, this)) continue; if (W.long ? !easy : easy && W.kind === 'R' && M.next.some(q => q.long)) continue; if (this.semi && W.minR < 11 && W.kind !== 'S') continue; const d = Math.abs(M.i - L.i); let w = W.kind === 'S' ? 3 : W.kind === 'R' ? 1.25 : 1; if (d) w *= L.len - this.s > 60 + 45 * d ? .8 / d : .02; if (W.kind !== 'S' && this.v ** 2 > W.v[0] ** 2 + 5 * Math.max(1, L.len - this.s)) w *= .002; /* too late to slow down for a corner this near */ if (this.route) w *= this.route(W) ? 50 : 1; if (this.home && J.city && W.to.e.a.city !== W.to.e.b.city) w *= .25; if (this.semi && W.to.r.type === 'highway') w *= 4; opt.push([W, w]); } }
    if (this.line && opt.some(o => this.route(o[0]))) for (let i = opt.length; i--;) if (!this.route(opt[i][0])) opt.splice(i, 1); // a bus never takes a wrong turning
    if (!opt.length) { this.goal = L.next?.find(W => !W.long) || L.next?.[0] || null; } else { let r = this.rnd() * opt.reduce((a, o) => a + o[1], 0); this.goal = opt[opt.length - 1][0]; for (const [W, w] of opt) if ((r -= w) < 0) { this.goal = W; break; } } this._plan();
  }
  _plan() { const L = this.T; if (!L.lane) return; const W = this.goal?.from === L ? this.goal : L.next?.filter(q => this.sys.open(q.to, this) && (!q.long || this.semi || this.big)).sort((a, b) => (a.kind !== 'S') - (b.kind !== 'S'))[0] || L.next?.[0]; this.plan.length = 0; if (W) { this.net.lane(W.to); this.plan.push(W, W.to); } this.ok = null; this.turnOk = null; this.stopped = 0; this.ticket = 0; this.wait = 0; this.jam = false; }
  _shift(over) { // on to the next stretch
    const T = this.T, N = this.plan.shift(); if (!N) return false; if (this.by) { for (const M of this.by.M) M.moving.delete(this); this.by.M = []; } this._out(T); T.tails.add(this); this.trail.push({ T, at: this.dist - over }); this.T = this.net.use(N); this.s = over; N.cars.push(this); if (N.lane) { if (this.plan.length === 0) this.choose(); } else { this.entered = this.sys.t; } return true;
  }
  /** Position of my front axle measured on a track I have already left. */
  on(T) { if (T === this.T) return this.s; for (const t of this.trail) if (t.T === T) return T.len + this.dist - t.at; return null; }

  // ---- thinking
  update(dt) { if (!this.rail) { this.manual(dt); return; } if (++this.tick >= TICK) { this.tick = 0; this.think(dt * TICK); if (!this.rail) return; } const up = (this.urgent ? 60 : 5.5) * dt, dn = (this.urgent ? 90 : 9) * dt; this.a += clamp(this.want - this.a, -dn, up); let v = this.v + this.a * dt; if (v <= 0) { v = 0; if (this.a < 0) this.a = 0; } this.v = v; this.move(v * dt); this.pose(dt); }
  think(dt) {
    const { sys, net, T, v, nose } = this, t = sys.t, plan = this.plan; const hurry = this.pace * sys.care * Math.sqrt(Math.min(1, this.turnF)); let v0 = T.speed(this.s) * hurry, stop = 1e9, urgent = false; this.ind = 0;
    // bends and junctions coming up
    let d = T.len - this.s; for (const N of plan) { if (!N.v) break; v0 = Math.min(v0, Math.sqrt((N.v[0] * hurry) ** 2 + 2 * this.B * .8 * Math.max(0, d))); if ((d += N.len) > 140) break; }
    if (this.slow) { v0 = Math.min(v0, this.slow); this.slow = 0; } if (this.by) v0 = Math.min(v0, this.by.v);
    let a = v <= v0 ? this.A * (1 - (v / Math.max(v0, .1)) ** 4) : -Math.min(3 + clamp((v - v0 - 2) * .4, 0, 2.4), (v - v0) * 1.3 + .15); const reach = 16 + v * 2.2 + v * v / 5, W = T.lane ? plan[0] : T;
    // the car in front
    const F = this.ahead(reach); this.lead = F; if (F) { const dv = v - F.v, s = this.S0 + Math.max(0, v * this.H + v * dv / (2 * Math.sqrt(this.A * this.B))), g = Math.max(F.gap, .08); let b = this.A * (1 - (v / Math.max(v0, .1)) ** 4 - (s / g) ** 2); if (v < .12 && F.gap < this.S0 + .7) b = Math.min(b, 0); a = Math.min(a, b); if (b < -4) urgent = true; }
    // the junction
    if (W && !W.lane) { const J = W.J, dl = T.lane ? T.len - this.s - nose : -this.s - nose, look = 14 + v * 1.2 + v * v / 3; // dl: my bumper to the end of the lane
      if (dl < 46 + v * 1.5 && W.kind !== 'S') this.ind = W.kind === 'L' ? 1 : 2;
      if (T.lane && dl < look) { if (!this.enter(W, dl)) stop = Math.min(stop, dl - .45); } if (W.hold !== null) { const dh = dl + W.hold, sure = this.turnOk === W && (dh < .3 || v * v / (2 * dh) > 3.5); if (!sure && dh < look && dh > -2.2) { if ((!T.lane || !J.sig || this.ok === W) && this.gap(W, dl, dh)) this.turnOk = W; else { this.turnOk = null; stop = Math.min(stop, dh); } } } const g = this.guard(W, dl); if (g !== null) { stop = Math.min(stop, g); if (g < v * v / 7) urgent = true; }
    }
    // players, racers, wrecks and people in or about to be in the way
    const b = this.watch(reach); if (b) { if (b.v > .5) { const dv = v - b.v, s = this.S0 + Math.max(0, v * this.H * .8 + v * dv / (2 * Math.sqrt(this.A * this.B))); a = Math.min(a, this.A * (1 - (s / Math.max(b.gap, .08)) ** 2)); } else stop = Math.min(stop, b.gap - this._keep(b)); if (b.gap < v * v / 7 + 1) urgent = true; } this.block = b; if (b) this.round(b, dt); else if (this.held) this.held = 0; if (this.by) this.passing(dt);
    if (this.halt || this.pull) stop = Math.min(stop, this.pulling(dt));
    if (stop < 1e8) { const vs = Math.sqrt(2 * 1.45 * Math.max(stop, 0)); if (stop < .12) a = Math.min(a, v > .02 ? -Math.max(3, v * v / .2) : 0); else if (v > vs * .97) a = Math.min(a, -v * v / (2 * stop)); else a = Math.min(a, (vs - v) * 1.4); if (v * v / (2 * Math.max(stop, .05)) > 4.5) urgent = true; }
    // hands, feet and patience
    if (v < .05 && a > .1) { this.wake ??= lerp(.25, .85, this.rnd()) * (this.big || this.semi ? 1.5 : 1); if ((this.wake -= dt) > 0) a = 0; } else this.wake = undefined; this.want = clamp(a, -8.2, this.A); this.urgent = urgent; this.still = v < .3 ? this.still + dt : 0; if (v > 3) this.fed = 0;
    if (b && (b.human || b.body.guest) && v < .5 && b.v < 1) { this.fed = (this.fed || 0) + dt; if (this.fed > 3.5 + this.id % 3) { sys.horn(this, this.fed > 9 ? 2 : 1); this.fed = -4 - this.rnd() * 5; } } this.lanes(dt, F, b);
    if (this.trail.length) { const q = this.trail[0]; if (this.dist - q.at > this.back + .3) { q.T.tails.delete(this); this.trail.shift(); } }
  }
  /** The nearest car in my path: { gap, v, D } */
  ahead(reach) {
    let best = null, gap = reach, off = -this.s - this.nose; const T0 = this.T, take = (g, D) => { if (g < gap && (!D.aside || this.pull)) { gap = g; best = D; } }, tail = (T, o, lim) => { for (const D of T.tails) if (D !== this) { const p = D.on(T); if (p !== null && p - D.back < (lim ?? 1e9)) take(o + p - D.back, D); } };
    const scan = (T, o, first) => { for (const D of T.cars) if (D !== this && (!first || D.s > this.s || (D.s === this.s && D.id < this.id))) take(o + D.s - D.back, D); for (const D of T.moving) if (D !== this) { const s = D.s / D.T.len * T.len; if (!first || s > this.s) take(o + s - D.back, D); } tail(T, o); };
    scan(T0, off, true); if (!T0.lane) this._beside(T0, off, take); let o = off + T0.len; for (const N of this.plan) { if (o > gap) break; scan(N, o, false); if (!N.lane) this._beside(N, o, take); o += N.len; }
    if (this.lc) { const M = this.lc.from, s = this.s / T0.len * M.len; if (Math.abs(this.off) > .5) { T0.at(this.s, P0); M.at(s, P1); const w = hypot2(P0.x - P1.x, P0.z - P1.z), k = this.lc.dir; for (const D of M.cars) if (D !== this && !(D === this.lc.sure && D.v < .4) && D.s > s && w + k * (this.off - D.off) < this.hx + D.hx + .45) take(D.s - s - D.back - this.nose, D); } } if (this.by && T0.lane) for (const M of this.by.M) { const s = this.s / T0.len * M.len; for (const D of M.cars) if (D !== this && D.s > s) take(D.s - s - D.back - this.nose, D); } // whoever I am pulling out from behind, until I am clear of them
    if (!best) return null; const F = this.F ||= {}; F.gap = gap; F.v = best.v; F.D = best; return F;
  }
  /** On a way through a junction: cars peeling off beside me, and cars joining the lane I am heading for. */
  _beside(W, o, take) {
    for (const q of W.sib) { for (const D of q.k.cars) if (D !== this && D.s - D.back < q.t1 && D.s > (W === this.T ? this.s : -1)) take(o + D.s - D.back, D); for (const D of q.k.tails) if (D !== this) { const p = D.on(q.k); if (p !== null && p - D.back < q.t1) take(o + p - D.back, D); } }
    const mine = W === this.T ? W.len - this.s : 1e9; for (const m of W.merge) for (const D of m.k.cars) if (D !== this && D.s > m.t0 - 1 && (m.k.len - D.s < mine - .01 || (mine < 1e8 && Math.abs(m.k.len - D.s - mine) < .01 && D.id < this.id))) take(o + W.len - (m.k.len - D.s) - D.back, D);
  }
  /** May I cross the stop line? d: metres from my bumper to it. */
  enter(W, d) {
    const { sys, v } = this, J = W.J, brake = v * v / (2 * Math.max(d, .05)); if (d < -.6 || (this.ok === W && brake > 3.6)) return true; // too late to stop, so clear the junction
    if (J.sig) { const l = this.net.light(W, sys.t, LT); if (l.state === 2) { if (this.ok === W && d < .3 && v > 3) return true; this.ok = null; return false; } if (l.state === 1 && brake < 3.4) { this.ok = null; return false; } }
    else if (J.all) { if (!this.queue(W, d)) return false; }
    if (!this.room(W, d)) { this.ok = null; return false; } this.ok = W; return true;
  }
  /** All-way stop: come to a halt, then go in the order of arrival. */
  queue(W, d) { const J = W.J; if (this.ok === W) return true; if (d < 3 && this.v < .25 && !this.ticket) this.ticket = J.count = (J.count || 0) + 1; if (!this.ticket) return false; if ((this.stopped += TICK / 120) < .9) return false; for (const a of J.arms) for (const L of a.inn) for (const D of L.cars) if (D !== this && D.ticket && D.ticket < this.ticket && D.plan[0] && !D.plan[0].lane && D.ok !== D.plan[0] && this._meets(W, D.plan[0]) && !D.jam) return false; for (const c of W.conf) for (const D of c.k.cars) if (D.s - D.back < c.t1) return false; return true; }
  _meets(a, b) { return a.conf.some(c => c.k === b); }
  /** Is there space for me on the far side? Nobody waits in the middle of a crossing. */
  room(W, d) {
    const M = W.to; let rear = 1e9, vr = 0; const see = (s, D) => { if (s < rear) { rear = s; vr = D.v; } }; for (const D of M.cars) if (D !== this && !D.aside) see(D.s - D.back, D); for (const D of M.moving) see(D.s / D.T.len * M.len - D.back, D); if (rear > 60) return true; let need = this.len + this.S0 * .8; for (const D of W.cars) if (D !== this) need += D.len + 2; for (const m of W.merge) for (const D of m.k.cars) if (D !== this) need += D.len + 2; const soon = Math.min(4, travel(d + W.len, this.v, 8, this.A)); this.jam = rear + vr * soon * .8 < need; return !this.jam;
  }
  /** Time until D reaches point p of way k; Infinity when it is going to wait. */
  eta(D, k, p) {
    const way = D.T === k, s = way ? D.s : D.plan[0] === k ? D.s - D.T.len : null; if (s === null) return Infinity; const d = p - s - D.nose; if (d <= 0) return 0;
    if (!way) { const line = Math.max(.1, -s - D.nose), brake = D.v * D.v / (2 * line); if (k.J.sig) { const l = this.net.light(k, this.sys.t, LT); if (l.state === 2 ? brake < 6 : l.state === 1 ? brake < 3.4 : travel(line, D.v, k.top, 1.6) > l.left + AMBER * .6) return Infinity; if (D.jam && D.v < 1) return Infinity; } else if (k.J.all && D.ok !== k) return Infinity; }
    return k.hold !== null && D.turnOk !== k ? Infinity : travel(d, D.v, k.top, 1.6);
  }
  /** Is there a big enough gap to cross everyone I must give way to? dl: bumper to the end of the lane, dh: bumper to the point where I wait. */
  gap(W, dl, dh) {
    const { sys, v, net } = this, J = W.J; if (dh < -.8 && v > 1) return true; if (W.stop) { if (v < .25 && dh < 2.2) this.stopped += TICK / 120; if (this.stopped < .8) return false; } if (!J.sig && !this.room(W, dl)) return false;
    if (v < 1) this.wait += TICK / 120; const ease = clamp(1.3 - this.wait * .035, .35, 1.3), top = Math.max(3, W.v[W.n >> 1]);
    for (const c of W.conf) {
      if (!net.yields(W, c.k)) continue; const reach = travel(dl + c.s0, v, top, this.A), clear = travel(dl + c.s1 + this.len + .4, v, top, this.A), mine = travel(dl + W.len, v, top, this.A);
      const fits = (eta, speed, len) => eta === Infinity || eta + (c.t1 - c.t0 + len) / Math.max(speed, 2) < reach - .2 || (c.type === 'merge' ? eta + (c.k.len - c.t0) / Math.max(speed, 4) > mine + ease + Math.max(0, speed - top) / 2.2 : clear + ease * .8 < eta);
      for (const D of c.k.cars) if (D !== this && D.s - D.back < c.t1 && !fits(this.eta(D, c.k, c.t0), D.v, D.len)) return false;
      for (const D of c.k.tails) if (D !== this) { const p = D.on(c.k); if (p !== null && p - D.back < c.t1 && travel(c.t1 - p + D.back, D.v, 14, 1) > reach - .1) return false; }
      for (const D of c.k.from.cars) if (D.plan[0] === c.k && D.T.len - D.s < 130 && !fits(this.eta(D, c.k, c.t0), Math.max(D.v, 4), D.len)) return false;
      for (const b of sys.free) if (b.at && b.at.L.e === c.k.from.e && b.at.L.fwd === c.k.from.fwd) { const s = b.at.L.len - b.at.s; if (s > 170 || (b.v < 1 && s > 3) || (J.sig && b.v * b.v / 7 < s && net.light(c.k, sys.t, LT).state === 2)) continue; if (!fits(Math.max(0, s + c.t0 - b.hz) / Math.max(b.v, 3), b.v, b.hz * 2)) return false; }
    } return true;
  }
  /** Somebody already crossing in front of me, whatever the rules say. Returns the distance to stop in, or null. */
  guard(W, dl) {
    const { v, net } = this, since = this.T === W ? this.entered : Infinity; let stop = null; for (const c of W.conf) {
      const d = dl + c.s0; if (d < -1 || d > 30 + v * 2) continue; const first = net.yields(c.k, W) ? 1 : net.yields(W, c.k) ? -1 : 0, check = (D, p) => {
        const rear = p - D.back, nose = p + D.nose; if (rear > c.t1 + .2 || (c.type === 'merge' && nose > c.t0)) return; // gone, or already my leader
        if (nose < c.t0 - .3) { if (first < 0 || (first > 0 && D.turnOk !== c.k) || (!first && !(D.entered < since || (D.entered === since && D.id < this.id)))) return; if (travel(c.t0 - nose, D.v, 12, 1.5) > travel(dl + c.s1 + this.len, v, 12, this.A) + .3) return; }
        if (travel(c.t1 + .3 - rear, D.v, Math.max(D.v, 6), 1.2) + .15 < travel(d, Math.max(v, 1), Math.max(v, 4), this.A)) return; if (stop === null || d - .7 < stop) stop = d - .7; };
      for (const D of c.k.cars) if (D !== this) check(D, D.s); for (const D of c.k.tails) if (D !== this) { const p = D.on(c.k); if (p !== null) check(D, p); }
    } return stop;
  }
  /** Bodies that do not follow the rules: how far until one is in my path, now or by the time I get there. */
  watch(reach) {
    const { sys, v, hx } = this; let best = null; const near = reach + 12, c = this.c, x0 = c.p[0], z0 = c.p[2]; let n = 0; const L = this._w ||= []; const by = this.by?.skip; for (const b of sys.free) if (b.e !== this.e && Math.abs(b.x - x0) < near && Math.abs(b.z - z0) < near && Math.abs(b.y - c.p[1]) < 4 && !(by && b.v < .5 && by.includes(b.c))) L[n++] = b; let m = 0; const M = this._m ||= []; for (const p of sys.people) if (Math.abs(p.x - x0) < 32 && Math.abs(p.z - z0) < 32 && !(Math.abs(p.y - c.p[1]) > 5) /* not those on the hill above a tunnel */ && !(by && by.includes(p) && !(p.v > .3))) M[m++] = p; if (!n && !m) return null;
    let T = this.T, i = 0, s = this.s + this.nose - .4; const lim = Math.min(reach, m && !n ? 34 : 90), o = P0, B = this.B0 ||= {}, R = hx + .3, lag = this.semi ? 9 : 0, hit = (g, sp, who, person) => { if (!best || g < best.gap) { best = B; B.gap = Math.max(0, g); B.v = Math.max(0, sp); B.person = person; B.human = !!who.human; B.body = who; } };
    for (let gap = -.4; gap < lim; gap += 1.6, s += 1.6) {
      while (s > T.len) { s -= T.len; T = this.plan[i++]; if (!T || !T.n) return best; } if (best && gap > best.gap + 3) break; T.at(s, o); let off = T === this.T || this.by ? this.sway(gap + this.nose) : 0, slack = 0; if (lag && this.ease) { const u = this.sway(gap + this.nose - lag); slack = Math.abs(u - off) / 2; off = (u + off) / 2; } const X = o.x + o.tz * off, Z = o.z - o.tx * off, tm = v > .5 ? gap / Math.max(v, 1.5) : gap / 3;
      for (let j = 0; j < n; j++) {
        const b = L[j], al = b.fx * o.tx + b.fz * o.tz, ab = Math.abs(al), hl = Math.max(.2, b.hz - .3), N = Math.max(1, Math.ceil(hl / 1.7)), ext = ab * .3 + (1 - ab) * b.hx, W = R + slack + ab * b.hx + (1 - ab) * .3;
        for (let q = -N; q <= N; q++) { const h = q / N * hl, ex = b.x + b.fx * h - X, ez = b.z + b.fz * h - Z, f = ex * o.tx + ez * o.tz; if (f < -.85 || f > .85 || Math.abs(ex * o.tz - ez * o.tx) > W) continue; hit(gap + f - ext, b.vx * o.tx + b.vz * o.tz, b, false); }
        if (b.v > 3 && ab < .85 && tm < 3.2 && gap > 0) { const ex = b.x + b.vx * tm - X, ez = b.z + b.vz * tm - Z; if (hypot2(ex, ez) < R + b.hz + .5) hit(gap - 2.5, 0, b, false); }
      }
      if (gap > -.5) for (let j = 0; j < m; j++) { const p = M[j], ex = p.x - X, ez = p.z - Z, f = ex * o.tx + ez * o.tz; if (f < -.9 || f > .9) continue; const l = ex * o.tz - ez * o.tx, w = l + ((p.vx || 0) * o.tz - (p.vz || 0) * o.tx) * Math.min(tm + .8, 4), r = hx + .75; if (Math.abs(l) < r || (Math.min(l, w) < r && Math.max(l, w) > -r && Math.abs(l) < r + 4.5)) hit(gap, 0, p, true); }
    }
    return best;
  }
  // ---- changing lanes
  lanes(dt, F, b) {
    if (this.lc) { this.ind = this.lc.dir > 0 ? 1 : 2; if (this.still > 1.2 && F && F.D !== this.lc.sure && F.D.T === this.lc.from && (this.peek = (this.peek || 0) - dt) <= 0) { /* halted behind the one I was pulling out from: turn harder, or think better of it */ this.peek = .5; const L = this._still(null); for (const D of this.lc.from.cars) if (D !== this && Math.abs(D.s - this.s) < 40) { const c = D.c, k = c.k, l = hypot2(c.f[0], c.f[2]) || 1; L.push({ x: c.p[0], z: c.p[2], fx: c.f[0] / l, fz: c.f[2] / l, hx: k.hx + .2, hz: k.hz + .2 }); } const D = SWING.find(D => this._sweep(0, D, L, D + this.back)); if (D) { this.ease = { u: this.off, d: 0, D }; this.lc.sure = F.D; } else if (this.still > 3 && Math.abs(this.off) > Math.abs(this.T.u - this.lc.from.u) * .5) { const M = this.lc.from; M.moving.delete(this); this.lc = null; this.shift(M); } } return; } if (this.by) return; const T = this.T; if (!T.lane || T.side.length < 2 || this.pull || this.v < 1.2 && !(b && !b.person)) return; const left = T.len - this.s; let to = null, need = false; const g = this.goal; if (g && g.from !== T && g.from.e === T.e && g.from.fwd === T.fwd) { if (left < 26 + this.nose) { this.goal = null; this._plan(); this.goal = this.plan[0]; return; } to = T.side[T.i + Math.sign(g.from.i - T.i)]; need = true; if (left < 120 + this.v * 4 || this.rnd() < dt * .3) this.ind = to.i < T.i ? 1 : 2; else return; }
    else if (left > 60 && !this.halt && (this.think2 = (this.think2 || 0) - dt) <= 0 && Math.abs(T.k[T.find(this.s)]) * this.v * this.v < .9) { this.think2 = .8 + this.rnd(); const slow = b && !b.person && b.v < 2 && b.gap < 26 && b.gap > 11 ? 0 : F && F.gap < 12 + this.v * 2.2 && F.v < T.limit * this.pace * this.sys.care - 2.5 && (F.D.still < 1 || F.D.pull) ? F.v : null; if (slow !== null) { for (const k of [T.i - 1, T.i + 1]) { const M = T.side[k]; if (!M || (this.semi && k === 0)) continue; const s = this.s / T.len * (M.len || T.len); if (!M.cars.some(D => D.s > s - 2 && D.s < s + 34 + this.v * 1.5 && D.v < this.v + 1.5) && (left > 130 || M.next?.some(W => this.sys.open(W.to, this) && (this.goal?.kind === W.kind || W.kind === 'S')))) { to = M; break; } } } }
    if (!to || !this.free(to)) { if (need && left < 60) this.slow = Math.max(2.5, Math.min(this.v - .3, left * .2)); return; } this.shift(to);
  }
  free(M, still) { const T = this.T, net = this.net; net.use(net.lane(M)); const s = this.s / T.len * M.len; for (const D of [...M.cars, ...M.moving, ...M.tails]) { if (D === this || D.aside) continue; const p = D.T === M ? D.s : D.on(M) ?? D.s / D.T.len * M.len, g = p - D.back - s - this.nose, r = s - this.back - p - D.nose; if (g > -this.len - D.len && p > s - 1 && g < 2.2 + Math.max(0, this.v - D.v) * 1.6) return false; if (p <= s - 1 && r < 2.6 + Math.max(0, D.v - this.v) * 2.4 + D.v * .35) return false; } for (const b of this.sys.free) if (!(still && b.v < .4) && b.at && b.at.L.e === M.e && b.at.L.fwd === M.fwd) { const c = this.c, x = b.x - c.p[0], z = b.z - c.p[2], f = x * c.f[0] + z * c.f[2], l = x * c.l[0] + z * c.l[2]; if (Math.sign(l) === (M.i < T.i ? 1 : -1) && Math.abs(l) < 5.5 && f < this.nose + b.hz + 4 + Math.max(0, this.v - b.v) * 2 && f > -this.back - b.hz - 3 - Math.max(0, b.v - this.v) * 3) return false; } return true; }
  shift(M) { const T = this.T, i = T.find(this.s), t = clamp((this.s - T.S[i]) / (T.S[i + 1] - T.S[i]), 0, 1); this._out(T); T.moving.add(this); const p = T.at(this.s, P0), x = p.x + p.tz * this.off, z = p.z - p.tx * this.off, j = Math.min(i, M.n - 2); let s = M.S[j] + t * (M.S[j + 1] - M.S[j]); const q = M.at(s, P1); s = clamp(s + (x - q.x) * q.tx + (z - q.z) * q.tz, 0, M.len); M.at(s, P1); const u = (x - P1.x) * P1.tz - (z - P1.z) * P1.tx; this.lc = { from: T, dir: M.i < T.i ? 1 : -1 }; this.T = M; this.s = s; M.cars.push(this); this.off = u; this.ease = { u, d: 0, wide: Math.max(.6, Math.abs(u) / 3.6) }; this._plan(); }

  // ---- round things that stay where they are
  /** Distance to keep from something that stands in my way: enough to swing out later, if it looks as if it could take a while. */
  _keep(b) { const o = b.body; if (b.person) return o.guest ? Math.min(8, 1.8 + this.wb * 1.05) : 1.4; const f = this.c.f, al = Math.min(1, Math.abs(o.fx * f[0] + o.fz * f[2])), wide = 1.5 * (al * o.hx + Math.sqrt(1 - al * al) * o.hz); return o.e?.empty ? Math.min(8, 1.2 + this.wb * 1.05) + wide + (this.semi ? 7 : 0) /* a trailer cuts the corner */ : Math.max(this.S0 * .9, (this.big || this.semi ? 2.5 : 1.9) + wide); }
  /** How far beside the line my front wheels will be after d more metres. */
  sway(d) { const E = this.ease; if (!E) return this.off; const t = E.d + d / (E.D || clamp(this.v * 3.7, 15, 130) * E.wide), to = E.to || 0; return t >= 1 ? to : t <= 0 ? E.u : lerp(E.u, to, t * t * t * (10 + t * (6 * t - 15))); }
  /** An abandoned car, a wreck, somebody who has gone to make a sandwich: swing out past it, if the whole way round is clear. */
  round(b, dt) {
    const { sys, v, plan } = this, o = b.body, gone = !b.person && (!!o.e?.empty || o.e?.driver?.mode === 'dead'), W = this.T.lane ? plan[0] : null; if (b.v > .4 || b.gap > this._keep(b) + 3.5 + v * 2.6 || this.pull || (b.person && !o.guest) || (this.lead && this.lead.gap < b.gap) /* one after the other */) { this.held = 0; return; }
    if (!gone && !b.person && W?.J?.sig && this.T.len - this.s < 60 && this.net.light(W, sys.t).state) return; // it is waiting for the lights, like me
    this.held = (this.held || 0) + dt; if (this.held < (gone ? .25 : b.person ? 6 : 11) || (this.peek = (this.peek || 0) - dt) > 0) return; this.peek = .45;
    for (const air of [.25, .12, .04]) if (this._round(b, air)) return;
  }
  _round(b, air) {
    const { v, hx, nose, plan } = this, o = b.body, L = this._still(b.person ? o : null, air), T = this.T, me = L.find(q => q.who === (b.person ? o : o.c)); if (!me) return false; let A = T, s = this.s + nose + b.gap + me.hz * .8, i = 0; while (s > A.len && plan[i]?.n) { s -= A.len; A = plan[i++]; } A.at(Math.min(s, A.len), Q0); const at = (me.x - Q0.x) * Q0.tz - (me.z - Q0.z) * Q0.tx, al = Math.abs(me.fx * Q0.tx + me.fz * Q0.tz), ext = al * me.hx + Math.sqrt(Math.max(0, 1 - al * al)) * me.hz + hx, far = b.gap + nose + me.hz * 2 + this.back + .5, way = [];
    for (const k of [1, -1]) { const lim = !T.lane ? 3.6 : k > 0 ? T.u + T.r.hw - hx - .5 : T.r.hw - T.u - hx - .15, x = at + k * ext; for (const more of [0, .4, .9, 1.5, 2.2]) { let to = x + k * more; if (k * to < 0) to = 0; if (k * to > lim) break; const M = [], over = k > 0 && T.lane && to + hx > T.u - .4; if (T.lane) for (let j = T.i - k; T.side[j]; j -= k) if (k * to + hx > Math.abs(T.u - T.side[j].u) - 1.15) M.push(T.side[j]); if (M.some(N => N !== this.lc?.from && !this.free(N, true)) || (over && !this._quiet(to + hx > T.u + 3.2))) break; way.push({ to, k, M, over }); if (!to) break; } } way.sort((a, b) => a.over - b.over || Math.abs(a.to) - Math.abs(b.to));
    for (const D of SWING) if (D >= v * 2.3 && D < b.gap + 13) for (const w of way) if (this._sweep(w.to, D, L, far)) { this._home(); const c = this.c, fx = this.rx + c.f[0] * this.wb, fz = this.rz + c.f[2] * this.wb, skip = L.filter(q => (q.x - fx) * c.f[0] + (q.z - fz) * c.f[2] - q.hx < far).map(q => q.who); /* the rest I have not looked at */ this.by = { ...w, skip, own: b.person ? o : null, go: far, v: clamp(D * .34, 1.9, 6.5), back: false }; this.ease = { u: this.off, d: 0, D, to: w.to }; for (const M of w.M) M.moving.add(this); this.held = 0; return true; } return false;
  }
  /** Drive it in my head first: front wheels from here to `to` beside the line within D metres, everything else trailing behind. */
  _sweep(to, D, L, far) {
    const { wb, nose, back, hx, plan } = this, t = this.e.trailer, S = this.c.spec, step = .35, n = Math.min(260, Math.ceil(far / step)), u0 = this.off, body = t ? this.c.k.hz * 2 : nose + back, hl = body / 2, mid = nose - hl; let T = this.T, s = this.s, i = 0, rx = this.rx, rz = this.rz, qx = t?.R[0], qz = t?.R[1], ox = NaN, oz = 0;
    for (let j = 1; j <= n; j++) {
      s += step; while (s > T.len) { s -= T.len; T = plan[i++]; if (!T || !T.n) return false; } T.at(s, Q0); const e = Math.min(1, j * step / D), u = lerp(u0, to, e * e * e * (10 + e * (6 * e - 15))), fx = Q0.x + Q0.tz * u, fz = Q0.z - Q0.tx * u; let dx = fx - rx, dz = fz - rz; const l = hypot2(dx, dz) || 1; dx /= l; dz /= l; rx = fx - dx * wb; rz = fz - dz * wb;
      if (ox === ox) { const mx = fx - ox, mz = fz - oz; if (mx * dx + mz * dz < .66 * hypot2(mx, mz)) return false; } ox = fx; oz = fz; // nobody can turn the wheels further than that
      for (const b of L) if (touch(fx + dx * mid, fz + dz * mid, dx, dz, hx, hl, b)) return false;
      if (t) { const h = S.dims.wheelbase / 2 - S.hitch[2], hX = fx - dx * h, hZ = fz - dz * h, a = hX - qx, c = hZ - qz, m = hypot2(a, c) || 1, ax = a / m, az = c / m; qx = hX - ax * t.L; qz = hZ - az * t.L; for (const b of L) if (touch(qx - ax * t.spec.axle, qz - az * t.spec.axle, ax, az, t.k.hx, t.k.hz, b)) return false; }
    } return true;
  }
  /** On the way past. Once my tail is clear of all of them, back into my lane. */
  passing(dt) {
    const P = this.by, wb = this.wb, c = this.c, dx = c.f[0], dz = c.f[2], fx = this.rx + dx * wb, fz = this.rz + dz * wb; this.ind = (P.k > 0) !== P.back ? 1 : 2; P.go -= this.v * dt; if (P.back) { if (!this.ease) this._home(); else if (P.M.length && Math.abs(this.off) < 1.2) { for (const M of P.M) M.moving.delete(this); P.M = []; } return; } if (this.ease?.d >= 1) P.v = 6.5; if ((P.t = (P.t || 0) - dt) > 0) return; P.t = .2;
    const L = this._still(P.own); if (L.some(b => { const f = (b.x - fx) * dx + (b.z - fz) * dz, l = Math.abs((b.x - fx) * dz - (b.z - fz) * dx), al = Math.abs(b.fx * dx + b.fz * dz); return P.skip.includes(b.who) && (l < 7 || P.go > 0) && f + al * b.hz + Math.sqrt(Math.max(0, 1 - al * al)) * b.hx > -this.back - .5; })) return;
    if (!P.to) { this._home(); return; } const D = Math.max(9, this.v * 3, Math.abs(this.off) * 3.2); if (!this._sweep(0, D, L, D + this.back)) return; P.back = true; P.v = 9; this.ease = { u: this.off, d: 0, D };
  }
  /** Nobody coming the other way for a while? */
  _quiet(all) { const c = this.c, no = (x, z, fx, fz, v) => { const dx = x - c.p[0], dz = z - c.p[2], f = dx * c.f[0] + dz * c.f[2]; return fx * c.f[0] + fz * c.f[2] < -.4 && f > -5 && f < 34 + v * 6 && Math.abs(dx * c.f[2] - dz * c.f[0]) < 13; }; for (const D of this.sys.drivers) if (D.rail && (all || !D.T.i) && no(D.c.p[0], D.c.p[2], D.c.f[0], D.c.f[2], D.v)) return false; for (const b of this.sys.free) if (b.v > .5 && no(b.x, b.z, b.fx, b.fz, b.v)) return false; return true; }
  /** Everything that stands still around me, as boxes on the ground with a little air round them. own: the one person I am waiting for. */
  _still(own, air = .25) { const c = this.c, L = []; for (const q of this.sys.free) if (q.e !== this.e && q.v < .4 && Math.abs(q.x - c.p[0]) < 48 && Math.abs(q.z - c.p[2]) < 48 && Math.abs(q.y - c.p[1]) < 4) L.push({ who: q.c, x: q.x, z: q.z, fx: q.fx, fz: q.fz, hx: q.hx + air, hz: q.hz + air }); this.sys.lot?.around(c.p[0], c.p[2], 32, s => { if (s.on && !s.e && s.M) L.push({ who: s, x: s.M[3], z: s.M[11], fx: Math.sin(s.yaw), fz: Math.cos(s.yaw), hx: s.spec.dims.width / 2 + .15, hz: s.spec.dims.length / 2 + .15 }); }); if (own) { const m = .74 + air * 1.44; /* people get more room than cars */ L.push({ who: own, x: own.x, z: own.z, fx: 0, fz: 1, hx: m, hz: m }); } return L; }
  _home() { if (this.by) for (const M of this.by.M) M.moving.delete(this); this.by = null; }

  // ---- buses
  /** Standing at the kerb, out of everybody's way. */
  get aside() { const p = this.pull; return !!p && p.k > 0 && p.k < 3 && this.off < -2.2; }
  _shut() { if (this.pull?.S.o.bus === this) this.pull.S.o.bus = null; this.pull = this.halt = null; }
  /** The next stop: pull in, open the doors, wait until everybody is on, and leave when there is a gap. Returns how far the bus may roll. */
  pulling(dt) {
    let p = this.pull; const S = p?.S || this.halt, T = this.T, left = S.s - this.s - this.nose; if (!p) { if (T.side !== S.side || left < 14) { this.last = S; this.halt = null; return 1e9; } if (left > 46 || this.lc || T !== T.side.at(-1) || Math.abs(this.off) > .3) return 1e9; p = this.pull = { S, k: 0, t: 0 }; }
    if (p.k === 0) { this.ind = 2; if (!p.in && left < 30) { p.in = true; this.ease = { u: this.off, d: 0, D: Math.max(8, left - 4), to: S.u }; } if (this.v < .3) p.t += dt; if (left < .8 && this.v < .25) { p.k = 1; p.t = 0; S.o.bus = this; S.o.busy = 0; return 0; } if (p.t > 9) { p.k = 2; p.t = 0; } else return Math.max(0, left); }
    if (p.k === 1) { p.t += dt; if (p.t > 5 + this.id % 4 && (!S.o.busy || p.t > 18)) { p.k = 2; p.t = 0; S.o.bus = null; } return 0; }
    this.ind = 1; if (p.k === 2) { p.t += dt; if (p.t < 1.3 || !this._gapped(p.t)) return 0; p.k = 3; this.ease = { u: this.off, d: 0, D: Math.abs(this.off) < 1.5 ? 11 : 17 }; } if (!this.ease) { this.last = S; this.pull = this.halt = null; } return 1e9;
  }
  /** Room to pull out? t: how long the indicator has been on; after a while somebody has to let the bus go. */
  _gapped(t) {
    const T = this.T, rear = this.s - this.back, ok = (p, v, nose, back) => p - back > this.s + this.nose + 1 || rear - p - nose > (v < .4 && t > 3 ? 1.2 : 2.5 + v * (t > 6 ? 1.5 : 2.6)); for (const D of this.sys.drivers) { if (D === this || !D.rail || D.aside) continue; let p = null; if (D.T === T) p = D.s; else if (D.lc?.from === T) p = D.s / D.T.len * T.len; else { let d = D.s - D.T.len; for (const N of D.plan) { if (N === T) { p = d; break; } d -= N.len; } } if (p !== null && !ok(p, D.v, D.nose, D.back)) return false; }
    for (const b of this.sys.free) if (b.e !== this.e && b.at?.L === T && !ok(b.at.s, b.v, b.hz, b.hz)) return false; return true;
  }

  // ---- moving
  move(ds) {
    this.dist += ds; let s = this.s += ds; while (s > this.T.len) { if (!this._shift(s - this.T.len)) { this.s = this.T.len; this.v = 0; this.end = true; break; } s = this.s; }
    const E = this.ease; if (E) { const t = E.d += ds / (E.D || clamp(this.v * 3.7, 15, 130) * E.wide); if (t >= 1) { this.off = E.to || 0; if (!E.to) this.ease = null; if (this.lc) { this.lc.from.moving.delete(this); this.lc = null; } } else { const k = t * t * t * (10 + t * (6 * t - 15)); this.off = lerp(E.u, E.to || 0, k); if (this.lc && Math.abs(this.off) < 1.2 && this.lc.from.moving.has(this)) this.lc.from.moving.delete(this); } }
  }
  /** Put the car where a real one would be: front wheels on the line, back wheels trailing, springs settling. */
  pose(dt, fresh) {
    const { c, O, T, wb } = this, k = c.k, W = k.wheel; T.at(this.s, O); const off = this.off, fx = O.x + O.tz * off, fz = O.z - O.tx * off, yF = O.y + O.b * off; let dx = fx - this.rx, dz = fz - this.rz; const l = hypot2(dx, dz) || 1; dx /= l; dz /= l; this.rx = fx - dx * wb; this.rz = fz - dz * wb;
    const i = this.dist / GAP | 0; if (i !== this.ri) { this.ri = i; const j = i % RING; this.ry[j] = yF; this.rb[j] = O.b; } const bk = Math.max(0, this.dist - wb) / GAP, b0 = bk | 0, bt = bk - b0, r0 = b0 % RING, r1 = (b0 + 1) % RING, yR = b0 + 1 > i ? this.ry[r0] : lerp(this.ry[r0], this.ry[r1], bt), bank = (O.b + this.rb[r0]) / 2, yaw = Math.atan2(dx, dz), wy = fresh ? 0 : wrapPi(yaw - this.yaw) / dt; this.yaw = yaw;
    // springs: the nose dips under braking and the body leans out of a bend
    const D = this.dyn, big = this.big || this.semi, w = big ? 6.2 : 8.4, z = .42, tp = (this.v > .03 ? this.a : 0) * (big ? .0075 : .0085), tr = k.bike ? 0 : this.v * wy * (big ? .010 : .0085); if (fresh) D.fill(0); else { D[1] += (w * w * (tp - D[0]) - 2 * z * w * D[1]) * dt; D[0] += D[1] * dt; D[3] += (w * w * (tr - D[2]) - 2 * z * w * D[3]) * dt; D[2] += D[3] * dt; }
    const pit = D[0], rol = D[2], sl = (yF - yR) / wb, th = -Math.atan(sl) - pit, ro = k.bike ? 0 : Math.atan(bank) + rol, sy = Math.sin(yaw / 2), cy = Math.cos(yaw / 2), sx = Math.sin(th / 2), cx = Math.cos(th / 2), sz = Math.sin(ro / 2), cz = Math.cos(ro / 2), x1 = cy * sx, y1 = sy * cx, z1 = -sy * sx, w1 = cy * cx, q = c.q, p = c.p, at = (wb / 2 + k.cgz) / wb; if (!fresh) { c.pp[0] = p[0]; c.pp[1] = p[1]; c.pp[2] = p[2]; c.pq[0] = q[0]; c.pq[1] = q[1]; c.pq[2] = q[2]; c.pq[3] = q[3]; }
    q[0] = x1 * cz + y1 * sz; q[1] = y1 * cz - x1 * sz; q[2] = w1 * sz + z1 * cz; q[3] = w1 * cz - z1 * sz; const nx = lerp(this.rx, fx, at), nz = lerp(this.rz, fz, at), ny = lerp(yR, yF, at) + k.h; if (fresh) { c.v[0] = dx * this.v; c.v[1] = 0; c.v[2] = dz * this.v; } else { c.v[0] = (nx - p[0]) / dt; c.v[1] = (ny - p[1]) / dt; c.v[2] = (nz - p[2]) / dt; } p[0] = nx; p[1] = ny; p[2] = nz; if (fresh) { c.pp = [...p]; c.pq = [...q]; } c.w[0] = c.w[2] = 0; c.w[1] = wy; c.axes();
    const v = this.v, st = clamp(wrapPi(Math.atan2(O.tx, O.tz) - yaw), -.65, .65); c.steer += clamp(st - c.steer, -2.4 * dt, 2.4 * dt); for (let n = 0; n < 4; n++) { const o = c.wheels[n], u = W[n]; o.w = v / u.R; o.a += o.w * dt; o.x = o.px = u.x0 + (k.bike ? 0 : -pit * u.z - rol * u.x); o.on = true; const f = n < 2; o.cx = (f ? fx : this.rx) + dz * u.x; o.cz = (f ? fz : this.rz) - dx * u.x; o.cy = f ? yF : yR; o.surf = T.r?.dirt ? SURF.dirt : SURF.asphalt; o.slip = o.slipX = o.slipY = 0; }
    c.speed = v; c.vf = v; c.vl = 0; c.throttle = this.a > .15 ? sat(this.a / this.A) * .6 : v > 2 ? .15 : 0; c.brake = this.a < -.55 || (v < .4 && this.want <= .05) ? 1 : 0; c.hand = 0; c.grounded = 4; c.surface = SURF.asphalt; c.air = 0; c.flipT = 0; c.sunk = 0; c.dist += v * dt; c.gear = v < 4 ? 1 : v < 9 ? 2 : v < 14 ? 3 : v < 20 ? 4 : 5; const E = c.spec.engine; c.rpm = lerp(E.idle, E.redline * .55, clamp((v - [0, 0, 3, 7, 12, 18][c.gear]) / 9, 0, 1) * .8 + c.throttle * .2);
    if (k.bike) { c.leanP = c.lean; const want = clamp(Math.atan2(v * wy, G), -.7, .7), n = 6; c.leanV += (n * n * (want - c.lean) - 2 * n * c.leanV) * dt; c.lean += c.leanV * dt; } if (this.e.trailer && !fresh) this.e.trailer.step(dt, this.sys.w);
  }

  // ---- after a knock
  /** Somebody touched us. v: how hard, in m/s. */
  bumped(v, other) { if (!this.rail) { this.hits = (this.hits || 0) + v; return; } if (v < .55 || (other && other.driver?.rail)) return; const e = this.e, c = this.c; this.leave(); this.mode = 'hit'; this.mt = 0; this.hits = v; this.rest = lerp(1.6, 4.2, this.rnd()) + Math.min(4, v * .35); c.gear = 1; c.steerIn = 0; c.yawT = 0; for (const x of c.wheels) x.px = x.x; if (v > 1.2) this.beep = .5; e.ctl.steer = 0; }
  manual(dt) {
    const { e, c, sys } = this, ctl = e.ctl, v = c.speed; this.mt += dt; this.v = v; this.ind = 3; ctl.analog = true; ctl.hand = 0; if (this.beep && (this.beep -= dt) <= 0) { this.beep = 0; sys.horn(this, 2); }
    if (c.flipT > 2 || c.sunk > .5 || (this.hits > 26 && this.mode !== 'rest')) this.mode = 'dead'; if (this.mode === 'dead') { ctl.throttle = 0; ctl.brake = c.vf > .3 ? 1 : 0; ctl.hand = 1; ctl.steer = 0; this.end = this.mt > 14; return; }
    if (this.mode === 'hit') { ctl.throttle = 0; ctl.brake = c.vf > .4 ? .75 : 0; ctl.hand = v < 1.5 ? 1 : 0; ctl.steer = 0; if (v < .35) { this.rest -= dt; if (this.rest < 0) { this.mode = 'back'; this.mt = 0; this.aim = null; } } else if (this.mt > 14) this.mode = 'dead'; return; }
    // drive back to the nearest lane, gently
    if (!this.aim || (this.rt = (this.rt || 0) - dt) <= 0) { this.rt = .25; const n = sys.near(c.p[0] + c.f[0] * c.k.wheel[0].z, c.p[2] + c.f[2] * c.k.wheel[0].z, c.f[0], c.f[2]); this.aim = n && sys.open(n.L, this) ? n : null; if (this.aim) { const p = this.net.use(n.L).at(n.s, P0), err = wrapPi(Math.atan2(p.tx, p.tz) - c.yaw), room = !n.L.cars.some(D => D.s > n.s - 12 && D.s - D.back < n.s + 6); if (n.d < .55 && Math.abs(err) < .16 && c.u[1] > .97 && c.grounded > 3 && v < 7 && room && n.s < n.L.len - 6) { this.board(n.L, n.s, v, true); this.hits = 0; return; } } }
    this.jamT = v < .4 ? (this.jamT || 0) + dt : 0; if (!this.aim || this.mt > 22) { this.mode = 'dead'; this.mt = 0; return; } const L = this.aim.L, q = L.at(Math.min(L.len, this.aim.s + 5.5 + v * .7), P0), dx = q.x - c.p[0], dz = q.z - c.p[2], D = Math.max(3, hypot2(dx, dz)), al = wrapPi(Math.atan2(dx, dz) - c.yaw); let block = false; for (const o of sys.sim.cars) { if (o === e) continue; const x = o.car.p[0] - c.p[0], z = o.car.p[2] - c.p[2], f = x * c.f[0] + z * c.f[2], s = Math.abs(x * c.l[0] + z * c.l[2]); if (f > 0 && f < c.k.hz + o.car.k.hz + 2.4 && s < c.k.hx + o.car.k.hx + .5) block = true; }
    const back = (block || this.jamT > 1.5) && (this.rev || this.jamT > 2.2); if (back) this.rev = Math.max(this.rev || 0, .01); if (this.rev) { this.rev += dt; ctl.throttle = 0; ctl.brake = .45; ctl.steer = clamp(-al * 1.6, -1, 1); if (this.rev > 1.9) { this.rev = 0; this.jamT = 0; } return; } ctl.steer = clamp(Math.atan2(2 * c.k.wb * Math.sin(al), D) / Math.max(.03, c.lim || .6), -1, 1); const vt = block ? 0 : 4.6; ctl.throttle = clamp((vt - v) * .3 + .1, 0, .5); ctl.brake = v > vt + 1 ? .4 : block && c.vf > .2 ? .6 : 0; if (c.gear === -1 && !block) { ctl.throttle = .4; ctl.brake = 0; }
  }

  // ---- rewinding time
  save() { return { rail: this.rail, T: this.T, s: this.s, v: this.v, a: this.a, off: this.off, dist: this.dist, rx: this.rx, rz: this.rz, yaw: this.yaw, plan: [...this.plan], goal: this.goal, mode: this.mode, ok: this.ok, turnOk: this.turnOk }; }
  load(o) { if (this.rail) this.leave(); if (o.rail) { this.board(o.T, o.s, o.v, false); Object.assign(this, { a: o.a, off: o.off, dist: o.dist, rx: o.rx, rz: o.rz, yaw: o.yaw, plan: [...o.plan], goal: o.goal, ok: o.ok, turnOk: o.turnOk }); if (Math.abs(o.off) > .02) this.ease = { u: o.off, d: 0, D: 22 }; for (let i = 0; i < RING; i++) { const q = o.T.at(Math.max(0, o.s - i * GAP), P1); this.ry[(((o.dist / GAP | 0) - i) % RING + RING) % RING] = q.y; } } else { this.mode = o.mode; this.mt = 0; } }
}
