// Reusable car details. Every function adds to a Geo; q is quality (2 = LOD0, 1 = LOD1).
import { smax, clamp, lerp, smooth, roundLine, path, shape } from './math.mjs';
import { V, rbox, tube, lathe, loft, extrude, outward, wing, hit, ribbon, move, rotX, rotY, rotZ, chain, Geo, clip } from './geo.mjs';
import { polygonize } from './polygonize.mjs';

export const S = { paint: 0, paint2: 1, glass: 2, trim: 3, carbon: 4, chrome: 5, head: 6, tail: 7, ind: 8, rev: 9, mesh: 10, plate: 11, inner: 12, under: 13, rim: 14, tyre: 15, disc: 16, cal: 17, ex: 18, driver: 19 };
const seg = (q, a, b) => q > 1 ? a : b;

export function exhaust(g, q, [x, y, z], r = 0.045, { len = 0.12, sq = 1, dir = [0, 0, -1], mat = S.ex } = {}) {
  const n = seg(q, 24, 10), xf = p => [x + (p[0] - x), y + (p[1] - y) * sq, p[2]], a = V.mul(V.norm(dir), 1), c = [x, y, z];
  g.prim(lathe([[r * 0.93, -len], [r, -len * 0.7], [r, -0.006], [r * 0.985, 0], [r * 0.90, 0], [r * 0.86, -0.008]], c, a, n), mat, { xf, crease: 50 });
  g.prim(lathe([[r * 0.86, -0.008], [r * 0.84, -len * 0.75], [0.0004, -len * 0.75]], c, a, n), S.under, { xf, ao: 0.12 });
}
/** Lens dome / round lamp with a bezel. axis points outward. */
export function roundLamp(g, q, c, axis, r, { mat = S.head, bezel = S.chrome, bw = 0.012, dome = 0.25, depth = 0.05, uvc } = {}) {
  const n = seg(q, 28, 12), a = V.norm(axis);
  if (bezel !== null) g.prim(lathe([[r * 0.98, -depth], [r + bw, -depth], [r + bw, -0.002], [r + bw * 0.6, 0.006], [r, 0.003], [r * 0.98, -0.004]], c, a, n), bezel, { crease: 60 });
  const pr = []; const k = seg(q, 6, 3); for (let i = 0; i <= k; i++) { const t = i / k * Math.PI / 2; pr.push([Math.max(r * Math.cos(t), 0.0004), r * dome * Math.sin(t) - 0.003]); }
  const u = V.norm(V.cross(Math.abs(a[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], a)), w = V.cross(a, u);
  g.prim(lathe(pr, c, a, n), mat, { crease: 80, uv: p => { const d = V.sub(p, c); return [0.5 + V.dot(d, u) / r / 2, 0.5 + V.dot(d, w) / r / 2]; } });
}
export function mirror(g, q, { p, s = [0.2, 0.125, 0.11], arm, mat = S.paint, armMat = S.trim, yaw = 0.12, pinch = 0.55 }) {
  // p = housing centre, arm = root on the body
  const n = seg(q, 16, 8), rings = [], k = seg(q, 6, 3);
  for (let i = 0; i <= k; i++) { const t = i / k, z = lerp(-0.5, 0.5, t), sc = i === 0 ? 0.985 : Math.pow(Math.max(0.0004, 1 - Math.pow(t, 2.4)), 0.55); rings.push(Array.from({ length: n }, (_, j) => { const a = j / n * 2 * Math.PI, c = Math.cos(a), d = Math.sin(a), e = 0.62, X = Math.sign(c) * Math.abs(c) ** e, Y = Math.sign(d) * Math.abs(d) ** e; return [X * 0.5 * sc * (1 - pinch * 0.35 * (X < 0 ? Math.abs(X) : 0) * t), Y * 0.5 * sc * (X < 0 ? 1 - 0.18 * Math.abs(X) : 1), z]; })); }
  const xf = chain(v => [v[0] * s[0], v[1] * s[1], v[2] * s[2]], rotY(yaw), move(...p));
  g.prim(outward(loft(rings, { caps: false })), mat, { xf, crease: 55 });
  const face = rings[0].map(v => [v[0] * 0.90, v[1] * 0.86, -0.49]);
  g.prim(outwardZ(loft([rings[0], face], { caps: false })), S.trim, { xf, crease: 30 }); g.prim(fan(face, [0, 0, -0.49], -1), S.chrome, { xf });
  if (arm) { const e = [p[0] - s[0] * 0.32, p[1] - s[1] * 0.30, p[2] + 0.005]; g.prim(tube(path([arm, [lerp(arm[0], e[0], 0.55), lerp(arm[1], e[1], 0.35), lerp(arm[2], e[2], 0.6)], e], 0.03), t => lerp(0.021, 0.015, t), seg(q, 8, 5)), armMat, { xf: v => [v[0], v[1], arm[2] + (v[2] - arm[2]) * 1.9] }); }
}
function fan(ring, c, sz) { const pos = [...ring.flat(), ...c], n = ring.length, tri = []; for (let i = 0; i < n; i++) sz < 0 ? tri.push(n, (i + 1) % n, i) : tri.push(n, i, (i + 1) % n); return fixDir({ pos, tri }, [0, 0, sz]); }
function fixDir(m, d) { let s = 0; for (let i = 0; i < m.tri.length; i += 3) { const [a, b, c] = [0, 1, 2].map(k => m.pos.slice(m.tri[i + k] * 3, m.tri[i + k] * 3 + 3)); s += V.dot(V.cross(V.sub(b, a), V.sub(c, a)), d); } if (s < 0) for (let i = 0; i < m.tri.length; i += 3) [m.tri[i + 1], m.tri[i + 2]] = [m.tri[i + 2], m.tri[i + 1]]; return m; }
const outwardZ = m => fixDir(m, [0, 0, -1]);
export { fan, fixDir };

/** Plate panel sitting on the body, uv 0..1 as read from outside. */
export function plate(g, f, proj, y, { w = 0.34, h = 0.115, lift = 0.012, frame = true, tilt, z } = {}) {
  const H = z === undefined ? hit(f, proj, 0.02, y) : { p: [0, y, z], n: [0, 0, proj === 'rear' ? -1 : 1] }, s = proj === 'rear' ? -1 : 1, up = V.norm(tilt !== undefined ? [0, Math.cos(tilt), -s * Math.sin(tilt)] : [0, -H.n[2] * s * -s * -1 || 1, H.n[1] * -1 * (H.n[2] < 0 ? -1 : 1)]), nn = V.norm([0, -up[2] * s, up[1] * s]);
  const c = V.add([0, y, H.p[2]], V.mul(nn, lift)), rt = [s === -1 ? 1 : -1, 0, 0]; // image right as seen from outside: rear view -> +x is right? viewer looks +z, so left (+x) is on the left... handled below
  const R = [proj === 'rear' ? -1 : 1, 0, 0], at = (a, b, d = 0) => c.map((x, i) => x + R[i] * -a * -1 + up[i] * b + nn[i] * d), quad = (hw, hh, d) => ({ pos: [...at(-hw, -hh, d), ...at(hw, -hh, d), ...at(hw, hh, d), ...at(-hw, hh, d)], tri: [0, 1, 2, 0, 2, 3] });
  if (frame) { const o = 0.009, m = outward(loft([[at(-w / 2 - o, -h / 2 - o, -0.012), at(w / 2 + o, -h / 2 - o, -0.012), at(w / 2 + o, h / 2 + o, -0.012), at(-w / 2 - o, h / 2 + o, -0.012)], [at(-w / 2 - o, -h / 2 - o, 0.002), at(w / 2 + o, -h / 2 - o, 0.002), at(w / 2 + o, h / 2 + o, 0.002), at(-w / 2 - o, h / 2 + o, 0.002)]])); g.prim(m, S.trim, { crease: 20 }); }
  g.prim(fixDir(quad(w / 2, h / 2, 0.0036), nn), S.plate, { uv: p => { const d = V.sub(p, c); return [0.5 + V.dot(d, R) / w, 0.5 + V.dot(d, up) / h]; } });
}
export function handle(g, q, f, z, y, { len = 0.17, h = 0.026, mat = S.paint, out = 0.022 } = {}) {
  const H = hit(f, 'side', z, y); if (!H) return; const yaw = Math.atan2(H.n[2], H.n[0]);
  g.prim(rbox(out, h, len, 0.010, seg(q, 2, 1)), mat, { xf: chain(rotY(-yaw), move(H.p[0] + out * 0.45, y, z)) }); g.prim(rbox(0.004, h * 1.5, len * 0.66, 0.002, 1), S.trim, { xf: chain(rotY(-yaw), move(H.p[0] + 0.001, y, z)), ao: 0.25 });
}
export function wiper(g, b, zb, x0, x1, { lift = 0.012, up = 0.05 } = {}) { const pts = []; for (let i = 0; i <= 5; i++) { const t = i / 5, x = lerp(x0, x1, t); const h = hit(b.f, 'top', x, zb(x) - up * t); if (h) pts.push(V.add(h.p, V.mul(h.n, lift))); } if (pts.length > 2) g.prim(tube(pts, t => 0.007 - 0.0025 * t, 5), S.trim); }

export function seat(g, q, x, y, z, { w = 0.46, recline = 0.38, h = 0.62, bucket = true, mat = S.inner, fine = false } = {}) {
  const k = fine && q > 1 ? 2 : 1, B = (sx, sy, sz, r, f) => g.prim(rbox(sx, sy, sz, r, k), mat, { xf: chain(f, move(x, y, z)) });
  B(w * 0.86, 0.13, 0.48, 0.05, chain(rotX(-0.14), move(0, 0.03, 0.05))); const bk = chain(move(0, h / 2, 0), rotX(-recline), move(0, 0.06, -0.20));
  B(w * 0.84, h, 0.12, 0.05, bk); B(w * 0.5, 0.18, 0.10, 0.045, chain(move(0, h + 0.09, 0.012), rotX(-recline), move(0, 0.06, -0.20)));
  if (bucket) for (const s of [1, -1]) { B(0.085, h * 0.62, 0.17, 0.04, chain(rotY(s * 0.22), move(s * w * 0.43, h * 0.42, 0.055), rotX(-recline), move(0, 0.06, -0.20))); B(0.08, 0.12, 0.42, 0.04, chain(move(s * w * 0.42, 0.075, 0.06), rotX(-0.14))); }
}
export function driver(g, q, x, y, z, { recline = 0.38, wheel = [0.42, 0.42], scale = 1 } = {}) {
  const n = seg(q, 14, 8), D = S.driver, hip = [x, y + 0.13, z - 0.06], sh = V.add(hip, [0, 0.47 * Math.cos(recline) * scale, -0.47 * Math.sin(recline) * scale]), k = seg(q, 3, 1);
  g.prim(tube([hip, V.add(hip, [0, 0.16, -0.07]), V.add(sh, [0, -0.05, 0]), V.add(sh, [0, 0.045, 0.01])], t => lerp(0.145, 0.165, Math.sin(t * Math.PI)) * (t > 0.95 ? 0.55 : 1), n), D, { crease: 80, xf: p => [x + (p[0] - x) * 1.22, p[1], p[2]] });
  const head = V.add(sh, [0, 0.20 * scale, 0.055]), ring = []; g.eye = [head[0], +(head[1] + 0.02).toFixed(3), +(head[2] + 0.10).toFixed(3)]; // helmet: squashed sphere with visor
  const N = seg(q, 10, 6), rr = [0.128, 0.135, 0.158]; for (let i = 0; i <= N; i++) { const t = -Math.PI / 2 + i / N * Math.PI; ring.push(Array.from({ length: n + 4 }, (_, j) => { const a = j / (n + 4) * 2 * Math.PI, c = Math.max(Math.cos(t), 0.002); return [head[0] + rr[0] * c * Math.cos(a), head[1] + rr[1] * Math.sin(t) * (t < 0 ? 0.92 : 1), head[2] + rr[2] * c * Math.sin(a) + (t < 0 ? 0.02 * -Math.sin(t) * 1 : 0)]; })); }
  g.prim(outward(loft(ring, { caps: false })), p => D, { crease: 80 });
  const vis = []; for (const [yy, o] of [[-0.034, 1.045], [0.012, 1.065], [0.054, 1.045]]) vis.push(Array.from({ length: 15 }, (_, j) => { const a = lerp(0.26, Math.PI - 0.26, j / 14), c = Math.sqrt(1 - (yy / rr[1]) ** 2) * o; return [head[0] + rr[0] * c * Math.cos(a), head[1] + yy, head[2] + rr[2] * c * Math.sin(a)]; })); g.prim(fixDir(loft(vis, { closed: false, caps: false }), [0, 0, 1]), S.carbon, { crease: 80 });
  for (const s of [1, -1]) { // arms to the wheel, legs forward
    const S0 = V.add(sh, [s * 0.185, -0.045, 0.0]), H = [x + s * 0.155, wheel[1] + y + 0.02, z + wheel[0] - 0.03], el = V.add(V.mul(V.add(S0, H), 0.5), [s * 0.075, -0.085, -0.01]);
    g.prim(tube(path([S0, el, H], 0.08), t => lerp(0.055, 0.036, t), seg(q, 8, 5)), D, { crease: 80 }); g.prim(rbox(0.05, 0.085, 0.07, 0.022, k > 1 ? 2 : 1), D, { xf: move(...H) });
    g.prim(tube(path([V.add(hip, [s * 0.09, -0.01, 0.03]), V.add(hip, [s * 0.13, 0.12, 0.42]), V.add(hip, [s * 0.10, -0.06, 0.78])], 0.12), t => lerp(0.082, 0.05, t), seg(q, 8, 5)), D, { crease: 80 });
  }
}
export function steering(g, q, x, y, z, { r = 0.175, tilt = 0.42 } = {}) {
  const n = seg(q, 20, 10), pts = Array.from({ length: n + 1 }, (_, i) => { const a = i / n * 2 * Math.PI; return [r * Math.cos(a), r * Math.sin(a), 0]; }), xf = chain(rotX(tilt), move(x, y, z));
  g.prim(tube(pts, 0.0145, seg(q, 7, 4), false), S.trim, { xf, crease: 80 }); g.prim(rbox(0.10, 0.08, 0.04, 0.02, 1), S.trim, { xf }); for (const a of [0, Math.PI, -Math.PI / 2]) g.prim(rbox(r * 0.95, 0.024, 0.014, 0.006, 1), S.carbon, { xf: chain(move(r * 0.5, 0, 0), rotZ(a), xf) });
}
/** Inner cabin skin seen through the glass, with the window openings left out. */
export function cabinShell(b, { z0, z1, floor = 0.2, off = 0.05, h = 0.055, open } ) {
  const g = (x, y, z) => Math.max(b.solid(x, y, z) + off, floor - y, z - z1, z0 - z, Math.abs(x) - (b.plan(z) - 0.1)), big = b.spec.reach || 0, m = polygonize(g, [0, floor - 0.15, z0 - 0.15, big ? 1.3 : 1.05, 2.6 + big, z1 + 0.15], h, { band: 0.3 }), t = [];
  for (let i = 0; i < m.tri.length; i += 3) t.push(m.tri[i], m.tri[i + 2], m.tri[i + 1]); return open ? clip({ pos: m.pos, tri: t }, open) : { pos: m.pos, tri: t };
}
export function shut(g, f, proj, pts, { r = 0.05, w = 0.0055, ds = 0.022, mat = S.trim } = {}) { ribbon(g, f, proj, roundLine(pts, r, ds), w, mat); }
export { ribbon, hit, wing, V, rbox, tube, lathe, loft, extrude, outward, move, rotX, rotY, rotZ, chain, Geo, path, shape, roundLine };
