// What the wheels throw up, wherever somebody drives: dust and little stones from every road, sand in the desert, leaves in the woods, blades of grass, stalks from
// the fields, spray in the rain and a splash in every puddle, powder in the snow, smoke from a tyre that slides. Pure data and maths: src/render/grit.js draws it.
import { SURF } from '../world/world.js';
import { SPAN, X0, Z0, N } from '../world/size.js';
import { clamp, lerp, smooth } from '../core/math.js';

/** Clouds and streaks: they have no edge. */
export const SOFT = { dust: 0, mist: 1, drop: 2, grain: 3 };
/** Pieces: they fly, fall, hop and lie about for a while. From maple on they are flat and flutter; the number less 4 is their picture in the sheet of src/render/grit.js. */
export const HARD = { stone: 0, clod: 1, crumb: 2, rubber: 3, maple: 4, oak: 5, birch: 6, leaf: 7, needle: 8, petal: 9, straw: 10, blade: 11 };
/** The colour of the dust, by what lies there. */
export const DUST = { road: [.60, .57, .52], town: [.57, .56, .54], dirt: [.62, .48, .33], sand: [.80, .69, .49], desert: [.74, .50, .33], red: [.70, .39, .24], salt: [.92, .91, .87], crop: [.64, .54, .36], grass: [.50, .45, .29], snow: [.76, .83, .95], mine: [.44, .38, .32] };
const STONE = { road: [.34, .32, .29], dirt: [.36, .28, .20], sand: [.56, .47, .34], desert: [.44, .28, .17], red: [.42, .21, .12], salt: [.80, .79, .75], mine: [.26, .23, .20] };
/** What lies below a tree, by kind: needles, oak, maple, birch, bushes, blossom. Each [piece, colours]. */
export const LITTER = [
  [HARD.needle, [[.22, .13, .055], [.30, .17, .07], [.10, .16, .06]]],
  [HARD.oak, [[.34, .20, .07], [.42, .29, .09], [.26, .15, .06], [.20, .25, .07]]],
  [HARD.maple, [[.60, .12, .035], [.66, .27, .05], [.68, .44, .07], [.42, .13, .05]]],
  [HARD.birch, [[.70, .51, .09], [.62, .42, .08], [.50, .44, .10]]],
  [HARD.leaf, [[.16, .25, .06], [.24, .30, .08], [.38, .31, .10]]],
  [HARD.petal, [[.92, .62, .70], [.95, .76, .81], [.96, .88, .90]]],
];
const BELOW = { spruce: 0, pine: 0, giant: 0, juniper: 0, oak: 1, maple: 2, birch: 3, poplar: 3, bush: 4, shrub: 4, fern: 4, blossom: 5 }, WEIGH = [.5, 1.1, 1.2, 1.2, .25, 5];
const BLADES = [[.07, .13, .03], [.13, .22, .05], [.30, .36, .11], [.48, .46, .18]], STALKS = [[.66, .52, .22], [.58, .44, .18], [.74, .62, .32]], EARTH = [.15, .105, .068], MUD = [.27, .20, .135], PUDDLE = [.47, .39, .30], ICE = [.90, .94, 1], SMOKE = [.86, .86, .88], RUBBER = [.022, .022, .024], SPRAY = [.80, .86, .92];
const G = 24, W = Math.ceil(SPAN / G), SLOTS = 9, H = N / 2, fr = v => v - Math.floor(v), F = Math.fround;

// the same noise as in the shaders, so that a wheel splashes where a puddle can be seen
const hash = (x, y) => { let a = fr(F(x * .1031)), b = fr(F(y * .1031)), c = a; const d = F(a * F(b + 33.33) + b * F(c + 33.33) + c * F(a + 33.33)); a = F(a + d); b = F(b + d); c = F(c + d); return fr(F(F(a + b) * c)); };
const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); return lerp(lerp(hash(i, j), hash(i + 1, j), f), lerp(hash(i, j + 1), hash(i + 1, j + 1), f), g); };
/** How deep the water stands, 0 to 1, if everything is wet. In the picture a wet road shines from .52 on (wetten() in src/render/shared.js); here only the deep places count. flat: 1 on tarmac, .6 on a track. */
export const puddle = (x, z, flat = 1) => smooth(.74, .90, noise(x * .23, z * .23) * .6 + noise(x * .9 + 7, z * .9 + 7) * .25 + flat * .25) * flat;

export class Grit {
  /** out: whoever draws it. add(hard, kind, x, y, z, over, vx, vy, vz, life, size, grow, r, g, b, a, sx, sz, ago) takes one piece or cloud: y is the ground there, over how far above it it starts, sx and sz how much the ground climbs, ago how many seconds it is old already. It says in .full how many of its places are taken, 0 to 1. */
  constructor(world, out) {
    this.w = world; this.out = out; this.R = Math.random; /** The setting: 0 nothing, 1 normal. */ this.amount = 1; /** What the computer can do. */ this.power = 1; this.wet = this.white = 0; this.full = 0; this._g = {}; /** Somebody drove into a puddle: (car, wheel, how hard) */ this.onSplash = null; /** A stone has hit the floor of a car: (car, wheel, how hard) */ this.onStone = null;
    // what kinds of trees stand in every square of the land
    const P = world.plants, T = this.T = new Uint8Array(W * W * 6), K = P ? P.species.map(s => BELOW[s] ?? -1) : []; if (P) for (let i = 0; i < P.n; i++) { const k = K[P.sp[i]]; if (k < 0 || P.scale[i] < .02) continue; const a = (P.x[i] - X0) / G | 0, b = (P.z[i] - Z0) / G | 0; if (a < 0 || b < 0 || a >= W || b >= W) continue; const c = (b * W + a) * 6 + k; if (T[c] < 255) T[c]++; }
  }
  /** What lies about at a place: o.dust and o.stone are colours, o.dusty how much of the land is blown on the road, o.leaves how many leaves there are and o.litter of which kinds. */
  look(x, z, y, o = {}) {
    const w = this.w, s = w.splat, d = o.dust ||= [0, 0, 0], e = o.stone ||= [0, 0, 0], L = o.litter ||= [0, 0, 0, 0, 0, 0]; o.x = x; o.z = z; o.dug = !!w.tunnels?.in(x, y + .5, z); o.town = !o.dug && !!w.inCity?.(x, z); const g = w.ground(x, z, y + 1, this._g); o.road = g.road; o.mine = o.dug && /mine/i.test(g.road?.name || ''); o.track = g.road?.type === 'circuit'; L.fill(0); o.leaves = 0;
    let sa = 0, de = 0, re = 0, st = 0, cr = 0, di = 0, sn = 0, gr = 0; if (!o.dug && s) { for (let k = 0; k < 5; k++) { const i = clamp((x + (k === 1 ? 15 : k === 2 ? -15 : 0) - X0) / 5 | 0, 0, H - 1), j = clamp((z + (k === 3 ? 15 : k === 4 ? -15 : 0) - Z0) / 5 | 0, 0, H - 1), q = j * H + i; sa += s.sand[q]; de += s.desert[q]; re += s.red[q]; st += s.salt[q]; cr += s.crop[q]; di += s.dirt[q]; sn += s.snow[q]; } sa /= 1275; de /= 1275; re /= 1275; st /= 1275; cr /= 1275; di /= 1275; sn /= 1275; re *= de > .1 ? 1 : .5; gr = clamp(1 - sa - de - st - cr - di - sn, 0, 1); if (o.town) { sa *= .35; cr = 0; gr = 0; } }
    o.sand = sa; o.desert = de; o.salt = st; o.crop = cr; o.snow = sn; o.dusty = clamp(sa + de * .9 + st + di * .6 + cr * .4, 0, 1);
    const mix = (to, A, p) => { let n = 0; to[0] = to[1] = to[2] = 0; for (let i = 0; i < p.length; i += 2) { const c = A[p[i]], k = p[i + 1]; if (!c || !(k > 0)) continue; n += k; for (let j = 0; j < 3; j++) to[j] += c[j] * k; } for (let j = 0; j < 3; j++) to[j] /= n; }; mix(d, DUST, [o.mine ? 'mine' : o.town ? 'town' : 'road', .5, 'sand', sa, 'desert', de * (1 - re), 'red', de * re, 'salt', st * 1.3, 'crop', cr, 'dirt', di * .7, 'grass', gr * .15, 'snow', sn]); mix(e, STONE, [o.mine ? 'mine' : 'road', .45, 'sand', sa, 'desert', de * (1 - re), 'red', de * re, 'salt', st * 1.5, 'dirt', di + cr * .5]);
    if (!o.dug) { const a = (x - X0) / G | 0, b = (z - Z0) / G | 0, T = this.T; let n = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const p = a + i, q = b + j; if (p < 0 || q < 0 || p >= W || q >= W) continue; const c = (q * W + p) * 6, k = i || j ? .45 : 1; for (let m = 0; m < 6; m++) { const v = T[c + m] * k * WEIGH[m]; L[m] += v; n += v; } } o.leaves = (1 - Math.exp(-n / 9)) * (o.town ? .5 : 1); if (n) for (let m = 0; m < 6; m++) L[m] /= n; }
    return o;
  }
  /** So many of a kind are due now; what is left over counts next time. */
  _due(S, i, rate, dt) { const k = S.due[i] + rate * dt, n = k | 0; S.due[i] = k - n; return n > 24 ? 24 : n; }
  /** A car and what it pulls, once per picture. far: metres to the nearest player. */
  car(e, dt, far) {
    if (!(dt > 0) || far > 130 || !(this.amount > 0)) return; const c = e.car; this._one(c, e.grit ||= { due: new Float32Array(SLOTS * 4), x: new Float64Array(4), z: new Float64Array(4), calm: [1, 1, 1, 1], at: { x: 1e9, z: 0 }, e }, dt, far, c.spec.kind === 'bike'); if (e.trailer) this._one(e.trailer, e.gritT ||= { due: new Float32Array(SLOTS * 4), x: new Float64Array(4), z: new Float64Array(4), calm: [1, 1, 1, 1], at: { x: 1e9, z: 0 }, e }, dt, far, false);
  }
  _one(c, S, dt, far, bike) {
    const v = c.speed, L = c.wheels; let busy = v > .5; if (!busy) for (const w of L) if (w.on && Math.abs(w.slipX || 0) > 1.5) busy = true; if (!busy) { S.old = false; return; }
    const o = S.at, p = c.p; if ((p[0] - o.x) ** 2 + (p[2] - o.z) ** 2 > 20) { this.look(p[0], p[2], p[1], o); o.roof = !o.dug && !!this.w.roofs?.over(p[0], p[1] + .3, p[2]); }
    const mine = S.e.kind === 'player', near = 1 - smooth(26, 70, far), room = mine ? clamp((1.08 - this.full) * 4, .25, 1) : clamp((.96 - this.full) * 2.4, .05, 1) /* when it gets crowded the players come first */, k = this.amount * this.power * room ** Math.max(1, this.amount * 1.1); S.soft = k * (mine ? 1 : 1 - .8 * smooth(18, 110, far)); S.hard = k * near; /* whoever drives behind somebody still has to see the road: the clouds of the others are thinner and stay low, and more of them at a higher level of graphics are not thicker in all */ S.thin = (mine ? 1 : .55) / Math.sqrt(Math.max(.5, this.power * Math.min(1, this.amount))); S.low = mine ? 1 : .68; S.dry = o.dug || o.roof; S.near = far < 60;
    const f = c.f, n = Math.hypot(f[0], f[2]) || 1; S.fx = f[0] / n; S.fz = f[2] / n; S.v = v; S.vf = c.v[0] * S.fx + c.v[2] * S.fz;
    for (let i = 0; i < L.length && i < 4; i += bike ? 2 : 1) { const w = L[i]; if (w.on === false) { S.x[i] = NaN; continue; } this._wheel(c, S, i, w, o, dt, bike); S.x[i] = w.cx; S.z[i] = w.cz; } S.old = true;
  }
  /** One wheel on whatever is below it. */
  _wheel(c, S, i, w, o, dt, bike) {
    const v = S.v, rear = i > 1, s = w.surf, hard = s === SURF.asphalt || s === SURF.concrete, wet = S.dry ? 0 : this.wet, white = s === SURF.snow ? 1 : S.dry ? 0 : this.white, spin = w.slipX || 0, side = w.slipY || 0, sp = Math.hypot(spin, side), R = this.R, big = clamp((c.k.wheel[i]?.R || .33) / .33, .75, 1.8) * (bike ? .8 : 1), go = smooth(.5, 9, v), back = rear ? 1 : .55, dry = clamp(1 - wet * 1.6, 0, 1) * (1 - white); if (!(S.old && Math.abs(w.cx - S.x[i]) < 7 && Math.abs(w.cz - S.z[i]) < 7)) { S.x[i] = w.cx; S.z[i] = w.cz; }
    S.w = w; S.i = i; S.dt = dt; S.lift = 0; S.spin = spin; S.side = side; S.big = big; S.c = c; S.sx = w.ny ? -w.nx / w.ny : 0; S.sz = w.ny ? -w.nz / w.ny : 0; S.wide = (c.k.wheel[i]?.F ? c.spec.dims.tyreWF : c.spec.dims.tyreWR) || .22;
    if (s === SURF.water) { this._drops(S, 0, (14 + 5 * v) * go * back, SPRAY, .016, .55, 1.5 + .11 * v, 1.2); this._cloud(S, 1, (5 + 1.5 * v) * go * back, SOFT.mist, SPRAY, .16, .2, 1.9, .7, .9 + .03 * v, .4, 1); return; }
    if (hard) {
      // every road has some dust on it: more at the edge, and where the land blows over
      let edge = 0; const r = o.road; if (r && !o.town) { const q = this.w.nearest(w.cx, w.cz, this._q ||= {}, w.cy + .5); if (q.road) edge = smooth(.66, .98, Math.abs(q.u) / q.road.hw); }
      const d = (.90 + .5 * edge + .7 * o.dusty) * dry * (o.dug ? .6 : 1);
      if (d > .02) { this._cloud(S, 0, (7 + 1.15 * v) * go * d * back, SOFT.dust, o.dust, .13 + .08 * o.dusty + .05 * edge, .13, .9 + .5 * o.dusty, 1.0, .36 + .012 * v, .42, .5); this._pieces(S, 1, (4 + .95 * v) * go * (.65 + 1.0 * edge + .5 * o.dusty) * dry * back, HARD.stone, o.stone, .011, .026, 1.3, .9 + .060 * v, .6); if (S.near && this.onStone && R() < (4 + .95 * v) * go * dry * .006 * dt) this.onStone(S.e, w, clamp(v / 50, .1, .8)); this._drops(S, 2, (.9 + 2.2 * (o.dug ? 0 : o.sand + o.desert * .8 + o.salt)) * v * go * dry * back, o.dust, .0065, .5, .6 + .040 * v, .7, SOFT.grain); }
      if (o.track && dry > .3) this._pieces(S, 3, ((.4 + .07 * v) * go + 1.6 * Math.min(sp, 9)) * back, HARD.rubber, RUBBER, .007, .014, 1.2, .6 + .04 * v, .5);
      const slide = Math.min(1.6, Math.max(0, (w.slip || 0) - .95)); if (white < .5 && (slide > .05 && sp > 2.6 && v > 1 || spin > 5)) { const k = Math.min(1, sp / 13) * (1 - wet * .8), m = smooth(0, 9, v); this._cloud(S, 4, 54 * k * (rear ? 1 : .7) * (.42 + .58 * m), SOFT.dust, SMOKE, (.30 * k + .05) * (.62 + .38 * m), .26, 2.5, 1.7, .7, .22, .8); } /* who stands on the spot with spinning wheels still wants to see something */
    } else if (s === SURF.grass) {
      const crop = o.crop > .4, sl = Math.min(sp, 10), q = crop ? 1.5 : 1; S.lift = crop ? .55 : 0; /* corn stands high: only what comes out at the top can be seen */
      if (white < .5) { this._pieces(S, 1, ((4 + .95 * v) * go + 5 * sl) * back * (1 - white), crop ? HARD.straw : HARD.blade, crop ? STALKS : BLADES, .045, .095, 2.1, (1.5 + .070 * v) * q, 1.0); this._pieces(S, 3, ((2.5 + .55 * v) * go + 5 * sl) * back * (1 + wet) * (1 - white) * (crop ? .4 : 1), HARD.clod, EARTH, .012, crop ? .022 : .036, 1.7, 1.2 + .065 * v, .8); }
      this._cloud(S, 0, ((6 + .9 * v) * go + 16 * Math.min(1, sp / 9)) * back * dry, SOFT.dust, crop ? DUST.crop : o.dusty > .25 ? o.dust : DUST.grass, crop ? .20 : .15, .24, 1.8, 1.4, .8 + .014 * v, .34, .8); S.lift = 0;
    } else {
      const sand = s === SURF.sand || s === SURF.salt, sl = Math.min(sp, 12), C = s === SURF.sand ? DUST.sand : s === SURF.salt ? DUST.salt : s === SURF.gravel ? o.dust : o.dusty > .35 ? o.dust : DUST.dirt;
      this._cloud(S, 0, ((9 + 1.3 * v) * go + 26 * Math.min(1, sp / 9)) * back * dry, SOFT.dust, C, .20, .25, 1.9, 1.6, .75 + .018 * v, .34, .9); if (sand) this._drops(S, 2, ((16 + 3.4 * v) * go + 12 * sl) * back * dry, C, .009, .8, 1.5 + .075 * v, 1.1, SOFT.grain); else { const n = ((4 + 1.25 * v) * go + 6 * sl) * back * (1 - white); this._pieces(S, 1, n, HARD.stone, o.stone, .011, .029, 1.7, 1.2 + .075 * v, .8); if (S.near && this.onStone && R() < n * .03 * dt) this.onStone(S.e, w, clamp(v / 40 + sp / 20, .1, 1)); }
      if (wet > .15 && white < .3) { /* mud */ this._pieces(S, 3, ((3 + .75 * v) * go + 5 * sl) * back * wet, HARD.clod, MUD, .009, .028, 1.4, 1.1 + .065 * v, .8); this._drops(S, 5, ((8 + 2.6 * v) * go + 6 * sl) * back * wet, MUD, .008, .6, 1.1 + .065 * v, .9, SOFT.grain); this._cloud(S, 6, ((4 + .95 * v) * go + 12 * Math.min(1, sp / 9)) * back * wet, SOFT.mist, PUDDLE, .15, .18, 1.5, .75, .7 + .025 * v, .44, .8); }
    }
    if (white > .25) { const k = white * (hard ? 1 : 1.5); this._cloud(S, 6, ((7 + .95 * v) * go + 16 * Math.min(1, sp / 8)) * k * back, SOFT.dust, DUST.snow, .15 * Math.min(1, .5 + v / 50), .2, 1.7, 1.2, .55 + .016 * v, .40, .8); this._pieces(S, 7, ((2 + .42 * v) * go + 3 * Math.min(sp, 10)) * k * back, HARD.crumb, ICE, .008, .020, 1.3, .9 + .05 * v, .7); }
    else if (wet > .12 && hard) { // spray, and a splash where a puddle is
      const q = S.near ? puddle(w.cx, w.cz) * smooth(.25, .8, wet) : 0, k = wet * (1 + 1.3 * q); this._cloud(S, 5, (5 + 1.25 * v) * go * k * (rear ? 1 : .7), SOFT.mist, SPRAY, .05 + .09 * Math.min(1, v / 45), .15, 1.3 + .012 * v, .62, .55 + .035 * v, .50, .7); this._drops(S, 2, (10 + 3.2 * v) * go * k * (rear ? 1 : .8), SPRAY, .0048, .5, .9 + .075 * v, .7); if (q > .55) { if (S.calm[i] > .8 && v > 5) { this._splash(S, w, clamp(v / 30, .25, 1.2)); this.onSplash?.(S.e, w, clamp(v / 35, .1, 1)); } S.calm[i] = 0; } else S.calm[i] += dt; /* not one after the other */
    }
    if (o.leaves > .02 && rear && S.hard > 0) this._leaves(S, 8, 2.0 * v * go * o.leaves * (1 - .85 * white) * (1 - .55 * wet), o);
  }
  /** Where along the last bit of its way it came off the wheel: sets S.px, S.pz and S.ago. */
  _spot(S) { const R = this.R, q = R(), w = S.w, i = S.i, t = Math.sign(S.vf) || 1, r = (S.c.k.wheel[i]?.R || .33) * (.25 + .45 * R()) * (S.spin > 3 ? 1 : t), u = (R() - .5) * S.wide; S.ago = q * S.dt; S.px = lerp(w.cx, S.x[i], q) - S.fx * r + S.fz * u; S.pz = lerp(w.cz, S.z[i], q) - S.fz * r - S.fx * u; }
  /** rate: a second. a: how thick. size and how much it grows, life, how fast it rises, how much of the car's speed it takes along, how far it scatters. */
  _cloud(S, slot, rate, kind, col, a, size, grow, life, up, carry, wide) {
    const R = this.R, v = S.c.v, w = S.w, big = S.big; for (let n = this._due(S, S.i * SLOTS + slot, rate * S.soft, S.dt); n > 0; n--) { this._spot(S); const k = carry * (.6 + .8 * R()), t = S.spin > 0 ? S.spin * .26 : S.spin * .10, b = .92 + .16 * R(), j = S.side * (.16 + .2 * R()); this.out.add(0, kind, S.px, w.cy, S.pz, size * .35 * big + S.lift, v[0] * k - S.fx * t + S.fz * j + (R() - .5) * 2 * wide, up * S.low * (.45 + 1.1 * R()), v[2] * k - S.fz * t - S.fx * j + (R() - .5) * 2 * wide, life * (.65 + .7 * R()), size * big * (.8 + .4 * R()), grow * big * S.low * (.75 + .5 * R()), col[0] * b, col[1] * b, col[2] * b, Math.min(.9, a * S.thin * (.75 + .5 * R())), S.sx, S.sz, S.ago); }
  }
  /** Drops of water, and grains of sand that fly just like them. */
  _drops(S, slot, rate, col, size, life, up, wide, kind = SOFT.drop) {
    const R = this.R, v = S.c.v, w = S.w, out = S.i % 2 ? -1 : 1; for (let n = this._due(S, S.i * SLOTS + slot, rate * S.soft * (S.near ? 1 : .3), S.dt); n > 0; n--) { this._spot(S); const k = .12 + .62 * R() * R(), t = S.spin > 0 ? S.spin * (.2 + .5 * R()) : 0, j = S.side * (.2 + .4 * R()) + out * (R() - .25) * (.4 + .045 * S.v) * wide, b = .85 + .3 * R(); this.out.add(0, kind, S.px, w.cy, S.pz, .03 + .10 * R(), v[0] * k - S.fx * t + S.fz * j + (R() - .5) * wide, up * (.25 + 1.25 * R()), v[2] * k - S.fz * t - S.fx * j + (R() - .5) * wide, life * (.6 + .8 * R()), size * S.big * (.6 + .9 * R()), 0, col[0] * b, col[1] * b, col[2] * b, kind === SOFT.drop ? .55 : .8, S.sx, S.sz, S.ago); }
  }
  /** Pieces that come off the tyre: with the wheel at first, and the other way when it spins. col: one colour, or several to choose from. */
  _pieces(S, slot, rate, kind, col, s0, s1, life, up, wide) {
    const R = this.R, v = S.c.v, w = S.w, flat = kind >= HARD.maple; for (let n = this._due(S, S.i * SLOTS + slot, rate * S.hard, S.dt); n > 0; n--) { this._spot(S); const k = .10 + .68 * R(), t = S.spin > 0 ? S.spin * (.25 + .6 * R()) : S.spin * .15 * R(), j = S.side * (.25 + .5 * R()) + (R() - .5) * 2 * wide, c = typeof col[0] === 'number' ? col : col[R() * col.length | 0], b = kind === HARD.stone ? .45 + 1.35 * R() * R() : .72 + .56 * R(), q = Math.abs(S.spin) * .10 + Math.abs(S.side) * .12; this.out.add(1, kind, S.px, w.cy, S.pz, .015 + .05 * R() + S.lift, v[0] * k - S.fx * t + S.fz * j, (up + q) * (.25 + 1.15 * R()), v[2] * k - S.fz * t - S.fx * j, life * (.7 + .8 * R()), lerp(s0, s1, R() ** 1.7) * Math.sqrt(S.big), flat ? 1 : 0, c[0] * b, c[1] * b, c[2] * b, 1, S.sx, S.sz, S.ago); }
  }
  /** Leaves do not stick to a tyre: the air behind the car lifts them, and they take their time to come down. */
  _leaves(S, slot, rate, o) {
    const R = this.R, v = S.c.v, w = S.w, pace = Math.min(1, S.v / 26); for (let n = this._due(S, S.i * SLOTS + slot, rate * S.hard, S.dt); n > 0; n--) {
      let q = R(), m = 0; while (m < 5 && (q -= o.litter[m]) > 0) m++; const [kind, L] = LITTER[m], c = L[R() * L.length | 0], b = .75 + .5 * R(), k = .35 + .62 * R(), u = (S.i % 2 ? -1 : 1) * (R() - .45) * 1.1, a = (R() - .5) * 3.8; this._spot(S); S.px += S.fz * u; S.pz -= S.fx * u; const needle = kind === HARD.needle;
      this.out.add(1, kind, S.px, w.cy, S.pz, .02 + .05 * R(), v[0] * k + S.fz * a + (R() - .5), (needle ? .9 : 1.2) + (needle ? 1.8 : 4.2) * pace * R(), v[2] * k - S.fx * a + (R() - .5), (needle ? 1.8 : 3.0) + 2.4 * R(), kind === HARD.petal ? .020 + .012 * R() : needle ? .034 + .026 * R() : .042 + .038 * R(), 1, c[0] * b, c[1] * b, c[2] * b, 1, S.sx, S.sz, S.ago);
    }
  }
  /** Into a puddle: a sheet of water to both sides, most of it outwards. */
  _splash(S, w, k) {
    const R = this.R, v = S.c.v, n = Math.round(95 * k * S.soft), m = Math.round(38 * k * S.soft), out = S.i % 2 ? -1 : 1; for (let j = 0; j < n + m; j++) { const d = R() < .74 ? out : -out, h = R(), s = d * (1.4 + 4.6 * (1 - h * .6)) * k, f = .28 + .55 * R(), x = w.cx + S.fz * d * .12 + S.fx * (R() - .3) * .5, z = w.cz - S.fx * d * .12 + S.fz * (R() - .3) * .5, up = (1.3 + 3.6 * h) * k; /* a fan: what goes up steeply does not go far */
      if (j < n) this.out.add(0, SOFT.drop, x, w.cy, z, .03, v[0] * f + S.fz * s, up, v[2] * f - S.fx * s, .55 + .5 * R(), .007 + .009 * R(), 0, SPRAY[0], SPRAY[1], SPRAY[2], .85, S.sx, S.sz, 0); else this.out.add(0, SOFT.mist, x, w.cy, z, .1, v[0] * f * 1.1 + S.fz * s * .8, up * .9, v[2] * f * 1.1 - S.fx * s * .8, .38 + .36 * R(), .15, .95 * k + .25, SPRAY[0], SPRAY[1], SPRAY[2], .46, S.sx, S.sz, 0); }
  }
  /** Down again after a jump. down: metres a second. */
  land(e, down, far = 0) {
    const c = e.car, S = e.grit; if (!S || far > 90 || !(this.amount > 0) || down < 1) return; const k = clamp(down / 7, .15, 1.3), R = this.R, o = this.look(c.p[0], c.p[2], c.p[1], S.at), q = this.amount * this.power; for (let i = 0; i < c.wheels.length; i += c.spec.kind === 'bike' ? 2 : 1) {
      const w = c.wheels[i]; if (!w.on) continue; const hard = w.surf === SURF.asphalt || w.surf === SURF.concrete, white = w.surf === SURF.snow ? 1 : o.dug ? 0 : this.white, wet = o.dug ? 0 : this.wet * (1 - white), C = white > .4 ? DUST.snow : w.surf === SURF.sand ? DUST.sand : w.surf === SURF.grass ? DUST.grass : hard || o.dusty > .35 ? o.dust : DUST.dirt, n = Math.round((hard ? 7 : 13) * k * q), sx = w.ny ? -w.nx / w.ny : 0, sz = w.ny ? -w.nz / w.ny : 0;
      for (let j = 0; j < n; j++) { const a = (j + R()) / n * 6.283, s = (1.5 + 2.2 * R()) * k; this.out.add(0, wet > .4 ? SOFT.mist : SOFT.dust, w.cx, w.cy, w.cz, .1, c.v[0] * .3 + Math.sin(a) * s, .3 + .7 * R() * k, c.v[2] * .3 + Math.cos(a) * s, .8 + .8 * R(), .22, hard ? 1.1 : 1.9, ...(wet > .4 ? SPRAY : C), (hard ? .13 : .2) * (.6 + .5 * k), sx, sz, 0); }
      for (let j = Math.round((hard ? 4 : 11) * k * q); j > 0; j--) { const a = R() * 6.283, s = (.8 + 2.6 * R()) * k, kind = white > .4 ? HARD.crumb : w.surf === SURF.grass ? HARD.clod : HARD.stone, D = white > .4 ? ICE : w.surf === SURF.grass ? EARTH : o.stone; this.out.add(1, kind, w.cx, w.cy, w.cz, .03, c.v[0] * .35 + Math.sin(a) * s, (1 + 2.6 * R()) * k, c.v[2] * .35 + Math.cos(a) * s, 1 + R(), .010 + .014 * R(), 0, D[0], D[1], D[2], 1, sx, sz, 0); }
    }
  }
}
