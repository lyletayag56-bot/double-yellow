import { V, K, S, shape, strip, path, track, cockpit, gtWing, deckLip, kitParts, smooth, shuts, badge, fuelCap, box4, bars, bumper, hoodScoop } from '../lib/common.mjs';
const wb = 2.76, F = wb / 2, R1 = 0.338, R2 = 0.350;
const dims = { length: 4.86, width: 1.90, height: 1.315, wheelbase: wb, trackF: track(0.928, 0.235, 0.03), trackR: track(0.945, 0.275, 0.03), wheelRF: R1, wheelRR: R2, rimRF: 0.200, rimRR: 0.206, tyreWF: 0.235, tyreWR: 0.275, cgH: 0.52 };
const wall = (x0, n, w, gap, y, h, up) => { const p = [[x0, y - h]], end = x0 + n * w + (n - 1) * gap; p.push([end, y - h]); for (let i = n - 1; i >= 0; i--) { const b = x0 + i * (w + gap); p.push([b + w, y + up], [b, y + up]); if (i) p.push([b, y], [b - gap, y]); } return p; };
export default {
  id: 'rampart70', dims, halfWidth: 0.90,
  top: [[-2.65, 0.875], [-2.3, 0.905], [-1.8, 0.930], [-0.9, 0.925], [0, 0.915], [0.8, 0.915], [1.4, 0.895], [2.0, 0.860], [2.3, 0.835], [2.55, 0.80]], crown: [[-2.5, 0.03], [-1.4, 0.02], [0, 0.02], [1, 0.025], [2.3, 0.03]],
  plan: [[-2.6, 0.850], [-2.1, 0.910], [-1.38, 0.945], [-0.75, 0.905], [0, 0.888], [0.8, 0.895], [1.38, 0.925], [2.0, 0.905], [2.5, 0.865]],
  waist: [[-2.4, 0.64], [-1.38, 0.66], [-0.3, 0.60], [0.8, 0.60], [2.3, 0.62]], sill: [[-2.5, 0.31], [-1.9, 0.26], [-1.0, 0.205], [1.4, 0.200], [2.3, 0.225], [2.5, 0.25]],
  tuckHi: [[-2.4, 0.05], [-1.38, 0.045], [-0.4, 0.06], [0.8, 0.06], [2.3, 0.045]], tuckLo: [[-2.4, 0.09], [-1.38, 0.05], [0, 0.085], [1.38, 0.05], [2.3, 0.08]], kTop: [[-2.4, 0.055], [-1.4, 0.10], [0, 0.08], [1.38, 0.08], [2.3, 0.05]],
  nose: [[0.20, 2.21], [0.34, 2.315], [0.48, 2.345], [0.60, 2.345], [0.74, 2.375], [0.84, 2.405], [0.95, 2.41]], noseSweep: [[0.3, 0.13], [0.8, 0.15]], nosePow: 3.6, kNose: 0.028, noseSoft: 0.016,
  tail: [[0.25, -2.26], [0.40, -2.375], [0.52, -2.405], [0.62, -2.40], [0.76, -2.415], [0.88, -2.445], [0.98, -2.46]], tailSweep: [[0.3, 0.11], [0.9, 0.11]], tailPow: 4.2, kTail: 0.024, kBot: 0.05,
  humps: [{ z: 1.6, x: 0.82, h: 0.018, lz: 1.0, lx: 0.12, lo: 0.4 }, { z: -1.45, x: 0.84, h: 0.050, lz: 0.62, lx: 0.16, lo: 0.4 }], topLines: [{ pts: [[0.8, 0.40], [1.6, 0.36], [2.38, 0.30]], amp: 0.018, a: 0.045, b: 0.5, fade: 0.2, fade1: 0.05 }],
  arches: [{ z: F, y: R1, R: R1 + 0.055, xin: 0.60, flare: 0.014, w: 0.06 }, { z: -F, y: R2, R: R2 + 0.050, xin: 0.58, flare: 0.018, w: 0.08 }],
  creases: [{ pts: [[-2.4, 0.755], [-1.4, 0.785], [-0.5, 0.745], [0.8, 0.725], [2.3, 0.740]], amp: 0.018, up: 0.09, dn: 0.06, fade: 0.25, fade1: 0 }, { pts: [[-2.3, 0.400], [2.2, 0.385]], amp: 0.010, up: 0.08, dn: 0.06, fade: 0.2 }],
  cab: { ws: [[0.86, 0.912], [0.22, 1.268]], bl: [[-2.20, 0.915], [-0.78, 1.272]], roof: [[-1.4, 1.17], [-0.8, 1.290], [-0.35, 1.315], [0, 1.312], [0.35, 1.285]], w: [[-2.2, 0.585], [-1.4, 0.680], [-0.5, 0.725], [0.3, 0.728], [0.85, 0.695]], belt: [[-1.9, 0.930], [-0.6, 0.925], [0.3, 0.915], [0.86, 0.905]], tumble: [[-1.9, 0.44], [-0.4, 0.42], [0.8, 0.42]], sweepF: 0.13, sweepR: 0.06, bowF: 0.014, bowR: 0.024, kF: 0.075, kR: 0.18, kS: 0.065, floor: 0.7 },
  glass: { mRoof: 0.048, mFront: 0.045, mBack: 0.060, zMin: -0.98, zMinSlope: 0.55, r: 0.022, pillars: [{ z: -0.58, k: -0.10, w: 0.008 }], sideTrim: S.chrome, border: 0.011, mA: 0.048, mC: 0.10, bl: [0.34, 0.92] },
  regions: H => {
    const { front, rear, side, top } = H;
    return [
      front('grille', shape([[-0.835, 0.590, 0.025], [0.835, 0.590, 0.025], [0.845, 0.775, 0.025], [-0.845, 0.775, 0.025]]), S.mesh, { ...H.into(0.075), min: 0, wallMat: S.chrome }), front('dam', shape([[-0.50, 0.295, 0.03], [0.50, 0.295, 0.03], [0.55, 0.405, 0.03], [-0.55, 0.405, 0.03]]), S.mesh, H.into(0.05)), front('park', box4(0.655, 0.345, 0.79, 0.400, 0.012), S.ind, { inset: 0.004, min: 0 }),
      rear('band', shape([[-0.835, 0.625, 0.02], [0.835, 0.625, 0.02], [0.845, 0.805, 0.02], [-0.845, 0.805, 0.02]]), S.carbon, { ...H.back(0.035), min: 0, wallMat: S.chrome }), rear('wall', shape(wall(0.255, 5, 0.078, 0.036, 0.722, 0.052, 0.046), 0.004), S.tail, { ...H.back(0.018), min: 0, on: i => i.lab === 'band' }),
      rear('revr', box4(0.52, 0.405, 0.66, 0.445, 0.010), S.rev, { inset: 0.003, min: 0 }), side('marker', box4(2.02, 0.560, 2.14, 0.595, 0.008), S.ind, { inset: 0.002, min: 0 }), side('markr', box4(-2.24, 0.560, -2.12, 0.595, 0.008), S.tail, { inset: 0.002, min: 0 }),
      ...[0, 1].map(i => side('gill' + i, shape([[-0.80 - i * 0.075, 0.560, 0.008], [-0.765 - i * 0.075, 0.560, 0.008], [-0.735 - i * 0.075, 0.690, 0.008], [-0.770 - i * 0.075, 0.690, 0.008]]), S.trim, { ...H.inward(0.020), thin: 0.03 })), top('cowl', shape([[-0.70, 0.95], [0.70, 0.95], [0.68, 0.80], [-0.68, 0.80]], 0.02), S.trim, { inset: 0.005, on: i => i.tag !== 'cab' }),
    ];
  },
  details: (H, half, extra, q) => {
    const f = H.b.f; cockpit(H, half, extra, q, { x: 0.36, y: 0.31, z: -0.16, recline: 0.30, dashZ: 0.60, dashY: 0.86, z0: -1.30, z1: 0.82, floor: 0.25, wheelY: 0.43, wheelZ: 0.46, rear: { z: -0.95, h: 0.38 }, h: 0.56, headScale: 0.96 });
    for (const x of [0.555, 0.725]) { const z = K.hit(f, 'front', x, 0.685).p[2] - 0.052; K.roundLamp(half, q, [x, 0.683, z + 0.026], [0, 0, 1], 0.072, { dome: 0.35 }); } bars(H, half, q, { ys: [0.625, 0.655, 0.685, 0.715, 0.745], x1: 0.455, depth: 0.030, th: 0.007, mat: S.chrome });
    bumper(H, half, q, { y: 0.505, x1: 0.80, h: 0.085, d: 0.055, out: 0.030, wrap: 0.30 }); bumper(H, half, q, { proj: 'rear', y: 0.535, x1: 0.78, h: 0.095, d: 0.055, out: 0.030, wrap: 0.30 });
    K.plate(extra, f, 'rear', 0.415, { z: -2.400, tilt: 0.12 }); for (const x of [0.50, 0.585]) K.exhaust(half, q, [x, 0.265, -2.375], 0.034, { len: 0.22, mat: S.chrome });
    hoodScoop(H, half, q, { z0: 1.78, z1: 1.12, w: 0.24, h: 0.062 }); K.mirror(half, q, { p: [0.975, 0.985, 0.50], arm: [0.860, 0.905, 0.52], s: [0.145, 0.105, 0.10], mat: S.chrome, armMat: S.chrome });
    if (q > 1) {
      shuts(H, half, { doors: [[[0.72, 0.265], [0.74, 0.60, 0.1], [0.70, 0.90]], [[0.72, 0.27], [-0.56, 0.275, 0.03], [-0.60, 0.60, 0.1], [-0.58, 0.915]]], hood: [[[0.0, 2.345], [0.70, 2.31, 0.03], [0.70, 0.90]]], trunk: [[[0.62, -2.15], [0.66, -2.40]]] });
      K.handle(half, 2, f, -0.46, 0.835, { len: 0.15, h: 0.024, mat: S.chrome, out: 0.026 }); badge(half, f, 'rear', 0.715, 0.050, { sides: 4, lift: -0.030 }); badge(half, f, 'front', 0.683, 0.052, { sides: 4, lift: -0.020 }); fuelCap(half, f, -1.72, 0.86, 0.05);
      for (const z of [2.20]) half.prim(K.lathe([[0.022, 0], [0.022, 0.006], [0.0004, 0.010]], K.hit(f, 'top', 0.56, z).p, [0, 1, 0.05], 12), S.chrome); K.wiper(extra, H.b, () => 0.90, 0.10, 0.60); K.wiper(extra, H.b, () => 0.90, -0.50, 0.0);
      const rk = []; for (let i = 0; i <= 12; i++) { const z = 0.95 - 1.9 * i / 12, h = K.hit(f, 'side', z, 0.262); rk.push(V.add(h.p, V.mul(h.n, 0.004))); } half.prim(K.tube(rk, 0.011, 6), S.chrome, { crease: 70 });
    }
  },
  parts: {
    spoiler: { lip: (H, h, e, q) => deckLip(H, h, q, { z: -2.415, x1: 0.80, h: 0.026, run: 0.08, sweep: 0.07 }), duck: (H, h, e, q) => deckLip(H, h, q, { z: -2.40, x1: 0.82, h: 0.090, run: 0.22, over: 0.045, sweep: 0.07 }), stock: (H, h, e, q) => { h.prim(K.wing([0, 0.4, 0.8, 1].map(t => ({ c: [0.76 * t, 1.060, -2.14 - 0.02 * t], chord: 0.22, thick: 0.11, ang: 6, camber: 0.04 })), q > 1 ? 9 : 5), S.trim, { crease: 45 }); h.prim(K.extrude([[-2.10, 0.89], [-2.17, 1.045], [-2.30, 1.040], [-2.30, 0.88]], (a, c, t) => [0.60 + t * 0.022, c, a]), S.trim, { crease: 25 }); }, gt: (H, h, e, q) => gtWing(H, h, q, { z: -2.10, y: 1.27, span: 0.84, chord: 0.29, footX: 0.42 }) },
    kit: { sport: (H, h, e, q) => kitParts(H, h, q, { y: 0.175, front: { ext: 0.03, x1: 0.80, y: 0.205 } }), race: (H, h, e, q) => kitParts(H, h, q, { y: 0.15, front: { ext: 0.085, x1: 0.84, y: 0.195, stay: true }, side: { z0: -0.90, z1: 0.90, out: 0.04, y: 0.17 } }) },
    hood: { scoop: (H, h, e, q) => { h.prim(K.rbox(0.36, 0.16, 0.40, 0.05, 2), S.chrome, { xf: K.move(0, 1.00, 1.36) }); h.prim(K.rbox(0.30, 0.10, 0.05, 0.02, 1), S.under, { xf: K.move(0, 1.03, 1.555), ao: 0.2 }); }, vent: (H, h) => { for (let i = 0; i < 4; i++) K.shut(h, H.b.f, 'top', [[0.44, 1.90 - i * 0.07], [0.60, 1.88 - i * 0.07]], { w: 0.026, r: 0 }); } },
  },
  meta: () => ({ exhausts: [[0.54, 0.265, -2.38], [-0.54, 0.265, -2.38]], headlights: [[0.64, 0.683, 2.27], [-0.64, 0.683, 2.27]], taillights: [[0.52, 0.72, -2.37], [-0.52, 0.72, -2.37]] }),
};
