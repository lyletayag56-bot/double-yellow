// Finding the way: turns a route into directions ("in 200 m left into Quay Street"), keeps track of how far somebody has got along it, and draws the
// roads, houses and water of the island sharply at any size, for the screen of a phone. No three.js.
import { HALF, WORLD } from '../world/world.js';
import { iconImage } from './icons.js';
import { inCity } from '../world/hill.js';
import { clamp, hypot2, wrapPi } from '../core/math.js';

export const street = t => t.replace(/ St$/, ' Street').replace(/ Ave$/, ' Avenue');
/** The road, or the part of the island, somebody is on. */
export function where(world, x, y, z) { const q = world.nearest(x, z, {}, y + 2); return q.road && q.d < q.road.hw + 14 ? street(q.road.title || q.road.name) : ''; }

/** The way to a place: { L: [{ x, z, s }], turns: [{ s, a, name }], len, to }. a: how far one turns, positive to the left; name: the road one turns into. */
export function plan(world, from, to, last = null) {
  const r = world.route(from, to, 1.3); if (!r) return null; const line = world.line(r.legs, 7), L = [], turns = []; let s = 0; for (const p of line) { const q = L.at(-1); if (q) s += hypot2(p.x - q.x, p.z - q.z); L.push({ x: p.x, z: p.z, s, r: p.road }); } if (last) { const q = L.at(-1); if (q && hypot2(last.x - q.x, last.z - q.z) > 16) { s += hypot2(last.x - q.x, last.z - q.z); L.push({ x: last.x, z: last.z, s, r: null }); } }
  let at = 0; for (let i = 0; i < r.legs.length - 1; i++) { const a = r.legs[i], b = r.legs[i + 1]; at += Math.abs(a.s1 - a.s0); const h = (l, d) => { const R = l.e.r, m = clamp(d, Math.min(l.s0, l.s1), Math.max(l.s0, l.s1)), p = R.point((R.s[l.e.i0] + m) % (R.length || 1), 0, {}), k = l.fwd ? 1 : -1; return Math.atan2(p.tx * k, p.tz * k); }, turn = wrapPi(h(b, b.s0 + (b.fwd ? 14 : -14)) - h(a, a.s1 - (a.fwd ? 14 : -14))), n = street(b.e.r.title || b.e.r.name), other = b.e.r !== a.e.r; if (Math.abs(turn) > .5 || (other && Math.abs(turn) > .28)) turns.push({ s: at, a: turn, name: n }); else if (other && !/ (Street|Avenue)$/.test(n)) turns.push({ s: at, a: 0, name: n }); }
  return { L, turns, len: s, to, j: 0, s: 0, off: 0 };
}
/** Follow somebody along it. Fills in s (metres so far), off (how far beside it they are), next (the turn ahead). */
export function follow(N, x, z) {
  const L = N.L; if (!L.length) return N; let b = 1e12, j = 0; const look = (a, e) => { for (let i = Math.max(0, a); i < Math.min(L.length, e); i++) { const d = (L[i].x - x) ** 2 + (L[i].z - z) ** 2; if (d < b) { b = d; j = i; } } }; look(N.j - 6, N.j + 26); if (b > 1600) look(0, L.length); N.j = j; const p = L[j], q = L[Math.min(L.length - 1, j + 1)], l = hypot2(q.x - p.x, q.z - p.z) || 1, t = ((x - p.x) * (q.x - p.x) + (z - p.z) * (q.z - p.z)) / l; N.s = p.s + clamp(t, -7, l); N.off = Math.sqrt(b); N.left = Math.max(0, N.len - N.s); N.next = N.turns.find(t => t.s > N.s - 6) || null; return N;
}
/** What the arrow on the sign shows: 'left', 'sharp left', 'half left', 'straight', … */
export const way = a => { const k = Math.abs(a), s = a > 0 ? 'left' : 'right'; return k < .28 ? 'straight' : k < .62 ? 'half ' + s : k > 2.1 ? 'sharp ' + s : s; };
/** An arrow in a square of size q around x, y. */
export function arrow(g, a, x, y, q, c) {
  const k = q / 40; g.save(); g.translate(x, y); g.scale(k, k); g.strokeStyle = g.fillStyle = c; g.lineWidth = 5.5; g.lineCap = 'round'; g.lineJoin = 'round'; const tip = (px, py, r) => { g.save(); g.translate(px, py); g.rotate(r); g.beginPath(); g.moveTo(0, -11); g.lineTo(9, 3); g.lineTo(-9, 3); g.closePath(); g.fill(); g.restore(); };
  if (a === 'flag') { g.beginPath(); g.moveTo(-9, 16); g.lineTo(-9, -15); g.stroke(); g.beginPath(); g.moveTo(-9, -16); g.lineTo(14, -9); g.lineTo(-9, -1); g.fill(); g.restore(); return; } const t = clamp(a, -2.6, 2.6); if (Math.abs(t) < .28) { g.beginPath(); g.moveTo(0, 16); g.lineTo(0, -4); g.stroke(); tip(0, -7, 0); g.restore(); return; }
  const s = t > 0 ? -1 : 1, d = Math.min(2.5, Math.abs(t)), ex = Math.sin(d) * s, ey = -Math.cos(d), x0 = -s * 7; g.beginPath(); g.moveTo(x0, 16); g.lineTo(x0, 1); g.quadraticCurveTo(x0, -4, x0 + ex * 5, -4 + ey * 5); g.lineTo(x0 + ex * 11, -4 + ey * 11); g.stroke(); tip(x0 + ex * 13, -4 + ey * 13, d * s); g.restore();
}

const DAY = { sea: '#8fbccb', city: '#dcd6c6', house: '#c9c0ac', case: '#a9a292', road: '#ffffff', main: '#fff6d8', high: '#f7b90a', highc: '#a87a00', dirt: '#c9a576', ink: '#1b1c1f', route: '#e0268c', routec: '#ffffff' }, DARK = { sea: '#1d3440', city: '#303339', house: '#3f434a', case: '#17181a', road: '#6c7078', main: '#858070', high: '#c08e08', highc: '#17181a', dirt: '#5f513f', ink: '#f5f2e7', route: '#ff5fae', routec: '#17181a' };
/** Draws pieces of the island. */
export class Roadmap {
  constructor(world) {
    this.w = world; const R = this.R = [], K = { dirt: 0, street: 1, main: 2, pass: 2, circuit: 1, runway: 1, highway: 3 }; for (const r of world.roads) { const step = r.type === 'street' ? 8 : 2, n = r.closed ? r.n : r.n - 1; for (let a = 0; a < n; a += 24 * step) { const P = [], b = [1e9, 1e9, -1e9, -1e9]; for (let i = a; i <= Math.min(n, a + 24 * step); i += step) { const k = Math.min(i, n) % r.n; if (r.dug(k)) { if (P.length > 1) R.push({ k: K[r.type], hw: r.hw, P: P.splice(0), b: [...b] }); P.length = 0; continue; } P.push(r.x[k], r.z[k]); b[0] = Math.min(b[0], r.x[k]); b[1] = Math.min(b[1], r.z[k]); b[2] = Math.max(b[2], r.x[k]); b[3] = Math.max(b[3], r.z[k]); } if (P.length > 2) R.push({ k: K[r.type], hw: r.hw, P, b }); } }
    this.H = new Map(); for (const b of world.props?.buildings || []) { if (['silo', 'turbine'].includes(b.kind)) continue; const c = Math.cos(b.yaw), s = Math.sin(b.yaw), k = Math.floor(b.x / 128) * 512 + Math.floor(b.z / 128), l = this.H.get(k) || []; this.H.set(k, l); l.push([[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([u, v]) => [b.x + u * c * b.w / 2 + v * s * b.d / 2, b.z - u * s * b.w / 2 + v * c * b.d / 2])); }
  }
  /** Land and water without roads, like a printed map: five metres a dot, made when it is needed for the first time. */
  base() {
    if (this._b) return this._b; const S = 1024, c = this._b = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), I = g.createImageData(S, S), D = I.data, w = this.w, H = w.H, can = w.control.can, P = w.splat, N = 2048, mix = (a, b, t) => { for (let i = 0; i < 3; i++) a[i] += (b[i] - a[i]) * t; }, q = [0, 0, 0];
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const o = j * 2 * N + i * 2, k = j * S + i, h = H[o]; if (h < .1) { const t = Math.min(1, -h / 30); q[0] = 170 - 48 * t; q[1] = 209 - 32 * t; q[2] = 217 - 18 * t; } else { q[0] = 233; q[1] = 228; q[2] = 210; mix(q, [196, 212, 168], can[o] / 255 * .85); mix(q, [236, 207, 168], P.desert[k] / 255 * .9); mix(q, [241, 226, 188], P.sand[k] / 255 * .9); mix(q, [243, 238, 227], P.salt[k] / 255); mix(q, [250, 251, 252], P.snow[k] / 255); const s = ((H[o + 2] ?? h) - h + ((H[o + 2 * N] ?? h) - h)) * 1.5, l = Math.max(-26, Math.min(16, -s * 2.4)); q[0] += l; q[1] += l; q[2] += l; } D[k * 4] = q[0]; D[k * 4 + 1] = q[1]; D[k * 4 + 2] = q[2]; D[k * 4 + 3] = 255; } g.putImageData(I, 0, 0);
    const px = v => (v + HALF) / WORLD * S; g.fillStyle = g.strokeStyle = 'rgb(150,196,209)'; if (w.lake) { g.beginPath(); g.ellipse(px(w.lake.x), px(w.lake.z), 59, 46, 0, 0, 7); g.fill(); } g.lineWidth = 2.6; g.lineCap = g.lineJoin = 'round'; g.beginPath(); for (const p of w.river || []) g.lineTo(px(p[0]), px(p[1])); g.stroke(); return c;
  }
  /**
   * Fill the rectangle x, y, w, h of g. v: { x, z, span: metres across, yaw: what is up (null: north), oy: where on the screen the middle is, 0 to 1 }.
   * o: { route: from plan(), pts: [{ x, z, k: icon | img: a picture | c: colour, s: size, keep: shown at the edge, sel }], me: [{ x, z, yaw, c }], dark }
   * Gives [[x, y, r, point]] for tapping.
   */
  draw(g, x, y, w, h, v, o = {}) {
    const C = o.dark ? DARK : DAY, k = w / v.span, cx = x + w / 2, cy = y + h * (v.oy ?? .5), R = Math.hypot(w, h) / k * .62 + 30; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = C.sea; g.fillRect(x, y, w, h); const turn = v.yaw == null ? 0 : v.yaw + Math.PI; g.translate(cx, cy); g.rotate(turn); g.scale(k, k); g.translate(-v.x, -v.z);
    { const B = this.base(), s = WORLD / B.width; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(B, (v.x - R + HALF) / s, (v.z - R + HALF) / s, 2 * R / s, 2 * R / s, v.x - R, v.z - R, 2 * R, 2 * R); if (o.dark) { g.fillStyle = 'rgba(22,26,32,.80)'; g.fillRect(v.x - R, v.z - R, 2 * R, 2 * R); } }
    if (inCity(v.x, v.z, R)) { g.fillStyle = C.city; g.fillRect(-152, 1428, 1057, 422); g.fillRect(-152, 1098, 942, 330); }
    if (k > .22) { g.fillStyle = C.house; g.beginPath(); /* all of them in one go */ for (let i = Math.floor((v.x - R) / 128); i <= (v.x + R) / 128; i++) for (let j = Math.floor((v.z - R) / 128); j <= (v.z + R) / 128; j++) for (const b of this.H.get(i * 512 + j) || []) { g.moveTo(b[0], b[1]); g.lineTo(b[2], b[3]); g.lineTo(b[4], b[5]); g.lineTo(b[6], b[7]); } g.fill(); }
    g.lineCap = g.lineJoin = 'round'; const L = [[], [], [], []], px = 1 / k, thin = clamp(k * 9, .34, 1), wide = r => Math.max(r.hw * 1.7, [2.2, 3.4, 4.4, 6][r.k] * px * thin); for (const r of this.R) { if (r.b[2] < v.x - R || r.b[0] > v.x + R || r.b[3] < v.z - R || r.b[1] > v.z + R) continue; const w = Math.round(wide(r) * 4) / 4, l = L[r.k], q = l.find(q => q.w === w); q ? q.r.push(r) : l.push({ w, r: [r] }); } /* one stroke for all roads of a kind and width */ const stroke = (q, w) => { g.lineWidth = w; g.beginPath(); for (const { P } of q.r) { g.moveTo(P[0], P[1]); for (let i = 2; i < P.length; i += 2) g.lineTo(P[i], P[i + 1]); } g.stroke(); };
    L.forEach((l, i) => { g.strokeStyle = i === 3 ? C.highc : C.case; for (const q of l) stroke(q, q.w + 2.2 * px * thin); }); L.forEach((l, i) => { g.strokeStyle = [C.dirt, C.road, C.main, C.high][i]; for (const q of l) stroke(q, q.w); });
    if (o.route) { const N = o.route, P = N.L; for (const [c, q] of [[C.routec, 9], [C.route, 5.6]]) { g.strokeStyle = c; g.lineWidth = Math.max(q * px, q * .62); g.beginPath(); let on = false; for (let i = Math.max(0, (N.j || 0) - 1); i < P.length; i++) on ? g.lineTo(P[i].x, P[i].z) : (g.moveTo(P[i].x, P[i].z), on = true); g.stroke(); } }
    const M = g.getTransform(); g.restore(); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); const base = g.getTransform().inverse(), hits = [], at = (X, Z) => { const p = base.transformPoint(new DOMPoint(M.a * X + M.c * Z + M.e, M.b * X + M.d * Z + M.f)); return [p.x, p.y]; };
    for (const p of o.pts || []) { let [a, b] = at(p.x, p.z); const s = p.s || 24, m = s * .5 + 2; if (a < x - m || b < y - m || a > x + w + m || b > y + h + m) { if (!p.keep) continue; } if (p.keep) { a = clamp(a, x + m, x + w - m); b = clamp(b, y + m, y + h - m); } if (p.pin) { g.fillStyle = p.c; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(a, b); g.lineTo(a - s * .36, b - s * .62); g.arc(a, b - s * .8, s * .42, 2.62, .52); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(a, b - s * .8, s * .16, 0, 7); g.fill(); } else if (p.k || p.img) { if (p.sel) { g.fillStyle = '#f7b90a'; g.beginPath(); g.arc(a, b, s * .66, 0, 7); g.fill(); } if (p.img) p.img(g, a - s / 2, b - s / 2, s); else g.drawImage(iconImage(p.k), a - s / 2, b - s / 2, s, s); } else { g.fillStyle = p.c; g.strokeStyle = C.ink; g.lineWidth = 1.2; g.beginPath(); g.arc(a, b, p.r || 4, 0, 7); g.fill(); g.stroke(); } if (p.id) hits.push([a, b, s * .62, p]); }
    for (const m of o.me || []) { const [a, b] = at(m.x, m.z); g.save(); g.translate(a, b); g.rotate((v.yaw == null ? 0 : v.yaw + Math.PI) - m.yaw + Math.PI); g.fillStyle = m.c || '#1a61ad'; g.strokeStyle = '#fff'; g.lineWidth = 2.4; g.lineJoin = 'round'; g.beginPath(); g.moveTo(0, -11); g.lineTo(8, 9); g.lineTo(0, 5); g.lineTo(-8, 9); g.closePath(); g.stroke(); g.fill(); g.restore(); } g.restore(); return hits;
  }
}
