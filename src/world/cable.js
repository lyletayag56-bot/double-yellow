// The Sky Ride: a cable car between the tops of Mount Orrin and Mount Maeve. The rope runs round two wheels all day, and cabins hang on it all the
// way round. In the stations they let go of it and creep past the platform with their doors open. Where a cabin is depends on nothing but the clock
// of the rope, so the physics, the people, the picture and whoever sits inside all get the same answer.
// Pure data and maths. A station has a frame of its own: u runs out towards the other mountain, v to the left, the platform is at height 0.
import { clamp, lerp, hypot2, hash2, smooth } from '../core/math.js';

/** Where the stations stand, in the middle of their platforms. tools/world/maeve.py keeps the ground clear below the rope. */
const AT = { orrin: [-331, -1300], maeve: [436, -1294] };
/** A station: the back and the front of its platform, half its width; where its wheel is, its radius, how high the rope runs; how far the rollers reach out over the drop;
 *  how close to the wheel's track one can stand; the roof: from and to, half its width, its lower edge; how wide the way in is. */
export const HALL = { u0: -14, u1: 13, hw: 8, wheel: -7, R: 3, rope: 4.6, nose: 16, track: 1.42, roof: [-15.4, 15.2, 9.3, 6.1], door: 3.7 };
/** A cabin, counted from the platform: a ahead, u to the left, h up. Half its length and width, its height, where its floor is, half the width of its door on the right, how far up it holds on to the rope. */
export const CABIN = { hl: 1.72, hw: 1.16, h: 2.42, floor: .13, door: .56, grip: HALL.rope };
/** The seats: u, a, and which way they look (1 ahead). The first two are kept for the players. */
export const SEATS = [[.60, -1.16, 1], [-.60, -1.16, 1], [-.60, 1.16, -1], [.60, 1.16, -1], [0, 1.16, -1], [0, -1.16, 1]];
/** Metres a second: along the platform and out on the rope; how fast it gets from one to the other; how far the rope hangs through; seconds from one cabin to the next. */
export const PACE = { slow: .85, fast: 8, pull: 1.5, sag: 36, every: 14 };
const DT = .05, OPEN = [5.4, 4.3], SLIDE = 1.4;

/** One of the two stations. */
export class Hall {
  constructor(i, id, top, x, z, yaw) { this.i = i; this.id = id; this.top = top; this.x = x; this.y = top.y; this.z = z; this.yaw = yaw; this.s = Math.sin(yaw); this.c = Math.cos(yaw); const [a, b] = top.local(x, z), v = yaw - top.YAW, C = Math.sin(v), S = Math.cos(v); /* the way out, as seen from the square: a, b */ const m = (HALL.u0 + HALL.u1) / 2; this.box = { a: a + C * m, b: b + S * m, c: C, s: S, ha: (HALL.u1 - HALL.u0) / 2, hb: HALL.hw, r: .3 }; this.v = v; this.a = a; this.b = b; }
  get name() { return this.top.name; }
  /** The place u, v of the station on the map, and back. */
  at(u, v) { return [this.x + this.s * u + this.c * v, this.z + this.c * u - this.s * v]; }
  local(x, z) { const dx = x - this.x, dz = z - this.z; return [dx * this.s + dz * this.c, dx * this.c - dz * this.s]; }
  /** The same in the frame of the square: a, b. */
  sq(u, v) { return this.top.local(...this.at(u, v)); }
  /** On the platform, or within m metres of it? */
  on(x, z, m = 0) { const [u, v] = this.local(x, z); return u > HALL.u0 - m && u < HALL.u1 + m && Math.abs(v) < HALL.hw + m; }
  /** Metres to the track the cabins take, less than nothing on it or between its two sides. */
  static track(u, v) { return (u > HALL.wheel ? Math.abs(v) : hypot2(u - HALL.wheel, v)) - HALL.R - HALL.track; }
  /** The track belongs to the cabins, and the wall at the back has one way through. */
  shut(x, z, r) { const [u, v] = this.local(x, z); if (u < HALL.u0 - 1 || u > HALL.u1 + 1 || Math.abs(v) > HALL.hw + 1) return false; return Hall.track(u, v) < r * .4 + (u < HALL.wheel + 1 ? .24 : 0) /* where they turn, their corners come closer */ || (Math.abs(u - HALL.u0) < r + .12 && Math.abs(v) > HALL.door - r) || Math.abs(v) > HALL.hw - r - .12; }
  /** From one place on the platform to another without stepping onto the track: the corners of the way round behind the wheel, none if both are on the same side. */
  round(x0, z0, x1, z1) {
    const r = HALL.R + HALL.track + .75, turn = (x, z) => { const [u, v] = this.local(x, z); return u > HALL.wheel ? Math.sign(v) * Math.PI / 2 : Math.atan2(v, HALL.wheel - u); }, a = turn(x0, z0), b = turn(x1, z1), n = Math.ceil(Math.abs(b - a) / .45), L = []; if (n > 0) for (let i = 0; i <= n; i++) { const w = lerp(a, b, i / n); L.push(this.at(HALL.wheel - Math.cos(w) * r, Math.sin(w) * r)); } return L;
  }
  /** Everything solid in here, and the people. K: the tools of the square it belongs to. */
  build(K, out) {
    const { box, wall, thing, seat, lamp, way, spot } = K, T = this.top, q = (u, v) => this.sq(u, v), life = out.life, E = HALL, W = w => w + this.yaw - T.YAW /* a heading in the square's frame; w is counted from the way out */, put = (f, u, v, ...o) => f(...q(u, v), ...o);
    this.columns = [-12.6, -4.2, 4.2, 12.4].flatMap(u => [[u, E.hw - .28], [u, -E.hw + .28]]); for (const [u, v] of this.columns) put(box, u, v, W(0), .17, .17, 6, 'metal');
    for (const s of [-1, 1]) put(box, E.u0, s * (E.door + E.hw) / 2, W(0), (E.hw - E.door) / 2, .13, 3.1, 'wood'); const c = (u, v) => q(u, v); wall([c(E.u0, -E.hw), c(E.u1, -E.hw), c(E.u1, E.hw), c(E.u0, E.hw)], T.y, 1.1, 'parapet'); this.bollards = [-2.7, -.9, .9, 2.7].map(v => [E.u0 - .9, v]); for (const [u, v] of this.bollards) put(box, u, v, 0, .13, .13, .95, 'metal');
    // benches along both sides, looking at the cabins; the operator's desk; a table with the way up and down on it
    this.benches = []; for (const [u, s] of [[-8.6, -1], [.2, -1], [-8.6, 1], [.2, 1]]) { const v = s * (E.hw - .72), a = W(s < 0 ? Math.PI / 2 : -Math.PI / 2); this.benches.push([u, v, s]); const o = thing('bench', ...q(u, v), a); for (const k of [-.55, .1, .65]) { const [x, y] = q(u + k, v); seat(x, y, a, o); } }
    this.desk = [9.2, -7.0]; put(box, ...this.desk, W(0), .42, .28, 1.1, 'metal'); for (const [u, v, a] of [[9.0, -6.2, Math.PI / 2 + .25], [-3.4, 5.6, -Math.PI / 2 - .5]]) { const [x, y] = q(u, v); life.sell.push({ ...spot(x, y, W(a)), role: 'walker', o: null, kind: 'lift', q: [] }); }
    const P = L => L.map(([u, v]) => q(u, v)); for (const s of [-1, 1]) way(P([[E.u0 - 6, 1.8 * s], [E.u0 + .3, 1.8 * s], [E.u0 + 1.3, 4.2 * s], [-8, 5.9 * s], [7.0, 5.7 * s]]), .28, .7);
    { const [x, y] = q(12.0, 6.3); thing('scope', x, y, W(0)); } for (const [u, v, a] of [[12.1, -6.9, .1], [12.1, -5.6, -.05]]) { const [x, y] = q(u, v); life.view.push(spot(x, y, W(a))); } { const [x, y] = q(7.8, 6.6); life.talk.push({ ...spot(x, y, 0), n: 2 }); }
    this.lamps = [-9, -1, 7].flatMap(u => [[u, 5.4], [u, -5.4]]); for (const [u, v] of this.lamps) put(lamp, u, v, 5.7, 9.5, .62); put(lamp, E.u0 - 1.2, 0, 4.2, 8, .7);
  }
  /** The roof and the beams below it. */
  hides(x, y, z) { const h = y - this.y; if (h < HALL.roof[3] - .3 || h > 8.6) return false; const [u, v] = this.local(x, z); return u > HALL.roof[0] && u < HALL.roof[1] && Math.abs(v) < HALL.roof[2]; }
}

export class Cable {
  /** a, b: the plans of the two summits. */
  constructor(a, b) {
    const [xa, za] = AT.orrin, [xb, zb] = AT.maeve, yaw = Math.atan2(xb - xa, zb - za); this.halls = [new Hall(0, 'orrin', a, xa, za, yaw), new Hall(1, 'maeve', b, xb, zb, yaw + Math.PI)]; a.hall = this.halls[0]; b.hall = this.halls[1]; { /* on Mount Orrin a forecourt leads over from the terrace */ const H = a.hall, [p, q] = H.sq(-18.8, 1.2); a.court = { ...H.box, a: p, b: q, ha: 5.8, hb: 6.8, r: 1.4 }; }
    this.clock = 0; this.rate = 1; this._way(); this.n = Math.round(this.T / PACE.every); this.cabins = Array.from({ length: this.n }, (_, k) => ({ k, t: 'cable', x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, v: 0, door: 0, at: 0, hall: -1, near: 0, crew: null })); this.move(0);
  }
  /** The rope's height over the upper platform's, x metres from the wheel on Mount Orrin, and how steep it is there. */
  _height(x, o) {
    const { sa, sb, len } = this, n = HALL.nose, e = HALL.u1 - HALL.wheel; let y = 0, k = 0; const q = x - e; if (q > 0) { const p = Math.min(q, n); k = sa * p / n; y += k * p / 2; } if (q > n) { const p = Math.min(q - n, len); k = sa + (sb - sa) * p / len; y += (sa + k) / 2 * p; } if (q > n + len) { const p = Math.min(q - n - len, n); k = sb * (1 - p / n); y += (sb + k) / 2 * p; if (q > n + len + n) k = 0; } o[0] = y; o[1] = k; return o;
  }
  /** How high the rope runs u metres out from the middle of a station, over its platform, and how steeply it climbs from there. */
  over(i, u) { const o = [0, 0], x = u - HALL.wheel; this._height(i ? this.L - x : x, o); return [HALL.rope + o[0] - (i ? this.halls[1].y - this.halls[0].y : 0), i ? -o[1] : o[1]]; }
  /** The way round, first in metres and then in time. */
  _way() {
    const [A, B] = this.halls, { wheel, R, u1, nose } = HALL, D = hypot2(B.x - A.x, B.z - A.z), L = this.L = D - 2 * wheel, e = u1 - wheel, len = this.len = L - 2 * e - 2 * nose, bend = 8 * PACE.sag / len, dy = B.y - A.y;
    /* both ends level, in between a parabola: dy = sa n/2 + (sa + sb)/2 len + sb n/2 with sb = sa + bend */ this.sa = (dy - bend * (len + nose) / 2) / (len + nose); this.sb = this.sa + bend;
    const P = [], h = [0, 0], add = (x, v, yaw, d) => { this._height(clamp(x, 0, L), h); const u = x + wheel; P.push([A.x + A.s * u + A.c * v, A.y + h[0], A.z + A.c * u - A.s * v, yaw, Math.atan(h[1]) * d, x, v]); }, m = Math.ceil(L / .5), w = 40;
    for (let i = 0; i < m; i++) add(L * i / m, -R, A.yaw, 1); for (let i = 0; i < w; i++) { const g = i / w * Math.PI; add(L + Math.sin(g) * R, -Math.cos(g) * R, A.yaw + g, 0); } for (let i = 0; i < m; i++) add(L * (1 - i / m), R, A.yaw + Math.PI, -1); for (let i = 0; i <= w; i++) { const g = i / w * Math.PI; add(-Math.sin(g) * R, Math.cos(g) * R, A.yaw + Math.PI + g, 0); }
    // how fast a cabin goes there: slowly along the platform, then quicker and quicker until it holds on to the rope
    const pace = p => { const u = Math.min(p[5], L - p[5]) + wheel, d = u - 6; return d <= 0 ? PACE.slow : Math.min(PACE.fast, Math.sqrt(PACE.slow ** 2 + 2 * PACE.pull * d)); }; let s = 0, t = 0; const S = [0], T = [0]; for (let i = 1; i < P.length; i++) { const p = P[i - 1], q = P[i], d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); s += d; t += d / ((pace(p) + pace(q)) / 2); S.push(s); T.push(t); }
    this.length = s; this.path = P; this.T = t; const n = this.N = Math.ceil(t / DT), W = 7, F = this.F = new Float64Array((n + 2) * W); let i = 1; for (let k = 0; k <= n + 1; k++) { const x = Math.min(k * t / n, t); while (i < P.length - 1 && T[i] < x) i++; const f = clamp((x - T[i - 1]) / (T[i] - T[i - 1] || 1), 0, 1), p = P[i - 1], q = P[i]; for (let j = 0; j < 5; j++) F[k * W + j] = lerp(p[j], q[j], f); F[k * W + 5] = lerp(p[5], q[5], f); F[k * W + 6] = lerp(pace(p), pace(q), f); }
    // when the doors open and close: [from, to] in each station, counted from the moment a cabin leaves the wheel on Mount Orrin
    const when = (x, back) => { for (let i = 1; i < P.length; i++) if (back ? P[i][6] >= R - 1e-6 && P[i - 1][5] >= x && P[i][5] < x : P[i][6] <= -R + 1e-6 && P[i - 1][5] < x && P[i][5] >= x) return T[i]; return 0; }, a = OPEN[0] - wheel, b = OPEN[1] - wheel; this.stops = [[when(a, true), this.T + when(b, false)], [when(L - a, false), when(L - b, true)]];
  }
  /** The state of a cabin that left the wheel on Mount Orrin t seconds ago. o gets { x, y, z, yaw, slope, v, hall, u: how far it is from the wheel of the nearer station, door }. */
  pose(t, o) {
    const { F, N, T, L } = this; t = (t % T + T) % T; const q = t / T * N, i = Math.min(N, Math.floor(q)), f = q - i, k = i * 7, g = j => F[k + j] + (F[k + 7 + j] - F[k + j]) * f; o.x = g(0); o.y = g(1); o.z = g(2); o.yaw = g(3); o.slope = g(4); o.v = g(6); const x = g(5); o.hall = x < HALL.u1 - HALL.wheel ? 0 : x > L - HALL.u1 + HALL.wheel ? 1 : -1; o.u = Math.min(x, L - x); o.far = x / L; o.door = this.door(t); o.at = t; return o;
  }
  door(t) { for (const [a, b] of this.stops) { const d = ((t - a) % this.T + this.T) % this.T, m = b - a + SLIDE; if (d < m) return clamp(Math.min(d, m - d) / SLIDE, 0, 1); } return 0; }
  /** Seconds until the doors of a cabin close (standing open) or open again: { hall, open, left }. */
  next(t) { t = (t % this.T + this.T) % this.T; let best = null; this.stops.forEach(([a, b], i) => { const d = ((t - a) % this.T + this.T) % this.T; if (d < b - a) best = { hall: i, open: true, left: b - a - d }; else if (!best || !best.open && this.T - d < best.left) best = best?.open ? best : { hall: i, open: false, left: this.T - d }; }); return best; }
  /** How long a ride takes from closing doors to opening ones, in seconds. */
  get ride() { const [[, b], [c]] = this.stops; return c - (b - this.T); }
  /** Everything moves on. t: the time of the picture, for the wind. */
  move(dt, t = this.wind || 0) {
    this.wind = t; this.clock += dt * this.rate; const { T, n } = this; for (const f of this.cabins) {
      const v0 = f.v; this.pose(this.clock + f.k * T / n, f); if (dt > 0) { const acc = clamp((f.v - v0) / dt, -2.5, 2.5) * this.rate; f.push = (f.push || 0) + (acc - (f.push || 0)) * (1 - Math.exp(-dt * 2.2)); } /* they hang from the rope, swing a little in the wind, and lag behind when it pulls */
      const out = clamp((f.v - PACE.slow) / 5, 0, 1), k = f.k * 1.7; f.pitch = -(f.push || 0) * .055 + out * (.010 * Math.sin(t * .93 + k) + .006 * Math.sin(t * 1.61 + k * 2)); f.roll = out * (.016 * Math.sin(t * .71 + k * 1.3) + .009 * Math.sin(t * 1.27 + k)); f.back = false;
      /* it swings round its grip: where its floor is then */ const sp = Math.sin(f.pitch), cp = Math.cos(f.pitch), sr = Math.sin(f.roll), cr = Math.cos(f.roll), sy = Math.sin(f.yaw), cy = Math.cos(f.yaw), g = CABIN.grip; f.x += (sy * sp * cr + cy * sr) * g; f.y += g - cp * cr * g; f.z += (cy * sp * cr - sy * sr) * g; f.grow = lerp(1.1, 3, smooth(30, 62, f.u));
    }
  }
  /** The cabin with open doors that somebody at x, z can step into: { f, d }, the nearest first. free(f): is there a seat? */
  open(x, z, reach = 3.4, free = null) { let best = null; for (const f of this.cabins) { if (f.hall < 0 || f.door < .7 || this.next(f.at).left < 2.4 || !this.next(f.at).open) continue; const H = this.halls[f.hall], c = Math.cos(f.yaw), s = Math.sin(f.yaw), d = hypot2(x - f.x + c * CABIN.hw, z - f.z - s * CABIN.hw); /* time enough to walk there */ if (this.next(f.at).left < d / 1.75 + 1.7) continue; if (d < reach && (!best || d < best.d) && (!free || free(f)) && H.on(x, z, 1)) best = { f, d }; } return best; }
  /** What keeps the rain off, see roofs.js: the stations, and whatever cabin one sits in. */
  get roofs() { const [a, b, w, h] = HALL.roof; return this.halls.map(H => [...H.at((a + b) / 2, 0), H.yaw, (b - a) / 2, w, H.y - 1, H.y + h + 3.4, true]); }
  static lid(f, o = {}) { o.x = f.x; o.z = f.z; o.s = Math.sin(f.yaw); o.c = Math.cos(f.yaw); o.l = CABIN.hl + .12; o.b = CABIN.hw + .12; o.y0 = f.y - .2; o.y1 = f.y + CABIN.h + .3; return o; }
  /** The station somebody at x, y, z is in. */
  hall(x, y, z, m = 0) { return this.halls.find(H => Math.abs(y - H.y) < 3 && H.on(x, z, m)) || null; }
  /** Who sits in a cabin when nobody else does: { seed, role, n }, never in the seats kept for the players. */
  static crew(k) { const L = [], h = hash2(k * 3 + 1, 71); if (h < .24) return L; const n = 1 + Math.floor(hash2(k, 72) * 2.5); for (let i = 0; i < n; i++) L.push({ seed: 620 + k * 7 + i, role: ['tourist', 'walker', 'old', 'tourist', 'office'][(k * 2 + i * 3) % 5], light: true, n: [2, 5, 3][i] }); return L; /* nobody in the middle of the front bench: they would sit in the view */ }
}
