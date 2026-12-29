// Big things cut into pieces. Every picture draws only the pieces in sight, and still in a single call: the graphics card gets
// one list of stretches of the index buffer. What "in sight" means is asked of the camera and of its horizon (occlude.js).
import * as THREE from 'three';

/** The horizon of the picture that is being drawn. Null for shadow maps, mirrors and reflections, which look from somewhere else. */
export const SIGHT = { now: null };
const S0 = new THREE.Sphere(), B0 = new THREE.Box3();
/** Leave this mesh out of a picture when something stands in front of all of it. */
export function veil(m) {
  m.frustumCulled = true; m.intersectsFrustum = function (f) { const g = this.geometry, w = this.matrixWorld; if (!g.boundingSphere) g.computeBoundingSphere(); if (!f.intersectsSphere(S0.copy(g.boundingSphere).applyMatrix4(w))) return false; if (!g.boundingBox) g.computeBoundingBox(); const { min: a, max: b } = B0.copy(g.boundingBox).applyMatrix4(w); if (!f.intersectsBox(B0)) return false; const h = SIGHT.now; return !h || !h.box(a.x, a.z, b.x, b.z, b.y); }; return m;
}

export class Pieces extends THREE.Mesh {
  /**
   * parts: [{ i: [indices], far: [indices of the plain version for a distance], b: [x0, y0, z0, x1, y1, z1] }]. They are put in order here,
   * so that what lies side by side on the map does so in the buffer. gap: draw up to so many indices for nothing rather than start a new
   * stretch (0 with plain versions, or a piece would be drawn twice). near: start with the nearest pieces, so that what they hide costs nothing more; otherwise always in the same order.
   */
  constructor(geometry, material, parts, { gap = 900, near = false } = {}) {
    super(geometry, material); this.frustumCulled = false; this.matrixAutoUpdate = false; this.isBatchedMesh = true; this._multiDrawInstances = this._colorsTexture = this._matricesTexture = this._indirectTexture = null; this.gap = gap; this.near = near; this.n = parts.length; this.far = parts.some(p => p.far);
    const N = Math.max(1, parts.length * 2 - 1), B = this.B = new Float32Array(N * 6), U = this.U = [0, 1].map(() => [new Uint32Array(N), new Uint32Array(N)]) /* first and last index of each node, in full and plain */, R = this.R = new Int32Array(N), A = this.A = new Uint8Array(N), M = this.M = new Float32Array(N), order = []; let k = 0, len = [0, 0];
    const grow = L => {
      const me = k++, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], a = [1e9, 1e9], z = [-1e9, -1e9]; for (const p of L) { for (let j = 0; j < 3; j++) { lo[j] = Math.min(lo[j], p.b[j]); hi[j] = Math.max(hi[j], p.b[j + 3]); } p.c ||= [(p.b[0] + p.b[3]) / 2, (p.b[2] + p.b[5]) / 2]; for (let j = 0; j < 2; j++) { a[j] = Math.min(a[j], p.c[j]); z[j] = Math.max(z[j], p.c[j]); } } B.set([...lo, ...hi], me * 6);
      if (L.length === 1) { const p = L[0]; order.push(p); p.s = [len[0], len[1]]; U[0][0][me] = len[0]; U[0][1][me] = len[0] += p.i.length; U[1][0][me] = len[1]; U[1][1][me] = len[1] += (p.far || []).length; return me; }
      const j = z[0] - a[0] >= z[1] - a[1] ? 0 : 1, h = L.length >> 1; L.sort((p, q) => p.c[j] - q.c[j]); A[me] = j; M[me] = (L[h - 1].c[j] + L[h].c[j]) / 2; const l = grow(L.slice(0, h)), r = R[me] = grow(L.slice(h)); for (const u of U) { u[0][me] = u[0][l]; u[1][me] = u[1][r]; } return me;
    }; if (parts.length) grow([...parts]);
    const top = parts.reduce((m, p) => { for (const i of p.i) if (i > m) m = i; return m; }, 0), T = top > 65535 ? Uint32Array : Uint16Array, ix = new T(len[0] + len[1]); let o = 0; for (const p of order) { ix.set(p.i, o); o += p.i.length; } for (const p of order) if (p.far) { ix.set(p.far, o); o += p.far.length; } for (const u of U[1]) for (let i = 0; i < N; i++) u[i] += len[0]; geometry.setIndex(new THREE.BufferAttribute(ix, 1)); this.bytes = T.BYTES_PER_ELEMENT;
    this._multiDrawStarts = new Int32Array(Math.max(1, parts.length)); this._multiDrawCounts = new Int32Array(Math.max(1, parts.length)); this.a = new Float64Array(parts.length + 1); this.z = new Float64Array(parts.length + 1); this.asked = this.hid = 0; this.all();
  }
  /** Take one of the parts out of every picture, or put it back. */
  hide(p, off = true) { if (!!p.off === off) return; p.off = off; const ix = this.geometry.index, n = this.U[0][1][0]; for (const [i, s] of [[p.i, p.s[0]], [p.far, p.s[1] + n]]) { if (!i) continue; off ? ix.array.fill(i[0], s, s + i.length) : ix.array.set(i, s); ix.addUpdateRange(s, i.length); } ix.needsUpdate = true; }
  /** Draw everything, whatever the camera sees. */
  all() { this.k = 0; if (this.n) this._add(this.U[0][0][0], this.U[0][1][0]); return this._done(); }
  /**
   * Choose the pieces for one camera. at: where it is, fr: what it sees (null: every direction), occ: its horizon or null. reach: nothing
   * farther away than that, close: nothing that lies wholly nearer, plain: from this distance on the plain version.
   */
  pick(at, fr, occ = null, reach = 1e9, close = 0, plain = 1e9) {
    this.k = 0; this.asked = this.hid = 0; this.cx = at.x; this.cy = at.y; this.cz = at.z; this.P = fr?.planes; this.occ = occ; this.r2 = reach * reach; this.c2 = close * close; this.p2 = plain * plain; if (this.n) this._walk(0, fr ? 31 : 0); this.occ = null; return this._done();
  }
  _walk(i, m) {
    const B = this.B, k = i * 6, x0 = B[k], y0 = B[k + 1], z0 = B[k + 2], x1 = B[k + 3], y1 = B[k + 4], z1 = B[k + 5], x = this.cx, y = this.cy, z = this.cz, dx = x < x0 ? x0 - x : x > x1 ? x - x1 : 0, dy = y < y0 ? y0 - y : y > y1 ? y - y1 : 0, dz = z < z0 ? z0 - z : z > z1 ? z - z1 : 0, d2 = dx * dx + dy * dy + dz * dz; if (d2 > this.r2) return;
    for (let j = 0; j < 5; j++) { if (!(m & 1 << j)) continue; const p = this.P[j], n = p.normal, X = n.x, Y = n.y, Z = n.z, c = p.constant; if ((X > 0 ? x1 : x0) * X + (Y > 0 ? y1 : y0) * Y + (Z > 0 ? z1 : z0) * Z + c < 0) return; if ((X > 0 ? x0 : x1) * X + (Y > 0 ? y0 : y1) * Y + (Z > 0 ? z0 : z1) * Z + c >= 0) m &= ~(1 << j); }
    if (this.c2) { const X = Math.max(x - x0, x1 - x), Y = Math.max(y - y0, y1 - y), Z = Math.max(z - z0, z1 - z); if (X * X + Y * Y + Z * Z < this.c2) return; }
    const h = this.occ; if (h) { this.asked++; if (h.box(x0, z0, x1, z1, y1)) { this.hid++; return; } }
    const r = this.R[i], w = this.far && d2 >= this.p2 ? 1 : 0; if (r && (m || !w && this.far || this.c2 || (h ? (x1 - x0) * (x1 - x0) + (z1 - z0) * (z1 - z0) > d2 * .012 : this.r2 < 1e17))) { if ((this.A[i] ? z : x) < this.M[i]) { this._walk(i + 1, m); this._walk(r, m); } else { this._walk(r, m); this._walk(i + 1, m); } return; }
    const u = this.U[w]; this._add(u[0][i], u[1][i]);
  }
  _add(s, e) { if (e <= s) return; const k = this.k - 1, a = this.a, z = this.z; if (k >= 0) { if (s >= z[k] && s - z[k] <= this.gap) { z[k] = e; return; } if (a[k] >= e && a[k] - e <= this.gap && (!this.near || z[k] - s < 4000)) { a[k] = s; return; } } a[k + 1] = s; z[k + 1] = e; this.k++; }
  _done() {
    const { a, z, bytes } = this, S = this._multiDrawStarts, C = this._multiDrawCounts; let n = this.k; if (!this.near && n > 1) { const q = Array.from({ length: n }, (_, i) => i).sort((i, j) => a[i] - a[j]), A = q.map(i => a[i]), Z = q.map(i => z[i]); n = 0; for (let i = 0; i < q.length; i++) { if (n && A[i] - z[n - 1] <= this.gap) z[n - 1] = Math.max(z[n - 1], Z[i]); else { a[n] = A[i]; z[n++] = Z[i]; } } }
    for (let i = 0; i < n; i++) { S[i] = a[i] * bytes; C[i] = z[i] - a[i]; } this._multiDrawCount = n; this.visible = n > 0; return this;
  }
}
