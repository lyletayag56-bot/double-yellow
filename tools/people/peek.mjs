// A tiny software renderer, so shapes and poses can be looked at without a browser.
import fs from 'node:fs'; import zlib from 'node:zlib';
const crcT = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; }), crc = b => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }, chunk = (t, d) => { const h = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(d.length + 12); o.writeUInt32BE(d.length, 0); h.copy(o, 4); o.writeUInt32BE(crc(h), d.length + 8); return o; };
export function png(path, w, h, rgb) { const raw = Buffer.alloc(h * (w * 3 + 1)); for (let y = 0; y < h; y++) Buffer.from(rgb.buffer, rgb.byteOffset + y * w * 3, w * 3).copy(raw, y * (w * 3 + 1) + 1); const i = Buffer.alloc(13); i.writeUInt32BE(w, 0); i.writeUInt32BE(h, 4); i[8] = 8; i[9] = 2; fs.writeFileSync(path, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', i), chunk('IDAT', zlib.deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))])); }
const norm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** items: [{ pos, nor, tri, col: (i) => [r, g, b] linear, ao }], several cameras side by side. */
export class Canvas {
  constructor(w, h, ss = 2, bg = [.42, .47, .52]) { this.w = w; this.h = h; this.ss = ss; this.W = w * ss; this.H = h * ss; this.c = new Float32Array(this.W * this.H * 3); for (let i = 0; i < this.c.length; i += 3) { this.c[i] = bg[0]; this.c[i + 1] = bg[1]; this.c[i + 2] = bg[2]; } this.z = new Float32Array(this.W * this.H).fill(1e9); }
  draw(items, { eye, at, fov = 30, rect = [0, 0, 1, 1], wire = false, sun = [.5, .75, .6], cull = true }) {
    const ss = this.ss, X0 = rect[0] * this.W, Y0 = rect[1] * this.H, VW = rect[2] * this.W, VH = rect[3] * this.H, f = norm([0, 1, 2].map(k => at[k] - eye[k])), r = norm(cross(f, [0, 1, 0])), u = cross(r, f), s = VH / 2 / Math.tan(fov * Math.PI / 360), S = norm(sun), x0 = Math.floor(X0), x1 = Math.floor(X0 + VW), y0 = Math.floor(Y0), y1 = Math.floor(Y0 + VH);
    for (const g of items) {
      const n = g.pos.length / 3, px = new Float32Array(n), py = new Float32Array(n), pz = new Float32Array(n); for (let i = 0; i < n; i++) { const d = [g.pos[i * 3] - eye[0], g.pos[i * 3 + 1] - eye[1], g.pos[i * 3 + 2] - eye[2]], z = dot(d, f); pz[i] = z; px[i] = X0 + VW / 2 + dot(d, r) / z * s; py[i] = Y0 + VH / 2 - dot(d, u) / z * s; }
      for (let t = 0; t < g.tri.length; t += 3) {
        const a = g.tri[t], b = g.tri[t + 1], c = g.tri[t + 2]; if (pz[a] < .05 || pz[b] < .05 || pz[c] < .05) continue; const ar = (px[b] - px[a]) * (py[c] - py[a]) - (px[c] - px[a]) * (py[b] - py[a]); if (cull ? ar >= 0 : ar === 0) continue;
        const ax = Math.max(x0, Math.floor(Math.min(px[a], px[b], px[c]))), bx = Math.min(x1 - 1, Math.ceil(Math.max(px[a], px[b], px[c]))), ay = Math.max(y0, Math.floor(Math.min(py[a], py[b], py[c]))), by = Math.min(y1 - 1, Math.ceil(Math.max(py[a], py[b], py[c])));
        for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) {
          const X = x + .5, Y = y + .5, w0 = ((px[b] - X) * (py[c] - Y) - (px[c] - X) * (py[b] - Y)) / ar, w1 = ((px[c] - X) * (py[a] - Y) - (px[a] - X) * (py[c] - Y)) / ar, w2 = 1 - w0 - w1; if (w0 < -1e-6 || w1 < -1e-6 || w2 < -1e-6) continue; const iz = w0 / pz[a] + w1 / pz[b] + w2 / pz[c], z = 1 / iz, q = y * this.W + x; if (z >= this.z[q]) continue; this.z[q] = z;
          const k0 = w0 / pz[a] * z, k1 = w1 / pz[b] * z, k2 = w2 / pz[c] * z, N = norm([0, 1, 2].map(k => g.nor[a * 3 + k] * k0 + g.nor[b * 3 + k] * k1 + g.nor[c * 3 + k] * k2)), ao = g.ao ? g.ao[a] * k0 + g.ao[b] * k1 + g.ao[c] * k2 : 1, P = [0, 1, 2].map(k => g.pos[a * 3 + k] * k0 + g.pos[b * 3 + k] * k1 + g.pos[c * 3 + k] * k2), C = g.shade ? g.shade(g.bind ? [0, 1, 2].map(k => g.bind[a * 3 + k] * k0 + g.bind[b * 3 + k] * k1 + g.bind[c * 3 + k] * k2) : P, g.mat ? g.mat[a] : 0, N) : g.col ? g.col : [.6, .55, .5];
          const nl = Math.max(0, dot(N, S)), V = norm(eye.map((e, k) => e - P[k])), Hh = norm(V.map((v, k) => v + S[k])), sp = Math.pow(Math.max(0, dot(N, Hh)), 22) * .10, am = (.34 + .22 * N[1] + .06 * N[2]) * (.35 + .65 * ao); let e = 1; if (wire) { const L = [w0 * Math.abs(ar) / Math.hypot(px[b] - px[c], py[b] - py[c]), w1 * Math.abs(ar) / Math.hypot(px[c] - px[a], py[c] - py[a]), w2 * Math.abs(ar) / Math.hypot(px[a] - px[b], py[a] - py[b])]; if (Math.min(...L) < .6) e = .35; }
          for (let k = 0; k < 3; k++) this.c[q * 3 + k] = (C[k] * (am * [1, 1.05, 1.15][k] + nl * [1.05, 1, .9][k] * .92 * (.6 + .4 * ao)) + sp * nl) * e;
        }
      }
    }
    return this;
  }
  save(path) { const { w, h, ss } = this, o = new Uint8Array(w * h * 3); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) { let s = 0; for (let j = 0; j < ss; j++) for (let i = 0; i < ss; i++) s += Math.min(1, this.c[((y * ss + j) * this.W + x * ss + i) * 3 + k]); o[(y * w + x) * 3 + k] = Math.round(255 * Math.pow(s / ss / ss, 1 / 2.2)); } png(path, w, h, o); return path; }
}
