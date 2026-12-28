// Turns a car description into an implicit solid: a lower body (top/side/front/rear/bottom surfaces
// blended with controllable radii), a separate cabin volume, fender flares, wheel wells and custom cuts.
import { curve, smax, smin, clamp, smooth } from './math.mjs';

const C = (v, d, s) => curve(v ?? d, s);
export function makeBody(s) {
  const top = C(s.top, 0.8, s.topSoft ?? 0.07), plan = C(s.plan, 0.9, s.planSoft ?? 0.09), crown = C(s.crown, 0.03), waist = C(s.waist, 0.5), sill = C(s.sill, 0.14, 0.03);
  const tuckHi = C(s.tuckHi, 0.06), tuckLo = C(s.tuckLo, 0.05), pHi = s.pHi ?? 2.2, pLo = s.pLo ?? 2;
  const nose = C(s.nose, 2, s.noseSoft ?? 0.022), tail = C(s.tail, -2, s.tailSoft ?? 0.02);
  const nSw = C(s.noseSweep, 0.35, 0.05), tSw = C(s.tailSweep, 0.18, 0.05), nP = s.nosePow ?? 2.6, tP = s.tailPow ?? 3;
  const kT = C(s.kTop, 0.1, 0.08), kN = s.kNose ?? 0.12, kR = s.kTail ?? 0.08, kB = s.kBot ?? 0.05;
  const humps = s.humps || [], arches = s.arches, creases = (s.creases || []).map(c => ({ ...c, y: curve(c.pts, c.soft ?? 0.05), z0: c.z0 ?? c.pts[0][0], z1: c.z1 ?? c.pts[c.pts.length - 1][0], fade: c.fade ?? 0.18 }));
  const c = s.cab, hw = s.halfWidth ?? 0.95;
  // ridge along a curve: rises to `amp` on the line, decays over a (one side) and b (other side)
  const diff = s.diffuser && { x: 0.62, ...s.diffuser };
  // rear corners are cut up behind the wheels, so the tyres show from the chase camera
  const ra = arches.filter(a => !a.none).sort((a, b) => a.z - b.z)[0], cy = s.cornerY ?? 0.32, cx = s.dims.trackR / 2 - s.dims.tyreWR / 2 - 0.015, corner = z => ra && cy ? smooth(ra.z - ra.R * 0.45, ra.z - ra.R * 0.92, z) : 0, cornerX = ax => smooth(cx - 0.055, cx + 0.03, ax);
  const ridge = (L, split) => (L || []).map(r => { const g = curve(r.pts, r.soft ?? 0.05), a0 = r.pts[0][0], a1 = r.pts[r.pts.length - 1][0], fd = r.fade ?? 0.15, f0 = r.fade0 ?? fd, f1 = r.fade1 ?? fd;
    const at = t => { if (t < a0 - 0.01 || t > a1 + 0.01) return null; return [g(t), r.amp * (f0 ? smooth(a0, a0 + f0, t) : 1) * (f1 ? 1 - smooth(a1 - f1, a1, t) : 1)]; }; if (split) return { at, v: (A, v) => { const e = v - A[0]; return A[1] * (e > 0 ? Math.exp(-e / r.a) : Math.exp(e / r.b)); } }; return (t, v) => { if (t < a0 - 0.01 || t > a1 + 0.01) return 0; const e = v - g(t), k = (f0 ? smooth(a0, a0 + f0, t) : 1) * (f1 ? 1 - smooth(a1 - f1, a1, t) : 1); return r.amp * k * (e > 0 ? Math.exp(-e / r.a) : Math.exp(e / r.b)); }; });
  const topR = ridge(s.topLines, true), noseR = ridge(s.noseLines), tailR = ridge(s.tailLines);
  // everything that depends only on z is cached: the polygoniser revisits the same slices constantly
  const slots = new Array(8192), key = new Float64Array(8192).fill(NaN), fbuf = new Float64Array(1), ibuf = new Int32Array(fbuf.buffer);
  const Zs = z => {
    fbuf[0] = z; const h = (Math.imul(ibuf[0], 0x9E3779B1) ^ Math.imul(ibuf[1], 0x85EBCA6B)) >>> 19; if (key[h] === z) return slots[h];
    const S = { z, top: top(z), plan: plan(z), crown: crown(z), waist: waist(z), sill: sill(z), hi: tuckHi(z), lo: tuckLo(z), kT: kT(z), hz: humps.map(h => { const a = (z - h.z) / (z > h.z ? h.lf ?? h.lz : h.lz); return h.h * Math.exp(h.pz ? -Math.pow(Math.abs(a), h.pz) : -a * a); }), tr: topR.map(r => r.at(z)), cr: creases.map(k => z < k.z0 - 0.02 || z > k.z1 + 0.02 ? null : [k.y(z), k.amp * (k.fade0 === 0 ? 1 : smooth(k.z0, k.z0 + k.fade, z)) * (k.fade1 === 0 ? 1 : 1 - smooth(k.z1 - k.fade, k.z1, z))]) };
    S.ramp = diff ? diff.h * smooth(diff.z0, diff.z1, z) : 0; S.up = Math.max(0, cy - S.sill) * corner(z); S.yHi = topS(S.plan * 0.93, S); key[h] = z; slots[h] = S; return S;
  };
  const topS = (ax, S) => {
    const u = ax / S.plan; let y = S.top - S.crown * u * u;
    for (let i = 0; i < humps.length; i++) { const v = S.hz[i]; if (v < 1e-5) continue; const h = humps[i], b = (ax - h.x) / (ax > h.x ? h.lo ?? h.lx : h.lx); y += v * Math.exp(h.p ? -Math.pow(Math.abs(b), h.p) : -b * b); }
    for (let i = 0; i < topR.length; i++) if (S.tr[i]) y += topR[i].v(S.tr[i], ax);
    if (s.topAdd) y += s.topAdd(ax, S.z); return y;
  };
  const topY = (ax, z) => topS(ax, Zs(z));
  const sideS = (y, S) => {
    const yw = S.waist, z = S.z; let X = S.plan;
    if (y > yw) X -= S.hi * Math.pow(Math.min((y - yw) / Math.max(S.yHi - yw, 0.05), 2), pHi); else X -= S.lo * Math.pow(Math.min((yw - y) / Math.max(yw - S.sill, 0.05), 2), pLo);
    for (const a of arches) {
      if (a.none || !(a.flare || a.lip)) continue; const d = Math.hypot(z - a.z, y - a.y) - a.R; if (d > 0.6) continue;
      if (a.flare) { const dd = Math.max(d, 0) / (a.w ?? 0.13); X += a.flare * Math.exp(-dd * dd) * (a.hi ? 1 - smooth(a.hi[0], a.hi[1], y) : 1); }
      if (a.lip) X += a.lip * (1 - smooth(a.lipW - 0.007, a.lipW + 0.007, d)) * (1 - smooth(a.y + a.R + a.lipW, a.y + a.R + a.lipW + 0.03, y));
    }
    for (let i = 0; i < creases.length; i++) { const c = S.cr[i]; if (!c) continue; const e = y - c[0], k = creases[i]; X += c[1] * (e > 0 ? Math.exp(-e / k.up) : Math.exp(e / k.dn)); }
    if (s.sideAdd) X += s.sideAdd(y, z); return X;
  };
  const sideX = (y, z) => sideS(y, Zs(z));
  const E = 0.004;
  const lowerParts = (x, y, z) => {
    const ax = Math.abs(x), S = Zs(z), S1 = Zs(z + E), t = topS(ax, S), tz = (topS(ax, S1) - t) / E, tx = (topS(ax + E, S) - t) / E;
    const X = sideS(y, S), xz = (sideS(y, S1) - X) / E, xy = (sideS(y + E, S) - X) / E;
    const u = ax / hw, nsw = nSw(y), tsw = tSw(y), un = Math.pow(u, nP - 1), ut = Math.pow(u, tP - 1); let zf = nose(y) - nsw * un * u, zr = tail(y) + tsw * ut * u;
    if (s.noseAdd) zf += s.noseAdd(ax, y); for (const r of noseR) zf += r(ax, y); if (s.tailAdd) zr += s.tailAdd(ax, y); for (const r of tailR) zr -= r(ax, y);
    const fs = nsw * nP * un / hw, rs = tsw * tP * ut / hw; let bot = S.sill - y;
    if (S.ramp > 0 || S.up > 0) { const k = S.ramp > 0 ? 1 - smooth(diff.x - 0.035, diff.x + 0.035, ax) : 0, q = cornerX(ax), a = S.ramp * k, b = S.up * q, g = a > b ? (S1.ramp - S.ramp) / E * k : (S1.up - S.up) / E * q; bot = (S.sill + Math.max(a, b) - y) / Math.sqrt(1 + g * g); }
    return { top: (y - t) / Math.sqrt(1 + tz * tz + tx * tx), side: (ax - X) / Math.sqrt(1 + xz * xz + xy * xy), front: (z - zf) / Math.sqrt(1 + fs * fs + nose.d(y) ** 2), rear: (zr - z) / Math.sqrt(1 + rs * rs + tail.d(y) ** 2), bot, k: S.kT };
  };
  const lower = (x, y, z) => {
    const p = lowerParts(x, y, z); let f = smax(p.top, p.side, p.k); f = smax(f, p.front, kN); f = smax(f, p.rear, kR); return smax(f, p.bot, kB);
  };
  let cabin = () => 9, cab = null;
  if (c) {
    const w = C(c.w, 0.7, 0.09), belt = C(c.belt, 0.85), tum = C(c.tumble, 0.45, 0.1), roof = C(c.roof, 1.2, c.roofSoft ?? 0.09), bow = c.bow ?? 0.012, H = c.crown ?? 0.03;
    const cz0 = c.z0 ?? (c.bl ? Math.max(c.bl[0][0] - 0.2, tail(c.bl[0][1] - 0.1) + 0.11) : -9), cz1 = c.z1 ?? c.ws[0][0] + 0.2;
    const line = ([a, b], out) => { const dz = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dz, dy); let nz = dy / l, ny = -dz / l; if (Math.sign(nz) !== out) { nz = -nz; ny = -ny; } return { a, dz: dz / l, dy: dy / l, l, nz, ny }; };
    const ws = line(c.ws, 1), bl = c.bl && line(c.bl, -1), sF = c.sweepF ?? 0.16, sR = c.sweepR ?? 0.1, pF = c.powF ?? 2, kF = c.kF ?? 0.12, kBk = c.kR ?? 0.14, kS = c.kS ?? 0.09, bF = c.bowF ?? 0.02, bR = c.bowR ?? 0.02;
    const X = (y, z) => { const h = y - belt(z); return w(z) - tum(z) * h - bow * 4 * h * h / 0.16 + (c.sideAdd ? c.sideAdd(y, z) : 0); };
    const wsT = (ax, y, z) => { const zz = z + sF * Math.pow(ax / 0.7, pF); return ((zz - ws.a[0]) * ws.dz + (y - ws.a[1]) * ws.dy) / ws.l; };
    const blT = (ax, y, z) => { const zz = z - sR * Math.pow(ax / 0.7, 2); return ((zz - bl.a[0]) * bl.dz + (y - bl.a[1]) * bl.dy) / bl.l; };
    const parts = (x, y, z) => {
      const ax = Math.abs(x), cz = (w(z + E) - w(z - E)) / (2 * E), cy = tum(z) + bow * 8 * (y - belt(z)) / 0.16, side = (ax - X(y, z)) / Math.sqrt(1 + cy * cy + cz * cz);
      const u = ax / 0.6, ry = roof(z) - H * u * u + (c.roofAdd ? c.roofAdd(ax, z) : 0), rf = (y - ry) / Math.sqrt(1 + roof.d(z) ** 2 + (2 * H * u / 0.6) ** 2);
      const t = clamp(wsT(ax, y, z), -0.5, 1.5), zz = z + sF * Math.pow(ax / 0.7, pF), front = ((zz - ws.a[0]) * ws.nz + (y - ws.a[1]) * ws.ny - bF * 4 * t * (1 - t)) / Math.sqrt(1 + (ws.nz * sF * pF * Math.pow(ax / 0.7, pF - 1) / 0.7) ** 2);
      let back = -9; if (bl) { const q = clamp(blT(ax, y, z), -0.5, 1.5), zb = z - sR * (ax / 0.7) ** 2; back = ((zb - bl.a[0]) * bl.nz + (y - bl.a[1]) * bl.ny - bR * 4 * q * (1 - q)) / Math.sqrt(1 + (bl.nz * sR * 2 * ax / 0.49) ** 2); }
      return { side, roof: rf, front, back };
    };
    cabin = (x, y, z) => { const p = parts(x, y, z); let f = smax(p.roof, p.front, kF); f = smax(f, p.back, kBk); f = smax(f, p.side, kS); return Math.max(f, (c.floor ?? 0.5) - y, cz0 - z, z - cz1); };
    cab = { w, belt, X, parts, wsT, blT, ws, bl, roof };
  }
  const wells = (x, y, z) => {
    const ax = Math.abs(x); let f = 9;
    for (const a of arches) { if (a.none) continue; const r = Math.hypot(z - a.z, y - a.y) - a.R; f = Math.min(f, Math.max(a.square ? Math.max(smax(Math.abs(z - a.z) - a.R, y - a.y - a.R * (a.squash ?? 0.92), a.square)) : r, a.xin - ax)); }
    return f;
  };
  const kJ = c?.kJ ?? 0.012;
  const solid = (x, y, z) => { let f = smin(lower(x, y, z), cabin(x, y, z), kJ); if (s.add) f = Math.min(f, s.add(x, y, z)); return f; };
  const f = (x, y, z) => { let v = Math.max(solid(x, y, z), -wells(x, y, z)); if (s.cut) v = Math.max(v, -s.cut(Math.abs(x), y, z)); return v; };
  const tag = (x, y, z, ny = 0) => {
    const L = lower(x, y, z), K = cabin(x, y, z), W = -wells(x, y, z), u = Math.min(L, K);
    if (W > u + 0.0004 && W > -0.004) return 'well';
    if (s.cut && -s.cut(Math.abs(x), y, z) > u + 0.0004) return 'cut';
    if (s.add && s.add(x, y, z) < u - 0.0004) return 'add';
    if (K < L) return 'cab';
    const p = lowerParts(x, y, z); if (p.bot > -0.02 && ny < -0.45) return 'under';
    let best = 'top', bv = p.top; for (const k of ['side', 'front', 'rear']) if (p[k] > bv) { bv = p[k]; best = k; }
    return best;
  };
  const botY = (ax, z) => { const S = Zs(z); const x = Math.abs(ax); return S.sill + Math.max(S.ramp ? S.ramp * (1 - smooth(diff.x - 0.035, diff.x + 0.035, x)) : 0, S.up ? S.up * cornerX(x) : 0); };
  if (s.reach) for (const g of [f, solid, lower, cabin]) g.reach = s.reach;
  return { botY, f, solid, lower, cabin, lowerParts, wells, tag, cab, topY, sideX, top, plan, sill, nose, tail, waist, spec: s };
}
