// Where each vehicle's front door is cut: the lines drawn on the bodywork, carried on around the side window.
// A line is a list of [z, y, corner radius]; `front` and `rear` run from the bottom up to the window sill.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
import { makeBody } from './body.mjs'; import { helpers, glassRegions } from './assemble.mjs'; import { hit } from './geo.mjs'; import { roundLine, lerp, clamp, smooth } from './math.mjs';
const here = path.dirname(fileURLToPath(import.meta.url));
/** Doors whose lines the specs do not hold as an ordinary `doors:` pair. m: margin around the window opening. up: slope (dz/dy) of the rear edge above the sill. top: height where a door without its own window frame ends. */
export const EXTRA = {
  falena: { front: [[.86, .17], [.93, .40, .2], [.80, .70]], rear: [[.86, .175], [-.42, .185, .05], [-.50, .50, .12], [-.36, .775]], r: .05, up: -.10 },
  tora: { front: [[.70, .60], [.70, 1.19]], rear: [[.70, .60, .03], [-.16, .60, .03], [-.16, 1.19]], r: .03 },
  lm1: { canopy: true, deep: true, z: [-.24, .62], lift: true }, // only the canopy's side opens, upwards: the drawn lines below it are the sidepod's
  norrsken: { front: [[.84, .16], [.92, .36, .15], [.80, .66]], rear: [[.84, .165], [.05, .18, .05], [-.04, .36, .10], [-.06, .48, .08], [-.33, .66, .06], [-.30, .755]], up: .1, fz: .70 },
  kilo: { up: -.1, m: -.007 }, mistral: { up: 0 },
  boxer: { arch: true, m: .040, up: 0, steps: [[1.00, .47, 2.76]] }, bulwark: { arch: true, m: .040, up: 0, steps: [[1.15, .70, 2.58]] }, timmer: { arch: true, m: .045, up: 0, steps: [[1.13, .56, 2.80], [1.13, .91, 2.80]] }, longhaul: { m: .004, up: 0, steps: [[1.16, .574, .78], [1.06, 1.07, .74]] }, // steps: where feet go on the way up
  parcel: { box: [[1.52, .50], [1.52, 2.34, .05], [.70, 2.34, .05], [.70, .50]], steps: [[.92, .38, .94]] }, canteen: { box: [[1.780, .555], [1.780, 2.420, .05], [.820, 2.420, .05], [.820, .555]], both: true, steps: [[1.05, .42, 1.18]] }, // both: its two sides differ, so each is cut on its own
  wren: { open: .90, tub: [-.62, .375, .295] }, // tub: [rear, front, floor] of the opening in the tub's wall
};
const listAt = (src, i) => { let d = 0, j = i; do { if (src[j] === '[') d++; else if (src[j] === ']') d--; j++; } while (d); return Function(`return ${src.slice(i, j)}`)(); };
const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const tidy = (p, e = .0008) => { // Douglas-Peucker on an open line
  if (p.length < 3) return p; const [a, b] = [p[0], p[p.length - 1]], L = len(a, b) || 1e-9; let k = 0, m = 0; for (let i = 1; i < p.length - 1; i++) { const q = p[i], d = L < 1e-6 ? len(a, q) : Math.abs((b[0] - a[0]) * (a[1] - q[1]) - (a[0] - q[0]) * (b[1] - a[1])) / L; if (d > m) { m = d; k = i; } }
  return m <= e ? [a, b] : [...tidy(p.slice(0, k + 1), e).slice(0, -1), ...tidy(p.slice(k), e)]; };
/** Contour f = 0 on a grid as polylines (marching squares). */
export function contour(f, z0, z1, y0, y1, h) {
  const nz = Math.ceil((z1 - z0) / h), ny = Math.ceil((y1 - y0) / h), V = new Float64Array((nz + 1) * (ny + 1)); for (let j = 0; j <= ny; j++) for (let i = 0; i <= nz; i++) V[j * (nz + 1) + i] = i && j && i < nz && j < ny ? f(z0 + i * h, y0 + j * h) : 1;
  const seg = new Map(), at = (i, j) => V[j * (nz + 1) + i], key = (i, j, d) => (j * (nz + 1) + i) * 2 + d, P = new Map(), pt = (i, j, d) => { const k = key(i, j, d); if (!P.has(k)) { const a = at(i, j), b = d ? at(i, j + 1) : at(i + 1, j), t = a / (a - b); P.set(k, d ? [z0 + i * h, y0 + (j + t) * h] : [z0 + (i + t) * h, y0 + j * h]); } return k; };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nz; i++) { const a = at(i, j) < 0, b = at(i + 1, j) < 0, c = at(i + 1, j + 1) < 0, d = at(i, j + 1) < 0, E = []; if (a !== b) E.push(pt(i, j, 0)); if (b !== c) E.push(pt(i + 1, j, 1)); if (c !== d) E.push(pt(i, j + 1, 0)); if (d !== a) E.push(pt(i, j, 1)); for (let k = 0; k + 1 < E.length; k += 2) { (seg.get(E[k]) || seg.set(E[k], []).get(E[k])).push(E[k + 1]); (seg.get(E[k + 1]) || seg.set(E[k + 1], []).get(E[k + 1])).push(E[k]); } }
  const seen = new Set(), out = []; for (const s of seg.keys()) { if (seen.has(s)) continue; const L = [s]; seen.add(s); for (let cur = s; ;) { const n = seg.get(cur).find(k => !seen.has(k)); if (n === undefined) break; seen.add(n); L.push(n); cur = n; } out.push(L.map(k => P.get(k))); } return out;
}
/** Points inside a wheel arch move out to its edge. */
const offArch = (P, s, closed) => { const o = []; for (let i = 0; i < P.length - (closed ? 0 : 1); i++) { const a = P[i], b = P[(i + 1) % P.length], n = Math.max(1, Math.ceil(len(a, b) / .02)); for (let k = 0; k < n; k++) o.push([lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)]); } if (!closed) o.push(P[P.length - 1]); let hit_ = false; const q = o.map(p => { for (const a of s.arches || []) { if (a.none) continue; const R = a.R + (a.flare || 0) + .010, d = Math.hypot(p[0] - a.z, p[1] - a.y); if (d < R) { hit_ = true; const k = R / Math.max(d, 1e-6); return [a.z + (p[0] - a.z) * k, a.y + (p[1] - a.y) * k]; } } return p; }); return hit_ ? q : P; };
export async function doorOutline(id) {
  const file = path.join(here, '../specs', `${id}.mjs`), s = (await import(pathToFileURL(file))).default, src = fs.readFileSync(file, 'utf8'), b = makeBody(s), H = helpers(b), X = EXTRA[id] || {}, rnd = X.r ?? .07;
  const side = (z, y) => { const h = hit(b.f, 'side', z, y); return h ? h.p : null; };
  if (X.box) return { id, s, b, H, X, side, pieces: [[0, offArch(roundLine([[(X.box[0][0] + X.box[3][0]) / 2, X.box[0][1]], ...X.box, [(X.box[0][0] + X.box[3][0]) / 2, X.box[0][1]]], .03, .012), s, true)]], belt: s.glass ? b.cab.belt((X.box[0][0] + X.box[3][0]) / 2) : 1.2, top: X.box[0], end: X.box[3] };
  const dlo = s.glass && glassRegions(b, s).find(r => r.name === 'dlo'), m = X.m ?? .003, yTop = (s.dims.height ?? 1.3) + (s.reach ? 1.2 : .1), sd = (z, y) => { const p = side(z, y); return p ? dlo.sd(p[0], y, z) - m : .3; };
  if (X.canopy) { const [z0, z1] = X.z, W = contour((z, y) => Math.max(Math.min(sd(z, y), Math.max(b.cab.belt(z) - .010 - y, y - b.cab.belt(z) - .07)), z0 - z, z - z1), z0 - .05, z1 + .05, .45, yTop, .010).sort((a, b) => b.length - a.length)[0], C = W.reduce((a, p) => [a[0] + p[0] / W.length, a[1] + p[1] / W.length], [0, 0]); return { id, s, b, H, X, side, pieces: [[0, W]], top: [z1, C[1]], end: [z0, C[1]], belt: Math.min(...W.map(p => p[1])), dlo }; }
  let F = X.front, R = X.rear; if (!F) { const i = src.indexOf('doors: ['); const L = listAt(src, i + 7);[F, R] = L; if (X.arch) { F = F.slice().reverse(); R = R.slice().reverse(); } }
  let lf = roundLine(F, rnd, .012), lr = roundLine(R, rnd, .012); // both from the bottom up
  const top = lf[lf.length - 1], end = lr[lr.length - 1], base = lr; // front line top, rear line top
  if (X.open) { const e = L => { const a = L[L.length - 4], c = L[L.length - 1]; L.push([c[0] + (c[0] - a[0]) / (c[1] - a[1]) * (X.open - c[1]), X.open]); }; e(lf); e(lr); }
  const lowLoop = offArch([...lf.slice().reverse(), ...base], s); if (X.open) return { id, s, b, H, X, side, pieces: [[0, lowLoop]], top, end, belt: end[1] };
  // the window: its border region, met by the rear edge carried on upwards
  const belt = z => b.cab.belt(z), pil = (s.glass.pillars || []).map(p => ({ k: 0, ...p })).filter(p => Math.abs(p.z - end[0]) < .12)[0], zr = y => pil && X.up === undefined ? lerp(end[0], pil.z + pil.k * (y - belt(pil.z)), smooth(end[1], end[1] + .14, y)) : end[0] + (X.up ?? 0) * (y - end[1]);
  const loops = contour(sd, end[0] - .5, top[0] + .45, Math.min(top[1], end[1]) - .06, yTop, .012).sort((a, b) => b.length - a.length), W = loops[0]; if (!W) throw new Error(id + ': no window');
  // walk the border from where it meets the rear edge at the top, forward and down to the sill in front
  const side_ = p => p[0] - zr(p[1]); let cross = null; for (let i = 0; i < W.length; i++) { const a = W[i], c = W[(i + 1) % W.length]; if (side_(a) * side_(c) <= 0 && (!cross || a[1] > cross.p[1])) { const t = side_(a) / (side_(a) - side_(c) || 1e-9); cross = { i, p: [lerp(a[0], c[0], t), lerp(a[1], c[1], t)] }; } }
  let start = cross?.p, si = cross?.i; if (!cross || cross.p[1] < end[1] + .12) { si = W.reduce((k, p, i) => p[1] - (p[0] - end[0]) * .9 > W[k][1] - (W[k][0] - end[0]) * .9 ? i : k, 0); start = W[si]; } // the whole window lies in the door
  const n = W.length, fwd = [1, -1].map(d => { const o = []; for (let k = 1; k < n; k++) { const p = W[(si + d * k + n * 2) % n]; if (X.fz && p[0] > X.fz) { const q = o[o.length - 1]; o.push([X.fz, q[1]], [X.fz, belt(X.fz) + .03]); break; } o.push(p); if (side_(p) < -.004 && cross) return null; if (o.length > 3 && p[1] < Math.max(belt(p[0]) + (s.glass.lift ?? .018) + .02, top[1] - .01) && p[0] > (end[0] + top[0]) / 2) break; } const far = o.reduce((k, p, i) => p[0] > o[k][0] ? i : k, 0); return o.slice(0, Math.max(far + 1, 2)); }).filter(Boolean).sort((a, b) => Math.max(...b.map(p => p[0])) - Math.max(...a.map(p => p[0])))[0];
  let up = [start, ...fwd]; const foot = up[up.length - 1]; // foot: the lower front corner of the window
  const rearUp = []; for (let i = 1, k = Math.max(2, Math.ceil((start[1] - end[1]) / .02)); i < k; i++) { const y = lerp(end[1], start[1], i / k); rearUp.push([cross ? zr(y) : lerp(end[0], start[0], smooth(0, .25, i / k)), y]); }
  return { id, s, b, H, X, side, pieces: [[0, lowLoop], [1, [end, ...rearUp, start]], [2, [...up, top]]], top, end, foot, start, belt: end[1], dlo, pil };
}
