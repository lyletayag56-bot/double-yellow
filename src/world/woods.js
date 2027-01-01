// Tall Pines, the wooded land in the north, and what people have built there: the way round Lost Hat Falls, the cabin by Loon Lake, Camp Marshmallow, the fire
// lookout on the ridge, the covered bridge, the old tree with a road through it, and the hanging bridge over the strait.
// Pure data and maths: floors, colliders, roofs, seats, lamps, people. src/render/woods.js and src/render/falls.js draw what is planned here.
import { clamp, lerp, smooth, hypot2, hash2 } from '../core/math.js';

const PI = Math.PI, key = (x, z) => Math.floor(x / 16) * 4096 + Math.floor(z / 16);
/** A frame of its own for each place: u to the left of somebody who looks along f, both level; y: the height of its floor. */
export const frame = (x, z, yaw, y) => { const C = Math.cos(yaw), S = Math.sin(yaw); return { x, z, yaw, y, C, S, at: (u, f) => [x + u * C + f * S, z - u * S + f * C], local: (X, Z) => { const a = X - x, b = Z - z; return [a * C - b * S, a * S + b * C]; } }; };

/** The falls: middle of the pool, height of its water, how wide it is; the lip of the cliff: how far from the middle, how high the brook is up there, half its width, how fast it leaves. */
export const FALLS = { x: 2538, z: -2712, pool: 54, r: 27, lip: 35.4, top: 112, half: 6.8, v: 3.1 };
/** The hanging bridge: the stations of its two towers, how high they are above the road, how far the cables hang apart, how low they come. */
export const STRAIT = { road: 'Strait Road', a: 214, b: 304, i0: 184, i1: 334, h: 46, side: 10.2, low: 2.6 };
export const CABIN = { w: 10.4, d: 7.6, wall: .28, h: 2.75, ridge: 5.35, porch: 3.0, floor: .5, door: [1.0, 2.15, 2.12], hearth: -3.7 };
export const TOWER = { h: 12, hw: 3, room: 1.85, rise: 3, run: 2.6, lanes: [-5.15, -4.0] };
export const GIANT = { road: 'Big Tree Trail', x: 2145.5, z: -2251, r: 8.6, hw: 4.5, h: 6.6, top: 41 };
export const COVERED = { road: 'Lost Hat Trail', a: 199, b: 210, hw: 7.35, eaves: 5.6, ridge: 9.4 };

/** The cliff round the pool, and the land that hangs over the path behind the water. Bearings run from north, to the lip, over east. */
class Falls {
  constructor(W) {
    const w = W.w, F = FALLS, T = (a, r) => w.terrain(F.x + Math.sin(a) * r, F.z - Math.cos(a) * r); this.w = w; this.step = 2 * PI / 180; this.a0 = -110 * PI / 180; this.n = 111; this.foot = []; this.back = []; this.land = [];
    for (let i = 0; i < this.n; i++) { const a = this.a0 + i * this.step; let r = 30, m = 0; while (r < 96 && T(a, r) < F.pool + 5) r += .5; this.foot.push(r); for (let q = r; q < r + 26; q += 1) m = Math.max(m, T(a, q)); let b = r; while (b < r + 26 && T(a, b) < m - 1.6) b += .5; this.back.push(b); this.land.push(T(a, b + 3)); }
    // single notches in the rock would tear the face apart
    for (const L of [this.foot, this.back, this.land]) for (let k = 0; k < 2; k++) { const q = L.slice(); for (let i = 1; i < L.length - 1; i++) L[i] = (q[i - 1] + 2 * q[i] + q[i + 1]) / 4; }
  }
  /** One of the three lists at a bearing. */
  of(L, a) { const f = clamp((a - this.a0) / this.step, 0, this.n - 1.001), i = f | 0; return lerp(L[i], L[i + 1], f - i); }
  /** 1 where the cliff hangs over, 0 where it goes straight up. */
  over(a) { return 1 - smooth(.54, .77, Math.abs(a)); }
  /** How far from the middle its upper edge is. */
  edge(a) { return lerp(this.of(this.back, a) + .3, FALLS.lip, this.over(a)); }
  polar(x, z) { const dx = x - FALLS.x, dz = FALLS.z - z; return [Math.atan2(dx, dz), hypot2(dx, dz)]; }
  /** The height of the land that hangs over; NaN beside it. */
  top(x, z) {
    if (x < 2505 || x > 2572 || z > -2738 || z < -2768) return NaN; const [a, r] = this.polar(x, z), k = this.over(a); if (k < .02) return NaN; const e = this.edge(a), b = this.of(this.back, a) + 2.2; if (r < e || r > b) return NaN;
    const y = lerp(FALLS.top + 1.15 + .35 * Math.sin(a * 9), this.of(this.land, a), smooth(e, b, r)), c = 1 - smooth(FALLS.half - .4, FALLS.half + 2.2, Math.abs(x - 2538.4) + Math.sin(z * .9) * .5 + Math.sin(z * .37 + x * .2) * .7); return lerp(y, FALLS.top - .55, c);
  }
  /** Nobody on foot steps over the edge up there; where the platform is, the railing takes care of that. */
  off(x, z, r, y) { if (y < 100 || x < 2500 || x > 2576 || z > -2736 || z < -2766) return false; if (Math.abs(x - 2525.4) < 3.1 && z > -2751.4) return false; const [a, q] = this.polar(x, z); return this.over(a) > .02 && q < this.edge(a) + r + .3; }
}

export class Woods {
  constructor(world) {
    this.w = world; this.cells = new Map(); this.roofs = []; this.sites = []; const w = world, T = (x, z) => w.terrain(x, z); this.falls = new Falls(this);
    // the falls: a platform on the lip, and one at the pool
    { const y = FALLS.top + 1.6; this.lip = frame(2525.4, -2745.8, 0, y); this.deck(this.lip, -3, 3, -5.4, 2.6, 0); this.deck(this.lip, -1.5, 1.5, -7.6, -5.4, -.55, 0); const p = this.view = frame(2568.4, -2689.5, -2.60, T(2568.4, -2689.5) + .42); this.deck(p, -3.7, 3.7, -2.4, 2.6, 0); this.deck(p, -5.2, -3.7, -2.3, -.3, -.45, 0, 'u'); this.roofs.push([FALLS.x, FALLS.z - 42.5, PI / 2, 17, 8.6, FALLS.pool - 4, FALLS.pool + 18]); }
    // the cabin, its porch and the jetty in front of it
    { const F = this.cabin = frame(2926.4, -2350.2, -1.152, T(2933, -2353) + CABIN.floor), K = CABIN, w2 = K.w / 2; this.deck(F, -w2, w2, -K.d, K.porch, 0); this.deck(F, K.door[0] - 1.1, K.door[0] + 1.1, K.porch, K.porch + 1.5, 0, -K.floor); this.roofs.push([...F.at(0, (K.porch + .5 - K.d) / 2), F.yaw, (K.d + K.porch + 1) / 2, w2 + .5, F.y - 1, F.y + K.ridge]); }
    { const J = this.jetty = frame(2901.6, -2338.4, -1.152, 36.62); this.deck(J, -1.1, 1.1, -5.2, 0, T(...J.at(0, -5.2)) - J.y + .02, 0); this.deck(J, -1.1, 1.1, 0, 19.4, 0); this.deck(J, -3.1, 3.1, 19.4, 23.6, 0); }
    // the camp
    { const F = this.camp = frame(2506, -2128, 0, T(2506, -2128)); const J = this.swim = frame(2551.5, -2131, PI / 2, 36.6); this.deck(J, -1.1, 1.1, -4.4, 0, T(...J.at(0, -4.4)) - J.y + .02, 0); this.deck(J, -1.1, 1.1, 0, 15, 0); this.deck(J, -2.6, 2.6, 15, 18.6, 0); const H = this.office = frame(2473.4, -2128.4, PI / 2, T(2473, -2128.4) + .18); this.deck(H, -2.3, 2.3, -3.4, 1.7, 0); this.roofs.push([...H.at(0, -.7), H.yaw, 2.8, 2.7, H.y - 1, H.y + 3.4]); F; }
    // the lookout: four flights of stairs beside it, a room on top with a gallery round it
    { const F = this.tower = frame(2481, -3257.4, 0, T(2481, -3257.4)), t = TOWER, [p, q] = t.lanes, a = t.run, b = a + 1.25; for (const [k, lane, dir] of [[0, p, 1], [1, q, -1], [2, p, 1], [3, q, -1]]) { const y0 = k * t.rise, y1 = y0 + t.rise; this.deck(F, -a, a, lane - .56, lane + .56, dir > 0 ? y0 : y1, dir > 0 ? y1 : y0, 'u'); if (k < 3) this.deck(F, dir > 0 ? a : -b, dir > 0 ? b : -a, p - .56, q + .56, y1); } this.deck(F, -b, -a, p - .56, -t.hw, t.h); this.deck(F, -b, -t.hw, -t.hw, -1.6, t.h); this.deck(F, -t.hw, t.hw, -t.hw, t.hw, t.h); this.roofs.push([F.x, F.z, 0, 2.7, 2.7, F.y + t.h - .4, F.y + t.h + 3.4], [F.x, F.z, 0, t.hw, t.hw, F.y - 1, F.y + t.h - .6]); }
    // the covered bridge
    { const r = w.byName[COVERED.road], a = COVERED.a, b = COVERED.b, x = (r.x[a] + r.x[b]) / 2, z = (r.z[a] + r.z[b]) / 2, yaw = Math.atan2(r.x[b] - r.x[a], r.z[b] - r.z[a]); this.covered = { ...frame(x, z, yaw, (r.y[a] + r.y[b]) / 2), l: hypot2(r.x[b] - r.x[a], r.z[b] - r.z[a]) / 2, fall: (r.y[b] - r.y[a]) / 2 }; this.roofs.push([x, z, yaw, this.covered.l + .8, COVERED.hw + .8, this.covered.y - 12, this.covered.y + COVERED.ridge, true]); }
    // the old giant: the trail runs through its foot
    { const r = w.byName[GIANT.road]; let i = 0, m = 1e9; for (let k = 0; k < r.n; k++) { const d = hypot2(r.x[k] - GIANT.x, r.z[k] - GIANT.z); if (d < m) { m = d; i = k; } } this.giant = { ...frame(r.x[i], r.z[i], Math.atan2(r.tx[i], r.tz[i]), r.y[i]), i, r }; for (let k = -9; k <= 9; k++) { const q = lerp(GIANT.hw - .5, r.hw, smooth(2, 9, Math.abs(k))); r.wl[i + k] = r.wr[i + k] = q; } const g = this.giant; this.roofs.push([g.x, g.z, g.yaw, GIANT.r - 1.2, GIANT.hw, g.y - 2, g.y + GIANT.h]); }
  }
  /** Something to stand on: boards from u0 to u1 and f0 to f1, y above the floor of the frame; y1: how high the other end is when they slope, along f or along u. */
  deck(F, u0, u1, f0, f1, y, y1 = y, way = 'f') {
    const [x, z] = F.at((u0 + u1) / 2, (f0 + f1) / 2), hu = (u1 - u0) / 2, hf = (f1 - f0) / 2, q = { x, z, C: F.C, S: F.S, hu, hf, y: F.y + y, d: y1 - y, way }, R = hypot2(hu, hf); this.sites.push(q);
    for (let i = Math.floor((x - R) / 16); i <= (x + R) / 16; i++) for (let j = Math.floor((z - R) / 16); j <= (z + R) / 16; j++) { const k = i * 4096 + j, l = this.cells.get(k); l ? l.push(q) : this.cells.set(k, [q]); } return q;
  }
  near(x, z) { return x > 1700 && z < -1600 && (this.cells.has(key(x, z)) || (Math.abs(x - 2538) < 40 && Math.abs(z + 2752) < 20)); }
  /** Boards or overhanging rock under somebody at height hint, when that is higher than the ground y: how high; otherwise NaN. */
  floor(x, z, y, hint) {
    let best = NaN; for (const q of this.cells.get(key(x, z)) || []) { const a = x - q.x, b = z - q.z, u = a * q.C - b * q.S, f = a * q.S + b * q.C; if (Math.abs(u) > q.hu || Math.abs(f) > q.hf) continue; const h = q.y + (q.d ? q.d * ((q.way === 'u' ? u / q.hu : f / q.hf) + 1) / 2 : 0); if (h > hint + .45 || h < y) continue; y = best = h; }
    const c = this.falls.top(x, z); return c === c && c < hint + 4 && c > y ? c : best;
  }
  /** Do they stand on boards here? For the sound of their steps. */
  boards(x, y, z) { if (!this.near(x, z)) return false; for (const q of this.cells.get(key(x, z)) || []) { const a = x - q.x, b = z - q.z, u = a * q.C - b * q.S, f = a * q.S + b * q.C; if (Math.abs(u) <= q.hu && Math.abs(f) <= q.hf && Math.abs(q.y + (q.d ? q.d * ((q.way === 'u' ? u / q.hu : f / q.hf) + 1) / 2 : 0) - y) < .4) return true; } return false; }
  off(x, z, r, y) { return y !== undefined && this.falls.off(x, z, r, y); }
  /** Somebody in the cabin: its four walls, m metres wider. */
  room(x, y, z, m = 0) { const F = this.cabin; if (Math.abs(x - F.x) > 14 || Math.abs(z - F.z) > 14 || y < F.y - 1 || y > F.y + CABIN.ridge) return false; const [u, f] = F.local(x, z), K = CABIN; return Math.abs(u) < K.w / 2 - K.wall + m && f < m - .1 && f > -K.d + K.wall - m; }
  /** Keep a camera in the room of what it looks at, or under the roof of the covered bridge and inside the old tree. */
  hold(c, p, m = .4) {
    const F = this.cabin, K = CABIN; if (this.room(p.x, p.y + .5, p.z)) { let [u, f] = F.local(c.x, c.z); const [pu, pf] = F.local(p.x, p.z), W = K.w / 2 - K.wall - m, out = lerp(2.6, -m, smooth(.3, 1.6, -pf)), door = Math.abs(pu - (K.door[0] + K.door[1]) / 2) < .9; f = clamp(f, -K.d + K.wall + m, door ? out : -K.wall - m); if (f < 0) { u = clamp(u, -W, W); const roof = K.h + (K.ridge - K.h) * (1 - Math.abs(f + K.d / 2) / (K.d / 2)); c.y = clamp(c.y, F.y + .3, F.y + roof - m * .8); } else u = clamp(u, K.door[0] + .2, K.door[1] - .2); [c.x, c.z] = F.at(u, f); return true; }
    const B = this.covered, q = Math.abs(p.x - B.x) < 40 && Math.abs(p.z - B.z) < 24 && B.local(p.x, p.z); if (q && Math.abs(q[0]) < COVERED.hw && Math.abs(q[1]) < B.l + 9 && p.y < B.y + 5 && p.y > B.y - 3) { const [u, f] = B.local(c.x, c.z); if (Math.abs(f) < B.l + .6) { const U = clamp(u, -COVERED.hw + m, COVERED.hw - m); c.y = Math.min(c.y, B.y + B.fall * f / B.l + lerp(COVERED.ridge, COVERED.eaves, Math.abs(U) / COVERED.hw) - .9); [c.x, c.z] = B.at(U, f); return true; } }
    const G = this.giant, g = Math.abs(p.x - G.x) < 24 && Math.abs(p.z - G.z) < 24 && G.local(c.x, c.z); if (g && Math.abs(g[1]) < GIANT.r - .4 && Math.abs(g[0]) < GIANT.r) { const u = clamp(g[0], -GIANT.hw + m, GIANT.hw - m); c.y = Math.min(c.y, G.y + GIANT.h * (1 - (u / GIANT.hw) ** 2 * .5) - .5); [c.x, c.z] = G.at(u, g[1]); return true; } return false;
  }
  /** Is this place in rock, in a wall or in the old tree? For cameras. */
  shut(x, y, z) { const F = FALLS; if (Math.abs(x - F.x) < 60 && z < -2700 && z > -2775 && y > F.pool && y < F.top + 2) { const [a, r] = this.falls.polar(x, z); if (this.falls.over(a) > .05 && r > F.lip - .4 && y > F.pool + 13) return true; } const G = this.giant; if (Math.abs(x - G.x) < 10 && Math.abs(z - G.z) < 10 && y < G.y + GIANT.top && y > G.y - 2) { const [u, f] = G.local(x, z), h = GIANT.h * Math.sqrt(Math.max(0, 1 - (u / GIANT.hw) ** 2)); if (hypot2(u, f) < GIANT.r - .3 && !(Math.abs(u) < GIANT.hw && y < G.y + h)) return true; } return false; }

  /** Nothing grows where something stands. */
  clear(P) {
    const spots = []; const add = (F, u, f, r) => spots.push([...F.at(u, f), r]); for (const q of this.sites) spots.push([q.x, q.z, hypot2(q.hu, q.hf) + 1.6]); add(this.cabin, 0, -3.5, 9.5); add(this.camp, 0, 0, 13); for (const t of CAMP.tents) add(this.camp, t.u, t.f, 4.2); for (const t of [...CAMP.fires, ...CAMP.tables, ...CAMP.things]) add(this.camp, t.u, t.f, t.r ?? 3); add(this.tower, 0, -1, 8); add(this.giant, 0, 0, 13); add(this.giant, 0, 16, 7); add(this.giant, 0, -16, 7);
    const C = this.covered; for (let f = -C.l - 6; f <= C.l + 6; f += 5) for (const u of [-7, 0, 7]) add(C, u, f, 4.5); for (let i = 0; i < P.n; i++) { const x = P.x[i], z = P.z[i]; if (x < 1700 || z > -1600) continue; const big = P.species[P.sp[i]]; for (const [a, b, r] of spots) { const R = r + (big === 'giant' ? 3 : 0); if (Math.abs(x - a) < R && Math.abs(z - b) < R && hypot2(x - a, z - b) < R) { P.scale[i] = 0; break; } } }
    // young crowns on top of the broken old trunk
    let k = 0; for (let i = P.n - 1; i > 0 && k < 1; i--) if (P.species[P.sp[i]] === 'giant' && P.scale[i] > .9 && hypot2(P.x[i] - this.giant.x, P.z[i] - this.giant.z) > 60) { k++; P.x[i] = this.giant.x; P.z[i] = this.giant.z; P.y[i] = this.giant.y + 13; P.scale[i] = .92; }
  }

  // ---- everything that stands there
  build(out, { smash, put }) {
    this.out = out; this.smash = smash; this.put = put; const w = this.w, life = out.life; this.items = [];
    this._falls(life); this._cabin(life); this._camp(life); this._tower(life); this._bridges(); this._giant(life); this._signs();
  }
  _box(F, u0, u1, f0, f1, y, h, kind = 'wood') { const [x, z] = F.at((u0 + u1) / 2, (f0 + f1) / 2); return this.w.addBox({ x, z, yaw: F.yaw, hx: Math.abs(u1 - u0) / 2, hz: Math.abs(f1 - f0) / 2, y: F.y + y, h, kind }); }
  _wall(F, u0, f0, u1, f1, y = 0, h = 1.02, kind = 'parapet') { this.w.addWall(...F.at(u0, f0), ...F.at(u1, f1), F.y + y, h, kind); }
  _spot(F, u, f, v = 0) { const [x, z] = F.at(u, f); return { x, z, yaw: F.yaw + v }; }
  _thing(F, t, u, f, v = 0, s = 1, k = 0, y) { const [x, z] = F.at(u, f); return this.smash(t, x, y ?? this.w.ground(x, z, F.y + 1.5, {}).y, z, F.yaw + v, s, k); }
  _lamp(F, u, f, h, r = 8, k = .8, c = 0, o) { const [x, z] = F.at(u, f); const l = { x, y: F.y + h, z, r, c, k, ...o }; this.out.lamps.push(l); return l; }
  /** Somewhere to sit. own: strangers leave it alone. y: when it stands on boards. */
  _seat(F, u, f, v, o = {}) { const s = { ...this._spot(F, u, f, v), h: .45, y: o.up === undefined ? undefined : F.y + o.up, ...o }; this.out.life.seats.push(s); return s; }
  _bench(F, u, f, v, y) { const o = this._thing(F, 'bench', u, f, v, 1, 0, y), c = Math.cos(v), s = Math.sin(v); for (const k of [-.55, .1, .65]) this._seat(F, u + c * k, f - s * k, v, { o }); return o; }
  /** y: about how high it runs, where something hangs over it. */
  _way(P, r = 1, w = .8, y) { this.out.life.ways.push({ P, r, w, y }); }

  _falls(life) {
    const L = this.lip, V = this.view, wall = (F, u0, f0, u1, f1) => this._wall(F, u0, f0, u1, f1); wall(L, -3, 2.6, 3, 2.6); wall(L, -3, -2.4, -3, 2.6); wall(L, 3, -2.4, 3, 2.6); wall(V, -3.7, 2.6, 3.7, 2.6); wall(V, -3.7, -.25, -3.7, 2.6); wall(V, 3.7, -2.4, 3.7, 2.6); wall(V, -3.7, -2.4, 3.7, -2.4);
    this._bench(V, -1.6, -1.8, 0, V.y); this._bench(V, 1.9, -1.8, 0, V.y); this._thing(V, 'scope', 2.1, 1.85, 0, 1, 0, V.y); for (const u of [-2.2, .2]) life.view.push(this._spot(V, u, 1.95, 0)); for (const u of [-1.6, 1.4]) life.view.push(this._spot(L, u, 1.9, 0)); this._lamp(V, -3.5, -2.2, 1.6, 7, .6); this._lamp(V, 3.5, -2.2, 1.6, 7, .6);
    this._way([[2484, -2668], [2496, -2680], [2502, -2698], [2504, -2714], [2508, -2731], [2520, -2746], [2538, -2751.5], [2556, -2746], [2567.5, -2731], [2572, -2715], [2573, -2703], [2575, -2694]], .7, 1.0, FALLS.pool + 4); this._way([[2508, -2844], [2516, -2822], [2519, -2800], [2520, -2780], [2523, -2762], [2525.4, -2754]], .8, .8);
    for (const [x, z, n] of [[2489, -2662, 3], [2566, -2704, 2], [2507, -2846, 2]]) life.talk.push({ x, z, yaw: 0, n });
    for (const [x, z, yaw, k] of [[2468, -2642, 0, 0], [2464, -2648, 0, 1], [2461, -2655, .5, 2], [2466, -2662, 1.1, 3], [2499, -2857, .2, 4], [2506, -2857.5, .2, 5]]) if (hash2(k, 71) < .72) this.out.parked.push({ x, y: this.w.ground(x, z).y, z, yaw: yaw + PI / 2, seed: 7700 + k * 13, kerb: false });
    { const a = .28, r = 42.4, x = FALLS.x + Math.sin(a) * r, z = FALLS.z - Math.cos(a) * r; this.hat = { x, z, y: this.w.ground(x, z, FALLS.pool + 3, {}).y, yaw: 2.2 }; } /* it has been there since 1903 */
    const T = this.plates = []; const board = (x, z, yaw, cell, s = 1) => { T.push({ x, y: this.w.ground(x, z).y, z, yaw, cell, s }); this.w.addBox({ x, z, yaw, hx: .9 * s, hz: .1, y: this.w.terrain(x, z) - 1, h: 3, kind: 'metal' }); }; this.board = board; board(2486.5, -2672.5, 2.3, 'falls'); board(2511.5, -2842.5, 2.5, 'edge', .8);
  }

  _cabin(life) {
    const F = this.cabin, K = CABIN, w = K.w / 2, d = K.d, t = K.wall, [d0, d1] = K.door, box = (...a) => this._box(F, ...a), H = K.h + .1; box(-w, -w + t, -d, 0, -1, H + 1); box(w - t, w, -d, 0, -1, H + 1); box(-w, w, -d, -d + t, -1, H + 1); box(-w, d0, -t, 0, -1, H + 1); box(d1, w, -t, 0, -1, H + 1); box(-w, w, -d, 0, K.h + .1, 2.2);
    // the porch: posts and railings, open where the steps are
    const p = K.porch - .12, a = d0 - .75, b = d1 + .75; for (const u of [-w + .1, a - .05, b + .05, w - .1]) box(u - .09, u + .09, p - .09, p + .09, 0, 2.5); this._wall(F, -w + .1, 0, -w + .1, p); this._wall(F, w - .1, 0, w - .1, p); this._wall(F, -w + .1, p, a - .05, p); this._wall(F, b + .05, p, w - .1, p);
    // the hearth on one side, the kitchen along the back, the bed in the corner
    const h = K.hearth; box(-w, -w + t + .75, h - 1.05, h + 1.05, 0, 2.4, 'stone'); box(-w - .75, -w, h - .95, h + .95, -1, 7, 'stone'); box(-w + t, -.5, -d + t, -d + t + .66, 0, .94); box(w - t - 1.65, w - t, -d + t, -d + t + 2.15, 0, .55); box(w - t - 2.2, w - t - 1.72, -d + t, -d + t + .45, 0, .6); box(w - t - .62, w - t, -3.9, -2.75, 0, 2.05); box(-w + t, -w + t + .36, -1.75, -.5, 0, 2.0); box(2.35, 3.25, -2.05, -1.15, 0, .75);
    const chair = (u, f, v) => { const o = this._thing(F, 'chair', u, f, v, 1, 0, F.y); this._seat(F, u, f, v, { h: .46, cafe: 1, own: 1, o, t: [...F.at(2.8, -1.6), .75, .45], ty: F.y + .75 }); }; chair(2.8, -2.6, 0); chair(2.8, -.62, PI); chair(1.8, -1.6, PI / 2); const soft = (u, f, v) => { const b = box(u - .42, u + .42, f - .42, f + .42, 0, .42); this._seat(F, u, f, v, { own: 1, soft: 1, box: b }); this.items.push({ t: 'armchair', u, f, v }); }; soft(-2.35, h + 1.15, -PI / 2 + .25); soft(-2.35, h - 1.15, -PI / 2 - .25);
    this.bed = { ...this._spot(F, w - t - 1.95, -d + t + 1.35, PI / 2), y: F.y }; this.robe = { ...this._spot(F, w - t - 1.0, -3.3, PI / 2), y: F.y }; this.hearth = { ...this._spot(F, -w + t + 1.25, h, -PI / 2), y: F.y };
    for (const [u, v] of [[-3.7, .18], [-2.2, -.12]]) { this._seat(F, u, 1.15, v, { h: .46, own: 1, rock: 1, box: box(u - .3, u + .3, .85, 1.45, 0, .4) }); this.items.push({ t: 'rocker', u, f: 1.15, v }); } box(3.2, 4.8, .25, .8, 0, 1.1); /* fire wood */
    const J = this.jetty; for (const [u, v] of [[-1.5, .25], [1.4, -.2]]) { this._seat(J, u, 21.4, v, { h: .42, own: 1 }); this.items.push({ t: 'lakechair', J: 1, u, f: 21.4, v }); } life.view.push(this._spot(J, 0, 23.0, 0));
    this._lamp(F, d0 - .35, .15, 2.1, 7, .9); this._lamp(F, -4.4, 2.6, 2.2, 6, .6); this._lamp(F, 4.4, 2.6, 2.2, 6, .6); this._lamp(F, 0, -3.6, 2.4, 6.5, .9, 0, { dim: true }); this._lamp(J, -3.0, 23.4, 1.3, 7, .8); this._lamp(J, 1.05, .2, 1.3, 6, .6);
    this.out.parked.push({ ...this._pos(F, -8.6, -3.2), yaw: F.yaw + .2, seed: 8123, kerb: false }); this.board(...F.at(9.6, -8.6), F.yaw - 1.9, 'cabin', .8); this._way([F.at(3.8, 5.4), F.at(2.2, 9), F.at(1, 16), F.at(0, 21)], .5, .35);
  }
  _pos(F, u, f) { const [x, z] = F.at(u, f); return { x, y: this.w.ground(x, z).y, z }; }

  _camp(life) {
    const F = this.camp, w = this.w, G = (u, f) => w.ground(...F.at(u, f), F.y + 1.5, {}).y;
    for (const o of CAMP.fires) { this._box(F, o.u - .5, o.u + .5, o.f - .5, o.f + .5, G(o.u, o.f) - F.y - .5, .85, 'stone'); for (let k = 0; k < o.n; k++) { const a = o.a + k * 2 * PI / o.n, u = o.u + Math.sin(a) * o.R, f = o.f + Math.cos(a) * o.R, v = a + PI; const box = this._box({ ...F, ...this._turn(F, u, f, v) }, -.98, .98, -.2, .2, -.2, .62); this.items.push({ t: 'log', u, f, v, y: G(u, f) }); for (const s of [-.45, .45]) this._seat(F, u + Math.cos(v) * s, f - Math.sin(v) * s, v, { h: .43, fire: o, box }); } o.y = G(o.u, o.f); [o.x, o.z] = F.at(o.u, o.f); this._lamp(F, o.u, o.f, o.y - F.y + .8, 15, 1.25, 0, { fire: 1, dim: true }); }
    for (const o of CAMP.tents) { o.y = G(o.u, o.f); const r = TENT[o.t]; this._box({ ...F, ...this._turn(F, o.u, o.f, o.v) }, -r[0], r[0], -r[1], r[1], o.y - F.y - .3, 1.7, 'canvas'); if (o.lit) this._lamp(F, o.u, o.f, o.y - F.y + 1.1, 5.5, .7, 0, { dim: true }); }
    for (const o of CAMP.tables) { o.y = G(o.u, o.f); const Q = { ...F, ...this._turn(F, o.u, o.f, o.v) }; this._box(Q, -.92, .92, -.38, .38, -.2, .95); for (const s of [-1, 1]) { const box = this._box(Q, -.84, .84, s * .82 - .13, s * .82 + .13, -.2, .62); for (const u of [-.5, .5]) this._seat(Q, u, s * .80, s > 0 ? PI : 0, { h: .45, cafe: 1, box, t: [...Q.at(u, 0), .765, .39], ty: o.y + .765 }); } }
    // the office with its counter, the gate, the boats
    const H = this.office; this._box(H, -2.3, 2.3, -3.4, -.2, -.5, 3.2); this._wall(H, -2.3, 1.6, -.9, 1.6, 0, .95); this._wall(H, .9, 1.6, 2.3, 1.6, 0, .95); { const a = this._spot(H, .3, -.75, 0), s = Math.sin(H.yaw), c = Math.cos(H.yaw); life.sell.push({ ...a, role: 'vendor', o: null, kind: 'kiosk', q: [[1.9, 0], [2.9, .25], [3.8, -.1]].map(([f, u]) => ({ x: a.x + s * f + c * u, z: a.z + c * f - s * u, yaw: H.yaw + PI })) }); } this._lamp(H, .95, .5, 2.15, 7, .7); this._lamp(H, -.95, .5, 2.15, 7, .7);
    for (const o of CAMP.things) { o.y = G(o.u, o.f); if (o.box) { const Q = { ...F, ...this._turn(F, o.u, o.f, o.v || 0) }; this._box(Q, -o.box[0], o.box[0], -o.box[1], o.box[1], o.y - F.y - .3, o.box[2] + .3); } }
    for (const [u, f] of CAMP.poles) { const [x, z] = F.at(u, f); w.addBox({ x, z, yaw: 0, hx: .07, hz: .07, y: G(u, f) - 1, h: 5, kind: 'pole' }); } for (const [i, j] of CAMP.wires) { const a = CAMP.poles[i], b = CAMP.poles[j]; this._lamp(F, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 2.9, 8, .5, 0, { dim: true }); }
    const g = CAMP.gate, Q = this.gate = { ...F, ...this._turn(F, g.u, g.f, g.v), y: G(g.u, g.f) }; for (const s of [-1, 1]) this._box(Q, s * 2.7 - .16, s * 2.7 + .16, -.16, .16, -1, 5); this._lamp(Q, -2.7, .3, 2.4, 6, .7); this._lamp(Q, 2.7, .3, 2.4, 6, .7); this.board(...F.at(g.u + 2.6, g.f - 3.4), -PI / 2 + .35, 'camp', .9);
    for (const [u, f, n] of [[4.5, -13.5, 3], [-5.5, 13, 2], [28, 3, 2], [25, 11, 3], [-13, -12, 2]]) life.talk.push({ x: F.x + u, z: F.z + f, yaw: 0, n }); { const [x, z] = F.at(39, -6); life.talk.push({ x, z, yaw: 0, n: 4, sport: 1 }); } { const [x, z] = F.at(3, 13.5); life.talk.push({ x, z, yaw: 0, n: 4, kids: 1 }); }
    const P = (...L) => L.map(([u, f]) => F.at(u, f)); this._way(P([-46, 9], [-30, 8.6], [-14, 6.4], [10, 2.4], [30, -1.6], [44, -3]), 1.0, 1.1); this._way(P([-14, 6.4], [-13, -6], [-3.5, -14], [9, -14.5], [27, -13], [40, -14]), .8, .8); this._way(P([-14, 6.4], [-6, 15.5], [12, 14.5], [27, 14], [42, 9]), .8, .7); this._way(P([44, -20], [44, -3], [43, 14]), .9, .8);
    { const J = this.swim; life.view.push(this._spot(J, -1.4, 18, 0), this._spot(J, 1.2, 18, .2)); this._lamp(J, 2.4, 18.3, 1.3, 7, .7); this._lamp(J, 1.0, .3, 1.3, 6, .6); }
    for (let k = 0; k < 9; k++) if (hash2(k, 303) < .74) { const z = -2110.5 + k * 4.4, x = 2461.5; this.out.parked.push({ x, y: w.ground(x, z).y, z, yaw: (hash2(k, 9) < .3 ? 1 : -1) * PI / 2, seed: 8800 + k * 31, kerb: false }); }
  }
  /** Another frame inside a frame. */
  _turn(F, u, f, v) { const [x, z] = F.at(u, f); return frame(x, z, F.yaw + v, F.y); }

  _tower(life) {
    const F = this.tower, t = TOWER, h = t.h, w = t.hw, a = t.run, b = a + 1.25, [p, q] = t.lanes, o = p - .56, i = q + .56; for (const u of [-1, 1]) for (const f of [-1, 1]) this._box(F, u * (w - .25) - .17, u * (w - .25) + .17, f * (w - .25) - .17, f * (w - .25) + .17, -1, h + 1);
    // the room on top, its door to the south
    const r = t.room; this._box(F, -r, -r + .12, -r, r, h, 2.5); this._box(F, r - .12, r, -r, r, h, 2.5); this._box(F, -r, r, -r, -r + .12, h, 2.5); this._box(F, -r, -.6, r - .12, r, h, 2.5); this._box(F, .6, r, r - .12, r, h, 2.5); this._box(F, -.45, .45, -.45, .45, h, .95, 'metal');
    const rail = (u0, f0, u1, f1, y) => this._wall(F, u0, f0, u1, f1, y, 1.05); rail(-w, w, w, w, h); rail(w, -w, w, w, h); rail(-w, -1.6, -w, w, h); rail(-b, -1.6, -w, -1.6, h); rail(-b, -w, -b, -1.6, h); rail(-a, -w, w, -w, h);
    for (let k = 0; k < 4; k++) { const up = k % 2 === 0, lane = up ? p : q, y0 = k * t.rise; for (let s = 0; s < 4; s++) { const u0 = lerp(-a, a, s / 4), u1 = lerp(-a, a, (s + 1) / 4), y = y0 + t.rise * (up ? s : 3 - s) / 4; for (const f of [lane - .58, lane + .58]) rail(u0, f, u1, f, y + (k ? 0 : .2)); } if (k < 3) { const s = up ? 1 : -1, y = y0 + t.rise; rail(s * b, o, s * b, i, y); rail(s * a, o, s * b, o, y); rail(s * a, i, s * b, i, y); } else { rail(-b, o, -b, -w, h); rail(-b, o, -a, o, h); } }
    this._thing(F, 'scope', 2.74, 2.74, PI / 4, 1, 0, F.y + h); this._thing(F, 'scope', -2.74, 2.74, -PI / 4, 1, 0, F.y + h); this._lamp(F, 0, 0, h + 2.0, 7, .9); this._bench(F, -8.5, 2.0, PI); this.board(...F.at(-7.6, -7.4), 0, 'tower', .9);
    for (let k = 0; k < 5; k++) if (hash2(k, 55) < .6) { const [x, z] = F.at(-19 + k * 3.4, -5.5); this.out.parked.push({ x, y: this.w.ground(x, z).y, z, yaw: (k % 2) * PI, seed: 9300 + k * 17, kerb: false }); } life.talk.push({ x: F.x - 10, z: F.z - 1.5, yaw: 0, n: 2 });
  }
  _bridges() {
    const w = this.w, out = this.out, B = this.covered, K = COVERED; for (const s of [-1, 1]) this._box(B, s * K.hw - .14, s * K.hw + .14, -B.l, B.l, -1.6, 7.4, 'wood'); for (const e of [-1, 1]) for (const s of [-1, 1]) this._box(B, s * 6.92, s * 8.34, e * (B.l - .4), e * (B.l + 7.3), B.fall * e * (B.l + 3.4) / B.l - 1.6, 2.0, 'stone'); for (let f = -B.l + 4; f < B.l; f += 9) this._lamp(B, 0, f, 5.2, 9, .7);
    // the hanging bridge stands on its own two towers
    const S = STRAIT, r = w.byName[S.road]; out.piers = out.piers.filter(p => { for (let i = S.i0; i <= S.i1; i += 1) if (hypot2(p.x - r.x[i], p.z - r.z[i]) < 6) return false; return true; }); this.strait = { r, legs: [] };
    for (const i of [S.a, S.b]) for (const s of [-1, 1]) { const u = s * S.side, x = r.x[i] + r.tz[i] * u, z = r.z[i] - r.tx[i] * u, yaw = Math.atan2(r.tx[i], r.tz[i]), y0 = Math.min(w.terrain(x, z), 0) - 2; this.strait.legs.push({ x, z, yaw, y0, y: r.y[i], i, s }); w.addBox({ x, z, yaw, hx: 1.15, hz: 1.7, y: y0, h: r.y[i] + S.h - y0, kind: 'stone' }); }
    for (let i = S.i0 + 4; i < S.i1; i += 11) for (const s of [-1, 1]) { const u = s * (r.hw + .75); out.lamps.push({ x: r.x[i] + r.tz[i] * u * .8, y: r.y[i] + 5.6, z: r.z[i] - r.tx[i] * u * .8, r: 17, c: 0, k: .75 }); }
  }
  /** A wooden arch over the road where the woods begin, and a post with arrows wherever one can turn off. */
  _signs() {
    const w = this.w; { const r = w.byName['Pine Road']; let i = 0; while (i < r.n - 1 && r.s[i] < 175) i++; const a = this.arch = { ...frame(r.x[i], r.z[i], Math.atan2(r.tx[i], r.tz[i]), r.y[i]), w: r.hw + 3.1 }; for (const s of [-1, 1]) { this._box(a, s * a.w - .75, s * a.w + .75, -1.1, 1.1, -1.5, 9, 'stone'); this._lamp(a, s * (a.w - .6), 0, 3.2, 10, .8); } }
    this.fingers = []; for (const [x, z, ...L] of POSTS) {
      const q = {}; let best = null; for (let r = 11; r < 34 && !best; r += 1) for (let k = 0; k < 24; k++) { const a = k / 24 * 2 * PI, X = x + Math.sin(a) * r, Z = z + Math.cos(a) * r; w.nearest(X, Z, q); if (q.road && q.d < Math.max(q.road.wl[q.i], q.road.wr[q.i]) + 1.7) continue; const y = w.terrain(X, Z), far = q.road ? q.d - q.road.hw : 9; if (Math.abs(y - w.ground(x, z).y) > 2.2 || far > 5) continue; const c = far + Math.abs(y - w.ground(x, z).y); if (!best || c < best.c) best = { c, x: X, z: Z, y }; } if (!best) continue;
      this.fingers.push({ ...best, L: L.map(([cell, px, pz]) => [cell, Math.atan2(px - x, pz - z)]) }); w.addBox({ x: best.x, z: best.z, yaw: 0, hx: .09, hz: .09, y: best.y - 1, h: 4, kind: 'pole' }); const P = w.plants; for (let i = 0; i < P.n; i++) if (Math.abs(P.x[i] - best.x) < 4 && Math.abs(P.z[i] - best.z) < 4) P.scale[i] = 0;
    }
  }
  _giant(life) {
    const G = this.giant, K = GIANT, n = 11; for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const f = lerp(-K.r + .6, K.r - .6, i / (n - 1)), out_ = Math.sqrt(Math.max(.5, K.r * K.r - f * f)); if (out_ < K.hw + .3) continue; this._box(G, s * K.hw, s * out_, f - .75, f + .75, -2, 34); }
    this._box(G, -K.hw, K.hw, -K.r * .7, K.r * .7, K.h, 24); this.board(...G.at(9.8, 13.5), G.yaw + .3, 'giant', .8); this.board(...G.at(-9.8, -13.5), G.yaw + PI + .3, 'giant', .8); for (const [u, f, v] of [[8.2, 11.5, -2.4], [-8.6, -10.8, .7]]) life.view.push(this._spot(G, u, f, v)); this._bench(G, -10.4, 9.0, 2.4);
  }
}

/** Where posts with arrows stand: near this junction, and for each arrow its picture and a place in that direction. */
const POSTS = [
  [1866, -2096, ['f_falls', 1890, -2140], ['f_tower', 1890, -2140], ['f_camp', 1950, -2078], ['f_lake', 1950, -2078]], [1902, -2259, ['f_giant', 1950, -2262], ['f_falls', 1896, -2330]], [1842, -2496, ['f_falls', 1890, -2494], ['f_cabin', 1890, -2494], ['f_tower', 1812, -2550]], [2469, -2556, ['f_falls', 2470, -2600], ['f_cabin', 2520, -2551]], [2900, -2461, ['f_cabin', 2912, -2425], ['f_falls', 2850, -2478]], [3415, -2421, ['f_cabin', 3370, -2430], ['f_falls', 3370, -2430], ['f_tower', 3438, -2470]],
  [2395, -2925, ['f_tower', 2402, -2965], ['f_falls', 2440, -2908]], [3421, -2600, ['f_tower', 3465, -2632], ['f_cabin', 3440, -2550]], [2493, -1812, ['f_camp', 2499, -1860], ['f_lake', 2499, -1860]], [2348, -1828, ['f_camp', 2400, -1812], ['f_lake', 2400, -1812], ['f_giant', 2300, -1880]], [2204, -1946, ['f_giant', 2198, -1990], ['f_camp', 2250, -1915]], [2153, -2109, ['f_camp', 2200, -2112], ['f_giant', 2158, -2160]],
];
/** What stands in the camp, in metres east and south of the big fire. v: which way it looks, 0 is south. */
const E = PI / 2, away = (u, f) => Math.atan2(-u, -f);
export const TENT = { bell: [2.2, 2.2, 2.9], ridge: [1.25, 1.45, 1.65], dome: [1.35, 1.35, 1.45] };
export const CAMP = {
  fires: [{ u: 0, f: 0, R: 3.1, n: 5, a: .35, big: 1 }, { u: 34.5, f: -19, R: 2.6, n: 3, a: PI * .75 }],
  tents: [[-9, -17.5, 'bell', 1, 0], [1.5, -20.5, 'ridge', 1, 1], [10.5, -19, 'dome', 1, 2], [19, -15.5, 'ridge', 1, 3], [-18.5, -8.5, 'bell', 1, 4], [-10.5, 19, 'ridge', 1, 5], [-1, 21.5, 'dome', 1, 0], [9.5, 20.5, 'bell', 1, 1], [20.5, 16.5, 'dome', 0, 2], [24, -26, 'dome', 1, 4], [33, -30, 'ridge', 1, 0], [29, 22.5, 'ridge', 1, 5]].map(([u, f, t, lit, c]) => ({ u, f, t, lit, c, v: away(u * .7 - 6, f) })),
  tables: [[11, -9.8, .3], [17, 8, 1.2], [23.5, -9, .1], [-14.5, 13, .5]].map(([u, f, v]) => ({ u, f, v })),
  poles: [[-9.4, -6.5], [-1, -11.6], [9.3, -7.2], [10.8, 4.6], [1.8, 11.4], [-8.6, 6.9]], wires: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0]],
  gate: { u: -45, f: 8.8, v: -E },
  things: [{ t: 'wood', u: -5.6, f: -9.8, v: .5, box: [1.1, .4, 1.1] }, { t: 'rack', u: 39.5, f: -14, v: E, box: [2.6, .5, 1.7] }, { t: 'line', u: 19, f: 26, v: .2, r: 4 }, { t: 'hammock', u: 36, f: 12, v: .9, r: 3.4 }, { t: 'hammock', u: -20, f: -20, v: -.6, r: 3.4 }, { t: 'bear', u: -40.5, f: 13.4, v: -E, box: [.5, .5, 2.3], r: 2 }, { t: 'tap', u: -9.5, f: 12.5, v: 0, box: [.16, .16, 1.1], r: 1.5 }, { t: 'cooler', u: 13.6, f: -8.4, v: .4, r: 1 }, { t: 'cooler', u: 19.6, f: 9.6, v: 1.5, r: 1 }, { t: 'guitar', u: .54, f: 3.52, v: .35, r: 1 }, { t: 'canoe', u: 48.2, f: -21, v: .35, r: 3 }, { t: 'canoe', u: 49.4, f: 12, v: -.2, r: 3 }, { t: 'stump', u: -7.6, f: -12.4, v: 0, box: [.32, .32, .5], r: 1.4 }],
};
