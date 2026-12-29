// Spec -> finished car pack.
import { makeBody } from './body.mjs';
import { polygonize } from './polygonize.mjs';
import { Cutter } from './regions.mjs';
import { Geo, V, lathe, metricUV } from './geo.mjs';
import { smax, smooth, clamp } from './math.mjs';
import * as K from './kit.mjs';
import { simplify, compact, filter, Occluder, quant, SCALE, ready } from './finish.mjs';
import { writePack } from '../../lib/pack.mjs';
const { S } = K;

// ---- region helpers handed to the specs -------------------------------------------------------
export function helpers(b) {
  const ax0 = b.spec.dims.wheelbase / 2 + 0.02;
  const box = sh => p => 0, uvIn = (sh, U) => { const [x0, y0, x1, y1] = sh.box; return p => { const [u, v] = U(p); return [clamp((u - x0) / (x1 - x0), 0, 1), clamp((v - y0) / (y1 - y0), 0, 1)]; }; };
  const mk = (sd, U, where) => (name, sh, mat, o = {}) => ({ name, mat, sd: (x, y, z) => sh.sd(...U([x, y, z])), where: i => where(i, o) && (!o.on || o.on(i)), uv: [S.head, S.tail, S.ind, S.rev, S.plate].includes(mat) ? uvIn(sh, U) : undefined, thin: sh.thin, box: sh.box, U, ...o });
  const push = (dir, d) => (p, n) => { const D = typeof d === 'function' ? d(p) : d; return p.map((x, i) => x + dir[i] * D); };
  return {
    b, S, K, glassSD: glassSD(b, b.spec),
    front: mk(null, p => [p[0], p[1]], (i, o) => i.n[2] > (o.min ?? 0.12) && i.c[2] > ax0 && i.tag !== 'well'), rear: mk(null, p => [p[0], p[1]], (i, o) => i.n[2] < -(o.min ?? 0.12) && i.c[2] < -ax0 && i.tag !== 'well'),
    side: mk(null, p => [p[2], p[1]], (i, o) => i.n[0] > (o.min ?? 0.25) && i.tag !== 'well'), top: mk(null, p => [p[0], p[2]], (i, o) => i.n[1] > (o.min ?? 0.2) && i.tag !== 'well' && i.c[1] > 0.3),
    back: d => ({ move: push([0, 0, 1], d), geom: true }), into: d => ({ move: push([0, 0, -1], d), geom: true }), inward: d => ({ move: push([-1, 0, 0], d), geom: true }), down: d => ({ move: push([0, -1, 0], d), geom: true }),
  };
}
/** Positive outside every window opening; used to trim the inner skin cleanly. */
function glassSD(b, s) { const R = glassRegions(b, s).filter(r => ['sideglass', 'windshield', 'backlight', 'dlo', 'wsb', 'blb'].includes(r.name)); const d = R.filter(r => ['dlo', 'wsb', 'blb'].includes(r.name)); return d.length ? (x, y, z) => Math.min(...d.map(r => r.sd(x, y, z))) : null; }
/** Glass set derived from the cabin volume. */
export function glassRegions(b, s) {
  const c = b.cab, g = s.glass || {}; if (!c || g.none) return [];
  const out = [], bw = g.border ?? 0.016, r = g.r ?? 0.05, isCab = i => i.tag === 'cab' || i.lab === 'dlo' || i.lab === 'wsb' || i.lab === 'blb' || i.tag === 'top';
  const mR = g.mRoof ?? 0.05, mF = g.mFront ?? 0.045, mB = g.mBack ?? 0.06, lift = g.lift ?? 0.018;
  const base = (x, y, z) => { const p = c.parts(x, y, z); let v = smax(p.roof + mR, p.front + mF, r * 1.6); v = smax(v, p.back + mB, r * 2.2); if (g.zMin !== undefined) v = smax(v, (g.zMin - (y - c.belt(z)) * (g.zMinSlope ?? 0)) - z, r * 1.2); if (g.zMax !== undefined) v = smax(v, z - g.zMax - (y - c.belt(z)) * (g.zMaxSlope ?? 0), r); return smax(v, c.belt(z) + lift - y, g.rb ?? 0.03); };
  const side = i => i.tag === 'cab' && i.n[0] > 0.3 && Math.abs(i.n[0]) > Math.abs(i.n[2]) * 0.8;
  if (!g.noSide) {
    out.push({ name: 'dlo', mat: g.sideTrim ?? S.carbon, sd: base, where: side, inset: 0.0025 });
    const pil = (g.pillars || []).map(p => ({ w: 0.022, k: 0, ...p }));
    out.push({ name: 'sideglass', mat: S.glass, sd: (x, y, z) => { let v = base(x, y, z) + bw; for (const p of pil) v = Math.max(v, p.w - Math.abs(z - p.z - p.k * (y - c.belt(z)))); return v; }, where: i => i.lab === 'dlo', inset: 0.0055, wallMat: S.trim });
  }
  const mA = g.mA ?? 0.055, wt = [0.05, 0.965, ...[]], W = g.ws ?? [0.055, 0.955], Bk = g.bl ?? [0.07, 0.94], len = c.ws.l;
  const wsd = (x, y, z) => { const p = c.parts(x, y, z), t = c.wsT(Math.abs(x), y, z); return Math.max(smax(smax(p.side + mA, (W[0] - t) * len, 0.05), (t - W[1]) * len, 0.05), (g.wsBack ?? -99) - z); }; // wsBack: an upright screen would otherwise cut the wall behind it too
  if (!g.noFront) { out.push({ name: 'wsb', mat: S.carbon, sd: wsd, where: i => i.tag === 'cab' && i.n[2] > 0.12, inset: 0.002 }); out.push({ name: 'windshield', mat: S.glass, sd: (x, y, z) => wsd(x, y, z) + bw, where: i => i.lab === 'wsb', inset: 0.0045 }); }
  if (c.bl && !g.noRear) { const bl = c.bl.l, mC = g.mC ?? 0.07, bsd = (x, y, z) => { const p = c.parts(x, y, z), t = c.blT(Math.abs(x), y, z); return smax(smax(p.side + mC, (Bk[0] - t) * bl, 0.06), (t - Bk[1]) * bl, 0.06); };
    out.push({ name: 'blb', mat: S.carbon, sd: bsd, where: i => i.tag === 'cab' && i.n[2] < (g.blN ?? -0.10), inset: 0.002 }); if (!g.rearOpaque) out.push({ name: 'backlight', mat: S.glass, sd: (x, y, z) => bsd(x, y, z) + bw, where: i => i.lab === 'blb', inset: 0.0045 }); }
  return out;
}
const isGlass = m => m === S.glass;
const HERO = new Set([S.paint, S.paint2, S.glass, S.chrome, S.head, S.tail, S.ind, S.rev, S.plate]);
/** Distant level: keep material borders intact, trading shape accuracy for count. */
function coarse(g, target) { for (let i = 0; i < g.nv; i++) if (g.mat[i] === S.glass) g.mat[i] = S.carbon; const LAMP = new Set([S.tail, S.head]); let r = simplify(g, target, 0.012, 0.03);
  const lockFor = m => { const k = i => [0, 1, 2].map(a => Math.round(m.pos[i * 3 + a] * 1e4)).join(), at = new Set(), l = new Uint8Array(m.nv); for (let i = 0; i < m.nv; i++) if (LAMP.has(m.mat[i])) at.add(k(i)); for (let i = 0; i < m.nv; i++) if (at.has(k(i))) l[i] = 1; return l; };
  for (const e of [0.02, 0.03, 0.045, 0.06]) { if (r.nt <= target) break; r = simplify(r, target, e, 0.02, false, lockFor(r)); } if (r.nt > 740) { let t = 700; while (r.nt > 740 && t > 300) { r = simplify(r, t, 0.12, 0.01, true, lockFor(r)); t -= 100; } } return r; }
/** Second pass: let hidden or dark surfaces lose detail while painted panels and lamps stay locked. */
function relax(g, target) { const at = new Map(), k = i => `${Math.round(g.pos[i * 3] * 1e4)},${Math.round(g.pos[i * 3 + 1] * 1e4)},${Math.round(g.pos[i * 3 + 2] * 1e4)}`, lock = new Uint8Array(g.nv); for (let i = 0; i < g.nv; i++) if (HERO.has(g.mat[i])) at.set(k(i), 1); for (let i = 0; i < g.nv; i++) if (at.has(k(i))) lock[i] = 1; return simplify(simplify(g, target * 0.6, 0.004, 0.08, false, lock), 1, 0.0005, 0.42); }

/** right: this is the skin of the right-hand side of a vehicle whose sides differ (spec.sides); the specs read it as H.right. flush: the middle level of such a vehicle, with doors, rails and lamps drawn on the skin instead of set into it (a region marked `keep` stays deep). `flush1` asks for the same on a vehicle with equal sides; specs read it as H.flush. */
function shell(b, s, h, detail, right = false, mesh = null, flush = false) {
  const x1 = s.box ?? [0, 0.02, -2.75, 1.12, (s.dims.height ?? 1.3) + 0.12, 2.75], m = mesh ?? polygonize(b.f, x1, h), C = new Cutter(b, m), H = { ...helpers(b), right, flush };
  C.tagAll(); C.mark('well', i => i.tag === 'well', { mat: S.under, geom: false }); C.cut({ name: 'under', mat: s.diffuser ? p => p[2] < s.diffuser.z0 + 0.02 ? S.carbon : S.under : S.under, sd: (x, y, z) => y - b.botY(x, z) - (s.floorEdge ?? 0.012), where: i => i.tag !== 'well' && i.tag !== 'cab' && i.c[1] < b.botY(i.c[0], i.c[2]) + 0.07 }); if (s.cut) C.mark('cut', i => i.tag === 'cut', { mat: s.cutMat ?? S.inner });
  let list = [...glassRegions(b, s), ...(s.regions ? s.regions(H) : [])].filter(Boolean);
  if (!detail) {
    const area = r => r.box ? (r.box[2] - r.box[0]) * (r.box[3] - r.box[1]) : 9, inside = (a, o) => a.box && o.box && a.box[0] > o.box[0] - 0.01 && a.box[1] > o.box[1] - 0.01 && a.box[2] < o.box[2] + 0.01 && a.box[3] < o.box[3] + 0.01;
    for (const r of list) if (r.mat === S.tail || r.mat === S.head) { const par = list.filter(o => o !== r && inside(r, o) && [S.carbon, S.trim, S.mesh].includes(o.mat) && area(o) < 0.6).sort((a, b) => area(a) - area(b))[0]; if (par && !par.far) { par.far = r.mat; par.lampParent = true; } }
    list = list.filter(r => ['dlo', 'wsb', 'blb'].includes(r.name) || !r.box && !['sideglass', 'windshield', 'backlight'].includes(r.name) || r.lampParent || area(r) > 0.02 && ![S.tail, S.head, S.ind, S.rev].includes(r.mat) || [S.tail, S.head].includes(r.mat) && area(r) > 0.012);
    list = list.map(r => ({ ...r, mat: r.far ?? r.mat, inset: 0, move: undefined, geom: false, thin: 0 }));
  }
  if (flush) list = list.map(r => r.keep ? r : { ...r, inset: 0, move: undefined, geom: false });
  for (const r of list) C.cut(r.hole ? { ...r, mat: HOLE } : r);
  return C.build();
}
/** A region marked `hole` leaves a real opening in the skin, for the spec to line by hand. */
const HOLE = 250, toGeo = o => { const g = new Geo().raw(o); return g.mat.includes(HOLE) ? filter(g, m => m !== HOLE) : g; };
const wheelBlock = s => { const g = new Geo(), d = s.dims; for (const [z, R, w, tr] of [[d.wheelbase / 2, d.wheelRF, d.tyreWF, d.trackF], [-d.wheelbase / 2, d.wheelRR, d.tyreWR, d.trackR]]) for (const sx of [1, -1]) { const x = sx * tr / 2; g.prim(lathe([[0.001, -w / 2], [R, -w / 2], [R, w / 2], [0.001, w / 2]], [x, R, z], [1, 0, 0], 20), S.tyre); } return g; };

export async function buildCar(s, outFile, { log = console.log, fast = !!process.env.FAST } = {}) {
  await ready(); const t0 = Date.now(), b = makeBody(s), H = helpers(b), d = s.dims;
  // arches must stay under the fender skin, or the opening tears through the top
  for (const [i, a] of s.arches.entries()) { if (a.none || s.noArchCheck) continue; let worst = -9, at = ''; for (let k = 10; k <= 170; k += 5) { const t = k * Math.PI / 180, y = a.y + a.R * Math.sin(t), z = a.z + a.R * Math.cos(t), X = b.sideX(y, z); for (let x = a.xin; x < X - 0.03; x += 0.02) { const v = b.lower(x, y, z); if (v > worst) { worst = v; at = `x ${x.toFixed(2)} y ${y.toFixed(2)} z ${z.toFixed(2)}`; } } } if (worst > -0.012) log(`  ! ${s.id} arch ${i ? 'rear' : 'front'} clearance ${(-worst * 1000).toFixed(0)} mm at ${at}`); }
  const extraFor = q => { const half = new Geo(), extra = new Geo(); if (s.details) s.details(H, half, extra, q); return { half, extra }; };
  // LOD0
  // the skin: one half that is mirrored later or, for a bus with doors on one side only, a left and a right one that both go into `extra`
  const skins = (h, flush) => { if (!s.sides) return [toGeo(shell(b, s, h, true, false, null, flush && s.flush1))]; const M = polygonize(b.f, s.box, h); return [false, true].map(r => toGeo(shell(b, s, h, true, r, { pos: M.pos.slice(), tri: M.tri }, flush))); }, dress = ([L, R], half, extra) => { if (!R) return new Geo().merge(L).merge(half); extra.merge(L).merge(R.mirrored()); return half; };
  const raw0 = skins(s.cell ?? 0.0125), full = raw0.map(g => relax(simplify(g, (s.budget ?? 13000), s.err ?? 0.0008, 0.36), s.budget ?? 13000));
  const D0 = extraFor(2), D1 = extraFor(1);
  const half0 = dress(full, D0.half, D0.extra), wb = s.noWheelAO ? new Geo() : wheelBlock(s);
  const solidOf = g => filter(g, m => !isGlass(m)), occ = fast ? { bake(g) { for (let i = 0; i < g.nv; i++) if (g.ao[i] < 0) g.ao[i] = Math.min(1, 0.55 + 0.45 * Math.max(0, g.nor[i * 3 + 1] + 0.3)) * (g.mat[i] === S.under ? 0.3 : 1); } } : new Occluder([solidOf(half0), solidOf(half0.mirrored()), solidOf(D0.extra), wb]);
  // LOD1 and LOD2
  const raw1 = fast && !s.sides && !s.flush1 ? raw0 : skins(s.cell1 ?? 0.026, true), slim = g => s.slim === 1 ? g : simplify(g, Math.max(60, g.nt * (s.slim ?? 0.42)), 0.007, 0.05, true), thin1 = raw1.map(g => relax(simplify(g, s.budget1 ?? 2200, 0.004, 0.16), s.budget1 ?? 2200)); D1.extra = slim(D1.extra); const half1 = dress(thin1, slim(D1.half), D1.extra);
  { let guard = 0, T = () => half1.nt * 2 + D1.extra.nt; while (T() > 8900 && guard++ < 5) { const k = 8600 / T(), r = simplify(half1, half1.nt * k, 0.006 * (guard + 1), 0.06, true); for (const p of ['pos', 'nor', 'uv', 'mat', 'ao', 'tri']) half1[p] = r[p]; D1.extra = simplify(D1.extra, D1.extra.nt * k, 0.012, 0.03, true); } }
  const half2 = s.far ? new Geo() : coarse(toGeo(shell(b, s, 0.05, false)), s.budget2 ?? 640), ex2 = new Geo(); if (s.lod2) s.lod2(H, half2, ex2); // far: lod2 draws the whole vehicle by hand
  occ.bake(half0); occ.bake(D0.extra); if (s.aoMin) for (const g of [half0, D0.extra]) for (let i = 0; i < g.nv; i++) g.ao[i] = Math.max(g.ao[i], s.aoMin(g.pos[i * 3], g.pos[i * 3 + 1], g.pos[i * 3 + 2], g.mat[i])); /* keeps a dark opening from shading the big flat panel round it */ for (const g of [half1, half2]) copyAO(half0, g, s.flush1); copyAO(D0.extra, D1.extra, s.sides); if (ex2.nv) copyAO(D0.extra.nv ? D0.extra : half0, ex2);
  // add-on parts
  const parts = {}, pmeta = {}; for (const [kind, set] of Object.entries(s.parts || {})) for (const [name, fn] of Object.entries(set)) { const half = new Geo(), extra = new Geo(); fn(H, half, extra, 2); const o2 = fast ? occ : new Occluder([solidOf(half0), solidOf(half0.mirrored()), half, half.mirrored(), extra]); o2.bake(half); o2.bake(extra); parts[`${kind}:${name}`] = { half, extra }; }
  // split opaque / glass and write
  const arrays = {}, index = {}; let tris = {};
  const put = (key, half, extra) => { for (const [sfx, g] of [['h', half], ['x', extra]]) { if (!g || !g.nt) continue; const q = quant(g, s.scale), k = `${key}.${sfx}`; arrays[`${k}.p`] = { data: q.P, stride: 3 }; arrays[`${k}.n`] = { data: q.N, stride: 3 }; arrays[`${k}.u`] = { data: q.U, stride: 2 }; arrays[`${k}.m`] = q.M; arrays[`${k}.a`] = q.A; arrays[`${k}.i`] = { data: q.I, stride: 3 }; tris[key] = (tris[key] || 0) + g.nt * (sfx === 'h' ? 2 : 1); } index[key] = 1; };
  const split = (key, half, extra) => { put(`body${key}`, filter(half, m => !isGlass(m)), filter(extra, m => !isGlass(m))); if (key < 2) put(`glass${key}`, filter(half, isGlass), filter(extra, isGlass)); };
  split(0, half0, D0.extra); split(1, half1, D1.extra); split(2, half2, ex2);
  for (const [k, v] of Object.entries(parts)) put(`part:${k}`, v.half, v.extra);
  const cz = s.cab ? s.cab.ws[0][0] + 0.16 : s.id === 'wren' ? 0.72 : 0.62, nz = [0.35, 0.45, 0.55, 0.7, 0.9, 1.0].map(y => b.nose(y)).reduce((a, c) => Math.max(a, c), 0), eye = D0.extra.eye || [0.35, d.height - 0.2, 0];
  const cams = { hood: [0, +(b.topY(0, cz) + 0.17).toFixed(3), +cz.toFixed(3)], bumper: [0, +Math.max(0.42, b.botY(0, nz - 0.2) + 0.22).toFixed(3), +(nz + 0.06).toFixed(3)], driver: eye };
  const meta = { id: s.id, scale: s.scale ?? SCALE, cams, uvMetric: 8, keys: Object.keys(index), tris, dims: d, ...(s.meta ? s.meta(H) : {}) };
  const bytes = writePack(outFile, arrays, meta); if (process.env.STATS) { const c = {}; for (const [n, g] of [['shell', full[0]], ['right', full[1] ?? new Geo()], ['half', D0.half], ['extra', D0.extra], ['skin1', thin1[0]], ['skin1r', thin1[1] ?? new Geo()], ['half1', half1], ['extra1', D1.extra]]) { c[n] = {}; for (let i = 0; i < g.tri.length; i += 3) c[n][g.mat[g.tri[i]]] = (c[n][g.mat[g.tri[i]]] || 0) + 1; } log(JSON.stringify(c)); }
  log(`${s.id}: ${(bytes / 1024) | 0} KB, body0 ${tris.body0} glass0 ${tris.glass0 || 0} body1 ${tris.body1} body2 ${tris.body2}, ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  return { bytes, tris, meta };
}
/** Nearest matching vertex supplies the occlusion for the coarser levels. calm: the lightest one of the same panel close by, so that a single covered vertex cannot darken a metre of flat side. */
function copyAO(src, dst, calm = false) {
  const c = 0.08, grid = new Map(), key = (x, y, z) => Math.floor(x / c) * 73856093 ^ Math.floor(y / c) * 19349663 ^ Math.floor(z / c) * 83492791;
  for (let i = 0; i < src.nv; i++) { const k = key(src.pos[i * 3], src.pos[i * 3 + 1], src.pos[i * 3 + 2]); let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(i); }
  for (let i = 0; i < dst.nv; i++) { if (dst.ao[i] >= 0 && dst.ao[i] < 1) continue; let best = 0.8, bd = 1e9, top = -1; const p = dst.pos.slice(i * 3, i * 3 + 3), n = dst.nor.slice(i * 3, i * 3 + 3);
    for (let a = -1; a < 2; a++) for (let e = -1; e < 2; e++) for (let f = -1; f < 2; f++) for (const j of grid.get(key(p[0] + a * c, p[1] + e * c, p[2] + f * c)) || []) { const q = (src.pos[j * 3] - p[0]) ** 2 + (src.pos[j * 3 + 1] - p[1]) ** 2 + (src.pos[j * 3 + 2] - p[2]) ** 2 + 0.01 * (1 - (src.nor[j * 3] * n[0] + src.nor[j * 3 + 1] * n[1] + src.nor[j * 3 + 2] * n[2])) + (src.mat[j] === dst.mat[i] ? 0 : 0.004); if (calm && q < 0.0045 && src.mat[j] === dst.mat[i] && src.ao[j] > top) top = src.ao[j]; if (q < bd) { bd = q; best = src.ao[j]; } }
    if (calm && top < 0) { let bq = 1e9; best = 0.85; for (let j = 0; j < src.nv; j++) if (src.mat[j] === dst.mat[i] && src.nor[j * 3] * n[0] + src.nor[j * 3 + 1] * n[1] + src.nor[j * 3 + 2] * n[2] > 0.7) { const q = (src.pos[j * 3] - p[0]) ** 2 + (src.pos[j * 3 + 1] - p[1]) ** 2 + (src.pos[j * 3 + 2] - p[2]) ** 2; if (q < bq) { bq = q; best = src.ao[j]; } } } dst.ao[i] = Math.max(best, top); }
}
