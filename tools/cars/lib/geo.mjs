// Small mesh kit: primitives return {pos, tri}; Geo collects them with normals, slots and uvs.
import { clamp, lerp } from './math.mjs';
import { grad } from './polygonize.mjs';

export const V = { add: (a, b) => a.map((x, i) => x + b[i]), sub: (a, b) => a.map((x, i) => x - b[i]), mul: (a, k) => a.map(x => x * k), dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len: a => Math.hypot(...a), norm: a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); } };
export const metricUV = (p, n) => { const a = n.map(Math.abs), u = a[0] > a[1] && a[0] > a[2] ? [p[2], p[1]] : a[1] > a[2] ? [p[0], p[2]] : [p[0], p[1]]; return [u[0] / 8 + 0.5, u[1] / 8 + 0.5]; };

export class Geo {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.mat = []; this.ao = []; this.tri = []; }
  get nv() { return this.pos.length / 3; } get nt() { return this.tri.length / 3; }
  /** Add a primitive. crease: smoothing angle in degrees. uv: (p, n) => [u, v]. ao: fixed 0..1 or undefined to bake. sharp: materials that change from triangle to triangle do not share corners. */
  prim(m, mat, { crease = 40, uv, ao, xf, sharp } = {}) {
    const P = []; for (let i = 0; i < m.pos.length; i += 3) { const p = [m.pos[i], m.pos[i + 1], m.pos[i + 2]]; P.push(xf ? xf(p) : p); }
    const nt = m.tri.length / 3, fn = [], ar = [], inc = P.map(() => []);
    // weld by position so that seams shade smoothly
    const wk = new Map(), w = P.map((p, i) => { const k = p.map(x => Math.round(x * 2e4)).join(); if (!wk.has(k)) wk.set(k, i); return wk.get(k); });
    for (let t = 0; t < nt; t++) { const [a, b, c] = [0, 1, 2].map(k => P[m.tri[t * 3 + k]]), n = V.cross(V.sub(b, a), V.sub(c, a)), l = V.len(n); fn.push(l > 1e-14 ? n.map(x => x / l) : [0, 0, 0]); ar.push(l); for (let k = 0; k < 3; k++) inc[w[m.tri[t * 3 + k]]].push(t); }
    const cs = Math.cos(crease * Math.PI / 180), seen = new Map(), M = typeof mat === 'function' ? mat : () => mat;
    for (let t = 0; t < nt; t++) {
      if (ar[t] < 1e-13) continue; const ids = [];
      for (let k = 0; k < 3; k++) {
        const v = m.tri[t * 3 + k]; let n = [0, 0, 0]; for (const o of inc[w[v]]) if (V.dot(fn[o], fn[t]) > cs) n = V.add(n, V.mul(fn[o], ar[o])); n = V.norm(n);
        const key = v + '|' + n.map(x => Math.round(x * 60)).join() + (sharp ? '|' + M(P[v], n, t) : ''); let j = seen.get(key);
        if (j === undefined) { j = this.nv; seen.set(key, j); this.pos.push(...P[v]); this.nor.push(...n); this.mat.push(M(P[v], n, t)); this.uv.push(...(uv ? uv(P[v], n, v) : metricUV(P[v], n))); this.ao.push(ao ?? -1); }
        ids.push(j);
      }
      this.tri.push(...ids);
    }
    return this;
  }
  /** Append raw arrays that already carry normals. */
  raw(o, map) { const b = this.nv; for (const x of o.pos) this.pos.push(x); for (const x of o.nor) this.nor.push(x); for (let i = 0; i < o.mat.length; i++) { this.mat.push(o.mat[i]); const u = o.uv[i * 2]; if (u === 9) this.uv.push(...metricUV(o.pos.slice(i * 3, i * 3 + 3), o.nor.slice(i * 3, i * 3 + 3))); else this.uv.push(u, o.uv[i * 2 + 1]); this.ao.push(o.ao ? o.ao[i] : -1); } for (const t of o.tri) this.tri.push(t + b); return this; }
  mirrored() { const g = new Geo(); g.pos = this.pos.map((x, i) => i % 3 ? x : -x); g.nor = this.nor.map((x, i) => i % 3 ? x : -x); g.uv = this.uv.slice(); g.mat = this.mat.slice(); g.ao = this.ao.slice(); for (let i = 0; i < this.tri.length; i += 3) g.tri.push(this.tri[i], this.tri[i + 2], this.tri[i + 1]); return g; }
  merge(g) { const b = this.nv; for (const k of ['pos', 'nor', 'uv', 'mat', 'ao']) for (const x of g[k]) this[k].push(x); for (const t of g.tri) this.tri.push(t + b); return this; }
}

/** Rounded box centred at the origin. */
export function rbox(sx, sy, sz, r = 0.01, seg = 2) {
  const h = [sx / 2, sy / 2, sz / 2]; r = Math.min(r, ...h.map(x => x * 0.98)); const pos = [], tri = [];
  const list = a => { const o = []; for (let i = seg; i >= 0; i--) o.push(-(h[a] - r) - r * Math.tan(i / seg * Math.PI / 4)); return [...o, ...o.map(x => -x).reverse()]; };
  for (let ax = 0; ax < 3; ax++) for (const s of [1, -1]) {
    const u = (ax + 1) % 3, v = (ax + 2) % 3, U = list(u), W = list(v), b = pos.length / 3;
    for (const a of U) for (const c of W) { const p = [0, 0, 0]; p[ax] = s * h[ax]; p[u] = a; p[v] = c; const q = p.map((x, i) => clamp(x, -(h[i] - r), h[i] - r)), d = V.sub(p, q), l = V.len(d) || 1; pos.push(...q.map((x, i) => x + d[i] / l * r)); }
    const n = W.length; for (let i = 0; i < U.length - 1; i++) for (let j = 0; j < n - 1; j++) { const A = b + i * n + j, B = A + n, Cc = B + 1, D = A + 1; if (s > 0) tri.push(A, B, Cc, A, Cc, D); else tri.push(A, Cc, B, A, D, Cc); }
  }
  return { pos, tri };
}
/** Stack of rings with equal point counts. closed: ring wraps. caps: close the two ends. */
export function loft(rings, { closed = true, caps = true, flip = false } = {}) {
  const pos = [], tri = [], n = rings[0].length; for (const r of rings) for (const p of r) pos.push(...p);
  const T = (a, b, c) => flip ? tri.push(a, c, b) : tri.push(a, b, c);
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < (closed ? n : n - 1); j++) { const a = i * n + j, b = i * n + (j + 1) % n, c = a + n, d = b + n; T(a, b, d); T(a, d, c); }
  if (caps) for (const e of [0, rings.length - 1]) { const r = rings[e], pl = r.map((p, i) => i), t = earcut3(r); for (const [a, b, c] of t) e ? T(e * n + pl[a], e * n + pl[b], e * n + pl[c]) : T(pl[a], pl[c], pl[b]); }
  return { pos, tri };
}
/** Tube along a 3D path. r: number or t => number. */
export function tube(pts, r, n = 8, caps = true) {
  const rings = []; let up = null;
  for (let i = 0; i < pts.length; i++) {
    const t = V.norm(V.sub(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)])); if (!up) up = Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const s = V.norm(V.cross(t, up)); up = V.norm(V.cross(s, t)); const R = typeof r === 'function' ? r(i / (pts.length - 1)) : r;
    rings.push(Array.from({ length: n }, (_, j) => { const a = j / n * 2 * Math.PI; return pts[i].map((x, k) => x + R * (Math.cos(a) * s[k] + Math.sin(a) * up[k])); }));
  }
  return loft(rings, { caps });
}
/** Revolve [radius, axial] profile about `axis` through `c`. Profile order decides facing: outward when walking +axis. */
export function lathe(profile, c, axis, n = 24, flip = false) {
  axis = V.norm(axis); const u = V.norm(V.cross(axis, Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), w = V.cross(axis, u);
  return loft(profile.map(([r, a]) => Array.from({ length: n }, (_, j) => { const t = j / n * 2 * Math.PI; return c.map((x, k) => x + axis[k] * a + r * (Math.cos(t) * u[k] + Math.sin(t) * w[k])); })), { caps: false, flip });
}
// ear clipping on a planar ring
function earcut3(r) {
  let n = [0, 0, 0]; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; n = V.add(n, V.cross(a, b)); } n = V.norm(n);
  const u = V.norm(V.cross(Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], n)), w = V.cross(n, u); return earcut(r.map(p => [V.dot(p, u), V.dot(p, w)]));
}
export function earcut(P) {
  const idx = P.map((_, i) => i), out = [], area = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a[0] * b[1] - a[1] * b[0]; } const sg = Math.sign(s); let guard = 0;
  while (idx.length > 3 && guard++ < 5000) {
    let best = -1, bq = -1;
    for (let i = 0; i < idx.length; i++) {
      const a = P[idx[(i + idx.length - 1) % idx.length]], b = P[idx[i]], c = P[idx[(i + 1) % idx.length]], A = area(a, b, c) * sg; if (A <= 1e-14) continue; let ok = true;
      for (const j of idx) { const p = P[j]; if (p === a || p === b || p === c) continue; if (area(a, b, p) * sg >= -1e-12 && area(b, c, p) * sg >= -1e-12 && area(c, a, p) * sg >= -1e-12) { ok = false; break; } }
      if (!ok) continue; const q = A / ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (c[0] - b[0]) ** 2 + (c[1] - b[1]) ** 2 + (a[0] - c[0]) ** 2 + (a[1] - c[1]) ** 2); if (q > bq) { bq = q; best = i; }
    }
    if (best < 0) best = 0; const L = idx.length; out.push(sg > 0 ? [idx[(best + L - 1) % L], idx[best], idx[(best + 1) % L]] : [idx[(best + L - 1) % L], idx[(best + 1) % L], idx[best]]); idx.splice(best, 1);
  }
  if (idx.length === 3) out.push(sg > 0 ? idx : [idx[0], idx[2], idx[1]]); return out.map(t => sg > 0 ? t : t);
}
/** Extrude a flat outline. poly: [[a,b]...], map(a,b,t) -> 3D with t in {0,1}. */
export function extrude(poly, map) {
  const A = poly.map(([a, b]) => map(a, b, 0)), B = poly.map(([a, b]) => map(a, b, 1)), m = loft([A, B], { caps: true });
  // make sure it faces outward
  let v = 0; for (let i = 0; i < m.tri.length; i += 3) { const [a, b, c] = [0, 1, 2].map(k => m.pos.slice(m.tri[i + k] * 3, m.tri[i + k] * 3 + 3)); v += V.dot(a, V.cross(b, c)); }
  if (v < 0) for (let i = 0; i < m.tri.length; i += 3) [m.tri[i + 1], m.tri[i + 2]] = [m.tri[i + 2], m.tri[i + 1]]; return m;
}
export function outward(m) { let v = 0; const c = [0, 0, 0]; for (let i = 0; i < m.pos.length; i++) c[i % 3] += m.pos[i] / (m.pos.length / 3); for (let i = 0; i < m.tri.length; i += 3) { const [a, b, d] = [0, 1, 2].map(k => V.sub(m.pos.slice(m.tri[i + k] * 3, m.tri[i + k] * 3 + 3), c)); v += V.dot(a, V.cross(b, d)); } if (v < 0) for (let i = 0; i < m.tri.length; i += 3) [m.tri[i + 1], m.tri[i + 2]] = [m.tri[i + 2], m.tri[i + 1]]; return m; }
/** Wing: sections [{c:[x,y,z] leading edge, chord, thick, ang (deg, nose down positive), camber}] lofted along x. */
export function wing(sections, n = 9) {
  const rings = sections.map(s => {
    const up = [], lo = [], a = (s.ang ?? 8) * Math.PI / 180, th = s.thick ?? 0.11, cam = s.camber ?? 0.05;
    for (let i = 0; i <= n; i++) { const t = (1 - Math.cos(i / n * Math.PI)) / 2, y = 5 * th * (0.2969 * Math.sqrt(t) - 0.126 * t - 0.3516 * t * t + 0.2843 * t ** 3 - 0.1036 * t ** 4), k = -cam * 4 * t * (1 - t); up.push([t, k + y]); lo.push([t, k - y]); }
    return [...up, ...lo.slice(1, -1).reverse()].map(([t, y]) => { const zz = -t * s.chord, yy = y * s.chord; return [s.c[0], s.c[1] + yy * Math.cos(a) - zz * Math.sin(a), s.c[2] + zz * Math.cos(a) + yy * Math.sin(a)]; });
  });
  return outward(loft(rings));
}
export const move = (x, y, z) => p => [p[0] + x, p[1] + y, p[2] + z];
export const rotX = (a, c = [0, 0, 0]) => p => { const y = p[1] - c[1], z = p[2] - c[2], s = Math.sin(a), k = Math.cos(a); return [p[0], c[1] + y * k - z * s, c[2] + y * s + z * k]; };
export const rotY = (a, c = [0, 0, 0]) => p => { const x = p[0] - c[0], z = p[2] - c[2], s = Math.sin(a), k = Math.cos(a); return [c[0] + x * k + z * s, p[1], c[2] - x * s + z * k]; };
export const rotZ = (a, c = [0, 0, 0]) => p => { const x = p[0] - c[0], y = p[1] - c[1], s = Math.sin(a), k = Math.cos(a); return [c[0] + x * k - y * s, c[1] + x * s + y * k, p[2]]; };
export const chain = (...f) => p => f.reduce((q, g) => g(q), p);

/** First surface hit looking along a projection axis. side: (z,y), rear/front: (x,y), top: (x,z). -> {p, n} or null */
export function hit(f, proj, u, v, from) {
  const D = { side: [-1, 0, 0], rear: [0, 0, 1], front: [0, 0, -1], top: [0, -1, 0] }[proj], O = { side: [1.4, v, u], rear: [u, v, -3.3], front: [u, v, 3.3], top: [u, 2.4, v] }[proj]; if (from !== undefined) O[{ side: 0, rear: 2, front: 2, top: 1 }[proj]] = from; const far = f.reach || 0, end = 6.6 + far * 2; if (far && from === undefined) O.forEach((x, i) => O[i] -= D[i] * far); // big bodies start their rays further out
  let t = 0, d = f(...O); while (d > 0 && t < end) { t += Math.max(d * 0.6, 0.0015); d = f(O[0] + D[0] * t, O[1] + D[1] * t, O[2] + D[2] * t); } if (d > 0) return null;
  let a = t - 0.03, b = t; for (let i = 0; i < 18; i++) { const m = (a + b) / 2; if (f(O[0] + D[0] * m, O[1] + D[1] * m, O[2] + D[2] * m) > 0) a = m; else b = m; }
  const p = O.map((x, i) => x + D[i] * b); return { p, n: grad(f, ...p, 0.003) };
}
/** Thin strip laid on the bodywork along a projected polyline: shut lines, seals, stripes. */
export function ribbon(g, f, proj, pts, w, mat, { lift = 0.0009, ao = 0.12, dim = false } = {}) {
  const H = pts.map(p => hit(f, proj, p[0], p[1])); let run = [];
  const flush = () => {
    if (run.length > 1) {
      const b = g.nv; run.forEach((h, i) => { const a = run[Math.max(0, i - 1)].p, c = run[Math.min(run.length - 1, i + 1)].p, s = V.norm(V.cross(V.sub(c, a), h.n)); for (const q of [1, -1]) { const p = h.p.map((x, k) => x + s[k] * q * w / 2 + h.n[k] * lift); g.pos.push(...p); g.nor.push(...h.n); g.uv.push(...metricUV(p, h.n)); g.mat.push(mat); g.ao.push(ao); } });
      for (let i = 0; i < run.length - 1; i++) { const a = b + i * 2; g.tri.push(a, a + 1, a + 3, a, a + 3, a + 2); }
      // check facing against the first normal
      const q = i => g.pos.slice(i * 3, i * 3 + 3), n = V.cross(V.sub(q(b + 1), q(b)), V.sub(q(b + 3), q(b))); if (V.dot(n, run[0].n) < 0) for (let i = g.tri.length - (run.length - 1) * 6; i < g.tri.length; i += 3) [g.tri[i + 1], g.tri[i + 2]] = [g.tri[i + 2], g.tri[i + 1]];
    } run = [];
  };
  for (const h of H) { if (!h) { flush(); continue; } if (run.length && V.len(V.sub(h.p, run[run.length - 1].p)) > 0.12) flush(); run.push(h); } flush(); return g;
}

/** Keep the part of a mesh where fn(x,y,z) > 0, cutting triangles cleanly at the border. */
export function clip(m, fn) {
  const pos = [], tri = [], P = i => [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]], val = new Map(), F = i => { let v = val.get(i); if (v === undefined) val.set(i, v = fn(...P(i))); return v; }, ids = new Map(), edge = new Map();
  const keep = i => { let j = ids.get(i); if (j === undefined) { j = pos.length / 3; ids.set(i, j); pos.push(...P(i)); } return j; };
  const cut = (a, b) => { const k = a < b ? a + '_' + b : b + '_' + a; let j = edge.get(k); if (j !== undefined) return j; const A = P(a), B = P(b); let lo = 0, hi = 1, fl = F(a); for (let n = 0; n < 14; n++) { const t = (lo + hi) / 2, v = fn(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t); if ((v > 0) === (fl > 0)) lo = t; else hi = t; } const t = (lo + hi) / 2; j = pos.length / 3; edge.set(k, j); pos.push(...A.map((x, i) => x + (B[i] - x) * t)); return j; };
  for (let t = 0; t < m.tri.length; t += 3) { const v = [m.tri[t], m.tri[t + 1], m.tri[t + 2]], out = []; for (let k = 0; k < 3; k++) { const a = v[k], b = v[(k + 1) % 3], fa = F(a) > 0, fb = F(b) > 0; if (fa) out.push(keep(a)); if (fa !== fb) out.push(cut(a, b)); } for (let k = 2; k < out.length; k++) tri.push(out[0], out[k - 1], out[k]); }
  return { pos, tri };
}
