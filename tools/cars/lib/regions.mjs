// Cuts a dense half mesh along 3D signed-distance regions, insets them, and builds the border walls.
import { grad } from './polygonize.mjs';

export class Cutter {
  constructor(body, m) { this.b = body; this.pos = m.pos; this.tri = m.tri; const n = m.tri.length / 3; this.lab = new Array(n).fill(0); this.regions = [{ name: 'body' }]; this.tags = null; }
  face(t) { const p = this.pos, a = this.tri[t * 3] * 3, b = this.tri[t * 3 + 1] * 3, c = this.tri[t * 3 + 2] * 3; const u = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]], v = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]]; const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; return { n: n.map(x => x / l), c: [(p[a] + p[b] + p[c]) / 3, (p[a + 1] + p[b + 1] + p[c + 1]) / 3, (p[a + 2] + p[b + 2] + p[c + 2]) / 3] }; }
  tagAll() { const n = this.tri.length / 3; this.tags = new Array(n); this.fn = new Array(n); for (let t = 0; t < n; t++) { const { n: nn, c } = this.face(t); this.fn[t] = nn; this.tags[t] = this.b.tag(...c, nn[1]); } }
  /** r: {name, mat, sd(x,y,z), where({c,n,tag,lab}), inset, ...}. Returns the region id. */
  cut(r) {
    if (!this.tags) this.tagAll();
    if (r.thin && r.box) this.refine(r, Math.max(0.0035, r.thin * 0.45));
    const { pos, tri } = this, nT = tri.length / 3, id = this.regions.length; this.regions.push(r);
    const val = new Map(), S = v => { let d = val.get(v); if (d === undefined) { d = r.sd(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); if (Math.abs(d) < 0.0006) d = 0; val.set(v, d); } return d; };
    const mid = new Map(), key = (a, b) => a < b ? a * 4194304 + b : b * 4194304 + a, pass = new Uint8Array(nT);
    for (let t = 0; t < nT; t++) {
      const a = tri[t * 3], b = tri[t * 3 + 1], c = tri[t * 3 + 2], cx = [(pos[a * 3] + pos[b * 3] + pos[c * 3]) / 3, (pos[a * 3 + 1] + pos[b * 3 + 1] + pos[c * 3 + 1]) / 3, (pos[a * 3 + 2] + pos[b * 3 + 2] + pos[c * 3 + 2]) / 3];
      if (!r.where({ c: cx, n: this.fn[t], tag: this.tags[t], lab: this.regions[this.lab[t]].name })) continue; pass[t] = 1;
      for (const [u, v] of [[a, b], [b, c], [c, a]]) {
        const du = S(u), dv = S(v); if (du * dv >= 0) continue; const k = key(u, v); if (mid.has(k)) continue;
        let lo = 0, hi = 1, fl = du, fh = dv, s = 0.5, p; const at = q => [0, 1, 2].map(i => pos[u * 3 + i] + (pos[v * 3 + i] - pos[u * 3 + i]) * q);
        for (let it = 0; it < 8; it++) { s = it & 1 ? (lo + hi) / 2 : lo + (hi - lo) * fl / (fl - fh); p = at(s); const f = r.sd(...p); if (Math.abs(f) < 2e-5) break; if (f * fl > 0) { lo = s; fl = f; } else { hi = s; fh = f; } }
        const m = pos.length / 3; pos.push(...p); val.set(m, 0); mid.set(k, m);
      }
    }
    const T = [], L = [], G = [], N = [], put = (a, b, c, t, p) => { if (a === b || b === c || a === c) return; T.push(a, b, c); G.push(this.tags[t]); N.push(this.fn[t]); L.push(p && S(a) + S(b) + S(c) < 0 ? id : this.lab[t]); };
    for (let t = 0; t < nT; t++) {
      const v = [tri[t * 3], tri[t * 3 + 1], tri[t * 3 + 2]], m = [0, 1, 2].map(i => mid.get(key(v[i], v[(i + 1) % 3]))), cnt = m.filter(x => x !== undefined).length, p = pass[t];
      if (cnt === 0) put(...v, t, p);
      else if (cnt === 1) { const i = m.findIndex(x => x !== undefined), a = v[i], b = v[(i + 1) % 3], c = v[(i + 2) % 3]; put(a, m[i], c, t, p); put(m[i], b, c, t, p); }
      else if (cnt === 2) {
        const i = m.findIndex(x => x === undefined), a = v[i], b = v[(i + 1) % 3], c = v[(i + 2) % 3], x = m[(i + 1) % 3], y = m[(i + 2) % 3]; // corner c is cut off by x (on b-c) and y (on c-a)
        put(x, c, y, t, p); const d = (p1, p2) => (pos[p1 * 3] - pos[p2 * 3]) ** 2 + (pos[p1 * 3 + 1] - pos[p2 * 3 + 1]) ** 2 + (pos[p1 * 3 + 2] - pos[p2 * 3 + 2]) ** 2;
        if (d(a, x) < d(b, y)) { put(a, b, x, t, p); put(a, x, y, t, p); } else { put(a, b, y, t, p); put(b, x, y, t, p); }
      } else { put(v[0], m[0], m[2], t, p); put(m[0], v[1], m[1], t, p); put(m[2], m[1], v[2], t, p); put(m[0], m[1], m[2], t, p); }
    }
    this.tri = T; this.lab = L; this.tags = G; this.fn = N; return id;
  }
  /** Split triangles around a slender region until it spans several of them. */
  refine(r, L) {
    const [x0, y0, x1, y1] = r.box, f = this.b.f, m = 0.01;
    for (let pass = 0; pass < 5; pass++) {
      const { pos, tri } = this, nT = tri.length / 3, mid = new Map(), key = (a, b) => a < b ? a * 4194304 + b : b * 4194304 + a; let n = 0;
      for (let t = 0; t < nT; t++) {
        const v = [tri[t * 3], tri[t * 3 + 1], tri[t * 3 + 2]], P = v.map(i => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]), c = [0, 1, 2].map(k => (P[0][k] + P[1][k] + P[2][k]) / 3), [u, w] = r.U(c); if (u < x0 - m || u > x1 + m || w < y0 - m || w > y1 + m) continue;
        if (!r.where({ c, n: this.fn[t], tag: this.tags[t], lab: this.regions[this.lab[t]].name }) || Math.abs(r.sd(...c)) > 0.012 + r.thin) continue;
        for (let k = 0; k < 3; k++) { const a = v[k], b = v[(k + 1) % 3], A = P[k], B = P[(k + 1) % 3], len = Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); if (len < L) continue; const q = key(a, b); if (mid.has(q)) continue; let p = A.map((x, i) => (x + B[i]) / 2); const e = f(...p); if (Math.abs(e) < 0.0015) { const g = grad(f, ...p); p = p.map((x, i) => x - g[i] * e); } if (A[0] === 0 && B[0] === 0) p[0] = 0; mid.set(q, pos.length / 3); pos.push(...p); n++; }
      }
      if (!n) return; const T = [], Lb = [], G = [], N = [], put = (a, b, c, t) => { T.push(a, b, c); Lb.push(this.lab[t]); G.push(this.tags[t]); N.push(this.fn[t]); };
      for (let t = 0; t < nT; t++) { const v = [tri[t * 3], tri[t * 3 + 1], tri[t * 3 + 2]], q = [0, 1, 2].map(i => mid.get(key(v[i], v[(i + 1) % 3]))), c = q.filter(x => x !== undefined).length; if (!c) put(...v, t); else if (c === 1) { const i = q.findIndex(x => x !== undefined); put(v[i], q[i], v[(i + 2) % 3], t); put(q[i], v[(i + 1) % 3], v[(i + 2) % 3], t); } else if (c === 2) { const i = q.findIndex(x => x === undefined), a = v[i], b = v[(i + 1) % 3], d = v[(i + 2) % 3], x = q[(i + 1) % 3], y = q[(i + 2) % 3]; put(x, d, y, t); put(a, b, x, t); put(a, x, y, t); } else { put(v[0], q[0], q[2], t); put(q[0], v[1], q[1], t); put(q[2], q[1], v[2], t); put(q[0], q[1], q[2], t); } }
      this.tri = T; this.lab = Lb; this.tags = G; this.fn = N;
    }
  }
  /** Assign a region without cutting (material by tag). */
  mark(name, where, r = {}) { if (!this.tags) this.tagAll(); const id = this.regions.length; this.regions.push({ name, ...r }); for (let t = 0; t < this.lab.length; t++) if (where({ ...this.face(t), tag: this.tags[t], lab: this.regions[this.lab[t]].name })) this.lab[t] = id; return id; }

  /** Final vertices with normals, displaced regions, and walls. -> {pos,nor,uv,mat,tri,region} */
  build() {
    const { pos, tri, lab, regions, b } = this, f = b.f, nT = tri.length / 3, out = { pos: [], nor: [], mat: [], uv: [], tri: [], reg: [] };
    const inc = new Map(); // vertex*1024+region -> corner list
    for (let t = 0; t < nT; t++) for (let k = 0; k < 3; k++) { const q = tri[t * 3 + k] * 1024 + lab[t]; let a = inc.get(q); if (!a) inc.set(q, a = []); a.push(t * 3 + k); }
    const corner = new Int32Array(tri.length), P = v => [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]], place = new Map(), gn = new Map();
    const gradAt = v => { let g = gn.get(v); if (!g) gn.set(v, g = grad(f, ...P(v))); return g; };
    const moved = (v, r) => { const k = v * 1024 + r; let p = place.get(k); if (p) return p; const R = regions[r]; p = P(v); if (R.move) p = R.move(p, gradAt(v)); else if (R.inset) { const g = R.soft ? R.soft(p, gradAt(v)) : gradAt(v); p = p.map((x, i) => x - g[i] * R.inset); } if (Math.abs(pos[v * 3]) < 1e-7) p[0] = 0; place.set(k, p); return p; };
    for (const [q, cs] of inc) {
      const r = q % 1024, v = (q - r) / 1024, R = regions[r], p = P(v), mp = moved(v, r), groups = [];
      for (const c of cs) {
        const t = (c / 3) | 0; let n;
        if (R.geom) { const a = moved(tri[t * 3], r), bb = moved(tri[t * 3 + 1], r), cc = moved(tri[t * 3 + 2], r), u = bb.map((x, i) => x - a[i]), w = cc.map((x, i) => x - a[i]); n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const l = Math.hypot(...n); if (l < 1e-12) n = this.fn[t]; else n = n.map(x => x / l); }
        else {
          const { c: ce } = this.face(t); const dl = Math.hypot(ce[0] - p[0], ce[1] - p[1], ce[2] - p[2]) || 1, st = Math.min(0.0019 / dl, 0.4); let o = p.map((x, i) => x + (ce[i] - x) * st); const e = f(...o), g0 = grad(f, ...o, 0.0006); o = o.map((x, i) => x - g0[i] * e); n = grad(f, ...o, 0.0006);
          const fn = this.fn[t]; if (n[0] * fn[0] + n[1] * fn[1] + n[2] * fn[2] < 0.5) n = fn;
        }
        let g = groups.find(g => { const l = Math.hypot(...g.n); return (g.n[0] * n[0] + g.n[1] * n[1] + g.n[2] * n[2]) / l > (R.crease ?? (R.geom ? 0.80 : 0.972)); });
        if (!g) groups.push(g = { n: [0, 0, 0], cs: [] }); g.n = g.n.map((x, i) => x + n[i]); g.cs.push(c);
      }
      for (const g of groups) {
        const l = Math.hypot(...g.n); let n = g.n.map(x => x / l);
        if (!R.geom && groups.length === 1) { const gg = gradAt(v); if (gg[0] * n[0] + gg[1] * n[1] + gg[2] * n[2] > 0.9) n = gg; }
        if (mp[0] === 0 && Math.abs(n[0]) < 0.9) { const h = Math.hypot(n[1], n[2]); n = [0, n[1] / h, n[2] / h]; }
        const idx = out.pos.length / 3; out.pos.push(...mp); out.nor.push(...n); out.mat.push(typeof R.mat === 'function' ? R.mat(p, n) : R.mat ?? 0); out.uv.push(...(R.uv ? R.uv(p) : [9, 9])); out.reg.push(r); for (const c of g.cs) corner[c] = idx;
      }
    }
    for (let i = 0; i < tri.length; i++) out.tri.push(corner[i]);
    // walls where neighbouring regions sit at different depths
    const edge = new Map(); for (let t = 0; t < nT; t++) for (let k = 0; k < 3; k++) edge.set(tri[t * 3 + k] * 4194304 + tri[t * 3 + (k + 1) % 3], lab[t]);
    const wall = new Map();
    for (let t = 0; t < nT; t++) for (let k = 0; k < 3; k++) {
      const a = tri[t * 3 + k], bb = tri[t * 3 + (k + 1) % 3], r = lab[t], r2 = edge.get(bb * 4194304 + a); if (r2 === undefined || r2 === r) continue;
      const g = gradAt(a), ai = moved(a, r), ao = moved(a, r2), bi = moved(bb, r), bo = moved(bb, r2), dep = p => p[0] * g[0] + p[1] * g[1] + p[2] * g[2];
      const da = Math.hypot(...ai.map((x, i) => x - ao[i])), db = Math.hypot(...bi.map((x, i) => x - bo[i])); if (da + db < 0.0008) continue;
      const di = dep(ai) + dep(bi) * 0, doo = dep(ao); if (di > doo - 1e-5 && !(r > r2 && Math.abs(di - doo) <= 1e-5)) continue;
      const key = r + '_' + r2; let W = wall.get(key); if (!W) wall.set(key, W = { r, r2, q: [] }); W.q.push([a, bb, ao, bo, bi, ai]);
    }
    for (const W of wall.values()) {
      const R = regions[W.r], mat = R.wallMat ?? 3, acc = new Map(), qn = W.q.map(([a, bb, ao, bo, bi, ai]) => { const u = bo.map((x, i) => x - ao[i]), w = bi.map((x, i) => x - ao[i]), w2 = ai.map((x, i) => x - ao[i]); let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; if (Math.hypot(...n) < 1e-12) n = [w[1] * w2[2] - w[2] * w2[1], w[2] * w2[0] - w[0] * w2[2], w[0] * w2[1] - w[1] * w2[0]]; const l = Math.hypot(...n) || 1; n = n.map(x => x / l); return n; });
      W.q.forEach(([a, bb], i) => { for (const v of [a, bb]) { let A = acc.get(v); if (!A) acc.set(v, A = []); A.push(qn[i]); } });
      const vid = new Map(), get = (v, p, n, inner) => {
        let m = [0, 0, 0]; for (const o of acc.get(v)) if (o[0] * n[0] + o[1] * n[1] + o[2] * n[2] > 0.7) m = m.map((x, i) => x + o[i]); const l = Math.hypot(...m) || 1; m = m.map(x => x / l);
        const k = `${v}_${inner}_${m.map(x => Math.round(x * 50)).join()}`; let j = vid.get(k); if (j === undefined) { j = out.pos.length / 3; vid.set(k, j); out.pos.push(...p); out.nor.push(...m); out.mat.push(mat); out.uv.push(9, 9); out.reg.push(2000 + W.r); } return j;
      };
      W.q.forEach(([a, bb, ao, bo, bi, ai], i) => { const n = qn[i], A = get(a, ao, n, 0), B = get(bb, bo, n, 0), Ci = get(bb, bi, n, 1), D = get(a, ai, n, 1); out.tri.push(A, B, Ci, A, Ci, D); });
    }
    return out;
  }
}
