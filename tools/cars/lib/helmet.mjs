// One helmet for everybody: a round full-face shell, a wrapped visor and a chin bar. 24.5 cm wide, 26 cm tall, 25.5 cm long.
import { ell, uni, box, slab, wide, solid } from './soft.mjs'; import { smax, shape } from './math.mjs'; import { Geo } from './geo.mjs';
const made = new Map(), T = { shell: 100, visor: 101, rim: 102, stripe: 103, gasket: 104 };
function build(q, peak) {
  const skull = ell([0, .014, -.002], [.1225, .1265, .1255]), jaw = ell([0, -.056, .038], [.099, .072, .082], .10), base = uni(.055, skull, jaw), lip = ell([0, .034, -.114], [.060, .020, .014]), body = uni(.03, base, lip); // the lip is a small spoiler at the back
  const f0 = (x, y, z) => smax(body(x, y, z), -.116 - y + z * .10, .022), f = peak ? uni(.012, f0, slab([[.060, .118], [.215, .142], [.222, .131], [.070, .092]].map(p => p), wide([[.05, .096], [.22, .076]]), .010, .003)) : f0;
  // the visor is a band round the front: high in the middle, narrowing to a pivot by the ears
  const port = shape([[-.026, .004, .014], [.012, -.030, .03], [.30, -.040], [.30, .064], [.030, .058, .03]], .012), seal = shape([[-.034, .004, .018], [.008, -.037, .03], [.30, -.047], [.30, .071], [.026, .065, .03]], .012), side = s => (x, y, z) => s.sd(z, y), g = new Geo();
  solid(g, f, [0, -.15, -.17, .15, .17, .26], T.shell, { q, h: q > 1 ? .0085 : .010, tris: q > 1 ? 620 : 700, err: .0007, crease: 60, zones: [{ mat: T.visor, sd: side(port) }, { mat: T.gasket, sd: side(seal), fine: true }, { mat: T.rim, sd: (x, y, z) => y + .104 - z * .10 }, { mat: T.gasket, sd: (x, y, z) => Math.max(Math.abs(x) - .034, Math.abs(y + .070) - .009, .08 - z), fine: true }, { mat: T.stripe, sd: (x, y, z) => Math.max(Math.abs(x) - .024, -.02 - y) }] });
  const all = new Geo().merge(g).merge(g.mirrored()); return all;
}
/** Put a helmet at `c`. mats: material slots for its shell, stripe, visor and rim. */
export function helmet(g, q, c, { tilt = 0, scale = 1, shell, stripe, visor = 4, rim = 3, peak = false, half = true } = {}) {
  const key = `${q}${peak}`; if (!made.has(key)) made.set(key, build(q, peak)); const o = new Geo().merge(made.get(key)), m = { [T.shell]: shell, [T.visor]: visor, [T.rim]: rim, [T.stripe]: stripe, [T.gasket]: rim }, k = Math.cos(tilt), s = Math.sin(tilt), rot = (A, i, sc, d) => { const y = A[i + 1], z = A[i + 2]; A[i] = A[i] * sc + d[0]; A[i + 1] = (y * k - z * s) * sc + d[1]; A[i + 2] = (y * s + z * k) * sc + d[2]; };
  for (let i = 0; i < o.nv; i++) { rot(o.pos, i * 3, scale, c); rot(o.nor, i * 3, 1, [0, 0, 0]); o.mat[i] = m[o.mat[i]]; } g.merge(o); return g;
}
