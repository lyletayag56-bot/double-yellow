// The town's bus lines. Every line is a loop of right turns, so a bus stays on its own side of the street all the way round.
import { clamp } from '../core/math.js';

/** West avenue, north street, east avenue, south street of each loop. Between them they pass every stop in town. */
const LOOPS = [[-60, 1450, 720, 1670], [-60, 1560, 720, 1790], [330, 1120, 570, 1790], [90, 1120, 330, 1790], [-60, 1670, 720, 1790], [-60, 1230, 720, 1450], [-60, 1120, 720, 1230], [-60, 1340, 720, 1560], [570, 1120, 720, 1790], [-60, 1120, 90, 1790]];
/** Middle of the doors, measured forwards from between the axles, and how far they are from the bus's centre line. */
export const DOORS = { front: 4.18, back: -1.09, side: 1.25 };

export class Lines {
  constructor(world, net) {
    this.loops = []; this.stops = new Map(); if (!world.city) return; const J = [...net.J.values()].filter(j => j.city), at = (x, z) => J.find(j => Math.abs(j.x - x) < 2 && Math.abs(j.z - z) < 2), X = world.city.xs, Z = world.city.zs;
    const between = (a, b) => a?.arms.find(k => (k.away === 1 ? k.e.b : k.e.a) === b?.n)?.out, row = (L, a, b) => { const o = L.filter(v => v >= Math.min(a, b) - 1 && v <= Math.max(a, b) + 1); return (a < b ? o : o.reverse()).slice(0, -1); };
    for (const [w, n, e, s] of LOOPS) { const P = [...row(X, w, e).map(x => at(x, n)), ...row(Z, n, s).map(z => at(e, z)), ...row(X, e, w).map(x => at(x, s)), ...row(Z, s, n).map(z => at(w, z))], S = P.map((a, i) => between(a, P[(i + 1) % P.length])); if (S.some(q => !q?.length)) continue; this.loops.push(new Map(S.map((q, i) => [q, S[(i + 1) % S.length]]))); }
    const sides = new Set(this.loops.flatMap(m => [...m.keys()])); for (const o of world.props?.stops || []) {
      const along = o.axis === 'z', half = along && o.at === 1560 ? world.city.hb : world.city.hs, x = along ? o.m : o.at + o.s * (half - 3), z = along ? o.at + o.s * (half - 3) : o.m; let best = null, bd = 3.6; for (const q of sides) { const L = net.lane(q.at(-1)); for (let i = 0; i < L.n; i++) { if (L.tx[i] * o.dx + L.tz[i] * o.dz < .9) continue; const d = Math.hypot(L.x[i] - x, L.z[i] - z); if (d < bd) { bd = d; best = [L, i]; } } } if (!best) continue;
      const [L, i] = best, s = L.S[i] + (x - L.x[i]) * L.tx[i] + (z - L.z[i]) * L.tz[i], S = { o, side: L.side, s, u: -(half - .16 - DOORS.side - L.u) }; o.bus = null; o.busy = 0; if (!this.stops.has(L.side)) this.stops.set(L.side, []); this.stops.get(L.side).push(S);
    }
  }
  /** Lines that run along this stretch, in this direction. */
  through(side) { return this.loops.filter(m => m.has(side)); }
  /** The next stop on this stretch that can still be reached from s. */
  ahead(side, s, not) { for (const S of this.stops.get(side) || []) if (S !== not && S.s - s > 18) return S; return null; }
}
