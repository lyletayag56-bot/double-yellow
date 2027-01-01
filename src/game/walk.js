// The player on foot: a person in the shape src/render/people.js draws, who can go anywhere on the island, get in and out of every
// vehicle, sit down wherever they like, and has a camera of their own. Knows the ground, buildings, rails, trees, street furniture and cars. No DOM, no three.js.
import { clamp, lerp, damp, hypot2, wrapPi, smooth } from '../core/math.js';
import { SMASH } from '../world/props.js';
import { X0, Z0 } from '../world/size.js';
import { ROUND } from './people.js';
import { DOORS } from './buses.js';
import { doorOf, motion, carry } from './door.js';
import { take, play, guest as seatOf, RIG_ } from './board.js';
import { plan, rest, frame, kindOf, SEATS } from './sit.js';

export const BODY = .30, TALL = 1.78; // half a person across, and a whole one in height
const PACE = 2.1, RUN = 6.0, STEP = .5, DROP = 3.2, WADE = 1.0, HOP = 4.5, G = 12.5, TURN = 11, WALL = .12, GAP = .42;
/** Barriers nobody climbs: there is nothing behind them to stand on. The others can be jumped, and are climbed when somebody keeps walking into them. */
const SHUT = new Set(['parapet', 'glass', 'rail']);
/** How high the things on the pavement are. Whatever is not listed is taller than a person can jump. */
const HIGH = { bench: .55, hedge: .95, picket: .9, fence: 1.0, hydrant: .7, cone: .45, planter: .6, crate: .9, barrel: .9, bin: .95, mailbox: 1.05, chair: .5, bale: 1.1, post: .9 };
/** Slim things whose radius in SMASH is meant for cars. */
const SLIM = { guide: [[-.7, 0, .1], [.7, 0, .1]], chair: [[0, 0, .24]], post: [[0, 0, .1]], parasol: [[0, 0, .5]], chev: [[0, 0, .12]], pole: [[0, 0, .18]], board: [[0, 0, .22]] };
const O = {}, O2 = {}, S1 = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Everything registered in the grid cells a small circle touches. */
export function* cells(map, x, z, g, m) { const i0 = Math.floor((x - m) / g), i1 = Math.floor((x + m) / g), j0 = Math.floor((z - m) / g), j1 = Math.floor((z + m) / g); for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const l = map.get(i * 4096 + j); if (l) yield* l; } }
/** A vehicle seen from above: where a place is in its own frame, a to its left and b to its front, and how far outside its body. */
export function reach(e, x, z) { const c = e.car, k = c.k, l = hypot2(c.f[0], c.f[2]) || 1, fx = c.f[0] / l, fz = c.f[2] / l, dx = x - c.p[0], dz = z - c.p[2], a = dx * fz - dz * fx, b = dx * fx + dz * fz; return { d: hypot2(Math.max(0, Math.abs(a) - k.hx), Math.max(0, Math.abs(b) - k.hz)), a, b, fx, fz }; }
/** Which sides have a door the driver uses, the best one first, and how far along the body it is. guest: the same for somebody who only rides along. */
export function doors(e, guest = false) { const c = e.car, E = c.spec.cams.driver, first = E[0] < -.05 ? -1 : 1; return c.spec.id === 'citybus' ? { sides: [-1], b: DOORS.front - c.k.cgz } : guest && c.k.bike ? { sides: [1, -1], b: -.58 - c.k.cgz } : { sides: guest ? [-first] : [first, -first], b: clamp(E[2] - c.k.cgz + (c.k.bike ? .1 : .12), -c.k.hz + .3, c.k.hz - .3) }; }

export class Walker {
  /** lot: the parked cars. cars: () => everything the simulation moves. folk: () => other people. seats: (x, z, r, who) => the free seats around a place. */
  constructor(world, { lot = null, cars = () => [], folk = () => [], seats = () => [], seed = 1, role = 'walker', id = -1 } = {}) {
    this.w = world; this.lot = lot; this.cars = cars; this.folk = folk; this.seats = seats; this.sat = null; /* sitting down, sitting or getting up */ this.site = null; /* the seat that is theirs */ this.spare = null; /* the bench they have just got up from: it does not push them away */ Object.assign(this, { id, seed, role, x: 0, y: 0, z: 0, yaw: 0, v: 0, d: 0, ph: 0, t: 0, act: 'stand', vx: 0, vz: 0, vy: 0, air: false, indoor: true, guest: true, look: undefined, hold: '', seat: .3, surface: 0, road: null, wet: 0, push: 0, lh: 0, land: 0, slope: 0, low: 0, ex: 0, ez: 0, door: 0, tip: 0, fit: 0, size: 1, seq: null }); // size: how tall they are, 1 for 1.78 m; fit: 0 to 1, how much a seat decides about their posture; low: how far the eyes are below where they are when standing; ex, ez: and beside it; door: how far the hand holds one open; tip: how a motorcycle leans meanwhile
  }
  place(x, z, yaw, y) { this.x = x; this.z = z; this.yaw = yaw; this.y = y ?? this.w.ground(x, z, 1e9, O).y; this.y = this.floor(x, z, O).y; this.v = this.vx = this.vz = this.vy = this.lh = this.push = this.slope = this.land = this.low = this.ex = this.ez = this.door = this.fit = 0; this.air = false; this.seq = this.sat = this.site = this.spare = null; this.look = undefined; this._act('stand'); return this; }
  _act(a) { if (this.act !== a) { this.act = a; this.t = 0; } }

  // ---- the ground
  /** What somebody at height y would step on at x, z: { y, surface, road, u, i }. Bridges overhead do not count. */
  floor(x, z, o, y = this.y) {
    const w = this.w; w._ground(x, z, y + .3, o); if (o.y > y + (this.air ? .45 : .9) /* nobody jumps up through a bridge */ && o.road && (o.road.br[o.i] || o.road.br[o.road.next(o.i)])) w._ground(x, z, y - (this.air ? 2.1 : 1.6), o);
    const r = w.ramps?.length ? w.ramp(x, z) : null; if (r && r.y > o.y) { o.y = r.y; o.surface = r.dirt ? 1 : 9; } return o;
  }
  /** Metres of water over ground of height y. */
  deep(x, z, y) { return this.w.waterLevel(x, z, y + .5) - y; }

  // ---- everything solid
  /** Move somebody out of whatever they are in. p: { x, y, z }, changed in place. skip: 'cars' leaves out everything on wheels, a vehicle just that one. Returns 0 for nothing, 1 for something, 2 for a barrier that can be climbed. */
  out(p, skip = null, R = BODY) {
    const w = this.w; let hit = 0; const go = (nx, nz, d) => { p.x += nx * d; p.z += nz * d; hit ||= 1; };
    const disc = (x, z, r, top = 99) => { const dx = p.x - x, dz = p.z - z, q = r + R; if (dx > q || dx < -q || dz > q || dz < -q || p.y > top - .35) return; const d = hypot2(dx, dz); if (d < q) d > 1e-4 ? go(dx / d, dz / d, q - d) : go(1, 0, q); };
    /** A turned box. fx, fz: which way its hz side runs. */
    const obb = (x, z, fx, fz, hx, hz) => { const dx = p.x - x, dz = p.z - z, m = hx + hz + R; if (dx > m || dx < -m || dz > m || dz < -m) return; const a = dx * fz - dz * fx, b = dx * fx + dz * fz, A = Math.abs(a) - hx, B = Math.abs(b) - hz; if (A >= R || B >= R) return; if (A > 0 && B > 0) { const d = hypot2(A, B); if (d >= R || d < 1e-5) return; const k = (R - d) / d, sa = Math.sign(a) * A * k, sb = Math.sign(b) * B * k; p.x += fz * sa + fx * sb; p.z += -fx * sa + fz * sb; hit ||= 1; } else if (A > B) { const s = Math.sign(a) || 1; go(fz * s, -fx * s, R - A); } else { const s = Math.sign(b) || 1; go(fx * s, fz * s, R - B); } };
    // cars first and buildings last, so that nobody is ever pushed into a wall
    if (skip !== 'cars') {
      for (const e of this.cars()) for (const c of e.trailer ? [e.car, e.trailer] : [e.car]) { if (e === skip && c === e.car) continue; const k = c.k, dx = p.x - c.p[0], dz = p.z - c.p[2], m = k.hz + k.hx + 1; if (dx > m || dx < -m || dz > m || dz < -m || Math.abs(p.y + k.h - c.p[1]) > 2) continue; const l = hypot2(c.f[0], c.f[2]) || 1; obb(c.p[0], c.p[2], c.f[0] / l, c.f[2] / l, k.hx, k.hz); }
      this.lot?.around(p.x, p.z, 7, s => { if (!s.on || s.e) return; const M = s.M, d = s.spec.dims; obb(M[3], M[11], Math.sin(s.yaw), Math.cos(s.yaw), d.width / 2, d.length / 2); });
      for (const t of w.props?.trucks || []) if (Math.abs(t.x - p.x) < 5 && Math.abs(t.z - p.z) < 5) for (const f of [-2, -.7, .7, 2]) disc(t.x + Math.cos(t.yaw) * f, t.z - Math.sin(t.yaw) * f, 1.12);
    }
    const P = w.props; if (P?.smashCells) for (const id of cells(P.smashCells, p.x, p.z, 16, 2.4)) { const o = P.smash[id]; if (o.dead || Math.abs(o.x - p.x) > 2.4 || Math.abs(o.z - p.z) > 2.4 || Math.abs(o.y - p.y) > 1.8) continue; const a = P.inst[o.t][o.i][3], c = Math.cos(a), s = Math.sin(a), q = o.r / SMASH[o.t][0], top = o.y + (HIGH[o.t] ?? 99) * q; const e = o === p.spare ? .08 - R : 0; for (const [u, v, r] of SLIM[o.t] || ROUND[o.t] || [[0, 0, SMASH[o.t][0]]]) disc(o.x + (u * c + v * s) * q, o.z + (v * c - u * s) * q, r * q + e, top); }
    if (w.treeIdx) { const T = w.plants, W = w.GW, g = w.G, ci = clamp((p.x - X0) / g | 0, 1, W - 2), cj = clamp((p.z - Z0) / g | 0, 1, W - 2); for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) for (let a = w.treeIdx[j * W + i], b = w.treeIdx[j * W + i + 1]; a < b; a++) { const t = w.treeList[a]; if (T.scale[t] < .02 || Math.abs(T.y[t] - p.y) > 4) continue; disc(T.x[t], T.z[t], w.solid[T.sp[t]] * T.scale[t]); } }
    if (w.wallCells) for (const id of cells(w.wallCells, p.x, p.z, 32, .5)) { const B = w.walls[id], top = B.y + B.h, shut = SHUT.has(B.kind); if (p.y > top - (shut ? .02 : .35) || p.y + TALL < B.y - .8) continue; const dx = B.x1 - B.x0, dz = B.z1 - B.z0, L = dx * dx + dz * dz || 1, t = clamp(((p.x - B.x0) * dx + (p.z - B.z0) * dz) / L, 0, 1), ex = p.x - B.x0 - dx * t, ez = p.z - B.z0 - dz * t, d = hypot2(ex, ez), q = WALL + R; if (d >= q) continue; if (d > 1e-4) go(ex / d, ez / d, q - d); else { const l = Math.sqrt(L); go(dz / l, -dx / l, q); } if (!shut) { hit = 2; this.bar = top; } }
    if (w.boxCells) for (const id of cells(w.boxCells, p.x, p.z, 32, .5)) { const B = w.boxes[id]; if (p.y > B.y + B.h - (Math.min(B.hx, B.hz) < .3 ? .35 : .05) || p.y + TALL < B.y) continue; const e = B === p.spare ? .08 - R : 0; obb(B.x, B.z, B.s, B.c, B.hx + e, B.hz + e); }
    if (w.movers) for (const B of w.movers) if (p.y < B.y + B.h - .05 && p.y + TALL > B.y) obb(B.x, B.z, B.s, B.c, B.hx, B.hz);
    return hit;
  }
  /** Could somebody stand here, coming from about height y? Gives the height of the ground there, or NaN. */
  fits(x, z, y, skip = null, tight = .06) { const g = this.floor(x, z, O2, y).y; if (Math.abs(g - y) > 1.3 || this.deep(x, z, g) > .6 || this.w.barred(x, z, BODY, g)) return NaN; const p = { x, y: g, z }; this.out(p, skip); return hypot2(p.x - x, p.z - z) < tight ? g : NaN; }
  /** Is there a barrier or a building between two places? */
  apart(x0, z0, x1, z1, y) {
    const w = this.w, turn = (ax, az, bx, bz, px, pz) => (bx - ax) * (pz - az) - (bz - az) * (px - ax); for (const id of cells(w.wallCells, (x0 + x1) / 2, (z0 + z1) / 2, 32, 5)) { const B = w.walls[id]; if (y > B.y + B.h || y + 1.2 < B.y - .8) continue; if (turn(x0, z0, x1, z1, B.x0, B.z0) * turn(x0, z0, x1, z1, B.x1, B.z1) < 0 && turn(B.x0, B.z0, B.x1, B.z1, x0, z0) * turn(B.x0, B.z0, B.x1, B.z1, x1, z1) < 0) return true; }
    const n = Math.ceil(hypot2(x1 - x0, z1 - z0) / .3); for (let i = 0; i <= n; i++) { const x = lerp(x0, x1, i / n), z = lerp(z0, z1, i / n); for (const id of cells(w.boxCells, x, z, 32, .1)) { const B = w.boxes[id], dx = x - B.x, dz = z - B.z; if (y + .6 > B.y && y + .6 < B.y + B.h && Math.abs(dx * B.c - dz * B.s) < B.hx && Math.abs(dx * B.s + dz * B.c) < B.hz) return true; } } return false;
  }

  // ---- getting in and out
  /** A place to stand beside a vehicle, by the driver's door, or the passenger's, if there is room: { x, y, z, yaw, side } with side 1 left, -1 right, 0 front or back. null when it is boxed in. */
  beside(e, guest = false) {
    const c = e.car, k = c.k, { fx, fz } = reach(e, 0, 0), y = c.p[1] - k.h, D = doors(e, guest), at = (a, b) => [c.p[0] + fz * a + fx * b, c.p[2] - fx * a + fz * b], T = []; for (const s of D.sides) T.push([(k.hx + GAP) * s, D.b, s]); for (const gap of [GAP, .9, 1.6]) for (const s of [D.sides[0], -D.sides[0]]) for (const b of [0, .7, -.8, 1.5, -1.8, -3]) T.push([(k.hx + gap) * s, clamp(D.b + b, -k.hz, k.hz), s]); for (const gap of [.5, 1.2]) for (const s of [-1, 1]) for (const a of [0, .7, -.7]) T.push([a, (k.hz + gap) * s, 0]);
    for (const [a, b, side] of T) { const [x, z] = at(a, b), g = this.fits(x, z, y); if (Number.isNaN(g)) continue; const [x0, z0] = side ? at(k.hx * .3 * side, b) : at(0, b * .8); if (this.apart(x0, z0, x, z, y + .3)) continue; return { x, y: g, z, side, yaw: Math.atan2(fx, fz) + (side ? side * .55 : 0) }; } return null;
  }
  /** Getting in on one side, planned like a film: { q, x, y, z, yaw, side } with the place beside the door where it begins. null when the door cannot open far enough or nobody can stand there. */
  _plan(e, side, guest = false) {
    const c = e.car, k = c.k, y = c.p[1] - k.h, D = doorOf(c.spec.id), P = { x: 0, y: 0, z: 0 }, w = this._w ||= { x: 0, y: 0, z: 0 }; if (c.u[1] < .8 || (D?.one && D.one !== side)) return null; let open = 1;
    if (D && D.k !== 'fold') { const O = [0, 1, 2].map(i => c.p[i] - c.u[i] * k.h - c.f[i] * k.cgz), hy = lerp(D.y[0], D.b, .5), z1 = D.k === 'swing' ? D.h[1] : D.z[1], m = new Float64Array(12); open = 0; for (const t of [.2, .35, .5, .62, .74, .86, 1]) { let hit = false; for (const f of [1, .6]) { const p = carry(motion(D, t, 1, 0, m), [D.x, hy, lerp(z1, D.z[0], f)]); P.x = O[0] + c.l[0] * p[0] * side + c.f[0] * p[2]; P.z = O[2] + c.l[2] * p[0] * side + c.f[2] * p[2]; P.y = y; if (this.out(P, e, .04)) hit = true; } if (hit) break; open = t; } if (open < .5) return null; }
    const C = this._takes ||= new Map(), id = guest ? side * 3 : side, was = C.get(id), at = [...c.p, ...c.f, ...c.u], same = was && was.e === e && was.open === open && was.at.every((v, i) => Math.abs(v - at[i]) < (i < 3 ? .03 : .012)), q = same ? was.q : take(e, side, { open, guest, ground: (x, z) => this.floor(x, z, O2, y).y }); if (!same) C.set(id, { e, at, open, q }); if (!q) return null;
    play(q, 0, e, w); const far = side * Math.max(0, BODY - reach(e, w.x, w.z).d) /* the step away from it afterwards */, g = this.fits(w.x + c.l[0] * far, w.z + c.l[2] * far, y, e), a = k.hx * .3 * side; return Number.isNaN(g) || this.apart(c.p[0] + c.l[0] * a, c.p[2] + c.l[2] * a, w.x, w.z, y + .3) ? null : { q, x: w.x, y: g, z: w.z, yaw: w.yaw, side };
  }
  /** The way out of a vehicle: by the driver's door, by the other one, or wherever there is room; for a passenger by their own. null when it is boxed in. */
  exit(e, guest = false) { for (const s of doors(e, guest).sides) { const f = this._plan(e, s, guest); if (f) return f; } return this.beside(e, guest); }
  /** What the camera should know about somebody at a door. */
  _scene(e, f) { const c = e.car; return { at: [f.x, f.z], turn: Math.atan2(c.f[0], c.f[2]) - f.side * .80, tall: f.q ? f.q.tall : doorOf(c.spec.id)?.b > 1.45 }; }
  /** Where the feet of somebody in the driver's seat are, or in the passenger's. */
  _seat(e, guest = false) { const c = e.car, k = c.k, E = guest && seatOf(c.spec)?.eye || c.spec.cams.driver, y = k.bike ? -k.h : E[1] - k.h - 1.09, z = E[2] - k.cgz + (k.bike ? .1 : .36), at = i => c.p[i] + c.l[i] * E[0] + c.u[i] * y + c.f[i] * z; return { x: at(0), y: at(1), z: at(2), yaw: Math.atan2(c.f[0], c.f[2]) }; }
  /** Climb out the way that exit() found. */
  leave(e, s, guest = false) {
    if (s.q) { this.place(s.x, s.z, s.yaw, s.y); this.seq = { out: true, e, guest, film: s.q, t: s.q.T, side: s.side, off: null, cam: this._scene(e, s) }; this._film(0); return; }
    const from = this._seat(e, guest); this.place(s.x, s.z, s.yaw, s.y); this.seq = { out: true, e, guest, t: 0, T: from.y > s.y + .7 ? 1.0 : .72, from, to: { x: s.x, y: this.y, z: s.z, yaw: s.yaw }, side: s.side, sit: !e.car.k.bike, cam: this._scene(e, s) }; Object.assign(this, from); this.act = this.seq.sit ? 'sit' : 'stand'; this.t = 0;
  }
  /** Is this vehicle near enough to get into? Further than one step away, there must be nothing in between. */
  near(e, d = 1.62) { const r = reach(e, this.x, this.z), c = e.car, y = c.p[1] - c.k.h; return r.d < d && Math.abs(this.y - y) < 1.6 && (r.d < 1.62 || !this.apart(this.x, this.z, c.p[0], c.p[2], y + .3)); }
  /** The way round a vehicle to its nearest door: { P: places to walk through, l: how long that is, film: how to get in there }. */
  _way(e, r = reach(e, this.x, this.z), guest = false) {
    const c = e.car, k = c.k, D = doors(e, guest), A = k.hx + GAP, B = k.hz + GAP, at = ([a, b]) => [c.p[0] + r.fz * a + r.fx * b, c.p[2] - r.fx * a + r.fz * b]; let best = null; for (const s of D.sides) { const F = this._plan(e, s, guest), g = F && reach(e, F.x, F.z), to = F ? [g.a, g.b] : [A * s, D.b], P = [], beside = Math.abs(r.a) > k.hx - .05 && Math.sign(r.a) === s; if (!beside) { const q = Math.abs(r.b) > k.hz - .3 ? Math.sign(r.b) : Math.sign(D.b) || 1; if (Math.abs(r.a) > k.hx - .05) P.push([-A * s, B * q]); P.push([A * s, B * q]); } P.push(to); let l = 0, x = r.a, z = r.b; for (const p of P) { l += hypot2(p[0] - x, p[1] - z); [x, z] = p; } const cost = l + (s === D.sides[0] ? 0 : k.bike ? 3 : 2) + (F ? 0 : 9) + (!F && Number.isNaN(this.fits(...at(to), c.p[1] - k.h)) ? 6 : 0); if (!best || cost < best.cost) best = { P: P.map(at), l, cost, side: s, film: F }; } return best;
  }
  /** Walk round to the door, open it, climb in and shut it; done is called once seated. guest: to the seat beside or behind the driver. */
  enter(e, done, guest = false) { const w = this._way(e, undefined, guest), F = w.film, [x, z] = w.P[w.P.length - 1]; this.lh = 0; this.look = undefined; this.air = false; this.vy = 0; this.seq = { out: false, guest, way: w.P, v: clamp(w.l / 1.7, 3.4, 5.6), e, t: -1, T: .55, wait: 0, side: w.side, sit: !e.car.k.bike, film: F?.q, from: F, done, cam: this._scene(e, F || { x, z, side: w.side }) }; }
  /** One moment of the film: forwards to get in, backwards to get out. */
  _film(dt, want) {
    const q = this.seq, f = q.film, was = q.t; q.t += dt * (q.out ? -1.12 : 1) * (q.fast ? 1.8 : 1); const t = clamp(q.t, 0, f.T), k = q.off ? 1 - S1(0, .26, t) : 0, o = q.off; this.door = play(f, t, q.e, this, k > 0 ? { x: o.x * k, z: o.z * k, yaw: o.yaw * k } : null); this.fit = S1(.3, .95, t / f.T); this.v = this.vx = this.vz = 0; this._act('rig'); for (const [a, b] of f.steps) if (dt && (q.out ? was > a && q.t <= a : was < b && q.t >= b)) this.onStep?.(1.3);
    if (!q.out) { if (q.t >= f.T) { this.seq = null; q.done?.(); } return; } const go = q.t < f.free && want && hypot2(want.x, want.z) > .25; if (q.t > 0 && !go) return; this.seq = null; this.door = this.fit = 0; this.y = this.floor(this.x, this.z, O).y; this.ex = this.ez = 0; if (!go) this._act('stand'); // whoever wants to leave right away lets the door fall shut by itself
  }
  _step(dt, want) {
    const q = this.seq; if (q.film && (q.out || q.t >= 0)) { this._film(dt, want); return; } if (!q.out && q.t < 0) { // on the way to the door
      if (!this._along(dt, q)) return; q.t = 0; if (q.film) { const f = q.from; q.off = { x: this.x - f.x, z: this.z - f.z, yaw: wrapPi(this.yaw - f.yaw) }; this._film(0); return; } q.from = { x: this.x, y: this.y, z: this.z, yaw: this.yaw }; return;
    }
    q.t += dt; const u = Math.min(1, q.t / q.T), a = q.out ? q.from : this._seat(q.e, q.guest), b = q.out ? q.to : q.from, k = q.out ? S1(0, 1, u) : 1 - S1(0, 1, u), x = this.x, z = this.z; this.x = lerp(a.x, b.x, k); this.z = lerp(a.z, b.z, k); this.y = lerp(a.y, b.y, S1(.25, .95, k)) + (q.sit ? 0 : Math.sin(Math.PI * k) * .16); const out = b.yaw + (q.out ? q.side * .7 : 0); this.yaw = a.yaw + wrapPi(out - a.yaw) * S1(0, .55, k); if (q.out && u > .6) this.yaw = lerp(this.yaw, a.yaw + wrapPi(b.yaw - a.yaw), S1(.6, 1, u)); this.v = hypot2(this.x - x, this.z - z) / Math.max(dt, 1e-3) * .8; this.d += hypot2(this.x - x, this.z - z); this.vx = this.vz = 0; this.low = q.sit ? .56 * (1 - k) : 0;
    this._act(q.sit && k < .42 ? 'sit' : 'walk'); if (u >= 1) { this.seq = null; this.v = 0; this._act('stand'); if (!q.out) q.done?.(); }
  }

  /** Walk through the places in q.way, at q.v metres a second. True once there, or when it takes too long. */
  _along(dt, q) {
    q.wait += dt; const [x, z] = q.way[0], dx = x - this.x, dz = z - this.z, d = hypot2(dx, dz), last = q.way.length === 1; if (d < (last ? .06 : .25) || q.wait > 4) { q.way.shift(); return !q.way.length || q.wait > 4; }
    this.v += clamp((last ? clamp(d * 5, 1.2, q.v) : q.v) - this.v, -18 * dt, 12 * dt); const s = Math.min(d, this.v * dt); this.x += dx / d * s; this.z += dz / d * s; this.vx = dx / d * this.v; this.vz = dz / d * this.v; this.d += s; this._feet(s); this.y = lerp(this.y, this.floor(this.x, this.z, O).y, Math.min(1, dt * 16)); if (d > .12) { const a = wrapPi(Math.atan2(dx, dz) - this.yaw); this.yaw += clamp(a, -13 * dt, 13 * dt); } this._act(this.v > 2.6 ? 'run' : 'walk'); return false;
  }

  // ---- telescopes
  /** The telescope somebody could look through from here: { o, yaw, x, y, z, P, l }, P is the place behind it to go to first. null when there is none within reach, or it is taken. */
  findScope(r = 1.75) {
    const P = this.w.props; if (this.seq || this.sat || this.air || this.lh > 0 || !P?.smashCells) return null; let best = null, bd = r; for (const id of cells(P.smashCells, this.x, this.z, 16, 3)) {
      const o = P.smash[id]; if (o.t !== 'scope' || o.dead || Math.abs(o.y - this.y) > .7 || (o.by && o.by !== this && o.by.sat?.o?.seat.o === o)) continue; const yaw = P.inst.scope[o.i][3], s = SEATS.scope.stand, x = o.x + Math.sin(yaw) * s, z = o.z + Math.cos(yaw) * s, d = hypot2(x - this.x, z - this.z), c = d + .3 * Math.abs(wrapPi(Math.atan2(o.x - this.x, o.z - this.z) - this.yaw)); if (d > r || c > bd + .9) continue; const y = this.fits(x, z, o.y, null, .12); if (Number.isNaN(y) || this.apart(this.x, this.z, x, z, o.y + .3)) continue; bd = Math.min(bd, c); if (!best || c < best.c) best = { o, yaw, x: o.x, y: o.y, z: o.z, P: d < .3 ? [] : [[x, z]], l: d, c };
    } return best;
  }
  /** Step up to it and lean over the eyepieces. True when that works. */
  peek(f = this.findScope()) {
    if (!f || this.seq || this.sat || this.air || this.lh > 0) return false; f.o.by = this; this.site = { seat: { o: f.o } }; this.sat = { kind: 'scope', x: f.x, y: f.y, z: f.z, yaw: f.yaw, o: this.site, way: f.P.slice(), v: clamp(f.l / .7, 1.6, 3), e: frame(f.x, f.y, f.z, f.yaw), k: 'go', t: 0, wait: 0, armed: false, off: false, plan: null }; this.look = undefined; this.push = 0; if (!f.P.length) this._settle(); return true;
  }

  // ---- sitting
  /** The free seat somebody would take from here: { o: the seat, kind, P: places to walk through first, l: how far that is }. null when there is none within reach. */
  findSeat() {
    if (this.seq || this.sat || this.air || this.lh > 0) return null; let best = null, cost = 1e9; for (const o of this.seats(this.x, this.z, 2.2, this)) { const w = this._approach(o); if (!w) continue; const c = w.l + .35 * Math.abs(wrapPi(Math.atan2(o.x - this.x, o.z - this.z) - this.yaw)) + hypot2(o.x - this.x, o.z - this.z) * .5; if (c < cost) { cost = c; best = w; } } return best;
  }
  /** Benches are taken from the front, if need be round their end, and a chair at a table from its side. */
  _approach(o) {
    const s = o.seat, kind = kindOf(s), n = Math.sin(s.yaw), c = Math.cos(s.yaw), dx = this.x - s.x, dz = this.z - s.z, a = dx * c - dz * n, b = dx * n + dz * c, y = this.floor(s.x, s.z, O2).y, at = ([u, v]) => [s.x + c * u + n * v, s.z - n * u + c * v]; if (Math.abs(y - this.y) > .8) return null; let T; // a: beside the seat, b: in front of it
    if (kind === 'chair') { const w = this._via([[.56, .17], [-.56, .17], [.93, -.34], [-.93, -.34], [.55, -.82], [-.55, -.82], /* round the table and its other chairs */ [1, .4], [-1, .4], [1.4, 1.78], [-1.4, 1.78], [0, 2.14]].map(at), 2, y, 5); return w && { o, kind, ...w }; }
    { const F = [[clamp(a, -.3, .3), .95], [0, .95], [0, .74], [.25, .74], [-.25, .74]].find(p => !Number.isNaN(this.fits(...at(p), y))); if (!F) return null; const B = s.o, u0 = B ? (B.x - s.x) * c - (B.z - s.z) * n : 0; T = b > .45 || !B ? [hypot2(a, b - SEATS[kind].stand) < .95 && b > .45 ? [] : [F]] : [1, -1].map(q => [...((a - u0) * q > 1.15 ? [] : [[u0 + 1.32 * q, -.42]]), [u0 + 1.30 * q, .5], F]); }
    let best = null; for (const t of T) { const P = t.map(at); let [x, z] = [this.x, this.z], l = 0, ok = true; for (const [X, Z] of P) { const d = hypot2(X - x, Z - z), m = Math.ceil(d / .3); if (this.apart(x, z, X, Z, y + .3)) ok = false; for (let i = 1; i <= m && ok; i++) if (Number.isNaN(this.fits(lerp(x, X, i / m), lerp(z, Z, i / m), y))) ok = false; if (!ok) break; l += d; x = X; z = Z; } if (ok && l < 5 && (!best || l < best.l)) best = { o, kind, P, l }; } return best;
  }
  /** The shortest way to one of the first g places of N, over the others if need be, but no longer than most metres. It may be a tight squeeze, as between a chair and a wall. */
  _via(N, g, y, most) {
    const A = [[this.x, this.z], ...N], n = A.length, done = [true], from = [], Q = [], dist = (a, b) => hypot2(a[0] - b[0], a[1] - b[1]), free = (x, z) => !Number.isNaN(this.fits(x, z, y, null, .17)), clear = (a, b, l) => { if (this.apart(...a, ...b, y + .3)) return false; const m = Math.ceil(l / .3); for (let i = 1; i <= m; i++) if (!free(lerp(a[0], b[0], i / m), lerp(a[1], b[1], i / m))) return false; return true; };
    const ends = N.slice(0, g).filter(p => free(...p)); if (!ends.length) return null; const left = A.map(p => Math.min(...ends.map(e => dist(p, e)))), next = (i, d) => { for (let j = 1; j < n; j++) { const l = dist(A[i], A[j]); if (!done[j] && l < 2.4 && d + l + left[j] < most) Q.push([d + l + left[j], i, j, l, d + l]); } }; next(0, 0); // the most promising stretch first; each is only looked at when its turn comes
    while (Q.length) { let k = 0; for (let m = 1; m < Q.length; m++) if (Q[m][0] < Q[k][0]) k = m; const [, i, j, l, d] = Q[k]; Q[k] = Q[Q.length - 1]; Q.pop(); if (done[j] || !clear(A[i], A[j], l)) continue; done[j] = true; from[j] = i; if (j <= g) { const P = []; for (let m = j; m; m = from[m]) P.unshift(A[m]); return { P, l: d }; } next(j, d); } return null;
  }
  /** Sit down on the seat that findSeat() has found, or right here on the ground. Gives '' or what is in the way: 'busy', 'wet', 'steep', 'room'. */
  sit(f = this.findSeat()) {
    if (this.seq || this.sat || this.air || this.lh > 0) return 'busy'; let q; if (f) { const s = f.o.seat; q = { kind: f.kind, x: s.x, y: this.floor(s.x, s.z, O2).y, z: s.z, yaw: s.yaw, o: f.o, way: f.P.slice(), v: clamp(f.l / .9, 1.6, 3) }; } else { q = this._spot(); if (typeof q === 'string') return q; }
    this.site = q.o; this.sat = { ...q, e: frame(q.x, q.y, q.z, q.yaw), k: 'go', t: 0, wait: 0, armed: false, off: false, plan: null }; this.look = undefined; this.push = 0; if (!q.way.length) this._settle(); return '';
  }
  /** Where to sit on the ground: here, looking the same way if there is room, and downhill where it is steep. */
  _spot() {
    if (this.deep(this.x, this.z, this.y) > .1) return 'wet'; const g = (x, z) => this.floor(x, z, O2).y, r = .35, gx = (g(this.x + r, this.z) - g(this.x - r, this.z)) / r / 2, gz = (g(this.x, this.z + r) - g(this.x, this.z - r)) / r / 2, m = hypot2(gx, gz); if (m > .8) return 'steep'; const y0 = m > .16 ? Math.atan2(-gx, -gz) : this.yaw, P = { x: 0, y: 0, z: 0 };
    for (const da of m > .16 ? [0, .5, -.5] : [0, .5, -.5, 1, -1, 1.6, -1.6, 2.4, -2.4, Math.PI]) for (const go of [0, .18, .36]) {
      const yaw = wrapPi(y0 + da), n = Math.sin(yaw), c = Math.cos(yaw), x = this.x + n * go, z = this.z + c * go, y = g(x, z), free = (d, R, up) => { P.x = x + n * d; P.z = z + c * d; P.y = g(P.x, P.z); if (Math.abs(P.y - y) > up || this.deep(P.x, P.z, P.y) > .1) return false; const X = P.x, Z = P.z; this.out(P, null, R); return hypot2(P.x - X, P.z - Z) < .02; }; if (Math.abs(y - this.y) > .3 || !free(-.46, .16, .34) || !free(.12, .16, .34)) continue; return { kind: 'ground', x, y, z, yaw, o: null, way: [], v: 0, long: free(.75, .1, .16) && free(-.85, .2, .16) };
    } return 'room';
  }
  /** In front of the seat: turn round and sit down. */
  _settle() {
    const q = this.sat, n = Math.sin(q.yaw), c = Math.cos(q.yaw), dx = this.x - q.x, dz = this.z - q.z, a = dx * c - dz * n, s = Math.sign(a) || 1; q.plan = plan(q.kind, { x: a, z: dx * n + dz * c, yaw: this.yaw - q.yaw }, { ground: (x, z) => this.floor(q.x + c * x + n * z, q.z - n * x + c * z, O2, q.y).y - q.y, out: q.kind === 'chair' ? { x: .56 * s, z: .17, yaw: 1.45 * s } : null }); q.k = 'down'; q.t = 0; q.a = q.b = 0; q.u = 1; q.time = 0; q.next = 6; play(q.plan.down, 0, q.e, this); this._act('rig');
  }
  /** Sit in one certain way from now on, by its name in WAYS; without one they do as they like again. */
  pose(n) { const q = this.sat; if (!q?.plan) return; if (n) { const i = q.plan.ways.findIndex(w => w.n === n); if (i >= 0) q.wish = i; } else if (q.wish !== undefined) { q.wish = undefined; q.b = 0; q.u = q.a ? 0 : 1; q.next = q.time + 6; } }
  /** Get up again. Said twice, it goes faster. */
  getUp() { const q = this.sat; if (!q) return; if (q.k === 'go') this._up(); else if (q.k === 'down') { q.k = 'up'; q.film = q.plan.down; } else if (q.off) q.fast = true; else q.off = true; }
  /** On their feet. */
  _up() { const q = this.sat; this.sat = this.site = null; this.spare = q?.o?.seat.o || q?.o?.seat.box || null; this.y = this.floor(this.x, this.z, O).y; this.ex = this.ez = 0; }
  /** One moment of sitting down, sitting or getting up. Whoever walks off or jumps gets up first. */
  _sitting(dt, want) {
    const q = this.sat, F = q.plan, m = hypot2(want.x, want.z), was = q.t; if (m < .2 && !want.jump) q.armed = true; const go = q.armed && (m > .45 || want.jump); if (q.k === 'go') { if (go || q.o?.seat.o?.dead) this._up(); else if (this._along(dt, q)) this._settle(); return; }
    F.more(); this.v = this.vx = this.vz = 0; this._act('rig'); if (go || q.o?.seat.o?.dead) q.off = true;
    if (q.k === 'down') { const f = F.down; q.t = Math.min(f.T, q.t + dt * 1.1); play(f, q.t, q.e, this); for (const [, b] of f.steps) if (was < b && q.t >= b) this.onStep?.(1); if (was < f.sat && q.t >= f.sat) this.onSit?.(q.kind); if (q.t >= f.T) q.k = 'rest'; return; }
    if (q.k === 'rest') {
      q.time += dt; if (q.u < 1 && (q.u = Math.min(1, q.u + dt / (q.off ? .28 : .95))) >= 1) q.a = q.b; if (q.off && q.u >= 1) { if (q.a) { q.b = 0; q.u = 0; } else { while (!F.up) F.more(); q.film = F.up; q.t = F.up.T; q.k = 'up'; return; } } else if (!q.off && q.u >= 1) { if (q.wish !== undefined) { if (q.a !== q.wish) { q.b = q.wish; q.u = 0; } } else this._shift(q); } while (!F.ways[q.b].d) F.more(); rest(F, q.a, q.b, q.u, q.time, q.e, this); return;
    }
    const f = q.film; q.t -= dt * (q.fast ? 1.9 : 1.2); play(f, Math.max(0, q.t), q.e, this); for (const [a] of f.steps) if (was > a && q.t <= a) this.onStep?.(1); if (q.t <= 0 || (q.t < f.free && (m > .25 || want.jump))) { this._up(); if (m < .25) this._act('stand'); }
  }
  /** Now and then they sit differently. An arm only lies along the back where nobody sits. */
  _shift(q) {
    const W = q.plan.ways, free = s => { const n = Math.sin(q.yaw), c = Math.cos(q.yaw); return this.seats(q.x, q.z, .85, this).some(o => o !== q.o && Math.abs(wrapPi(o.seat.yaw - q.yaw)) < .1 && ((o.x - q.x) * c - (o.z - q.z) * n) * s > .3); }, ok = w => !w.only && (!w.arm || free(w.arm)) && (!w.ahead || q.long), now = W[q.a]; if (now.arm && (q.look = (q.look || 0) + 1) % 30 === 0 && !free(now.arm)) { q.b = 0; q.u = 0; return; } if (q.time < q.next) return; q.next = q.time + 9 + Math.random() * 11; const L = W.map((w, i) => i).filter(i => i !== q.a && i !== q.was && ok(W[i])); if (!L.length) return; q.was = q.a; q.b = L[Math.random() * L.length | 0]; q.u = 0;
  }
  /** Where they stand, or would if they got up, as [x, z, yaw, y]. */
  stands() { const q = this.sat; if (!q || q.k === 'go') return [this.x, this.z, this.yaw, this.y]; const n = Math.sin(q.yaw), c = Math.cos(q.yaw), [u, v] = q.kind === 'chair' ? [.62, .14] : [0, q.kind === 'ground' ? 0 : q.kind === 'scope' ? SEATS.scope.stand : .78]; return [q.x + c * u + n * v, q.z - n * u + c * v, q.yaw, q.y]; }

  // ---- moving
  /** Feet on the ground: one step after the other, at the pace the drawing uses. */
  _feet(l) { const v = this.v, run = this.act === 'run' ? Math.max(S1(1.6, 2.7, v), .35) : S1(2.1, 2.9, v), n = Math.floor(this.ph * 2); this.ph += l / (2 * clamp(.44 + lerp(.215, .27, run) * v, .2, 1.75)); if (Math.floor(this.ph * 2) !== n) this.onStep?.(v); }
  /** want: { x, z } which way to go in the world, up to 1 long; run; jump; face: the heading of the walker's own eyes, when looking through them. */
  update(dt, want) {
    if (dt <= 0) return; this.t += dt; const g = this.floor(this.x, this.z, O); this.surface = g.surface; this.road = g.road && Math.abs(g.u) < g.road.hw ? g.road : null; this.wet = Math.max(0, this.deep(this.x, this.z, g.y)); this.land = Math.max(0, this.land - dt); if (this.seq) { this._step(dt, want); return; } if (this.sat) { this._danger(); if (this.lh <= 0) { this._sitting(dt, want); return; } this._up(); } const B = this.spare; if (B && hypot2(B.x - this.x, B.z - this.z) > 1.4) this.spare = null; this.low *= Math.exp(-dt * 9); if (this.lh <= 0) this._danger(); if (this.lh > 0) { this._leap(dt); return; }
    const m = Math.min(1, hypot2(want.x, want.z)), on = m > .08, eyes = want.face !== undefined, dir = on ? Math.atan2(want.x, want.z) : this.yaw, off = wrapPi(dir - this.yaw); let top = !on ? 0 : Math.min(this.cap || 99, want.run ? RUN * (this.zip || 1) * Math.max(.6, m) : lerp(.75, PACE, smooth(.1, .95, m))); top *= (1 - .55 * smooth(.15, WADE, this.wet)) * clamp(1 - Math.max(0, this.slope) * .75, .45, 1) * (this.slope < -.45 ? .8 : 1);
    if (on) { const T = (eyes ? 16 : TURN * (this.air ? .35 : this.v > 3.5 ? .75 : 1)) * dt; this.yaw += clamp(off, -T, T); if (!eyes) top *= Math.max(0, Math.cos(clamp(off, -1.5, 1.5))) ** .7; } else if (eyes) { const a = wrapPi(want.face - this.yaw); if (Math.abs(a) > .8 || this.turning) { this.yaw += clamp(a, -6 * dt, 6 * dt); this.turning = Math.abs(a) > .08; } }
    this.v = this.air ? lerp(this.v, top, Math.min(1, dt * 1.2)) : this.v + clamp(top - this.v, -(top < .1 ? 16 : 12) * dt, 11 * dt);
    if (want.jump && !this.air && !this.cap && this.wet < .5 && this.land < .05) this._hop();
    const a = eyes && on ? dir : this.yaw, x0 = this.x, z0 = this.z, bump = this._go(Math.sin(a), Math.cos(a), this.v * dt, dt), moved = hypot2(this.x - x0, this.z - z0); this.vx = (this.x - x0) / dt; this.vz = (this.z - z0) / dt; if (!this.air) { const l = Math.min(moved, this.v * dt * 1.05); this.d += l; this._feet(l); } if (on && !this.air && moved < this.v * dt * .35) this.v = Math.max(.6, this.v - 22 * dt); // walking into something
    // up and down
    const f = this.floor(this.x, this.z, O).y; if (this.air) { this.vy -= G * dt; this.y += this.vy * dt; if (this.y <= f && (this.vy < 0 || f - this.y > .1)) { this.y = f; this.air = false; this.land = this.vy < -5.4 ? .30 : .14; if (this.vy < -7) this.v *= .4; this.onLand?.(-this.vy); this.vy = 0; } } else if (this.y - f > .42) { this.air = true; this.vy = 0; } else this.y = Math.abs(f - this.y) < .004 ? f : Math.max(f - .14, lerp(this.y, f, 1 - Math.exp(-dt * (f > this.y ? 18 : 24))));
    // a low barrier is climbed when somebody keeps walking into it
    if (bump === 2 && on && !this.air && Math.abs(off) < .9) { if ((this.push += dt) > .32) { this.push = 0; if (this._over(Math.sin(dir), Math.cos(dir))) { this._hop(Math.sqrt(2 * G * clamp(this.bar - .15 - this.y, .6, 1.8))); this.v = Math.max(this.v, 3.1); } } } else this.push = Math.max(0, this.push - dt * 2);
    this._act(this.air ? (this.act === 'jump' || Math.abs(this.vy) > 2.2 ? 'jump' : this.act) : this.land > .05 ? 'jump' : this.v > 2.6 ? 'run' : this.v > .1 && (on || this.v > .4) ? 'walk' : 'stand');
  }
  _hop(v = HOP + clamp(this.slope, 0, 1) * this.v) { this.vy = v; this.air = true; this.act = 'jump'; this.t = 0; this.onJump?.(); }
  /** Is there somewhere to come down on the far side of a barrier? */
  _over(nx, nz) { for (const d of [.95, 1.3]) { const x = this.x + nx * d, z = this.z + nz * d, g = this.floor(x, z, O2).y; if (g < this.y - DROP || g > this.y + .7 || this.deep(x, z, g) > WADE || this.w.barred(x, z, BODY, g)) return false; } return true; }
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
    if (this.w.barred(this.x, this.z, BODY, y0) && !this.w.barred(x0, z0, BODY, y0)) return false; const g = this.floor(this.x, this.z, O2), gy = g.y, rd = !!g.road; if (gy - y0 > STEP || y0 - gy > DROP) return false; const was = this.floor(x0, z0, O2).y; if (gy <= was && this.deep(this.x, this.z, gy) > WADE) return false;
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

/** Where somebody at a door looks: at the hand on the handle, and ahead once they are on their way in. Turned from their body, and up. */
function glimpse(p, q) {
  const o = RIG_.hand + (q.side > 0 ? 0 : 9), g = p.rig, s = Math.sin(p.yaw), c = Math.cos(p.yaw), dx = g[o] - c * p.ex + s * p.ez, dz = g[o + 2] - s * p.ex - c * p.ez, dy = g[o + 1] - 1.65 + p.low, u = clamp(q.t / q.film.T, 0, 1), k = g[o + 3] * lerp(.85, .22, S1(q.film.free * .8, q.film.free * 1.3, q.t)); return [clamp(Math.atan2(dx, dz), -1.2, 1.2) * k, lerp(lerp(-.40, -.14, S1(.35, .9, u)), clamp(Math.atan2(dy, hypot2(dx, dz)), -1.05, .3) - .06, k)];
}
export const VIEWS = ['near', 'far', 'eyes'];
/** Over the shoulder, further back, or through the walker's own eyes. Writes the same numbers as ChaseCam. */
export class FootCam {
  constructor() { this.mode = 0; this.yaw = 0; this.pitch = -.14; this.len = 0; this.first = true; this.idle = 9; this.y = 0; this.bob = 0; this.mix = 0; this.time = 1; this.from = null; this.back = 0; this.lift = 0; this.side = 1; this.at = [0, 0]; this.door = 0; this.wide = 0; this.sink = 0; this.over = 0; this.seat = null; }
  get eyes() { return VIEWS[this.mode] === 'eyes'; }
  next() { this.mode = (this.mode + 1) % VIEWS.length; }
  /** Start behind somebody. from: the numbers of the picture to glide away from, over s seconds. */
  start(yaw, from = null, s = .7) { this.yaw = yaw; this.pitch = -.14; this.first = true; this.idle = 9; this.back = 0; this.lift = 0; this.glide(from, s); }
  glide(from, s = .7) { this.from = from && { ...from, up: [...(from.up || [0, 1, 0])] }; this.mix = from ? 1 : 0; this.time = s; }
  /** Turn by hand, in radians: to the left, and up. */
  turn(dy, dp) { if (!dy && !dp) return; this.yaw = wrapPi(this.yaw + dy); this.pitch = clamp(this.pitch + dp, -1.15, .9); this.idle = 0; }
  /** What the person wants, seen from behind this camera. Goes to Walker.update. */
  want(I, out = {}) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw), mx = I.mx || 0, my = I.my || 0; out.x = s * my - c * mx; out.z = c * my + s * mx; out.run = !!I.run; out.jump = !!I.hit?.jump; out.face = this.eyes ? this.yaw : undefined; return out; }
  /** p: the walker. I: input. cars: vehicles in the way of the picture. hold: the mouse is in charge, do not drift. */
  update(dt, p, I, world, aspect, out, { cars = [], hold = false } = {}) {
    const wide = aspect > 2.2, tall = aspect < 1.1, eyes = this.eyes, q = I.lx || 0, lx = clamp(q * Math.abs(q) * 1.3 + (I.glance || 0), -1.3, 1.3), ly = I.ly || 0; if (I.turn) this.turn(I.turn[0], I.turn[1]); this.turn(-lx * 2.4 * dt, -ly * 1.6 * dt); this.idle += dt; this.back = damp(this.back, I.look ? 1 : 0, 12, dt);
    // left alone it drifts back behind the walker; somebody walking straight at it does not turn it
    if (!eyes && !hold && this.idle > 1.1 && p.v > .5 && p.lh <= 0 && !p.seq && !p.sat) { const d = wrapPi(p.yaw - this.yaw), k = smooth(1.1, 2.0, this.idle) * smooth(.5, 2, p.v) * (p.v > 3 ? 1.35 : 1); this.yaw = wrapPi(this.yaw + Math.sin(d) * (.4 + 1.6 * Math.max(0, Math.cos(d))) * k * dt * 1.25); this.pitch = damp(this.pitch, clamp(-.14 + p.slope * .28, -.5, .2), .9 * k, dt); }
    // at a door the picture is taken from behind and a little further away, so that it shows who opens it; through their own eyes it turns with the head
    const F = p.seq?.cam; if (F) { this.at = F.at; this.wide = F.tall ? 2.5 : .95; const k = smooth(.25, .9, this.idle); if (!eyes) { this.yaw = wrapPi(this.yaw + wrapPi(F.turn - this.yaw) * (1 - Math.exp(-2.6 * k * dt))); this.pitch = damp(this.pitch, F.tall ? -.06 : -.17, 1.6 * k, dt); } else { const q = p.seq; if (this.first) { this.yaw = p.yaw; this.pitch = -.1; } const L = p.act === 'rig' ? glimpse(p, q) : [0, -.2]; this.yaw = wrapPi(this.yaw + wrapPi(p.yaw + L[0] - this.yaw) * (1 - Math.exp(-7 * k * dt))); this.pitch = damp(this.pitch, L[1], 5 * k, dt); } } this.door = this.first ? +!!F : damp(this.door, F ? 1 : 0, F ? 4.5 : 3, dt);
    // somebody sitting looks around, but not through the back of their own head
    if (p.sat && eyes) { const a = wrapPi(this.yaw - p.yaw), k = smooth(.25, .9, this.idle); if (p.sat.k !== 'rest') { this.yaw = wrapPi(p.yaw + a * Math.exp(-6 * k * dt)); this.pitch = damp(this.pitch, -.24, 3 * k, dt); } else if (Math.abs(a) > 1.9) this.yaw = wrapPi(p.yaw + Math.sign(a) * (1.9 + (Math.abs(a) - 1.9) * Math.exp(-9 * dt))); } this.sink = damp(this.sink, p.sat ? p.low * .5 : 0, 5, dt);
    const yaw = this.yaw + this.back * Math.PI, sy = Math.sin(yaw), cy = Math.cos(yaw), pt = this.pitch + (eyes ? .1 : 0), cp = Math.cos(pt), sp = Math.sin(pt); if (this.first) { this.y = p.y; this.len = 0; this.first = false; } this.y = damp(this.y, p.y, p.air ? 22 : 13, dt); out.near = eyes ? .12 : .2; out.up = [0, 1, 0]; out.fov = wide ? 44 : tall ? 70 : 57;
    if (eyes) { this.bob = damp(this.bob, p.act === 'walk' || p.act === 'run' ? Math.min(1, p.v / 2) : 0, 8, dt); const z = 1 + ((p.size || 1) - 1) * (1 - .5 * (p.fit || 0)), h = Math.sin(p.ph * Math.PI * 4) * .020 * this.bob; const r = p.act === 'rig' ? 1 : 0; this.eye = this.first ? r : damp(this.eye || 0, r, 10, dt); out.x = p.x + lerp(sy * .13, p.ex, this.eye); out.y = this.y + (1.65 - p.low) * z + h - (p.land > 0 ? .06 : 0); out.z = p.z + lerp(cy * .13, p.ez, this.eye); out.tx = out.x + sy * cp * 10; out.ty = out.y + sp * 10; out.tz = out.z + cy * cp * 10; out.fov += 4; }
    else {
      const far = VIEWS[this.mode] === 'far', D_ = this.door, X0 = lerp(p.x, this.at[0], D_), Z0 = lerp(p.z, this.at[1], D_), L = (far ? 6.2 : 3.35) + (tall ? .5 : 0) + (wide ? .5 : 0) + D_ * this.wide * (far ? .3 : 1), hy = this.y + (far ? 1.62 : 1.52) * (p.size || 1) - .20 * D_ - this.sink, beam = (side, sn = sy, cs = cy) => { const px = X0 - cs * side, pz = Z0 + sn * side; for (let d = .5; d < L; d += .22) if (this._shut(world, px - sn * cp * d, hy - sp * d, pz - cs * cp * d, p, cars)) return Math.max(lerp(.55, .14, this.over), d - .32); return L; };
      const w = (far ? 0 : tall ? .2 : .34) * (1 - D_ * .6); let free = beam(w * this.side); if (w && free < L * .72) { const o = beam(-w * Math.sign(this.want_ ?? 1)); if (o > free + .5) this.want_ = -(this.want_ ?? 1); } this.side = damp(this.side, this.want_ ?? 1, 6, dt); // over the right shoulder, or the left one where something is in the way
      this.len = this.len ? damp(this.len, free, free < this.len ? 26 : 3.2, dt) : free; const D = this.len, tight = 1 - smooth(.7, 1.6, D), W_ = w * this.side * (1 - .6 * this.over), px = X0 - cy * W_, pz = Z0 + sy * W_; let X = px - sy * cp * D, Y = hy - sp * D, Z = pz - cy * cp * D; this.over = damp(this.over, tight > 0 && (!this._shut(world, X, Y + .6, Z, p, cars) || this._shut(world, X, Y, Z, p, cars)) ? tight : 0, 7, dt); Y += .5 * this.over; /* with a wall or a van right behind them, it looks over their head */ const g = world.ground(X, Z, Math.max(Y, p.y) + .3, this._g ||= {}).y, wl = world.waterLevel(X, Z, p.y + .5); if (Y < g + .28) Y = g + .28; if (Y < wl + .25) Y = wl + .25;
      let up = 0; const see = p.y + 1.15, look = !p.seq && !p.sat; for (const e of cars) { const H = e.spec.dims.height, top = e.car.p[1] - e.car.k.h + H; if (H >= 1.95) continue; const d = reach(e, X, Z).d; if (d < .55) up = Math.max(up, (top + lerp(.36, .8, smooth(1.2, 1.7, H)) - Y) * (1 - smooth(.1, .55, d))); if (look && top > see && d < 4) for (let i = 4; i < 20; i++) { const t = i / 20; if (reach(e, lerp(p.x, X, t), lerp(p.z, Z, t)).d < .05) { up = Math.max(up, Math.min(top + 1.55, see + (top + .08 - see) / t) - Y); break; } } } /* the car between them must not hide the walker */ this.lift = damp(this.lift, Math.max(0, up), up > this.lift ? 12 : 4, dt); if (p.sat || this.seat) this._seated(dt, p, world, a => { const s = Math.sin(a), c = Math.cos(a), side = w * this.side, l = beam(side, s, c); if (l > L * .75) for (let i = 1; i < 12; i++) { const t = i / 12, d = l * t; if (this._shut(world, p.x - (s * cp * l + c * side) * t, p.y + .5 + (hy - sp * l - p.y - .5) * t, p.z - (c * cp * l - s * side) * t, p, cars)) return Math.min(.5, d / L); } return l / L; }); Y += this.lift; // over the roof of a car, never through it, and the higher the car, the more it looks down
      out.x = X; out.y = Y; out.z = Z; world.indoors?.(out, p, .3); out.tx = px + sy * cp * 6; out.ty = hy + sp * 6 + .05 - this.lift * .85 - this.over * .5; out.tz = pz + cy * cp * 6; if (p.v > 3.4) out.fov += 3 * smooth(3.4, 6, p.v);
    }
    this.blend(dt, out); return out;
  }
  /** Bushes, low branches, rocks and other people around somebody, which hide them from a camera in there: [x, z, radius], seen from them. */
  _green(w, p) { const P = w.plants, L = []; if (!P) return L; const R = P.species.map(s => ({ bush: 1.2, shrub: .85, juniper: 1.6, spruce: 2, rockA: 1.2, rockB: 1.1, rockC: 1.3 })[s] || .45); for (let i = 0; i < P.n; i++) { const x = P.x[i] - p.x, z = P.z[i] - p.z; if (x < 8 && x > -8 && z < 8 && z > -8 && P.scale[i] > .02) L.push([x, z, R[P.sp[i]] * P.scale[i] + .15]); } for (const o of p.folk?.() || []) { const x = o.x - p.x, z = o.z - p.z; if (o !== p && hypot2(x, z) < 4 && Math.abs(o.y - p.y) < 1.5) L.push([x, z, .40]); } return L; }
  /** Somebody sits down: the picture goes to where nothing is in the way, and once they sit it moves round to their side, to show them and what they look at. Whoever turns it by hand keeps it as it is. free: how far the camera could be away at an angle, from 0 to 1. */
  _seated(dt, p, world, free) {
    const q = p.sat; if (!q || q.k === 'go' || q.kind === 'scope') { this.seat = null; return; } const s = this.seat ||= { k: '', T: 0, t: 0, to: null, hand: false, green: this._green(world, p) }; if (q.k !== s.k) {
      const open = free; free = y => { const n = -Math.sin(y), c = -Math.cos(y); let f = open(y); for (const [x, z, r] of s.green) { const l = VIEWS[this.mode] === 'far' ? 6.2 : 3.4, t = clamp(x * n + z * c, 0, l); if (hypot2(x, z) > r && hypot2(n * t - x, c * t - z) < r) f = Math.min(f, Math.max(.2, (t - r) / l)); } return f; };
      s.k = q.k; s.t = 0; s.to = null; const best = (L, stay = 1e9) => { let b = null, m = stay + (1 - free(this.yaw)) * 12; for (const a of L) { const y = q.yaw + a, c = Math.abs(wrapPi(y - this.yaw)) + (1 - free(y)) * 12; if (c < m) { m = c; b = y; } } return b; };
      if (q.k === 'down' && free(this.yaw) < .95) s.to = best([0, .7, -.7, 1.2, -1.2, 1.7, -1.7, 2.2, -2.2, 2.7, -2.7, Math.PI].slice(q.kind === 'ground' ? 0 : 1)); else if (q.k === 'rest') s.to = best(this.front ? [2.1, -2.1, 2.45, -2.45, 1.75, -1.75, 1.4, -1.4, 1.1, -1.1] : [.8, -.8, 1.15, -1.15, 1.5, -1.5, 1.9, -1.9], this.front ? 1e9 : 4); /* at a meal one wants to see the face */ /* unless it is better where it is */
    }
    s.t += dt; s.T += dt; if (this.idle < s.T) s.hand = true; if (s.hand || s.to == null) return; const k = s.k === 'rest' ? 1.5 * smooth(.5, 2.2, s.t) : 4 * smooth(0, .3, s.t); this.yaw = wrapPi(this.yaw + wrapPi(s.to - this.yaw) * (1 - Math.exp(-k * dt))); this.pitch = damp(this.pitch, -.17, k, dt);
  }
  /** Glide from the picture before to this one. */
  blend(dt, out) {
    if (this.mix <= 0) return; this.mix = Math.max(0, this.mix - dt / this.time); const F = this.from, k = smooth(0, 1, this.mix); if (!F || k <= 0) return; const dir = v => { const x = v.tx - v.x, y = v.ty - v.y, z = v.tz - v.z, l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; }, A = dir(out), B = dir(F); for (const n of ['x', 'y', 'z', 'fov', 'near']) out[n] = lerp(out[n], F[n], k); const D = A.map((v, i) => lerp(v, B[i], k)); out.tx = out.x + D[0] * 10; out.ty = out.y + D[1] * 10; out.tz = out.z + D[2] * 10; const u = out.up || [0, 1, 0]; out.up = u.map((v, i) => lerp(v, F.up[i], k));
  }
  /** Inside a building, a hill, the observatory or a tall vehicle? */
  _shut(w, x, y, z, p, cars) {
    if (w.movers) for (const B of w.movers) { if (y > B.y + B.h + .15 || y < B.y) continue; const dx = x - B.x, dz = z - B.z; if (Math.abs(dx * B.c - dz * B.s) < B.hx + .22 && Math.abs(dx * B.s + dz * B.c) < B.hz + .22) return true; }
    for (const id of cells(w.boxCells, x, z, 32, .25)) { const B = w.boxes[id]; if (y > B.y + B.h + .15 || y < B.y || B.hx + B.hz < .9) continue; const dx = x - B.x, dz = z - B.z; if (Math.abs(dx * B.c - dz * B.s) < B.hx + .22 && Math.abs(dx * B.s + dz * B.c) < B.hz + .22) return true; }
    for (const e of cars) { const H = e.spec.dims.height; if ((H >= 1.95 || p.sat) && y < e.car.p[1] - e.car.k.h + H + .2 && reach(e, x, z).d < .2) return true; const t = e.trailer; if (t && Math.abs(x - t.p[0]) < 9 && Math.abs(z - t.p[2]) < 9 && reach({ car: t }, x, z).d < .2 && y < t.p[1] - t.k.h + 4) return true; }
    return !!w.topAt(x, z)?.hides(x, y, z) || !!w.woods?.shut(x, y, z) || !!w.tunnels?.shut(x, y, z, p.y) || w.terrain(x, z) > y - .15 && w.ground(x, z, Math.max(y, p.y) + .3, this._h ||= {}).y > y - .15;
  }
}
