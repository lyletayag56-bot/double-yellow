// What the two summits of the island have in common: a paved square where a mountain road ends, a gate, a parapet round it, a station of the
// cable car at its edge. src/world/summit.js is Mount Orrin, src/world/maeve.js the mountain next to it.
// Pure data and maths: the physics, the people and the renderer all read the same plan. Places are given in the square's own frame: a, b.
import { clamp, lerp, hypot2 } from '../core/math.js';

const BAY = 3.2, LONG = 5.2;
/** Distance to the edge of a box standing askew in the square, negative inside. o: { a, b, c, s, ha, hb, r }, c and s of the angle its first side has with a. */
export const askew = (o, a, b) => { const x = a - o.a, y = b - o.b, p = Math.abs(x * o.c + y * o.s) - o.ha + o.r, q = Math.abs(y * o.c - x * o.s) - o.hb + o.r; return hypot2(Math.max(p, 0), Math.max(q, 0)) + Math.min(Math.max(p, q), 0) - o.r; };

export class Top {
  /**
   * P: { y, line: [[x, z, r]...] } from places.json. O: { name, short, road, x, z, c, s, out, gate, mouth, mid, half }: where the frame stands and how it is turned; the paving reaches
   * out metres past the level part; half the opening of the gate; the gate lies where a is below mouth; mid and half: a rectangle on the map that holds everything.
   */
  constructor(world, P, O) { this.w = world; this.O = O; this.name = O.name; this.y = P.y; this.YAW = Math.atan2(O.s, O.c); this.line = P.line.map(([x, z, r]) => [...this.local(x, z), r + O.out]); this.road = world.byName[O.road]; this.court = null; this.hall = null; }
  /** The asphalt ends at a kerb across the road, a few metres behind the gate. */
  _stop() { const R = this.road; let i = R.n - 1; while (i > 1 && this.depth(R.x[i - 1], R.z[i - 1]) < -4.4) i--; this.end = i; this.stop = R.s[i]; }
  local(x, z) { const { x: X, z: Z, c, s } = this.O, dx = x - X, dz = z - Z; return [dx * c - dz * s, dx * s + dz * c]; }
  at(a, b) { const { x, z, c, s } = this.O; return [x + a * c + b * s, z - a * s + b * c]; }
  /** Small roofs up here, see roofs.js. huts: [a, b, half as wide along a, half as deep along b, height]. */
  get roofs() { return (this.huts || []).map(([a, b, ha, hb, h]) => [...this.at(a, b), this.yaw(0), hb, ha, this.y - 1, this.y + h]); }
  /** Heading of something that looks along local angle v: 0 along b, PI / 2 along a. */
  yaw(v) { return v + this.YAW; }
  near(x, z, m = 0) { const { mid, half } = this.O; return Math.abs(x - mid[0]) < half[0] + m && Math.abs(z - mid[1]) < half[1] + m; }

  // ---- the shape, as distances to its edge, negative inside
  /** The square itself, with the forecourt of the station. */
  terrace(a, b) { let D = this.court ? askew(this.court, a, b) : 1e9; const L = this.line; for (let i = 0; i < L.length - 1; i++) { const p = L[i], q = L[i + 1], dx = q[0] - p[0], dy = q[1] - p[1], t = clamp(((a - p[0]) * dx + (b - p[1]) * dy) / (dx * dx + dy * dy), 0, 1), d = hypot2(a - p[0] - dx * t, b - p[1] - dy * t) - lerp(p[2], q[2], t); if (d < D) D = d; } return D; }
  /** Anything built out over the drop, and anything that stands on it higher than the square: Mount Orrin has both. */
  deck() { return 1e9; }
  plinth() { return 1e9; }
  /** Without the platform of the station. */
  ground(a, b) { const p = this.terrace(a, b), q = this.deck(a, b), k = 2.4, h = Math.max(k - Math.abs(p - q), 0) / k; return Math.min(p, q) - h * h * k / 4; }
  edge(a, b) { const d = this.ground(a, b), H = this.hall; return H ? Math.min(d, askew(H.box, a, b)) : d; }
  depth(x, z) { const { x: X, z: Z, c, s } = this.O, dx = x - X, dz = z - Z; return this.edge(dx * c - dz * s, dx * s + dz * c); }
  /** Standing on it, or within m metres? */
  on(x, z, m = 0) { if (!this.near(x, z, m)) return false; const [a, b] = this.local(x, z); return this.edge(a, b) < m || this.plinth(a, b) < m; }
  /** Height of the paving at this place; NaN beside it. */
  floor(x, z) { const { x: X, z: Z, c, s } = this.O, dx = x - X, dz = z - Z; return this.edge(dx * c - dz * s, dx * s + dz * c) > 0 ? NaN : this.y; }
  /** Nobody on foot steps over the parapet, or into the way of the cabins. */
  off(x, z, r, y = this.y) {
    if (!this.near(x, z, 8) || y < this.y - 60) return false; /* a tunnel runs through the mountain far below */ const { x: X, z: Z, c, s } = this.O, dx = x - X, dz = z - Z, a = dx * c - dz * s, b = dx * s + dz * c; if (a < this.O.mouth && Math.abs(this.across(a, b)) < this.O.gate - 1) return false;
    return this.edge(a, b) > -r - .12 && this.plinth(a, b) > -r - .12 || !!this.hall?.shut(x, z, r);
  }
  /** Metres to the left of the road's centre line, near the gate. */
  across(a, b) { const i = this.end, R = this.road, [x, z] = this.at(a, b); return (x - R.x[i]) * R.tz[i] - (z - R.z[i]) * R.tx[i]; }
  /** Is this place inside something the camera cannot be in? */
  hides(x, y, z) { return !!this.hall?.hides(x, y, z); }
  /** Where everyday traffic turns round: in through the gate, once round the middle of the square, and out again. i: lane, 0 is the inner one; p, q: { x, z, tx, tz } where the lanes end and start. */
  turn(i, p, q) {
    const { c: C, s: S, round: [ca, cb, r0, r1, dc] } = this.O, R = i ? r1 : r0, cy = i ? cb + dc : cb, P = [], end = o => { const [a, b] = this.local(o.x, o.z); return { a, b, u: o.tx * C - o.tz * S, v: o.tx * S + o.tz * C }; }, run = (s, e) => { const d = hypot2(e.a - s.a, e.b - s.b), k = d * .42, n = Math.ceil(d / 1.4); for (let j = 0; j < n; j++) { const t = j / n, m = 1 - t, w = [m * m * m, 3 * m * m * t, 3 * m * t * t, t * t * t]; P.push(this.at(w[0] * s.a + w[1] * (s.a + s.u * k) + w[2] * (e.a - e.u * k) + w[3] * e.a, w[0] * s.b + w[1] * (s.b + s.v * k) + w[2] * (e.b - e.v * k) + w[3] * e.b)); } };
    run(end(p), { a: ca, b: cy + R, u: 1, v: 0 }); const n = Math.ceil(R * Math.PI / .9); for (let j = 0; j < n; j++) { const g = j / n * Math.PI; P.push(this.at(ca + Math.sin(g) * R, cy + Math.cos(g) * R)); } run({ a: ca, b: cy - R, u: -1, v: 0 }, end(q)); P.push([q.x, q.z]); return P;
  }
  /** Out in the middle of the square, where cars come round? */
  lane(x, z) { if (!this.near(x, z)) return false; const [a, b] = this.local(x, z), [a0, a1, b0, b1] = this.O.lane; return a > a0 && a < a1 && b > b0 && b < b1; }

  // ---- outlines
  /** Follow the line f = 0 all the way round, from a point near it. */
  static trace(f, a, b, step = .4) {
    const e = 1e-3, g = [0, 0], grad = () => { g[0] = (f(a + e, b) - f(a - e, b)) / (2 * e); g[1] = (f(a, b + e) - f(a, b - e)) / (2 * e); const l = hypot2(g[0], g[1]) || 1; g[0] /= l; g[1] /= l; }, onto = () => { for (let k = 0; k < 6; k++) { grad(); const d = f(a, b); a -= g[0] * d; b -= g[1] * d; } };
    onto(); const P = [[a, b]], [a0, b0] = P[0]; for (let i = 0; i < 4000; i++) { grad(); a -= g[1] * step; b += g[0] * step; onto(); if (i > 8 && hypot2(a - a0, b - b0) < step * .75) break; P.push([a, b]); } return P;
  }
  /** Leave out points that lie within t of the line between their neighbours. */
  static thin(P, t = .02) { const keep = new Uint8Array(P.length); keep[0] = keep[P.length - 1] = 1; const rec = (i, j) => { let m = t, k = 0; const [x0, y0] = P[i], dx = P[j][0] - x0, dy = P[j][1] - y0, l = hypot2(dx, dy) || 1; for (let q = i + 1; q < j; q++) { const d = Math.abs((P[q][0] - x0) * dy - (P[q][1] - y0) * dx) / l; if (d > m) { m = d; k = q; } } if (k) { keep[k] = 1; rec(i, k); rec(k, j); } }; rec(0, P.length - 1); return P.filter((_, i) => keep[i]); }
  /** Places every step metres along a line: { a, b, ta, tb, s }. */
  static walk(P, step, off = 0) { const o = []; let s = 0, next = off; for (let i = 0; i < P.length - 1; i++) { const [a0, b0] = P[i], [a1, b1] = P[i + 1], l = hypot2(a1 - a0, b1 - b0) || 1; while (next <= s + l + 1e-6) { const t = (next - s) / l; o.push({ a: lerp(a0, a1, t), b: lerp(b0, b1, t), ta: (a1 - a0) / l, tb: (b1 - b0) / l, s: next }); next += step; } s += l; } o.len = s; return o; }
  /** The rim of the square on one side (1: towards b, -1: away from it) at a: [b, outward normal]. m: that far inside. */
  rim(a, side, m = 0) { let lo = -2, hi = 40 * side; for (let i = 0; i < 26; i++) { const c = (lo + hi) / 2; this.terrace(a, c) < -m ? lo = c : hi = c; } const e = .01, na = this.terrace(a + e, lo) - this.terrace(a - e, lo), nb = this.terrace(a, lo + e) - this.terrace(a, lo - e), l = hypot2(na, nb); return { a, b: lo, na: na / l, nb: nb / l }; }

  // ---- what both of them are built from
  /** Everything needed to put things up here: colliders go to the world, furniture and people to out. */
  tools(out, smash) {
    const w = this.w, Y = this.y, life = out.life, at = (a, b) => this.at(a, b), T = {
      box: (a, b, v, hx, hz, h, kind = 'stone', y = Y) => { const [x, z] = at(a, b); w.addBox({ x, z, yaw: this.yaw(v), hx, hz, y: y - 1.2, h: h + 1.2, kind }); }, wall: (P, y, h, kind) => { for (let i = 0; i < P.length - 1; i++) w.addWall(...at(...P[i]), ...at(...P[i + 1]), y, h, kind); },
      thing: (t, a, b, v, s = 1, k = 0) => { const [x, z] = at(a, b); return smash(t, x, w.ground(x, z).y, z, this.yaw(v), s, k); }, spot: (a, b, v) => { const [x, z] = at(a, b); return { x, z, yaw: this.yaw(v) }; }, lamp: (a, b, h, r = 0, k = 1, c = 0) => { const [x, z] = at(a, b); out.lamps.push({ x, y: Y + h, z, r, c, k }); },
      // furniture: things a car knocks over
      seat: (a, b, v, o) => life.seats.push({ ...T.spot(a, b, v), h: .45, o }), bench: (a, b, v) => { const o = T.thing('bench', a, b, v), c = Math.cos(v), s = Math.sin(v); for (const u of [-.55, .1, .65]) T.seat(a + c * u, b - s * u, v, o); },
      cafe: (a, b, v, g) => { T.thing('parasol', a, b, 0, 1, v); for (let q = 0; q < 3; q++) { const t = g + q * 2.1, ca = a + Math.sin(t) * .98, cb = b + Math.cos(t) * .98; const o = T.thing('chair', ca, cb, t + Math.PI); const q0 = T.spot(a, b, 0); life.seats.push({ ...T.spot(ca, cb, t + Math.PI), h: .46, cafe: 1, o, t: [q0.x, q0.z, .765, .55] }); } },
      // people: where they stroll and where they stand looking out
      way: (P, r, q = 1) => life.ways.push({ P: P.map(p => at(...p)), r, w: q }), edge: (a0, a1, side, m, st = 6) => { const o = [], c = Math.max(1, Math.round((a1 - a0) / st)); for (let q = 0; q <= c; q++) { const p = this.rim(lerp(a0, a1, q / c), side, m); o.push([p.a, p.b]); } return o; },
      gaze: (a, side = 1, m = .62) => { const p = this.rim(a, side, m); life.view.push(T.spot(p.a, p.b, Math.atan2(p.na, p.nb))); }
    }; return T;
  }
  /** The gate: two pylons beside the road; and the kerb where the asphalt ends. */
  _gate({ box }) {
    const R = this.road, GATE = this.O.gate, i = this.end - 1, G = this.gate = { posts: [1, -1].map(s => this.local(R.x[i] + R.tz[i] * GATE * s, R.z[i] - R.tx[i] * GATE * s)), v: Math.atan2(R.tx[i], R.tz[i]) - this.YAW, mid: this.local(R.x[i], R.z[i]) }; for (const [a, b] of G.posts) box(a, b, G.v, .8, .8, 7.4);
    const k = this.end, side = s => this.local(R.x[k] + R.tz[k] * (R.hw + .12) * s, R.z[k] - R.tx[k] * (R.hw + .12) * s); this.kerb = [side(1), side(-1)]; return G;
  }
  /** Parapets all the way round. kind(p): what stands at this point of the outline, '' for nothing. a, b: a point near the outline to start from. */
  _parapets({ wall }, kind, a, b) {
    const R = this.road, Y = this.y, G = this.gate, loop = Top.trace((a, b) => this.edge(a, b), a, b), n = loop.length; let s0 = 0; while (kind(loop[s0])) s0++; while (!kind(loop[s0 % n])) s0++;
    const runs = []; for (let q = 0; q < n; q++) { const p = loop[(s0 + q) % n], t = kind(p); if (!t) continue; const l = runs.at(-1); if (l && l.kind === t && l.last === q - 1) { l.P.push(p); l.last = q; } else { if (l && l.last === q - 1) { l.P.push(p); } runs.push({ kind: t, P: [p], last: q }); } }
    const ends = runs.flatMap(r => [[r, 0], [r, r.P.length - 1]]); for (const g of G.posts) { let best = null, bd = 9; for (const [r, j] of ends) { const p = r.P[j], d = hypot2(p[0] - g[0], p[1] - g[1]); if (r.kind === 'stone' && d < bd) { bd = d; best = [r, j]; } } if (best) best[1] ? best[0].P.push([...g]) : best[0].P.unshift([...g]); }
    for (const r of runs) { r.P = Top.thin(r.P); delete r.last; wall(r.P, Y, 1.0, 'parapet'); }
    // outside the gate a short wall leads up to the crash barriers
    const j = this.end - 2; for (const [s, g] of [[1, G.posts[0]], [-1, G.posts[1]]]) { const u = (R.hw + 1.2) * s, p = this.local(R.x[j] + R.tz[j] * u, R.z[j] - R.tx[j] * u); runs.push({ kind: 'wing', P: [p, g] }); wall([p, g], R.y[j], 1.0, 'parapet'); } return runs;
  }
  /** Parking bays along the rim from a0 to a1, gap metres away from it. taken: the ones with a car in them. */
  _row(out, a0, a1, side, gap, taken, seed = 5200) {
    const m = Math.floor((a1 - a0) / BAY); for (let q = 0; q < m; q++) { const p = this.rim(a0 + (q + .5) * BAY, side), o = { ...p, gap, w: BAY, l: LONG, first: !q, last: q === m - 1, side }; this.bays.push(o); if (taken.includes(q)) { const d = gap + .35 + 2.3, a = p.a - p.na * d, b = p.b - p.nb * d, [x, z] = this.at(a, b); out.parked.push({ x, y: this.y, z, yaw: this.yaw(Math.atan2(p.na, p.nb)), seed: seed + this.bays.length * 17, kerb: false }); } }
  }
  /** Where a vehicle can wait for somebody who stands at x, z: { x, z, yaw }, or null. len: how long it is, trailer and all; free(x, z): nothing stands there yet.
   *  The nearest bay, its nose to the square; whatever does not fit into a bay waits on the square itself, pointing at the way out. */
  berth(x, z, len, free) {
    let best = null, m = 1e9; const take = (X, Z, yaw) => { const d = hypot2(X - x, Z - z); if (d < m && d > len / 2 + 1.2 && free(X, Z)) { m = d; best = { x: X, z: Z, yaw }; } };
    if (len < LONG + .3) for (const o of this.bays || []) { const d = o.gap + .35 + 2.3; take(...this.at(o.a - o.na * d, o.b - o.nb * d), this.yaw(Math.atan2(-o.na, -o.nb))); } if (best) return best;
    const R = this.road, i = this.end, tx = -R.tx[i], tz = -R.tz[i], { mid, half } = this.O, B = this._solid ||= this.w.boxes.filter(q => this.near(q.x, q.z, 6) && q.y < this.y + 3 && q.y + q.h > this.y + .3), hit = (X, Z) => B.some(q => { const dx = X - q.x, dz = Z - q.z, s = Math.sin(q.yaw), c = Math.cos(q.yaw); return Math.abs(dx * c - dz * s) < q.hx + 1.8 && Math.abs(dx * s + dz * c) < q.hz + 1.8; }); for (let X0 = mid[0] - half[0]; X0 < mid[0] + half[0]; X0 += 3) for (let Z0 = mid[1] - half[1]; Z0 < mid[1] + half[1]; Z0 += 3) { let ok = true; for (let q = -len / 2; ok && q <= len / 2 + .1; q += 1.4) { const X = X0 + tx * q, Z = Z0 + tz * q; ok = this.on(X, Z, -2.2) && !this.hall?.on(X, Z, 9) && !hit(X, Z) && free(X, Z); } if (ok) take(X0, Z0, Math.atan2(tx, tz)); } return best;
  }
  /** Lanterns on the parapet. */
  _lanterns({ lamp }, runs) { this.lanterns = []; for (const r of runs) if (r.kind === 'stone') { const len = Top.walk(r.P, 1e9).len, m = Math.max(1, Math.round(len / 12.8)); r.pier = len / m / 4; for (const p of Top.walk(r.P, len / m, len / m / 2)) { this.lanterns.push([p.a, p.b]); lamp(p.a, p.b, 1.42, 9.5, .75); } } }
  /** Boards along the climb: one at the foot, s metres up the road, and one at each of these heights. from: no other board before that. */
  _boards(s, H, from) {
    const w = this.w, R = this.road; this.boards = []; const board = (s, cell, u = -(R.hw + 2.9)) => { const p = R.point(s, u), y = w.ground(p.x, p.z).y, yaw = Math.atan2(p.tx, p.tz) + Math.PI; this.boards.push({ x: p.x, y, z: p.z, yaw, cell, s }); w.addBox({ x: p.x, z: p.z, yaw, hx: .5, hz: .08, y: y - 1, h: 4, kind: 'metal' }); }; board(s, 0);
    for (const [h, cell] of H) { let q = 0; while (q < R.n - 1 && (R.s[q] < from || R.y[q] < h)) q++; while (Math.abs(R.k[q]) > .012 && q > 8) q--; board(R.s[q], cell); }
  }
}
