// The Night Shift, the plan: where on the big car park everything stands. A gate at either end of the lane through the middle; west of it two rows of cars face each other across a
// stage with a dance floor, a turntable for the car of the night and two bays for whoever wants to show their own; east of it the bikes and a ring of tyres for doughnuts.
// Gates, stage, turntable and ring are always there; people and show cars only come at night (src/game/meet.js). Pure data and maths.
import { HOURS } from '../data/meet.js';
import { CARS } from '../data/cars.js';
import { hypot2, hash2 } from '../core/math.js';

const CAR = id => CARS.find(c => c.id === id), PI = Math.PI;
/** Half the size of a show bay: along the car, across it. */
export const BAY = { l: 3.5, w: 2.35 };
export const RING = { r: 13.5, drive: 8.2 }, TABLE = { r: 4.7, h: .34 }, STAGE = { d: 3.4, w: 8, floor: .95, roof: 6.2 }, GATE = { hw: 5.9, h: 6.4 };

export class Meet {
  /** b: the block of the car park, from src/world/city.js. */
  constructor(world, b) {
    const w = this.w = world, y = (x, z) => w.ground(x, z, 1e9, {}).y; this.b = b; const cx = this.cx = (b.x0 + b.x1) / 2, cz = this.cz = (b.z0 + b.z1) / 2; this.x = cx; this.z = cz; this.y = y(cx, cz);
    this.stage = { x: b.x0 + 5.2, z: cz, yaw: PI / 2 }; this.stage.y = y(this.stage.x, cz + STAGE.w) + STAGE.floor + (y(this.stage.x, cz - STAGE.w) - y(this.stage.x, cz + STAGE.w)); /* level, so its lower end is higher above the slope */
    this.table = { x: cx - 27, z: cz }; this.table.y = y(this.table.x, cz) + .30; this.ring = { ...RING, x: cx + 39.5, z: cz + 7.5 }; this.ring.y = y(this.ring.x, this.ring.z);
    this.gates = [{ x: cx, z: b.z1 - 1.2, yaw: 0 }, { x: cx, z: b.z0 + 1.2, yaw: PI }]; for (const g of this.gates) g.y = y(g.x, g.z);
    /* the bays: their mouths open on the lane */ this.bays = [-6.2, 6.2].map((d, i) => ({ i, x: cx - 8.9, z: cz + d, yaw: -PI / 2, y: y(cx - 8.9, cz + d) }));
    /* their screens hang from a portal at the far end, three lamps stand round the turntable */ this.portal = { x: cx - 8.9 - BAY.l - 1.45, z: cz, hw: 9.4, h: 6.9 /* a lorry fits below, on the uphill side as well */ }; this.portal.y = y(this.portal.x, cz + 9.4); this.poles = [.52, Math.PI, -.52].map(a => { const x = this.table.x + Math.sin(a + PI / 2) * 6.4, z = cz + Math.cos(a + PI / 2) * 6.4; return { x, z, a, y: y(x, z), h: 4.6 }; }); /* and four round the ring */ this.floods = [.25, .75, 1.25, 1.75].map(k => { const a = k * PI, r = RING.r + 3.4, x = this.ring.x + Math.sin(a) * r, z = this.ring.z + Math.cos(a) * r; return { x, z, a, y: y(x, z), h: 7.2 }; });
    this.places = this._places(); this._solid();
  }
  /** A place counted from the middle, and a heading there: like the squares on the summits. */
  at(a, b) { return [this.cx + a, this.cz + b]; }
  yaw(v) { return v; }
  /** Is this place on the car park, or within m metres of it? */
  on(x, z, m = 0) { const b = this.b; return x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m; }
  /** Do they meet at this hour? */
  static open(h) { return h >= HOURS[0] || h < HOURS[1]; }
  /** The bay a car at x, z stands in, or null. */
  bay(x, z) { return this.bays.find(q => Math.abs(x - q.x) < BAY.l - .9 && Math.abs(z - q.z) < BAY.w - .7) || null; }
  /** Everywhere somebody could park: { x, z, y, yaw }. The turntable, two rows of eleven, and five places for bikes. */
  _places() { const { cx, cz } = this, L = [{ x: this.table.x, z: this.table.z, y: this.table.y, yaw: .6, table: true }], y = (x, z) => this.w.ground(x, z, 1e9, {}).y; for (const t of [0, 1]) for (let k = 0; k < 11; k++) { const x = cx - 55.5 + 4.6 * k, z = cz + (t ? 14.2 : -14.2); L.push({ x, z, y: y(x, z), yaw: (t ? PI : 0) + (hash2(t * 11 + k, 5) - .5) * .10 }); } for (let m = 0; m < 5; m++) { const x = cx + 14.6, z = cz - 9 + 3.1 * m; L.push({ x, z, y: y(x, z), yaw: -PI / 2 - .5, bike: true }); } return L; }
  /** Who stands where on night n: { spots: [{ i, e, spec, x, z, y, yaw, place }], people }. crew: from src/game/lineup.js. The first one is the car of the night and gets the turntable; somebody is always late, so a few places stay free. */
  plan(crew, n = 0) {
    const row = this.places.filter(p => !p.table && !p.bike), rest = this.places.filter(p => p.bike), late = row.map((p, k) => [hash2(k, n, 41), p]).sort((a, b) => a[0] - b[0]).slice(0, Math.max(0, row.length - crew.filter((e, i) => i && CAR(e.id).kind !== 'bike').length)).map(q => q[1]), free = row.filter(p => !late.includes(p)); let a = 0, b = 0; const step = [7, 5, 8, 11, 10][n % 5];
    const spots = crew.map((e, i) => { const S = CAR(e.id), p = !i ? this.places[0] : S.kind === 'bike' ? rest[b++] : free[(a++ * step + n) % free.length]; return { i, e, spec: S, x: p.x, z: p.z, y: p.y, yaw: p.yaw, table: !!p.table, place: p }; }); return { spots, people: this._people(spots, n) };
  }
  /** Who stands where: { x, z, yaw, do, role, seed, at: what they look at, i: which car, bay }. */
  _people(spots, n) {
    const { cx, cz, stage: S, table: T, ring: R } = this, L = [], add = (x, z, tx, tz, o) => L.push({ x, z, yaw: Math.atan2(tx - x, tz - z), at: [tx, tz], seed: 4100 + L.length * 7 + n % 97 * 1013, role: ['walker', 'tourist', 'walker', 'office', 'walker', 'tourist', 'walker', 'worker', 'walker', 'walker', 'tourist'][L.length % 11], ...o }); const r = (i, k) => hash2(i * 13 + 7, k * 5 + 3, n);
    for (const q of spots) { const D = q.spec.dims, s = Math.sin(q.yaw), c = Math.cos(q.yaw), P = (u, f) => [q.x + c * u + s * f, q.z - s * u + c * f]; if (q.table) continue; const side = r(q.i, 1) < .5 ? -1 : 1, [x, z] = P(side * (D.width / 2 + .62), D.length * .24), [tx, tz] = P(side * 4, D.length / 2 + 5); add(x, z, tx, tz, { do: 'own', i: q.i, seed: q.e.seed, role: q.e.old ? 'old' : 'walker' });
      const n = q.spec.kind === 'bike' ? +(r(q.i, 2) < .5) : 1 + Math.floor(r(q.i, 2) * 2.2); for (let k = 0; k < n; k++) { const u = (k - (n - 1) / 2) * 1.05 + (r(q.i, 3 + k) - .5) * .5, [a, b] = P(u, D.length / 2 + 1.5 + r(q.i, 7 + k) * 1.3), [p, d] = P(u * .3, 0); add(a, b, p, d, { do: 'look', i: q.i }); } }
    /* the dance floor */ for (let k = 0; k < 20; k++) { const a = k % 4, b = k >> 2; add(S.x + 6.6 + a * 1.95 + (b % 2) * .8 + (r(k, 20) - .5) * .8, S.z - 5.0 + b * 2.4 + (r(k, 21) - .5) * 1.1, S.x + 2, S.z + (r(k, 22) - .5) * 4, { do: 'dance' }); } add(S.x - .26, S.z, S.x + 10, S.z, { do: 'dj', role: 'walker', seed: 4007, y: S.y + .34 }); /* on a step, so that he is seen from the floor */
    /* round the turntable, the ring and the bays */ for (let k = 0; k < 9; k++) { const a = k / 9 * 2 * PI + .3 + (r(k, 30) - .5) * .4, d = T.r_ || TABLE.r + 1.5 + r(k, 31) * .8; add(T.x + Math.sin(a) * d, T.z + Math.cos(a) * d, T.x, T.z, { do: 'look', i: 0 }); } for (let k = 0; k < 15; k++) { const a = PI + (k - 7) * .27 + (r(k, 40) - .5) * .12, d = RING.r + 1.35 + r(k, 41) * .7; add(R.x + Math.sin(a + PI / 2) * d, R.z + Math.cos(a + PI / 2) * d, R.x, R.z, { do: 'ring' }); }
    for (const q of this.bays) for (const [f, u] of [[-2.6, 3.7], [-.4, 3.9], [1.9, 3.7], [4.9, 1.7], [5.2, -.6], [-1.5, -3.8], [.9, -3.9]]) { const s = Math.sin(q.yaw), c = Math.cos(q.yaw); add(q.x + c * u + s * f, q.z - s * u + c * f, q.x, q.z, { do: 'bay', bay: q.i }); }
    /* and somebody at the gate who waves everybody in */ add(cx - GATE.hw - 1.0, this.gates[0].z - 2.4, cx, this.gates[0].z + 9, { do: 'gate', role: 'worker' });
    /* nobody stands inside a lamp post or on somebody's feet */ for (const p of L) for (const o of [...this.poles, ...this.floods]) if (hypot2(p.x - o.x, p.z - o.z) < .55) { const k = Math.atan2(p.x - p.at[0], p.z - p.at[1]) + .14, d = hypot2(p.x - p.at[0], p.z - p.at[1]); p.x = p.at[0] + Math.sin(k) * d; p.z = p.at[1] + Math.cos(k) * d; } const S_ = this.solids ||= this.w.boxes.filter(b => this.on(b.x, b.z, 4) && b.y > -100 && b.kind !== 'car'), in_ = (p, b) => { const dx = p.x - b.x, dz = p.z - b.z; return Math.abs(dx * b.c - dz * b.s) < b.hx + .3 && Math.abs(dx * b.s + dz * b.c) < b.hz + .3; }; return L.filter((p, i) => p.do !== 'look' || !S_.some(b => in_(p, b)) && !L.some((q, j) => j !== i && (q.do !== 'look' || j < i) && hypot2(p.x - q.x, p.z - q.z) < .62));
  }
  _solid() {
    const w = this.w, box = (x, z, yaw, hx, hz, y, h, kind = 'metal') => w.addBox({ x, z, yaw, hx, hz, y, h, kind }), S = this.stage, R = this.ring, T = this.table; box(S.x, S.z, 0, STAGE.d, STAGE.w, S.y - 4, 4, 'wood'); for (const s of [-1, 1]) { box(S.x + STAGE.d - .3, S.z + s * (STAGE.w - .3), 0, .22, .22, S.y - 2, 8); box(S.x + STAGE.d + .1, S.z + s * (STAGE.w - 1.6), 0, .75, 1.1, S.y - 2, 4.6); }
    for (const g of this.gates) for (const s of [-1, 1]) box(g.x + s * GATE.hw, g.z, 0, .28, .28, g.y - 1, 7); for (const s of [-1, 0, 1]) box(this.portal.x, this.portal.z + s * this.portal.hw, 0, .2, .2, this.portal.y - 1, 8); for (const p of [...this.poles, ...this.floods]) box(p.x, p.z, 0, .1, .1, p.y - .5, 6); for (const q of [0, PI / 4]) box(T.x, T.z, q, TABLE.r * .92, TABLE.r * .38, T.y - 1, 1), box(T.x, T.z, q + PI / 2, TABLE.r * .92, TABLE.r * .38, T.y - 1, 1); this.tyres = []; const n = 28; for (let i = 0; i < n; i++) { const a = (i + .5) / n * 2 * PI, x = R.x + Math.sin(a) * RING.r, z = R.z + Math.cos(a) * RING.r, y = w.ground(x, z, 1e9, {}).y; this.tyres.push({ x, y, z, a }); box(x, z, a, RING.r * PI / n + .05, .36, y - .5, 1.35, 'tyre'); }
  }
  /** What keeps the rain off, see roofs.js. */
  get roofs() { const S = this.stage; return [[S.x, S.z, 0, STAGE.w + .4, STAGE.d + .5, S.y - .5, S.y + STAGE.roof + 1]]; }
  /** How far it is to the edge of the car park. */
  far(x, z) { const b = this.b; return hypot2(Math.max(b.x0 - x, x - b.x1, 0), Math.max(b.z0 - z, z - b.z1, 0)); }
}
