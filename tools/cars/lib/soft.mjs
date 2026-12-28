// Soft implicit shapes and a mesher that cuts them cleanly into materials. Used for motorcycles, riders and helmets.
import { smax, smin, clamp, lerp, shape, curve } from './math.mjs'; import { V, Geo, clip, outward, lathe } from './geo.mjs'; import { polygonize, grad } from './polygonize.mjs'; import { simplify } from './finish.mjs';
const H = Math.hypot, PI = Math.PI;
// ---- implicit shapes, all f(x, y, z), negative inside
export const cap = (a, b, ra, rb = ra, flat = 1) => (x, y, z) => { const p = [(x - a[0]) / flat, y - a[1], z - a[2]], d = [(b[0] - a[0]) / flat, b[1] - a[1], b[2] - a[2]], t = clamp((p[0] * d[0] + p[1] * d[1] + p[2] * d[2]) / (d[0] * d[0] + d[1] * d[1] + d[2] * d[2] + 1e-9), 0, 1); return H(p[0] - d[0] * t, p[1] - d[1] * t, p[2] - d[2] * t) - lerp(ra, rb, t); };
export const ell = (c, r, a = 0) => { const s = Math.sin(a), k = Math.cos(a); return (x, y, z) => { const X = x - c[0], Y = (y - c[1]) * k - (z - c[2]) * s, Z = (y - c[1]) * s + (z - c[2]) * k, q = H(X / r[0], Y / r[1], Z / r[2]), g = H(X / r[0] ** 2, Y / r[1] ** 2, Z / r[2] ** 2); return q * (q - 1) / (g || 1e-6); }; };
export const box = (c, h, r = .02, a = 0) => { const s = Math.sin(a), k = Math.cos(a); return (x, y, z) => { const X = Math.abs(x - c[0]) - h[0] + r, Yp = (y - c[1]) * k - (z - c[2]) * s, Zp = (y - c[1]) * s + (z - c[2]) * k, Y = Math.abs(Yp) - h[1] + r, Z = Math.abs(Zp) - h[2] + r; return H(Math.max(X, 0), Math.max(Y, 0), Math.max(Z, 0)) + Math.min(0, Math.max(X, Y, Z)) - r; }; };
/** A side view (z, y) given thickness: W(z, y) is the half width, k how soft the edge is. */
export const slab = (pts, W, k = .05, r = .02) => { const s = shape(pts, r); return (x, y, z) => smax(s.sd(z, y), Math.abs(x) - W(z, y), k); };
export const wide = (zs, ys, o = {}) => { const a = curve(zs, o.sz ?? .05), b = ys ? curve(ys, o.sy ?? .05) : () => 1; return (z, y) => a(z) * b(y); };
export const uni = (k, ...f) => (x, y, z) => { let v = f[0](x, y, z); for (let i = 1; i < f.length; i++) v = smin(v, f[i](x, y, z), k); return v; };
export const cut = (a, b, k = .02) => (x, y, z) => smax(a(x, y, z), -b(x, y, z), k);
export const lathe_ = (p, c, a, n) => outward(lathe(p, c, a, n));
export const clamp01 = x => clamp(x, 0, 1);
export const bounds = pts => { const z = pts.map(p => p[0]), y = pts.map(p => p[1]); return [Math.min(...z), Math.min(...y), Math.max(...z), Math.max(...y)]; };
/** Mesh an implicit solid into g. zones: [{ mat, sd(x,y,z), uv }] are cut out cleanly, first match wins. */
export function solid(g, f, bx, mat, { h = .012, tris = 1400, err = .0007, zones = [], crease = 50, half = true, q = 2 } = {}) {
  if (q < 2) { h *= 2; tris *= .22; err *= 5; } let m = polygonize(f, bx, h, { half }); const t = new Geo(); t.prim(m, mat, { crease }); if (t.nt > tris) { const s = simplify(t, tris, err, .25); m = { pos: s.pos, tri: s.tri }; const w = new Map(), id = [], pos = []; for (let i = 0; i < m.pos.length; i += 3) { const k = [0, 1, 2].map(a => Math.round(m.pos[i + a] * 1e5)).join(); if (!w.has(k)) { w.set(k, pos.length / 3); pos.push(m.pos[i], m.pos[i + 1], m.pos[i + 2]); } id.push(w.get(k)); } m = { pos, tri: m.tri.map(i => id[i]) }; }
  let rest = m; const N = p => grad(f, p[0], p[1], p[2], .004), put = (mm, mt, uv) => { if (!mm.tri.length) return; const b = g.nv, P = mm.pos, n0 = new Geo(); n0.prim(mm, mt, { crease, uv }); // smooth normals come from the field, except across real edges
    for (let i = 0; i < n0.nv; i++) { const p = n0.pos.slice(i * 3, i * 3 + 3), n = N(p), o = n0.nor.slice(i * 3, i * 3 + 3); if (V.dot(n, o) > .90) for (let k = 0; k < 3; k++) n0.nor[i * 3 + k] = n[k]; if (half && Math.abs(p[0]) < 1e-6) { n0.nor[i * 3] = 0; const l = H(n0.nor[i * 3 + 1], n0.nor[i * 3 + 2]) || 1; n0.nor[i * 3 + 1] /= l; n0.nor[i * 3 + 2] /= l; } } g.merge(n0); };
  for (const z of zones) { if (q < 2 && z.fine) continue; put(clip(rest, (x, y, zz) => -z.sd(x, y, zz)), z.mat, z.uv); rest = clip(rest, z.sd); } put(rest, mat); return g;
}
/** Zone seen from the side: polygon in (z, y); from the front or rear: polygon in (x, y). */
export const zSide = (pts, mat, r = .012, o = {}) => { const s = shape(pts, r); return { mat, sd: (x, y, z) => s.sd(z, y), ...o }; };
export const zEnd = (pts, mat, z0, r = .010, o = {}) => { const s = shape(pts, r), [a, b, c, d] = s.box; return { mat, sd: (x, y, z) => Math.max(s.sd(x, y), z0 > 0 ? z0 - z : z - z0), uv: p => [clamp((p[0] - a) / (c - a), 0, 1), clamp((p[1] - b) / (d - b), 0, 1)], ...o }; };
