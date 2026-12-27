import { skin, V, K, S, shape, strip, path, track, cockpit, gtWing, deckLip, kitParts, smooth, shuts, badge, fuelCap, box4, bars, hoodScoop } from '../lib/common.mjs';
const wb = 2.46, F = wb / 2, R = 0.282;
const dims = { length: 3.42, width: 1.48, height: 1.665, wheelbase: wb, trackF: track(0.728, 0.155, 0.022), trackR: track(0.728, 0.155, 0.022), wheelRF: R, wheelRR: R, rimRF: 0.182, rimRR: 0.182, tyreWF: 0.155, tyreWR: 0.155, cgH: 0.56 };
const sun = (cx, y, r) => { const p = []; for (let i = 0; i <= 18; i++) { const a = i / 18 * Math.PI; p.push([cx + r * Math.cos(a), y + r * Math.sin(a), 0]); } return shape(p, 0); };
export default {
  id: 'kei', dims, halfWidth: 0.72,
  top: [[-1.8, 0.94], [0, 0.945], [1.2, 0.965], [1.40, 0.940], [1.58, 0.870], [1.75, 0.76]], crown: [[-1.7, 0.01], [1.2, 0.015], [1.6, 0.04]],
  plan: [[-1.75, 0.690], [-1.4, 0.722], [-0.6, 0.728], [0.8, 0.728], [1.4, 0.718], [1.75, 0.670]], waist: 0.52, sill: [[-1.7, 0.225], [-1.2, 0.185], [1.2, 0.180], [1.7, 0.195]],
  tuckHi: 0.030, tuckLo: 0.045, kTop: [[-1.7, 0.06], [1.0, 0.06], [1.6, 0.12]],
  nose: [[0.18, 1.635], [0.28, 1.705], [0.45, 1.728], [0.62, 1.725], [0.76, 1.690], [0.90, 1.630]], noseSweep: [[0.2, 0.13], [0.8, 0.15]], nosePow: 3.0, kNose: 0.10,
  tail: [[0.20, -1.62], [0.32, -1.675], [0.46, -1.690], [0.54, -1.675], [0.95, -1.665], [1.3, -1.64]], tailSweep: [[0.2, 0.07], [1.2, 0.07]], tailPow: 4, kTail: 0.05, kBot: 0.035,
  noseLines: [{ pts: [[0, 0.455], [0.7, 0.460]], amp: 0.012, a: 0.05, b: 0.04, fade0: 0, fade1: 0 }],
  arches: [{ z: F, y: R, R: R + 0.034, xin: 0.52, flare: 0.014, w: 0.05 }, { z: -F, y: R, R: R + 0.034, xin: 0.52, flare: 0.014, w: 0.05 }],
  creases: [{ pts: [[-1.6, 0.795], [0, 0.790], [1.5, 0.770]], amp: 0.010, up: 0.08, dn: 0.05, fade: 0.2 }, { pts: [[-0.92, 0.330], [0.92, 0.315]], amp: 0.014, up: 0.05, dn: 0.08, fade: 0.12 }],
  cab: { ws: [[1.31, 0.955], [0.86, 1.585]], bl: [[-1.655, 0.945], [-1.555, 1.590]], roof: [[-1.7, 1.600], [-1.1, 1.645], [0, 1.662], [0.6, 1.650], [1.0, 1.615]], w: [[-1.65, 0.655], [-1.2, 0.688], [0, 0.697], [0.8, 0.692], [1.3, 0.655]], belt: 0.945, tumble: 0.10, sweepF: 0.085, sweepR: 0.045, bowF: 0.012, bowR: 0.010, bow: 0.004, crown: 0.025, kF: 0.085, kR: 0.075, kS: 0.07, floor: 0.75, z0: -1.645, kJ: 0.02 },
  glass: { mRoof: 0.070, mFront: 0.045, mBack: 0.065, r: 0.035, pillars: [{ z: 0.02, w: 0.030 }, { z: -0.90, w: 0.026 }], mA: 0.045, mC: 0.065, bl: [0.08, 0.90], sideTrim: S.trim },
  regions: H => {
    const { front, rear, side, top } = H;
    return [
      { name: 'roofpaint', mat: S.paint2, sd: (x, y, z) => 1.50 - y, where: skin, inset: 0 },
      front('mouth', box4(-0.34, 0.235, 0.34, 0.325, 0.03), S.mesh, H.into(0.05)), front('chin', shape([[-1, 0.05], [1, 0.05], [1, 0.212], [-1, 0.212]], 0), S.trim, { inset: 0.003, min: 0, on: i => i.lab !== 'under' }),
      front('face', shape([[-0.655, 0.555, 0.07], [0.655, 0.555, 0.07], [0.655, 0.745, 0.08], [-0.655, 0.745, 0.08]]), S.carbon, { inset: 0.010, min: 0 }), front('sun1', sun(0.505, 0.600, 0.088), S.head, { inset: 0.005, min: 0, on: i => i.lab === 'face' }), front('hor1', strip([[0.375, 0.584], [0.630, 0.584]], 0.012), S.head, { inset: 0.005, min: 0, on: i => i.lab === 'face' }), front('smile', strip(path([[-0.24, 0.655], [0, 0.640], [0.24, 0.655]], 0.03), 0.010), S.chrome, { inset: 0.005, on: i => i.lab === 'face' }), front('indf', box4(0.520, 0.385, 0.640, 0.425, 0.015), S.ind, { inset: 0.003, min: 0 }),
      rear('lampr', shape([[0.520, 0.610, 0.03], [0.690, 0.610, 0.03], [0.690, 0.905, 0.03], [0.520, 0.905, 0.03]]), S.carbon, { inset: 0.008, min: 0 }), rear('sunr', sun(0.604, 0.780, 0.066), S.tail, { inset: 0.002, min: 0, on: i => i.lab === 'lampr' }), rear('horr', strip([[0.535, 0.764], [0.676, 0.764]], 0.013), S.tail, { inset: 0.002, min: 0, on: i => i.lab === 'lampr' }), rear('indr', box4(0.538, 0.690, 0.672, 0.740, 0.01), S.ind, { inset: 0.002, min: 0, on: i => i.lab === 'lampr' }), rear('revr', box4(0.538, 0.628, 0.672, 0.676, 0.01), S.rev, { inset: 0.002, min: 0, on: i => i.lab === 'lampr' }),
      rear('platebay', box4(-0.21, 0.610, 0.21, 0.735, 0.02), S.trim, H.back(0.014)), rear('valance', shape([[-1, 0.05], [1, 0.05], [1, 0.285, 0], [-1, 0.285, 0]], 0), S.trim, { inset: 0.004, min: 0, on: i => i.lab !== 'under' }), rear('refl', box4(0.52, 0.385, 0.64, 0.415, 0.008), S.tail, { inset: 0.002, min: 0 }),
      side('skirt', shape([[-1, 0.05], [1, 0.05], [1, 0.222], [-1, 0.225]], 0), S.trim, { inset: 0.003, on: i => i.lab !== 'under' }),
      top('cowl', shape([[-0.60, 1.345], [0.60, 1.345], [0.58, 1.25], [-0.58, 1.25]], 0.02), S.trim, { inset: 0.004, on: i => i.tag !== 'cab' }),
    ];
  },
  details: (H, half, extra, q) => {
    const f = H.b.f; cockpit(H, half, extra, q, { x: 0.32, y: 0.46, z: 0.20, recline: 0.18, dashZ: 0.94, dashY: 0.93, z0: -1.52, z1: 1.24, floor: 0.27, wheelY: 0.40, wheelZ: 0.45, rear: { z: -0.72, x: 0.30, h: 0.46 }, h: 0.58, w: 0.42 });
    K.mirror(half, q, { p: [0.820, 1.030, 0.94], arm: [0.705, 0.965, 0.96], s: [0.155, 0.145, 0.10], mat: S.paint2 }); K.plate(extra, f, 'rear', 0.673, { w: 0.33, h: 0.105, z: -1.668, tilt: 0.0 }); K.exhaust(extra, q, [-0.40, 0.215, -1.655], 0.022, { len: 0.12 });
    if (q > 1) {
      shuts(H, half, { doors: [[[0.93, 0.235], [0.93, 0.93]], [[0.93, 0.235, 0.04], [0.02, 0.238, 0.03], [0.02, 0.945]], [[0.02, 0.238], [-0.80, 0.245, 0.04], [-0.92, 0.55, 0.12], [-0.92, 0.945]], [[-0.98, 0.800], [-1.62, 0.800]]], hood: [[[0, 1.665], [0.50, 1.625, 0.08], [0.60, 1.36]]], rear: [[[0.500, 0.94], [0.500, 0.52, 0.04], [0, 0.515]]] });
      K.handle(half, 2, f, 0.13, 0.845, { len: 0.14, h: 0.030, mat: S.trim }); K.handle(half, 2, f, -0.78, 0.845, { len: 0.14, h: 0.030, mat: S.trim }); fuelCap(half, f, -1.36, 0.72, 0.060); badge(half, f, 'front', 0.80, 0.030, { sides: 24 }); badge(half, f, 'rear', 0.845, 0.024, { sides: 24 });
      K.wiper(extra, H.b, () => 1.27, 0.02, 0.50, { up: 0.03 }); K.wiper(extra, H.b, () => 1.27, -0.48, -0.06, { up: 0.03 }); extra.prim(K.tube([[0.56, 1.60, 0.86], [0.56, 1.90, 0.70]], 0.003, 4), S.trim);
      extra.prim(K.rbox(0.30, 0.030, 0.022, 0.008, 1), S.tail, { xf: K.move(0, 1.565, -1.605) });
    }
  },
  parts: {
    spoiler: { lip: (H, h, e, q) => roofLip(H, h, q, 0.10, S.paint2), duck: (H, h, e, q) => roofLip(H, h, q, 0.19, S.carbon), gt: (H, h, e, q) => gtWing(H, h, q, { z: -1.32, y: 1.80, span: 0.68, chord: 0.24, footX: 0.40, base: { p: [0.40, 1.625, -1.38] }, plateH: 0.14 }) },
    kit: { sport: (H, h, e, q) => kitParts(H, h, q, { y: 0.14, front: { ext: 0.03, x1: 0.62, y: 0.17 }, side: { z0: -0.86, z1: 0.86, out: 0.020, y: 0.155 } }), race: (H, h, e, q) => { kitParts(H, h, q, { y: 0.12, front: { ext: 0.075, x1: 0.68, y: 0.15, stay: true }, side: { z0: -0.88, z1: 0.88, out: 0.045, y: 0.14, fin: true }, canard: [[0.40, 0.05, 0.12]] }); for (const x of [0.13, 0.33]) K.roundLamp(h, q, [x, 0.455, 1.800], [0, 0, 1], 0.065, { bezel: S.trim, dome: 0.35 }); } },
    hood: { scoop: (H, h, e, q) => hoodScoop(H, h, q, { z0: 1.60, z1: 1.38, w: 0.16, h: 0.05 }), rack: (H, h, e, q) => rack(h, q) },
  },
  meta: () => ({ exhausts: [[-0.40, 0.215, -1.66]], headlights: [[0.505, 0.64, 1.66], [-0.505, 0.64, 1.66]], taillights: [[0.604, 0.80, -1.65], [-0.604, 0.80, -1.65]] }),
};
const roofLip = (H, h, q, over, mat) => { const R = [], n = q > 1 ? 9 : 5; for (let i = 0; i <= n; i++) { const t = i / n, x = 0.60 * t, y = 1.612 - 0.025 * t * t, z = -1.44; R.push([[x, y - 0.006, z + 0.14], [x, y + 0.020, z + 0.02], [x, y + 0.004, z - 0.10 - over], [x, y - 0.022, z - 0.10 - over + 0.006], [x, y - 0.035, z - 0.08]]); } h.prim(K.outward(K.loft(R)), mat, { crease: 34 }); };
const rack = (h, q) => { const k = q > 1 ? 7 : 4, y = 1.745; h.prim(K.tube(K.path([[0, y, 0.62], [0.50, y, 0.62], [0.54, y, 0.56], [0.54, y, -1.10], [0.50, y, -1.16], [0, y, -1.16]], 0.1), 0.013, k), S.trim, { crease: 80 }); for (let i = 0; i < 6; i++) h.prim(K.tube([[0, y - 0.012, 0.40 - i * 0.28], [0.54, y - 0.012, 0.40 - i * 0.28]], 0.009, 5), S.trim); for (const z of [0.45, -0.95]) h.prim(K.tube([[0.54, y, z], [0.58, 1.615, z]], 0.012, 5), S.trim); };
