// Addresses: where people on the island live, work and meet, the way the phone knows them. Each has a kerb where somebody can be picked up or set down,
// and a place on the road to stop beside it; houses also have a front door that can really be reached on foot. No DOM, no three.js.
import { Walker } from './walk.js';
import { frontDoor } from '../world/homes.js';
import { clamp, hypot2 } from '../core/math.js';

/** Names of the parts of the island, and how far they reach. */
const AREAS = [['Port Lantern', 300, 1470, 640], ['Fennimore', -60, 400, 520], ['the airport', -1270, 1230, 420], ['Gull Key', 1960, 1880, 420], ['Kettle Lake', 700, -640, 560], ['Mount Orrin', -420, -1300, 620], ['Mount Maeve', 520, -1290, 420], ['Whisper Wood', 1480, -260, 620], ['Amber Mesa', -1500, -240, 560], ['The Pan', -1300, 900, 480], ['Kestrel Point', 2280, -820, 460], ['the east coast', 2260, 420, 760], ['the south coast', -640, 1940, 760], ['the west cape', -1840, -980, 640], ['the west coast', -2080, 240, 620], ['the north shore', -300, -2080, 1000], ['the north-east coast', 1500, -1500, 620], ['Tall Pines', 2560, -2540, 1250], ['Loon Lake', 2760, -2210, 330]];
export const areaOf = (x, z) => { let b = 'Sorrel Island', m = 1; for (const [n, a, c, r] of AREAS) { const d = hypot2(x - a, z - c) / r; if (d < m) { m = d; b = n; } } return b; };
/** Places everybody knows: id, name, x, z, and what kind of place it is. */
const SPOTS = [['garage', 'Mags’ garage', 18, 1682, 'garage'], ['clock', 'Clock Square', 492, 1686, 'square'], ['market', 'Weaver Market', 270, 1446, 'market'], ['chapel', 'The white chapel', 262, 1232, 'chapel'], ['belvedere', 'The bandstand', 390, 1132, 'view'], ['bay', 'Bay Park', 270, 1576, 'park'], ['harbour', 'Harbour night market', 372, 1804, 'market'], ['pier', 'The harbour wall', 640, 1804, 'view'], ['air', 'Airport, departures', -1270, 1249, 'airport'], ['airfield', 'Gull Key airstrip', 1926, 1979, 'airport'], ['light', 'Kestrel Point lighthouse', 2318, -838, 'light'], ['top', 'Mount Orrin lookout', NaN, NaN, 'top'], ['maeve', 'Mount Maeve lookout', NaN, NaN, 'top'], ['ring', 'Saltmarsh Ring, the stands', NaN, NaN, 'ring'], ['falls', 'Lost Hat Falls', 2480, -2628, 'view'], ['cabin', 'Loon Lake Cabin', 2962, -2374, 'view'], ['camp', 'Camp Marshmallow', 2466, -2116, 'park'], ['tower', 'Lookout Tower', 2476, -3278, 'view'], ['giant', 'The Old Giant', 2166, -2214, 'view']];

/** Can somebody walk from a to b without climbing over anything? The places in between, or null. */
function path(W, a, b) {
  const d = hypot2(b[0] - a[0], b[1] - a[1]), nx = (b[0] - a[0]) / (d || 1), nz = (b[1] - a[1]) / (d || 1), clear = (p, q) => { const l = hypot2(q[0] - p[0], q[1] - p[1]), n = Math.ceil(l / .25); let y = null; for (let i = 0; i <= n; i++) { const x = p[0] + (q[0] - p[0]) * i / (n || 1), z = p[1] + (q[1] - p[1]) * i / (n || 1), g = W.fits(x, z, y ?? W.w.ground(x, z).y, null, .02); if (Number.isNaN(g) || W.deep(x, z, g) > .2 || (y !== null && Math.abs(g - y) > .42)) return false; y = g; } return true; };
  if (clear(a, b)) return []; for (const k of [2, -2, 3.5, -3.5, 5.5, -5.5, 8, -8, 11, -11]) for (const f of [.85, .5, .2]) { const m = [a[0] + nx * d * f + nz * k, a[1] + nz * d * f - nx * k]; if (clear(a, m) && clear(m, b)) return [m]; } for (const k of [3, -3, 6, -6, 9, -9]) { const m = [a[0] + nx * 1.8 + nz * k, a[1] + nz * 1.8 - nx * k], n = [b[0] - nx * 1.6 + nz * k, b[1] - nz * 1.6 - nx * k]; if (clear(a, m) && clear(m, n) && clear(n, b)) return [m, n]; } return null;
}

export class Addresses {
  constructor(world) {
    this.w = world; this.list = []; this.W = new Walker(world, { cars: () => [], folk: () => [], seats: () => [], seed: 1, id: -9 }); this.taken = new Map(); this._homes(); this._town(); this._spots(); this._shops(); this.byId = Object.fromEntries(this.list.map(a => [a.id, a])); this.homes = this.list.filter(a => a.door); this.kerbs = this.list.filter(a => a.kind !== 'shop' || a.S);
  }
  /** The road beside a place: where a car stops, and where somebody waits for it. */
  _kerb(x, z, out = 1.25) {
    const w = this.w, k = w.closestEdge(x, z); if (!k) return null; const r = k.e.r, s0 = r.s[k.e.i0] + k.s; for (const ds of [0, 9, -9, 16, -16]) { const q = this._at(x, z, out, k.d, r, s0 + ds); if (q) return q; } return null;
  }
  _at(x, z, out, dist, r, s) {
    const w = this.w; if (s < 2 || s > r.length - 2) return null; const p = r.point(s, 0, {}), side = (x - p.x) * p.tz - (z - p.z) * p.tx > 0 ? 1 : -1, [i] = r.at(s), town = r.type === 'street' || (r.name === 'coast' && w.inCity(p.x, p.z)), hw = town ? r.name === 'coast' ? w.city.hb : r.hw : Math.max(r.hw, side > 0 ? r.wl[i] : r.wr[i]), at = u => [p.x + p.tz * u * side, p.z - p.tx * u * side]; if (r.br[i] || r.dug(i)) return null;
    const [sx, sz] = at(hw - (town ? 1.25 : Math.min(2.2, r.hw * .5))); for (const e of [out, out + .8, out + 1.6, out + 2.6]) { const [X, Z] = at(hw + e), y = w.ground(X, Z).y; if (Number.isNaN(this.W.fits(X, Z, y, null, .2)) || w.waterLevel(X, Z) > y) continue; const o = w.nearest(X, Z, {}); if (o.road && o.d < o.road.hw + .1) continue; return { r, s, side, d: dist, x: X, z: Z, y, yaw: Math.atan2(-p.tz * side, p.tx * side), stop: { x: sx, z: sz, y: w.ground(sx, sz).y, yaw: Math.atan2(p.tx, p.tz) + (side > 0 ? Math.PI : 0) } }; } return null;
  }
  /** House numbers go up along the road, odd ones on its left. */
  _name(r, s, side) { const t = r.title || r.name; let n = 2 * Math.floor(s / 9) + (side > 0 ? 1 : 2); const T = this.taken.get(t) || new Set(); this.taken.set(t, T); while (T.has(n)) n += 2; T.add(n); return `${n} ${t.replace(/St$/, 'Street').replace(/Ave$/, 'Avenue')}`; }
  _add(k, o) { const a = { x: k.x, z: k.z, y: k.y, yaw: k.yaw, stop: k.stop, r: k.r, s: k.s, side: k.side, area: areaOf(k.x, k.z), door: null, via: [], ...o }; this.list.push(a); return a; }
  /** Houses with a front door. */
  _homes() {
    const w = this.w; let n = 0; for (const b of w.props.buildings) {
      const D = frontDoor(w, b); if (!D || D.shut) continue; const { row } = D, S = Math.sin(b.yaw), C = Math.cos(b.yaw), out = row ? .90 : .80, dx = D.x, dz = D.z, fx = dx + S * out, fz = dz + C * out, k = this._kerb(fx, fz); if (!k || k.d - k.r.hw > 30) continue; const g = w.ground(fx, fz).y; if (Math.abs(D.y - g) > .55) continue; const via = path(this.W, [k.x, k.z], [fx, fz]); if (!via) continue;
      this._add(k, { id: 'h' + n++, name: this._name(k.r, k.s, k.side), kind: 'home', door: D, at: { x: fx, z: fz, y: g }, via, b });
    }
  }
  /** Flats and offices in town: people wait for a car at the kerb in front of them. */
  _town() { let n = 0; for (const b of this.w.props.buildings) { if (b.kind !== 'city' || !b.front || b.style === 5 || b.shop) continue; const F = Math.sign(b.front), x = Math.abs(b.front) === 2 ? b.x + F * (b.w / 2 + 2) : b.x, z = Math.abs(b.front) === 2 ? b.z : b.z + F * (b.d / 2 + 2), k = this._kerb(x, z, 1.0); if (!k || k.d > 22) continue; this._add(k, { id: 'c' + n++, name: this._name(k.r, k.s, k.side), kind: 'flat' }); } }
  _spots() {
    const w = this.w, R = w.byName['Saltmarsh Ring']; for (const [id, name, X, Z, kind] of SPOTS) { let x = X, z = Z; if (kind === 'top') { /* on a summit they wait on the square, clear of the cars that turn round there */ const M = id === 'top' ? w.summit : w.maeve; if (!M) continue; const [p, q, v] = id === 'top' ? [[2, 9], [2, 15.5], 0] : [[1.5, -17.4], [1.5, -12.8], -Math.PI / 2], [a, b] = M.at(...p), [c, d] = M.at(...q), y = M.y; this._add({ x: a, z: b, y, yaw: id === 'top' ? M.yaw(Math.PI) : M.yaw(0), stop: { x: c, z: d, y, yaw: M.yaw(v) }, r: M.road, s: M.road.length, side: 1 }, { id, name, kind }); continue; } if (id === 'ring') { const b = w.buildings.filter(b => b.kind === 'grandstand')[0]; if (!b) continue; [x, z] = [b.x - Math.sin(b.yaw) * 9, b.z - Math.cos(b.yaw) * 9]; } const k = this._kerb(x, z); if (k) this._add(k, { id, name, kind }); }
    { const a = w.airport?.kerb, q = this.list.find(p => p.id === 'air'); if (a && q) { /* the taxi rank before the doors is theirs: private cars stop at the crossing opposite */ const y = w.ground(a.x, a.z).y; q.stop = { x: a.x, z: a.z, y, yaw: a.yaw }; q.x = a.x; q.z = a.z - 5.2; q.y = w.ground(q.x, q.z).y; q.yaw = 0; } }
  }
  _shops() { for (const S of this.w.shops?.list || []) { const out = S.P(S.door + S.p * .3 || S.p * 2.4, S.kind === 'hut' ? 3.2 : S.lot ? 1.2 : 3.2), y = this.w.ground(...out, S.y + 2, {}).y; this._add({ x: out[0], z: out[1], y, yaw: S.yaw, stop: { ...S.stop, y: this.w.ground(S.stop.x, S.stop.z, S.y + 2, {}).y }, r: S.lot?.r || null, s: S.s || 0, side: S.side || 1 }, { id: 's-' + S.id, name: S.name, kind: 'shop', S, where: S.where }); } }
  /** The way for a car from one place to another, in metres; Infinity if there is none. */
  far(a, b) { const r = this.w.route({ x: a.x, z: a.z, y: a.y }, { x: b.x, z: b.z, y: b.y }, 1.6); return r ? r.len : Infinity; }
  /** Those between so many metres away, as the crow flies. */
  around(x, z, r0, r1, L = this.list) { return L.filter(a => { const d = hypot2(a.x - x, a.z - z); return d >= r0 && d <= r1; }); }
}
/** "12 Quay Street", or "Smash Lane, Quay Street" for a shop. */
export const full = a => a.kind === 'shop' && a.where ? `${a.name}, ${a.where}` : a.name;
export { clamp };
