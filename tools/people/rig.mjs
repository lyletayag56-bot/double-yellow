// Skeleton, skin weights, and the two smooth changes of shape every body can take: towards female, and towards heavy.
import { clamp, lerp, smooth as S } from '../cars/lib/math.mjs';
export const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR', 'skirtF', 'skirtB', 'prop'];
const B = Object.fromEntries(BONES.map((b, i) => [b, i])), H = Math.hypot, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], unit = a => { const l = H(...a) || 1; return a.map(v => v / l); };
/** Joints of the 1.78 m base body, arms held out 45 degrees. Left side; the right one is its mirror image. */
export const J = { hips: [0, .960, -.010], spine: [0, 1.070, -.020], chest: [0, 1.230, -.025], neck: [0, 1.480, -.036], head: [0, 1.592, -.012], arm: [.176, 1.420, -.024], fore: [.388, 1.208, -.033], hand: [.571, 1.026, -.004], thigh: [.090, .925, -.002], shin: [.092, .500, .010], foot: [.088, .082, -.018] };
export const jointsOf = j => BONES.map(b => { if (b === 'prop') return [0, 0, 0]; if (b.startsWith('skirt')) return [0, j.thigh[1], j.thigh[2]]; const r = b.endsWith('R'), k = /[LR]$/.test(b) ? b.slice(0, -1) : b, p = j[k]; return r ? [-p[0], p[1], p[2]] : p.slice(); });
const AU = unit(sub(J.fore, J.arm)), LU = H(...sub(J.fore, J.arm)), AF = unit(sub(J.hand, J.fore)), LF = H(...sub(J.hand, J.fore));
/** Hand frame at the wrist: along the fingers, towards the thumb, out of the palm. */
export const HA = unit([.705, -.708, .05]), HT = unit([-.0353, .0354, 1].map((v, i) => v - 0)), HM = [HA[1] * HT[2] - HA[2] * HT[1], HA[2] * HT[0] - HA[0] * HT[2], HA[0] * HT[1] - HA[1] * HT[0]];
/** Place along the left arm: s metres from the shoulder, r metres from the bone. */
export function armAt(p) { const q = [Math.abs(p[0]), p[1], p[2]], a = sub(q, J.arm), b = sub(q, J.fore), sa = dot(a, AU), sb = dot(b, AF); if (sb < 0 || sa < LU) { const s = Math.min(sa, LU); return { s, r: H(...sub(a, AU.map(v => v * s))), c: add(J.arm, AU, s) }; } return { s: LU + sb, r: H(...sub(b, AF.map(v => v * sb))), c: add(J.fore, AF, sb) }; }
/** 1 on the arm, 0 on the trunk: past the shoulder joint and on the outer side of a line that halves the armpit. */
export const armness = p => { const x = Math.abs(p[0]), a = armAt(p); return S(-.045, .050, a.s) * S(-.024, .022, (x - .168) * .924 + (p[1] - 1.322) * .383); };
/** Bones and weights (at most three) for a point of a part. kind says which parts of the body may pull on it. */
export function skin(p, kind) {
  const [x, y] = p, w = new Array(BONES.length).fill(0), left = x >= 0, sd = left ? 'L' : 'R';
  const torso = k => { const a = S(.985, 1.10, y), b = S(1.09, 1.27, y), c = kind === 'head' || kind === 'collar' ? S(1.435, 1.525, y) : S(1.47, 1.56, y) * .55, d = kind === 'head' ? S(1.548, 1.612, y + p[2] * .25) : 0; w[B.hips] += k * (1 - a); w[B.spine] += k * a * (1 - b); w[B.chest] += k * a * b * (1 - c); w[B.neck] += k * c * (1 - d); w[B.head] += k * d; };
  const arm = k => { const a = armAt(p), e = S(-.038, .038, a.s - LU), h = S(-.018, .016, a.s - LU - LF); w[B['arm' + sd]] += k * (1 - e); w[B['fore' + sd]] += k * e * (1 - h); w[B['hand' + sd]] += k * e * h; };
  const leg = (k, share = .028) => { const l = S(-share, share, x), n = S(.045, -.045, y - J.shin[1]), f = kind === 'legs' ? S(.115, .070, y) : 0; for (const [q, m] of [['L', l], ['R', 1 - l]]) { w[B['thigh' + q]] += k * m * (1 - n); w[B['shin' + q]] += k * m * n * (1 - f); w[B['foot' + q]] += k * m * n * f; } };
  if (kind === 'skull') w[B.head] = 1; else if (kind === 'prop') w[B.prop] = 1; else if (kind === 'hand') w[B['hand' + sd]] = 1; else if (kind === 'shoe') w[B['foot' + sd]] = 1; else if (kind === 'pack') w[B.chest] = 1;
  else if (kind === 'shaft') { const f = S(.150, .085, y); w[B['shin' + sd]] = 1 - f; w[B['foot' + sd]] = f; }
  else if (kind === 'arms') arm(1); else if (kind === 'legs') leg(1); else if (kind === 'head' || kind === 'collar') torso(1);
  else if (kind === 'pants') { const h = S(.99, .845, y + .10 * Math.abs(p[2]) * 0); torso(1 - h); leg(h); }
  else if (kind === 'top') { const a = Math.abs(x) > .10 ? armness(p) : 0; arm(a); const h = S(.98, .82, y) * .80 * (1 - a); torso(1 - a - h); w[B[p[2] > 0 ? 'skirtF' : 'skirtB']] += h; }
  else if (kind === 'coat' || kind === 'skirt') { const a = kind === 'coat' && Math.abs(x) > .10 && y > .9 ? armness(p) : 0; arm(a); const h = S(.985, .74, y) * (1 - a), side = S(.35, .95, Math.abs(x) / (H(x, p[2] + .012) + 1e-6)) * .7, fr = S(-.05, .05, p[2] + .012); torso(1 - a - h); const down = S(.52, .10, y) * .35; w[B.skirtF] += h * (1 - side) * fr; w[B.skirtB] += h * (1 - side) * (1 - fr); w[B['thigh' + sd]] += h * side * (1 - down); w[B['shin' + sd]] += h * side * down; }
  else if (kind === 'long') { const d = S(1.44, 1.56, y); w[B.head] = d; w[B.chest] = 1 - d; }
  else throw new Error('no skin for ' + kind);
  let L = w.map((v, i) => [i, v]).filter(e => e[1] > .004).sort((a, b) => b[1] - a[1]).slice(0, 3); const t = L.reduce((s, e) => s + e[1], 0); L = L.map(([i, v]) => [i, v / t]); while (L.length < 3) L.push([L[0][0], 0]); return L;
}
const g = (d, s) => Math.exp(-(d * d) / (s * s));
/** The same point on the female base body. */
export function female(p, kind) {
  if (kind === 'prop') return p.slice(); let [x, y, z] = p; const sx = x < 0 ? -1 : 1; x = Math.abs(x);
  const torso = (x, y, z) => { const y0 = y, wide = 1 - .122 * S(1.22, 1.40, y) - .150 * g(y - 1.095, .115) + .045 * g(y - .92, .10) - .06 * S(.70, .35, y) + .02 * S(1.44, 1.50, y); let X = x * wide, Z = (z + .015) * (1 - .10 * g(y - 1.10, .12) - .05 * S(1.25, 1.4, y)) - .015; if (z > 0) Z += .040 * g(y - 1.292, .062) * g(x - .072, .062) * S(0, .05, z) - .006 * g(y - 1.42, .06); else Z -= .010 * g(y - .92, .07) * g(x - .075, .08); return [X, y0, Z]; };
  const armW = p => { const a = armAt(p), c = a.c, k = .87 + .03 * S(.2, .45, a.s), sh = [-.022, 0, 0]; return [c[0] + sh[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k, c[2] + (p[2] - c[2]) * k]; };
  const headW = (x, y, z) => { const u = y - 1.662, f = S(.0, .05, z); let X = x * (1 - .105 * S(-.02, -.080, u) * S(-.02, .03, z) - .040 * S(.03, -.02, u)), Y = y, Z = z; X *= 1 - .150 * S(-.110, -.150, u); Z = lerp(Z, -.030 + (Z + .030) * .87, S(-.115, -.150, u)); Y += .0055 * S(-.060, -.115, u) * f; Z -= f * (.0060 * g(u - .021, .010) * S(.005, .03, x) + .0072 * g(u + .038, .016) * g(x, .015) + .004 * g(u + .1, .02)); X -= f * .0024 * g(u + .043, .012) * S(.003, .009, x) * g(x - .010, .010); Z += f * (.0030 * g(u + .068, .005) * g(x, .015) + .0036 * g(u + .078, .006) * g(x, .015) + .0025 * g(u - .050, .02) * g(x, .04) + .0020 * g(u + .030, .016) * g(x - .040, .014)); return [X, Y, Z]; };
  let q; if (kind === 'head' || kind === 'skull') { q = headW(x, y, z); if (y < 1.50) { const t = torso(x, y, z), k = S(1.50, 1.43, y); q = q.map((v, i) => lerp(v, t[i], k)); } }
  else if (kind === 'arms' || kind === 'hand') q = kind === 'hand' ? (() => { const c = J.hand; return [c[0] - .022 + (x - c[0]) * .90, c[1] + (y - c[1]) * .90, c[2] + (z - c[2]) * .90]; })() : armW([x, y, z]);
  else if (kind === 'legs') { const k = 1.02 - .10 * S(.75, .35, y) - .03 * S(.35, .1, y); q = [.090 + (x - .090) * k + .002, y, z * k]; } else if (kind === 'shoe' || kind === 'shaft') q = [.088 + (x - .088) * .90, y * .97, -.018 + (z + .018) * .925];
  else if (kind === 'pack') q = [x * .93, y, z]; else if (kind === 'collar') { const t = torso(x, y, z), h = headW(x, y, z), k = S(1.45, 1.52, y); q = t.map((v, i) => lerp(v, h[i], k)); } else if (kind === 'long') { const t = torso(x, y, z), h = headW(x, y, z), k = S(1.42, 1.54, y); q = t.map((v, i) => lerp(v, h[i], k)); }
  else { const a = (kind === 'top' || kind === 'coat') && x > .10 ? armness([x, y, z]) : 0, t = torso(x, y, z), m = a ? armW([x, y, z]) : t; q = t.map((v, i) => lerp(v, m[i], a)); if (kind === 'pants') { const l = S(.90, .72, y), k = 1.02 - .08 * S(.75, .35, y), o = [.090 + (x - .090) * k + .002, y, z * k]; q = q.map((v, i) => lerp(v, o[i], l)); } }
  return [q[0] * sx, q[1], q[2]];
}
/** How far (0..1) a heavy body pushes this point outwards. */
export function heavy(p, n, kind) {
  if (['prop', 'hand', 'shoe'].includes(kind)) return 0; const x = Math.abs(p[0]), [, y, z] = p, a = armAt(p); if (kind === 'skull') return 0;
  if (kind === 'arms' || (x > .16 && y > .98 && armness(p) > .6)) return .34 * S(.52, .20, a.s) + .04; if (kind === 'head') return .16 * S(1.60, 1.53, y) * S(1.42, 1.50, y) + .14 * g(y - 1.60, .035) * S(.03, .055, x) * S(.0, .03, z) + .16 * g(y - 1.555, .02) * S(.0, .05, z);
  const belly = 1.0 * g(y - 1.075, .115) * S(-.03, .08, z) * g(x, .16), waist = .62 * g(y - 1.05, .12), hip = .42 * g(y - .90, .13), chest = .34 * g(y - 1.30, .10), thigh = .30 * S(.45, .75, y) * S(.97, .85, y); return Math.min(1, Math.max(belly, 0) * .62 + waist * .62 + hip * .55 + chest * .7 + thigh * .5 + (kind === 'legs' ? .10 : .03) * S(.10, .30, y));
}
export const jointsF = Object.fromEntries(Object.entries(J).map(([k, p]) => [k, female(p, { arm: 'arms', fore: 'arms', hand: 'hand', thigh: 'legs', shin: 'legs', foot: 'shoe', head: 'head', neck: 'head' }[k] || 'top')]));
export { B, AU, AF, LU, LF, unit, add, sub, dot };
