// Everything behind the cab of a tractor unit: frame, axles, mudguards, tail lamps and the plate a trailer rides on.
import * as K from './kit.mjs';
import { smooth, path, lerp } from './math.mjs';
const { S, V } = K;
export const slab = (w, h, d, x, y, z) => K.extrude([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], (a, b, t) => [x + a, y + b, z + (t - 0.5) * d]);
export const box = (g, q, m, w, h, d, x, y, z, r = 0.012, rot) => r < 0.0085 && !rot ? g.prim(slab(w, h, d, x, y, z), m, { crease: 20 }) : g.prim(K.rbox(w, h, d, r, 1), m, { xf: rot ? K.chain(rot, K.move(x, y, z)) : K.move(x, y, z) });
export const tube = (g, q, m, pts, r, n = 9) => g.prim(K.tube(pts, r, q > 1 ? n : Math.max(4, n >> 1)), m, { crease: 80 });
export const can = (g, q, m, prof, c, axis, n = 28) => g.prim(K.lathe(prof, c, axis, q > 1 ? n : Math.max(8, n >> 1)), m, { crease: 40 });
/** Sheet bent along a side-view curve: mudguards and wings. line: [[z, y]...], outward side is `up`. */
export function guard(g, q, line, { x0, x1, lip = 0.05, th = 0.012, round = 0.05, mat, ds = 0.07 }) {
  const L = path(line, q > 1 ? ds : ds * 2.2), R = L.map((p, i) => { const a = L[Math.max(0, i - 1)], b = L[Math.min(L.length - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; let n = [-(b[1] - a[1]) / d, (b[0] - a[0]) / d]; const m = L[L.length >> 1], c = [(L[0][0] + L[L.length - 1][0]) / 2, Math.min(L[0][1], L[L.length - 1][1])]; if (n[0] * (p[0] - c[0]) + n[1] * (p[1] - c[1]) < 0) n = [-n[0], -n[1]]; return [[x0, 0], [x1 - round, 0], [x1 - round * 0.3, -round * 0.3], [x1, -round], [x1, -round - lip], [x1 - th, -round - lip], [x1 - th, -round], [x1 - round * 0.5, -round * 0.5 - th * 0.6], [x1 - round, -th], [x0, -th]].map(([x, o]) => [x, p[1] + n[1] * o, p[0] + n[0] * o]); });
  g.prim(K.outward(K.loft(R)), mat, { crease: 35 });
}
/** Arc of a wheel cover as a [z, y] line. Angles in degrees: 0 is ahead, 90 on top, 180 behind. */
export const arc = (z, y, r, a0, a1, n = 9) => Array.from({ length: n }, (_, i) => { const a = lerp(a0, a1, i / (n - 1)) * Math.PI / 180; return [z + r * Math.cos(a), y + r * Math.sin(a)]; });

/** o: { front, tail, axles: [z...], F, R, tr, y, hitch: [0, y, z] or null for a rigid lorry, guards: mat, arcs, lampX } */
export function chassis(H, half, extra, q, o) {
  const { front, tail, axles, F, R, tr, hitch, dual = 0.33, tw = 0.28, guards = S.trim, arcs = [8, 172], y = 0.885, rail = 0.29, xr = 0.42, flaps = true, frame = S.trim, steel = S.disc } = o, low = R - 0.52, mid = axles.reduce((a, b) => a + b, 0) / axles.length, in0 = tr / 2 - dual / 2 - tw / 2, out = tr / 2 + dual / 2 + tw / 2;
  box(half, q, frame, 0.022, rail, front - tail, xr + 0.03, y, (front + tail) / 2, 0.004); for (const s of [1, -1]) box(half, q, frame, 0.085, 0.016, front - tail, xr - 0.005, y + s * (rail / 2 - 0.008), (front + tail) / 2, 0.004);
  const cross = [tail + 0.03, ...axles.map(z => z + 0.02), ...axles.slice(1).map((z, i) => (z + axles[i]) / 2), axles[0] + 0.75, o.cab]; for (const z of cross) if (z !== undefined && z < front) box(extra, q, frame, xr * 2, rail * 0.72, 0.09, 0, y, z, 0.01);
  // axles, springs, brake chambers and the shaft that drives them
  for (const z of axles) { can(half, q, S.under, [[0.085, 0], [0.080, 0.30], [0.070, 0.34], [0.070, in0 + 0.06]], [0, R, z], [1, 0, 0], 14); can(extra, q, S.under, [[0.0004, -0.19], [0.10, -0.185], [0.205, -0.10], [0.225, 0.02], [0.17, 0.13], [0.09, 0.20], [0.0004, 0.21]], [0, R, z - 0.02], [0, 0, 1], 18); for (const d of [0.36, -0.36]) can(half, q, S.trim, [[0.0004, -0.13], [0.085, -0.13], [0.110, -0.09], [0.100, -0.02], [0.112, 0.05], [0.085, 0.10], [0.0004, 0.10]], [0.475, 0.640 + low, z + d], [0, 1, 0], 16); box(half, q, S.under, 0.09, 0.075, 0.86, 0.475, 0.470 + low, z, 0.02); }
  can(half, q, S.under, [[0.070, 0], [0.070, o.trF / 2 - 0.14]], [0, R - 0.06, F], [1, 0, 0], 12); box(half, q, S.under, 0.075, 0.05, 1.15, 0.50, R + 0.10, F, 0.015); tube(extra, q, S.under, [[0, 0.72, F - 0.60], [0, R + 0.02, axles[0] + 0.20]], 0.055); if (axles[1]) tube(extra, q, S.under, [[0, R + 0.03, axles[0] - 0.2], [0, R + 0.02, axles[1] + 0.2]], 0.045);
  if (guards !== null) for (const z of axles) { guard(half, q, arc(z, R, R + 0.095, arcs[0], arcs[1], 11), { x0: in0 - 0.02, x1: out + 0.012, mat: guards, lip: 0.02, round: 0.035, ds: 0.09 }); }
  if (guards !== null) for (const z of axles) for (const a of [38, 142]) { const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180), r = R + 0.078; tube(half, q, S.trim, [[xr + 0.04, y + 0.04, z + c * r * 0.86], [in0 - 0.01, R + s * r, z + c * r], [out - 0.10, R + s * r, z + c * r]], 0.013, 6); }
  if (hitch) fifthWheel(half, extra, q, hitch, y + rail / 2);
  // tail bar with lamps, plate, tow pin
  const lx = o.lampX ?? 0.86, ly = o.lampY ?? 0.760, zt = tail - 0.012; if (!o.noTail) { box(extra, q, frame, 2.04, 0.115, 0.075, 0, ly, tail + 0.02, 0.012); box(half, q, S.trim, 0.440, 0.150, 0.060, lx, ly, zt, 0.018); for (const [dx, w, m] of [[0.125, 0.150, S.tail], [-0.020, 0.115, S.ind], [-0.133, 0.090, S.rev]]) box(half, q, m, w, 0.112, 0.020, lx + dx, ly, zt - 0.030, 0.008); K.plate(extra, H.b.f, 'rear', ly + 0.002, { z: tail - 0.032, tilt: 0, w: 0.36, h: 0.112 }); can(extra, q, S.under, [[0.050, 0], [0.050, 0.05], [0.032, 0.055], [0.032, 0.11], [0.0004, 0.115]], [0, ly + 0.165, tail - 0.01], [0, 0, -1], 14); }
  if (flaps) { const z = axles[axles.length - 1] - R - 0.115; box(half, q, S.trim, out - in0, 0.50, 0.014, (in0 + out) / 2, 0.420, z, 0.005); box(half, q, S.paint2, out - in0 - 0.04, 0.050, 0.018, (in0 + out) / 2, 0.215, z, 0.004); }
  return { in0, out, mid };
}
/** Greased plate with the slot that catches a trailer's king pin. */
export function fifthWheel(half, extra, q, [, y, z], frameTop) {
  const out = [[0, 0.035], [0.030, 0.020], [0.036, -0.08], [0.215, -0.545], [0.270, -0.590], [0.390, -0.560], [0.440, -0.360], [0.468, -0.10], [0.462, 0.10], [0.395, 0.275], [0.255, 0.390], [0, 0.430]], dip = c => 0.085 * smooth(-0.22, -0.60, c) ** 1.3; half.prim(K.extrude(out, (a, c, t) => [a, y - t * (0.048 - dip(c) * 0.12) - dip(c), z + c]), S.disc, { crease: 25 });
  box(extra, q, S.trim, 0.96, 0.030, 0.80, 0, frameTop + 0.015, z - 0.02, 0.006); box(half, q, S.trim, 0.075, y - 0.05 - frameTop, 0.24, 0.330, (y - 0.05 + frameTop) / 2 + 0.01, z - 0.02, 0.02); half.prim(K.extrude([[-0.17, 0], [0.17, 0], [0.06, 0.09], [-0.06, 0.09]], (a, c, t) => [0.385 + t * 0.03, frameTop + 0.02 + c * (y - frameTop) / 0.13, z - 0.02 + a]), S.disc, { crease: 25 }); tube(extra, q, S.disc, [[0, y - 0.075, z - 0.02], [-0.40, y - 0.080, z + 0.05], [-0.56, y - 0.085, z + 0.05]], 0.012, 6);
}
/** Curly air and power lines hanging behind the cab. */
export function coils(extra, q, z, y, { x = [-0.18, -0.06, 0.08], mats = [S.cal, S.trim, S.ind], drop = 0.62 } = {}) { x.forEach((x0, k) => { const n = q > 1 ? 110 : 26, turns = 13, P = []; for (let i = 0; i <= n; i++) { const t = i / n, a = t * turns * 2 * Math.PI, r = 0.042 * smooth(0, 0.08, t) * smooth(1, 0.92, t); P.push([x0 + r * Math.cos(a), y - drop * Math.sin(Math.PI * Math.min(1, t * 1.02)) * 0.55 - drop * 0.45 * t, z - 0.10 - 0.34 * t + r * Math.sin(a)]); } if (q > 1) extra.prim(K.tube(P, 0.0085, 4), mats[k], { crease: 80 }); else extra.prim(K.tube(P.filter((_, i) => i % 5 === 0), 0.030, 4), mats[k], { crease: 80 }); }); box(extra, q, S.trim, 0.44, 0.13, 0.05, (x[0] + x[2]) / 2, y + 0.02, z - 0.035, 0.012); }
/** Plain shapes for the far level of detail. */
export function chassisFar(half, extra, { front, tail, axles, R, tr, hitch, y = 0.885, guards, dual = 0.33, tw = 0.28, lampX = 0.86, lampY = 0.760 }) {
  extra.prim(slab(0.92, 0.26, front - tail, 0, y, (front + tail) / 2), S.trim); if (hitch) extra.prim(slab(0.84, 0.05, 0.86, 0, hitch[1] - 0.026, hitch[2] - 0.06), S.disc); const x0 = tr / 2 - dual / 2 - tw / 2, w = dual + tw; if (guards !== undefined && guards !== null) for (const z of axles) half.prim(slab(w, 0.02, 0.80, x0 + w / 2, R * 2 + 0.085, z), guards); half.prim(slab(0.40, 0.13, 0.06, lampX, lampY, tail - 0.01), S.trim); half.prim(slab(0.17, 0.11, 0.03, lampX + 0.115, lampY, tail - 0.040), S.tail);
}
