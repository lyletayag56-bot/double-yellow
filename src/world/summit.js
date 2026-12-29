// The lookout on top of Mount Orrin, where Summit Road ends: a paved terrace, a deck built out over the drop, a hut and the observatory.
// Pure data and maths: the physics, the people and the renderer all read the same plan. Places are given in the terrace's own frame,
// where a runs east along the crest and b south, out to the view.
import { clamp, lerp, hypot2 } from '../core/math.js';

/** Where that frame stands and how it is turned. tools/world/summit.py levels the ground for it; the paving reaches OUT metres past the level part. */
const OX = -403, OZ = -1309, C = .98058, S = .19612, OUT = 1.6;
export const YAW = Math.atan2(S, C);
/** The viewing deck: a capsule along b. The steps up to the observatory: half width, depth. The gate: half its opening. */
export const DECK = { a: 2, b0: 12, b1: 32, hw: 5.6 }, STEPS = { hw: 3.2, run: 2.4 }, GATE = 9.1;
export const HUT = { a: 37, b: -15.4, hx: 6.6, hz: 3.1, h: 2.7, hatch: -3.7 };
const BAY = 3.2, LONG = 5.2;

export class Summit {
  constructor(world, P) {
    this.w = world; this.y = P.y; this.line = P.line.map(([x, z, r]) => [...this.local(x, z), r + OUT]); const [x, z, r, top] = P.dome, [a, b] = this.local(x, z); this.dome = { a, b, r, lift: top - P.y }; this.road = world.byName['Summit Road'];
    // the asphalt ends at a kerb across the road, a few metres behind the gate
    const R = this.road; let i = R.n - 1; while (i > 1 && this.depth(R.x[i - 1], R.z[i - 1]) < -4.4) i--; this.end = i; this.stop = R.s[i];
  }
  local(x, z) { const dx = x - OX, dz = z - OZ; return [dx * C - dz * S, dx * S + dz * C]; }
  at(a, b) { return [OX + a * C + b * S, OZ - a * S + b * C]; }
  /** Heading of something that looks along local angle v: 0 the view, PI / 2 east. */
  yaw(v) { return v + YAW; }
  near(x, z, m = 0) { return Math.abs(x + 389) < 92 + m && Math.abs(z + 1305) < 54 + m; }

  // ---- the shape, as distances to its edge, negative inside
  terrace(a, b) { let D = 1e9; const L = this.line; for (let i = 0; i < L.length - 1; i++) { const p = L[i], q = L[i + 1], dx = q[0] - p[0], dy = q[1] - p[1], t = clamp(((a - p[0]) * dx + (b - p[1]) * dy) / (dx * dx + dy * dy), 0, 1), d = hypot2(a - p[0] - dx * t, b - p[1] - dy * t) - lerp(p[2], q[2], t); if (d < D) D = d; } return D; }
  deck(a, b) { return hypot2(a - DECK.a, b > DECK.b1 ? b - DECK.b1 : b < DECK.b0 ? DECK.b0 - b : 0) - DECK.hw; }
  edge(a, b) { const p = this.terrace(a, b), q = this.deck(a, b), k = 2.4, h = Math.max(k - Math.abs(p - q), 0) / k; return Math.min(p, q) - h * h * k / 4; }
  plinth(a, b) { return hypot2(a - this.dome.a, b - this.dome.b) - this.dome.r; }
  depth(x, z) { const dx = x - OX, dz = z - OZ; return this.edge(dx * C - dz * S, dx * S + dz * C); }
  /** Standing on it, or within m metres? */
  on(x, z, m = 0) { if (!this.near(x, z, m)) return false; const dx = x - OX, dz = z - OZ, a = dx * C - dz * S, b = dx * S + dz * C; return this.edge(a, b) < m || this.plinth(a, b) < m; }
  /** Height of the paving at this place; NaN beside it. */
  floor(x, z) {
    const dx = x - OX, dz = z - OZ, a = dx * C - dz * S, b = dx * S + dz * C, T = this.dome, p = this.plinth(a, b); if (p < 0) return this.y + T.lift; if (this.edge(a, b) > 0) return NaN;
    return p < STEPS.run && a < T.a && Math.abs(b - T.b) < STEPS.hw ? this.y + T.lift * (1 - p / STEPS.run) : this.y;
  }
  /** Nobody on foot steps over the parapet. */
  off(x, z, r, y = this.y) { if (!this.near(x, z, 8) || y < this.y - 60) return false; /* a tunnel runs through the mountain far below */ const dx = x - OX, dz = z - OZ, a = dx * C - dz * S, b = dx * S + dz * C; if (a < -50) { const u = this.across(a, b); if (Math.abs(u) < GATE - 1) return false; } return this.edge(a, b) > -r - .12 && this.plinth(a, b) > -r - .12; }
  /** Metres to the left of the road's centre line, near the gate. */
  across(a, b) { const i = this.end, R = this.road, [x, z] = this.at(a, b); return (x - R.x[i]) * R.tz[i] - (z - R.z[i]) * R.tx[i]; }

  /** Inside the hut, the observatory or the mast? */
  hides(x, y, z) { if (y > this.y + 24 || y < this.y - 60) return false; const [a, b] = this.local(x, z), T = this.dome, h = y - this.y; return (hypot2(a - T.a, b - T.b) < 6.9 && h < T.lift + 5.2 + Math.sqrt(Math.max(0, 47 - (a - T.a) ** 2 - (b - T.b) ** 2))) || (Math.abs(a - HUT.a) < HUT.hx + .6 && Math.abs(b - HUT.b) < HUT.hz + 2.6 && h < 5.4); }
  /** What there is to see from here, for the brass table and for the names in the view: { t, x, z, up }, up is how high above the ground the name points. */
  places() {
    const on = (n, i, x, z) => { const r = this.w.byName[n]; return r ? { x: r.x[i], z: r.z[i] } : { x, z }; };
    return [{ t: 'Port Lantern', x: 330, z: 1700, up: 40 }, { t: 'Fennimore', x: -110, z: 420 }, { t: 'Whisper Wood', x: 1500, z: -330, up: 26 }, { t: 'Amber Mesa', x: -1560, z: -260 }, { t: 'The Pan', x: -1290, z: 1250, up: 2 }, { t: 'Kettle Lake', x: 760, z: -640, up: 2 }, { t: 'Gull Key', x: 1968, z: 1950 }, { t: 'Longspan Bridge', ...on('Longspan Bridge', 20, 1700, 1500), up: 30 }, { t: 'Saltmarsh Ring', ...on('Saltmarsh Ring', 0, -900, 1700) }];
  }
  /** Where everyday traffic turns round: in through the gate, once round the middle of the terrace, and out again. i: lane, 0 is the inner one; p, q: { x, z, tx, tz } where the lanes end and start. */
  turn(i, p, q) {
    const R = i ? 8.2 : 5.6, ca = 4, cb = i ? -2 : -2.2, P = [], end = o => { const [a, b] = this.local(o.x, o.z); return { a, b, u: o.tx * C - o.tz * S, v: o.tx * S + o.tz * C }; }, run = (s, e) => { const d = hypot2(e.a - s.a, e.b - s.b), k = d * .42, n = Math.ceil(d / 1.4); for (let j = 0; j < n; j++) { const t = j / n, m = 1 - t, w = [m * m * m, 3 * m * m * t, 3 * m * t * t, t * t * t]; P.push(this.at(w[0] * s.a + w[1] * (s.a + s.u * k) + w[2] * (e.a - e.u * k) + w[3] * e.a, w[0] * s.b + w[1] * (s.b + s.v * k) + w[2] * (e.b - e.v * k) + w[3] * e.b)); } };
    run(end(p), { a: ca, b: cb + R, u: 1, v: 0 }); const n = Math.ceil(R * Math.PI / .9); for (let j = 0; j < n; j++) { const g = j / n * Math.PI; P.push(this.at(ca + Math.sin(g) * R, cb + Math.cos(g) * R)); } run({ a: ca, b: cb - R, u: -1, v: 0 }, end(q)); P.push([q.x, q.z]); return P;
  }

  /** Out in the middle of the terrace, where cars come round? */
  lane(x, z) { if (!this.near(x, z)) return false; const [a, b] = this.local(x, z); return a > -62 && a < 14.5 && b > -14.5 && b < 9.5; }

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
  /** The rim of the terrace above (side -1) or below (side 1) a: [b, outward normal]. m: that far inside. */
  rim(a, side, m = 0) { let lo = -2, hi = 40 * side; for (let i = 0; i < 26; i++) { const c = (lo + hi) / 2; this.terrace(a, c) < -m ? lo = c : hi = c; } const e = .01, na = this.terrace(a + e, lo) - this.terrace(a - e, lo), nb = this.terrace(a, lo + e) - this.terrace(a, lo - e), l = hypot2(na, nb); return { a, b: lo, na: na / l, nb: nb / l }; }

  /** Everything that stands up here. Colliders go to the world, furniture and people to out; the renderer reads what is left in this. */
  build(out, { smash }) {
    const w = this.w, Y = this.y, R = this.road, T = this.dome, life = out.life, at = (a, b) => this.at(a, b), box = (a, b, v, hx, hz, h, kind = 'stone', y = Y) => { const [x, z] = at(a, b); w.addBox({ x, z, yaw: this.yaw(v), hx, hz, y: y - 1.2, h: h + 1.2, kind }); }, wall = (P, y, h, kind) => { for (let i = 0; i < P.length - 1; i++) w.addWall(...at(...P[i]), ...at(...P[i + 1]), y, h, kind); };
    const thing = (t, a, b, v, s = 1, k = 0) => { const [x, z] = at(a, b); return smash(t, x, w.ground(x, z).y, z, this.yaw(v), s, k); }, spot = (a, b, v) => { const [x, z] = at(a, b); return { x, z, yaw: this.yaw(v) }; }, lamp = (a, b, h, r = 0, k = 1, c = 0) => { const [x, z] = at(a, b); out.lamps.push({ x, y: Y + h, z, r, c, k }); };
    // the gate: two pylons beside the road
    const i = this.end - 1, G = this.gate = { posts: [1, -1].map(s => this.local(R.x[i] + R.tz[i] * GATE * s, R.z[i] - R.tx[i] * GATE * s)), v: Math.atan2(R.tx[i], R.tz[i]) - YAW, mid: this.local(R.x[i], R.z[i]) }; for (const [a, b] of G.posts) box(a, b, G.v, .8, .8, 7.4);
    const k = this.end, side = s => this.local(R.x[k] + R.tz[k] * (R.hw + .12) * s, R.z[k] - R.tx[k] * (R.hw + .12) * s); this.kerb = [side(1), side(-1)];

    // parapets: stone round the terrace, glass round the deck, a railing round the observatory
    const E = (a, b) => this.edge(a, b), loop = Summit.trace(E, -40, 17), kind = ([a, b]) => this.plinth(a, b) < 0 || (a < -48 && Math.abs(this.across(a, b)) < GATE) ? '' : this.deck(a, b) < this.terrace(a, b) - .4 ? 'glass' : 'stone', n = loop.length; let s0 = 0; while (kind(loop[s0])) s0++; while (!kind(loop[s0 % n])) s0++;
    const runs = []; for (let q = 0; q < n; q++) { const p = loop[(s0 + q) % n], t = kind(p); if (!t) continue; const l = runs.at(-1); if (l && l.kind === t && l.last === q - 1) { l.P.push(p); l.last = q; } else { if (l && l.last === q - 1) { l.P.push(p); } runs.push({ kind: t, P: [p], last: q }); } }
    const ends = runs.flatMap(r => [[r, 0], [r, r.P.length - 1]]); for (const g of G.posts) { let best = null, bd = 9; for (const [r, j] of ends) { const p = r.P[j], d = hypot2(p[0] - g[0], p[1] - g[1]); if (r.kind === 'stone' && d < bd) { bd = d; best = [r, j]; } } if (best) best[1] ? best[0].P.push([...g]) : best[0].P.unshift([...g]); }
    for (const r of runs) { r.P = Summit.thin(r.P); delete r.last; wall(r.P, Y, 1.0, 'parapet'); }
    // outside the gate a short wall leads up to the crash barriers
    const j = this.end - 2; for (const [s, g] of [[1, G.posts[0]], [-1, G.posts[1]]]) { const u = (R.hw + 1.2) * s, p = this.local(R.x[j] + R.tz[j] * u, R.z[j] - R.tx[j] * u); runs.push({ kind: 'wing', P: [p, g] }); wall([p, g], R.y[j], 1.0, 'parapet'); }
    // the plinth: outside the terrace it carries a railing, inside it is a low wall with the steps in it
    const ring = Array.from({ length: 241 }, (_, q) => { const g = q / 240 * Math.PI * 2; return [T.a - Math.cos(g) * T.r, T.b + Math.sin(g) * T.r]; }), cut = f => { const o = []; let c = null; for (const p of ring) { if (f(p)) { c ||= []; c.push(p); } else if (c) { if (c.length > 1) o.push(c); c = null; } } if (c?.length > 1) o.push(c); return o; };
    for (const P of cut(p => E(...p) > -.1)) { const Q = Summit.thin(P); runs.push({ kind: 'rail', P: Q, lift: T.lift }); wall(Q, Y + T.lift, 1.0, 'rail'); } this.brink = cut(p => E(...p) <= .3 && Math.abs(p[1] - T.b) > STEPS.hw - .2).map(P => Summit.thin(P)); for (const P of this.brink) wall(P, Y, T.lift - .1, 'stone'); this.runs = runs;
    const sx = T.a - Math.sqrt(T.r ** 2 - STEPS.hw ** 2) - STEPS.run; this.bollards = [-2.33, -.78, .78, 2.33].map(q => [sx - .7, T.b + q]); for (const [a, b] of this.bollards) box(a, b, 0, .14, .14, .95);
    // the observatory, its mast, the hut, and the table with the names of what you see at the tip of the deck
    this.drum = { r: 6.4, h: 5.2 }; for (let q = 0; q < 4; q++) box(T.a, T.b, q * Math.PI / 4, this.drum.r, this.drum.r * .4142, 9, 'stone', Y + T.lift); this.mast = [T.a + 2.5, T.b - 11.4]; box(...this.mast, 0, .5, .5, 16, 'metal', Y + T.lift); box(HUT.a, HUT.b, 0, HUT.hx, HUT.hz, 4.6, 'wood'); this.posts = [-6.2, -1.1, 3.0, 6.2].map(a => [HUT.a + a, HUT.b + HUT.hz + 2.3]); for (const [a, b] of this.posts) box(a, b, 0, .1, .1, 2.6, 'wood');
    this.table = [DECK.a, 34.4]; box(...this.table, 0, .72, .72, .95);

    // parking: along the north wall, and facing the view with a footpath in between
    this.bays = []; const row = (a0, a1, side, gap, taken) => { const m = Math.floor((a1 - a0) / BAY); for (let q = 0; q < m; q++) { const p = this.rim(a0 + (q + .5) * BAY, side), o = { ...p, gap, w: BAY, l: LONG, first: !q, last: q === m - 1, side }; this.bays.push(o); if (taken.includes(q)) { const d = gap + .35 + 2.3, a = p.a - p.na * d, b = p.b - p.nb * d, [x, z] = at(a, b); out.parked.push({ x, y: Y, z, yaw: this.yaw(Math.atan2(p.na, p.nb)), seed: 5200 + this.bays.length * 17, kerb: false }); } } };
    row(-38, 22, -1, 1.5, [0, 2, 3, 6, 9, 10, 13, 16]); row(-40, -11, 1, 3.6, [0, 1, 5]); row(15.5, 41, 1, 3.6, [6]);

    // the double yellow line does not stop with the road: it runs on across the paving and out to the tip of the deck
    const L = this.yellow = [], p0 = this.local(R.x[R.n - 1], R.z[R.n - 1]), H = Math.atan2(R.tx[R.n - 1], R.tz[R.n - 1]) - YAW, hx = Math.sin(H), hy = Math.cos(H), RAD = 15, tan = RAD * Math.tan(H / 2), t1 = (DECK.a - p0[0]) / hx, ca = DECK.a, cb = p0[1] + hy * t1; // H: how far it still has to turn to point down the deck
    for (let s = this.stop; s < R.length; s += 1.5) { const p = R.point(s); L.push(this.local(p.x, p.z)); } for (let s = 0; s < t1 - tan; s += 1.5) L.push([p0[0] + hx * s, p0[1] + hy * s]); for (let q = 0; q <= 14; q++) { const g = H * (1 - q / 14); L.push([ca - RAD + Math.cos(g) * RAD, cb + tan - Math.sin(g) * RAD]); } for (let b = cb + tan + 1.5; b < 33; b += 1.5) L.push([ca, b]); L.push([ca, 33]);

    // lanterns on the parapet, strips of light round the deck
    this.lanterns = []; for (const r of runs) if (r.kind === 'stone') { const len = Summit.walk(r.P, 1e9).len, m = Math.max(1, Math.round(len / 12.8)); r.pier = len / m / 4; for (const p of Summit.walk(r.P, len / m, len / m / 2)) { this.lanterns.push([p.a, p.b]); lamp(p.a, p.b, 1.42, 9.5, .75); } }
    for (const g of G.posts) lamp(g[0], g[1], 5.4, 12, .9); for (const b of [18, 23, 28]) for (const u of [-5.4, 5.4]) lamp(DECK.a + u, b, .16, 3.6, .3); for (const q of [-4.4, 0, 4.4]) lamp(HUT.a + q, HUT.b + HUT.hz + 1.2, 2.45, 7.5, .85); this.sconces = [[sx - .2, T.b - 3.9], [sx - .2, T.b + 3.9]]; for (const [a, b] of this.sconces) { lamp(a, b, 3.1, 9, .7); box(a, b, 0, .16, .16, 3); }

    // furniture: things a car knocks over
    const seat = (a, b, v, o) => life.seats.push({ ...spot(a, b, v), h: .45, o }), bench = (a, b, v) => { const o = thing('bench', a, b, v), c = Math.cos(v), s = Math.sin(v); for (const u of [-.55, .1, .65]) seat(a + c * u, b - s * u, v, o); };
    const cafe = (a, b, v, g) => { thing('parasol', a, b, 0, 1, v); for (let q = 0; q < 3; q++) { const t = g + q * 2.1, ca = a + Math.sin(t) * .98, cb = b + Math.cos(t) * .98; const o = thing('chair', ca, cb, t + Math.PI); life.seats.push({ ...spot(ca, cb, t + Math.PI), h: .46, cafe: 1, o }); } };
    cafe(28.6, -7.0, 0, .3); cafe(32.9, -6.7, 2, 1.5); cafe(37.2, -7.0, 0, 2.2); cafe(41.6, -6.7, 2, .9);
    for (const [a, m] of [[-7.4, 4.6], [11.6, 4.6], [-46, 3.1], [46, 3.1]]) { const p = this.rim(a, 1, m); bench(p.a, p.b, Math.atan2(p.na, p.nb)); } bench(59.4, 4.4, Math.PI / 2 + .55); for (const [a, b, v] of [[T.a - 6.2, T.b + 10.4, .1], [T.a + 6.4, T.b + 10.3, .55]]) bench(a, b, v);
    for (const [a, b] of [[29.4, -11.3], [44.6, -11.3], [26.2, -17.6], [-10.2, 13.6], [14.4, 13.7], [sx - .4, T.b - 5.6], [sx - .4, T.b + 5.6]]) thing('planter', a, b, 0, 1, 0); for (const [a, b] of [[27.2, -11.2], [9.4, 14.6], [-41.5, 11.6], [55.5, -11.4]]) thing('bin', a, b, 0);
    this.scopes = []; for (const [a, b, v] of [[-8.6, 0, 0], [12.6, 0, 0], [-43.4, 0, 0], [43.4, 0, 0], [DECK.a - 4.7, 27, -.9], [DECK.a + 4.7, 27, .9]]) { const p = b ? { a, b } : this.rim(a, 1, .85), f = b ? v : Math.atan2(this.rim(a, 1).na, this.rim(a, 1).nb); thing('scope', p.a, p.b, f); }

    // people: where they stroll, sit, chat, queue for soup, and stand looking out
    const way = (P, r, q = 1) => life.ways.push({ P: P.map(p => at(...p)), r, w: q }), edge = (a0, a1, side, m, st = 6) => { const o = [], c = Math.max(1, Math.round((a1 - a0) / st)); for (let q = 0; q <= c; q++) { const p = this.rim(lerp(a0, a1, q / c), side, m); o.push([p.a, p.b]); } return o; };
    way(edge(-52, 53, 1, 1.95), .85, 1.0); way([[DECK.a - 3.4, 14.6], [DECK.a - 3.4, 30.2], [DECK.a - 2.2, 32.2], [DECK.a + 2.2, 32.2], [DECK.a + 3.4, 30.2], [DECK.a + 3.4, 14.6]], .8, 1.1);
    way([[-31, -12.8], [25.5, -12.4], [28.4, -9.3], [45.4, -9.2], [sx - 2.6, T.b + .2]], 1.05, .8); way([[-9.4, -12.7], [-9.4, this.rim(-9.4, 1, 1.95).b]], 1.2, .5); way([[49, -9.1], [49, this.rim(49, 1, 1.95).b]], 1.2, .5);
    way([[sx - 2.6, T.b + .2], [T.a - 10.6, T.b], ...Array.from({ length: 15 }, (_, q) => { const g = (q + 1) / 16 * Math.PI * 2; return [T.a - Math.cos(g) * 10.2, T.b + Math.sin(g) * 10.2]; }), [T.a - 10.6, T.b]], .8, .6);
    const hatch = HUT.a + HUT.hatch, hb = HUT.b + HUT.hz; life.sell.push({ ...spot(hatch, hb - .72, 0), role: 'vendor', o: null, kind: 'kiosk', q: [[-.35, 1.0], [.65, 1.05], [.1, 1.95], [-.1, 2.8]].map(([u, f]) => spot(hatch + u, hb + f, Math.PI)) });
    for (const [a, b, m] of [[15.2, 12.2, 3], [-14.2, -13.4, 2], [24.2, -9.8, 3], [DECK.a + 1.4, 24.5, 2], [-46.8, 5.2, 3], [56.6, 6.4, 2], [T.a + .4, T.b + 12.4, 2]]) life.talk.push({ ...spot(a, b, 0), n: m });
    life.view = []; const gaze = (a, m = .62) => { const p = this.rim(a, 1, m); life.view.push(spot(p.a, p.b, Math.atan2(p.na, p.nb))); }; for (const a of [-49.5, -34, -32.8, -27.2, -20.6, -19.4, -12.4, -6.2, 10.4, 17.4, 18.7, 24.6, 30.1, 31.2, 38.4, 50.5]) gaze(a); for (const [a, b, v] of [[DECK.a - 5, 20.5, -1.4], [DECK.a - 5, 24.1, -1.2], [DECK.a + 5, 22.2, 1.4], [DECK.a + 5, 23.1, 1.3], [DECK.a + 5, 30.4, 1.1], ...[-1.25, -.62, .5, .78].map(g => [DECK.a + Math.sin(g) * 5, DECK.b1 + Math.cos(g) * 5, g])]) life.view.push(spot(a, b, v));

    // flags in the wind beside the gate; boards along the climb
    this.flags = [-59.6, -56.4, -52.6, -48.4, -44].map((a, q) => { const p = this.rim(a, 1, -.05); return { a: p.a, b: p.b, k: q }; });
    this.boards = []; const board = (s, cell, u = -(R.hw + 2.9)) => { const p = R.point(s, u), y = w.ground(p.x, p.z).y, yaw = Math.atan2(p.tx, p.tz) + Math.PI; this.boards.push({ x: p.x, y, z: p.z, yaw, cell }); w.addBox({ x: p.x, z: p.z, yaw, hx: .5, hz: .08, y: y - 1, h: 4, kind: 'metal' }); }; board(2735, 0); for (const [h, cell] of [[300, 1], [400, 2], [500, 3]]) { let q = 0; while (q < R.n - 1 && (R.s[q] < 2764 || R.y[q] < h)) q++; while (Math.abs(R.k[q]) > .012 && q > 8) q--; board(R.s[q], cell); }
    return this;
  }
}
