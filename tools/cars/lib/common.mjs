// Shared building blocks for the specs: dims helper, standard interior, wings and body-kit parts.
import * as K from './kit.mjs';
import { shape, strip, ellipse, path, lerp, curve, smooth, clamp } from './math.mjs';
const { S, V, rbox, tube, lathe, loft, extrude, outward, wing, move, rotX, rotY, rotZ, chain, hit } = K;
export const box4 = (x0, y0, x1, y1, r) => shape([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], r);
/** True for painted cabin skin, false for anything already glazed. */
export const skin = i => i.tag === 'cab' && !['dlo', 'sideglass', 'wsb', 'windshield', 'blb', 'backlight'].includes(i.lab);
export { V, K, S, shape, strip, ellipse, path, lerp, curve, smooth, clamp };

/** Track widths so tyres sit just inside the arches. */
export const track = (halfW, tyre, tuck = 0.018) => +(2 * (halfW - tuck - tyre / 2)).toFixed(3);

export function cockpit(H, half, extra, q, { x = 0.36, y = 0.24, z = -0.18, recline = 0.42, w = 0.46, rear, dashZ = 0.62, dashY = 0.68, z0 = -0.95, z1 = 1.0, floor = 0.2, wheelY = 0.36, wheelZ = 0.44, h = 0.6, shell = true, driver = true, dashW, headScale = 1 } = {}) {
  const b = H.b, c = b.cab;
  K.seat(half, q, x, y, z, { recline, w, h }); if (rear) K.seat(half, q, rear.x ?? 0.34, rear.y ?? y + 0.06, rear.z, { recline: 0.35, w: 0.52, h: rear.h ?? 0.52, bucket: false });
  const dw = dashW ?? (b.plan(dashZ) - 0.14); half.prim(rbox(dw, 0.20, 0.42, 0.06, q > 1 ? 3 : 1), S.inner, { xf: move(dw / 2, dashY - 0.10, dashZ + 0.12) });
  half.prim(rbox(0.13, 0.24, 0.95, 0.05, 1), S.inner, { xf: move(0.05, floor + 0.16, dashZ - 0.55) });
  extra.prim(rbox(0.36, 0.10, 0.18, 0.045, q > 1 ? 2 : 1), S.inner, { xf: move(x, dashY + 0.005, dashZ - 0.02) });
  K.steering(extra, q, x, y + wheelY, z + wheelZ); if (driver) K.driver(extra, q, x, y, z, { recline, wheel: [wheelZ, wheelY], scale: headScale });
  if (shell) { const sd = H.glassSD, op = sd ? (X, Y, Z) => sd(X, Y, Z) - 0.012 : null;
    half.prim(K.cabinShell(b, { z0, z1, floor, open: op, h: q > 1 ? 0.075 : 0.11 }), S.inner, { crease: 50 }); }
}
/** GT wing on two uprights, half geometry. */
export function gtWing(H, half, q, { z, y, span = 0.86, chord = 0.30, ang = 9, base, mat = S.carbon, plateH = 0.18, footX = 0.42, swan = false, gurney = true }) {
  const n = q > 1 ? 10 : 5, sec = [0, 0.3, 0.6, 0.85, 1].map(t => ({ c: [span * t, y - 0.018 * t * t, z - 0.02 * t], chord: chord * (1 - 0.06 * t), thick: 0.12, ang, camber: 0.07 })); half.prim(wing(sec, n), mat, { crease: 45 });
  half.prim(extrude([[0.05, -plateH * 0.55], [0.06, plateH * 0.28], [-chord * 0.35, plateH * 0.42], [-chord * 1.12, plateH * 0.42], [-chord * 1.16, -plateH * 0.4], [-chord * 0.7, -plateH * 0.62]], (a, c, t) => [span + 0.001 + t * 0.012, y + c, z + a]), mat, { crease: 25 });
  const h = base ?? hit(H.b.f, 'top', footX, z - chord * 0.35), p = h.p || h; const top = swan ? [footX, y + 0.05, z - chord * 0.25] : [footX, y - 0.03, z - chord * 0.42];
  const pts = swan ? [[p[2] + 0.09, p[1] - 0.02], [z + 0.05, y + 0.02], [z - chord * 0.12, y + 0.075], [z - chord * 0.45, y + 0.06], [z - chord * 0.48, y + 0.0], [z - chord * 0.2, y + 0.03], [z - 0.0, y - 0.03], [p[2] - 0.05, p[1] - 0.02]] : [[p[2] + 0.10, p[1] - 0.02], [z - chord * 0.18, y - 0.045], [z - chord * 0.26, y + 0.002], [z - chord * 0.66, y + 0.012], [z - chord * 0.66, y - 0.05], [p[2] - 0.08, p[1] - 0.02]];
  half.prim(extrude(pts, (a, c, t) => [footX - 0.007 + t * 0.014, c, a]), S.trim, { crease: 25 });
}
/** Lip / ducktail sitting on the rear edge of the deck. */
export function deckLip(H, half, q, { z, x1, h = 0.035, run = 0.12, over = 0.03, mat = S.paint, y, pow = 2.5, sweep = 0.05 }) {
  const rings = [], n = q > 1 ? 14 : 7; for (let i = 0; i <= n; i++) { const t = i / n, x = x1 * t, zz = z + sweep * t ** pow, hh = h * Math.sqrt(Math.max(0.02, 1 - t ** 6)); const g = Z => { const r = hit(H.b.f, 'top', x, Z); return r ? r.p[1] : y; }, a = g(zz + run), m = g(zz + run * 0.45), e = g(zz + 0.008);
    rings.push([[x, a - 0.004, zz + run], [x, m + hh * 0.42, zz + run * 0.45], [x, e + hh, zz - over], [x, e + hh - 0.012, zz - over - 0.004], [x, e - 0.012, zz + 0.012], [x, m - 0.02, zz + run * 0.45]]); }
  half.prim(outward(loft(rings)), mat, { crease: 32 });
}
/** Flat splitter / skirt blade following the plan outline just above the ground. */
export function blade(H, half, pts, y, { th = 0.014, mat = S.carbon, rise = 0 } = {}) { half.prim(extrude(pts, (a, c, t) => [a, y + t * th + rise * Math.max(0, a), c]), mat, { crease: 25 }); }
export function fins(H, half, xs, { z0, z1, yBot, th = 0.009, mat = S.carbon, up = 0.03 }) { for (const x of xs) { const t = []; for (let i = 0; i <= 5; i++) { const z = z1 + (z0 - z1) * i / 5; t.push([z, H.b.botY(x, z) + 0.012]); } half.prim(extrude([...t, [z0, yBot + up], [z0 + 0.10, yBot], [z1, Math.min(yBot, t[0][1] - 0.004)]], (a, c, k) => [x - th / 2 + th * k, c, a]), mat, { crease: 25 }); } }
/** Usual shut lines. door: [[z,y]...] each; hood/trunk: centre-to-edge polylines in top view. */
export function shuts(H, half, { doors = [], hood = [], trunk = [], rear = [], front = [], side = [], w = 0.0055 }) { const f = H.b.f; for (const d of doors) K.shut(half, f, 'side', d, { r: 0.07, w }); for (const d of side) K.shut(half, f, 'side', d, { r: 0.03, w }); for (const d of [...hood, ...trunk]) K.shut(half, f, 'top', d, { r: 0.08, w }); for (const d of rear) K.shut(half, f, 'rear', d, { r: 0.04, w }); for (const d of front) K.shut(half, f, 'front', d, { r: 0.04, w }); }
export function badge(half, f, proj, y, r = 0.03, { n = 18, mat = S.chrome, sides, lift = 0.001 } = {}) { const h = hit(f, proj, 0, y); if (h) half.prim(lathe([[r * 1.12, -0.004], [r * 1.12, 0.002], [r, 0.005], [r * 0.86, 0.0045], [0.0004, 0.008]], V.add(h.p, V.mul(h.n, lift)), h.n, sides ?? n), mat, { crease: 30 }); }
export function fuelCap(half, f, z, y, r = 0.075) { const h = hit(f, 'side', z, y); if (!h) return; const pts = []; for (let i = 0; i <= 20; i++) { const a = i / 20 * 2 * Math.PI; pts.push([z + r * Math.cos(a), y + r * Math.sin(a)]); } K.ribbon(half, f, 'side', pts, 0.005, S.trim); }
/** Racing/sport kit from a few numbers: front splitter, side blades, rear strake. */
export function kitParts(H, half, q, { front, side, rear, canard, y = 0.075, mat = S.carbon }) {
  const b = H.b, s = b.spec; if (front) { const { ext = 0.05, x1 = 0.86, y: fy = y, z0 = 0.5, th = 0.016 } = front, out = [], inn = []; const yy = Math.max(b.sill(1.9) + 0.035, 0.14); for (let i = 0; i <= 14; i++) { const x = x1 * i / 14, h = hit(b.f, 'front', x, yy); if (!h || h.p[2] < z0) continue; const e = ext * (1 - 0.35 * (i / 14) ** 4); out.push([x, h.p[2] + e]); inn.push([x, h.p[2] - 0.22]); } blade(H, half, [...out, [x1 + 0.012, out[out.length - 1][1] - 0.02], [x1 + 0.005, inn[inn.length - 1][1]], ...inn.reverse()], fy, { th, mat }); if (front.stay) for (const x of [0.28]) { const h = hit(b.f, 'front', x, yy + 0.07); half.prim(tube([[x, fy + th, h.p[2] + ext * 0.7], [x, yy + 0.08, h.p[2] - 0.01]], 0.005, 5), S.chrome); } }
  if (side) { const { z0, z1, out = 0.03, y: sy = y + 0.01, th = 0.018, fin } = side, o = [], n = 12; for (let i = 0; i <= n; i++) { const z = z0 + (z1 - z0) * i / n, h = hit(b.f, 'side', z, Math.max(b.sill(z) + 0.05, sy + 0.05)); o.push([(h ? h.p[0] : b.plan(z)) + out * smooth(0, 0.12, i / n) * smooth(0, 0.12, 1 - i / n), z]); } blade(H, half, [...o, [o[n][0] - 0.16, z1], [o[0][0] - 0.16, z0]], sy, { th, mat }); if (fin) half.prim(extrude([[z0 + 0.02, sy], [z0 + 0.03, sy + 0.10], [z0 + 0.16, sy + 0.02], [z0 + 0.16, sy]], (a, c, t) => [o[1][0] - 0.004 + t * 0.009, c, a]), S.carbon, { crease: 25 }); }
  if (canard) for (const [cy, w, l] of canard) { const pts = []; const zc = b.arches?.[0]?.z ?? s.arches[0].z + s.arches[0].R; for (let i = 0; i <= 6; i++) { const z = zc + 0.10 + l * i / 6, yy = cy - 0.05 * i / 6, h = hit(b.f, 'side', z, yy); if (h) pts.push([h.p, w * Math.sin(Math.min(1, (i + 0.4) / 5) * Math.PI * 0.85)]); } if (pts.length > 2) { const A = pts.map(([p]) => [p[0] - 0.01, p[1], p[2]]), B = pts.map(([p, e]) => [p[0] + e, p[1] + e * 0.12, p[2]]); const ring = (o) => [...A, ...B.slice().reverse()].map(p => [p[0], p[1] + o, p[2]]); half.prim(outward(loft([ring(0), ring(0.006)])), S.carbon, { crease: 25 }); } }
  if (rear) fins(H, half, rear.xs, rear);
}
/** Raised bonnet scoop with an open mouth facing forward. */
export function hoodScoop(H, half, q, { z0, z1, w = 0.25, h = 0.08, mat = S.paint, x = 0, face = 0.0 }) {
  const f = H.b.f, n = q > 1 ? 9 : 5, m = q > 1 ? 9 : 5, g = (X, Z) => { const r = hit(f, 'top', X, Z); return r ? r.p[1] : 0; }, rings = [];
  for (let i = 0; i <= n; i++) { const t = i / n, z = z0 + (z1 - z0) * t, hh = h * (1 - t ** 1.7) , ww = w * (1 - 0.18 * t); rings.push(Array.from({ length: m + 1 }, (_, j) => { const u = j / m, X = x + ww * u, s = Math.pow(Math.max(0, 1 - u ** 5), 0.6); return [X, g(X, z) - 0.004 + (hh + 0.004) * s, z + (u ** 2) * -0.03]; })); }
  half.prim(outward2(loft(rings, { closed: false, caps: false }), [0, 1, 0]), mat, { crease: 40 });
  const F = rings[0], lip = F.map(p => [p[0] * 0.95, p[1] - 0.012, p[2] - 0.002]), base = F.map(p => [p[0] * 0.95, g(p[0], z0 - 0.02) - 0.002, p[2] - 0.004]), inn = lip.map((p, i) => [p[0], (p[1] + base[i][1]) / 2, p[2] - 0.13]);
  half.prim(outward2(loft([F, lip], { closed: false, caps: false }), [0, 0, 1]), mat, { crease: 40 }); half.prim(outward2(loft([lip, inn], { closed: false, caps: false }), [0, -1, 0]), S.under, { crease: 40, ao: 0.15 }); half.prim(outward2(loft([inn, base], { closed: false, caps: false }), [0, 1, 0]), S.under, { crease: 40, ao: 0.15 });
}
const outward2 = (m, d) => K.fixDir(m, d);

/** Horizontal bars set inside a grille opening, following the nose or tail in plan. */
export function bars(H, half, q, { proj = 'front', ys, x1, depth = 0.02, th = 0.010, d = 0.022, mat = S.trim }) { const s = proj === 'front' ? 1 : -1; for (const y of ys) { const X = typeof x1 === 'function' ? x1(y) : x1, R = [], n = q > 1 ? 9 : 4; for (let i = 0; i <= n; i++) { const x = X * i / n, h = hit(H.b.f, proj, x, y); if (!h) continue; const z = h.p[2] - s * depth; R.push([[x, y - th / 2, z - s * d], [x, y - th / 2, z - s * 0.003], [x, y - th * 0.2, z], [x, y + th * 0.2, z], [x, y + th / 2, z - s * 0.003], [x, y + th / 2, z - s * d]]); } if (R.length > 1) half.prim(outward(loft(R)), mat, { crease: 30 }); } }
/** Vertical slats, same idea. */
export function vbars(H, half, q, { proj = 'front', xs, y0, y1, depth = 0.02, th = 0.010, d = 0.03, mat = S.trim }) { const s = proj === 'front' ? 1 : -1; for (const x of xs) { const R = [], n = 4; for (let i = 0; i <= n; i++) { const y = y0 + (y1 - y0) * i / n, h = hit(H.b.f, proj, x, y); if (!h) continue; const z = h.p[2] - s * depth; R.push([[x - th / 2, y, z - s * d], [x - th / 2, y, z], [x + th / 2, y, z], [x + th / 2, y, z - s * d]]); } if (R.length > 1) half.prim(outward(loft(R)), mat, { crease: 30 }); } }

/** Bumper blade following the nose or tail and wrapping round the corner. */
export function bumper(H, half, q, { proj = 'front', y, x1 = 0.8, h = 0.08, d = 0.05, out = 0.03, wrap = 0.25, mat = S.chrome, sq = 0.5, end = 0.6, n = 10 }) {
  const f = H.b.f, s = proj === 'front' ? 1 : -1, pts = []; const k = q > 1 ? n : 5; for (let i = 0; i <= k; i++) { const x = x1 * i / k, r = hit(f, proj, x, y); if (r) pts.push([r.p, V.norm([r.n[0], 0, r.n[2]])]); }
  const zc = pts[pts.length - 1][0][2]; for (let i = 1; i <= (q > 1 ? 5 : 2); i++) { const z = zc - s * (0.05 + wrap * i / 5), r = hit(f, 'side', z, y); if (r && r.p[0] > pts[pts.length - 1][0][0] - 0.02) pts.push([r.p, V.norm([r.n[0], 0, r.n[2]])]); }
  const m = q > 1 ? 10 : 6, R = pts.map(([p, nn], i) => { const e = i === pts.length - 1 ? end : 1; return Array.from({ length: m }, (_, j) => { const a = j / m * 2 * Math.PI, c = Math.cos(a), t = Math.sin(a), u = Math.sign(c) * Math.abs(c) ** sq * d / 2, v = Math.sign(t) * Math.abs(t) ** sq * h / 2 * e; return [p[0] + nn[0] * (out + u), p[1] + v, p[2] + nn[2] * (out + u)]; }); });
  half.prim(outward(loft(R)), mat, { crease: 50 }); return pts;
}
/** Flat or gently curved glass pane with a frame, for open cars. */
export function pane(half, q, { y0, y1, z0, z1, w0, w1, bow = 0.06, frame = 0.012, mat = S.chrome, n = 8 }) {
  const at = (u, v) => [lerp(w0, w1, v) * u, lerp(y0, y1, v), lerp(z0, z1, v) - bow * u * u], k = q > 1 ? n : 4, F = [], B = []; for (const v of [0, 0.5, 1]) { F.push(Array.from({ length: k + 1 }, (_, i) => at(i / k, v))); B.push(Array.from({ length: k + 1 }, (_, i) => at(i / k, v).map((x, a) => a === 2 ? x - 0.006 : x))); }
  half.prim(K.fixDir(loft(F, { closed: false, caps: false }), [0, 0.3, 1]), S.glass, { crease: 60, ao: 1 }); half.prim(K.fixDir(loft(B, { closed: false, caps: false }), [0, -0.3, -1]), S.glass, { crease: 60, ao: 1 });
  const e = [...F[2], ...F[1].slice(-1), ...F[0].slice(-1), ...F[0].slice(0, -1).reverse()]; half.prim(tube(e, frame, q > 1 ? 7 : 4), mat, { crease: 70 });
}
