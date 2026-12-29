// Who is on the road, where they turn up and where they leave again. The driving itself is in traffic.js.
import { hypot2, clamp } from '../core/math.js';
import { Traffic, Driver } from './traffic.js';

/** Who drives what. Repeats make a car more common. */
const TOWN = ['kei', 'kei', 'kei', 'puce', 'puce', 'puce', 'cab', 'cab', 'cab', 'parcel', 'parcel', 'boxer', 'wren', 'wren', 'k5', 'tora', 'kaido', 'raiko', 'fjell', 'overland', 'kontor', 'stella', 'magpie', 'magpie', 'moucheron', 'criquet', 'deacon', 'hibari'];
const OPEN = ['kei', 'parcel', 'puce', 'puce', 'tora', 'wren', 'k5', 'kaido', 'raiko', 'fjell', 'fjell', 'overland', 'overland', 'kontor', 'stella', 'boxer', 'magpie', 'moucheron', 'deacon', 'hibari'];
/** Cars around each player, for the settings none, normal and busy. */
const BUSY = { town: [0, 19, 30], open: [0, 8, 14] }, BUSES = [0, 2, 3];

export class Streets {
  /** dress(e): give a new car its looks. undress(e): take it out of the game. */
  constructor(sim, { cars, trailers = [], dress = () => { }, undress = e => sim.remove(e), rnd = Math.random }) {
    this.sim = sim; this.w = sim.world; this.rnd = rnd; this.trailers = trailers; this.dress = dress; this.undress = undress; this.T = new Traffic(sim, rnd); this.list = []; this.wait = 0; this.spec = id => cars.find(c => c.id === id); const have = L => L.filter(id => this.spec(id)); this.town = have(TOWN); this.open = have(OPEN); this.semis = have(['longhaul', 'timmer']); this.bus = this.spec('citybus');
  }
  clear() { for (const e of [...this.list]) this.out(e); this.list.length = 0; }
  out(e) { const i = this.list.indexOf(e); if (i >= 0) this.list.splice(i, 1); e.driver?.gone(); this.undress(e); }
  pick(a) { return a[this.rnd() * a.length | 0]; }
  /** How many cars one player should have around. o: { level, race, thin } */
  want(a, o) { return (o.race ?? BUSY[a.town ? 'town' : 'open'][o.level ?? 1]) * (o.thin ?? 1); }
  _at(at) { for (const a of at) a.town = this.w.inCity(a.x, a.z, 30); return at; }
  /** at: [{x, z, fx, fz}], the players and which way they look. */
  update(dt, at, o = {}) {
    if (!at.length) return; this._at(at); const far = (e, a) => hypot2(e.car.p[0] - a.x, e.car.p[2] - a.z), seen = (e, a, r) => { const x = e.car.p[0] - a.x, z = e.car.p[2] - a.z, d = hypot2(x, z); return d < 24 || (d < r && (x * a.fx + z * a.fz) / d > .3); };
    let short = 0, who = null, cap = 0; for (const a of at) { a.n = 0; a.r = a.town ? 300 : 470; a.want = this.want(a, o); cap += a.want; } cap = at.length > 1 ? Math.max(cap * .8, ...at.map(a => a.want)) : cap;
    for (const e of [...this.list]) {
      const D = e.driver, d = Math.min(...at.map(a => far(e, a) / a.r)), hid = !at.some(a => seen(e, a, 190)); if (D.mode === 'dead') D.dead = (D.dead || 0) + dt;
      if (d > 1.12 || (D.end && hid) || (hid && (D.dead > 12 || D.still > 70)) || D.dead > 40 || (this.list.length > cap + 1 && (d > .8 || hid))) { this.out(e); continue; } for (const a of at) if (far(e, a) < a.r) a.n++; }
    for (const a of at) if (a.want - a.n > short) { short = a.want - a.n; who = a; } this.wait -= dt; if (this.wait > 0 || short < .5 || this.list.length >= cap) return; this.wait = short > 6 ? .1 : .4; this.add(who, at, o);
  }
  /** Behind a dark screen: put everybody in place at once, or only around one of the players. roll: they are on the move already. */
  fill(at, o = {}, one = null) { this._at(at); for (const a of one ? [one] : at) { let n = Math.round(this.want(a, o)) - this.list.filter(e => hypot2(e.car.p[0] - a.x, e.car.p[2] - a.z) < (a.town ? 300 : 470)).length; for (let k = 0; n > 0 && k < 60; k++) if (this.add(a, at, { ...o, now: true })) n--; } }
  /** A bus on one of its lines. */
  _bus(a, at, o) {
    const S = this.bus, B = this.T.lines, stay = o.now && !o.roll, p = this.T.spot(at, o.now ? 24 : Math.max(90, Math.min(a.min || 0, 205)), 235, { from: a, hide: !o.now, see: 185, len: S.dims.length, big: true, v: stay ? 0 : 7, ok: L => L.i === L.side.length - 1 && B.through(L.side).length > 0 }); if (!p) return null; const c = S.colors[(this.rnd() ** 2 * 4) | 0], e = this.sim.add(S, { kind: 'traffic', name: 'Bus', custom: { ...S.defaults, paint: c.hex, finish: c.finish } }); this.dress(e, null); e.driver = new Driver(this.T, e, p.L, p.s, { line: this.pick(B.through(p.L.side)), v: stay ? 0 : Math.min(p.L.speed(p.s) * .8, Math.sqrt(3 * Math.max(0, p.L.len - p.s - 9))) }); e.driver.home = true; this.list.push(e); return e;
  }
  /** One more car near player a. */
  add(a, at, o) {
    const run = this.bus && a.town && o.race === undefined && this.list.filter(e => e.driver?.line && hypot2(e.car.p[0] - a.x, e.car.p[2] - a.z) < 300).length < BUSES[o.level ?? 1] && this._bus(a, at, o); if (run) return run;
    const semi = this.semis.length && !o.race && this.rnd() < (a.town ? .05 : .16), S = this.spec(this.pick(semi ? this.semis : a.town ? this.town : this.open)), big = S.kind === 'truck', T = semi && this.trailers.length ? this.pick(this.trailers) : null, len = S.dims.length + (T ? T.dims.length : 0), stay = o.now && !o.roll, v = stay ? 0 : 7;
    const p = this.T.spot(at, o.now ? 22 : Math.max(a.town ? 85 : 170, Math.min(a.min || 0, a.town ? 205 : 330)), /* min: what somebody at a telescope can see around that spot */ a.town ? 235 : 410, { from: a, hide: !o.now, see: a.town ? 175 : 290, len, semi, big, v }); if (!p) return null;
    const c = S.id === 'cab' ? S.colors[this.rnd() ** 3 * 4 | 0] : this.pick(S.colors), e = this.sim.add(S, { kind: 'traffic', name: 'Traffic', custom: { ...S.defaults, paint: c.hex, finish: c.finish, livery: 0, spoiler: 'none' } }); e.towing = T; const room = Math.max(0, p.L.len - p.s - S.dims.length / 2 - 2); this.dress(e, T); if (e.trailer) e.trailer.solid = false; e.driver = new Driver(this.T, e, p.L, p.s, { v: stay ? 0 : Math.min(p.L.speed(p.s) * .85, Math.sqrt(2 * 2 * room), 22) }); e.driver.home = this.w.inCity(p.x, p.z, 0); e.trailer?.reset(this.w); this.list.push(e); return e;
  }
}
