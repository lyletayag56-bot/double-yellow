// Restaurants, cafés, convenience stores and filling stations: the land they stand on, their rooms, everything one can bump into, and who is in there.
// Pure data and maths, made from the list in src/data/shops.js. src/render/shops.js draws what is collected here.
// Every shop has a frame of its own: u to the left of somebody who stands in its door and looks out, f out towards the street (inside it is negative).
import { BRANDS, BRANCHES } from '../data/shops.js';
import { clamp, lerp, smooth, hypot2, hash2 } from '../core/math.js';
import { N, PX, X0, Z0 } from './size.js';

/** Height of the ceiling, height of a ground floor in town, thickness of a wall. */
export const CEIL = 3.35, STOREY = 4.4, WALL = .2;
/** Lots in the country, in metres from the edge of the road. L: along the road, D: how deep, front: where the building begins, w, d: its size. */
const PLANS = { hall: { L: 38, D: 28.4, front: 16.4, w: 15, d: 9.8 }, gable: { L: 36, D: 28.4, front: 16.4, w: 13.6, d: 9.8 }, diner: { L: 38, D: 28.4, front: 16.4, w: 16.6, d: 9.6 }, hut: { L: 27, D: 20, front: 13.4, w: 5.4, d: 3.5 }, fuel: { L: 42, D: 32, front: 20.8, w: 14.6, d: 9.4 } };
const VERGE = 3.4, MARGIN = 7, LIFT = .02; // the strip of grass by the road; how far around a lot the land is graded; how high its surface lies on the ground
const cellOf = (x, z) => Math.floor(x / 64) * 4096 + Math.floor(z / 64);

export class Shops {
  /** Reads the roads only, so that the land can be graded before anything is put on it. */
  constructor(world) {
    this.w = world; this.list = []; this.lots = []; this.cells = new Map();
    for (const B of BRANCHES) { const S = { ...B, b: B.brand, B: BRANDS[B.brand], items: [], holes: [], tables: [] }; S.name = S.B.name; if (B.road) this._lot(S); this.list.push(S); } this.byId = Object.fromEntries(this.list.map(s => [s.id, s]));
  }
  _lot(S) {
    const r = this.w.byName[S.road], p = r.point(S.s, 0, {}), [i] = r.at(S.s), n = [p.tz * S.side, -p.tx * S.side], hw = Math.max(r.hw, S.side > 0 ? r.wl[i] : r.wr[i]), P = { ...PLANS[S.B.fuel ? 'fuel' : S.kind] }, y = s => { const q = r.point(s, S.side * hw, {}); return q.y; }, g = (y(S.s + 14) - y(S.s - 14)) / 28 * S.side;
    const yaw = Math.atan2(-n[0], -n[1]), C = Math.cos(yaw), s = Math.sin(yaw), O = [p.x + n[0] * hw, p.z + n[1] * hw]; // O: the middle of the lot, at the edge of the road
    const q = S.lot = { ...P, S, r, hw, x: O[0], z: O[1], y: y(S.s), g: Math.abs(g) < .0012 ? 0 : g, yaw, C, s, bays: [] }; q.at = (u, d) => [q.x + u * C - d * s, q.z - u * s - d * C]; q.h = u => q.y + q.g * u; q.local = (x, z) => { const a = x - q.x, b = z - q.z; return [a * C - b * s, -(a * s + b * C)]; };
    const [x, z] = q.at(0, P.front); Object.assign(S, { x, z, yaw, y: q.h(0) + Math.abs(q.g) * P.w / 2 + .03, W: P.w, D: P.d }); this.lots.push(q); this._mark(q.at(0, P.D / 2), Math.hypot(P.L, P.D) / 2 + MARGIN, q);
  }
  _mark([x, z], r, o) { for (let i = Math.floor((x - r) / 64); i <= (x + r) / 64; i++) for (let j = Math.floor((z - r) / 64); j <= (z + r) / 64; j++) { const k = i * 4096 + j, l = this.cells.get(k); l ? l.includes(o) || l.push(o) : this.cells.set(k, [o]); } }

  // ---- the land
  /** Grade the lots, and let nothing grow on them. H: the heights of the terrain; ps: how wide one of them is; n: how many in a row. */
  grade(H) {
    const W = this.w; for (const q of this.lots) {
      const R = Math.hypot(q.L, q.D) / 2 + MARGIN + 3, [cx, cz] = q.at(0, q.D / 2), near = []; for (const r of W.roads) if (r !== q.r) for (let i = 0; i < r.n; i++) if (Math.abs(r.x[i] - cx) < R + 30 && Math.abs(r.z[i] - cz) < R + 30) near.push([r.x[i], r.z[i], r.hw + 5]);
      const G = W.control.gh; for (let j = Math.floor((cz - R - Z0) / PX); j <= (cz + R - Z0) / PX; j++) for (let i = Math.floor((cx - R - X0) / PX); i <= (cx + R - X0) / PX; i++) {
        const x = (i + .5) * PX + X0, z = (j + .5) * PX + Z0, [u, d] = q.local(x, z), o = Math.max(Math.abs(u) - q.L / 2, d - q.D), k = (1 - smooth(0, MARGIN, o)) * smooth(-1, 2.4, d); if (k <= 0 || near.some(a => hypot2(a[0] - x, a[1] - z) < a[2])) continue; const c = j * N + i, to = q.h(clamp(u, -q.L / 2, q.L / 2)) - (o < -1 && d > 2.4 ? .12 : .02); H[c] = lerp(H[c], to, k); if (G && o < .8 && d > -.5) G[c] = 0;
      }
    }
  }
  /** After the plants are known: clear the lots. */
  clear(P) { for (let i = 0; i < P.n; i++) for (const q of this.cells.get(cellOf(P.x[i], P.z[i])) || []) { if (!q.local) continue; const [u, d] = q.local(P.x[i], P.z[i]); if (Math.abs(u) < q.L / 2 + 2.5 && d > -2 && d < q.D + 3) P.scale[i] = 0; } }
  near(x, z) { return this.cells.has(cellOf(x, z)); }
  /** What somebody stands on here, when that is a lot or the floor of a shop: { y, hard: is it paved, in: in a room }. y: the ground without it. */
  floor(x, z, y, hint = 1e9, out = {}) {
    const l = this.cells.get(cellOf(x, z)); if (!l) return null; let hit = null; for (const q of l) {
      if (q.local) { const [u, d] = q.local(x, z), o = Math.max(Math.abs(u) - q.L / 2, d - q.D); if (o > 1.4 || d < 0 || q.h(u) > hint + 2.6) continue; const k = (1 - smooth(-.2, 1.4, o)) * smooth(0, 2.2, d); if (k <= 0) continue; y = lerp(y, q.h(u) + LIFT, k); out.hard = k > .5 && !q.S.lot.green?.(u, d); out.in = false; hit = out; continue; }
      const S = q; if (S.y > hint + 2.6 || S.kind === 'hut') continue; const a = x - S.x, b = z - S.z, u = a * S.C - b * S.N, f = a * S.N + b * S.C; if (Math.abs(u) > S.W / 2 || f < -S.D || f > .9) continue; if (f > 0) { if (!S.lot || Math.abs(u - S.door) > 1.6) continue; y = Math.max(y, lerp(S.y, y, smooth(0, .9, f))); } else y = S.y; out.hard = true; out.in = f <= 0; hit = out;
    } if (hit) out.y = y; return hit;
  }
  /** What keeps the rain off, see roofs.js: every shop with what its roof stands out over the pavement (as render/shops.js draws it), and the roofs over the petrol pumps. */
  get roofs() { const L = []; for (const S of this.list) { if (!S.local) { const out = !S.lot ? 0 : S.kind === 'hut' ? 1.2 : S.kind === 'gable' ? .7 : S.kind === 'diner' ? 0 : 1.9, [x, z] = S.P(0, (out - S.D) / 2); L.push([x, z, S.yaw, (S.D + out) / 2, S.W / 2, S.y - 1, S.y + STOREY]); } const q = S.lot, c = q?.canopy; if (c) { const [x, z] = q.at(c.u, c.d); L.push([x, z, q.yaw, c.l / 2, c.w / 2, q.y - 1.5, q.y + c.h + 1.4, true]); } } return L; }
  /** The shop somebody is in at this place, or null. */
  /** Glass doors slide aside for whoever comes near. people: everybody on foot; opened: called with a shop whose doors have just begun to move. */
  stir(dt, at, people, opened) {
    for (const S of this.list) { if (!S.B.store || !at.some(p => Math.abs(p[0] - S.x) < 60 && Math.abs(p[2] - S.z) < 60)) continue; const [x, z] = S.P(S.door, -.2), near = people.some(p => Math.abs(p.x - x) < 2.7 && Math.abs(p.z - z) < 2.7 && Math.abs(p.y - S.y) < 2), was = S.ajar || 0; S.wait = near ? 1.1 : Math.max(0, (S.wait || 0) - dt); S.ajar = clamp(was + (S.wait > 0 ? 2.1 : -1.5) * dt, 0, 1); if (!was && S.ajar) opened(S, x, z); }
  }
  room(x, y, z, m = 0) { for (const S of this.cells.get(cellOf(x, z)) || []) { if (S.local || S.kind === 'hut' || y < S.y - 1 || y > S.y + CEIL + .6) continue; const a = x - S.x, b = z - S.z, u = a * S.C - b * S.N, f = a * S.N + b * S.C; if (Math.abs(u) < S.W / 2 - WALL + m && f < m && f > -S.D + WALL - m) return S; } return null; }
  /** Keep a camera c in the room of what it looks at; near the door it may still stand outside. */
  hold(c, p, m = .4) {
    const S = this.room(p.x, p.y + .5, p.z); if (!S) return false; const q = -((p.x - S.x) * S.N + (p.z - S.z) * S.C), a = c.x - S.x, b = c.z - S.z, W = S.W / 2 - WALL - m; let u = a * S.C - b * S.N, f = a * S.N + b * S.C; const top = lerp(3.4, -m, smooth(.4, 2.6, q)); f = clamp(f, -S.D + WALL + m, top); if (f < 0) { u = clamp(u, -W, W); c.y = Math.min(c.y, S.y + CEIL - m * .6); } c.x = S.x + u * S.C + f * S.N; c.z = S.z - u * S.N + f * S.C; return true;
  }

  // ---- everything that stands there
  /** out, smash, put: see props.js. */
  build(out, { smash, put }) {
    this.out = out; this.smash = smash; this.put = put; const W = this.w;
    for (const S of this.list) {
      if (S.at && !this._town(S)) continue; S.C = Math.cos(S.yaw); S.N = Math.sin(S.yaw); S.P = (u, f) => [S.x + u * S.C + f * S.N, S.z - u * S.N + f * S.C]; this._mark(S.P(0, -S.D / 2), Math.hypot(S.W, S.D) / 2 + 3, S); S.p = this._side(S);
      if (S.kind === 'hut') this._hut(S); else { this._shell(S); S.B.store ? this._store(S) : this._food(S); } if (S.lot) this._yard(S); else this._street(S);
    } this.list = this.list.filter(s => s.P); W.shopsBuilt = true;
  }
  /** Which end the door is at: 1 or -1. In town the one with nothing in front of it. */
  _side(S) {
    const h = hash2(S.x | 0, S.z | 0) < .5 ? 1 : -1; if (S.lot) return h; const out = this.out, L = [...out.smash.filter(o => ['lamp', 'light', 'ped', 'kiosk', 'cart'].includes(o.t)), ...out.stops.flatMap(o => [-1.6, 0, 1.6].map(u => ({ x: o.x + Math.cos(o.yaw) * u, z: o.z - Math.sin(o.yaw) * u }))), ...(out.inst.cityTree || []).map(t => ({ x: t[0], z: t[2] }))], near = p => { const [x, z] = S.P(this._doorAt(S, p), 0); return L.reduce((m, o) => (o.z - z) * S.C > .2 && (o.z - z) * S.C < 7.5 ? Math.min(m, Math.abs(o.x - x)) : m, 9); }; return near(h) > 1.7 || near(h) >= near(-h) ? h : -h;
  }
  _doorAt(S, p) { const w = S.W / 2 - WALL; return S.B.store ? p * Math.max(.2, w - 4.6) : p * (w - 2.15); }
  /** Find the building in town whose ground floor it is. */
  _town(S) {
    const [X, Z, F] = S.at, b = this.out.buildings.filter(b => b.kind === 'city' && b.front === F && !b.shop && Math.abs(b.z + F * b.d / 2 - Z) < 1.2 && Math.abs(b.x - X) < b.w / 2).sort((a, c) => Math.abs(a.x - X) - Math.abs(c.x - X))[0]; if (!b) { console.warn('no building for', S.id); return false; }
    const n = Math.max(1, Math.round(b.w / 5.2)), w = b.w / n, k = Math.min(S.bays, n), i = clamp(Math.round((X - b.x + b.w / 2) / w - k / 2), 0, n - k); S.W = w * k; S.D = Math.min(9.8, b.d - 2.5); S.x = b.x - b.w / 2 + (i + k / 2) * w; S.z = b.z + F * b.d / 2; S.yaw = F > 0 ? 0 : Math.PI; S.y = b.y + .015; S.kind = 'town'; S.house = b; b.shop = S; return true;
  }
  /** The walls of a building with a shop in it: everything but the room. Called from props.js for buildings in town. */
  walls(b) {
    const S = b.shop, W = this.w, F = b.front, y = b.y - 2 - (b.base || 0), box = (x0, x1, d0, d1, y0, h) => { if (x1 - x0 < .02 || d1 - d0 < .02) return; const z = b.z + F * (b.d / 2 - (d0 + d1) / 2); W.addBox({ x: (x0 + x1) / 2, z, yaw: 0, hx: (x1 - x0) / 2, hz: (d1 - d0) / 2, y: y0, h, kind: 'stone' }); }, a = S.x - S.W / 2, c = S.x + S.W / 2, H = b.h + 3 + (b.base || 0);
    box(b.x - b.w / 2, a + WALL, 0, b.d, y, H); box(c - WALL, b.x + b.w / 2, 0, b.d, y, H); box(a, c, S.D - WALL, b.d, y, H); box(a, c, 0, S.D, S.y + CEIL + .05, b.h + 1 - CEIL);
  }
  /** A box in the frame of a shop. */
  _box(S, u0, u1, f0, f1, h, kind = 'stone', y = S.y - 1) { const [x, z] = S.P((u0 + u1) / 2, (f0 + f1) / 2); this.w.addBox({ x, z, yaw: S.yaw, hx: Math.abs(u1 - u0) / 2, hz: Math.abs(f1 - f0) / 2, y, h: y < S.y ? h + 1 : h, kind }); }
  _wall(S, u0, f0, u1, f1, h = 3.2, kind = 'glass') { const [a, b] = S.P(u0, f0), [c, d] = S.P(u1, f1); this.w.addWall(a, b, c, d, S.y, h, kind); }
  /** Something for the renderer. v: which way it looks, 0 out to the street. */
  _add(S, t, u, f, v = 0, o = {}) { const q = { t, u, f, v, ...o }; S.items.push(q); return q; }
  _thing(S, t, u, f, v = 0, s = 1, k = 0, y) { const [x, z] = S.P(u, f); return this.smash(t, x, y ?? this.w.ground(x, z, S.y + 2, {}).y, z, S.yaw + v, s, k); }
  _way(S, P, r = .55, w = .8, dead = false) { this.out.life.ways.push({ P: P.map(([u, f]) => S.P(u, f)), r, w, shop: S.id, dead }); } /* dead: the last point lies inside, one goes back the way one came */
  _light(S, u, f, h, r = 8, k = .8, c = 1, dim = false) { const [x, z] = S.P(u, f); this.out.lamps.push({ x, y: S.y + h, z, r, c, k, dim }); }
  /** Somebody at a counter: they stand at u, f and look along v; q: where the customers stand, counted from there [ahead, to the left]. */
  _staff(S, u, f, v, role, q) { const [x, z] = S.P(u, f), yaw = S.yaw + v, s = Math.sin(yaw), c = Math.cos(yaw), o = { x, z, yaw, role, S, q: q.map(([a, b]) => ({ x: x + s * a + c * b, z: z + c * a - s * b, yaw: yaw + Math.PI })), o: null, kind: 'shop' }; (S.staff ||= []).push(o); this.out.life.sell.push(o); return o; }
  /** Where customers stand to buy something: part 'menu' at a counter, 'till', 'cold', 'dry' or 'hot' in a store. lu, lf: which way they look there. */
  _desk(S, part, u0, u1, f0, f1, lu, lf) { (S.desks ||= []).push({ part, u0, u1, f0, f1, lu, lf }); }
  /** What somebody at this place, looking that way, could buy: { S, q: the desk }, or null. */
  desk(x, y, z, yaw) { for (const S of this.cells.get(cellOf(x, z)) || []) { if (S.local || !S.desks || Math.abs(y - S.y) > 1.3) continue; const a = x - S.x, b = z - S.z, u = a * S.C - b * S.N, f = a * S.N + b * S.C, n = Math.sin(yaw), c = Math.cos(yaw), du = n * S.C - c * S.N, df = n * S.N + c * S.C; for (const q of S.desks) if (u > q.u0 && u < q.u1 && f > q.f0 && f < q.f1 && du * q.lu + df * q.lf > .3) return { S, q }; } return null; }
  /** A table for two or four, with chairs one can sit on. */
  _table(S, u, f, g, n = 2, round = false) {
    const life = this.out.life; this._add(S, 'table', u, f, g, { n, round, k: S.tables.length }); S.tables.push([u, f]); this._box(S, u - .34, u + .34, f - .34, f + .34, .74, 'wood'); for (let i = 0; i < n; i++) { const a = g + i * Math.PI * 2 / n, cu = u + Math.sin(a) * .9, cf = f + Math.cos(a) * .9, o = this._thing(S, 'chair', cu, cf, a + Math.PI, 1, 0, S.y), [x, z] = S.P(cu, cf); life.seats.push({ x, z, yaw: S.yaw + a + Math.PI, h: .46, cafe: 1, o, t: [...S.P(u, f), .74, .38], shop: S.id }); /* t: the table: where, how high, and how far to its edge */ }
  }
  /** The shelf where drivers find the bags that are ready. */
  _rack(S, u, f, v) { this._add(S, 'rack', u, f, v); const s = Math.sin(v), c = Math.cos(v), a = Math.abs(c) > .7; this._box(S, u - (a ? .68 : .22), u + (a ? .68 : .22), f - (a ? .22 : .68), f + (a ? .22 : .68), 1.95, 'metal'); const [x, z] = S.P(u + s * .78, f + c * .78); S.pick = { x, z, yaw: S.yaw + v + Math.PI, u: u + s * .78, f: f + c * .78 }; S.rack = { u, f, v }; }

  /** Outer walls and the way in. */
  _shell(S) {
    const w = S.W / 2, p = S.p, store = S.B.store, dw = store ? 2.1 : 1.9; S.w = w - WALL; S.d = S.D - WALL; S.door = this._doorAt(S, p); S.dw = dw;
    if (S.lot) { this._box(S, -w, -w + WALL, -S.D, 0, 4.2); this._box(S, w - WALL, w, -S.D, 0, 4.2); this._box(S, -w, w, -S.D, -S.D + WALL, 4.2); this._box(S, -w, w, -S.D, 0, S.kind === 'gable' ? 3.4 : 1.4, 'stone', S.y + CEIL + .05); }
    // the front: glass from wall to wall, or a wall with windows in it. holes: [from u, to u, from height, to height]
    const a = S.door - dw / 2, c = S.door + dw / 2, L = -w + (S.lot ? WALL : .12), R = -L; S.panes = S.kind === 'gable' || ['smoke', 'ox', 'kettle'].includes(S.b); S.holes.push({ t: 'door', u0: a, u1: c, y0: 0, y1: 2.45 });
    if (S.panes) { for (const [x0, x1] of [[L, a], [c, R]]) { const m = x1 - x0, n = Math.floor(m / 2.5); for (let i = 0; i < n; i++) { const q = x0 + (i + .5) * m / n; S.holes.push({ t: 'pane', u0: q - .85, u1: q + .85, y0: .8, y1: 2.5 }); } if (!n && m > 1.5) S.holes.push({ t: 'pane', u0: (x0 + x1) / 2 - .5, u1: (x0 + x1) / 2 + .5, y0: .8, y1: 2.5 }); } } else { const y0 = S.kind === 'diner' ? .85 : .12, y1 = S.kind === 'diner' ? 2.75 : 3.15; if (a - L > .3) S.holes.push({ t: 'glass', u0: L, u1: a - .06, y0, y1 }); if (R - c > .3) S.holes.push({ t: 'glass', u0: c + .06, u1: R, y0, y1 }); S.holes.push({ t: 'glass', u0: a, u1: c, y0: 2.5, y1 }); }
    this._wall(S, -w, -.08, a - .05, -.08); this._wall(S, c + .05, -.08, w, -.08); if (!store) for (const s of [-1, 1]) this._wall(S, S.door + s * (dw / 2 - .02), -.05, S.door + s * (dw / 2 - .02), .78, 2.3, 'glass'); // the leaves of the open door
    this._light(S, 0, 1.6, 2.9, S.W * .75, .85); this._light(S, 0, -S.D * .4, 2.8, S.W * .62, .9, 1, true); this._light(S, S.door, -S.D * .75, 2.8, 6, .7, 1, true);
    for (const f of S.D > 8 ? [-2.3, -4.9, -7.4] : [-2.4, -6]) this._add(S, 'strip', 0, f, 0, { w: S.w * 2 - 1.8 });
  }
  /** Restaurants and cafés: the counter at the back, tables by the window. */
  _food(S) {
    const { w, d, p, door } = S, cafe = !!S.B.cafe, L = Math.min(2 * w - 2.9, 7.6), m = -p * (w - L / 2), f = -d + 1.95; this._rack(S, p * (w - .24), -3.35, -p * Math.PI / 2);
    this._add(S, 'counter', m, f, 0, { w: L, glass: cafe, till: m + p * (L / 2 - 1.1) }); this._box(S, m - L / 2, m + L / 2, f - .36, f + .36, 1.06, 'wood'); const e = m + p * L / 2; this._add(S, 'gate', e, (f - .3 - d) / 2, 0, { l: d + f - .3 }); this._box(S, e - .05, e + .05, -d, f, 1.06, 'wood');
    const n = Math.max(1, Math.floor(L / 2.15)); for (let i = 0; i < n; i++) this._add(S, 'board', m + (i - (n - 1) / 2) * 2.12, -d + .05, 0, { y: 2.12, w: 2.0, pic: i % 2 }); this._add(S, 'hatch', m - p * .4, -d + .04, 0, { w: Math.min(2.6, L - 2) }); this._add(S, 'word', S.rack.u + -p * .03, S.rack.f, S.rack.v, { word: 'collect', y: 2.12, w: 1.35 }); this._add(S, 'word', m + p * (L / 2 - 1.1), -d + .06, 0, { word: 'order', y: 1.62, w: .9 });
    const till = m + p * (L / 2 - 1.1); this._desk(S, 'menu', m - L / 2 - .1, m + L / 2 + .1, f + .36, f + 1.85, 0, -1); S.reader = { u: till, f: f + .28, h: 1.12 }; S.spots = [.63, -.48].map(q => ({ u: till + p * q, f: f + .07, h: 1.056, v: Math.PI })); this._staff(S, till, f - .82, 0, 'vendor', [[1.68, 0], [2.6, .15], [3.45, -.1]]); if (L > 4.4) this._staff(S, m - p * (L / 2 - 1.4), f - .9, 0, 'chef', []);
    // tables wherever nobody has to pass
    const rows = [-1.75, -4.4].filter(q => q - 1.2 > f + 1.35), T = []; for (const [i, q] of rows.entries()) for (let u = -p * (w - 1.3), k = 0; (door - u) * p > 2.35; u += p * 2.62, k++) { const h = hash2(S.x + u * 7 | 0, i + 3), g = h < .5 ? 0 : Math.PI / 2; this._table(S, u, q, g, h > .72 || h < .22 ? 4 : 2, cafe || S.panes); T.push([u, q]); }
    for (const [u, q] of T) this._add(S, 'pendant', u, q); this._add(S, 'plant', -p * (w - .45), f + 1.0); for (const [k, q] of [[0, -2.2], [1, -5.1]]) this._add(S, 'poster', -p * (w - .03), q, p * Math.PI / 2, { y: 1.35, i: (S.B.name.length * 3 + k * 5 + this.list.indexOf(S)) % 8 }); this._add(S, 'badge', p * (w - .03), -d + 2.6, -p * Math.PI / 2, { y: 1.5, w: 1.25 });
    this._way(S, [[door, 2.7], [door, -2.2], [door, f + 1.75], [m, f + 1.75]], .5, .75, true);
  }
  /** Convenience stores and filling stations: shelves, fridges along the back, the till by the door. */
  _store(S) {
    const { w, d, p, door } = S, V = -p * Math.PI / 2, life = this.out.life, look = (u, f, v) => { const [x, z] = S.P(u, f); (life.view ||= []).push({ x, z, yaw: S.yaw + v }); }; const cu = p * (w - 1.72); this._add(S, 'counter', cu, -3.0, V, { w: 2.7, till: 0, shop: 1 }); this._box(S, cu - .36, cu + .36, -4.35, -1.65, 1.06, 'wood'); for (const q of [-1.7, -4.3]) { this._add(S, 'gate', (cu + p * w) / 2 + p * .15, q, Math.PI / 2, { l: w - Math.abs(cu) - .3 }); this._box(S, cu, p * w, q - .05, q + .05, 1.06, 'wood'); }
    this._add(S, 'shelves', p * (w - .16), -3.0, V, { l: 2.5, h: 2.1, kind: 1 }); this._desk(S, 'till', ...[cu - p * 1.85, cu - p * .36].sort((a, b) => a - b), -4.5, -1.5, p, 0); S.reader = { u: cu - p * .28, f: -3.0, h: 1.12 }; S.spots = [-2.47, -3.53].map(q => ({ u: cu - p * .04, f: q, h: 1.056, v: p * Math.PI / 2 })); this._staff(S, p * (w - .82), -2.7, V, 'vendor', [[1.72, 0], [2.0, -1.0], [2.1, -1.95]]); this._rack(S, p * (w - .24), -5.35, V); this._add(S, 'word', p * (w - .27), -5.35, V, { word: 'collect', y: 2.12, w: 1.35 }); this._add(S, 'word', p * (w - .05), -3.0, V, { word: 'till', y: 2.3, w: 1.1 });
    const n = Math.floor((2 * w - .5) / 1.02); this._desk(S, 'cold', -n * .51, n * .51, -d + .72, -d + 1.75, 0, -1); this._add(S, 'fridge', 0, -d + .38, 0, { n }); this._box(S, -n * .51, n * .51, -d, -d + .74, 2.1, 'metal'); for (let i = 1; i < n - 1; i += 3) look((i - (n - 1) / 2) * 1.02, -d + 1.45, Math.PI);
    const len = d - 4.7, mid = -(2.35 + len / 2); for (let u = -p * (w - 2.55), k = 0; (door - u) * p > 1.95; u += p * 2.4, k++) { for (const s of [-1, 1]) this._desk(S, 'dry', ...[u + s * .42, u + s * 1.35].sort((a, b) => a - b), mid - len / 2 - .2, mid + len / 2 + .2, -s, 0); this._add(S, 'gondola', u, mid, 0, { l: len, k }); this._box(S, u - .42, u + .42, mid - len / 2, mid + len / 2, 1.5, 'metal'); look(u + .95, mid + (hash2(k, 5) - .5) * len * .6, -Math.PI / 2); }
    this._desk(S, 'dry', ...[-p * (w - .38), -p * (w - 1.35)].sort((a, b) => a - b), -(d + 1.2) / 2 - (d - 3.2) / 2, -(d + 1.2) / 2 + (d - 3.2) / 2, -p, 0); this._add(S, 'shelves', -p * (w - .2), -(d + 1.2) / 2, p * Math.PI / 2, { l: d - 3.2, h: 2.0, kind: 0 }); this._box(S, -p * w, -p * (w - .4), -(d + 1.2) / 2 - (d - 3.2) / 2, -(d + 1.2) / 2 + (d - 3.2) / 2, 2.0, 'metal');
    const cx = -p * (w - 1.7); if (Math.abs(cx - door) > 2.3) { this._desk(S, 'hot', cx - 1, cx + 1, -2.05, -.94, 0, 1); S.brew = { u: cx + .35, f: -.84, h: .962, v: 0 }; this._add(S, 'coffee', cx, -.62, Math.PI, { w: 1.7 }); this._box(S, cx - .85, cx + .85, -.95, -.3, 1.0, 'wood'); } this._add(S, 'poster', p * (w - .03), -d + 1.6, V, { y: 1.35, i: 5 }); this._add(S, 'poster', p * (w - .03), -d + 2.9, V, { y: 1.35, i: S.lot ? 6 : 2 }); this._add(S, 'word', -p * (w * .4), -.16, 0, { word: 'open', y: 2.35, w: 1.2, out: 1 });
    this._way(S, [[door, 2.7], [door, -1.6], [door, -d + 1.7], [-p * (w - 1.4), -d + 1.7]], .45, .8, true);
  }
  /** Sells through a hatch: a hut, tables under parasols, and the shelf for drivers at its side. */
  _hut(S) {
    const w = S.W / 2, p = S.p; S.w = w - .12; S.d = S.D - .12; S.door = 0; this._box(S, -w, w, -S.D, 0, 3.1, 'wood'); S.holes.push({ t: 'hatch', u0: -1.75, u1: 1.75, y0: 1.08, y1: 2.35 }); this._desk(S, 'menu', -1.8, 1.8, .2, 1.9, 0, -1); S.spots = [{ u: 1.18, f: .22, h: 1.092, v: Math.PI }, { u: -.95, f: .22, h: 1.092, v: Math.PI }]; this._staff(S, .5, -.78, 0, 'vendor', [[2.0, 0], [2.85, .2], [3.7, -.05], [4.5, .15]]); this._staff(S, -.9, -1.2, 0, 'chef', []); this._rack(S, p * (w + .75), -.3, 0); this._add(S, 'word', S.rack.u, S.rack.f + .24, 0, { word: 'collect', y: 2.08, w: 1.35 }); this._add(S, 'board', p * -(w - .42), .05, 0, { y: 1.12, w: 0, tall: 1 }); this._light(S, 0, 1.4, 2.5, 8, 1); this._light(S, 0, -1.2, 2.4, 4, .8, 1, true); this._way(S, [[p * 4.4, 6.4], [p * 1.6, 5.4], [-p * 1.6, 5.4], [-p * 4.4, 6.4]], .8, .7);
    const life = this.out.life; for (const [u, f] of [[-p * 5.4, 2.4], [-p * 6.0, -1.4], [-p * 9.2, .6]]) { const k = (S.s | 0) % 5; this._thing(S, 'parasol', u, f, 0, 1, (k + (u | 0) + 9) % 5); const a = hash2(u * 10 | 0, f * 10 | 0) * 6.28; for (let i = 0; i < 3; i++) { const t = a + i * 2.1, cu = u + Math.sin(t) * .98, cf = f + Math.cos(t) * .98, o = this._thing(S, 'chair', cu, cf, t + Math.PI), [x, z] = S.P(cu, cf); life.seats.push({ x, z, yaw: S.yaw + t + Math.PI, h: .46, cafe: 1, o, t: [...S.P(u, f), .765, .55], shop: S.id }); } }
  }

  // ---- outside, in town
  _street(S) {
    const out = this.out, c = this.w.city, F = S.at[2], half = Math.abs(S.z - 1560) < 20 ? c.hb : c.hs, z0 = S.z + F * (S.house ? 4.6 + half : 14), big = half === c.hb, [x] = S.P(S.door, 0), z = z0 - F * (half - 1.25); S.stop = { x, z, yaw: F > 0 ? -Math.PI / 2 : Math.PI / 2 }; // F: the shop looks south, its side of the street runs west
    S.stop.yaw = F > 0 ? -Math.PI / 2 : Math.PI / 2; S.kerb = { x, z: z0 - F * half, w: 12, F, big }; const near = (o, r) => Math.abs((o.x ?? o[0]) - x) < r && Math.abs((o.z ?? o[2]) - z) < 3; out.parked = out.parked.filter(o => !near(o, 8.5)); // double yellow lines: nobody parks here, but one may load
    // whatever stands in front of the door moves along the pavement; café tables there are given up
    { const P = (o, r) => Math.abs(o.x - x) < r && (o.z - S.z) * F > -.5 && (o.z - S.z) * F < 5, gone = new Set(), drop = o => { gone.add(o); o.dead = o.gone = true; out.inst[o.t][o.i][4] = 0; }; for (const o of out.smash) if (o.t === 'parasol' && P(o, 2.6)) { drop(o); for (const c of out.smash) if (c.t === 'chair' && hypot2(c.x - o.x, c.z - o.z) < 1.2) drop(c); } if (gone.size) out.life.seats = out.life.seats.filter(s => !gone.has(s.o)); }
    const clear = (a, b) => Math.abs(a - x) < 1.5 && (b - S.z) * F > 0 && (b - S.z) * F < 4.8; for (const o of out.smash) if (!o.room && clear(o.x, o.z) && !['lamp', 'light', 'ped', 'chair', 'parasol'].includes(o.t)) { const q = out.inst[o.t][o.i], to = x + (o.x >= x ? 2.1 : -2.1); for (const s of out.life.seats) if (s.o === o) s.x += to - o.x; q[0] = o.x = to; }
    if (['crust', 'slow', 'crumb', 'spare', 'turning'].includes(S.b)) this._add(S, 'awning', 0, 0, 0, { w: S.W - .3 }); this._add(S, 'blade', -S.p * (S.W / 2 - .45), 0, 0); this._light(S, S.door, 2.4, 3.2, 5, .6);
  }
  // ---- outside, in the country
  _yard(S) {
    const q = S.lot, out = this.out, W = this.w, fuel = S.B.fuel, hut = S.kind === 'hut', p = S.p, G = q.at, seed = (S.s | 0) + S.road.length * 31, thing = (t, u, d, v = 0, s = 1, k = 0) => { const [x, z] = G(u, d); return this.smash(t, x, W.ground(x, z, q.y + 3, {}).y, z, q.yaw + v, s, k); };
    // two ways in from the road, a strip of green between them. gaps: [from u, to u]
    const e = q.L / 2, gap = hut ? 8 : 9.5; q.gaps = [[-e + 1.2, -e + 1.2 + gap], [e - 1.2 - gap, e - 1.2]]; q.green = (u, d) => d < VERGE && d > .4 && !q.gaps.some(g => u > g[0] && u < g[1]) || Math.abs(u) > e - .9 || d > q.D - .9; const mid = e - 1.2 - gap - .4;
    for (let u = -mid + 1; u <= mid - .9; u += 2.1) if (Math.abs(u) > 1.6) thing('hedge', u, 1.9, Math.PI / 2); for (const s of [-1, 1]) for (let d = 4; d < q.D - 1; d += 2.1) thing('hedge', s * (e - .45), d, 0); for (let u = -e + 1.2; u < e - 1; u += 2.1) if (Math.abs(u) > S.W / 2 + 1.4 || hut) thing('hedge', u, q.D - .45, Math.PI / 2);
    // the sign by the road, so that it can be read from a car
    { const [x, z] = G(0, 1.9); S.pylon = { x, z, y: q.h(0), yaw: q.yaw + Math.PI / 2, h: fuel ? 7.4 : hut ? 5 : 6.4, style: S.kind === 'gable' ? 'post' : 'mast' }; for (const s of S.kind === 'gable' ? [0] : [-.8, .8]) { const [a, b] = G(0, 1.9 + s); W.addBox({ x: a, z: b, yaw: q.yaw, hx: .14, hz: .14, y: q.y - 1, h: 7, kind: 'metal' }); } out.lamps.push({ x, y: q.y + 4.6, z, r: 11, c: 1, k: .8 }); }
    // where the cars stand: a row of bays in front of the building; the one by the door is kept for whoever collects something
    const bay = (u, d, v, free) => { const [x, z] = G(u, d), y = W.ground(x, z, q.y + 3, {}).y; q.bays.push({ u, d, v, free }); if (free) S.stop = { x, z, yaw: q.yaw + v }; else if (hash2(seed + q.bays.length * 7, 12) < .42) out.parked.push({ x, y, z, yaw: q.yaw + v + (hash2(seed, q.bays.length) < .25 ? Math.PI : 0), seed: 12000 + seed * 13 + q.bays.length * 71, kerb: false, flat: 1 }); };
    if (hut) { for (const s of [-1, 1]) for (let k = 0; k < 3; k++) bay(s * (6.6 + k * 2.8), s === p ? 9.2 : 6.6, Math.PI, s === p && !k); } else if (fuel) { for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const u = s * (S.W / 2 + 3.2 + k * 2.8); if (Math.abs(u) < e - 1.6) bay(u, q.front + 2.6, Math.PI, false); } const [x, z] = G(S.door, 18); S.stop = { x, z, yaw: q.yaw - Math.PI / 2 }; q.box = { u: S.door, d: 18, l: 6.4, w: 2.7 }; } else { const n = Math.floor((q.L - 6) / 2.8), at = Math.round((S.door + (n - 1) * 1.4) / 2.8); for (let k = 0; k < n; k++) { const u = (k - (n - 1) / 2) * 2.8; bay(u, 11.9, Math.PI, k === at); } }
    if (fuel) { // four pumps under a roof
      const c = q.canopy = { u: 0, d: 10.8, w: 14.6, l: 9.2, h: 4.9 }; for (const s of [-1, 1]) { const [x, z] = G(s * 4.1, c.d); W.addBox({ x, z, yaw: q.yaw, hx: .32, hz: .32, y: q.y - 1, h: 6, kind: 'metal' }); for (const t of [-1, 1]) { const [a, b] = G(s * 4.1, c.d + t * 2.1); W.addBox({ x: a, z: b, yaw: q.yaw, hx: .32, hz: .55, y: q.y - 1, h: 2.7, kind: 'metal' }); } out.lamps.push({ x, y: q.y + 4.7, z, r: 15, c: 2, k: 1.1 }); } S.pumps = [-1, 1].flatMap(s => [-1, 1].map(t => ({ u: s * 4.1, d: c.d + t * 2.1 }))); }
    else for (const s of [-1, 1]) { const u = s * (e - 1.6), d = hut ? 11 : 8.2, [x, z] = G(u, d), v = -s * Math.PI / 2, yaw = q.yaw + v, y = q.h(u); this.put('lamp', x, y, z, yaw, 1, 1); W.addBox({ x, z, yaw, hx: .12, hz: .12, y: y - 1, h: 8, kind: 'pole' }); out.lamps.push({ x: x + Math.sin(yaw) * 2.1, y: y + 7, z: z + Math.cos(yaw) * 2.1, r: 19, c: 1 }); }
    if (!hut) { const b = S.door - S.p * 3.2, o = thing('bench', b, q.front - .75, 0), [x, z] = G(b, q.front - .75); for (const u of [-.55, .1, .65]) out.life.seats.push({ x: x + q.C * u, z: z - q.s * u, yaw: q.yaw, h: .45, o }); thing('bin', S.door + S.p * 1.7, q.front - .5); thing('planter', -S.p * (S.W / 2 - .8), q.front - .62); thing('planter', S.door - S.p * 1.75, q.front - .55, 0, .8); } else thing('bin', -p * 3.3, 12.6);
    this._way(S, hut ? [[-q.L / 2 + 3, 4.6], [q.L / 2 - 3, 4.6]] : [[-S.W / 2, 1.62], [S.W / 2, 1.62]], .28, .45); { const [x, z] = G(p * -(hut ? 8 : 9), hut ? 9.5 : 15.2); out.life.talk.push({ x, z, yaw: 0, n: 2 }); }
  }
}
