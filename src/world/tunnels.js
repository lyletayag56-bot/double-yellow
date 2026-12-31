// The tunnels: where they run, how wide and high they are, what somebody inside stands on, bumps into and has overhead.
// Pure data and maths: the physics, the people, the traffic and the renderer all read the same plan. Places inside are given
// along the road: s metres from its start, u metres to the left of its centre line, h metres above it.
import { clamp, lerp, smooth, hypot2 } from '../core/math.js';
import { SPAN, X0, Z0 } from './size.js';

const CS = 16, CG = SPAN / CS, SHOULDER = 2.2;
/** Cross-sections. wall: from the centre line to either wall; top: height of the roof in the middle; side: where it starts to curve; kerb: the path along the wall starts here and is up metres high (up 0: there is none). */
export const BORE = { main: { wall: 10.4, top: 7.2, side: 3.4, kerb: 9.0, up: .18 }, mine: { wall: 7.7, top: 5.9, side: 3.1, kerb: 7.7, up: 0 } };
/** What is special about each of them. hall: a cave the road runs through, from s0 to s1; open: the side without a wall, 1 left or -1 right; bay: where that side is wider, room to stop; water: how high the lake in it stands. */
export const PLAN = {
  'Orrin Tunnel': { id: 'orrin', bore: 'main', hall: { s0: 800, s1: 995, open: -1, bay: [862, 940], ease: 14, more: 8.4, water: 51.25, far: 74, high: 25, name: 'Glowworm Cavern', benches: [[16.5, 884], [16.5, 893], [16.5, 909], [16.5, 918]], boards: [889, 913.5] } },
  'Gull Key Tunnel': { id: 'gull', bore: 'main' },
  'Copper Mine': { id: 'mine', bore: 'mine', hall: { s0: 372, s1: 456, open: 1, bay: [386, 442], ease: 12, more: 7.5, water: 13.35, far: 38, high: 19, name: 'Copper Hall' } }
};
/** Ore carts in Copper Hall: [u, s, how they stand]. */
export const CARTS = [[11.6, 397, 0], [11.6, 399.6, 0], [11.6, 402.2, 0], [11.6, 431, 0], [13.4, 435.5, .9]];
/** How far the ground is cut away behind the front of a portal, and how high that front is. tools/world/under.py holds the same numbers. */
export const BACK = 2.6, CAP = 8.4;

export class Tunnels {
  constructor(world) {
    this.w = world; this.list = []; this.mouths = []; this.flag = new Uint8Array(CG * CG); this.cells = new Map();
    for (const r of world.roads) {
      if (!r.tu) continue; const P = PLAN[r.name] || { id: r.name, bore: r.dirt ? 'mine' : 'main' }, B = BORE[P.bore], T = r.T = { ...P, name: r.title || r.name, r, B, k: this.list.length, s0: r.s[r.t0], s1: r.s[r.t1], glass: null }; this.list.push(T);
      let a = -1, b = -1; for (let i = r.t0; i <= r.t1; i++) if (r.tu[i] === 2) { if (a < 0) a = i; b = i; } if (a >= 0) T.glass = { s0: r.s[a], s1: r.s[b] };
      for (const [i, q] of [[r.t0, 1], [r.t1, -1]]) { const y = r.y[i], dx = r.tx[i] * q, dz = r.tz[i] * q; this.mouths.push({ T, q, i, s: r.s[i], x: r.x[i], y, z: r.z[i], dx, dz, yaw: Math.atan2(dx, dz) }); }
      const m = B.wall + (T.hall ? T.hall.more : 0) + 8; for (let i = r.t0; i < r.t1; i++) { const c = v => clamp(v / CS | 0, 0, CG - 1), x0 = c(Math.min(r.x[i], r.x[i + 1]) - m - X0), x1 = c(Math.max(r.x[i], r.x[i + 1]) + m - X0), z0 = c(Math.min(r.z[i], r.z[i + 1]) - m - Z0), z1 = c(Math.max(r.z[i], r.z[i + 1]) + m - Z0); for (let v = z0; v <= z1; v++) for (let u = x0; u <= x1; u++) { const k = v * CG + u, l = this.cells.get(k); this.flag[k] = 1; l ? l.push(r.id << 16 | i) : this.cells.set(k, [r.id << 16 | i]); } }
      this._walls(T);
    }
    for (const M of this.mouths) this._portal(M); this.seats = []; for (const T of this.list) this._things(T);
  }

  // ---- the shape
  /** 0 along the ordinary road, 1 where the open side of a cave is at its widest. */
  bay(T, s) { const H = T.hall; return H ? smooth(H.bay[0], H.bay[0] + H.ease, s) * (1 - smooth(H.bay[1] - H.ease, H.bay[1], s)) : 0; }
  /** Metres from the centre line to the wall or railing. side: 1 left, -1 right. */
  wall(T, s, side) { const H = T.hall; return T.B.wall + (H && side === H.open && s > H.s0 && s < H.s1 ? H.more * this.bay(T, s) : 0); }
  /** Metres from the centre line to the kerb of the raised path. */
  kerb(T, s, side) { const H = T.hall; return T.B.kerb + (H && T.B.up && side === H.open && s > H.s0 && s < H.s1 ? (H.more - 3.2) * this.bay(T, s) : 0); }
  /** In the cave, the lit glass part, or neither? */
  part(T, s) { const H = T.hall, G = T.glass; return H && s > H.s0 && s < H.s1 ? 'hall' : G && s > G.s0 && s < G.s1 ? 'glass' : 'bore'; }
  /** Height of the roof above the road. */
  roof(T, u, s) { const B = T.B, H = T.hall, q = u / B.wall, h = B.side + (B.top - B.side) * Math.sqrt(Math.max(0, 1 - q * q)), e = H ? Math.min(s - H.s0, H.s1 - s) : -1; return e > 0 ? lerp(h, H.high * .5, smooth(2, 26, e)) : h; }

  // ---- where is that?
  /** The place along the nearest tunnel: { T, road, i, t, s, u, y, a, w }, where y is the height of the road there, a the distance from the nearer mouth and w that to the wall. Null in front of a mouth, or more than m metres behind a wall. How high x, z is does not matter here. */
  loc(x, z, m = 0, o = this._o ||= {}) {
    const cx = (x - X0) / CS | 0, cz = (z - Z0) / CS | 0, k = cz * CG + cx; if (cx < 0 || cz < 0 || cx >= CG || cz >= CG || !this.flag[k]) return null; const W = this.w; let best = 1e9;
    for (const id of this.cells.get(k)) { const r = W.roads[id >> 16], i = id & 65535, ax = r.x[i], az = r.z[i], dx = r.x[i + 1] - ax, dz = r.z[i + 1] - az; let t = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1); t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = x - ax - dx * t, ez = z - az - dz * t, d = ex * ex + ez * ez; if (d < best) { best = d; o.road = r; o.i = i; o.t = t; } }
    W.square(o, x, z); const r = o.road, T = o.T = r.T; o.s = lerp(r.s[o.i], r.s[r.next(o.i)], o.t); if (o.s < T.s0 || o.s > T.s1) return null; o.w = this.wall(T, o.s, o.u > 0 ? 1 : -1); if (Math.abs(o.u) > o.w + m) return null; o.a = Math.min(o.s - T.s0, T.s1 - o.s); o.y = W.roadY(o); return o;
  }
  /** Is something at height y at this place inside, and not on the hill above or in front of the portal? */
  _under(q, x, y, z) { if (y < q.y - 3) return false; const t = this.w.terrain(x, z); return y < (t > q.y + 6.5 ? t - .2 : q.y + this.roof(q.T, q.u, q.s) + 1.2); }
  /** Inside a tunnel? Then the place along it, as loc() gives it. */
  in(x, y, z, o) { const q = this.loc(x, z, .4, o); return q && this._under(q, x, y, z) ? q : null; }

  /** What to stand on inside, for something at height yHint. Fills out like World.ground() and tells whether it is inside. */
  floor(x, z, yHint, out) {
    const q = this.loc(x, z, .4, this._f ||= {}); if (!q || !this._under(q, x, yHint, z)) return false; const { T, road: r } = q, au = Math.abs(q.u), K = this.kerb(T, q.s, q.u > 0 ? 1 : -1), e = smooth(0, 1.5, q.a); let y = q.y, surf = r.dirt ? 1 : 0;
    if (e < 1 && au > r.hw + 1.2) y = lerp(Math.min(this.w.terrain(x, z), y), y, Math.max(e, 1 - smooth(1.2, SHOULDER, au - r.hw))); // the shoulder in front of the portal runs on into the path
    if (T.B.up && au > K) { y += T.B.up * smooth(K, K + .35, au) * e; surf = 9; } else if (r.dirt && au > r.hw) surf = 2; out.y = y; out.surface = surf; out.road = r; out.u = q.u; out.i = q.i; out.t = q.t; return true;
  }
  /** The road there, for World.nearest(). */
  near(x, z, yHint, o) { const q = this.loc(x, z, .4, this._n ||= {}); if (!q || !this._under(q, x, yHint, z)) return false; o.road = q.road; o.i = q.i; o.t = q.t; o.u = q.u; o.d = Math.abs(q.u); return true; }
  /** Keep a camera away from the walls and the roof while it, or what it looks at, is inside. c: { x, y, z }, changed in place. */
  hold(c, p, m = .4) {
    const q = this.loc(c.x, c.z, 8, this._h ||= {}); if (!q || !(this._under(q, c.x, c.y, c.z) && Math.abs(q.u) < q.w + 1 || this.in(p.x, p.y, p.z))) return false; const { T, s } = q, u = clamp(q.u, m - this.wall(T, s, -1), this.wall(T, s, 1) - m); if (u !== q.u) { const v = q.road.point(s, u, this._p ||= {}); c.x = v.x; c.z = v.z; } c.y = Math.min(c.y, q.y + this.roof(T, u, s) - m); return true;
  }
  /** Would a camera there look out of the rock? y0: how high the one it follows is. */
  shut(x, y, z, y0) { const q = this.loc(x, z, 8, this._c ||= {}); if (!q || !this._under(q, x, Math.min(y, y0 + 1), z)) return false; return Math.abs(q.u) > q.w - .25 || y > q.y + this.roof(q.T, q.u, q.s) - .25; }

  /** The free seats within r metres of somebody at height y. */
  places(x, y, z, r, taken = () => false) { return this.seats.filter(o => hypot2(o.x - x, o.z - z) < r && Math.abs(o.seat.y - y) < 2 && !taken(o)); }

  // ---- what is solid
  _walls(T) {
    const { r } = T, W = this.w, H = T.hall, G = T.glass, cuts = [T.s0, T.s1]; if (H) cuts.push(H.s0, H.s1); if (G) cuts.push(G.s0, G.s1); cuts.sort((a, b) => a - b); const p = {};
    for (const side of [1, -1]) for (let c = 0; c < cuts.length - 1; c++) {
      const a = cuts[c], b = cuts[c + 1], part = this.part(T, (a + b) / 2), open = part === 'hall' && side === H.open; let s = a, L = null;
      while (true) { const u = this.wall(T, clamp(s, a + .01, b - .01), side) * side; r.point(s, u, p); const q = [p.x, p.y, p.z]; if (L) W.addWall(L[0], L[2], q[0], q[2], Math.min(L[1], q[1]) - .1, open ? 1.25 : 4.5, part === 'glass' ? 'glass' : open ? 'rail' : 'parapet'); L = q; if (s >= b) break; const i = r.at(s)[0]; s = Math.min(b, s + (Math.abs(r.k[i]) > .008 || Math.abs(r.k[r.next(i)]) > .008 || part === 'hall' ? 4 : 8)); }
      if (part === 'hall') for (const s of [a, b]) { const w = this.wall(T, s === a ? s + .01 : s - .01, side); if (w > T.B.wall + .1) { const A = r.point(s, T.B.wall * side, {}), E = r.point(s, w * side, {}); W.addWall(A.x, A.z, E.x, E.z, A.y - .1, 4.5, 'parapet'); } }
    }
  }
  /** What stands about in the caves: benches to sit on, boards to read, ore carts. */
  _things(T) {
    const H = T.hall, r = T.r, W = this.w; if (!H) return; const put = (u, s, hx, hz, h, v, kind) => { const p = r.point(s, u, {}), y = p.y + T.B.up; W.addBox({ x: p.x, z: p.z, yaw: Math.atan2(p.tx, p.tz) + v, hx, hz, y: y - .2, h: h + .2, kind }); return { ...p, y }; };
    for (const [m, s] of H.benches || []) { const v = H.open * Math.PI / 2, p = put(m * H.open, s, .95, .24, .86, v, 'bench'), yaw = Math.atan2(p.tx, p.tz) + v, o = { t: 'bench', x: p.x, z: p.z }, c = Math.cos(yaw), n = Math.sin(yaw); for (const k of [-.55, .1, .65]) { const seat = { x: p.x + c * k, z: p.z - n * k, y: p.y, yaw, h: .45, o }; this.seats.push({ k: 'seat', x: seat.x, z: seat.z, seat, ppl: [], px: seat.x + n * .35, pz: seat.z + c * .35, gate: [seat.x + n * .9, seat.z + c * .9], under: true }); } }
    for (const s of H.boards || []) put((this.wall(T, s, H.open) - .55) * H.open, s, .3, .8, 1.1, 0, 'stone'); if (T.id === 'mine') for (const [u, s, v] of CARTS) put(u, s, .6, 1.0, 1.3, v, 'steel');
  }
  /** The front of a portal: two pillars, and, above the big ones, a railing on the hill so that nobody falls onto the road. */
  _portal(M) {
    const { T, x, y, z, dx, dz, yaw } = M, W = this.w, w = T.B.wall, lx = dz, lz = -dx, at = (u, a) => [x + lx * u + dx * a, z + lz * u + dz * a];
    for (const s of [1, -1]) { const [px, pz] = at((w + 1.5) * s, .5); W.addBox({ x: px, z: pz, yaw, hx: 1.45, hz: 1.1, y: y - 1, h: CAP + 1.6, kind: 'stone' }); }
    M.rail = []; if (T.B.up) for (let u = -14; u <= 14; u += 3.5) { const [px, pz] = at(u, 4.8); M.rail.push([px, W.terrain(px, pz), pz]); } for (let i = 0; i < M.rail.length - 1; i++) { const [a, b] = [M.rail[i], M.rail[i + 1]]; W.addWall(a[0], a[2], b[0], b[2], Math.min(a[1], b[1]), 1.1, 'rail'); }
  }
  /** Points all over the places where the ground is cut open for the ways in. */
  open() { const o = []; for (const M of this.mouths) for (let a = -2; a <= 18; a += 2) for (let W = M.T.B.wall + 2, u = -W; u <= W; u += 2) o.push([M.x + M.dz * u + M.dx * a, M.z - M.dx * u + M.dz * a]); return o; }
  /** Everything a renderer needs to know about the way things look from here: the tunnel nearest to a camera and the place along it, also from outside, or null when all of them are more than far metres away. a is negative in front of a mouth. */
  frame(x, y, z, far = 320, o = {}) {
    const q = this.in(x, y, z, this._r ||= {}); if (q) { o.T = q.T; o.s = q.s; o.u = q.u; o.a = q.a; o.i = q.i; o.t = q.t; o.y = q.y; o.in = true; o.M = this.mouths.find(m => m.T === q.T && Math.abs(m.s - q.s) <= q.a + .01); return o; }
    let b = far, M = null; for (const m of this.mouths) { const d = hypot2(m.x - x, m.z - z); if (d < b) { b = d; M = m; } } if (!M) return null; o.T = M.T; o.M = M; o.s = M.s; o.u = (x - M.x) * M.dz * M.q - (z - M.z) * M.dx * M.q; o.a = -b; o.y = M.y; o.i = M.i; o.t = 0; o.in = false; return o;
  }
}
