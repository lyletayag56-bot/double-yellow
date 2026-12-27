// Sparse dual contouring of a left/right symmetric implicit solid (f < 0 inside). Returns the x >= 0 half.
export function grad(f, x, y, z, e = 0.0012) {
  const gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e), l = Math.hypot(gx, gy, gz) || 1;
  return [gx / l, gy / l, gz / l];
}
export function polygonize(f, box, h, { half = true, band = 0.24 } = {}) {
  const B = 8, [x0, y0, z0] = [half ? -h / 2 : box[0], box[1], box[2]];
  const nb = [Math.ceil((box[3] - x0) / (h * B)), Math.ceil((box[4] - y0) / (h * B)), Math.ceil((box[5] - z0) / (h * B))];
  const nx = nb[0] * B + 1, ny = nb[1] * B + 1, nz = nb[2] * B + 1, V = new Float32Array(nx * ny * nz), id = (i, j, k) => i + nx * (j + ny * k);
  const act = [];
  for (let c = 0; c < nb[2]; c++) for (let b = 0; b < nb[1]; b++) for (let a = 0; a < nb[0]; a++) {
    const v = f(x0 + (a + 0.5) * B * h, y0 + (b + 0.5) * B * h, z0 + (c + 0.5) * B * h);
    if (Math.abs(v) < Math.max(band, B * h * 1.8)) act.push([a, b, c]);
    else for (let k = 0; k <= B; k++) for (let j = 0; j <= B; j++) for (let i = 0; i <= B; i++) { const q = id(a * B + i, b * B + j, c * B + k); if (!V[q]) V[q] = v; }
  }
  const done = new Uint8Array(V.length);
  for (const [a, b, c] of act) for (let k = 0; k <= B; k++) for (let j = 0; j <= B; j++) for (let i = 0; i <= B; i++) {
    const I = a * B + i, J = b * B + j, K = c * B + k, q = id(I, J, K); if (done[q]) continue; done[q] = 1;
    V[q] = f(x0 + I * h, y0 + J * h, z0 + K * h) || 1e-9;
  }
  const cell = new Map(), quads = [];
  const add = (i, j, k, p, n) => { const q = id(i, j, k); let c = cell.get(q); if (!c) cell.set(q, c = { i, j, k, s: [] }); c.s.push(p, n); };
  const ax = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = half ? 1 : 0; i < nx; i++) {
    const v0 = V[id(i, j, k)];
    for (let d = half ? 0 : 0; d < 3; d++) {
      const I = i + ax[d][0], J = j + ax[d][1], K = k + ax[d][2]; if (I >= nx || J >= ny || K >= nz) continue;
      const v1 = V[id(I, J, K)]; if ((v0 < 0) === (v1 < 0)) continue;
      const px = x0 + i * h, py = y0 + j * h, pz = z0 + k * h, dx = ax[d][0] * h, dy = ax[d][1] * h, dz = ax[d][2] * h;
      let a = 0, b = 1, fa = v0, fb = v1, t = 0.5;
      for (let it = 0; it < 12; it++) { t = it % 3 === 2 ? (a + b) / 2 : a + (b - a) * fa / (fa - fb); const ft = f(px + dx * t, py + dy * t, pz + dz * t); if (Math.abs(ft) < 2e-6) break; if ((ft < 0) === (fa < 0)) { a = t; fa = ft; } else { b = t; fb = ft; } }
      const p = [px + dx * t, py + dy * t, pz + dz * t], n = grad(f, ...p, 0.0007), e1 = ax[(d + 1) % 3], e2 = ax[(d + 2) % 3], cs = [];
      for (const [s, r] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        const ci = i - e1[0] * s - e2[0] * r, cj = j - e1[1] * s - e2[1] * r, ck = k - e1[2] * s - e2[2] * r;
        if (ci < 0 || cj < 0 || ck < 0) { cs.length = 0; break; }
        add(ci, cj, ck, p, n); cs.push(id(ci, cj, ck));
      }
      if (cs.length) quads.push(v0 < 0 ? cs : cs.reverse());
    }
  }
  // place one vertex per cell by regularised least squares on the tangent planes
  const pos = [], index = new Map();
  for (const [q, c] of cell) {
    const m = [0, 0, 0], N = c.s.length / 2; for (let s = 0; s < N; s++) for (let a = 0; a < 3; a++) m[a] += c.s[s * 2][a] / N;
    if (half && c.i === 0) m[0] = 0;
    let xx = 0, xy = 0, xz = 0, yy = 0, yz = 0, zz = 0, bx = 0, by = 0, bz = 0;
    for (let s = 0; s < N; s++) {
      const p = c.s[s * 2]; let n = c.s[s * 2 + 1]; const go = nn => { const e = nn[0] * (p[0] * (nn === n ? 1 : -1) - m[0]) + nn[1] * (p[1] - m[1]) + nn[2] * (p[2] - m[2]); xx += nn[0] * nn[0]; xy += nn[0] * nn[1]; xz += nn[0] * nn[2]; yy += nn[1] * nn[1]; yz += nn[1] * nn[2]; zz += nn[2] * nn[2]; bx += nn[0] * e; by += nn[1] * e; bz += nn[2] * e; };
      go(n); if (half && c.i === 0) go([-n[0], n[1], n[2]]);
    }
    const v = pinv3(xx, xy, xz, yy, yz, zz, bx, by, bz, 0.009);
    const lo = [x0 + c.i * h, y0 + c.j * h, z0 + c.k * h], o = 0.15 * h, P = [0, 1, 2].map(a => Math.min(lo[a] + h + o, Math.max(lo[a] - o, m[a] + v[a])));
    if (half && c.i === 0) P[0] = 0;
    index.set(q, pos.length / 3); pos.push(...P);
  }
  const tri = [], P = i => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], d2 = (a, b) => (pos[a * 3] - pos[b * 3]) ** 2 + (pos[a * 3 + 1] - pos[b * 3 + 1]) ** 2 + (pos[a * 3 + 2] - pos[b * 3 + 2]) ** 2;
  const nrm = (a, b, c) => { const p = P(a), q = P(b), r = P(c), u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], w = [r[0] - p[0], r[1] - p[1], r[2] - p[2]], n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1; return n.map(x => x / l); };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  for (const qd of quads) {
    const [a, b, c, d] = qd.map(q => index.get(q));
    const s1 = dot(nrm(a, b, c), nrm(a, c, d)), s2 = dot(nrm(a, b, d), nrm(b, c, d));
    const first = Math.abs(s1 - s2) > 0.01 ? s1 > s2 : d2(a, c) < d2(b, d);
    for (const t of first ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]]) if (t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]) tri.push(...t);
  }
  return { pos, tri };
}
// pseudo-inverse solve of a symmetric 3x3 system by Jacobi rotation, dropping weak eigenvalues
function pinv3(a00, a01, a02, a11, a12, a22, b0, b1, b2, tol) {
  const A = [[a00, a01, a02], [a01, a11, a12], [a02, a12, a22]], V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let s = 0; s < 8; s++) for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) {
    if (Math.abs(A[p][q]) < 1e-12) continue;
    const th = (A[q][q] - A[p][p]) / (2 * A[p][q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), sn = t * c;
    for (let k = 0; k < 3; k++) { const x = A[k][p], y = A[k][q]; A[k][p] = c * x - sn * y; A[k][q] = sn * x + c * y; }
    for (let k = 0; k < 3; k++) { const x = A[p][k], y = A[q][k]; A[p][k] = c * x - sn * y; A[q][k] = sn * x + c * y; }
    for (let k = 0; k < 3; k++) { const x = V[k][p], y = V[k][q]; V[k][p] = c * x - sn * y; V[k][q] = sn * x + c * y; }
  }
  const mx = Math.max(A[0][0], A[1][1], A[2][2]), out = [0, 0, 0], b = [b0, b1, b2];
  for (let i = 0; i < 3; i++) if (A[i][i] > tol * mx) { const w = (V[0][i] * b[0] + V[1][i] * b[1] + V[2][i] * b[2]) / A[i][i]; for (let k = 0; k < 3; k++) out[k] += w * V[k][i]; }
  return out;
}
