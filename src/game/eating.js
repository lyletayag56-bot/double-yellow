// Eating and drinking: how things are held, how they get to the mouth and back, one bite after the other. What the figures do with it is in src/render/people.js (feeding), what it
// looks like in src/render/food.js; what somebody has on them, and where it came from, in src/ui/meals.js. Everything is planned in metres, x to the left of whoever eats,
// y up, z ahead. No DOM, no three.js.
import { shape, gone } from './bites.js';

const { PI, sin, cos, min, max, abs } = Math, clamp = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Bites, sips and spoonfuls there are in one of these, and where somebody is after u of them. */
export const portions = f => f.n * f.b, whereIn = (f, u) => ({ i: min(f.n - 1, Math.floor(u / f.b)), b: u >= portions(f) ? f.b : u % f.b, left: clamp(1 - u / portions(f), 0, 1) });

/** How long things take, in seconds: dip, the hand goes to the plate; up, to the mouth; stay there; down again; chew, before the next one. at: when in stay it is bitten off. */
const TIME = {
  bite: { dip: 0, up: .40, stay: .26, at: .10, down: .42, chew: 1.5 }, pick: { dip: .34, up: .40, stay: .18, at: .08, down: .32, chew: 1.0 }, fork: { dip: .38, up: .46, stay: .22, at: .10, down: .36, chew: 1.2 }, spoon: { dip: .40, up: .52, stay: .26, at: .12, down: .36, chew: .8 }, sticks: { dip: .42, up: .46, stay: .34, at: .12, down: .36, chew: 1.1 },
  sip: { dip: 0, up: .50, stay: 1.05, at: .55, down: .48, chew: .9 }, straw: { dip: 0, up: .44, stay: .95, at: .55, down: .42, chew: .9 }, lick: { dip: 0, up: .42, stay: .62, at: .34, down: .42, chew: 1.1 },
};
/** How hands hold things: elbow out, forearm turned, wrist bent, wrist tilted, how closed. */
const H = { cup: [.30, .05, .02, 0, .74], cupUp: [.36, .20, .10, 0, .74], side: [.55, .10, .05, 0, .42], sideUp: [.44, .10, .15, 0, .42], pinch: [.40, .55, .10, 0, .62], pinchUp: [.38, .35, .30, 0, .62], tube: [.35, .10, .05, 0, .80], tubeUp: [.38, .30, .25, 0, .80], fork: [.45, .75, .05, 0, .92], forkUp: [.44, .55, .25, 0, .92], under: [.25, -1.05, -.10, 0, .16], bowl: [.35, -.85, .05, 0, .30], bowlUp: [.42, -.55, .15, 0, .30], tray: [.20, -.55, .10, 0, .62], ends: [.55, .35, .05, 0, .78], endsUp: [.50, .30, .20, 0, .78], tip: [.45, .60, .15, 0, .58], tipUp: [.42, .45, .35, 0, .58] };
const both = (r, y, z, a = 'side', b = 'sideUp') => ({ R: { p: [-r, y, z], h0: H[a], h1: H[b] }, L: { p: [r, y, z], h0: H[a], h1: H[b] } });
/** Cups and cans: how wide, how high, and where the hand goes. */
const CUP = { mug: f => [f.o.small ? .029 : f.o.tall ? .040 : .044, f.o.small ? .050 : f.o.tall ? .088 : .058], pot: () => [.042, .052], paper: () => [.040, .114], glass: f => f.o.pint ? [.042, .148] : [.034, .122], iced: () => [.042, .124], can: f => f.o.slim ? [.0275, .146] : [.033, .116], bottle: () => [.014, .198], carton: () => [.023, .108], miso: () => [.058, .052] };
/** How high something flat is, for the height of the mouth. */
const HIGH = { burger: .086, calzone: .046, loaf: .084, naan: .012, garlic: .016, samosa: .038, pizza: .010, toast: .024, jam: .042, scone: .046, creamtea: .028, sandwich: .036, toastie: .027, egg: .043, muffin: .062, cookie: .012, apple: .068, rice: .030, pastry: .040, taco: 0, donut: .034, six: .034, croissant: .036 };

/** What is in the hand after u bites, and where it is when it is not at the mouth: { R, L, tip, a0, a1, c0 }, see feeding() in src/render/people.js. */
export function grip(f, u) {
  const w = whereIn(f, u), g = f.grip, s = shape(f); if (g === 'cup') { const [r, h] = CUP[f.kind](f), e = 1 - w.left, straw = f.how === 'straw', neck = f.kind === 'bottle', wide = neck ? .032 : r; return { R: { p: [-wide * .96, h * (neck ? .30 : .44), .006], h0: H.cup, h1: H.cupUp }, tip: straw ? f.kind === 'carton' ? [-.006, h + .050, .003] : [.003, h + .060, .006] : [0, h, -r + .002], a0: [0, .06, 0], a1: straw ? [.10, -.10 - .18 * e, 0] : [0, -.42 - (neck ? .95 : .80) * e, 0], c0: [-.125, -.145 - h * .25, .300] }; }
  if (g === 'bowl') { const [r, h] = CUP.miso(); return { ...both(r * .92, h * .45, .006, 'bowl', 'bowlUp'), tip: [0, h, -r + .002], a0: [0, 0, 0], a1: [0, -.38 - .7 * (1 - w.left), 0], c0: [0, -.13, .300] }; }
  if (g === 'tube' && s) { const z0 = -s.l / 2 + s.l * gone(f, w.b) * (f.kind === 'banana' ? .74 : .94), flat = f.kind === 'roll', back = f.kind === 'cone' ? .040 : f.kind === 'lolly' || f.kind === 'choc' ? .052 : f.kind === 'skewer' ? .075 : s.l * .26, r = f.kind === 'cone' ? .018 : f.kind === 'lolly' || f.kind === 'choc' ? .007 : f.kind === 'skewer' ? .006 : s.r, up = f.kind === 'cone' || f.kind === 'lolly' ? 1.25 : flat ? .55 : .95; const z = f.kind === 'cone' ? coneTop(w.b) : f.kind === 'skewer' ? -s.l / 2 + .016 + w.b * .0265 : f.kind === 'lolly' ? -.050 + .078 * gone(f, w.b) * .92 : f.kind === 'choc' ? -.050 + .084 * gone(f, w.b) : z0; return { R: { p: [-r * .92, -r * .25, back], h0: H.tube, h1: H.tubeUp }, tip: [0, f.kind === 'banana' ? -.010 : 0, z + .004], a0: [.12, up, 0], a1: [.18, f.kind === 'cone' ? .85 : f.kind === 'lolly' ? .55 : flat ? .12 : .42, 0], c0: [-.095, -.115, .285] }; }
  if (g === 'ends') { const l = s.l / 2 + (f.kind === 'corn' ? .012 : 0), x = f.kind === 'corn' ? ((w.b / f.b * 2) % 1 - .5) * s.l * .86 : lerp(.050 - .0998 * (1 - w.b / f.b), .050, .18); return { ...both(l, 0, .004, 'ends', 'endsUp'), tip: [x, .002, -s.r], a0: [0, 0, 0], a1: [0, 0, 0], c0: [0, -.085, .300] }; }
  const hi = HIGH[f.kind] || .03; if (f.kind === 'croissant') { const t = w.b ? gone(f, w.b) * .94 : 0, a = -1.55 + t * 3.1; return { R: { p: [.030, .016, .010], h0: H.pinch, h1: H.pinchUp }, tip: [sin(a) * .050, .018, -.038 + cos(a) * .050], a0: [.5, -.1, 0], a1: [1.15 - t * 1.3, 0, 0], c0: [-.090, -.085, .295] }; }
  if (f.kind === 'donut' || f.kind === 'six') { const n = f.b, a = w.b ? PI * (.16 + .78 * (w.b - 1) / (n - 1)) : 0, lean = w.b ? .22 * (w.b % 2 ? 1 : -1) : 0, q = w.b ? a + lean : 0; return { R: { p: [-.010, .004, .034], h0: H.pinch, h1: H.pinchUp }, tip: [-sin(q) * .0275, .0165, -cos(q) * .0275 - (w.b ? 0 : .017)], a0: [0, -.25, 0], a1: [q * .8, -.05, 0], c0: [-.090, -.085, .300] }; }
  const m = s ? s.B.at(w.b).m : [0, 0]; if (f.kind === 'taco') return { R: { p: [.006, 0, .030], h0: H.tip, h1: H.tipUp }, tip: [.030, 0, m[1] + .006], a0: [.15, .10, PI / 2 - .35], a1: [.15, .05, PI / 2 - .75], c0: [-.080, -.080, .300] };
  const tip = [m[0], hi * .48, m[1] + .007]; if (g === 'both') { const r = f.kind === 'burger' ? .060 : f.kind === 'loaf' ? .092 : .088; return { ...both(r, hi * .42, f.kind === 'burger' ? .006 : .022), tip, a0: [0, -.28, 0], a1: [0, .02, 0], c0: [0, -.075 - hi * .2, .315] }; }
  const R = { pizza: [-.012, -.004, .050], naan: [-.016, .002, .074], garlic: [-.010, .004, .034], toast: [-.014, .006, .036], sandwich: [-.016, .012, .030], toastie: [-.016, .010, .034], samosa: [-.008, .012, .024], rice: [-.010, .012, .024], pastry: [-.014, .016, .030], apple: [-.030, .030, .020], egg: [-.014, .018, .016], muffin: [-.026, .020, .014], jam: [-.026, .018, .020], scone: [-.022, .020, .016] }[f.kind] || [-.018, .004, .020]; return { R: { p: R, h0: H.pinch, h1: H.pinchUp }, tip, a0: [0, f.kind === 'pizza' ? -.10 : -.22, 0], a1: [0, f.kind === 'pizza' || f.kind === 'naan' ? .10 : 0, 0], c0: [-.085, -.080, .300] };
}
const coneTop = b => b < 4 ? -.082 + b * .008 : b < 7 ? -.040 + (b - 4) * .006 : -.018 + (b - 7) * .022;
/** Where the hand has the cutlery, and how it is turned on the plate and at the mouth. tip: the point that goes in. */
const TOOLS = { fork: { p: [0, .004, .115], a0: [-.55, .72, 0], a1: [-.50, .06, 0], h: ['fork', 'forkUp'] }, spoon: { p: [0, .008, .112], a0: [-.60, .55, 0], a1: [-.55, -.02, 0], h: ['fork', 'forkUp'] }, sticks: { p: [0, 0, .150], a0: [-.50, .85, 0], a1: [-.50, .22, 0], h: ['tip', 'tipUp'] }, fingers: { p: [-.012, .012, .052], a0: [-.35, .70, 0], a1: [-.30, .10, 0], h: ['tip', 'tipUp'] } };
/** How high the food in a plate or box is, how far the bite is from its middle, and how wide the plate is, for the hand that holds it. */
const DISH = { fries: [.078, .016, .036, .5], rings: [.040, .03, .088], nachos: [.045, .03, .088], edamame: [.034, .02, .066], bag: [.120, .012, .050, .5], curry: [.030, .045, .110], salad: [.050, .03, .088], poke: [.046, .03, .082], soup: [.036, .02, .080], ramen: [.050, .03, .092], nigiri: [.020, .05, .090], sushi: [.018, .05, .090], gyoza: [.016, .03, .105], box: [.044, .03, .080], cake: [.045, .01, .095], plate: [.020, .05, .130], pancakes: [.052, .02, .115], pie: [.048, .03, .076], cocktail: [.094, .01, .034, 1], peas: [.028, .01, .040], sundae: [.122, .008, .036, 1], tub: [.072, .012, .044], waffle: [.040, .02, .115], affogato: [.040, .008, .034], yoghurt: [.062, .010, .036] };
const dishOf = f => f.o.cup ? [.082, .012, .044] : f.kind === 'salad' && f.o.as === 'slaw' ? [.034, .012, .042] : DISH[f.kind] || [.02, .02, .09];
/** Somebody who walks holds the plate with the left hand: under it, or round it where it is slim. */
const plateHold = f => { const [h, , r, slim] = dishOf(f), low = slim || r < .060; return low ? { L: { p: [r * .95, h * (slim === 1 ? .28 : .40), .004], h0: H.cup }, c0: [.070, -.100 - h * .55, .300] } : { L: { p: [r * .25, -.022, .010], h0: H.under }, c0: [.060, -.115, .300 + max(0, r - .09) * .5] }; };
/** For things carried in the other hand: everything the other way round. */
const flip = g => { const m = h => h && { ...h, p: [-h.p[0], h.p[1], h.p[2]] }, a = v => [-v[0], v[1], -v[2]]; return { ...g, R: m(g.L), L: m(g.R), tip: [-g.tip[0], g.tip[1], g.tip[2]], a0: a(g.a0), a1: a(g.a1), c0: [-g.c0[0], g.c0[1], g.c0[2]] }; };

const PICK = .46, LAY = .40, REACH = .34; // seconds: picking a piece up, putting it down, reaching for a cup
/** Somebody eats one thing. Call feed() before the figure is drawn. */
export class Eater {
  constructor() { this.f = null; this.u = 0; this.k = 0; this.t = 0; this.st = ''; this.on = 0; this.chew = 0; this.queue = 0; this.wait = 1.2; this.time = 0; this.table = false; /* does it stand in front of them, or do they carry it */ this.held = false; /* is the piece in their hand */ this.away = false; /* hands needed for something else */ this.spot = [0, 0]; this.holds = { things: [], on: 0, nod: 0, lean: 0, mouth: 0, k: 0, piece: null, tool: null, plate: null }; }
  get busy() { return !!this.st; }
  get done() { return !this.f || this.u >= portions(this.f); }
  get cup() { return this.f?.grip === 'cup' || this.f?.grip === 'bowl'; }
  /** Begin with this, after u bites. table: it stands on a table. Carried things are in the hand at once. */
  take(f, u = 0, table = false) { this.f = f; this.u = u; this.st = ''; this.k = this.t = this.chew = this.queue = 0; this.wait = .8; this.table = table; this.held = !table && !(f.grip && f.keep && !this.cup); this.old = null; this._aim(); }
  drop() { this.f = null; this.st = ''; this.k = this.queue = this.chew = 0; this.held = false; }
  /** Put down what is in the hand, on the table. Gives false when there is nothing to put down. */
  lay() { if (!this.f || !this.held || this.st || this.cup || !this.f.grip) return false; this.st = 'lay'; this.t = 0; this.queue = 0; return true; }
  /** The next bite, please. */
  go() {
    const f = this.f; if (!f || this.done) return false; if (this.st) { if (this.st !== 'dip' && this.st !== 'up' && this.st !== 'pick') this.queue = 1; return true; } this.t = 0; if (f.grip && !this.cup && !this.held) { this.st = 'pick'; this.queue = 1; return true; } this.st = this._dip() ? 'dip' : 'up'; this.chew = 0; return true;
  }
  _dip() { return this.cup ? this.table ? REACH : 0 : TIME[this.f.how].dip; }
  _aim() { const a = this.u * 2.4 + 1, d = dishOf(this.f || { o: {} })[1]; this.spot = [sin(a) * d, cos(a) * d * .6]; }
  _next() { this.st = ''; this.t = 0; this.k = 0; if (this.queue) { this.queue = 0; this.go(); } }
  /** One moment. auto: eat on without being asked. slow: how leisurely. Gives true when something has just been bitten off. */
  update(dt, auto = false, slow = 1) {
    this.time += dt; this.on += clamp((this.f && !this.away ? 1 : 0) - this.on, -dt * 4, dt * 4); const f = this.f; if (!f) return false; const T = TIME[f.how]; if (this.chew > 0) this.chew = max(0, this.chew - dt); if (!this.st) { if (auto && !this.done && (this.wait -= dt) <= 0) this.go(); return false; } this.t += dt;
    switch (this.st) {
      case 'pick': if (this.t >= PICK) { this.held = true; this._next(); } return false;
      case 'lay': if (this.t >= (this.cup ? REACH : LAY)) { this.held = false; this._next(); } return false;
      case 'dip': if (this.t >= this._dip()) { this.st = 'up'; this.t = 0; this.held = true; } return false;
      case 'up': this.k = min(1, this.t / T.up); if (this.t >= T.up) { this.st = 'stay'; this.t = 0; this.k = 1; this.bit = false; } return false;
      case 'stay': { let b = false; if (!this.bit && this.t >= T.at) { this.bit = b = true; this.old = f.grip ? grip(f, this.u).tip : null; this.u++; this.chew = T.chew; if (f.grip && !this.cup && this.u % f.b === 0) this.held = false; /* that was all of this piece */ } if (this.t >= T.stay) { this.st = 'down'; this.t = 0; } return b; }
      default: this.k = max(0, 1 - this.t / T.down); if (this.t >= T.down) { this.old = null; this._aim(); this.wait = (T.chew * .5 + .5 + 1.1 * abs(sin(this.u * 7.3))) * slow; if (this.cup && this.table) { this.st = 'lay'; this.t = 0; this.k = 0; } else this._next(); } return false;
    }
  }
  /** What the hands do just now, as p.feed wants it. at: { x, y, z } of the dish in the frame of the seat, when there is a table. left: with the other hand, because the right one is busy. one: with the right one alone, at the wheel. */
  feed(at = null, left = false, one = false) {
    const F = this.holds, f = this.f, k = this.k; F.on = this.on; F.k = k; F.things.length = 0; F.piece = F.tool = F.plate = null; if (!f) { F.nod = F.lean = F.mouth = 0; return this.on > 0 ? F : null; } const T = TIME[f.how], cup = this.cup, drink = f.how === 'sip' || f.how === 'straw', q = k * k * (3 - 2 * k), e = 1 - whereIn(f, this.u).left, st = this.st;
    F.mouth = st === 'stay' ? f.how === 'sip' ? .22 : f.how === 'straw' ? .10 : this.t < .12 ? .75 : .25 : st === 'up' && k > .6 && !drink ? .75 * smooth(.6, .95, k) : this.chew > 0 && !drink ? .17 * max(0, sin(this.time * 9.5)) * smooth(0, .3, this.chew) : 0;
    F.nod = (drink ? -(.04 + (f.how === 'sip' ? .30 * e : 0)) : .10) * q + (at ? .10 : .05); F.lean = at ? .10 + .10 * (drink ? 0 : q) : drink ? 0 : .05 * q; const sway = f.how === 'lick' && st === 'stay' ? sin(this.t * 13) * .010 : 0;
    const add = (o, g, more) => { o.R = g.R || null; o.L = one ? null : g.L || null; o.tip = g.tip || [0, 0, 0]; o.a0 = g.a0 || [0, 0, 0]; o.a1 = g.a1 || o.a0; o.c0 = g.c0; o.k = 0; o.seat = false; o.on = undefined; o.arc = undefined; Object.assign(o, more); F.things.push(o); return o; }, side = g => left ? flip({ tip: [0, 0, 0], a0: [0, 0, 0], a1: [0, 0, 0], ...g }) : g, P = !at && f.keep ? plateHold(f) : null, slot = at ? [at.x, at.y, at.z] : P && [P.c0[0], P.c0[1] + .012, P.c0[2]];
    if (P) F.plate = add(this._d ||= {}, side(P), {});
    if (f.grip) { /* the thing itself goes to the mouth */
      const g = side(grip(f, this.u)), o = this._p ||= {}, gone = st === 'stay' || st === 'down' ? !this.held && !cup : false, idle = cup ? at && !st : !this.held && st !== 'pick'; if (idle && !gone) return F; add(o, g, { k }); if (this.old && (st === 'stay' || st === 'down')) { /* the lips stay where they are while the piece gets shorter */ const a = left ? [-this.old[0], this.old[1], this.old[2]] : this.old, m = gone ? 0 : st === 'stay' ? 0 : smooth(0, .6, this.t / T.down), b = gone ? a : g.tip; o.tip = [0, 1, 2].map(i => lerp(a[i], b[i], m)); } if (sway) o.tip = [o.tip[0], o.tip[1], o.tip[2] + sway];
      let ghost = gone; if (at) { o.seat = true; const wide = f.grip === 'both' || f.grip === 'ends' || f.grip === 'bowl'; o.c0 = cup ? [at.x, at.y, at.z] : [at.x + (wide ? 0 : -.05), at.y + .095, at.z - .07]; if (cup) o.a0 = [0, 0, 0]; }
      if (st === 'pick' || st === 'lay') { const t = this.t / (st === 'pick' ? PICK : cup ? REACH : LAY), u = st === 'pick' ? t : 1 - t; /* u: 0 it lies there, 1 it is in the hand */ if (cup) { o.on = this.on * smooth(0, 1, u); ghost = true; } else { const s = slot, m = smooth(.38, 1, u); o.c0 = o.c0.map((v, i) => lerp(s[i], v, m)); o.a0 = o.a0.map(v => v * m); o.on = this.on * smooth(0, .36, u); ghost = u < .38; } } else if (st === 'dip' && cup) { o.on = this.on * smooth(0, 1, this.t / REACH); ghost = true; } if (!ghost) F.piece = o; return F;
    }
    const t = TOOLS[f.how === 'pick' ? 'fingers' : f.how], h = dishOf(f)[0], full = st === 'up' || (st === 'stay' && !this.bit) || (st === 'dip' && this.t > T.dip * .62), dip = st === 'dip' ? sin(PI * clamp(this.t / T.dip, 0, 1)) : 0, lift = .060 * (1 - dip) * (1 - k), low = h * (f.kind === 'bag' || f.kind === 'fries' ? 1 : lerp(1, .45, e)), c = at || { x: P.c0[0], y: P.c0[1], z: P.c0[2] }, c0 = [c.x + this.spot[0], c.y + low + lift + .004, c.z + this.spot[1]];
    const o = add(this._t ||= {}, side({ R: { p: t.p, h0: H[t.h[0]], h1: H[t.h[1]] }, a0: t.a0, a1: t.a1, tip: [0, 0, f.how === 'spoon' ? .012 : f.how === 'pick' ? .016 : .010], c0 }), { k, seat: !!at }); o.full = full; F.tool = o; return F;
  }
  /** What there is to draw, for src/render/food.js. w: who eats; at: where the dish stands in the world, if it does. */
  show(L, w, more = {}, at = null) {
    const F = this.holds, f = this.f; if (!f) return; const lies = f.grip && !this.done && !F.piece && !(this.st === 'down' || this.st === 'stay'); if (at) L.push({ k: 'dish', f, u: this.u, whole: !!(this.cup ? !F.piece : lies), at, ...more }); if (w.feed !== F || F.on < .02) return; const o = { w, f, u: this.u, ...more };
    if (F.piece) L.push({ k: 'piece', ...o, t: F.piece }); if (F.plate) L.push({ k: 'dish', ...o, whole: !!lies, t: F.plate }); if (F.tool) { if (f.how !== 'pick') L.push({ k: 'thing', name: f.how, w, ...more, t: F.tool }); if (F.tool.full) L.push({ k: 'morsel', ...o, t: F.tool }); }
  }
}
/** Is it served on something, so that one needs a tray? */
export const needsTray = f => !(f.grip && !f.keep);
/** How much room it takes on a tray, from its middle. */
export const wide = f => f.grip === 'cup' ? f.kind === 'pot' ? .075 : .044 : f.keep || needsTray(f) ? min(.118, dishOf(f)[2] + .006) : .078;
/** Where everything stands on a tray, L: [{ f }], gives each of them at: [x, z]. The big things come first, into the middle, the rest finds its place round them. */
export function lay(L) {
  const put = []; for (const e of [...L].sort((a, b) => wide(b.f) - wide(a.f))) { const r = wide(e.f); let b = null; for (let i = 0; i < 260; i++) { const a = i * 2.39996, d = .0145 * Math.sqrt(i), x = sin(a) * d * 1.5, z = -.008 + cos(a) * d, o = put.reduce((m, q) => max(m, q.r + r - Math.hypot(q.x - x, q.z - z)), 0), c = o * 9 + max(0, abs(x) + r - .225) * 3 + max(0, abs(z) + r - .17) * 3 + d * .5; if (!b || c < b.c) b = { c, x, z }; } put.push({ x: b.x, z: b.z, r }); e.at = [b.x, b.z]; }
}
/** Carrying a tray with both hands. */
export const trayHold = (on = 1) => ({ things: [{ R: { p: [-.196, .004, -.020], h0: H.tray }, L: { p: [.196, .004, -.020], h0: H.tray }, tip: [0, 0, 0], a0: [0, 0, 0], a1: [0, 0, 0], c0: [0, -.185, .365], k: 0 }], on, nod: .05, lean: 0, mouth: 0, k: 0 });
export { TIME, H as HANDS, dishOf, PICK as PICKUP };
