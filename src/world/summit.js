// The lookout on top of Mount Orrin, where Summit Road ends: a paved terrace, a deck built out over the drop, a hut, the observatory and
// the upper station of the cable car. What it shares with the other summit is in src/world/top.js.
// Pure data and maths: the physics, the people and the renderer all read the same plan. Places are given in the terrace's own frame,
// where a runs east along the crest and b south, out to the view.
import { Top } from './top.js';
import { hypot2 } from '../core/math.js';

/** Where that frame stands and how it is turned. tools/world/summit.py levels the ground for it; the paving reaches OUT metres past the level part. GATE: half its opening. */
const C = .98058, S = .19612; export const YAW = Math.atan2(S, C), GATE = 9.1;
const FRAME = { name: 'Mount Orrin', road: 'Summit Road', x: -403, z: -1309, c: C, s: S, out: 1.6, gate: GATE, mouth: -50, mid: [-389, -1305], half: [92, 54], round: [4, -2.2, 5.6, 8.2, .2], lane: [-62, 14.5, -14.5, 9.5], from: [-40, 17] };
/** The viewing deck: a capsule along b. The steps up to the observatory: half width, depth. */
export const DECK = { a: 2, b0: 12, b1: 32, hw: 5.6 }, STEPS = { hw: 3.2, run: 2.4 };
export const HUT = { a: 37, b: -15.4, hx: 6.6, hz: 3.1, h: 2.7, hatch: -3.7 };

export class Summit extends Top {
  constructor(world, P) { super(world, P, FRAME); const [x, z, r, top] = P.dome, [a, b] = this.local(x, z); this.dome = { a, b, r, lift: top - P.y }; this._stop(); }

  // ---- the shape, as distances to its edge, negative inside
  deck(a, b) { return hypot2(a - DECK.a, b > DECK.b1 ? b - DECK.b1 : b < DECK.b0 ? DECK.b0 - b : 0) - DECK.hw; }
  plinth(a, b) { return hypot2(a - this.dome.a, b - this.dome.b) - this.dome.r; }
  /** Height of the paving at this place; NaN beside it. */
  floor(x, z) {
    const dx = x - FRAME.x, dz = z - FRAME.z, a = dx * C - dz * S, b = dx * S + dz * C, T = this.dome, p = this.plinth(a, b); if (p < 0) return this.y + T.lift; if (this.edge(a, b) > 0) return NaN;
    return p < STEPS.run && a < T.a && Math.abs(b - T.b) < STEPS.hw ? this.y + T.lift * (1 - p / STEPS.run) : this.y;
  }
  /** Inside the hut, the observatory or the mast? */
  hides(x, y, z) { if (y > this.y + 24 || y < this.y - 60) return false; const [a, b] = this.local(x, z), T = this.dome, h = y - this.y; return (hypot2(a - T.a, b - T.b) < 6.9 && h < T.lift + 5.2 + Math.sqrt(Math.max(0, 47 - (a - T.a) ** 2 - (b - T.b) ** 2))) || (Math.abs(a - HUT.a) < HUT.hx + .6 && Math.abs(b - HUT.b) < HUT.hz + 2.6 && h < 5.4) || super.hides(x, y, z); }
  /** What there is to see from here, for the brass table and for the names in the view: { t, x, z, up }, up is how high above the ground the name points. */
  places() {
    const on = (n, i, x, z) => { const r = this.w.byName[n]; return r ? { x: r.x[i], z: r.z[i] } : { x, z }; };
    return [{ t: 'Mount Maeve', x: 500, z: -1294, up: 12 }, { t: 'Port Lantern', x: 330, z: 1700, up: 40 }, { t: 'Fennimore', x: -110, z: 420 }, { t: 'Whisper Wood', x: 1500, z: -330, up: 26 }, { t: 'Amber Mesa', x: -1560, z: -260 }, { t: 'The Pan', x: -1290, z: 1250, up: 2 }, { t: 'Kettle Lake', x: 760, z: -640, up: 2 }, { t: 'Gull Key', x: 1968, z: 1950 }, { t: 'Tall Pines', x: 2480, z: -3262, up: 26 }, { t: 'Longspan Bridge', ...on('Longspan Bridge', 20, 1700, 1500), up: 30 }, { t: 'Saltmarsh Ring', ...on('Saltmarsh Ring', 0, -900, 1700) }];
  }

  /** Everything that stands up here. Colliders go to the world, furniture and people to out; the renderer reads what is left in this. */
  build(out, { smash }) {
    const K = this.tools(out, smash), { box, wall, thing, spot, lamp, bench, cafe, way, edge, gaze } = K, Y = this.y, R = this.road, T = this.dome, life = out.life;
    const G = this._gate(K);
    // parapets: stone round the terrace, glass round the deck, a railing round the observatory
    const E = (a, b) => this.edge(a, b), runs = this._parapets(K, ([a, b]) => this.plinth(a, b) < 0 || (a < -48 && Math.abs(this.across(a, b)) < GATE) || E(a, b) < this.ground(a, b) - .02 ? '' : this.deck(a, b) < this.terrace(a, b) - .4 ? 'glass' : 'stone', -40, 17);
    // the plinth: outside the terrace it carries a railing, inside it is a low wall with the steps in it
    const ring = Array.from({ length: 241 }, (_, q) => { const g = q / 240 * Math.PI * 2; return [T.a - Math.cos(g) * T.r, T.b + Math.sin(g) * T.r]; }), cut = f => { const o = []; let c = null; for (const p of ring) { if (f(p)) { c ||= []; c.push(p); } else if (c) { if (c.length > 1) o.push(c); c = null; } } if (c?.length > 1) o.push(c); return o; };
    for (const P of cut(p => E(...p) > -.1)) { const Q = Summit.thin(P); runs.push({ kind: 'rail', P: Q, lift: T.lift }); wall(Q, Y + T.lift, 1.0, 'rail'); } this.brink = cut(p => E(...p) <= .3 && Math.abs(p[1] - T.b) > STEPS.hw - .2).map(P => Summit.thin(P)); for (const P of this.brink) wall(P, Y, T.lift - .1, 'stone'); this.runs = runs;
    const sx = T.a - Math.sqrt(T.r ** 2 - STEPS.hw ** 2) - STEPS.run; this.bollards = [-2.33, -.78, .78, 2.33].map(q => [sx - .7, T.b + q]); for (const [a, b] of this.bollards) box(a, b, 0, .14, .14, .95);
    // the observatory, its mast, the hut, and the table with the names of what you see at the tip of the deck
    this.drum = { r: 6.4, h: 5.2 }; for (let q = 0; q < 4; q++) box(T.a, T.b, q * Math.PI / 4, this.drum.r, this.drum.r * .4142, 9, 'stone', Y + T.lift); this.mast = [T.a + 2.5, T.b - 11.4]; box(...this.mast, 0, .5, .5, 16, 'metal', Y + T.lift); box(HUT.a, HUT.b, 0, HUT.hx, HUT.hz, 4.6, 'wood'); this.huts = [[HUT.a, HUT.b + .3, HUT.hx + .4, HUT.hz + .9, 4]]; this.posts = [-6.2, -1.1, 3.0, 6.2].map(a => [HUT.a + a, HUT.b + HUT.hz + 2.3]); for (const [a, b] of this.posts) box(a, b, 0, .1, .1, 2.6, 'wood');
    this.table = [DECK.a, 34.4]; box(...this.table, 0, .72, .72, .95);

    // parking: along the north wall, and facing the view with a footpath in between
    this.bays = []; this._row(out, -38, 22, -1, 1.5, [0, 2, 3, 6, 9, 10, 13, 16]); this._row(out, -40, -11, 1, 3.6, [0, 1, 5]); this._row(out, 15.5, 41, 1, 3.6, [6]);

    // the double yellow line does not stop with the road: it runs on across the paving and out to the tip of the deck
    const L = this.yellow = [], p0 = this.local(R.x[R.n - 1], R.z[R.n - 1]), H = Math.atan2(R.tx[R.n - 1], R.tz[R.n - 1]) - YAW, hx = Math.sin(H), hy = Math.cos(H), RAD = 15, tan = RAD * Math.tan(H / 2), t1 = (DECK.a - p0[0]) / hx, ca = DECK.a, cb = p0[1] + hy * t1; // H: how far it still has to turn to point down the deck
    for (let s = this.stop; s < R.length; s += 1.5) { const p = R.point(s); L.push(this.local(p.x, p.z)); } for (let s = 0; s < t1 - tan; s += 1.5) L.push([p0[0] + hx * s, p0[1] + hy * s]); for (let q = 0; q <= 14; q++) { const g = H * (1 - q / 14); L.push([ca - RAD + Math.cos(g) * RAD, cb + tan - Math.sin(g) * RAD]); } for (let b = cb + tan + 1.5; b < 33; b += 1.5) L.push([ca, b]); L.push([ca, 33]);

    // lanterns on the parapet, strips of light round the deck
    this._lanterns(K, runs);
    for (const g of G.posts) lamp(g[0], g[1], 5.4, 12, .9); for (const b of [18, 23, 28]) for (const u of [-5.4, 5.4]) lamp(DECK.a + u, b, .16, 3.6, .3); for (const q of [-4.4, 0, 4.4]) lamp(HUT.a + q, HUT.b + HUT.hz + 1.2, 2.45, 7.5, .85); this.sconces = [[sx - .2, T.b - 3.9], [sx - .2, T.b + 3.9]]; for (const [a, b] of this.sconces) { lamp(a, b, 3.1, 9, .7); box(a, b, 0, .16, .16, 3); }

    // furniture: things a car knocks over
    cafe(28.6, -7.0, 0, .3); cafe(32.9, -6.7, 2, 1.5); cafe(37.2, -7.0, 0, 2.2); cafe(41.6, -6.7, 2, .9);
    for (const [a, m] of [[-7.4, 4.6], [11.6, 4.6], [-46, 3.1], [46, 3.1]]) { const p = this.rim(a, 1, m); bench(p.a, p.b, Math.atan2(p.na, p.nb)); } bench(59.4, 4.4, Math.PI / 2 + .55); for (const [a, b, v] of [[T.a - 6.2, T.b + 10.4, .1], [T.a + 6.4, T.b + 10.3, .55]]) bench(a, b, v);
    for (const [a, b] of [[29.4, -11.3], [44.6, -11.3], [26.2, -17.6], [-10.2, 13.6], [14.4, 13.7], [sx - .4, T.b - 5.6], [sx - .4, T.b + 5.6]]) thing('planter', a, b, 0, 1, 0); for (const [a, b] of [[27.2, -11.2], [9.4, 14.6], [-41.5, 11.6], [55.5, -11.4]]) thing('bin', a, b, 0);
    this.scopes = []; for (const [a, b, v] of [[-8.6, 0, 0], [12.6, 0, 0], [-43.4, 0, 0], [43.4, 0, 0], [DECK.a - 4.7, 27, -.9], [DECK.a + 4.7, 27, .9]]) { const p = b ? { a, b } : this.rim(a, 1, .85), f = b ? v : Math.atan2(this.rim(a, 1).na, this.rim(a, 1).nb); thing('scope', p.a, p.b, f); }

    // people: where they stroll, sit, chat, queue for soup, and stand looking out
    way([...edge(-52, 41, 1, 1.95), [46.8, 12.2], [52.6, 13.8]], .85, 1.0); way([[DECK.a - 3.4, 14.6], [DECK.a - 3.4, 30.2], [DECK.a - 2.2, 32.2], [DECK.a + 2.2, 32.2], [DECK.a + 3.4, 30.2], [DECK.a + 3.4, 14.6]], .8, 1.1);
    way([[-31, -12.8], [25.5, -12.4], [28.4, -9.3], [45.4, -9.2], [sx - 2.6, T.b + .2]], 1.05, .8); way([[-9.4, -12.7], [-9.4, this.rim(-9.4, 1, 1.95).b]], 1.2, .5); way([[49, -9.1], [49, this.rim(49, 1, 1.95).b]], 1.2, .5);
    way([[sx - 2.6, T.b + .2], [T.a - 10.6, T.b], ...Array.from({ length: 15 }, (_, q) => { const g = (q + 1) / 16 * Math.PI * 2; return [T.a - Math.cos(g) * 10.2, T.b + Math.sin(g) * 10.2]; }), [T.a - 10.6, T.b]], .8, .6);
    const hatch = HUT.a + HUT.hatch, hb = HUT.b + HUT.hz; life.sell.push({ ...spot(hatch, hb - .72, 0), role: 'vendor', o: null, kind: 'kiosk', q: [[-.35, 1.0], [.65, 1.05], [.1, 1.95], [-.1, 2.8]].map(([u, f]) => spot(hatch + u, hb + f, Math.PI)) });
    for (const [a, b, m] of [[15.2, 12.2, 3], [-14.2, -13.4, 2], [24.2, -9.8, 3], [DECK.a + 1.4, 24.5, 2], [-46.8, 5.2, 3], [56.6, 6.4, 2], [T.a + .4, T.b + 12.4, 2]]) life.talk.push({ ...spot(a, b, 0), n: m });
    life.view ||= []; for (const a of [-49.5, -34, -32.8, -27.2, -20.6, -19.4, -12.4, -6.2, 10.4, 17.4, 18.7, 24.6, 30.1, 31.2, 38.4, 50.5]) gaze(a); for (const [a, b, v] of [[DECK.a - 5, 20.5, -1.4], [DECK.a - 5, 24.1, -1.2], [DECK.a + 5, 22.2, 1.4], [DECK.a + 5, 23.1, 1.3], [DECK.a + 5, 30.4, 1.1], ...[-1.25, -.62, .5, .78].map(g => [DECK.a + Math.sin(g) * 5, DECK.b1 + Math.cos(g) * 5, g])]) life.view.push(spot(a, b, v));

    // flags in the wind beside the gate; boards along the climb
    this.flags = [-59.6, -56.4, -52.6, -48.4, -44].map((a, q) => { const p = this.rim(a, 1, -.05); return { a: p.a, b: p.b, k: q }; });
    this._boards(2735, [[300, 1], [400, 2], [500, 3]], 2764);
    return this;
  }
}
