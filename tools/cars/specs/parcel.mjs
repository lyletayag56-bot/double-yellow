import { skin, V, K, S, shape, strip, path, track, cockpit, gtWing, deckLip, kitParts, smooth, shuts, badge, fuelCap, box4, bars, bumper } from '../lib/common.mjs';
const wb = 3.10, F = wb / 2, R = 0.365;
const dims = { length: 5.18, width: 2.00, height: 2.52, wheelbase: wb, trackF: track(0.965, 0.215, 0.05), trackR: track(0.965, 0.235, 0.05), wheelRF: R, wheelRR: R, rimRF: 0.215, rimRR: 0.215, tyreWF: 0.215, tyreWR: 0.235, cgH: 0.86 };
const RIB = (z0, z1) => i => i.c[2] > z0 && i.c[2] < z1;
export default {
  id: 'parcel', dims, halfWidth: 0.97, box: [0, 0.02, -2.80, 1.12, 2.66, 2.80], cell: 0.0165,
  top: [[-2.8, 1.30], [1.9, 1.30], [2.15, 1.275], [2.35, 1.215], [2.6, 1.10]], crown: 0.01, plan: [[-2.7, 0.965], [1.6, 0.968], [2.2, 0.945], [2.6, 0.880]], waist: 0.9, sill: [[-2.7, 0.46], [-1.0, 0.40], [1.0, 0.38], [2.5, 0.40]],
  tuckHi: 0.004, tuckLo: 0.020, kTop: [[-2.7, 0.03], [1.8, 0.03], [2.4, 0.12]], nose: [[0.38, 2.44], [0.55, 2.500], [0.80, 2.505], [1.05, 2.475], [1.25, 2.42]], noseSweep: 0.20, nosePow: 3.4, kNose: 0.10, tail: [[0.4, -2.60], [1.4, -2.60]], tailSweep: 0.02, tailPow: 5, kTail: 0.05, kBot: 0.04,
  arches: [{ z: F, y: R, R: R + 0.075, xin: 0.60, flare: 0.012, w: 0.05 }, { z: -F, y: R, R: R + 0.065, xin: 0.60, flare: 0.012, w: 0.05 }],
  cab: { ws: [[2.33, 1.250], [2.045, 2.300]], bl: [[-2.590, 1.25], [-2.585, 2.44]], roof: [[-2.7, 2.485], [-1.0, 2.510], [1.2, 2.505], [1.9, 2.470], [2.2, 2.42]], w: [[-2.6, 0.965], [1.4, 0.965], [2.0, 0.940], [2.4, 0.880]], belt: 1.28, tumble: 0.012, sweepF: 0.13, sweepR: 0.015, bowF: 0.02, bowR: 0, bow: 0, crown: 0.025, kF: 0.13, kR: 0.05, kS: 0.085, floor: 1.0, z0: -2.595, kJ: 0.004 },
  glass: { mRoof: 0.30, mFront: 0.055, mBack: 0.2, zMin: 0.86, r: 0.05, pillars: [{ z: 1.60, w: 0.030 }], sideTrim: S.trim, mA: 0.060, ws: [0.04, 0.90], noRear: true, lift: -0.10 },
  sideAdd: (y, z) => z < 0.62 && z > -2.5 ? [1.02, 1.12].reduce((a, c) => a + 0.008 * Math.exp(-(((y - c) / 0.013) ** 2)), 0) : 0,
  regions: H => {
    const { front, rear, side, top } = H, w = 0.115;
    return [
      // ribbon round the parcel
      { name: 'ribH', mat: S.paint2, sd: (x, y, z) => Math.abs(y - 1.62) - w, where: i => skin(i) && i.n[2] < 0.5 && i.c[2] < 0.80, inset: 0 }, { name: 'ribV', mat: S.paint2, sd: (x, y, z) => Math.abs(z + 0.95) - w, where: i => (skin(i) || i.tag === 'side') && i.lab !== 'under' && i.c[2] < 0.5, inset: 0 }, { name: 'ribR', mat: S.paint2, sd: (x, y, z) => Math.abs(x) - w, where: i => i.n[2] < -0.5 && i.c[1] > 0.62 && i.lab !== 'under' && i.tag !== 'well', inset: 0 },
      front('grille', shape([[-0.40, 0.740, 0.03], [0.40, 0.740, 0.03], [0.40, 1.010, 0.04], [-0.40, 1.010, 0.04]]), S.mesh, H.into(0.05)), front('lampbox', box4(0.500, 0.735, 0.835, 1.015, 0.035), S.trim, { inset: 0.018, min: 0 }), front('sq1', box4(0.525, 0.880, 0.810, 0.990, 0.022), S.head, { inset: 0.008, min: 0, on: i => i.lab === 'lampbox' }), front('sq2', box4(0.525, 0.760, 0.810, 0.850, 0.022), S.ind, { inset: 0.008, min: 0, on: i => i.lab === 'lampbox' }),
      front('bump', shape([[-1, 0.30], [1, 0.30], [1, 0.660, 0], [-1, 0.660, 0]], 0), S.trim, { inset: -0.030, min: 0, on: i => i.lab !== 'under' }), rear('bumpr', shape([[-1.1, 0.30], [1.1, 0.30], [1.1, 0.620, 0], [-1.1, 0.620, 0]], 0), S.trim, { inset: -0.020, min: 0, on: i => i.lab !== 'under' }),
      ...[[1.05, 1.235, S.tail], [0.845, 1.030, S.ind], [0.690, 0.825, S.rev]].map(([a, b, m], i) => rear('st' + i, box4(0.800, a, 0.920, b, 0.018), m, { inset: 0.004, min: 0 })), side('marker', box4(1.98, 0.92, 2.10, 0.97, 0.01), S.ind, { inset: 0.002, min: 0 }), side('skirt', shape([[-3, 0.2], [3, 0.2], [3, 0.475], [-3, 0.500]], 0), S.trim, { inset: 0.004, on: i => i.lab !== 'under' && i.lab !== 'bump' && i.lab !== 'bumpr' }),
    ];
  },
  details: (H, half, extra, q) => {
    const f = H.b.f; cockpit(H, half, extra, q, { x: 0.48, y: 0.86, z: 1.28, recline: 0.12, dashZ: 1.92, dashY: 1.27, z0: 0.62, z1: 2.24, floor: 0.62, wheelY: 0.36, wheelZ: 0.42, h: 0.60, w: 0.48 });
    for (const s of [0]) K.mirror(half, q, { p: [1.155, 1.68, 1.98], arm: [0.955, 1.42, 2.00], s: [0.16, 0.30, 0.09], mat: S.trim, pinch: 0.1 }); bars(H, half, q, { ys: [0.79, 0.85, 0.91, 0.97], x1: 0.39, depth: 0.012, th: 0.020, d: 0.04, mat: S.chrome }); K.plate(extra, f, 'rear', 0.545, { z: -2.632, tilt: 0 });
    for (const x of [0.30, 0.62]) half.prim(K.rbox(0.09, 0.045, 0.045, 0.015, 1), S.ind, { xf: K.move(x, 2.455, 1.93) }); half.prim(K.rbox(0.10, 0.05, 0.05, 0.015, 1), S.tail, { xf: K.move(0.84, 2.40, -2.61) }); extra.prim(K.rbox(0.10, 0.05, 0.05, 0.015, 1), S.ind, { xf: K.move(0, 2.485, 1.92) });
    half.prim(K.rbox(0.10, 0.05, 1.00, 0.02, 1), S.trim, { xf: K.move(0.93, 0.36, 0.45) }); K.exhaust(extra, q, [-0.55, 0.36, -2.58], 0.034, { len: 0.2 });
    if (q > 1) {
      shuts(H, half, { side: [[[1.52, 0.50], [1.52, 2.34, 0.05], [0.70, 2.34, 0.05], [0.70, 0.49]]], rear: [...[0.86, 1.08, 1.30, 1.52, 1.74, 1.96, 2.18].map(y => [[0.0, y], [0.755, y]]), [[0.76, 0.66], [0.76, 2.34, 0.05], [0, 2.345]]], front: [[[0.42, 1.18], [0.80, 1.17]]], w: 0.009 });
      K.handle(half, 2, f, 0.80, 1.18, { len: 0.16, h: 0.035, mat: S.trim }); extra.prim(K.rbox(0.20, 0.03, 0.04, 0.012, 1), S.chrome, { xf: K.move(0.0, 0.76, -2.612) }); badge(half, f, 'front', 1.115, 0.050, { sides: 6 });
      K.wiper(extra, H.b, () => 2.24, 0.05, 0.62, { up: 0.02 }); K.wiper(extra, H.b, () => 2.24, -0.66, -0.08, { up: 0.02 });
      // bow on the roof
      for (const s of [1]) { const loop = K.path([[0.0, 2.525, -0.95], [0.12, 2.66, -0.95], [0.30, 2.70, -0.95], [0.34, 2.60, -0.95], [0.18, 2.535, -0.95], [0.0, 2.525, -0.95]], 0.04); half.prim(K.outward(K.loft(loop.map(p => [[p[0], p[1], p[2] - 0.075], [p[0], p[1], p[2] + 0.075], [p[0] * 0.985, p[1] - 0.012, p[2] + 0.075], [p[0] * 0.985, p[1] - 0.012, p[2] - 0.075]]))), S.paint2, { crease: 35 }); } extra.prim(K.rbox(0.12, 0.09, 0.17, 0.04, 2), S.paint2, { xf: K.move(0, 2.56, -0.95) });
    }
  },
  parts: {
    spoiler: { lip: (H, h, e, q) => { h.prim(K.rbox(1.70, 0.035, 0.26, 0.016, 1), S.paint2, { xf: p => [Math.abs(p[0]) < 1e-9 ? 0 : p[0], p[1] + 2.50, p[2] - 2.63] }); }, duck: (H, h, e, q) => { for (const x of [0.18, 0.42, 0.66]) K.roundLamp(h, q, [x, 2.585, 1.86], [0, 0, 1], 0.075, { bezel: S.trim, dome: 0.3, depth: 0.09 }); h.prim(K.tube([[0, 2.505, 1.80], [0.80, 2.505, 1.80]], 0.016, 6), S.trim); }, gt: (H, h, e, q) => gtWing(H, h, q, { z: -2.05, y: 2.83, span: 0.96, chord: 0.42, footX: 0.50, base: { p: [0.50, 2.49, -2.2] }, plateH: 0.26 }) },
    kit: { sport: (H, h, e, q) => kitParts(H, h, q, { y: 0.26, front: { ext: 0.07, x1: 0.90, y: 0.30 } }), race: (H, h, e, q) => kitParts(H, h, q, { y: 0.24, front: { ext: 0.12, x1: 0.94, y: 0.27, stay: true }, side: { z0: -1.05, z1: 1.05, out: 0.06, y: 0.30, fin: true }, canard: [[0.86, 0.08, 0.30], [1.0, 0.065, 0.26]] }) }, hood: {},
  },
  meta: () => ({ exhausts: [[-0.55, 0.36, -2.59]], headlights: [[0.67, 0.93, 2.43], [-0.67, 0.93, 2.43]], taillights: [[0.86, 1.14, -2.60], [-0.86, 1.14, -2.60]] }),
};
