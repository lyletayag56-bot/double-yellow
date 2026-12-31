// Sorrel Island: terrain, roads, junction graph, surfaces and static colliders.
// Pure data and maths, so the physics and AI run the same code in the browser and in Node.
import { loadPack } from '../core/pack.js';
import { clamp, sat, lerp, smooth, hypot2 } from '../core/math.js';
import { cityY, inCity } from './hill.js';
import { Summit } from './summit.js';
import { Maeve } from './maeve.js';
import { Cable } from './cable.js';
import { Airport } from './airport.js';
import { Tunnels } from './tunnels.js';
import { Shops } from './shops.js';
import { Roofs } from './roofs.js';
import { Woods } from './woods.js';
import { N, PX, SPAN, X0, Z0 } from './size.js';
import { widen, ground, TILE } from './north.js';

export const SURF = { asphalt: 0, dirt: 1, gravel: 2, grass: 3, sand: 4, snow: 5, rock: 6, water: 7, salt: 8, concrete: 9 };
export const SURF_NAMES = Object.keys(SURF);
const NONE = [], RAMP = { y: 0, dirt: false }, SHOULDER = 2.2, CS = 16, CG = SPAN / CS, PRIO = { highway: 3, main: 2, pass: 2, street: 2, circuit: 2, runway: 2, dirt: 0 };

export class Road {
  constructor(id, def, xyz, bank, bridge, tube) {
    Object.assign(this, { id, name: def.name, title: def.title, type: def.type, closed: def.closed, hw: def.hw, n: def.n });
    const n = def.n, o = def.off, f = () => new Float32Array(n);
    this.x = f(); this.y = f(); this.z = f(); this.bank = f(); this.br = new Uint8Array(n); this.tx = f(); this.tz = f(); this.s = f(); this.k = f(); this.wl = f().fill(def.hw); this.wr = f().fill(def.hw);
    for (let i = 0; i < n; i++) { this.x[i] = xyz[(o + i) * 3] / 100; this.y[i] = xyz[(o + i) * 3 + 1] / 1000; this.z[i] = xyz[(o + i) * 3 + 2] / 100; this.bank[i] = bank[o + i] / 10000; this.br[i] = bridge[o + i]; }
    // the stored points alternate a few centimetres left and right; this filter removes exactly that and leaves every bend as it is
    if (n > 8) for (const a of [this.x, this.z]) { const q = a.slice(), g = j => this.closed ? q[(j + n) % n] : q[j]; for (let i = this.closed ? 0 : 2; i < (this.closed ? n : n - 2); i++) a[i] = (10 * q[i] + 4 * (g(i - 1) + g(i + 1)) - g(i - 2) - g(i + 2)) / 16; }
    for (let i = 0; i < n; i++) {
      const a = this.closed ? (i + n - 1) % n : Math.max(0, i - 1), b = this.closed ? (i + 1) % n : Math.min(n - 1, i + 1), dx = this.x[b] - this.x[a], dz = this.z[b] - this.z[a], l = hypot2(dx, dz) || 1;
      this.tx[i] = dx / l; this.tz[i] = dz / l; if (i) this.s[i] = this.s[i - 1] + hypot2(this.x[i] - this.x[i - 1], this.z[i] - this.z[i - 1]);
    }
    this.length = this.s[n - 1] + (this.closed ? hypot2(this.x[0] - this.x[n - 1], this.z[0] - this.z[n - 1]) : 0);
    for (let i = 0; i < n; i++) { const a = this.closed ? (i + n - 1) % n : Math.max(0, i - 1), b = this.closed ? (i + 1) % n : Math.min(n - 1, i + 1); const c = this.tz[a] * this.tx[b] - this.tx[a] * this.tz[b]; this.k[i] = Math.asin(clamp(c, -1, 1)) / Math.max(1, hypot2(this.x[b] - this.x[a], this.z[b] - this.z[a])); }
    this.dirt = this.type === 'dirt'; this.joins = []; this.tu = null; /* where it runs underground: 1 through rock, 2 along the bed of the sea; from station t0 to t1 */ if (tube) for (let i = 0; i < n; i++) if (tube[o + i]) { if (!this.tu) { this.tu = new Uint8Array(n); this.t0 = i; } this.tu[i] = tube[o + i]; this.t1 = i; }
  }
  next(i) { return i + 1 < this.n ? i + 1 : this.closed ? 0 : this.n - 1; }
  prev(i) { return i > 0 ? i - 1 : this.closed ? this.n - 1 : 0; }
  /** Is the piece from station i to the next one underground? */
  dug(i) { return this.tu !== null && i >= this.t0 && i < this.t1; }
  /** index + fraction at arc length s */
  at(s) {
    if (this.closed) s = ((s % this.length) + this.length) % this.length; else s = clamp(s, 0, this.length);
    let a = 0, b = this.n - 1; if (s >= this.s[b]) { const l = this.length - this.s[b]; return [b, l > 0 ? (s - this.s[b]) / l : 0]; }
    while (b - a > 1) { const m = a + b >> 1; if (this.s[m] <= s) a = m; else b = m; }
    return [a, (s - this.s[a]) / (this.s[b] - this.s[a] || 1)];
  }
  point(s, u = 0, out = {}) {
    const [i, t] = this.at(s), j = this.next(i); let tx = lerp(this.tx[i], this.tx[j], t), tz = lerp(this.tz[i], this.tz[j], t); const l = hypot2(tx, tz) || 1; tx /= l; tz /= l;
    out.x = lerp(this.x[i], this.x[j], t) + tz * u; out.z = lerp(this.z[i], this.z[j], t) - tx * u; out.y = lerp(this.y[i], this.y[j], t) - u * lerp(this.bank[i], this.bank[j], t); out.tx = tx; out.tz = tz; return out;
  }
}

export class World {
  static async load(base = './assets/world/', get = loadPack, json = async u => (await fetch(u)).json(), onProgress = () => { }) {
    const w = new World(); let done = 0; const step = p => p.then(r => (onProgress(++done / 8), r));
    const [height, control, splat, roads, plants, places, north, skin] = await Promise.all([step(get(base + 'height.png')), step(get(base + 'control.png')), step(get(base + 'splat.png')), step(get(base + 'roads.png')), step(get(base + 'plants.png')), step(json(base + 'places.json')), step(get(base + 'north.png')), step(get(base + 'north_skin.png'))]), T = north.arrays, nm = north.meta;
    const k = height.meta.range / 65535, metres = h => { const H = new Float32Array(h.length); for (let i = 0; i < h.length; i++) H[i] = h[i] * k + height.meta.min; return H; }, H = w.H = ground(metres(height.arrays.h), metres(T.h)), S = skin.arrays;
    w.control = Object.fromEntries(Object.entries(control.arrays).map(([n, a]) => [n, widen(a, S[n], 1, n === 'rd' || n === 'ao' ? 255 : 0)])); w.splat = Object.fromEntries(Object.entries(splat.arrays).map(([n, a]) => [n, widen(a, S[n], 2)])); w.places = places; w.city = places.city; w.lake = places.lake; w.lakeY = 78;
    w.roads = [[roads.meta.roads, roads.arrays], [nm.roads, T]].flatMap(([L, A]) => L.map(d => [d, A])).map(([d, A], i) => new Road(i, d, A.xyz, A.bank, A.bridge, A.tube)); w.byName = Object.fromEntries(w.roads.map(r => [r.name, r])); w.shops = new Shops(w); w.shops.grade(H);
    const flow = (a, o, n) => Array.from({ length: n }, (_, i) => [0, 1, 2, 3].map(k => a[(o + i) * 4 + k] / 100)), rv = roads.arrays.river; w.river = flow(rv, 0, rv.length / 4); w.waters(nm.rivers.map(([name, o, n]) => ({ name, p: flow(T.river, o, n) })), nm.lakes);
    const p = plants.arrays, n0 = p.x.length, n = n0 + T.px.length, F = () => new Float32Array(n); w.plants = { n, species: nm.species, x: F(), z: F(), y: F(), sp: new Uint8Array(n), scale: F(), rot: F() }; w.plants.sp.set(p.s); w.plants.sp.set(T.ps, n0);
    for (let i = 0; i < n; i++) { const P = w.plants, k = i - n0; if (k < 0) { P.x[i] = p.x[i] / 65535 * 5120 - 2560; P.z[i] = p.z[i] / 65535 * 5120 - 2560; P.scale[i] = p.c[i] / 80; P.rot[i] = p.r[i] / 255 * Math.PI * 2; } else { P.x[i] = T.px[k] / 65535 * TILE.nx * PX + TILE.x; P.z[i] = T.pz[k] / 65535 * TILE.nz * PX + TILE.z; P.scale[i] = T.pc[k] / 80; P.rot[i] = T.pr[k] / 255 * Math.PI * 2; } P.y[i] = w.terrain(P.x[i], P.z[i]); } for (const i of T.gone) w.plants.scale[i] = 0; w.shops.clear(w.plants);
    w.buildings = places.buildings.map(b => ({ kind: b[0], x: b[1], y: b[2], z: b[3], yaw: b[4], w: b[5], d: b[6], h: b[7], seed: b[8] }));
    w.city.hs = w.byName['Quay St'].hw; w.city.hb = w.byName.coast.hw; /* half widths of streets and boulevard */ w._index(); w._graph(); w._tight(); w._colliders(); w.tunnels = new Tunnels(w); w.summit = places.summit ? new Summit(w, places.summit) : null; w.maeve = places.maeve ? new Maeve(w, places.maeve) : null; w.cable = w.summit && w.maeve ? new Cable(w.summit, w.maeve) : null; w.tops = [w.summit, w.maeve].filter(Boolean); w.airport = new Airport(w); w.woods = new Woods(w); w.woods.clear(w.plants); w.ramps = []; w.rampCells = new Map(); return w;
  }
  /** Raw terrain height, bilinear. */
  terrain(x, z) {
    const u = clamp((x - X0) / PX - 0.5, 0, N - 1.001), v = clamp((z - Z0) / PX - 0.5, 0, N - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, H = this.H, o = j * N + i;
    return (H[o] * (1 - a) + H[o + 1] * a) * (1 - b) + (H[o + N] * (1 - a) + H[o + N + 1] * a) * b;
  }
  _index() {
    const cells = this.cells = Array.from({ length: CG * CG });
    for (const r of this.roads) for (let i = 0; i < (r.closed ? r.n : r.n - 1); i++) {
      if (r.dug(i)) continue; /* tunnels have their own index */ const j = r.next(i), m = r.hw + 16, x0 = clamp((Math.min(r.x[i], r.x[j]) - m - X0) / CS | 0, 0, CG - 1), x1 = clamp((Math.max(r.x[i], r.x[j]) + m - X0) / CS | 0, 0, CG - 1), z0 = clamp((Math.min(r.z[i], r.z[j]) - m - Z0) / CS | 0, 0, CG - 1), z1 = clamp((Math.max(r.z[i], r.z[j]) + m - Z0) / CS | 0, 0, CG - 1);
      for (let c = z0; c <= z1; c++) for (let d = x0; d <= x1; d++) (cells[c * CG + d] ||= []).push(r.id << 16 | i);
    }
  }
  _tight() { const G = this.TG = SPAN / 8, c = this.tcells = new Map(); for (const r of this.roads) for (let i = 0; i < (r.closed ? r.n : r.n - 1); i++) { if (r.dug(i)) continue; const j = r.next(i), m = Math.max(r.wl[i], r.wr[i], r.wl[j], r.wr[j]) + SHOULDER + .2, x0 = (Math.min(r.x[i], r.x[j]) - m - X0) / 8 | 0, x1 = (Math.max(r.x[i], r.x[j]) + m - X0) / 8 | 0, z0 = (Math.min(r.z[i], r.z[j]) - m - Z0) / 8 | 0, z1 = (Math.max(r.z[i], r.z[j]) + m - Z0) / 8 | 0; for (let a = z0; a <= z1; a++) for (let b = x0; b <= x1; b++) { const k = a * G + b, l = c.get(k); l ? l.push(r.id << 16 | i) : c.set(k, [r.id << 16 | i]); } } }
  /** Pieces of road in the square of 16 m around a place: (road << 16 | station). */
  cellsAt(x, z) { return this.cells[clamp((z - Z0) / CS | 0, 0, CG - 1) * CG + clamp((x - X0) / CS | 0, 0, CG - 1)]; }
  /** Nearest road within reach. Fills q: road, i, t, u (left positive), d, y. yHint skips decks overhead and finds the road in a tunnel. */
  nearest(x, z, q = {}, yHint = 1e9, maxOver = 0) {
    if (yHint < 1e8 && this.tunnels?.near(x, z, yHint, q)) return q;
    const c = this.cellsAt(x, z); q.road = null; let best = 1e9; if (!c) return q;
    for (let k = 0; k < c.length; k++) {
      const r = this.roads[c[k] >> 16], i = c[k] & 65535, j = r.next(i), ax = r.x[i], az = r.z[i], dx = r.x[j] - ax, dz = r.z[j] - az, L2 = dx * dx + dz * dz; if (L2 < 1e-6) continue;
      let t = ((x - ax) * dx + (z - az) * dz) / L2; if (t < 0) t = 0; else if (t > 1) t = 1;
      const ex = x - ax - dx * t, ez = z - az - dz * t, d = Math.sqrt(ex * ex + ez * ez), over = d - r.hw + (d < r.hw ? -100 * (1 + PRIO[r.type]) + r.id * .5 : 0); if (over >= best) continue;
      if (yHint < 1e8 && r.y[i] > yHint + 2.6) continue;
      best = over; const L = Math.sqrt(L2); q.road = r; q.i = i; q.t = t; q.u = (ex * dz - ez * dx) / L; q.d = d;
    }
    return q;
  }
  /** Slide a hit along the road until it is truly square to it. Snapping to the nearest straight piece instead makes the
   *  height jump at every joint on the inside of a bend. h.al: distance past an open end. */
  square(h, x, z) {
    const r = h.road; let i = h.i, j = r.next(i), t = h.t; h.al = 0;
    for (let k = 0; k < 4; k++) {
      const fa = (x - r.x[i]) * r.tx[i] + (z - r.z[i]) * r.tz[i], fb = (x - r.x[j]) * r.tx[j] + (z - r.z[j]) * r.tz[j]; if (fa < 0) { const p = r.prev(i); if (p === i) { h.al = fa; t = 0; break; } if (k === 3) { t = 0; break; } j = i; i = p; t = 1; continue; } if (fb > 0) { const n = r.next(j); if (n === j) { h.al = fb; t = 1; break; } if (k === 3) { t = 1; break; } i = j; j = n; t = 0; continue; }
      t = fa - fb > 1e-6 ? fa / (fa - fb) : t; for (let q = 0; q < 2; q++) { const cx = x - lerp(r.x[i], r.x[j], t), cz = z - lerp(r.z[i], r.z[j], t), dx = r.x[j] - r.x[i], dz = r.z[j] - r.z[i], ux = r.tx[j] - r.tx[i], uz = r.tz[j] - r.tz[i], tx = r.tx[i] + ux * t, tz = r.tz[i] + uz * t, f = cx * tx + cz * tz, g = -(dx * tx + dz * tz) + cx * ux + cz * uz; if (Math.abs(g) < 1e-4) break; t = clamp(t - f / g, 0, 1); } break;
    }
    const tx = lerp(r.tx[i], r.tx[j], t), tz = lerp(r.tz[i], r.tz[j], t), l = hypot2(tx, tz) || 1; h.i = i; h.t = t; h.u = ((x - lerp(r.x[i], r.x[j], t)) * tz - (z - lerp(r.z[i], r.z[j], t)) * tx) / l; return h;
  }
  /** Smooth road surface height at a nearest() result. */
  roadY(q) {
    const r = q.road, i = q.i, j = r.next(i), a = r.prev(i), b = r.next(j), t = q.t, t2 = t * t, t3 = t2 * t, y0 = r.y[i], y1 = r.y[j], m0 = a === i ? y1 - y0 : (y1 - r.y[a]) / 2, m1 = b === j ? y1 - y0 : (r.y[b] - y0) / 2;
    return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * m1 - clamp(q.u, -Math.max(r.hw, r.wr[i]) - 3, Math.max(r.hw, r.wl[i]) + 3) * lerp(r.bank[i], r.bank[j], t);
  }
  /** Kicker ramp: rises over len toward yaw, then drops off. */
  addRamp(r) { r.c = Math.cos(r.yaw); r.s = Math.sin(r.yaw); r.y = this.ground(r.x, r.z).y; if (r.clear) { const P = this.plants; for (let i = 0; i < P.n; i++) { const dx = P.x[i] - r.x, dz = P.z[i] - r.z, f = dx * r.s + dz * r.c, u = Math.abs(dx * r.c - dz * r.s); if (f > -75 && f < 120 && u < 8) P.scale[i] = 0; } } this.ramps.push(r); const R = Math.hypot(r.len, r.w) / 2 + 2; for (let i = Math.floor((r.x - R) / 32); i <= Math.floor((r.x + R) / 32); i++) for (let j = Math.floor((r.z - R) / 32); j <= Math.floor((r.z + R) / 32); j++) { const k = i * 4096 + j, l = this.rampCells.get(k); l ? l.push(r) : this.rampCells.set(k, [r]); } return r; }
  /** The jump ramp at a place, { y, dirt }, or null. */
  ramp(x, z) { const l = this.rampCells.get(Math.floor(x / 32) * 4096 + Math.floor(z / 32)); let o = null; if (l) for (const r of l) { const dx = x - r.x, dz = z - r.z, f = dx * r.s + dz * r.c, u = dx * r.c - dz * r.s; if (Math.abs(u) < r.w / 2 && Math.abs(f) < r.len / 2) { const t = f / r.len + .5, y = r.y - .1 + r.h * t * t * (1.6 - .6 * t); if (!o || y > o.y) { o = RAMP; o.y = y; o.dirt = !!r.dirt; } } } return o; }
  /** Every roof on the island, see roofs.js. */
  get roofs() { return this._roofs ||= new Roofs(this); }
  /** Keep a camera c inside the tunnel, hall or hangar that p, what it looks at, is in. */
  indoors(c, p, m = .4) { return !!this.tunnels?.hold(c, p, m) || !!this.airport?.hold(c, p, m) || !!this.shops?.hold(c, p, m) || !!this.woods?.hold(c, p, m); }
  ground(x, z, yHint = 1e9, out = {}) {
    this._ground(x, z, yHint, out); const r = this.ramps?.length ? this.ramp(x, z) : null; if (r && r.y > out.y && (yHint > 1e8 || r.y < yHint + 1.2)) { out.y = r.y; out.surface = r.dirt ? 1 : 9; } return out;
  }
  /** Drivable ground: writes y, surface and road info into out. */
  _ground(x, z, yHint, out) {
    if (yHint < 1e8 && this.tunnels?.floor(x, z, yHint, out)) return out; const q = this._q ||= {}; let y = this.terrain(x, z); out.road = null; out.surface = -1;
    if (inCity(x, z)) {
      const s = this.cityFloor(x, z), cy = cityY(z); if (s && (yHint < cy + 6 || yHint > 1e8)) { out.y = cy + .16 * (s - 1); out.surface = s > 1 ? SURF.concrete : SURF.asphalt; this.nearest(x, z, q, yHint); if (q.road && Math.abs(q.u) < q.road.hw) { out.road = q.road; out.u = q.u; out.i = q.i; } else if (this.shops?.near(x, z)) { const F = this.shops.floor(x, z, out.y, yHint, this._fl ||= {}); if (F) out.y = F.y; } return out; }
    }
    // Blend every road whose corridor covers this point. Weights fall to zero at each road's edge,
    // so the surface is continuous where roads merge or cross.
    const cl = this.tcells.get(((z - Z0) / 8 | 0) * this.TG + ((x - X0) / 8 | 0));
    if (cl) {
      const H = this._hits ||= []; let n = 0; for (let k = 0; k < cl.length; k++) {
        const id = cl[k] >> 16, r = this.roads[id], i = cl[k] & 65535, j = r.next(i), ax = r.x[i], az = r.z[i], dx = r.x[j] - ax, dz = r.z[j] - az, L2 = dx * dx + dz * dz; if (L2 < 1e-6 || (yHint < 1e8 && r.y[i] > yHint + 2.6)) continue; let t = ((x - ax) * dx + (z - az) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = x - ax - dx * t, ez = z - az - dz * t, d2 = ex * ex + ez * ez; if (d2 > 760) continue;
        let h = null; for (let m = 0; m < n; m++) if (H[m].road === r) { h = H[m]; break; } if (!h) { h = H[n] ||= {}; n++; h.road = r; h.d2 = 1e9; } if (d2 < h.d2) { h.d2 = d2; h.i = i; h.t = t; h.u = (ex * dz - ez * dx) / Math.sqrt(L2); }
      }
      let sw = 0, sy = 0, cov = 0, bw = 0; for (let m = 0; m < n; m++) {
        const h = H[m], r = h.road, j = r.next(h.i), w = h.u > 0 ? lerp(r.wl[h.i], r.wl[j], h.t) : lerp(r.wr[h.i], r.wr[j], h.t), au = Math.sqrt(h.d2); if (au >= w + SHOULDER) continue; if (r.tu) { this.square(h, x, z); const f = h.i + h.t; if (f > r.t0 + .01 && f < r.t1 - .01) continue; } /* behind the front of a portal the road is under the ground */ const deck = r.br[h.i] || r.br[j], ry = this.roadY(this.square(h, x, z)) + (h.al ? h.al * (r.y[r.next(h.i)] - r.y[h.i]) / 4 : 0), e = (1 - smooth(w - 1.4, w + SHOULDER, au)) * (h.al ? 1 - smooth(0, w, Math.abs(h.al)) : 1), g = (e + 1e-4) * (PRIO[r.type] ? 12 : 1) * (1 + 40 * (h.al ? 1 - smooth(0, 8, Math.abs(h.al)) : 1) * (1 - smooth(r.hw * .35, r.hw + 1.5, au))); sw += g; sy += g * ry; const c = deck || au <= w + 1.2 ? 1 : 1 - smooth(1.2, SHOULDER, au - w); /* solid out to the crash barrier */ if (c > cov) cov = c;
        if (g > bw) { bw = g; out.road = r; out.u = h.u; out.i = h.i; out.t = h.t; out.surface = au <= w + .15 ? (r.dirt ? SURF.dirt : SURF.asphalt) : SURF.gravel; }
      }
      if (sw > 0) { const ry = sy / sw; y = lerp(Math.min(y, ry), ry, cov); }
    }
    for (const top of this.tops || NONE) if (top.near(x, z)) { const f = top.floor(x, z); if (f === f && yHint + 2.6 > f) { y = f; out.surface = SURF.concrete; if (out.road && Math.abs(out.u) > out.road.hw) out.road = null; } } // the paving at the end of the mountain roads
    const port = this.airport; if (port && port.near(x, z)) { const f = port.floor(x, z); if (f === f && yHint + 2.6 > f && f > y - .6) { y = Math.max(y, f); if (out.surface < 0 || (out.road && Math.abs(out.u) > out.road.hw)) { out.surface = SURF.concrete; out.road = null; } } } // apron, taxiway and car park
    if (this.shops?.near(x, z)) { const F = this.shops.floor(x, z, y, yHint, this._fl ||= {}); if (F) { y = F.y; if (F.hard && (out.surface < 0 || !out.road || Math.abs(out.u) > out.road.hw)) { out.surface = SURF.concrete; out.road = null; } } } // a filling station, or the car park of a restaurant
    if (this.woods?.near(x, z)) { const f = this.woods.floor(x, z, y, yHint); if (f === f) { y = f; out.surface = SURF.concrete; out.road = null; } } // boards, stairs and jetties in the woods, and the rock that hangs over the falls
    if (out.surface < 0) out.surface = this.surface(x, z, y);
    if (y < 0.0 && !out.road) out.surface = SURF.water;
    out.y = y; return out;
  }
  /** y: how high the one who asks is; it is dry in a tunnel. */
  waterLevel(x, z, y) {
    if (y !== undefined && this.tunnels?.in(x, y, z)) return -1e3;
    for (const r of this.rivers) { const B = r.box; if (x < B[0] || x > B[1] || z < B[2] || z > B[3]) continue; let b = 1e9, q = null; for (const p of r.p) { const d = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (d < b) { b = d; q = p; } } if (b < (q[3] + 4) ** 2 && q[2] > 0 && !(y < q[2] - 12)) return q[2]; } for (const L of this.lakes) if (((x - L.x) / L.rx) ** 2 + ((z - L.z) / L.rz) ** 2 < 1) return L.y;
    if ((x - 760) ** 2 / 1.69 + (z + 640) ** 2 < 330 * 330) return 78; if (x > 280 && x < 1500 && z > -520 && z < 1900) { let b = 1e9, l = 0; for (let i = 0; i < this.river.length; i += 2) { const r = this.river[i], d = (r[0] - x) ** 2 + (r[1] - z) ** 2; if (d < b) { b = d; l = r[2]; } } if (b < 400) return l; } return 0; }
  /** Rivers and lakes of the north: { name, p: [x, z, water, half width] } and { x, z, y, rx, rz }. */
  waters(rivers, lakes) { this.lakes = lakes; this.rivers = rivers; for (const r of rivers) { const X = r.p.map(p => p[0]), Z = r.p.map(p => p[1]); r.box = [Math.min(...X) - 30, Math.max(...X) + 30, Math.min(...Z) - 30, Math.max(...Z) + 30]; } }
  surface(x, z, y) {
    const i = clamp((x - X0) / 5 | 0, 0, N / 2 - 1), j = clamp((z - Z0) / 5 | 0, 0, N / 2 - 1), o = j * N / 2 + i, s = this.splat;
    if (s.snow[o] > 110) return SURF.snow; if (s.salt[o] > 120) return SURF.salt; if (s.sand[o] > 120) return SURF.sand; if (s.desert[o] > 120) return SURF.dirt; if (s.dirt[o] > 140) return SURF.dirt; return SURF.grass;
  }
  /** Is this in Port Lantern, or within m metres of it? */
  inCity(x, z, m = 0) { return inCity(x, z, m); }
  /** 0 outside the city; otherwise 1 at street level rising to 2 on the raised pavement, with a sloped kerb. */
  cityFloor(x, z) {
    const c = this.city; if (!inCity(x, z)) return 0; if (x < 118 && z > 1822) return 0; const hs = c.hs, hb = c.hb; let e = Math.abs(z - 1560) - hb; const X = c.xs, Z = c.zs;
    if (x > X[0] - hs && x < X.at(-1) + hs) for (const a of Z) e = Math.min(e, Math.abs(z - a) - (a === 1560 ? hb : hs)); if (z > Z[0] - hs && z < Z.at(-1) + hs) for (const a of X) e = Math.min(e, Math.abs(x - a) - hs); if (z < Z[0] + 2) { const f = this.byName['Fenn Road'], k = clamp((Z[0] - z) / 4, 0, 12), i = k | 0; e = Math.min(e, Math.abs(x - lerp(f.x[i], f.x[i + 1], k - i)) - f.hw - .6); } /* the kerb opens where the road really runs */ return e <= 0 ? 1 : 1 + Math.min(1, e / .5);
  }
  _graph() {
    // Junction nodes: road ends that touch another road, plus the street grid crossings.
    const nodes = this.nodes = [], R = this.roads, node = (x, z, y) => { let n = nodes.find(n => (n.x - x) ** 2 + (n.z - z) ** 2 < 81); if (!n) nodes.push(n = { id: nodes.length, x, z, y, on: [], city: false }); return n; };
    const join = (n, r, i) => { if (!n.on.some(o => o.r === r && Math.abs(o.i - i) < 4)) { n.on.push({ r, i }); r.joins.push({ i, n }); } };
    const near = (r, x, z) => { let b = 1e9, k = 0; for (let i = 0; i < r.n; i++) { const d = (r.x[i] - x) ** 2 + (r.z[i] - z) ** 2; if (d < b) { b = d; k = i; } } return [k, Math.sqrt(b)]; };
    for (const r of R) if (!r.closed && r.type !== 'runway') for (const i of [0, r.n - 1]) {
      let hit = false; for (const o of R) if (o !== r && o.type !== 'runway' && o.type !== 'circuit') { const [k, d] = near(o, r.x[i], r.z[i]); if (d < 3.5) { const n = node(o.x[k], o.z[k], o.y[k]); join(n, r, i); join(n, o, k); n.main = n.main || o; hit = true; } }
      if (!hit) { const n = node(r.x[i], r.z[i], r.y[i]); n.dead = true; join(n, r, i); }
    }
    const c = this.city, coast = this.byName.coast, ave = R.filter(r => r.type === 'street' && Math.abs(r.tz[0]) > .5), st = R.filter(r => r.type === 'street' && Math.abs(r.tx[0]) > .5).concat(coast);
    for (const a of ave) for (const s of st) { const z = s === coast ? 1560 : s.z[0], [i] = near(a, a.x[0], z), [k] = near(s, a.x[0], z), n = node(a.x[0], z, cityY(z)); n.city = true; n.dead = false; join(n, a, i); join(n, s, k); }
    this.edges = [];
    for (const r of R) {
      const J = r.joins.sort((a, b) => a.i - b.i); if (r.type === 'runway') continue;
      if (r.type === 'circuit' || !J.length) { continue; }
      for (let k = 0; k < (r.closed ? J.length : J.length - 1); k++) { const a = J[k], b = J[(k + 1) % J.length]; let len = r.s[b.i] - r.s[a.i]; if (len <= 0 && r.closed) len += r.length; if (len < 1) continue; const e = { id: this.edges.length, r, a: a.n, b: b.n, i0: a.i, i1: b.i, len }; this.edges.push(e); (a.n.out ||= []).push({ e, to: b.n, fwd: true }); (b.n.out ||= []).push({ e, to: a.n, fwd: false }); }
    }
    // Side roads widen where they meet a bigger road.
    for (const n of nodes) if (!n.city && n.on.length > 1) { const major = n.on.reduce((a, b) => (b.i > 4 && b.i < b.r.n - 5 || b.r.closed) && b.r.hw >= a.r.hw ? b : a, n.on[0]); n.major = major.r; n.majorI = major.i; for (const o of n.on) if (o.r !== major.r && !o.r.closed && (o.i < 3 || o.i > o.r.n - 4)) { const e = o.i < 3 ? 0 : o.r.n - 1, d = e ? -1 : 1; for (let q = 0; q < 6; q++) { const f = 8 * (1 - q / 5) ** 2.2; o.r.wl[e + d * q] = o.r.hw + f; o.r.wr[e + d * q] = o.r.hw + f; } } }
  }
  /** Shortest road route between two points; returns a list of {e, fwd}. dirtCost discourages trails. */
  route(from, to, dirtCost = 1.7, head = null, avoid = null) {
    const A = this.closestEdge(from.x, from.z, from.y), B = this.closestEdge(to.x, to.z, to.y); if (!A || !B) return null;
    const D = new Map(), P = new Map(), open = [], c = e => e.len * (e.r.dirt ? dirtCost : 1), add = (n, d, p) => { if (d < (D.get(n) ?? 1e12)) { D.set(n, d); P.set(n, p); open.push([d, n]); } };
    const turn = f => head && head.r === A.e.r && head.fwd !== f ? 900 : 0; if (A.e === B.e && !turn(B.s >= A.s)) return { legs: [{ e: A.e, fwd: B.s >= A.s, s0: A.s, s1: B.s }], len: Math.abs(A.s - B.s) };
    add(A.e.a, A.s + turn(false), { s: true, fwd: false }); add(A.e.b, A.e.len - A.s + turn(true), { s: true, fwd: true });
    while (open.length) { let k = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[k][0]) k = i; const [d, n] = open.splice(k, 1)[0]; if (d > D.get(n)) continue; const pv = P.get(n), pe = pv.s ? A.e : pv.o.e; for (const o of n.out || []) if (o.e !== pe && !(avoid && avoid(o.e.r))) add(o.to, d + c(o.e), { n, o }); }
    const da = (D.get(B.e.a) ?? 1e12) + B.s, db = (D.get(B.e.b) ?? 1e12) + B.e.len - B.s; if (Math.min(da, db) > 1e11) return null;
    const legs = [{ e: B.e, fwd: da < db, s0: da < db ? 0 : B.e.len, s1: B.s }]; let n = da < db ? B.e.a : B.e.b, p = P.get(n);
    while (!p.s) { legs.unshift({ e: p.o.e, fwd: p.o.fwd, s0: p.o.fwd ? 0 : p.o.e.len, s1: p.o.fwd ? p.o.e.len : 0 }); n = p.n; p = P.get(n); }
    legs.unshift({ e: A.e, fwd: p.fwd, s0: A.s, s1: p.fwd ? A.e.len : 0 }); return { legs, len: Math.min(da, db) };
  }
  /** Carry on past the end of a route for a while, straight on at each junction. */
  onward(leg, dist, avoid = null) {
    const out = []; let { e, fwd } = leg, s = leg.s1;
    while (dist > 1) {
      const go = Math.min(fwd ? e.len - s : s, dist), r = e.r, g = fwd ? 1 : -1, i = fwd ? e.i1 : e.i0; if (go > .5) out.push({ e, fwd, s0: s, s1: s + g * go }); dist -= go; if (dist <= 1) break;
      let best = null, top = -.35; for (const q of (fwd ? e.b : e.a).out || []) { if (q.e === e || (avoid && avoid(q.e.r))) continue; const R = q.e.r, j = q.fwd ? q.e.i0 : q.e.i1, c = (R.tx[j] * r.tx[i] + R.tz[j] * r.tz[i]) * g * (q.fwd ? 1 : -1) + (R === r ? 1 : 0) - (R.dirt && !r.dirt ? .8 : 0); if (c > top) { top = c; best = q; } }
      if (!best) break; ({ e, fwd } = best); s = fwd ? 0 : e.len;
    } return out;
  }
  /** The road closest to a place on the map. y: how high it is, when it may be in a tunnel; roads underground do not count otherwise. */
  closestEdge(x, z, y) {
    const T = y !== undefined && this.tunnels?.in(x, y, z); let best = null, bd = 1e12; for (const e of this.edges) { const r = e.r; if (T && r !== T.road) continue; const n = (e.i1 - e.i0 + r.n) % r.n || r.n - 1; for (let k = 0; k <= n; k = k < n && k + 2 > n ? n : k + 2) { const i = (e.i0 + k) % r.n; if (!T && r.dug(i)) continue; const d = (r.x[i] - x) ** 2 + (r.z[i] - z) ** 2; if (d < bd) { bd = d; let s = r.s[i] - r.s[e.i0]; if (s < 0) s += r.length; best = { e, s: clamp(s, 0, e.len) }; } } } if (best) best.d = Math.sqrt(bd); return best;
  }
  /** Turn a route into an evenly spaced centre line [{x,y,z,w,dirt}] with rounded junctions. */
  line(legs, step = 4) {
    const raw = []; for (const l of legs) { const r = l.e.r, n = Math.max(1, Math.round(Math.abs(l.s1 - l.s0) / step)); for (let k = 0; k <= n; k++) { const s = r.s[l.e.i0] + lerp(l.s0, l.s1, k / n), p = r.point(s); p.w = r.hw; p.road = r; if (!raw.length || (raw[raw.length - 1].x - p.x) ** 2 + (raw[raw.length - 1].z - p.z) ** 2 > 1) raw.push(p); } }
    return raw;
  }
  _colliders() {
    // Trees and rocks as circles in a uniform grid, buildings as oriented boxes.
    const P = this.plants, solid = P.species.map(s => ({ spruce: .32, pine: .30, giant: 1.7, oak: .45, maple: .36, birch: .20, palm: .24, poplar: .30, juniper: .26, cactus: .34, blossom: .26, snag: .24, rockA: 1.1, rockB: 1.0, rockC: 1.2 })[s] || 0), G = this.G = 24, W = this.GW = Math.ceil(SPAN / G), cnt = new Uint32Array(W * W + 1), cell = i => clamp((P.z[i] - Z0) / G | 0, 0, W - 1) * W + clamp((P.x[i] - X0) / G | 0, 0, W - 1);
    for (let i = 0; i < P.n; i++) if (solid[P.sp[i]]) cnt[cell(i) + 1]++; for (let i = 0; i < W * W; i++) cnt[i + 1] += cnt[i]; const at = cnt.slice(), list = this.treeList = new Uint32Array(cnt[W * W]); for (let i = 0; i < P.n; i++) if (solid[P.sp[i]]) list[at[cell(i)]++] = i; this.treeIdx = cnt; this.solid = solid;
    this.boxes = []; this.boxCells = new Map(); this.walls = []; this.wallCells = new Map();
  }
  /** The summit this place belongs to, if any. m: that many metres around it, too. */
  topAt(x, z, m = 0) { for (const t of this.tops || NONE) if (t.near(x, z, m)) return t; return null; }
  /** Nobody on foot gets there: over a parapet on one of the summits, or in front of a cabin of the cable car. */
  barred(x, z, r, y) { for (const t of this.tops || NONE) if (t.off(x, z, r, y)) return true; return !!this.woods?.off(x, z, r, y); }
  addBox(b) { b.r = hypot2(b.hx, b.hz); const k = this.boxes.push(b) - 1, G = 32; b.c = Math.cos(b.yaw || 0); b.s = Math.sin(b.yaw || 0); for (let i = Math.floor((b.x - b.r) / G); i <= Math.floor((b.x + b.r) / G); i++) for (let j = Math.floor((b.z - b.r) / G); j <= Math.floor((b.z + b.r) / G); j++) { const key = i * 4096 + j; let l = this.boxCells.get(key); if (!l) this.boxCells.set(key, l = []); l.push(k); } return b; }
  addWall(x0, z0, x1, z1, y, h, kind = 0) { const w = { x0, z0, x1, z1, y, h, kind }, k = this.walls.push(w) - 1, G = 32; const n = Math.ceil(hypot2(x1 - x0, z1 - z0) / 8) + 1, seen = new Set(); for (let q = 0; q <= n; q++) { const key = Math.floor(lerp(x0, x1, q / n) / G) * 4096 + Math.floor(lerp(z0, z1, q / n) / G); if (seen.has(key)) continue; seen.add(key); let l = this.wallCells.get(key); if (!l) this.wallCells.set(key, l = []); l.push(k); } }
}
