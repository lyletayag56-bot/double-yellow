import { curve, V, K, S, shape, strip, path, ellipse, track, cockpit, gtWing, deckLip, kitParts, smooth, shuts, badge, box4, bars, bumper, hoodScoop } from '../lib/common.mjs';
const wb = 2.38, F = wb / 2, R = 0.318;
const dims = { length: 4.10, width: 1.64, height: 1.205, wheelbase: wb, trackF: track(0.802, 0.185, 0.030), trackR: track(0.812, 0.195, 0.030), wheelRF: R, wheelRR: R, rimRF: 0.212, rimRR: 0.212, tyreWF: 0.185, tyreWR: 0.195, cgH: 0.45 };
// the wings run forward into round lamp housings: lift the nose skin to a disc around each lamp
const NOSE = [[0.20, 1.80], [0.30, 1.925], [0.42, 1.995], [0.53, 2.005], [0.63, 1.965], [0.76, 1.87], [0.9, 1.78]], nz = curve(NOSE, 0.022), nw = curve([[0.2, 0.34], [0.8, 0.38]], 0.05), LX = 0.588, LY = 0.588, LZ = 1.862, face = (x, y) => LZ - 0.20 * (x - LX) - 0.22 * (y - LY);
const lampSkin = (ax, y) => { const d = Math.hypot(ax - LX, y - LY); return d > 0.21 ? 0 : Math.max(0, face(ax, y) - (nz(y) - nw(y) * (ax / 0.80) ** 2.2)) * (1 - smooth(0.100, 0.205, d)); };
export default {
  id: 'stella', dims, halfWidth: 0.80, topSoft: 0.10,
  top: [[-2.2, 0.655], [-1.95, 0.735], [-1.6, 0.800], [-1.1, 0.835], [-0.5, 0.845], [0.1, 0.842], [0.55, 0.835], [1.0, 0.800], [1.4, 0.735], [1.75, 0.655], [2.05, 0.56]], crown: [[-2.0, 0.05], [-0.8, 0.03], [0.5, 0.02], [1.4, 0.01], [2.0, 0.05]],
  plan: [[-2.1, 0.600], [-1.75, 0.725], [-1.19, 0.806], [-0.65, 0.772], [0, 0.752], [0.6, 0.768], [1.19, 0.802], [1.65, 0.752], [2.05, 0.615]],
  waist: [[-1.9, 0.54], [-1.19, 0.56], [-0.3, 0.50], [0.7, 0.50], [1.8, 0.50]], sill: [[-2.0, 0.31], [-1.5, 0.235], [-0.8, 0.175], [1.1, 0.170], [1.8, 0.235], [2.0, 0.26]],
  tuckHi: [[-1.9, 0.08], [-1.19, 0.06], [-0.3, 0.09], [0.6, 0.085], [1.19, 0.06], [1.9, 0.08]], tuckLo: [[-1.9, 0.13], [-1.19, 0.07], [0, 0.105], [1.19, 0.07], [1.9, 0.12]], pLo: 1.8, kTop: [[-1.9, 0.24], [-1.1, 0.22], [0, 0.16], [0.9, 0.20], [1.8, 0.26]],
  nose: NOSE, noseAdd: lampSkin, noseSweep: [[0.2, 0.34], [0.8, 0.38]], nosePow: 2.2, kNose: 0.17,
  tail: [[0.24, -1.82], [0.36, -1.965], [0.48, -2.035], [0.60, -2.045], [0.70, -2.005], [0.82, -1.93], [0.95, -1.85]], tailSweep: [[0.2, 0.30], [0.8, 0.33]], tailPow: 2.2, kTail: 0.15, kBot: 0.08,
  humps: [{ z: 1.22, x: 0.600, h: 0.092, lz: 0.66, lx: 0.175, lo: 0.4 }, { z: -1.12, x: 0.605, h: 0.095, lz: 0.62, lf: 0.60, lx: 0.175, lo: 0.4 }, { z: 1.76, x: 0.590, h: 0.050, lz: 0.26, lx: 0.12, lo: 0.13 }],
  topLines: [{ pts: [[0.60, 0.21], [1.2, 0.17], [1.78, 0.09]], amp: 0.016, a: 0.030, b: 0.16, fade: 0.25 }],
  arches: [{ z: F, y: R, R: R + 0.046, xin: 0.52, flare: 0.016, w: 0.05 }, { z: -F, y: R, R: R + 0.042, xin: 0.52, flare: 0.018, w: 0.055 }],
  creases: [{ pts: [[-1.75, 0.590], [-0.8, 0.560], [0.1, 0.545], [0.75, 0.560]], amp: 0.010, up: 0.14, dn: 0.06, fade: 0.45 }],
  cab: { ws: [[0.505, 0.850], [-0.060, 1.165]], bl: [[-1.640, 0.815], [-0.640, 1.175]], roof: [[-1.2, 1.085], [-0.75, 1.175], [-0.35, 1.200], [-0.05, 1.190], [0.2, 1.15]], w: [[-1.7, 0.380], [-1.15, 0.560], [-0.55, 0.636], [0, 0.642], [0.45, 0.605]], belt: [[-1.6, 0.845], [-0.6, 0.850], [0, 0.846], [0.5, 0.838]], tumble: [[-1.6, 0.44], [-0.4, 0.42], [0.5, 0.42]], sweepF: 0.16, powF: 2.2, sweepR: 0.12, bowF: 0.024, bowR: 0.030, crown: 0.034, kF: 0.09, kR: 0.18, kS: 0.085, floor: 0.62, kJ: 0.022 },
  glass: { mRoof: 0.046, mFront: 0.042, mBack: 0.050, zMin: -0.985, zMinSlope: 0.55, r: 0.030, pillars: [{ z: -0.575, k: -0.12, w: 0.008 }], sideTrim: S.chrome, border: 0.0105, mA: 0.044, mC: 0.085, ws: [0.06, 0.94], bl: [0.22, 0.90] },
  regions: H => {
    const { front, side, top } = H;
    return [
      front('ring', ellipse(0, 0.478, 0.372, 0.112, 56), S.chrome, { inset: -0.006, min: 0 }), front('grille', ellipse(0, 0.478, 0.352, 0.093, 56), S.mesh, { ...H.into(0.075), min: 0, wallMat: S.chrome, on: i => i.lab === 'ring' }),
      ...[0, 1, 2].map(i => side('gill' + i, shape([[0.655 - i * 0.062, 0.440, 0.008], [0.677 - i * 0.062, 0.440, 0.008], [0.712 - i * 0.062, 0.600, 0.008], [0.690 - i * 0.062, 0.600, 0.008]]), S.trim, { ...H.inward(0.020), thin: 0.02, wallMat: S.chrome })), top('cowl', shape([[-0.54, 0.575], [0.54, 0.575], [0.53, 0.48], [-0.53, 0.48]], 0.02), S.trim, { inset: 0.004, on: i => i.tag !== 'cab' }),
      ...[0, 1, 2, 3].map(i => top('hv' + i, strip([[0.285, 1.120 - i * 0.055], [0.400, 1.105 - i * 0.055]], 0.018), S.trim, { ...H.down(0.012), thin: 0.018 })),
    ];
  },
  details: (H, half, extra, q) => {
    const f = H.b.f, n = q > 1 ? 28 : 12; cockpit(H, half, extra, q, { x: 0.315, y: 0.235, z: -0.50, recline: 0.34, w: 0.43, dashZ: 0.170, dashY: 0.790, z0: -1.12, z1: 0.46, floor: 0.215, wheelY: 0.405, wheelZ: 0.44, h: 0.50, headScale: 0.93 });
    // lamps set into the wings, with a deep chrome ring
    { const a = V.norm([0.20, 0.22, 1]), c = [LX, LY, LZ + 0.002]; K.roundLamp(half, q, V.add(c, V.mul(a, 0.004)), a, 0.084, { dome: 0.36, bw: 0.014, depth: 0.06 }); }
    { const h = K.hit(f, 'front', 0.545, 0.432); K.roundLamp(half, q, V.add(h.p, [0, 0, 0.018]), [0.16, -0.10, 1], 0.036, { mat: S.ind, bw: 0.007, dome: 0.5 }); }
    // the moth: a disc between two feathered antennae
    const zg = (x, y) => { const h = K.hit(f, 'front', x, y); return h.p[2] - 0.022; }, stem = Array.from({ length: q > 1 ? 11 : 6 }, (_, i, m = q > 1 ? 10 : 5) => { const t = i / m, x = 0.035 + 0.295 * t, y = 0.462 + 0.050 * Math.sin(t * 2.3) ; return [x, y, zg(x, y)]; }); half.prim(K.tube(stem, t => 0.0072 - 0.003 * t, q > 1 ? 7 : 4), S.chrome, { crease: 80 }); if (q > 1) for (let i = 1; i < 10; i++) { const p = stem[i], room = 0.086 * Math.sqrt(Math.max(0, 1 - ((p[0] + 0.02) / 0.350) ** 2)); for (const s of [1, -1]) { const l = Math.min(0.050, room - s * (p[1] - 0.478) - 0.004), y = p[1] + s * l; if (l > 0.008) half.prim(K.tube([p, [p[0] + 0.024, y, zg(p[0] + 0.02, p[1]) - 0.002]], 0.0030, 4), S.chrome, { crease: 80 }); } } extra.prim(K.lathe([[0.033, -0.014], [0.033, 0.004], [0.026, 0.009], [0.0004, 0.011]], [0, 0.470, zg(0, 0.47) + 0.004], [0, 0, 1], q > 1 ? 22 : 10), S.chrome, { crease: 40 });
    // tail: one red and one amber lamp a side, in chrome
    for (const [x, m, r] of [[0.530, S.tail, 0.050], [0.408, S.ind, 0.032]]) { const h = K.hit(f, 'rear', x, 0.610), a = V.norm([0.16, 0.05, -1]); half.prim(K.lathe([[r + 0.012, -0.07], [r + 0.012, 0.012]], h.p, a, q > 1 ? 22 : 10), S.paint, { crease: 60 }); K.roundLamp(half, q, V.add(h.p, V.mul(a, 0.012)), a, r, { mat: m, bw: 0.009, dome: 0.6 }); }
    bumper(H, half, q, { y: 0.350, x1: 0.62, h: 0.066, d: 0.036, out: 0.050, wrap: 0.16, sq: 0.7 }); bumper(H, half, q, { proj: 'rear', y: 0.430, x1: 0.62, h: 0.066, d: 0.036, out: 0.050, wrap: 0.16, sq: 0.7 }); for (const [p, y, x] of [['front', 0.375, 0.300], ['rear', 0.455, 0.300]]) { const s = p === 'front' ? 1 : -1, h = K.hit(f, p, x, y); half.prim(K.rbox(0.034, 0.140, 0.046, 0.016, q > 1 ? 2 : 1), S.chrome, { xf: K.move(x, y, h.p[2] + s * 0.074) }); }
    K.plate(extra, f, 'rear', 0.560, { w: 0.30, h: 0.095, lift: 0.018 }); for (const x of [0.355, 0.425]) K.exhaust(half, q, [x, 0.262, -1.985], 0.023, { len: 0.36, mat: S.chrome });
    { const h = K.hit(f, 'side', 0.250, 0.755); half.prim(K.tube([[h.p[0] - 0.01, 0.770, 0.250], [h.p[0] + 0.050, 0.880, 0.250]], 0.0075, 5), S.chrome); half.prim(K.lathe([[0.0004, 0.034], [0.034, 0.024], [0.054, 0.0], [0.057, -0.006], [0.0004, -0.007]].reverse(), [h.p[0] + 0.066, 0.912, 0.250], [0, 0, 1], q > 1 ? 20 : 10, false), S.chrome, { crease: 60 }); }
    if (q > 1) {
      shuts(H, half, { doors: [[[0.42, 0.215], [0.43, 0.45, 0.05], [0.37, 0.825]], [[0.42, 0.22], [-0.52, 0.225, 0.05], [-0.60, 0.50, 0.12], [-0.565, 0.840]]], hood: [[[0, 1.735], [0.30, 1.680, 0.10], [0.455, 1.10, 0.25], [0.50, 0.56]]], trunk: [[[0, -1.675], [0.36, -1.690, 0.08], [0.33, -1.93, 0.08], [0, -1.965]]], w: 0.005 });
      K.handle(half, 2, f, -0.455, 0.700, { len: 0.11, h: 0.018, mat: S.chrome, out: 0.024 }); badge(half, f, 'front', 0.640, 0.026, {}); badge(half, f, 'rear', 0.700, 0.022, {}); extra.prim(K.lathe([[0.050, -0.01], [0.050, 0.010], [0.042, 0.020], [0.015, 0.024], [0.0004, 0.024]], K.hit(f, 'top', 0.545, -1.36).p, [0.42, 1, -0.10], 22), S.chrome, { crease: 40 });
      K.wiper(extra, H.b, () => 0.505, 0.05, 0.46); K.wiper(extra, H.b, () => 0.505, -0.42, -0.02); const rk = []; for (let i = 0; i <= 12; i++) { const z = 0.76 - 1.52 * i / 12, h = K.hit(f, 'side', z, 0.232); if (h) rk.push(V.add(h.p, V.mul(h.n, 0.003))); } half.prim(K.tube(rk, 0.0095, 6), S.chrome, { crease: 70 });
    }
  },
  lod2: (H, half) => { const D = (x, y, z, r, m) => half.prim(K.lathe([[r, -0.06], [r, 0.02], [0.0004, 0.03]], [x, y, z], [0, 0, z > 0 ? 1 : -1], 8), m); D(LX, LY, LZ, 0.088, S.head); D(0.530, 0.610, -1.955, 0.055, S.tail); half.prim(K.rbox(0.60, 0.06, 0.05, 0.01, 1), S.chrome, { xf: K.move(0.30, 0.350, 2.010) }); half.prim(K.rbox(0.60, 0.06, 0.05, 0.01, 1), S.chrome, { xf: K.move(0.30, 0.430, -2.060) }); },
  parts: {
    spoiler: { lip: (H, h, e, q) => deckLip(H, h, q, { z: -1.90, x1: 0.50, h: 0.024, run: 0.09, sweep: 0.17 }), duck: (H, h, e, q) => deckLip(H, h, q, { z: -1.87, x1: 0.54, h: 0.066, run: 0.20, over: 0.035, sweep: 0.17 }), gt: (H, h, e, q) => gtWing(H, h, q, { z: -1.72, y: 1.12, span: 0.70, chord: 0.24, footX: 0.32, plateH: 0.13 }) },
    kit: { sport: (H, h, e, q) => { for (const x of [0.200]) { const hh = K.hit(H.b.f, 'front', x, 0.46); K.roundLamp(h, q, [x, 0.462, hh.p[2] + 0.070], [0, 0, 1], 0.070, { dome: 0.4 }); h.prim(K.tube([[x, 0.40, hh.p[2] + 0.045], [x, 0.36, hh.p[2] + 0.03]], 0.008, 5), S.chrome); } }, race: (H, h, e, q) => { kitParts(H, h, q, { y: 0.150, front: { ext: 0.030, x1: 0.60, y: 0.215 }, side: { z0: -0.76, z1: 0.76, out: 0.022, y: 0.155 } }); h.prim(K.fixDir(K.loft([0.001, 0.05, 0.10, 0.15, 0.190].map(r => Array.from({ length: 32 }, (_, i) => { const a = i / 32 * 2 * Math.PI, hh = K.hit(H.b.f, 'side', -0.10 + r * Math.cos(a), 0.500 + r * Math.sin(a)); return V.add(hh.p, V.mul(hh.n, 0.0022)); })), { caps: false }), [1, 0, 0]), S.paint2, { crease: 60 }); } },
    hood: { scoop: (H, h, e, q) => hoodScoop(H, h, q, { z0: 1.36, z1: 0.86, w: 0.145, h: 0.050 }), vent: (H, h) => { for (let i = 0; i < 7; i++) K.shut(h, H.b.f, 'top', [[0.06, 1.40 - i * 0.045], [0.19, 1.39 - i * 0.045]], { w: 0.014, r: 0 }); } },
  },
  meta: () => ({ exhausts: [[0.39, 0.262, -1.99], [-0.39, 0.262, -1.99]], headlights: [[0.588, 0.588, 1.89], [-0.588, 0.588, 1.89]], taillights: [[0.53, 0.61, -1.93], [-0.53, 0.61, -1.93]] }),
};
