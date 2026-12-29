// The list of parts. Each has one bit in a person's mask; pieces of a part may take different paint.
import * as X from './shapes.mjs'; import * as Y from './more.mjs'; import { headShape, EY } from './head.mjs'; import { Geo, tube, lathe, rbox, loft, outward, V } from '../cars/lib/geo.mjs'; import { helmet } from '../cars/lib/helmet.mjs'; import { lerp, smooth as S } from '../cars/lib/math.mjs';
const { M } = X, PI = Math.PI, BODY = [0, .82, -.24, .34, 1.58, .22], ARM = [0, .82, -.24, .62, 1.58, .22], LEGS = [0, 0, -.22, .30, 1.10, .22];
/** soft piece: field, box, paint, weights, triangles for near / middle / far, cell size */
const s = (f, box, mat, skin, n, o = {}) => ({ f, box, mat, skin, n, h: .0085, half: true, crease: 70, ...o });
const mesh = (make, skin, n, o = {}) => ({ make, skin, n, half: false, crease: 40, ...o }), at = (x, y, z) => p => [p[0] + x, p[1] + y, p[2] + z];
const belt = (f, n) => mesh(q => { const g = new Geo(); for (const m of f(q)) g.prim(m, M.cloth, { crease: 60 }); return g; }, 'top', n);
const HEAD = [0, EY - .16, -.20, .20, EY + .20, .20], WHOLE = [-.20, EY - .16, -.20, .20, EY + .20, .20];
const specs = q => { const g = new Geo(), z = .0935, lens = (sx, r, k) => { const c = [sx * .0325, EY - .003], n = q ? 6 : 12; return Array.from({ length: n }, (_, j) => { const a = (j + .5) / n * 2 * PI, x = c[0] + Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** .8 * .0255 * r, y = c[1] + Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** .8 * .0205 * r; return [x, y, z + k - Math.max(0, Math.abs(x) - .02) * .42]; }); }; for (const sx of [1, -1]) { const L = lens(sx, 1, 0), c = [sx * .0325, EY - .003, z + .001]; g.prim(outward2({ pos: [...L.flat(), ...c], tri: L.flatMap((_, j) => [j, (j + 1) % L.length, L.length]) }), M.lens, { crease: 180, uv: p => [(p[0] - sx * .0325) / .06 + .5, (p[1] - EY + .003) / .06 + .5] }); if (q < 2) g.prim(tube([[sx * .056, EY + .004, z - .013], [sx * .0755, EY + .004, .062], [sx * .0800, EY + .004, .004], [sx * .0820, EY - .012, -.014]], .0024, 4), M.lens, { uv: () => [0, 0] }); } g.prim(tube([[-.0085, EY + .002, z + .001], [0, EY + .005, z + .003], [.0085, EY + .002, z + .001]], .0024, 4), M.lens, { uv: () => [0, 0] }); return g; };
/** Flat lens facing forward. */
const outward2 = m => { const t = m.tri; for (let i = 0; i < t.length; i += 3) { const [a, b, c] = [0, 1, 2].map(k => m.pos.slice(t[i + k] * 3, t[i + k] * 3 + 3)), n = V.cross(V.sub(b, a), V.sub(c, a)); if (n[2] < 0) [t[i + 1], t[i + 2]] = [t[i + 2], t[i + 1]]; } return m; };
const cyl = (p, c, n) => outward(lathe(p, c, [0, 1, 0], n));
const umbrella = q => { const g = new Geo(), n = 8, R = .56, rim = [], top = .80, seg = q === 0 ? 4 : q === 1 ? 2 : 1, dome = (d, flip) => { const pos = [0, top - d, 0], tri = []; for (let i = 1; i <= seg; i++) for (let j = 0; j < n * 2; j++) { const t = i / seg, a = j / (n * 2) * 2 * PI, mid = j % 2, r = R * t * (mid ? .955 : 1) * (1 - .0 * t), y = top - d - .215 * t ** 1.9 + (mid ? .020 * t * t : 0); pos.push(Math.sin(a) * r, y, Math.cos(a) * r); } const id = (i, j) => i ? 1 + (i - 1) * n * 2 + (j % (n * 2)) : 0; for (let i = 0; i < seg; i++) for (let j = 0; j < n * 2; j++) { const a = id(i, j), b = id(i, j + 1), c = id(i + 1, j), e = id(i + 1, j + 1); if (i) tri.push(...(flip ? [a, b, e] : [a, e, b])); tri.push(...(flip ? [a, e, c] : [a, c, e])); } return { pos, tri }; }; g.prim(dome(0, false), M.item, { crease: 24 }); g.prim(dome(.006, true), M.item2, { crease: 24, ao: .42 }); const k = q ? 4 : 6; g.prim(cyl([[.0052, -.05], [.0052, top + .035], [.0004, top + .045]], [0, 0, 0], k), M.dark, { crease: 60 }); if (q < 2) g.prim(tube([[0, .07, 0], [0, -.07, 0], [0, -.105, .008], [0, -.122, .026], [0, -.112, .046], [0, -.092, .050]], .0125, q ? 4 : 6), M.metal, { crease: 80 }); return g; };
const phone = q => { const g = new Geo(); g.prim(rbox(.074, .152, .010, .004, q ? 1 : 2), M.dark, { crease: 50 }); if (!q) g.prim({ pos: [-.033, -.070, .0053, .033, -.070, .0053, .033, .070, .0053, -.033, .070, .0053], tri: [0, 1, 2, 0, 2, 3] }, M.white, { uv: p => [p[0] / .066 + .5, p[1] / .14 + .5] }); return g; };
const cup = q => { const g = new Geo(), n = q ? 6 : 12; g.prim(cyl([[.0004, -.055], [.0290, -.055], [.0385, .048], [.0385, .049]], [0, 0, 0], n), M.item, { crease: 40 }); g.prim(cyl([[.0415, .046], [.0415, .056], [.0360, .060], [.0350, .068], [.0004, .068]], [0, 0, 0], n), M.item2, { crease: 40 }); return g; };
const icecream = q => { const g = new Geo(), n = q ? 6 : 10; g.prim(cyl([[.0004, -.075], [.0270, .045], [.0285, .050], [.0004, .050]], [0, 0, 0], n), M.metal, { crease: 40 }); g.prim(cyl([[.0300, .046], [.0370, .058], [.0360, .078], [.0270, .094], [.0290, .100], [.0270, .116], [.0170, .130], [.0004, .137]], [0, 0, 0], n), M.item, { crease: 70 }); return g; };
const flowers = q => { const g = new Geo(), n = q ? 6 : 10; g.prim(cyl([[.0004, -.12], [.018, -.12], [.022, -.02], [.070, .15], [.090, .20], [.072, .19], [.0004, .15]], [0, 0, 0], n), M.item2, { crease: 40 }); const dots = q ? 5 : 11; for (let i = 0; i < dots; i++) { const a = i * 2.4, r = .070 * Math.sqrt((i + .3) / dots), c = [Math.sin(a) * r, .205 + .045 * (1 - r / .07) + .012 * Math.sin(i * 5), Math.cos(a) * r], k = .024 + .006 * Math.sin(i * 3); const p = [[0, k, 0], [k, 0, 0], [0, 0, k], [-k, 0, 0], [0, 0, -k], [0, -k * .8, 0]].map(v => V.add(v, c)); g.prim({ pos: p.flat(), tri: [0, 2, 1, 0, 3, 2, 0, 4, 3, 0, 1, 4, 5, 1, 2, 5, 2, 3, 5, 3, 4, 5, 4, 1] }, i % 3 ? M.item : M.metal, { crease: 100, ao: .95 }); } return g; };
const sack = (g, q, w, hh, d, x, z, yaw, mat) => { const c = Math.cos(yaw), k = Math.sin(yaw), xf = p => [p[0] * c + p[2] * k + x, p[1], -p[0] * k + p[2] * c + z], y0 = -.19 - hh, B = [[-w / 2, y0, -d / 2], [w / 2, y0, -d / 2], [w / 2, y0, d / 2], [-w / 2, y0, d / 2]], T = B.map(p => [p[0] * 1.02, -.19, p[2] * .72]); g.prim(outward(loft([B, T], { caps: true })), mat, { crease: 30, xf }); if (q < 2) for (const e of [1, -1]) g.prim(tube([[-w * .2, -.19, e * d * .34], [-w * .13, -.05, e * d * .2], [0, .002, 0], [w * .13, -.05, e * d * .2], [w * .2, -.19, e * d * .34]], .0035, 3), M.white, { crease: 90, xf }); };
const shopping = q => { const g = new Geo(); sack(g, q, .33, .36, .13, .055, .02, 1.45, M.item); sack(g, q, .25, .29, .11, -.055, -.03, 1.70, M.item2); return g; };
const bag = q => { const g = new Geo(); g.prim(rbox(.100, .255, .355, .030, q ? 1 : 2), M.cloth, { crease: 60, xf: at(0, -.235, 0) }); g.prim(tube([[0, -.115, -.085], [0, -.030, -.070], [0, 0, -.040], [0, 0, .040], [0, -.030, .070], [0, -.115, .085]], .0085, q ? 4 : 6), M.cloth, { crease: 80 }); if (!q) g.prim(rbox(.106, .030, .050, .006, 1), M.metal, { xf: at(0, -.175, 0) }); return g; };
const broom = q => { const g = new Geo(); g.prim(tube([[0, -.98, 0], [0, .42, 0]], .0125, q ? 4 : 6), M.metal, { crease: 80 }); g.prim(rbox(.40, .055, .060, .012, 1), M.dark, { xf: at(0, -1.0, 0) }); g.prim(outward(loft([[[-.20, -1.02, -.026], [.20, -1.02, -.026], [.20, -1.02, .026], [-.20, -1.02, .026]], [[-.225, -1.10, -.045], [.225, -1.10, -.045], [.225, -1.10, .045], [-.225, -1.10, .045]]])), M.item, { crease: 30 }); return g; };
/** The same helmet the drivers wear in the cars. Far away: a small ball with a dark band. */
const crash = q => {
  const c = [0, EY - .007, -.004]; if (q < 2) return helmet(new Geo(), 2 - q, c, { shell: M.shell, stripe: M.stripe, visor: M.visor, rim: M.dark }); const n = 8, R = [[.062, -.118], [.104, -.050], [.121, .000], [.121, .052], [.085, .112], [.001, .141]], g = new Geo(), at = (i, j) => { const a = j / n * 2 * PI; return [Math.sin(a) * R[i][0], c[1] + R[i][1], c[2] + Math.cos(a) * R[i][0] * 1.03 + (i < 2 ? .02 : 0)]; };
  for (const [mat, on] of [[M.shell, 0], [M.visor, 1]]) { const pos = [], tri = []; for (let i = 0; i < 5; i++) for (let j = 0; j < n; j++) { const face = i === 2 && (j < 2 || j >= n - 2) ? 1 : 0; if (face !== on) continue; const b = pos.length / 3; pos.push(...at(i, j), ...at(i, j + 1), ...at(i + 1, j + 1), ...at(i + 1, j)); tri.push(b, b + 1, b + 2, b, b + 2, b + 3); } g.prim({ pos, tri }, mat, { crease: 60 }); } return g;
};
export const PARTS = {
  head: [s(headShape, [0, 1.40, -.15, .20, 1.80, .15], M.skin, 'head', [1150, 300, 62], { h: .0045, crease: 180, wn: .55, face: 1, with: ['tee'] })],
  hands: [s(X.hand, [.50, .79, -.09, .78, 1.09, .13], M.skin, 'hand', [420, 76, 16], { h: .0050, crease: 180, wn: .4, grip: 1, with: ['shirt'] })],
  arms: [s(X.arms, [0, .98, -.12, .62, 1.52, .08], M.skin, 'arms', [260, 84, 24], { crease: 180, with: ['tee', 'hands'] })],
  legs: [s(X.legs, [0, -.02, -.13, .22, 1.02, .20], M.skin, 'legs', [420, 120, 34], { crease: 180, with: ['shoe'] })],
  tee: [s(X.tee, BODY, M.top, 'top', [560, 170, 46], { with: ['head', 'pants', 'arms'] })],
  ring: [s(X.teeRing, [0, 1.42, -.14, .12, 1.56, .08], M.trim, 'collar', [96, 24, 0], { h: .005, with: ['head', 'tee'] })],
  shirt: [s(X.shirt, ARM, M.top, 'top', [760, 220, 58], { with: ['head', 'pants', 'hands'] }), s(X.cuffs, [.44, 1.0, -.08, .60, 1.17, .08], M.top, 'arms', [72, 0, 0], { h: .006, with: ['hands'] })],
  collar: [s(X.collar, [0, 1.40, -.15, .13, 1.58, .12], M.top, 'collar', [210, 48, 0], { h: .0038, crease: 45, with: ['head', 'shirt'] })],
  coat: [s(X.coat, [0, .43, -.26, .62, 1.58, .22], M.top, 'coat', [1000, 280, 70], { with: ['head', 'pants', 'hands'] })],
  blazer: [s(X.blazer, [0, .74, -.24, .62, 1.58, .22], M.top, 'top', [820, 236, 60], { with: ['head', 'pants', 'hands'] })],
  lapel: [s(X.lapels, [0, 1.14, -.17, .17, 1.58, .18], M.top, 'collar', [270, 60, 0], { h: .0042, crease: 45, with: ['head', 'coat'] })],
  hoodie: [s(X.hoodie, ARM, M.top, 'top', [760, 220, 58], { with: ['head', 'pants', 'hands'] })],
  hood: [s(X.hood, [0, 1.34, -.20, .16, 1.58, .10], M.top, 'collar', [240, 60, 12], { h: .007, with: ['head', 'hoodie'] })],
  puffer: [s(X.puffer, ARM, M.top, 'top', [1100, 280, 60], { h: .0075, wn: .5, with: ['head', 'pants', 'hands'] }), s(X.high, [0, 1.44, -.16, .14, 1.62, .11], M.top, 'collar', [220, 48, 10], { h: .006, with: ['head', 'puffer'] })],
  vest: [s(X.vest, BODY, M.vest, 'top', [420, 130, 34], { with: ['head', 'pants', 'shirt'] })],
  apron: [s(X.apron, [0, .56, -.12, .30, 1.36, .20], M.cloth, 'coat', [260, 80, 24], { h: .0075, with: ['tee', 'pants'] }), belt(q => X.bibStraps([10, 5][q]), [1, 1, 0])],
  pants: [s(X.pants, LEGS, M.bottom, 'pants', [640, 180, 52], { with: ['shoe'] })],
  shorts: [s(X.shorts, LEGS, M.bottom, 'pants', [400, 110, 34], { with: ['legs'] })],
  skirt: [s(X.skirt, [0, .10, -.32, .36, 1.06, .30], M.bottom, 'skirt', [520, 150, 40], { h: .010, with: [] })],
  shoe: [s(X.shoe, [0, -.02, -.13, .18, .16, .24], M.shoe, 'shoe', [300, 76, 20], { h: .0055, crease: 60, with: ['pants'], ground: 1 }), s(X.sole, [0, -.01, -.13, .18, .05, .24], M.sole, 'shoe', [110, 34, 0], { h: .0055, crease: 40, ground: 1 })],
  pump: [s(X.pump, [0, -.02, -.13, .18, .12, .24], M.shoe, 'shoe', [240, 60, 16], { h: .0055, crease: 60, with: ['legs'], ground: 1 }), s(X.thinSole, [0, -.01, -.13, .18, .05, .24], M.sole, 'shoe', [110, 30, 0], { h: .0042, crease: 40, ground: 1 })],
  shaft: [s(X.shaft, [0, .02, -.12, .18, .26, .08], M.shoe, 'shaft', [130, 40, 12], { with: ['shoe', 'legs'] })],
  crop: [s(X.crop, WHOLE, M.hair, 'skull', [360, 100, 24], { half: false, h: .0060, with: ['head'] })],
  quiff: [s(X.quiff, WHOLE, M.hair, 'skull', [420, 110, 26], { half: false, h: .0060, with: ['head'] })],
  mop: [s(X.mop, WHOLE, M.hair, 'skull', [440, 110, 26], { half: false, h: .0062, with: ['head'] })],
  bob: [s(X.bob, WHOLE, M.hair, 'skull', [440, 116, 26], { half: false, h: .0062, with: ['head', 'tee'] })],
  long: [s(X.long, [-.20, EY - .36, -.24, .20, EY + .20, .16], M.hair, 'long', [600, 150, 32], { half: false, h: .0072, with: ['head', 'tee'] })],
  tied: [s(X.tied, WHOLE, M.hair, 'skull', [340, 96, 24], { half: false, h: .0060, with: ['head'] })],
  pony: [s(X.pony, [0, EY - .24, -.24, .08, EY + .12, -.04], M.hair, 'skull', [150, 44, 12], { h: .006, with: ['head', 'tied'] })],
  bun: [s(X.bun, [0, EY, -.16, .08, EY + .16, -.02], M.hair, 'skull', [130, 34, 10], { h: .006, with: ['head', 'tied'] })],
  afro: [s(X.afro, [-.22, EY - .16, -.22, .22, EY + .24, .20], M.hair, 'skull', [520, 130, 28], { half: false, h: .0068, with: ['head'] })],
  beard: [s(X.beard, [0, EY - .19, -.03, .10, EY + .02, .14], M.hair, 'head', [230, 60, 12], { h: .0045, with: ['head'], close: X.beardClose, fine: 820 })],
  cap: [s(X.cap_, [0, EY - .02, -.16, .14, EY + .18, .24], M.cloth, 'skull', [320, 90, 24], { h: .0050, crease: 50, with: ['head'] })],
  beanie: [s(X.beanie, HEAD, M.cloth, 'skull', [300, 84, 22], { h: .0055, with: ['head'] })],
  straw: [s(X.straw, [0, EY - .02, -.22, .22, EY + .18, .22], M.cloth, 'skull', [380, 110, 30], { h: .0060, crease: 50, with: ['head'] })],
  hard: [s(X.hard, [0, EY - .02, -.18, .16, EY + .19, .20], M.cloth, 'skull', [300, 84, 24], { h: .0055, crease: 50, with: ['head'] })],
  toque: [s(X.toque, [0, EY + .02, -.17, .16, EY + .26, .16], M.cloth, 'skull', [300, 84, 24], { h: .0060, with: ['head'] })],
  hijab: [s(X.scarfed, [0, EY - .30, -.18, .20, EY + .17, .17], M.cloth, 'long', [520, 140, 34], { h: .0068, with: ['head', 'shirt'] })],
  pack: [s(X.pack, [0, .94, -.40, .22, 1.46, -.10], M.cloth, 'pack', [300, 84, 24], { h: .009, with: ['hoodie'] }), belt(q => X.packStraps([16, 8][q]), [1, 1, 0])],
  sling: [belt(q => [X.slingStrap([26, 13, 8][q])], [1, 1, 1]), s(X.slingBag, [.14, .74, -.20, .34, 1.04, .20], M.cloth, 'sling', [130, 40, 12], { half: false, h: .008, with: ['hoodie'] })],
  wrap: [s(X.wrap, [-.14, 1.18, -.16, .14, 1.60, .20], M.cloth, 'collar', [420, 110, 24], { half: false, h: .0065, with: ['head', 'coat'] })],
  specs: [mesh(specs, 'skull', [1, 1, 0])],
  phone: [mesh(phone, 'prop', [1, 1, 0])], cup: [mesh(cup, 'prop', [1, 1, 0])], umbrella: [mesh(umbrella, 'prop', [1, 1, 1])], icecream: [mesh(icecream, 'prop', [1, 1, 0])], flowers: [mesh(flowers, 'prop', [1, 1, 1])], shopping: [mesh(shopping, 'prop', [1, 1, 1])], bag: [mesh(bag, 'prop', [1, 1, 1])], broom: [mesh(broom, 'prop', [1, 1, 1])],
  helmet: [mesh(crash, 'skull', [1, 1, 1])],
  // from here on: only for the players. Pedestrians never wear these, and src/render/people.js leaves them out of what it draws for them
  slick: [s(Y.slick, WHOLE, M.hair, 'skull', [400, 104, 24], { half: false, h: .0056, with: ['head'] })],
  side: [s(Y.side, WHOLE, M.hair, 'skull', [440, 110, 26], { half: false, h: .0056, with: ['head'] })],
  hawk: [s(Y.hawk, [0, EY - .08, -.21, .05, EY + .23, .19], M.hair, 'skull', [380, 90, 22], { h: .0048, with: ['head'] })],
  curls: [s(Y.curls, [-.16, EY - .13, -.17, .16, EY + .18, .16], M.hair, 'skull', [760, 130, 28], { half: false, h: .0054, with: ['head'] })],
  locs: [s(Y.locs, [-.16, EY - .30, -.18, .16, EY + .15, .15], M.hair, 'long', [1500, 260, 46], { half: false, h: .0046, wn: .5, with: ['head', 'tee'] })],
  braids: [s(Y.braids, [-.16, EY - .37, -.17, .16, EY + .16, .18], M.hair, 'long', [900, 180, 36], { half: false, h: .0050, wn: .5, with: ['head', 'tee'] })],
  buns: [s(Y.buns, HEAD, M.hair, 'skull', [420, 104, 26], { h: .0052, with: ['head'] })],
  waves: [s(Y.waves, [-.20, EY - .42, -.24, .20, EY + .20, .16], M.hair, 'long', [800, 170, 34], { half: false, h: .0066, with: ['head', 'tee'] })],
  fringe: [s(Y.fringe, WHOLE, M.hair, 'skull', [480, 116, 26], { half: false, h: .0056, with: ['head', 'tee'] })],
  tache: [s(Y.tache, [0, EY - .10, .04, .06, EY - .02, .15], M.hair, 'head', [120, 30, 0], { h: .0032, with: ['head'], close: Y.tacheClose })],
  goatee: [s(Y.goatee, [0, EY - .17, .02, .06, EY - .02, .15], M.hair, 'head', [240, 56, 10], { h: .0036, with: ['head'], close: Y.goateeClose })],
  cowboy: [s(Y.cowboy, [0, EY - .02, -.23, .21, EY + .21, .22], M.cloth, 'skull', [420, 116, 32], { h: .0056, crease: 50, with: ['head'] })],
  bucket: [s(Y.bucket, [0, EY - .03, -.19, .18, EY + .17, .18], M.cloth, 'skull', [380, 104, 28], { h: .0052, crease: 50, with: ['head'] })],
  beret: [s(Y.beret, WHOLE, M.cloth, 'skull', [380, 100, 26], { half: false, h: .0056, with: ['head'] })],
  phones: [s(Y.phones, [0, EY - .07, -.07, .14, EY + .17, .06], M.cloth, 'skull', [240, 70, 16], { h: .0046, crease: 50, with: ['head'] }), s(Y.pads, [0, EY - .07, -.07, .12, EY + .06, .06], M.dark, 'skull', [90, 24, 0], { h: .0046, with: ['head'] })],
  jacket: [s(Y.jacket, ARM, M.top, 'top', [820, 236, 60], { with: ['head', 'pants', 'hands'] }), s(Y.points, [0, 1.40, -.16, .14, 1.60, .13], M.top, 'collar', [240, 52, 8], { h: .0040, crease: 45, with: ['head', 'jacket'] }), s(Y.waist, [0, .84, -.20, .26, .96, .18], M.trim, 'top', [150, 40, 12], { h: .0060, with: ['pants'] }), s(Y.cuffs, [.44, .98, -.08, .62, 1.18, .08], M.trim, 'arms', [80, 20, 0], { h: .006, with: ['hands'] })],
  tank: [s(Y.tank, BODY, M.top, 'top', [460, 140, 36], { with: ['head', 'pants', 'bare'] })],
  bare: [s(Y.bare, ARM, M.skin, 'top', [560, 160, 40], { crease: 180, with: ['head'] })],
};
