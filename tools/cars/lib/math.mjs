// Curves, blends and 2D shapes used to describe car bodies.
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const rad = d => d * Math.PI / 180;
// Cubic smooth max: C2, so reflections flow across the blend.
export function smax(a, b, k) { const m = a > b ? a : b; if (k <= 1e-6) return m; const h = k - Math.abs(a - b); return h <= 0 ? m : m + h * h * h / (6 * k * k); }
export const smin = (a, b, k) => -smax(-a, -b, k);

/** 1D curve through [t, value] points: monotone cubic, then Gaussian-softened, evaluated as a C2 B-spline. */
export function curve(pts, sigma = 0.05, step = 0.006) {
  if (typeof pts === 'number') { const c = pts; const f = () => c; f.d = () => 0; return f; }
  if (typeof pts === 'function') return pts;
  const p = [...pts].sort((a, b) => a[0] - b[0]), n = p.length;
  const h = [], s = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) { h[i] = p[i + 1][0] - p[i][0]; s[i] = (p[i + 1][1] - p[i][1]) / h[i]; }
  if (n === 2) m[0] = m[1] = s[0];
  else {
    for (let i = 1; i < n - 1; i++) if (s[i - 1] * s[i] > 0) { const a = 2 * h[i] + h[i - 1], b = h[i] + 2 * h[i - 1]; m[i] = (a + b) / (a / s[i - 1] + b / s[i]); }
    m[0] = s[0] * 1.5 - m[1] * 0.5; m[n - 1] = s[n - 2] * 1.5 - m[n - 2] * 0.5;
  }
  const raw = t => {
    if (t <= p[0][0]) return p[0][1] + m[0] * (t - p[0][0]);
    if (t >= p[n - 1][0]) return p[n - 1][1] + m[n - 1] * (t - p[n - 1][0]);
    let i = 0; while (t > p[i + 1][0]) i++;
    const u = (t - p[i][0]) / h[i], u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * p[i][1] + (u3 - 2 * u2 + u) * h[i] * m[i] + (-2 * u3 + 3 * u2) * p[i + 1][1] + (u3 - u2) * h[i] * m[i + 1];
  };
  const pad = 0.5, t0 = p[0][0] - pad, N = Math.ceil((p[n - 1][0] + pad - t0) / step) + 4;
  let tab = new Float64Array(N); const R = Math.ceil(3 * sigma / step), w = [];
  let ws = 0; for (let i = -R; i <= R; i++) { const g = sigma > 0 ? Math.exp(-0.5 * (i * step / sigma) ** 2) : 1; w.push(g); ws += g; }
  for (let j = 0; j < N; j++) { let a = 0; for (let i = -R; i <= R; i++) a += w[i + R] * raw(t0 + (j + i) * step); tab[j] = a / ws; }
  const f = t => {
    let x = (t - t0) / step; x = x < 1 ? 1 : x > N - 3 ? N - 3 : x; const i = x | 0, u = x - i, v = 1 - u;
    return (v * v * v * tab[i - 1] + (3 * u * u * u - 6 * u * u + 4) * tab[i] + (3 * v * v * v - 6 * v * v + 4) * tab[i + 1] + u * u * u * tab[i + 2]) / 6;
  };
  f.d = t => {
    let x = (t - t0) / step; if (x < 1 || x > N - 3) return 0; const i = x | 0, u = x - i, v = 1 - u;
    return (-v * v * tab[i - 1] + (3 * u * u - 4 * u) * tab[i] + (4 * v - 3 * v * v) * tab[i + 1] + u * u * tab[i + 2]) / (2 * step);
  };
  return f;
}

/** Closed polygon with rounded corners. pts: [u, v, radius?]. Returns {sd(u,v) (negative inside), box, pts}. */
export function shape(pts, r = 0.012) {
  const out = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n];
    let e1 = [a[0] - b[0], a[1] - b[1]], e2 = [c[0] - b[0], c[1] - b[1]];
    const l1 = Math.hypot(...e1), l2 = Math.hypot(...e2); e1 = e1.map(x => x / l1); e2 = e2.map(x => x / l2);
    const cos = clamp(e1[0] * e2[0] + e1[1] * e2[1], -0.9999, 0.9999), half = Math.acos(cos) / 2;
    const rr = Math.min(b[2] ?? r, 0.49 * Math.min(l1, l2) * Math.tan(half)), d = rr / Math.tan(half);
    if (rr < 1e-4) { out.push([b[0], b[1]]); continue; }
    const p0 = [b[0] + e1[0] * d, b[1] + e1[1] * d], p2 = [b[0] + e2[0] * d, b[1] + e2[1] * d];
    const k = Math.max(3, Math.min(14, Math.ceil((Math.PI - 2 * half) * Math.sqrt(rr) / 0.035)));
    // circular arc through p0,p2 tangent to both edges
    const bis = [e1[0] + e2[0], e1[1] + e2[1]], bl = Math.hypot(...bis), cd = rr / Math.sin(half), cx = b[0] + bis[0] / bl * cd, cy = b[1] + bis[1] / bl * cd;
    let a0 = Math.atan2(p0[1] - cy, p0[0] - cx), a1 = Math.atan2(p2[1] - cy, p2[0] - cx);
    while (a1 - a0 > Math.PI) a1 -= 2 * Math.PI; while (a1 - a0 < -Math.PI) a1 += 2 * Math.PI;
    for (let j = 0; j <= k; j++) { const t = a0 + (a1 - a0) * j / k; out.push([cx + rr * Math.cos(t), cy + rr * Math.sin(t)]); }
  }
  return polySD(out);
}
export function polySD(out) {
  const m = out.length, X = new Float64Array(m + 1), Y = new Float64Array(m + 1);
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (let i = 0; i <= m; i++) { const q = out[i % m]; X[i] = q[0]; Y[i] = q[1]; x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
  const sd = (u, v) => {
    const ox = Math.max(x0 - u, u - x1, 0), oy = Math.max(y0 - v, v - y1, 0); if (ox + oy > 0.12) return Math.hypot(ox, oy);
    let d = 1e9, c = false;
    for (let i = 0; i < m; i++) {
      const ax = X[i], ay = Y[i], ex = X[i + 1] - ax, ey = Y[i + 1] - ay, wx = u - ax, wy = v - ay;
      const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey + 1e-18), 0, 1), dx = wx - ex * t, dy = wy - ey * t, q = dx * dx + dy * dy; if (q < d) d = q;
      if ((ay > v) !== (Y[i + 1] > v) && u < ax + ex * (v - ay) / ey) c = !c;
    }
    return c ? -Math.sqrt(d) : Math.sqrt(d);
  };
  return { sd, box: [x0, y0, x1, y1], pts: out };
}
export const ellipse = (cx, cy, rx, ry = rx, n = 40, rot = 0) => polySD(Array.from({ length: n }, (_, i) => { const a = i / n * 2 * Math.PI, x = rx * Math.cos(a), y = ry * Math.sin(a); return [cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)]; }));
/** Thick open polyline as a closed shape (light strips, slats). */
export function strip(pts, w, taper = [1, 1]) {
  const L = [], Rr = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, t = i / (n - 1), hw = w / 2 * lerp(taper[0], taper[1], t);
    L.push([pts[i][0] - dy / l * hw, pts[i][1] + dx / l * hw]); Rr.push([pts[i][0] + dy / l * hw, pts[i][1] - dx / l * hw]);
  }
  const o = polySD([...L, ...Rr.reverse()]); o.thin = w * Math.min(...taper); return o;
}
/** Smooth open path through control points (Catmull-Rom), sampled at about `ds`. */
export function path(pts, ds = 0.02, closed = false) {
  const n = pts.length, out = [], g = i => closed ? pts[(i + n) % n] : pts[clamp(i, 0, n - 1)], dim = pts[0].length;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p0 = g(i - 1), p1 = g(i), p2 = g(i + 1), p3 = g(i + 2), L = Math.hypot(...p1.map((v, k) => p2[k] - v)), k = Math.max(1, Math.round(L / ds));
    for (let j = 0; j < k; j++) { const t = j / k, t2 = t * t, t3 = t2 * t; out.push(Array.from({ length: dim }, (_, q) => 0.5 * (2 * p1[q] + (p2[q] - p0[q]) * t + (2 * p0[q] - 5 * p1[q] + 4 * p2[q] - p3[q]) * t2 + (3 * p1[q] - p0[q] - 3 * p2[q] + p3[q]) * t3))); }
  }
  if (!closed) out.push([...pts[n - 1]]);
  return out;
}
/** Polyline with rounded interior corners, for shut lines. */
export function roundLine(pts, r = 0.04, ds = 0.02) {
  const out = [pts[0].slice(0, 2)];
  const seg = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.round(L / ds)); for (let j = 1; j <= k; j++) out.push([lerp(a[0], b[0], j / k), lerp(a[1], b[1], j / k)]); };
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1], b = pts[i], c = pts[i + 1], l1 = Math.hypot(a[0] - b[0], a[1] - b[1]), l2 = Math.hypot(c[0] - b[0], c[1] - b[1]), d = Math.min(b[2] ?? r, l1 * 0.45, l2 * 0.45);
    const p = [b[0] + (a[0] - b[0]) / l1 * d, b[1] + (a[1] - b[1]) / l1 * d], q = [b[0] + (c[0] - b[0]) / l2 * d, b[1] + (c[1] - b[1]) / l2 * d];
    seg(out[out.length - 1], p); for (let j = 1; j <= 6; j++) { const t = j / 6; out.push([(1 - t) ** 2 * p[0] + 2 * t * (1 - t) * b[0] + t * t * q[0], (1 - t) ** 2 * p[1] + 2 * t * (1 - t) * b[1] + t * t * q[1]]); }
  }
  seg(out[out.length - 1], pts[pts.length - 1]); return out;
}
