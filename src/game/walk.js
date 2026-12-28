// The player on foot: a person in the shape src/render/people.js draws, who can go anywhere on the island, get in and out of every
// vehicle, and has a camera of their own. Knows the ground, buildings, rails, trees, street furniture and cars. No DOM, no three.js.
import { clamp, lerp, damp, hypot2, wrapPi, smooth } from '../core/math.js';
import { SMASH } from '../world/props.js';
import { ROUND } from './people.js';
import { DOORS } from './buses.js';

export const BODY = .30, TALL = 1.78; // half a person across, and a whole one in height
const PACE = 2.1, RUN = 6.0, STEP = .5, DROP = 3.2, WADE = 1.0, HOP = 4.5, G = 12.5, TURN = 11, WALL = .12, GAP = .42;
/** Barriers nobody climbs: there is nothing behind them to stand on. The others can be jumped, and are climbed when somebody keeps walking into them. */
const SHUT = new Set(['parapet', 'glass', 'rail']);
/** How high the things on the pavement are. Whatever is not listed is taller than a person can jump. */
const HIGH = { bench: .55, hedge: .95, picket: .9, fence: 1.0, hydrant: .7, cone: .45, planter: .6, crate: .9, barrel: .9, bin: .95, mailbox: 1.05, chair: .5, bale: 1.1, post: .9 };
/** Slim things whose radius in SMASH is meant for cars. */
const SLIM = { guide: [[-.7, 0, .1], [.7, 0, .1]], chair: [[0, 0, .24]], post: [[0, 0, .1]], chev: [[0, 0, .12]], pole: [[0, 0, .18]], board: [[0, 0, .22]] };
const O = {}, O2 = {}, S1 = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Everything registered in the grid cells a small circle touches. */
function* cells(map, x, z, g, m) { const i0 = Math.floor((x - m) / g), i1 = Math.floor((x + m) / g), j0 = Math.floor((z - m) / g), j1 = Math.floor((z + m) / g); for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const l = map.get(i * 4096 + j); if (l) yield* l; } }
/** A vehicle seen from above: where a place is in its own frame, a to its left and b to its front, and how far outside its body. */
export function reach(e, x, z) { const c = e.car, k = c.k, l = hypot2(c.f[0], c.f[2]) || 1, fx = c.f[0] / l, fz = c.f[2] / l, dx = x - c.p[0], dz = z - c.p[2], a = dx * fz - dz * fx, b = dx * fx + dz * fz; return { d: hypot2(Math.max(0, Math.abs(a) - k.hx), Math.max(0, Math.abs(b) - k.hz)), a, b, fx, fz }; }
/** Which sides have a door the driver uses, the best one first, and how far along the body it is. */
export function doors(e) { const c = e.car, E = c.spec.cams.driver, first = E[0] < -.05 ? -1 : 1; return c.spec.id === 'citybus' ? { sides: [-1], b: DOORS.front - c.k.cgz } : { sides: [first, -first], b: clamp(E[2] - c.k.cgz + (c.k.bike ? .1 : .12), -c.k.hz + .3, c.k.hz - .3) }; }

export class Walker {
  /** lot: the parked cars. cars: () => everything the simulation moves. folk: () => other people. */
  constructor(world, { lot = null, cars = () => [], folk = () => [], seed = 1, role = 'walker', id = -1 } = {}) {
    this.w = world; this.lot = lot; this.cars = cars; this.folk = folk; Object.assign(this, { id, seed, role, x: 0, y: 0, z: 0, yaw: 0, v: 0, d: 0, ph: 0, t: 0, act: 'stand', vx: 0, vz: 0, vy: 0, air: false, indoor: true, guest: true, look: undefined, hold: '', seat: .3, surface: 0, road: null, wet: 0, push: 0, lh: 0, land: 0, slope: 0, low: 0, seq: null }); // low: how far the eyes are below where they are when standing
  }
  place(x, z, yaw, y) { this.x = x; this.z = z; this.yaw = yaw; this.y = y ?? this.w.ground(x, z, 1e9, O).y; this.y = this.floor(x, z, O).y; this.v = this.vx = this.vz = this.vy = this.lh = this.push = this.slope = this.land = this.low = 0; this.air = false; this.seq = null; this.look = undefined; this._act('stand'); return this; }
  _act(a) { if (this.act !== a) { this.act = a; this.t = 0; } }

  // ---- the ground
  /** What somebody at height y would step on at x, z: { y, surface, road, u, i }. Bridges overhead do not count. */
  floor(x, z, o, y = this.y) {
    const w = this.w; w._ground(x, z, y + .3, o); if (o.y > y + .9 && o.road && (o.road.br[o.i] || o.road.br[o.road.next(o.i)])) w._ground(x, z, y - 1.6, o);
    const r = w.ramps?.length ? w.ramp(x, z) : null; if (r && r.y > o.y) { o.y = r.y; o.surface = r.dirt ? 1 : 9; } return o;
  }
  /** Metres of water over ground of height y. */
  deep(x, z, y) { return this.w.waterLevel(x, z) - y; }

  // ---- everything solid
  /** Move somebody out of whatever they are in. p: { x, y, z }, changed in place. skip: 'cars' leaves out everything on wheels. Returns 0 for nothing, 1 for something, 2 for a barrier that can be climbed. */
  out(p, skip = null, R = BODY) {
    const w = this.w; let hit = 0; const go = (nx, nz, d) => { p.x += nx * d; p.z += nz * d; hit ||= 1; };
    const disc = (x, z, r, top = 99) => { const dx = p.x - x, dz = p.z - z, q = r + R; if (dx > q || dx < -q || dz > q || dz < -q || p.y > top - .35) return; const d = hypot2(dx, dz); if (d < q) d > 1e-4 ? go(dx / d, dz / d, q - d) : go(1, 0, q); };
    /** A turned box. fx, fz: which way its hz side runs. */
    const obb = (x, z, fx, fz, hx, hz) => { const dx = p.x - x, dz = p.z - z, m = hx + hz + R; if (dx > m || dx < -m || dz > m || dz < -m) return; const a = dx * fz - dz * fx, b = dx * fx + dz * fz, A = Math.abs(a) - hx, B = Math.abs(b) - hz; if (A >= R || B >= R) return; if (A > 0 && B > 0) { const d = hypot2(A, B); if (d >= R || d < 1e-5) return; const k = (R - d) / d, sa = Math.sign(a) * A * k, sb = Math.sign(b) * B * k; p.x += fz * sa + fx * sb; p.z += -fx * sa + fz * sb; hit ||= 1; } else if (A > B) { const s = Math.sign(a) || 1; go(fz * s, -fx * s, R - A); } else { const s = Math.sign(b) || 1; go(fx * s, fz * s, R - B); } };
    // cars first and buildings last, so that nobody is ever pushed into a wall
    if (skip !== 'cars') {
      for (const e of this.cars()) for (const c of e.trailer ? [e.car, e.trailer] : [e.car]) { const k = c.k, dx = p.x - c.p[0], dz = p.z - c.p[2], m = k.hz + k.hx + 1; if (dx > m || dx < -m || dz > m || dz < -m || Math.abs(p.y + k.h - c.p[1]) > 2) continue; const l = hypot2(c.f[0], c.f[2]) || 1; obb(c.p[0], c.p[2], c.f[0] / l, c.f[2] / l, k.hx, k.hz); }
      this.lot?.around(p.x, p.z, 7, s => { if (!s.on || s.e) return; const M = s.M, d = s.spec.dims; obb(M[3], M[11], Math.sin(s.yaw), Math.cos(s.yaw), d.width / 2, d.length / 2); });
      for (const t of w.props?.trucks || []) if (Math.abs(t.x - p.x) < 5 && Math.abs(t.z - p.z) < 5) for (const f of [-2, -.7, .7, 2]) disc(t.x + Math.cos(t.yaw) * f, t.z - Math.sin(t.yaw) * f, 1.12);
    }
    const P = w.props; if (P?.smashCells) for (const id of cells(P.smashCells, p.x, p.z, 16, 2.4)) { const o = P.smash[id]; if (o.dead || Math.abs(o.x - p.x) > 2.4 || Math.abs(o.z - p.z) > 2.4 || Math.abs(o.y - p.y) > 1.8) continue; const a = P.inst[o.t][o.i][3], c = Math.cos(a), s = Math.sin(a), q = o.r / SMASH[o.t][0], top = o.y + (HIGH[o.t] ?? 99) * q; for (const [u, v, r] of ROUND[o.t] || SLIM[o.t] || [[0, 0, SMASH[o.t][0]]]) disc(o.x + (u * c + v * s) * q, o.z + (v * c - u * s) * q, r * q, top); }
    if (w.treeIdx) { const T = w.plants, W = w.GW, g = w.G, ci = clamp((p.x + 2560) / g | 0, 1, W - 2), cj = clamp((p.z + 2560) / g | 0, 1, W - 2); for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) for (let a = w.treeIdx[j * W + i], b = w.treeIdx[j * W + i + 1]; a < b; a++) { const t = w.treeList[a]; if (T.scale[t] < .02 || Math.abs(T.y[t] - p.y) > 4) continue; disc(T.x[t], T.z[t], w.solid[T.sp[t]] * T.scale[t]); } }
    if (w.wallCells) for (const id of cells(w.wallCells, p.x, p.z, 32, .5)) { const B = w.walls[id], top = B.y + B.h, shut = SHUT.has(B.kind); if (p.y > top - (shut ? .02 : .35) || p.y + TALL < B.y - .8) continue; const dx = B.x1 - B.x0, dz = B.z1 - B.z0, L = dx * dx + dz * dz || 1, t = clamp(((p.x - B.x0) * dx + (p.z - B.z0) * dz) / L, 0, 1), ex = p.x - B.x0 - dx * t, ez = p.z - B.z0 - dz * t, d = hypot2(ex, ez), q = WALL + R; if (d >= q) continue; if (d > 1e-4) go(ex / d, ez / d, q - d); else { const l = Math.sqrt(L); go(dz / l, -dx / l, q); } if (!shut) { hit = 2; this.bar = top; } }
    if (w.boxCells) for (const id of cells(w.boxCells, p.x, p.z, 32, .5)) { const B = w.boxes[id]; if (p.y > B.y + B.h - (Math.min(B.hx, B.hz) < .3 ? .35 : .05) || p.y + TALL < B.y) continue; obb(B.x, B.z, B.s, B.c, B.hx, B.hz); }
    return hit;
  }
  /** Could somebody stand here, coming from about height y? Gives the height of the ground there, or NaN. */
  fits(x, z, y, skip = null) { const g = this.floor(x, z, O2, y).y; if (Math.abs(g - y) > 1.3 || this.deep(x, z, g) > .6 || this.w.summit?.off(x, z, BODY)) return NaN; const p = { x, y: g, z }; this.out(p, skip); return hypot2(p.x - x, p.z - z) < .06 ? g : NaN; }
  /** Is there a barrier or a building between two places? */
  apart(x0, z0, x1, z1, y) {
    const w = this.w, turn = (ax, az, bx, bz, px, pz) => (bx - ax) * (pz - az) - (bz - az) * (px - ax); for (const id of cells(w.wallCells, (x0 + x1) / 2, (z0 + z1) / 2, 32, 5)) { const B = w.walls[id]; if (y > B.y + B.h || y + 1.2 < B.y - .8) continue; if (turn(x0, z0, x1, z1, B.x0, B.z0) * turn(x0, z0, x1, z1, B.x1, B.z1) < 0 && turn(B.x0, B.z0, B.x1, B.z1, x0, z0) * turn(B.x0, B.z0, B.x1, B.z1, x1, z1) < 0) return true; }
    const n = Math.ceil(hypot2(x1 - x0, z1 - z0) / .3); for (let i = 0; i <= n; i++) { const x = lerp(x0, x1, i / n), z = lerp(z0, z1, i / n); for (const id of cells(w.boxCells, x, z, 32, .1)) { const B = w.boxes[id], dx = x - B.x, dz = z - B.z; if (y + .6 > B.y && y + .6 < B.y + B.h && Math.abs(dx * B.c - dz * B.s) < B.hx && Math.abs(dx * B.s + dz * B.c) < B.hz) return true; } } return false;
  }

  // ---- getting in and out
  /** A place to stand beside a vehicle, by the driver's door if there is room: { x, y, z, yaw, side } with side 1 left, -1 right, 0 front or back. null when it is boxed in. */
  beside(e) {
    const c = e.car, k = c.k, { fx, fz } = reach(e, 0, 0), y = c.p[1] - k.h, D = doors(e), at = (a, b) => [c.p[0] + fz * a + fx * b, c.p[2] - fx * a + fz * b], T = []; for (const s of D.sides) T.push([(k.hx + GAP) * s, D.b, s]); for (const gap of [GAP, .9, 1.6]) for (const s of [D.sides[0], -D.sides[0]]) for (const b of [0, .7, -.8, 1.5, -1.8, -3]) T.push([(k.hx + gap) * s, clamp(D.b + b, -k.hz, k.hz), s]); for (const gap of [.5, 1.2]) for (const s of [-1, 1]) for (const a of [0, .7, -.7]) T.push([a, (k.hz + gap) * s, 0]);
    for (const [a, b, side] of T) { const [x, z] = at(a, b), g = this.fits(x, z, y); if (Number.isNaN(g)) continue; const [x0, z0] = side ? at(k.hx * .3 * side, b) : at(0, b * .8); if (this.apart(x0, z0, x, z, y + .3)) continue; return { x, y: g, z, side, yaw: Math.atan2(fx, fz) + (side ? side * .55 : 0) }; } return null;
  }
  /** Where the feet of somebody in the driver's seat are. */
  _seat(e) { const c = e.car, k = c.k, E = c.spec.cams.driver, y = k.bike ? -k.h : E[1] - k.h - 1.09, z = E[2] - k.cgz + (k.bike ? .1 : .36), at = i => c.p[i] + c.l[i] * E[0] + c.u[i] * y + c.f[i] * z; return { x: at(0), y: at(1), z: at(2), yaw: Math.atan2(c.f[0], c.f[2]) }; }
  /** Climb out to a place that beside() found. */
  leave(e, s) { const from = this._seat(e); this.place(s.x, s.z, s.yaw, s.y); this.seq = { out: true, t: 0, T: from.y > s.y + .7 ? 1.0 : .72, from, to: { x: s.x, y: this.y, z: s.z, yaw: s.yaw }, side: s.side, sit: !e.car.k.bike }; Object.assign(this, from); this.act = this.seq.sit ? 'sit' : 'stand'; this.t = 0; }
  /** Is this vehicle near enough to get into? Further than one step away, there must be nothing in between. */
  near(e, d = 1.6) { const r = reach(e, this.x, this.z), c = e.car, y = c.p[1] - c.k.h; return r.d < d && Math.abs(this.y - y) < 1.6 && (r.d < 1.6 || !this.apart(this.x, this.z, c.p[0], c.p[2], y + .3)); }
  /** The way round a vehicle to its nearest door: { P: places to walk through, l: how long that is }. */
  _way(e, r = reach(e, this.x, this.z)) {
    const c = e.car, k = c.k, D = doors(e), A = k.hx + GAP, B = k.hz + GAP, at = ([a, b]) => [c.p[0] + r.fz * a + r.fx * b, c.p[2] - r.fx * a + r.fz * b]; let best = null; for (const s of D.sides) { const to = [A * s, D.b], P = [], beside = Math.abs(r.a) > k.hx - .05 && Math.sign(r.a) === s; if (!beside) { const q = Math.abs(r.b) > k.hz - .3 ? Math.sign(r.b) : Math.sign(D.b) || 1; if (Math.abs(r.a) > k.hx - .05) P.push([-A * s, B * q]); P.push([A * s, B * q]); } P.push(to); let l = 0, x = r.a, z = r.b; for (const p of P) { l += hypot2(p[0] - x, p[1] - z); [x, z] = p; } const cost = l + (s === D.sides[0] ? 0 : 1.2) + (Number.isNaN(this.fits(...at(to), c.p[1] - k.h)) ? 6 : 0); if (!best || cost < best.cost) best = { P: P.map(at), l, cost, side: s }; } return best;
  }
  /** Walk round to the door and climb in; done is called once seated. */
  enter(e, done) { const w = this._way(e); this.lh = 0; this.look = undefined; this.air = false; this.vy = 0; this.seq = { out: false, way: w.P, v: clamp(w.l / 1.7, 3.4, 5.6), e, t: -1, T: .55, wait: 0, side: w.side, sit: !e.car.k.bike, done }; }
  _step(dt) {
    const q = this.seq; q.wait += dt; if (!q.out && q.t < 0) { // on the way to the door
      const [x, z] = q.way[0], dx = x - this.x, dz = z - this.z, d = hypot2(dx, dz), last = q.way.length === 1; if (d < (last ? .06 : .25) || q.wait > 4) { q.way.shift(); if (!q.way.length || q.wait > 4) { q.t = 0; q.from = { x: this.x, y: this.y, z: this.z, yaw: this.yaw }; this.onDoor?.(true); } return; }
      this.v += clamp((last ? clamp(d * 5, 1.2, q.v) : q.v) - this.v, -18 * dt, 12 * dt); const s = Math.min(d, this.v * dt); this.x += dx / d * s; this.z += dz / d * s; this.vx = dx / d * this.v; this.vz = dz / d * this.v; this.d += s; this._feet(s); this.y = lerp(this.y, this.floor(this.x, this.z, O).y, Math.min(1, dt * 16)); if (d > .12) { const a = wrapPi(Math.atan2(dx, dz) - this.yaw); this.yaw += clamp(a, -13 * dt, 13 * dt); } this._act(this.v > 2.6 ? 'run' : 'walk'); return;
    }
    q.t += dt; const u = Math.min(1, q.t / q.T), a = q.out ? q.from : this._seat(q.e), b = q.out ? q.to : q.from, k = q.out ? S1(0, 1, u) : 1 - S1(0, 1, u), x = this.x, z = this.z; this.x = lerp(a.x, b.x, k); this.z = lerp(a.z, b.z, k); this.y = lerp(a.y, b.y, S1(.25, .95, k)) + (q.sit ? 0 : Math.sin(Math.PI * k) * .16); const out = b.yaw + (q.out ? q.side * .7 : 0); this.yaw = a.yaw + wrapPi(out - a.yaw) * S1(0, .55, k); if (q.out && u > .6) this.yaw = lerp(this.yaw, a.yaw + wrapPi(b.yaw - a.yaw), S1(.6, 1, u)); this.v = hypot2(this.x - x, this.z - z) / Math.max(dt, 1e-3) * .8; this.d += hypot2(this.x - x, this.z - z); this.vx = this.vz = 0; this.low = q.sit ? .56 * (1 - k) : 0;
    this._act(q.sit && k < .42 ? 'sit' : 'walk'); if (u >= 1) { this.seq = null; this.v = 0; this._act('stand'); if (q.out) { this.onDoor?.(false); } else q.done?.(); }
  }

  // ---- moving
  /** Feet on the ground: one step after the other, at the pace the drawing uses. */
  _feet(l) { const v = this.v, run = this.act === 'run' ? Math.max(S1(1.6, 2.7, v), .35) : S1(2.1, 2.9, v), n = Math.floor(this.ph * 2); this.ph += l / (2 * clamp(.44 + lerp(.215, .27, run) * v, .2, 1.75)); if (Math.floor(this.ph * 2) !== n) this.onStep?.(v); }
  /** want: { x, z } which way to go in the world, up to 1 long; run; jump; face: the heading of the walker's own eyes, when looking through them. */
  update(dt, want) {
    if (dt <= 0) return; this.t += dt; const g = this.floor(this.x, this.z, O); this.surface = g.surface; this.road = g.road && Math.abs(g.u) < g.road.hw ? g.road : null; this.wet = Math.max(0, this.deep(this.x, this.z, g.y)); this.land = Math.max(0, this.land - dt); if (this.seq) { this._step(dt); return; } if (this.lh <= 0) this._danger(); if (this.lh > 0) { this._leap(dt); return; }
    const m = Math.min(1, hypot2(want.x, want.z)), on = m > .08, eyes = want.face !== undefined, dir = on ? Math.atan2(want.x, want.z) : this.yaw, off = wrapPi(dir - this.yaw); let top = !on ? 0 : want.run ? RUN * Math.max(.6, m) : lerp(.75, PACE, smooth(.1, .95, m)); top *= (1 - .55 * smooth(.15, WADE, this.wet)) * clamp(1 - Math.max(0, this.slope) * .75, .45, 1) * (this.slope < -.45 ? .8 : 1);
    if (on) { const T = (eyes ? 16 : TURN * (this.air ? .35 : this.v > 3.5 ? .75 : 1)) * dt; this.yaw += clamp(off, -T, T); if (!eyes) top *= Math.max(0, Math.cos(clamp(off, -1.5, 1.5))) ** .7; } else if (eyes) { const a = wrapPi(want.face - this.yaw); if (Math.abs(a) > .8 || this.turning) { this.yaw += clamp(a, -6 * dt, 6 * dt); this.turning = Math.abs(a) > .08; } }
    this.v = this.air ? lerp(this.v, top, Math.min(1, dt * 1.2)) : this.v + clamp(top - this.v, -(top < .1 ? 16 : 12) * dt, 11 * dt);
    if (want.jump && !this.air && this.wet < .5 && this.land < .05) this._hop();
    const a = eyes && on ? dir : this.yaw, x0 = this.x, z0 = this.z, bump = this._go(Math.sin(a), Math.cos(a), this.v * dt, dt), moved = hypot2(this.x - x0, this.z - z0); this.vx = (this.x - x0) / dt; this.vz = (this.z - z0) / dt; if (!this.air) { const l = Math.min(moved, this.v * dt * 1.05); this.d += l; this._feet(l); } if (on && !this.air && moved < this.v * dt * .35) this.v = Math.max(.6, this.v - 22 * dt); // walking into something
    // up and down
    const f = this.floor(this.x, this.z, O).y; if (this.air) { this.vy -= G * dt; this.y += this.vy * dt; if (this.y <= f && (this.vy < 0 || f - this.y > .1)) { this.y = f; this.air = false; this.land = this.vy < -5.4 ? .30 : .14; if (this.vy < -7) this.v *= .4; this.onLand?.(-this.vy); this.vy = 0; } } else if (this.y - f > .42) { this.air = true; this.vy = 0; } else this.y = Math.abs(f - this.y) < .004 ? f : Math.max(f - .14, lerp(this.y, f, 1 - Math.exp(-dt * (f > this.y ? 18 : 24))));
    // a low barrier is climbed when somebody keeps walking into it
    if (bump === 2 && on && !this.air && Math.abs(off) < .9) { if ((this.push += dt) > .32) { this.push = 0; if (this._over(Math.sin(dir), Math.cos(dir))) { this._hop(Math.sqrt(2 * G * clamp(this.bar - .15 - this.y, .6, 1.8))); this.v = Math.max(this.v, 3.1); } } } else this.push = Math.max(0, this.push - dt * 2);
    this._act(this.air ? (this.act === 'jump' || Math.abs(this.vy) > 2.2 ? 'jump' : this.act) : this.land > .05 ? 'jump' : this.v > 2.6 ? 'run' : this.v > .1 && (on || this.v > .4) ? 'walk' : 'stand');
  }
  _hop(v = HOP + clamp(this.slope, 0, 1) * this.v) { this.vy = v; this.air = true; this.act = 'jump'; this.t = 0; this.onJump?.(); }
  /** Is there somewhere to come down on the far side of a barrier? */
  _over(nx, nz) { for (const d of [.95, 1.3]) { const x = this.x + nx * d, z = this.z + nz * d, g = this.floor(x, z, O2).y; if (g < this.y - DROP || g > this.y + .7 || this.deep(x, z, g) > WADE || this.w.summit?.off(x, z, BODY)) return false; } return true; }
  /** Go l metres along a direction in small steps. Returns what was touched. */
  _go(dx, dz, l, dt) {
    const n = Math.max(1, Math.ceil(l / .12)), s = l / n, X0 = this.x, Z0 = this.z; let touch = 0; this.rise = 0; if (l > 1e-4) for (const p of this.folk()) { if (p === this || p.lift || Math.abs(p.x - this.x) > .6 || Math.abs(p.z - this.z) > .6 || Math.abs(p.y - this.y) > 1) continue; const ex = this.x - p.x, ez = this.z - p.z, d = hypot2(ex, ez); if (d < .46 && d > .01) { const k = Math.min(.46 - d, l) / d; this.x += ex * k; this.z += ez * k; } }
    for (let i = 0; i < n; i++) {
      const x0 = this.x, z0 = this.z, y0 = this.y; this.x += dx * s; this.z += dz * s; for (let k = 0; k < 3; k++) { const h = this.out(this); touch = Math.max(touch, h); if (!h) break; }
      const mx = this.x - x0, mz = this.z - z0, d = hypot2(mx, mz); if (d < 1e-5 || this._ok(mx / d, mz / d, x0, z0, y0)) continue;
      // too steep, too far down or too deep: along the edge instead, if that works
      this.x = x0; this.z = z0; touch = Math.max(touch, 1); let slid = false; for (const a of [.6, -.6, 1.15, -1.15]) { const c = Math.cos(a), q = Math.sin(a), vx = dx * c + dz * q, vz = dz * c - dx * q, k = s * c * .8; this.x = x0 + vx * k; this.z = z0 + vz * k; if (!this.out(this) && this._ok(vx, vz, x0, z0, y0)) { slid = true; break; } this.x = x0; this.z = z0; } if (!slid) break;
    }
    const m = hypot2(this.x - X0, this.z - Z0), M = l + 4.5 * dt; if (m > M) { this.x = X0 + (this.x - X0) * M / m; this.z = Z0 + (this.z - Z0) * M / m; } // eased out of things, never thrown
    this.slope += ((l > 1e-4 ? this.rise : 0) - this.slope) * .12; return touch;
  }
  /** May somebody who came from x0, z0 be where they are now, on the way along ux, uz? */
  _ok(ux, uz, x0, z0, y0) {
    if (this.w.summit?.off(this.x, this.z, BODY) && !this.w.summit.off(x0, z0, BODY)) return false; const g = this.floor(this.x, this.z, O2), gy = g.y, rd = !!g.road; if (gy - y0 > STEP || y0 - gy > DROP) return false; const was = this.floor(x0, z0, O2).y; if (gy <= was && this.deep(this.x, this.z, gy) > WADE) return false;
    const up = this.floor(this.x + ux * .45, this.z + uz * .45, O2).y - gy; this.rise = clamp(up / .45, -1.2, 1.2); if (up > .62 && !rd && (gy - was) / (hypot2(this.x - x0, this.z - z0) || 1) > 1.3) return false; return !(up < -.6 && gy - this.floor(this.x + ux * 2.4, this.z + uz * 2.4, O2, gy).y > DROP); // feel for the bottom before stepping off
  }

  // ---- cars that come too fast
  /** Jump clear, the way everybody on this island does. */
  _danger() {
    for (const e of this.cars()) {
      const c = e.car, dx = this.x - c.p[0], dz = this.z - c.p[2]; if (Math.abs(dx) > 40 || Math.abs(dz) > 40 || Math.abs(this.y + c.k.h - c.p[1]) > 2.2) continue; const v = hypot2(c.v[0], c.v[2]); if (v < 3.4) continue; const hx = c.v[0] / v, hz = c.v[2] / v, l = hypot2(c.f[0], c.f[2]) || 1, fx = c.f[0] / l, fz = c.f[2] / l, al = Math.abs(fx * hx + fz * hz), ac = Math.abs(fx * hz - fz * hx), W = al * c.k.hx + ac * c.k.hz, L = al * c.k.hz + ac * c.k.hx, a = dx * hx + dz * hz, s = dx * hz - dz * hx; if (a < -L || Math.abs(s) > W + .45) continue; const t = Math.max(.03, (a - L) / v); if (t > .5) continue;
      let k = Math.abs(s) < .15 ? 1 : Math.sign(s); const need = q => W + .85 - s * q, ok = q => !Number.isNaN(this.fits(this.x + hz * q * need(q), this.z - hx * q * need(q), this.y)); if (!ok(k) && ok(-k)) k = -k; this.lt = clamp(t * .85, .16, .6); const go = clamp(need(k) / this.lt, 2.4, 11); this.lx = hz * k; this.lz = -hx * k; this.lv = go; this.lh = this.lt + .24; this.yaw = Math.atan2(this.lx, this.lz); this.act = 'leap'; this.t = 0; this.v = this.vy = 0; this.air = false; this.look = [c.p[0], this.y + 1, c.p[2]]; this.onLeap?.(e); return;
    }
  }
  _leap(dt) { this.lh -= dt; const k = this.lh > .24 ? 1 : Math.max(0, this.lh / .24) * .5, x = this.x, z = this.z; this._go(this.lx, this.lz, this.lv * k * dt, dt); this.vx = (this.x - x) / dt; this.vz = (this.z - z) / dt; this.y = lerp(this.y, this.floor(this.x, this.z, O).y, Math.min(1, dt * 16)); if (this.lh <= 0) { this.vx = this.vz = 0; this.look = undefined; this._act('stand'); } }
}

/** Looks after a vehicle nobody sits in: the brakes hold it, it sleeps as soon as it stands still, and wakes when something runs into it. */
export class Empty {
  constructor(e) { this.e = e; this.still = 0; this.ind = 0; this.flash = 0; this.lean = e.car.k.bike ? .15 : 0; /* a motorcycle leans on its stand */ e.driver = e.empty = this; e.frozen = false; const c = e.ctl; c.steer = c.throttle = c.brake = 0; c.hand = 1; c.freeze = true; c.up = c.down = c.human = c.pedals = c.analog = false; }
  update(dt) {
    const e = this.e, c = e.car, k = e.ctl; k.hand = 1; k.throttle = k.brake = k.steer = 0; k.freeze = c.speed < 2.5; if (this.flash > 0 && (this.flash -= dt) <= 0) this.ind = 0; if (e.frozen) { if (this.lean) { c.leanP = c.lean; c.lean += (this.lean - c.lean) * Math.min(1, dt * 5); } return; }
    this.still = c.speed < .07 && Math.abs(c.w[1]) < .04 && c.grounded > 1 ? this.still + dt : 0; if (this.still > .4) this.sleep();
  }
  sleep() { const e = this.e; e.frozen = true; for (const c of e.trailer ? [e.car, e.trailer] : [e.car]) { c.v?.fill(0); c.w?.fill(0); c.pp = [...c.p]; c.pq = [...c.q]; } const c = e.car; c.speed = c.vf = c.vl = c.throttle = c.brake = 0; for (const w of c.wheels) w.w = 0; }
  /** Something has moved it, or put it somewhere else. */
  wake() { this.e.frozen = false; this.still = 0; }
  bumped(v) { if (v > .35 && this.e.frozen) this.wake(); }
  /** All four indicators blink for s seconds. */
  blink(s) { this.flash = s; this.ind = 3; }
  end() { const e = this.e, k = e.ctl; if (e.driver === this) e.driver = null; e.empty = null; e.frozen = false; k.freeze = false; k.human = true; k.hand = 0; if (this.lean) e.car.leanV = 0; }
}

export const VIEWS = ['near', 'far', 'eyes'];
/** Over the shoulder, further back, or through the walker's own eyes. Writes the same numbers as ChaseCam. */
export class FootCam {
  constructor() { this.mode = 0; this.yaw = 0; this.pitch = -.14; this.len = 0; this.first = true; this.idle = 9; this.y = 0; this.bob = 0; this.mix = 0; this.time = 1; this.from = null; this.back = 0; this.lift = 0; this.side = 1; }
  get eyes() { return VIEWS[this.mode] === 'eyes'; }
  next() { this.mode = (this.mode + 1) % VIEWS.length; }
  /** Start behind somebody. from: the numbers of the picture to glide away from, over s seconds. */
  start(yaw, from = null, s = .7) { this.yaw = yaw; this.pitch = -.14; this.first = true; this.idle = 9; this.back = 0; this.lift = 0; this.glide(from, s); }
  glide(from, s = .7) { this.from = from && { ...from, up: [...(from.up || [0, 1, 0])] }; this.mix = from ? 1 : 0; this.time = s; }
  /** Turn by hand, in radians: to the left, and up. */
  turn(dy, dp) { if (!dy && !dp) return; this.yaw = wrapPi(this.yaw + dy); this.pitch = clamp(this.pitch + dp, -1.15, .9); this.idle = 0; }
  /** What the person wants, seen from behind this camera. Goes to Walker.update. */
  want(I, out = {}) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw), mx = I.mx || 0, my = I.my || 0; out.x = s * my - c * mx; out.z = c * my + s * mx; out.run = !!I.run; out.jump = !!I.hit?.jump; out.face = this.eyes ? this.yaw : undefined; return out; }
  /** p: the walker. I: input. big: vehicles that are too tall to look over. hold: the mouse is in charge, do not drift. */
  update(dt, p, I, world, aspect, out, { cars = [], hold = false } = {}) {
    const wide = aspect > 2.2, tall = aspect < 1.1, eyes = this.eyes, q = I.lx || 0, lx = clamp(q * Math.abs(q) * 1.3 + (I.glance || 0), -1.3, 1.3), ly = I.ly || 0; if (I.turn) this.turn(I.turn[0], I.turn[1]); this.turn(-lx * 2.4 * dt, -ly * 1.6 * dt); this.idle += dt; this.back = damp(this.back, I.look ? 1 : 0, 12, dt);
    // left alone it drifts back behind the walker; somebody walking straight at it does not turn it
    if (!eyes && !hold && this.idle > 1.1 && p.v > .5 && p.lh <= 0 && !p.seq) { const d = wrapPi(p.yaw - this.yaw), k = smooth(1.1, 2.0, this.idle) * smooth(.5, 2, p.v) * (p.v > 3 ? 1.35 : 1); this.yaw = wrapPi(this.yaw + Math.sin(d) * (.4 + 1.6 * Math.max(0, Math.cos(d))) * k * dt * 1.25); this.pitch = damp(this.pitch, clamp(-.14 + p.slope * .28, -.5, .2), .9 * k, dt); }
    const yaw = this.yaw + this.back * Math.PI, sy = Math.sin(yaw), cy = Math.cos(yaw), pt = this.pitch + (eyes ? .1 : 0), cp = Math.cos(pt), sp = Math.sin(pt); if (this.first) { this.y = p.y; this.len = 0; this.first = false; } this.y = damp(this.y, p.y, p.air ? 22 : 13, dt); out.near = eyes ? .12 : .2; out.up = [0, 1, 0]; out.fov = wide ? 44 : tall ? 70 : 57;
    if (eyes) { this.bob = damp(this.bob, p.act === 'walk' || p.act === 'run' ? Math.min(1, p.v / 2) : 0, 8, dt); const h = Math.sin(p.ph * Math.PI * 4) * .020 * this.bob; out.x = p.x + sy * .13; out.y = this.y + 1.65 - p.low + h - (p.land > 0 ? .06 : 0); out.z = p.z + cy * .13; out.tx = out.x + sy * cp * 10; out.ty = out.y + sp * 10; out.tz = out.z + cy * cp * 10; out.fov += 4; }
    else {
      const far = VIEWS[this.mode] === 'far', L = (far ? 6.2 : 3.35) + (tall ? .5 : 0) + (wide ? .5 : 0), hy = this.y + (far ? 1.62 : 1.52), beam = side => { const px = p.x - cy * side, pz = p.z + sy * side; for (let d = .5; d < L; d += .22) if (this._shut(world, px - sy * cp * d, hy - sp * d, pz - cy * cp * d, p, cars)) return Math.max(.55, d - .32); return L; };
      const w = far ? 0 : tall ? .2 : .34; let free = beam(w * this.side); if (w && free < L * .72) { const o = beam(-w * Math.sign(this.want_ ?? 1)); if (o > free + .5) this.want_ = -(this.want_ ?? 1); } this.side = damp(this.side, this.want_ ?? 1, 6, dt); // over the right shoulder, or the left one where something is in the way
      this.len = this.len ? damp(this.len, free, free < this.len ? 26 : 3.2, dt) : free; const D = this.len, px = p.x - cy * w * this.side, pz = p.z + sy * w * this.side; let X = px - sy * cp * D, Y = hy - sp * D, Z = pz - cy * cp * D; const g = world.ground(X, Z, Math.max(Y, p.y) + .3, this._g ||= {}).y, wl = world.waterLevel(X, Z); if (Y < g + .28) Y = g + .28; if (Y < wl + .25) Y = wl + .25;
      let up = 0; for (const e of cars) { const r = reach(e, X, Z), H = e.spec.dims.height; if (H < 1.95 && r.d < .55) up = Math.max(up, (e.car.p[1] - e.car.k.h + H + lerp(.36, .8, smooth(1.2, 1.7, H)) - Y) * (1 - smooth(.1, .55, r.d))); } this.lift = damp(this.lift, Math.max(0, up), up > this.lift ? 12 : 4, dt); Y += this.lift; // over the roof of a car, never through it, and the higher the car, the more it looks down
      out.x = X; out.y = Y; out.z = Z; out.tx = px + sy * cp * 6; out.ty = hy + sp * 6 + .05 - this.lift * .7; out.tz = pz + cy * cp * 6; if (p.v > 3.4) out.fov += 3 * smooth(3.4, 6, p.v);
    }
    this.blend(dt, out); return out;
  }
  /** Glide from the picture before to this one. */
  blend(dt, out) {
    if (this.mix <= 0) return; this.mix = Math.max(0, this.mix - dt / this.time); const F = this.from, k = smooth(0, 1, this.mix); if (!F || k <= 0) return; const dir = v => { const x = v.tx - v.x, y = v.ty - v.y, z = v.tz - v.z, l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; }, A = dir(out), B = dir(F); for (const n of ['x', 'y', 'z', 'fov', 'near']) out[n] = lerp(out[n], F[n], k); const D = A.map((v, i) => lerp(v, B[i], k)); out.tx = out.x + D[0] * 10; out.ty = out.y + D[1] * 10; out.tz = out.z + D[2] * 10; const u = out.up || [0, 1, 0]; out.up = u.map((v, i) => lerp(v, F.up[i], k));
  }
  /** Inside a building, a hill, the observatory or a tall vehicle? */
  _shut(w, x, y, z, p, cars) {
    for (const id of cells(w.boxCells, x, z, 32, .25)) { const B = w.boxes[id]; if (y > B.y + B.h + .15 || y < B.y || B.hx + B.hz < .9) continue; const dx = x - B.x, dz = z - B.z; if (Math.abs(dx * B.c - dz * B.s) < B.hx + .22 && Math.abs(dx * B.s + dz * B.c) < B.hz + .22) return true; }
    for (const e of cars) { const H = e.spec.dims.height; if (H >= 1.95 && y < e.car.p[1] - e.car.k.h + H + .2 && reach(e, x, z).d < .2) return true; const t = e.trailer; if (t && Math.abs(x - t.p[0]) < 9 && Math.abs(z - t.p[2]) < 9 && reach({ car: t }, x, z).d < .2 && y < t.p[1] - t.k.h + 4) return true; }
    return !!w.summit?.near(x, z) && w.summit.hides(x, y, z) || w.terrain(x, z) > y - .15 && w.ground(x, z, Math.max(y, p.y) + .3, this._h ||= {}).y > y - .15;
  }
}
