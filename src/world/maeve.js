// The top of Mount Maeve, where Maeve Road ends: a square that points at Mount Orrin. Cars come in from the east, go round the bell in the middle, and in front
// of them stands the lower station of the cable car with the big mountain behind it. What it shares with the other summit is in src/world/top.js.
// Pure data and maths. Places are given in the square's own frame: a runs west, towards Mount Orrin, and b north.
import { Top } from './top.js';
import { clamp, hypot2 } from '../core/math.js';

const C = -.999969, S = .0078224, FRAME = { name: 'Mount Maeve', road: 'Maeve Road', x: 500, z: -1293.5, c: C, s: S, out: 1.6, gate: 9.1, mouth: -59, mid: [497, -1294], half: [86, 36], round: [-16, 0, 5.8, 8.8, 0], lane: [-76, -5, -11.4, 11.4], from: [0, 23] };
/** The bell in the middle: how far its feet stand apart, how high its yoke is. */
export const BELL = { a: -16, b: 0, r: 2.5, h: 4.1 };
/** The big picture frame: where it stands, half its opening and how high that is, how thick it is; where to stand for the picture, and where whoever takes it stands. */
export const FRAMED = { a: 37, b: 14.4, hw: 4.5, h: 6.4, w: .6, spot: [31.6, 14.4], eye: [15.4, 14.0, 1.75] };
/** Somebody has built a snowman beside the last bend. On the map, not in the square's frame. */
export const SNOWMAN = { x: 677, z: -1290, yaw: 1.15 };
export const KIOSK = { a: 27, b: -16.6, hx: 2.7, hz: 1.7, h: 2.6 };

export class Maeve extends Top {
  constructor(world, P) { super(world, P, FRAME); this._stop(); }
  /** Inside the bell, the kiosk or the station? */
  hides(x, y, z) { const h = y - this.y; if (h > 24 || h < -60) return false; const [a, b] = this.local(x, z); return (h < 3.6 && Math.abs(a - KIOSK.a) < KIOSK.hx + .4 && Math.abs(b - KIOSK.b) < KIOSK.hz + .5) || super.hides(x, y, z); }
  /** What there is to see from here: { t, x, z, up }, up is how high above the ground the name points. */
  places() {
    const on = (n, i, x, z) => { const r = this.w.byName[n]; return r ? { x: r.x[i], z: r.z[i] } : { x, z }; };
    return [{ t: 'Mount Orrin', x: -390, z: -1315, up: 12 }, { t: 'Port Lantern', x: 330, z: 1700, up: 40 }, { t: 'Fennimore', x: -110, z: 420 }, { t: 'Whisper Wood', x: 1500, z: -330, up: 26 }, { t: 'Kettle Lake', x: 760, z: -640, up: 2 }, { t: 'Gull Key', x: 1968, z: 1950 }, { t: 'Tall Pines', x: 2480, z: -3262, up: 26 }, { t: 'Longspan Bridge', ...on('Longspan Bridge', 20, 1700, 1500), up: 30 }];
  }
  /** Close enough to the bell to ring it? */
  ring(x, z, r = 3.9) { const [a, b] = this.local(x, z); return hypot2(a - BELL.a, b - BELL.b) < r; }
  /** In front of the picture frame, on foot or with a car? */
  posed(x, z) { const [a, b] = this.local(x, z), F = FRAMED; return Math.abs(b - F.b) < F.hw - .4 && a > F.spot[0] - 5.5 && a < F.a + 1.5; }

  build(out, { smash }) {
    const K = this.tools(out, smash), { box, thing, spot, lamp, bench, cafe, way, edge, gaze } = K, R = this.road, life = out.life, G = this._gate(K);
    const runs = this.runs = this._parapets(K, ([a, b]) => (a < -57 && Math.abs(this.across(a, b)) < this.O.gate) || this.edge(a, b) < this.ground(a, b) - .02 ? '' : 'stone', 0, 23);
    box(BELL.a, BELL.b, 0, 1.45, 1.05, 5.4); const F = FRAMED; this.frame = [1, -1].map(s => [F.a, F.b + s * (F.hw + F.w / 2)]); for (const [a, b] of this.frame) box(a, b, 0, F.w / 2, F.w / 2, F.h, 'metal'); box(KIOSK.a, KIOSK.b, 0, KIOSK.hx, KIOSK.hz, 3.4, 'wood'); this.huts = [[KIOSK.a, KIOSK.b + .3, KIOSK.hx + .3, KIOSK.hz + .8, 3.6], [BELL.a, BELL.b, 1.5, 1.1, 5.2]];
    // parking: along the north side, and facing the lake with a footpath in between
    this.bays = []; this._row(out, -46, 21.2, 1, 1.5, [0, 1, 4, 6, 7, 11, 12, 15, 19], 6100); this._row(out, -48, -25.6, -1, 3.6, [1, 2, 5], 6700);
    // the double yellow line: up to the bell, round it, and on to the station
    const L = []; for (let s = this.stop; s < R.length; s += 1.5) { const p = R.point(s); L.push(this.local(p.x, p.z)); } const r = 3.5, e = BELL.a - r; while (L.length && L.at(-1)[0] > e - 1) L.pop(); const [a0, b0] = L.at(-1); for (let a = a0 + 1.5; a < e; a += 1.5) L.push([a, b0 * clamp((e - 6 - a) / (e - 6 - a0), 0, 1)]); L.push([e, 0]);
    this.yellow = [L, Array.from({ length: 49 }, (_, i) => { const g = i / 48 * Math.PI * 2; return [BELL.a - Math.cos(g) * r, Math.sin(g) * r]; }), Array.from({ length: 41 }, (_, i) => [BELL.a + r + i / 40 * (this.hall.a + -14.2 - BELL.a - r), 0])];
    this._lanterns(K, runs); for (const g of G.posts) lamp(g[0], g[1], 5.4, 12, .9); lamp(BELL.a - 1.9, 0, .5, 6, .6); lamp(BELL.a + 1.9, 0, .5, 6, .6); lamp(KIOSK.a, KIOSK.b + KIOSK.hz + 1.0, 2.35, 7.5, .85); for (const s of [-1, 1]) lamp(F.a - 1.2, F.b + s * 3.4, .3, 7, .7);

    cafe(20.4, -14.6, 0, .4); cafe(33.4, -13.6, 2, 1.6); cafe(22.8, -10.6, 2, 2.4);
    for (const [a, m] of [[-19, 3.1], [-9, 3.1], [2, 3.1], [12.5, 3.1]]) { const p = this.rim(a, -1, m); bench(p.a, p.b, Math.atan2(p.na, p.nb)); } for (const [a, b, v] of [[59.5, 14.6, 1.15], [60.5, -14.2, Math.PI - 1.15]]) bench(a, b, v);
    for (const [a, b] of [[KIOSK.a - 3.6, KIOSK.b + .4], [KIOSK.a + 3.6, KIOSK.b + .4], [47.2, 6.4], [47.2, -6.4], [31.6, 21.0], [27.6, 8.0], [27.6, 20.8]]) thing('planter', a, b, 0, 1, 0); for (const [a, b] of [[KIOSK.a - 3.5, KIOSK.b + 1.9], [47.4, 8.4], [-22, -20.4]]) thing('bin', a, b, 0);
    this.scopes = []; for (const [a, s] of [[-14, -1], [7, -1], [17.6, -1], [57, 1], [57, -1], [35.4, -1]]) { const p = this.rim(a, s, .85); thing('scope', p.a, p.b, Math.atan2(p.na, p.nb)); }

    way(edge(-60, 57, -1, 1.95), .85, 1.1); way([[-48, 13.2], [22, 13.2], [26, 7.4], [44.6, 5.2]], 1.0, .7); way([[23.6, -19.6 + 7.4], [44.6, -5.2], [44.6, 5.2], [44.8, 14.8], [57, 16.4]], 1.0, .8); way([[-7.4, -13.4], [-7.4, -19.6]], 1.0, .4);
    const hb = KIOSK.b + KIOSK.hz; life.sell.push({ ...spot(KIOSK.a, hb - .72, 0), role: 'vendor', o: null, kind: 'kiosk', q: [[-.35, 1.0], [.65, 1.05], [.1, 1.95]].map(([u, f]) => spot(KIOSK.a + u, hb + f, Math.PI)) });
    for (const [a, b, m] of [[6.2, -13.6, 3], [-30, 13.6, 2], [41.6, -11.2, 2], [15.6, 8.8, 3], [55.2, -13.0, 2]]) life.talk.push({ ...spot(a, b, 0), n: m });
    for (const a of [-52, -23, -16.6, -4.5, -3.2, 5, 10, 15.2, 22.4, 38, 39.3, 50, 60.4]) gaze(a, -1); for (const a of [46.5, 47.9, 54.2, 60.4]) gaze(a, 1);
    this.flags = [-68.4, -65.2, -61.6, -57.8, -53.8].map((a, q) => { const p = this.rim(a, -1, -.05); return { a: p.a, b: p.b, k: q }; }); this._boards(46, [[200, 1], [300, 2], [400, 3]], 60);
    // on Orrin Pass a board on either side says where to turn off
    { const { r, i: i0 } = R.joins[0].n.on.find(o => o.r !== R); for (const [d, side, cell] of [[-74, -1, 4], [74, 1, 5]]) { const p = r.point(r.s[i0] + d, side * (r.hw + 3.1)), y = this.w.ground(p.x, p.z).y, yaw = Math.atan2(p.tx, p.tz) + (side < 0 ? Math.PI : 0); this.boards.push({ x: p.x, y, z: p.z, yaw, cell }); this.w.addBox({ x: p.x, z: p.z, yaw, hx: 1.4, hz: .08, y: y - 1, h: 4, kind: 'metal' }); } }
    return this;
  }
}
