// The lane network: every lane as a smooth track, every way through every junction, which of those ways cross,
// who gives way to whom, and the traffic light clock. Pure data and maths, built from the road graph.
import { clamp, lerp, hypot2, wrapPi } from '../core/math.js';

/** Speed limits in km/h. The boulevard is the highway's stretch through town. */
export const LIMIT = { street: 50, boulevard: 60, main: 80, pass: 60, highway: 100, dirt: 40, circuit: 80, runway: 80 };
/** Lane centres, measured from the middle of the road; 0 is the inner lane. They match the painted lines. */
export const laneOffsets = r => r.type === 'highway' ? [1, 3, 5].map(k => (r.hw - .6) / 6 * k) : r.type === 'street' ? [1.85, 5.45] : r.dirt ? [2.62] : [.5, 1.5].map(k => (r.hw - .42) / 2 * k);
export const STOP = 6.2, ZEBRA = [2.2, 5.0]; // metres beyond the kerb line of the road being crossed: where cars stop, where people walk

// ---- traffic lights: x is traffic along the streets, z along the avenues
export const CYCLE = 48, AMBER = 3, CLEAR = 1.5, WALK = [5.5, 15]; // people start to cross in the first seconds of green; then the man flashes, then stands
/** 0 green, 1 amber, 2 red for one axis of a signalled junction at clock t. left: seconds until it changes. */
export function light(sig, axis, t, o = {}) {
  let p = (t + sig.off) % CYCLE; if (p < 0) p += CYCLE; const g = axis === 'x' ? sig.gx : CYCLE - 2 * (AMBER + CLEAR) - sig.gx; if (axis !== 'x') { p -= sig.gx + AMBER + CLEAR; if (p < 0) p += CYCLE; }
  o.state = p < g ? 0 : p < g + AMBER ? 1 : 2; o.left = p < g ? g - p : p < g + AMBER ? g + AMBER - p : CYCLE - p; o.since = p; o.green = g; return o;
}

/** A path with position, heading, height, camber, curvature and a comfortable speed at every metre of it. */
export class Track {
  constructor() { this.cars = []; /* front wheels here */ this.tails = new Set(); /* front wheels already on the next stretch */ this.moving = new Set(); /* on their way into the lane beside */ this.len = 0; this.n = 0; }
  /** P: [[x, z]...]; t0/t1: headings at the ends. */
  shape(P, t0, t1) {
    const n = this.n = P.length, f = () => new Float32Array(n), x = this.x = f(), z = this.z = f(), tx = this.tx = f(), tz = this.tz = f(), S = this.S = f(), k = this.k = f(); for (let i = 0; i < n; i++) { x[i] = P[i][0]; z[i] = P[i][1]; if (i) S[i] = S[i - 1] + hypot2(x[i] - x[i - 1], z[i] - z[i - 1]); } this.len = S[n - 1];
    for (let i = 0; i < n; i++) { // heading of the circle through three neighbours: exact on arcs, however uneven the spacing
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), h1 = S[i] - S[a], h2 = S[b] - S[i]; let X, Z; if (h1 && h2) { const w = h2 / (h1 + h2); X = (x[i] - x[a]) / h1 * w + (x[b] - x[i]) / h2 * (1 - w); Z = (z[i] - z[a]) / h1 * w + (z[b] - z[i]) / h2 * (1 - w); } else { X = x[b] - x[a]; Z = z[b] - z[a]; } const l = hypot2(X, Z) || 1; tx[i] = X / l; tz[i] = Z / l; }
    if (t0) { tx[0] = t0[0]; tz[0] = t0[1]; } if (t1) { tx[n - 1] = t1[0]; tz[n - 1] = t1[1]; }
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); k[i] = wrapPi(Math.atan2(tx[b], tz[b]) - Math.atan2(tx[a], tz[a])) / Math.max(.5, S[b] - S[a]); } return this;
  }
  /** vmax: limit in m/s, lat: sideways acceleration drivers find comfortable. */
  pace(vmax, lat, brake = 1.7) { const n = this.n, v = this.v = new Float32Array(n); for (let i = 0; i < n; i++) v[i] = Math.min(vmax, Math.sqrt(lat / (Math.abs(this.k[i]) + 1e-5))); for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] * v[i + 1] + 2 * brake * (this.S[i + 1] - this.S[i]))); this.top = vmax; return this; }
  /** No faster than top between s0 and s1, and easing off in time for it. */
  calm(s0, s1, top) { const { v, S, n } = this; for (let i = 0; i < n; i++) if (S[i] >= s0 && S[i] <= s1) v[i] = Math.min(v[i], top); for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] * v[i + 1] + 2 * 1.7 * (S[i + 1] - S[i]))); }
  /** Heights are read from the world the first time somebody drives here. */
  level(world) { const n = this.n, y = this.y = new Float32Array(n), b = this.b = new Float32Array(n), g = {}; let h = this.hint ?? 1e9; for (let i = 0; i < n; i++) { const x = this.x[i], z = this.z[i], c = world.ground(x, z, h + 2, g).y, l = world.ground(x + this.tz[i] * .8, z - this.tx[i] * .8, c + 1.5, g).y, r = world.ground(x - this.tz[i] * .8, z + this.tx[i] * .8, c + 1.5, g).y; y[i] = Math.abs(l - r) < .5 ? (l + r) / 2 : c; b[i] = Math.abs(l - r) < .5 ? (l - r) / 1.6 : 0; h = c; } return this; }
  find(s) { const S = this.S, n = this.n; let i = clamp(s / this.len * (n - 1) | 0, 0, n - 2); while (i > 0 && S[i] > s) i--; while (i < n - 2 && S[i + 1] <= s) i++; return i; }
  at(s, o) {
    const i = this.find(s), j = i + 1, h = this.S[j] - this.S[i] || 1, t = clamp((s - this.S[i]) / h, 0, 1), t2 = t * t, t3 = t2 * t, a = 2 * t3 - 3 * t2 + 1, b = (t3 - 2 * t2 + t) * h, c = 3 * t2 - 2 * t3, d = (t3 - t2) * h, X = this.x, Z = this.z, TX = this.tx, TZ = this.tz;
    o.x = a * X[i] + b * TX[i] + c * X[j] + d * TX[j]; o.z = a * Z[i] + b * TZ[i] + c * Z[j] + d * TZ[j]; let tx = lerp(TX[i], TX[j], t), tz = lerp(TZ[i], TZ[j], t); const l = hypot2(tx, tz) || 1; o.tx = tx / l; o.tz = tz / l; o.i = i; o.t = t; if (this.y) { o.y = lerp(this.y[i], this.y[j], t); o.b = lerp(this.b[i], this.b[j], t); } return o;
  }
  speed(s) { const i = this.find(s), t = clamp((s - this.S[i]) / (this.S[i + 1] - this.S[i] || 1), 0, 1); return lerp(this.v[i], this.v[i + 1], t); }
}
const RANK = { highway: 3, main: 2, pass: 2, street: 2, dirt: 0, circuit: 0, runway: 0 };

export class Network {
  constructor(world) {
    this.w = world; this.lanes = []; this.J = new Map(); for (const n of world.nodes) this.J.set(n, this._junction(n)); for (const J of this.J.values()) this._trims(J);
    for (const e of world.edges) for (const fwd of [true, false]) { const A = this.arm(e, fwd ? 'a' : 'b'), B = this.arm(e, fwd ? 'b' : 'a'), off = laneOffsets(e.r), room = e.len - A.trim - B.trim, cut = room < 14 ? Math.max(.2, (e.len - 14) / (A.trim + B.trim)) : 1; if (cut < 1) { A.trim *= cut; B.trim *= cut; } const set = off.map((u, i) => { const L = new Track(); Object.assign(L, { id: this.lanes.length, e, r: e.r, fwd, i, u, from: A, to: B, side: null, next: null, lane: true }); this.lanes.push(L); return L; }); for (const L of set) L.side = set; A.out = set; B.inn = set; }
    for (const L of this.lanes) L.limit = this.limit(L.e) / 3.6;
  }
  /** km/h */
  limit(e) { return e.r.type === 'highway' && e.a.city && e.b.city ? LIMIT.boulevard : LIMIT[e.r.type]; }
  arm(e, end) { return this.J.get(e[end]).arms.find(a => a.e === e && a.away === (end === 'a' ? 1 : -1)); }
  _junction(n) {
    const J = { n, x: n.x, z: n.z, city: n.city, ways: null, sig: null }; J.arms = (n.out || []).map(o => { const r = o.e.r; return { J, e: o.e, r, away: o.fwd ? 1 : -1, s0: r.s[o.fwd ? o.e.i0 : o.e.i1], trim: 8, inn: [], out: [] }; });
    for (const a of J.arms) { const p = this.on(a, 12); a.axis = Math.abs(p.x - n.x) > Math.abs(p.z - n.z) ? 'x' : 'z'; }
    // the road that runs straight on through has priority; whoever comes from the side stops first
    const through = J.arms.filter(a => J.arms.some(b => b !== a && b.r === a.r)).map(a => a.r); J.main = through.sort((a, b) => RANK[b.type] - RANK[a.type] || b.hw - a.hw)[0] || null;
    // the quiet streets at the top of the hill have all-way stops, everything else in town has lights
    if (n.city && J.arms.length > 2 && n.z < 1285 && Math.abs(n.x - 270) > 61) J.all = true; else if (n.city && J.arms.length > 2) { const blvd = J.arms.some(a => a.r.type === 'highway'); J.sig = { gx: blvd ? 20 : 19, off: (((-n.x / 14 + (n.z === 1560 ? 0 : 17 + n.z / 9)) % CYCLE) + CYCLE) % CYCLE }; } if (n.dead && this.w.summit?.near(n.x, n.z)) J.turn = this.w.summit; /* the one dead end where cars turn round and come back */ return J;
  }
  /** Point on an arm, d metres out from the middle of the junction. */
  on(a, d, u = 0) { return a.r.point(a.s0 + a.away * d, u, {}); }
  /** How far back from the middle each arm's lanes end. */
  _trims(J) {
    if (J.city) { for (const a of J.arms) { const o = J.arms.filter(b => b.axis !== a.axis); a.trim = (o.length ? Math.max(...o.map(b => b.r.hw)) : a.r.hw) + STOP; } if (J.arms.every(a => a.r.type === 'street' || a.r.type === 'highway')) return; }
    const near = (b, x, z) => { let m = 1e9; for (let d = 0; d < 64; d += 4) { const p = this.on(b, d), q = this.on(b, d + 4), dx = q.x - p.x, dz = q.z - p.z, t = clamp(((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz || 1), 0, 1); m = Math.min(m, hypot2(x - p.x - dx * t, z - p.z - dz * t)); } return m; };
    for (const a of J.arms) { const minor = J.main && a.r !== J.main, o = J.arms.filter(b => b.r !== a.r); let d = 4; for (; d < Math.min(46, a.e.len * .4); d += .5) { const p = this.on(a, d); if (o.every(b => near(b, p.x, p.z) > (minor ? b.r.hw + 2.4 : b.r.hw * .5 + 8))) break; } a.trim = d; }
    // and far enough for the corner itself, from the outer lane round into the outer lane of the road on the right; roads bend as they arrive, so settle it in a few rounds
    for (let k = 0; k < 6; k++) {
      for (const a of J.arms) for (const b of J.arms) { if (a === b || a.r === b.r) continue; const p = this.on(a, a.trim), q = this.on(b, b.trim), ax = -p.tx * a.away, az = -p.tz * a.away, bx = q.tx * b.away, bz = q.tz * b.away, phi = wrapPi(Math.atan2(bx, bz) - Math.atan2(ax, az)); if (Math.abs(phi) < .5 || Math.abs(phi) > 2.7) continue; const right = phi < 0, oa = laneOffsets(a.r), ob = laneOffsets(b.r), ua = right ? oa.at(-1) : oa[0], ub = right ? ob.at(-1) : ob[0], X = p.x - az * ua, Z = p.z + ax * ua, x = q.x - bz * ub, z = q.z + bx * ub, C = ax * bz - az * bx, dx = x - X, dz = z - Z, u = (dx * bz - dz * bx) / (C || 1e-9), v = (dx - ax * u) * bx + (dz - az * u) * bz, t = Math.min(26, (right ? 9 : 11) * Math.tan(Math.abs(phi) / 2)); if (u < t) a.need = Math.max(a.need || 0, t - u); if (v < t) b.need = Math.max(b.need || 0, t - v); }
      let most = 0; for (const a of J.arms) if (a.need) { most = Math.max(most, a.need); a.trim = Math.max(a.trim, Math.min(a.trim + a.need, 46, a.e.len * .42)); a.need = 0; } if (most < .3) break;
    }
  }
  /** Lane geometry is made when first needed. */
  lane(L) {
    if (L.n) return L; const { r, e, fwd, u } = L, a = L.from.trim, b = e.len - L.to.trim, S0 = r.s[e.i0], U = fwd ? -u : u, pts = [], put = (q, i) => { const p = i === undefined ? r.point(S0 + q, U, {}) : { x: r.x[i] + r.tz[i] * U, z: r.z[i] - r.tx[i] * U }; pts.push([p.x, p.z]); };
    const s0 = fwd ? a : e.len - b, s1 = fwd ? b : e.len - a; put(s0); for (let k = 0; k < r.n; k++) { const i = (e.i0 + k) % r.n; let q = r.s[i] - S0; if (q < 0) q += r.length; if (q > s1 - 1.2) break; if (q > s0 + 1.2) put(q, i); if (k && i === e.i1) break; /* a ring road with one junction ends where it starts */ } put(s1); if (!fwd) pts.reverse();
    const t = (q, s) => { const p = r.point(S0 + q, 0, {}); return [p.tx * s, p.tz * s]; }, h = fwd ? 1 : -1; L.shape(pts, t(fwd ? s0 : s1, h), t(fwd ? s1 : s0, h)); L.hint = r.y[fwd ? e.i0 : e.i1]; L.pace(L.limit, r.type === 'pass' ? 2.6 : 2.3); if (L.to.J.turn || L.from.J.turn) L.calm(L.to.J.turn ? L.len - 26 : 0, L.to.J.turn ? L.len : 26, 7); return L;
  }
  use(T) { if (!T.y) T.level(this.w); return T; }
  /** Every way through a junction, with the places where two of them meet. */
  ways(J) {
    if (J.ways) return J.ways; const W = J.ways = []; for (const a of J.arms) for (const L of a.inn) { this.lane(L); L.next = []; }
    const add = (L, M, kind, o = {}) => { this.lane(M); const p = L.n - 1, A = { x: L.x[p], z: L.z[p], tx: L.tx[p], tz: L.tz[p] }, B = { x: M.x[0], z: M.z[0], tx: M.tx[0], tz: M.tz[0] }, T = new Track(); Object.assign(T, { J, from: L, to: M, kind, arm: L.to, exit: M.from, axis: L.to.axis, conf: [], sib: [], merge: [], ...o }); if (L.r === M.r && L.fwd === M.fwd) this._along(T, L, M); else T.shape(o.P ? o.P(A, B) : bend(A, B, o.R || (kind === 'R' ? J.city ? 8 : 12 : 11)), [A.tx, A.tz], [B.tx, B.tz]); T.pace(o.P ? 5.6 : Math.min(L.limit, M.limit), o.P ? 1.9 : 2.5); T.hint = L.hint2 ?? J.n.y; T.minR = 1 / Math.max(1e-3, ...Array.from(T.k, Math.abs)); W.push(T); L.next.push(T); return T; };
    for (const a of J.arms) { if (!a.inn.length) continue; const n = a.inn.length, yaw = (T, i) => Math.atan2(T.tx[i], T.tz[i]); for (const b of J.arms) { if (b === a || !b.out.length) continue; const m = b.out.length; this.lane(b.out[0]); const phi = wrapPi(yaw(b.out[0], 0) - yaw(a.inn[0], a.inn[0].n - 1)), kind = a.r === b.r && a.away !== b.away || (Math.abs(phi) < .62 && !J.arms.some(c => c !== a && c.r === a.r)) ? 'S' : Math.abs(phi) > 2.75 ? 'U' : phi > 0 ? 'L' : 'R'; if (kind === 'U') continue;
        if (kind === 'S') for (let i = 0; i < n; i++) add(a.inn[i], b.out[Math.min(i, m - 1)], 'S'); else if (kind === 'L') add(a.inn[0], b.out[0], 'L'); else { add(a.inn[n - 1], b.out[m - 1], 'R'); if (n > 1) add(a.inn[n - 2], b.out[Math.max(0, m - 2)], 'R', { R: 13.5, long: true }); } /* long vehicles swing wide from the next lane in */ } }
    if (J.turn) { const a = J.arms[0]; a.inn.forEach((L, i) => add(L, a.out[i], 'L', { P: (p, q) => J.turn.turn(i, p, q) })); }
    // nobody may be left on a lane that goes nowhere
    for (const a of J.arms) for (const L of a.inn) if (!L.next.some(t => !t.long)) { const near = a.inn.filter(o => o.next.some(t => !t.long)).sort((p, q) => Math.abs(p.i - L.i) - Math.abs(q.i - L.i))[0]; if (near) for (const t of near.next.filter(t => !t.long)) { const o = t.exit.out, i = clamp(t.to.i + Math.sign(L.i - near.i), 0, o.length - 1); add(L, o[i], t.kind); } }
    for (const T of W) { const pr = !J.main || T.arm.r === J.main; T.rank = J.sig || J.all ? 0 : (pr ? 0 : 2) + (T.kind === 'L' ? pr ? 1 : 2 : T.kind === 'S' && !pr ? 1 : 0); T.stop = !J.sig && !J.all && !!J.main && !pr && J.arms.length > 2; T.zebra = J.city && J.arms.length > 2; }
    if (!J.turn) for (let i = 0; i < W.length; i++) for (let j = i + 1; j < W.length; j++) this._meet(W[i], W[j]);
    // where a car waits for a gap: just short of the first path it must give way to
    for (const T of W) { let h = 1e9; for (const c of T.conf) if (this.yields(T, c.k) && c.s0 < h) h = c.s0; T.hold = h < 1e9 ? Math.max(0, h - .5) : null; }
    return W;
  }
  _along(T, L, M) { const r = L.r, n = L.n - 1, S0 = r.s[L.e.i0], a = L.fwd ? S0 + L.e.len - L.to.trim : S0 + L.to.trim, d = L.to.trim + M.from.trim, U = L.fwd ? -L.u : L.u, pts = [[L.x[n], L.z[n]]], m = Math.max(2, Math.round(d / 4)); for (let k = 1; k < m; k++) { const p = r.point(a + (L.fwd ? 1 : -1) * d * k / m, U, {}); pts.push([p.x, p.z]); } pts.push([M.x[0], M.z[0]]); T.shape(pts, [L.tx[n], L.tz[n]], [M.tx[0], M.tz[0]]); }
  _meet(a, b) {
    const near = 2.75, S = (T, d) => { const o = [], n = Math.ceil(T.len / d), p = {}; for (let i = 0; i <= n; i++) { T.at(T.len * i / n, p); o.push([p.x, p.z, T.len * i / n]); } return o; }, A = a._pts ||= S(a, .8), B = b._pts ||= S(b, .8); let s0 = 1e9, s1 = -1, t0 = 1e9, t1 = -1; for (const p of A) for (const q of B) { const dx = p[0] - q[0], dz = p[1] - q[1]; if (dx * dx + dz * dz < near * near) { if (p[2] < s0) s0 = p[2]; if (p[2] > s1) s1 = p[2]; if (q[2] < t0) t0 = q[2]; if (q[2] > t1) t1 = q[2]; } } if (s1 < 0) return;
    if (a.from === b.from) { a.sib.push({ k: b, s1, t1 }); b.sib.push({ k: a, s1: t1, t1: s1 }); return; } const type = a.to === b.to ? 'merge' : 'cross'; if (type === 'merge') { a.merge.push({ k: b, s0, t0 }); b.merge.push({ k: a, s0: t0, t0: s0 }); } a.conf.push({ k: b, s0, s1, t0, t1, type }); b.conf.push({ k: a, s0: t0, s1: t1, t0: s0, t1: s1, type });
  }
  /** Must someone on way a give way to someone on way b (when both may drive)? */
  yields(a, b) {
    if (a.arm === b.arm) return a.long && !b.long; /* swinging across the lane beside you */ if (a.J.sig) return a.axis === b.axis && a.kind === 'L' && b.kind !== 'L'; return a.rank > b.rank;
  }
  /** Colour shown to a way right now. */
  light(T, t, o) { return light(T.J.sig, T.axis, t, o); }
}
/** Straight, round the corner, straight; or a gentle S when the two lines hardly differ. a, b: {x, z, tx, tz}. */
export function bend(a, b, R) {
  const phi = wrapPi(Math.atan2(b.tx, b.tz) - Math.atan2(a.tx, a.tz)), C = a.tx * b.tz - a.tz * b.tx, dx = b.x - a.x, dz = b.z - a.z, p = (dx * b.tz - dz * b.tx) / (C || 1e-9), q = (dx - a.tx * p) * b.tx + (dz - a.tz * p) * b.tz, pts = [], D = hypot2(dx, dz);
  if (Math.abs(phi) < .2 || p < 1 || q < 1) { const n = Math.max(4, Math.ceil(D / 1.2)), m = D * (1 + .12 * Math.abs(phi)); for (let i = 0; i <= n; i++) { const t = i / n, t2 = t * t, t3 = t2 * t, h0 = 2 * t3 - 3 * t2 + 1, h1 = (t3 - 2 * t2 + t) * m, h2 = 3 * t2 - 2 * t3, h3 = (t3 - t2) * m; pts.push([h0 * a.x + h1 * a.tx + h2 * b.x + h3 * b.tx, h0 * a.z + h1 * a.tz + h2 * b.z + h3 * b.tz]); } return pts; }
  const h = Math.tan(Math.abs(phi) / 2), t = Math.min(p, q, R * h), r = t / h, s = Math.sign(phi), ax = a.x + a.tx * (p - t), az = a.z + a.tz * (p - t), cx = ax + a.tz * r * s, cz = az - a.tx * r * s, line = (x0, z0, x1, z1) => { const L = hypot2(x1 - x0, z1 - z0), n = Math.round(L); for (let i = 0; i < n; i++) pts.push([lerp(x0, x1, i / n), lerp(z0, z1, i / n)]); };
  line(a.x, a.z, ax, az); const n = Math.max(3, Math.ceil(r * Math.abs(phi) / .9)), y0 = Math.atan2(a.tx, a.tz); for (let i = 0; i < n; i++) { const y = y0 + phi * i / n; pts.push([cx - Math.cos(y) * r * s, cz + Math.sin(y) * r * s]); } line(b.x - b.tx * (q - t), b.z - b.tz * (q - t), b.x, b.z); pts.push([b.x, b.z]);
  for (let k = 0; k < 3; k++) { const o = pts.map(v => [...v]); for (let i = 1; i < pts.length - 1; i++) { pts[i][0] = (o[i - 1][0] + 2 * o[i][0] + o[i + 1][0]) / 4; pts[i][1] = (o[i - 1][1] + 2 * o[i][1] + o[i + 1][1]) / 4; } } return pts; // easing in and out of the arc, as hands on a wheel do
}
