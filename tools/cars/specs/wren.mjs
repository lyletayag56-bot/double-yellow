import { V, K, S, shape, strip, path, ellipse, track, cockpit, gtWing, deckLip, kitParts, smooth, shuts, badge, box4, bars, bumper, pane, hoodScoop } from '../lib/common.mjs';
import { smax } from '../lib/math.mjs';
const wb = 2.22, F = wb / 2, R = 0.298;
const dims = { length: 3.70, width: 1.53, height: 1.17, wheelbase: wb, trackF: track(0.748, 0.165, 0.035), trackR: track(0.748, 0.165, 0.035), wheelRF: R, wheelRR: R, rimRF: 0.196, rimRR: 0.196, tyreWF: 0.165, tyreWR: 0.165, cgH: 0.44 };
export default {
  id: 'wren', dims, halfWidth: 0.74, topSoft: 0.10,
  top: [[-2.0, 0.660], [-1.7, 0.725], [-1.3, 0.775], [-0.7, 0.795], [0, 0.790], [0.5, 0.790], [0.9, 0.780], [1.3, 0.745], [1.6, 0.690], [1.9, 0.600]], crown: [[-1.8, 0.05], [-0.6, 0.03], [0.5, 0.03], [1.7, 0.06]],
  plan: [[-1.9, 0.570], [-1.55, 0.680], [-1.11, 0.745], [-0.6, 0.735], [0, 0.728], [0.6, 0.732], [1.11, 0.748], [1.5, 0.715], [1.9, 0.590]],
  waist: [[-1.7, 0.50], [-0.4, 0.50], [0.8, 0.50], [1.7, 0.50]], sill: [[-1.8, 0.29], [-1.3, 0.22], [-0.7, 0.175], [1.0, 0.175], [1.7, 0.25]],
  tuckHi: [[-1.7, 0.08], [0, 0.07], [1.7, 0.08]], tuckLo: [[-1.7, 0.12], [0, 0.10], [1.7, 0.12]], pLo: 1.8, kTop: [[-1.7, 0.26], [-0.9, 0.24], [0, 0.17], [0.9, 0.22], [1.7, 0.28]],
  nose: [[0.20, 1.64], [0.32, 1.76], [0.45, 1.81], [0.58, 1.80], [0.70, 1.74], [0.85, 1.66]], noseSweep: [[0.2, 0.27], [0.8, 0.30]], nosePow: 2.3, kNose: 0.20,
  tail: [[0.22, -1.62], [0.36, -1.77], [0.50, -1.82], [0.62, -1.80], [0.74, -1.73], [0.90, -1.66]], tailSweep: [[0.2, 0.26], [0.8, 0.30]], tailPow: 2.2, kTail: 0.20, kBot: 0.08,
  humps: [{ z: 1.16, x: 0.56, h: 0.055, lz: 0.60, lx: 0.16, lo: 0.4 }, { z: -1.14, x: 0.56, h: 0.050, lz: 0.50, lx: 0.16, lo: 0.4 }], topLines: [{ pts: [[0.55, 0.0], [1.75, 0.0]], amp: 0.010, a: 0.04, b: 0.04, fade: 0.2 }],
  arches: [{ z: F, y: R, R: R + 0.045, xin: 0.50, flare: 0.016, w: 0.05 }, { z: -F, y: R, R: R + 0.040, xin: 0.50, flare: 0.016, w: 0.05 }],
  creases: [{ pts: [[-1.6, 0.560], [0, 0.575], [1.6, 0.590]], amp: 0.007, up: 0.10, dn: 0.07, fade: 0.3 }],
  cut: (ax, y, z) => smax(smax(ax - 0.575, Math.abs(z + 0.13) - 0.555, 0.20), 0.255 - y, 0.05), cutMat: S.inner,
  regions: H => {
    const { front, rear, side } = H;
    return [ front('grille', shape([[-0.30, 0.420, 0.09], [0.30, 0.420, 0.09], [0.33, 0.560, 0.10], [0.16, 0.610, 0.12], [-0.16, 0.610, 0.12], [-0.33, 0.560, 0.10]]), S.mesh, { ...H.into(0.05), wallMat: S.chrome }), side('trimline', shape([[-1.50, 0.392], [1.50, 0.392], [1.50, 0.404], [-1.50, 0.404]], 0.002), S.chrome, { inset: -0.004, min: 0.3, thin: 0.012, box: [-1.5, 0.392, 1.5, 0.404] }) ];
  },
  details: (H, half, extra, q) => {
    const f = H.b.f; for (const g of [half]) K.seat(g, q, 0.295, 0.245, -0.18, { w: 0.44, h: 0.44, recline: 0.24, bucket: false, fine: true });
    half.prim(K.rbox(0.53, 0.15, 0.08, 0.03, q > 1 ? 3 : 1), S.paint, { xf: K.move(0.265, 0.725, 0.405) }); for (const x of [0.20, 0.34]) extra.prim(K.lathe([[0.046, 0.0], [0.046, 0.012], [0.040, 0.014], [0.039, 0.006], [0.0004, 0.006]], [x, 0.735, 0.366], [0, 0, -1], q > 1 ? 20 : 10), S.chrome); K.steering(extra, q, 0.285, 0.665, 0.27, { r: 0.195, tilt: 0.34 }); K.driver(extra, q, 0.285, 0.26, -0.20, { recline: 0.26, wheel: [0.47, 0.40], scale: 0.92 });
    half.prim(K.rbox(0.12, 0.16, 0.80, 0.05, 1), S.inner, { xf: K.move(0.0, 0.32, -0.02) }); extra.prim(K.tube([[0, 0.40, 0.10], [0, 0.50, 0.07]], 0.008, 6), S.chrome); extra.prim(K.rbox(0.045, 0.045, 0.045, 0.021, 2), S.trim, { xf: K.move(0, 0.515, 0.066) });
    pane(half, q, { y0: 0.775, y1: 1.085, z0: 0.520, z1: 0.385, w0: 0.590, w1: 0.545, bow: 0.10, frame: 0.0125 }); half.prim(K.tube([[0.585, 0.60, 0.44], [0.590, 0.785, 0.425]], 0.014, 7), S.chrome); extra.prim(K.rbox(0.17, 0.05, 0.02, 0.012, 1), S.chrome, { xf: K.move(0, 1.022, 0.385) });
    // cockpit rim padding
    const rim = []; const N = q > 1 ? 30 : 14; for (let i = 0; i <= N; i++) { const a = -Math.PI / 2 + i / N * Math.PI * 0.86, c = Math.cos(a), s = Math.sin(a), e = 0.42, x = 0.575 * Math.sign(c) * Math.abs(c) ** e, z = -0.13 + 0.555 * Math.sign(s) * Math.abs(s) ** e; const h = K.hit(H.b.lower, 'top', Math.max(x, 0), z); if (h) rim.push([Math.max(x, 0), h.p[1] + 0.004, z]); } half.prim(K.tube(rim, 0.020, q > 1 ? 7 : 4), S.inner, { crease: 80 });
    const LZ = K.hit(f, 'front', 0.505, 0.590).p[2]; half.prim(K.lathe([[0.108, -0.18], [0.112, -0.06], [0.108, 0.0], [0.100, 0.008]], [0.505, 0.590, LZ + 0.030], [0.03, 0.02, 1], q > 1 ? 28 : 12), S.paint, { crease: 60 }); K.roundLamp(half, q, [0.505, 0.590, LZ + 0.034], [0.03, 0.02, 1], 0.088, { dome: 0.42, bw: 0.014 });
    { const h = K.hit(f, 'front', 0.500, 0.415); K.roundLamp(half, q, V.add(h.p, [0, 0, 0.004]), [0.08, 0, 1], 0.032, { mat: S.ind, bw: 0.007, dome: 0.5 }); }
    for (const [y, m, r] of [[0.605, S.tail, 0.040], [0.515, S.ind, 0.030]]) { const h = K.hit(f, 'rear', 0.500, y); half.prim(K.lathe([[r + 0.012, -0.05], [r + 0.012, 0.010]], [0.500, y, h.p[2] - 0.004], [0.10, 0.06, -1], q > 1 ? 20 : 10), S.paint, { crease: 60 }); K.roundLamp(half, q, [0.500, y, h.p[2] - 0.016], [0.10, 0.06, -1], r, { mat: m, bw: 0.008, dome: 0.6 }); }
    bumper(H, half, q, { y: 0.375, x1: 0.60, h: 0.060, d: 0.040, out: 0.055, wrap: 0.10, sq: 0.8 }); bumper(H, half, q, { proj: 'rear', y: 0.405, x1: 0.58, h: 0.060, d: 0.040, out: 0.055, wrap: 0.10, sq: 0.8 }); for (const [p, y, x] of [['front', 0.40, 0.24], ['rear', 0.43, 0.24]]) { const s = p === 'front' ? 1 : -1, h = K.hit(f, p, x, y); half.prim(K.rbox(0.036, 0.135, 0.050, 0.017, q > 1 ? 2 : 1), S.chrome, { xf: K.move(x, y, h.p[2] + s * 0.082) }); }
    for (const x of [0.055, 0.115, 0.175, 0.235]) { const h = K.hit(f, 'front', x, 0.51); half.prim(K.rbox(0.008, 0.175 - x * 0.12, 0.012, 0.003, 1), S.chrome, { xf: K.move(x, 0.512, h.p[2] - 0.022) }); } half.prim(K.rbox(0.62, 0.012, 0.016, 0.004, 1), S.chrome, { xf: K.move(0, 0.512, K.hit(f, 'front', 0, 0.512).p[2] - 0.016) });
    K.plate(extra, f, 'rear', 0.545, { w: 0.30, h: 0.095, lift: 0.018 }); K.exhaust(extra, q, [-0.30, 0.262, -1.80], 0.025, { len: 0.42, mat: S.chrome });
    { const h = K.hit(f, 'side', 0.50, 0.70); half.prim(K.tube([h.p, [h.p[0] + 0.055, 0.825, 0.50]], 0.007, 5), S.chrome); half.prim(K.lathe([[0.0004, 0.030], [0.030, 0.022], [0.050, 0.0], [0.053, -0.006], [0.0004, -0.007]].reverse(), [h.p[0] + 0.070, 0.855, 0.50], [0, 0.0, 1], q > 1 ? 20 : 10, false), S.chrome, { crease: 60 }); }
    if (q > 1) {
      shuts(H, half, { doors: [[[0.38, 0.215], [0.39, 0.45, 0.05], [0.36, 0.73]], [[0.38, 0.22], [-0.44, 0.225, 0.04], [-0.47, 0.45, 0.08], [-0.44, 0.74]]], hood: [[[0, 1.60], [0.34, 1.50, 0.12], [0.46, 0.60, 0.05], [0, 0.58]]], trunk: [[[0, -0.86], [0.40, -0.90, 0.08], [0.38, -1.58, 0.10], [0, -1.64]]], w: 0.005 });
      K.handle(half, 2, f, -0.36, 0.655, { len: 0.095, h: 0.018, mat: S.chrome, out: 0.026 }); badge(half, f, 'front', 0.665, 0.026, {}); badge(half, f, 'rear', 0.68, 0.022, {}); half.prim(K.lathe([[0.040, 0], [0.040, 0.014], [0.032, 0.022], [0.0004, 0.024]], K.hit(f, 'top', 0.50, -0.98).p, [0.3, 1, 0], 18), S.chrome);
      // luggage rack
      const y = z => K.hit(f, 'top', 0.2, z).p[1] + 0.055, rk = [[0.30, y(-1.00), -1.00], [0.30, y(-1.25), -1.25], [0.30, y(-1.46), -1.46]]; half.prim(K.tube(K.path([[0, y(-0.98), -0.98], [0.26, y(-0.98), -0.98], ...rk.slice(1, 2), [0.27, y(-1.48), -1.48], [0, y(-1.49), -1.49]], 0.06), 0.008, 6), S.chrome, { crease: 80 }); for (const x of [0.0, 0.14]) half.prim(K.tube([[x, y(-0.98), -0.98], [x, y(-1.25), -1.25], [x, y(-1.49), -1.49]], 0.006, 5), S.chrome); for (const z of [-1.02, -1.45]) half.prim(K.tube([[0.27, y(z), z], [0.27, y(z) - 0.07, z]], 0.006, 5), S.chrome);
      K.wiper(extra, { f: H.b.f }, () => 0.60, 0.05, 0.36, { lift: 0.02, up: -0.0 });
    }
  },
  noWheelAO: false,
  parts: {
    spoiler: { lip: (H, h, e, q) => deckLip(H, h, q, { z: -1.66, x1: 0.44, h: 0.022, run: 0.08, sweep: 0.16 }), duck: (H, h, e, q) => deckLip(H, h, q, { z: -1.62, x1: 0.48, h: 0.060, run: 0.18, over: 0.03, sweep: 0.14 }), gt: (H, h, e, q) => gtWing(H, h, q, { z: -1.48, y: 1.05, span: 0.66, chord: 0.22, footX: 0.30, plateH: 0.13 }) },
    kit: { sport: (H, h, e, q) => { for (const x of [0.22]) { const hh = K.hit(H.b.f, 'front', x, 0.43); K.roundLamp(h, q, [x, 0.455, hh.p[2] + 0.115], [0, 0, 1], 0.066, { dome: 0.4 }); } }, race: (H, h, e, q) => { kitParts(H, h, q, { y: 0.165, front: { ext: 0.03, x1: 0.58, y: 0.215 } }); e.prim(K.tube(K.path([[0.13, 0.70, -0.62], [0.13, 1.08, -0.62], [0.285, 1.17, -0.62], [0.44, 1.08, -0.62], [0.44, 0.70, -0.62]], 0.05), 0.019, 8), S.chrome, { crease: 80 }); } },
    hood: { scoop: (H, h, e, q) => hoodScoop(H, h, q, { z0: 1.25, z1: 0.85, w: 0.12, h: 0.045 }), vent: (H, h) => { for (let i = 0; i < 6; i++) K.shut(h, H.b.f, 'top', [[0.24, 1.25 - i * 0.05], [0.34, 1.24 - i * 0.05]], { w: 0.014, r: 0 }); } },
  },
  meta: () => ({ exhausts: [[-0.30, 0.225, -1.85]], headlights: [[0.505, 0.59, 1.72], [-0.505, 0.59, 1.72]], taillights: [[0.50, 0.60, -1.70], [-0.50, 0.60, -1.70]] }),
};
