// Pieces shared by the town vehicles: lettering, lit panels, saloon seats and the hand-cut panels of the far level of detail.
import * as K from './kit.mjs';
import { path, clamp } from './math.mjs';
import { simplify } from './finish.mjs';
import { Geo } from './geo.mjs';
const { S, V } = K;
/** Three plain colours per vehicle, taken from `rider` in its data entry. */
export const C1 = 20, C2 = 21, C3 = 22;
/** Lamp-slot uv that glows day and night with no lens drawn on it. k: 0..1 of full brightness. */
export const glow = (k = 1) => { const t = k >= 1 ? 1 : 0.5 - Math.sin(Math.asin(1 - 2 * k) / 3), v = k >= 1 ? 0.10 : 0.20 - 0.04 * t; return () => [0.5, v]; };

// ---- lettering ---------------------------------------------------------------------------------
const FONT = { A: '0E11111F111111', B: '1E11111E11111E', C: '0E11101010110E', D: '1E11111111111E', E: '1F10101E10101F', F: '1F10101E101010', G: '0E11101711110E', H: '1111111F111111', I: '0E04040404040E', K: '11121418141211', L: '1010101010101F', M: '111B1515111111', N: '11191513111111', O: '0E11111111110E', P: '1E11111E101010', R: '1E11111E141211', S: '0F10100E01011E', T: '1F040404040404', U: '1111111111110E', V: '11111111110A04', W: '1111111515150A', X: '11110A040A1111', Y: '11110A04040404', 0: '0E11131519110E', 1: '040C040404040E', 2: '0E11010204081F', 3: '1F02040201110E', 4: '02060A121F0202', 5: '1F101E0101110E', 7: '1F010204080808', 8: '0E11110E11110E' };
const bits = c => { const f = FONT[c]; return Array.from({ length: 7 }, (_, r) => Array.from({ length: 5 }, (_, i) => f ? parseInt(f.slice(r * 2, r * 2 + 2), 16) >> (4 - i) & 1 : 0)); };
/** Fewest rectangles that cover a letter; they may overlap, being one colour in one plane. */
const cover = B => { const all = [], left = new Set(); for (let r = 0; r < 7; r++) for (let c = 0; c < 5; c++) if (B[r][c]) { left.add(r * 5 + c); for (let r1 = r; r1 < 7; r1++) for (let c1 = c; c1 < 5; c1++) { let ok = true; for (let a = r; a <= r1 && ok; a++) for (let b = c; b <= c1; b++) if (!B[a][b]) { ok = false; break; } if (ok) all.push([c, r, c1 + 1, r1 + 1]); } } const out = []; while (left.size) { let best = null, bn = -1; for (const q of all) { let n = 0; for (let a = q[1]; a < q[3]; a++) for (let b = q[0]; b < q[2]; b++) if (left.has(a * 5 + b)) n++; if (n > bn) { bn = n; best = q; } } out.push(best); for (let a = best[1]; a < best[3]; a++) for (let b = best[0]; b < best[2]; b++) left.delete(a * 5 + b); } return out; };
/** Block letters. at(u, v) places a point: u runs to the reader's right from the middle of the text, v up from its middle, in metres. dots: one square per lamp. */
export function text(g, str, { at, dir, h, mat = S.head, uv = glow(1), dots = false, gap = 1, ao = 1, squash = 1 }) {
  const p = h / 7, W = (str.length * 5 + (str.length - 1) * gap) * p * squash, pos = [], tri = [], quad = (x0, y0, x1, y1) => { const b = pos.length / 3; pos.push(...at(x0, y0), ...at(x1, y0), ...at(x1, y1), ...at(x0, y1)); tri.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  [...str].forEach((c, k) => { const x = k * (5 + gap) * p * squash - W / 2, B = bits(c), rc = dots ? B.flatMap((r, j) => r.flatMap((on, i) => on ? [[i + 0.11, j + 0.11, i + 0.89, j + 0.89]] : [])) : cover(B); for (const [a, b, c1, d] of rc) quad(x + a * p * squash, h / 2 - d * p, x + c1 * p * squash, h / 2 - b * p); });
  if (tri.length) g.prim(K.fixDir({ pos, tri }, dir), mat, { uv, ao }); return W;
}
/** The four ways a sign can face, as at(u, v) makers. */
export const face = { front: (x, y, z) => (u, v) => [x + u, y + v, z], rear: (x, y, z) => (u, v) => [x - u, y + v, z], right: (x, y, z) => (u, v) => [x, y + v, z + u], left: (x, y, z) => (u, v) => [x, y + v, z - u] };
export const OUT = { front: [0, 0, 1], rear: [0, 0, -1], right: [-1, 0, 0], left: [1, 0, 0] };

// ---- flat panels -------------------------------------------------------------------------------
/** One flat piece. pts: ring of 3D points, dir: roughly where it faces. */
export const flat = (g, mat, dir, pts, o = {}) => { const tri = []; for (let i = 1; i < pts.length - 1; i++) tri.push(0, i, i + 1); g.prim(K.fixDir({ pos: pts.flat(), tri }, dir), mat, { crease: 20, ...o }); };
/** Lamp uv for flat far-away lamps: bright whenever the lamp is on. */
export const LAMPS = { [S.head]: () => [0.25, 0.5], [S.tail]: () => [0.5, 0.5] };
/** A wall cut into tiles: us and vs are the cut lines, pick(u, v) names the slot at a tile's middle (null leaves a hole). Equal neighbours are joined unless join is off (for curved walls). */
export function tiles(g, at, dir, us, vs, pick, { join = true, lamps = LAMPS, ...o } = {}) {
  const n = us.length - 1, m = vs.length - 1, M = Array.from({ length: m }, (_, j) => Array.from({ length: n }, (_, i) => pick((us[i] + us[i + 1]) / 2, (vs[j] + vs[j + 1]) / 2))), by = new Map();
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const k = M[j][i]; if (k === null || k === undefined) continue; let a = i; while (join && a + 1 < n && M[j][a + 1] === k) a++; let b = j; for (; join && b + 1 < m; b++) { let same = true; for (let c = i; c <= a; c++) if (M[b + 1][c] !== k) same = false; if (!same) break; } for (let y = j; y <= b; y++) for (let x = i; x <= a; x++) M[y][x] = null; let q = by.get(k); if (!q) by.set(k, q = { pos: [], tri: [] }); const s = q.pos.length / 3; q.pos.push(...at(us[i], vs[j]), ...at(us[a + 1], vs[j]), ...at(us[a + 1], vs[b + 1]), ...at(us[i], vs[b + 1])); q.tri.push(s, s + 1, s + 2, s, s + 2, s + 3); }
  for (const [k, q] of by) g.prim(K.fixDir(q, dir), k, { crease: 20, uv: lamps[k], ...o });
}
/** A mirrored half without the wall it would have on the centre line, which shows as a hair line down the middle. */
export const openHalf = m => { const tri = []; for (let i = 0; i < m.tri.length; i += 3) if ([0, 1, 2].some(k => Math.abs(m.pos[m.tri[i + k] * 3]) > 1e-6)) tri.push(m.tri[i], m.tri[i + 1], m.tri[i + 2]); return { ...m, tri }; };
/** Bands between neighbouring lines of equal length: stripes that bend. lines: [[3D point...]...], mats: one per band. */
export function bands(g, dir, lines, mats, o = {}) { mats.forEach((m, i) => { if (m === null) return; const a = lines[i], b = lines[i + 1], pos = [...a, ...b].flat(), n = a.length, tri = []; for (let j = 0; j < n - 1; j++) tri.push(j, j + 1, n + j + 1, j, n + j + 1, n + j); g.prim(K.fixDir({ pos, tri }, dir), m, { crease: 30, ...o }); }); }
/** Lines parallel to a polyline at the given distances. */
export const beside = (pts, ds) => { const n = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; }); return ds.map(d => pts.map((p, i) => [p[0] + n[i][0] * d, p[1] + n[i][1] * d])); };

// ---- saloon ------------------------------------------------------------------------------------
/** Moulded bench for two (or `w` metres), facing forward; y is the floor under it. */
export function bench(g, q, x, y, z, { w = 0.86, n = 2, mat = C1, turn = 1, foot = true, grab = S.paint2 } = {}) {
  const P = q > 1 ? [[0.235, 0.405], [0.245, 0.440], [0.215, 0.465], [-0.080, 0.440], [-0.150, 0.475], [-0.205, 0.700], [-0.245, 0.965], [-0.275, 0.985], [-0.300, 0.960], [-0.255, 0.640], [-0.205, 0.420], [-0.120, 0.385]] : [[0.24, 0.41], [0.22, 0.46], [-0.12, 0.45], [-0.25, 0.98], [-0.30, 0.96], [-0.20, 0.39]], k = q > 1 ? n : 1, s = w / k;
  for (let i = 0; i < k; i++) { const a = x - w / 2 + i * s + 0.008, b = a + s - 0.016; g.prim(K.extrude(P, (u, v, t) => [a + (b - a) * t, y + v, z + u * turn]), mat, { crease: 32 }); }
  if (q > 1 && foot) g.prim(K.extrude([[-0.03, 0], [0.03, 0], [0.03, 0.40], [-0.03, 0.40]], (a, c, t) => [x + a, y + c, z - 0.04 + (t - 0.5) * 0.30]), S.trim, { crease: 20 }); if (q > 1 && grab !== null) g.prim(K.tube([[x - w * 0.40, y + 0.96, z - 0.285 * turn], [x - w * 0.36, y + 1.035, z - 0.290 * turn], [x + w * 0.36, y + 1.035, z - 0.290 * turn], [x + w * 0.40, y + 0.96, z - 0.285 * turn]], 0.013, 5), grab, { crease: 80, ao: 0.75 });
}
export const pole = (g, q, a, b, r = 0.017, mat = S.paint2) => g.prim(K.tube([a, b], r, q > 1 ? 7 : 4, false), mat, { crease: 80, ao: 0.72 }); // its ends are buried, so a baked shade would turn it black
/** Bent grab rail. */
export const rail = (g, q, pts, r = 0.013, mat = S.paint2) => g.prim(K.tube(pts, r, q > 1 ? 6 : 4), mat, { crease: 80, ao: 0.75 });
/** Builds a group on its own (the driver's place, a galley) and thins it for the middle level, so the lettering beside it can stay whole. */
export function lean(extra, q, k, fn) { const g = new Geo(); fn(g); if (g.eye) extra.eye = g.eye; extra.merge(thin(g, q, k)); }
/** The same for a group with a mirrored half and a single part. */
export function leanBoth(half, extra, q, k, fn) { const a = new Geo(), b = new Geo(); fn(a, b); if (b.eye) extra.eye = b.eye; half.merge(thin(a, q, k)); extra.merge(thin(b, q, k)); }
const thin = (g, q, k) => q > 1 || !g.nt ? g : simplify(g, Math.max(60, g.nt * k), 0.012, 0.05, true);
export { path, clamp };
