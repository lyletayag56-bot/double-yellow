// Working with the phone, out on the island: people wait at the kerb, get in, talk and get out again; bags go from the yellow shelf in a shop to somebody's front door.
// What is offered, how happy everybody is and what it pays is decided in src/game/jobs.js; the phone (src/ui/phone.js) shows it.
import { Addresses } from '../game/addresses.js';
import { Desk, record, arrived } from '../game/jobs.js';
import { APPS } from '../data/jobs.js';
import { Walker } from '../game/walk.js';
import { Lift, free } from '../game/lift.js';
import { guest as seatOf, headroom } from '../game/board.js';
import { reach } from '../game/walk.js';
import { wear } from '../render/people.js';
import { SURF } from '../world/world.js';
import { APPS as PAGES, appIcon } from './phoneapps.js';
import { what } from './afoot.js';
import { h, cr } from './hud.js';
import { clamp, damp, smooth, hypot2, wrapPi } from '../core/math.js';

const STAND = { x: 0, z: 0 }, TAR = new Set([SURF.asphalt, SURF.concrete]), STARS = [2, 3, 4, 5] /* detailed figures besides the two players, see People.stars */, SHELF = 1.5, DOOR = 1.7;
const clock = s => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
let serial = 0;

export class Jobs {
  constructor(game) {
    this.g = game; this.A = game.world.addresses ||= new Addresses(game.world); this.desks = [0, 1].map(() => new Desk(this.A, record())); this.now = [null, null]; /* what belongs to the job of each player: { J, o, a: the passenger or customer, bag } */ this.cast = []; /* everybody who is out there because of a job */ this.steps = []; /* bags on a doorstep */ this.doors = []; /* front doors that are moving: { a: address, t: how far open, to } */ this.gaps = []; /* parking spots kept free for a job */ this.tags = [null, null]; this.records();
  }
  /** What somebody has earned so far is saved with everything else. */
  records() { const d = this.g.pf.d; if (this.rec && d.jobs === this.rec) return; this.rec = d.jobs = [0, 1].map(i => record(d.jobs?.[i])); this.desks.forEach((D, i) => D.rec = this.rec[i]); }
  /** Is there a free seat for a passenger in this player's own vehicle? */
  seat(p) { const g = this.g; return !!seatOf(p.e.spec) && !g.guest.seated(p) && !g.guest.of(p) && !this.cast.some(a => a.L && a.e === p.e); }
  /** Whoever this player drives just now, for the other player who wants that seat. */
  rider(p) { return this.cast.find(a => a.e === p.e && (a.L || a.w.seq)) || null; }

  // ---- taking a job, giving it up
  accept(p, o) {
    const g = this.g, D = this.desks[p.i]; if (g.mission) { p.hud.message('Finish your story first', null, '', 2200); g.audio.play('ui_error'); return; } const J = D.accept(o); if (!J) return; const T = this.now[p.i] = { J, o, a: null, bag: null, t: 0, still: 0, hits: [], air: 0, told: 0, look: 0, way: null }; if (o.app === 'ride') T.a = this.person(o.look, o.from, o.seed, o.first); else T.bag = { o, who: -1, t: 0 }; for (const s of [o.from.stop, o.to.stop]) this._gap(s);
    const ph = g.phones.of(p); ph.home(); ph.open(PAGES.drive); if (!p.foot) g.phones.close(p); g.audio.play('ui_select'); g.reroute();
    p.hud.message(o.app === 'ride' ? `${o.first} is waiting` : `Order from ${o.shop.name}`, o.app === 'ride' ? `${o.from.name}. Stop right beside them.` : `${o.shop.where[0].toUpperCase()}${o.shop.where.slice(1)}. The bag is on the yellow shelf inside.`, o.app === 'ride' ? '' : 'orange', 4600);
  }
  /** Room at the kerb, unless somebody is there to see the cars vanish; they come back when everybody has gone. */
  _far(s) { return Math.min(...this.g.players.map(p => { const q = this.g.at(p); return hypot2(q[0] - s.x, q[2] - s.z); })); }
  _gap(s) { if (this._far(s) > 45) { const L = this.g.lot.gap(s.x, s.z); if (L.length) this.gaps.push({ s, L }); } }
  _fill() { this.gaps = this.gaps.filter(q => { if (this.now.some(T => T && (T.o.from.stop === q.s || T.o.to.stop === q.s)) || this._far(q.s) < 110) return true; this.g.lot.fill(q.L); return false; }); }
  /** It ends without being paid. */
  cancel(p, why = '', quiet) {
    const g = this.g, D = this.desks[p.i], T = this.now[p.i], o = D.drop(why); if (!o || !T) return; this.now[p.i] = null; if (T.a) { if (T.a.L) this._sulk(T.a); else if (T.a.w.seq && !T.a.w.seq.out) { T.a.w.seq = null; T.a.w.act = 'stand'; this._off(T.a); } else this._off(T.a); } if (!quiet) { p.hud.message(why || 'You gave it up', o.app === 'ride' ? `${o.first} will find somebody else` : 'The order goes back to the kitchen', 'dark', 3200); g.audio.play('event_fail', { gain: .35 }); } g.reroute(); g.pf.save();
  }
  /** Everything stops: a race begins, somebody goes back to the title. */
  stop() { for (const p of this.g.players) if (this.desks[p.i].job) this.cancel(p, '', true); for (const D of this.desks) { D.job = null; D.duty('ride', false); D.duty('food', false); } this.now = [null, null]; for (const q of this.gaps.splice(0)) this.g.lot.fill(q.L); for (const a of [...this.cast]) this.drop(a); this.steps.length = 0; for (const d of this.doors) d.t = d.to = 0; for (const t of this.tags) t?.el.remove(); this.tags = [null, null]; }
  /** Another vehicle: whoever sat in the old one gets out. */
  swap(p) { const T = this.now[p.i]; if (T?.a && (T.a.L || T.a.w.seq)) { const a = T.a; this.cancel(p, 'You changed your vehicle'); this.drop(a); } for (const a of [...this.cast]) if (a.e === p.e) this.drop(a); }

  // ---- people
  person(look, at, seed, name) {
    const g = this.g, used = this.cast.map(a => a.w.star); let star = STARS.find(s => !used.includes(s)); if (star === undefined) { const a = this.cast.find(a => a.k === 'off') || this.cast[0]; star = a.w.star; this.drop(a); }
    const w = new Walker(g.world, { lot: g.lot, cars: () => g.sim.cars, folk: () => g.afoot.all, seed, id: -20 - ++serial % 1000 }), a = { w, look, name, k: 'wait', t: 0, act: '', e: null, L: null, way: null, home: null, door: null }; w.place(at.x, at.z, at.yaw, at.y); w.star = star; a.q = { i: 0, foot: { w }, get e() { return a.e; }, door: null }; /* the shape Afoot expects of somebody at a car door */ this.dress(a); this.cast.push(a); g.afoot.guests(); return a;
  }
  dress(a, e = null) { a.w.size = wear(a.w, a.look, { helmet: !!e?.car.k.bike, riding: !!e, room: e ? headroom(e.spec) : 0 }).scale; }
  drop(a) { const i = this.cast.indexOf(a); if (i < 0) return; this.cast.splice(i, 1); if (a.q.door) this.g.afoot.shut(a.q); this.g.afoot.guests(); }
  /** Those on their feet: others step aside for them. */
  about() { return this.cast.filter(a => !a.L).map(a => a.w); }
  /** Those in a seat, for the renderer. */
  figures(L) { for (const a of this.cast) if (a.L) L.push(a.w); return L; }
  /** One moment on their feet, in the pose act once they stand still. */
  _pose(a, dt, act, want = STAND) { const w = a.w; if (w.act === a.act) w.act = 'stand'; w.update(dt, want); if (w.act !== 'stand') { a.act = ''; return; } if (a.act !== act) { a.act = act; w.t = 0; } w.act = act; }
  /** At the kerb: with the phone in the hand until the car comes, then waving. */
  _wait(a, p, at, dt) {
    const w = a.w, c = p.e.car, d = hypot2(c.p[0] - w.x, c.p[2] - w.z), near = !p.foot && d < 65, b = hypot2(at.x - w.x, at.z - w.z), back = b > 1 && d > 7; w.look = near ? [c.p[0], c.p[1] + .4, c.p[2]] : undefined;
    this._pose(a, dt, near ? d > 6 ? 'wave' : 'stand' : 'phone', back ? { x: (at.x - w.x) / b, z: (at.z - w.z) / b, run: false } : { x: 0, z: 0, face: near ? Math.atan2(c.p[0] - w.x, c.p[2] - w.z) : at.yaw });
  }
  /** Their business is done: they go home, or stay where they wanted to be. */
  _off(a, to = null) { a.k = 'off'; a.t = 0; a.stuck = 0; a.L = null; a.w.look = undefined; a.way = to ? [[to.x, to.z], ...(to.door ? [...to.via, [to.at.x, to.at.z]] : [])] : null; a.home = to?.door ? to : null; }
  /** They sit in a car whose driver has given up: out at the next stop. */
  _sulk(a) { a.k = 'sulk'; a.t = 0; }

  // ---- every frame, after the vehicles have moved
  update(dt) {
    const g = this.g, W = g.wx, sky = this._sky ||= {}; this.records(); sky.hour = g.hour; sky.rain = W.rain; sky.storm = W.storm; sky.white = W.white;
    for (const p of g.players) { const D = this.desks[p.i], T = this.now[p.i]; if (g.phones.free(p) && !g.mission) { const [x, y, z] = g.at(p), o = D.update(dt, { x, y, z }, sky, this.seat(p)); if (o) this._ring(p, o); } if (D.job && T) { T.t += dt; if (T.o.app === 'ride') this._ride(p, T, dt); else this._food(p, T, dt); for (const t of T.J.words.splice(0)) this.say(p, T.o, t); } }
    for (const p of g.players) { const w = p.foot?.w; if (!w) continue; w.load = this.now.some(T => T?.bag?.who === p.i) && !g.guest.seated(p); if (w.grab > 0) w.grab = Math.max(0, w.grab - dt); } for (const a of [...this.cast]) if (a.k === 'off') this._leave(a, dt); else if (a.k === 'sulk') this._out(a, dt);
    for (const d of this.doors) { const was = d.t; d.t = clamp(d.t + Math.sign(d.to - d.t) * Math.min(Math.abs(d.to - d.t), dt * (d.to ? 2.1 : 1.7)), 0, 1); if (was > 0 && d.t === 0) g.audio.play('home_shut', { pos: [d.a.door.x, d.a.door.y + 1, d.a.door.z] }); } this.doors = this.doors.filter(d => d.t > 0 || d.to > 0); for (const s of this.steps) s.t += dt; this.steps = this.steps.filter(s => s.t < 90 && !s.gone); if ((this.ft = (this.ft || 0) - dt) < 0) { this.ft = 1.5; if (this.gaps.length) this._fill(); }
  }
  /** Somebody calls. */
  _ring(p, o) {
    const g = this.g, ph = g.phones.of(p), A = APPS[o.app], open = ph.focus && (ph.page.f === PAGES[o.app] || ph.page.f === PAGES.offer); g.audio.play('phone_ring', { gain: open ? .4 : .8 }); g.input.rumble(p.i, .05, .3, 160); ph.dirty = true; if (open) return; const k = g.input.hint('phone', p.i), far = g.afoot.far(o.len);
    ph.tell({ app: A.c, icon: (g, x, y, s) => appIcon(g, o.app, x, y, s), title: o.app === 'ride' ? `${o.first}, ${cr(o.cr)}` : `${o.shop.name}, ${cr(o.cr)}`, text: `${far} to ${o.to.name}. ${g.input.lastDev === 'touch' && !p.i ? 'Tap here' : `Press ${k}`} to look at it.`, ask: PAGES.offer, arg: o, ttl: 8 });
  }
  say(p, o, text) { const g = this.g, ph = g.phones.of(p), J = this.desks[p.i].job; if (J) { J.heard = text; J.heardAt = ph.t; ph.dirty = true; } p.hud.say(text, o.first); g.audio.play('speak', { gain: .5, rate: (o.look.sex === 'f' ? 1.16 : .84) * (.95 + Math.random() * .1) }); }

  // ---- a ride
  _ride(p, T, dt) {
    const g = this.g, { J, o, a } = T, w = a.w, e = p.e, c = e.car, near = J.stage === 'fetch' && (arrived(c.p, o.from.stop, c.speed) || (c.speed < 1.1 && hypot2(c.p[0] - w.x, c.p[2] - w.z) < 8 && Math.abs(c.p[1] - w.y) < 4));
    if (J.stage === 'fetch') {
      this._wait(a, p, o.from, dt); if (J.update(dt, this._s(p, T, dt)) === 'gone') { this.cancel(p, `${o.first} got tired of waiting`); return; } T.still = near && !p.foot && !w.seq && w.lh <= 0 ? T.still + dt : 0; if (T.still < .3) return;
      if (!this.seat(p)) { if (T.told < T.t) { T.told = T.t + 5; p.hud.message('No free seat', g.guest.of(p) ? 'Somebody rides with you already' : `The ${e.spec.name} is built for one`, '', 3000); g.audio.play('ui_error'); } return; } J.stage = 'board'; a.e = e; a.q.i = p.i; T.way = null; T.b = 0; w.look = undefined; return;
    }
    if (J.stage === 'board') {
      if (!w.seq) { // to the door on their own feet
        T.b += dt; if (c.speed > 1.6 || p.foot) { J.stage = 'fetch'; T.still = 0; a.e = null; return; } if (!T.way || (T.look -= dt) <= 0) { T.look = .4; T.way = w._way(e, undefined, true); } const [x, z] = T.way.P[0], d = hypot2(x - w.x, z - w.z); if (d < 1.3 || T.b > 4.5) { if (!g.guest.busy(e)) { a.act = ''; w.act = 'stand'; w.enter(e, () => this._in(p, T), true); } else this._pose(a, dt, 'stand'); } else this._pose(a, dt, 'stand', { x: (x - w.x) / d, z: (z - w.z) / d, run: d > 3.5 }); return;
      } if (w.seq.t < 0 && c.speed > 1.6) { w.seq = null; w.v = w.vx = w.vz = 0; w.act = 'stand'; J.stage = 'fetch'; T.still = 0; a.e = null; return; } w.update(dt, STAND); if (J.stage === 'board') g.afoot._door(a.q, dt); return;
    }
    if (J.stage === 'ride') {
      this._gaze(a, dt, J); J.update(dt, this._s(p, T, dt)); if (p.foot && hypot2(c.p[0] - p.foot.w.x, c.p[2] - p.foot.w.z) > 160 && (T.lost = (T.lost || 0) + dt) > 12) { this.cancel(p, `${o.first} went looking for somebody else`); return; }
      T.still = arrived(c.p, o.to.stop, c.speed) && !g.guest.busy(e) ? T.still + dt : 0; if (T.still > .35 && this._get(a, p, T)) { J.stage = 'alight'; T.still = 0; } return;
    }
    if (J.stage === 'alight') { w.update(dt, STAND); g.afoot._door(a.q, dt); if (!w.seq) { if (a.q.door) return; a.e = null; this._off(a, o.to); w.look = [c.p[0], c.p[1] + .6, c.p[2]]; a.bye = 1.6; this._paid(p); } }
  }
  /** They sit. */
  _in(p, T) {
    const g = this.g, a = T.a, e = p.e; g.afoot.shut(a.q); a.L = new Lift(e.spec); a.e = e; a.see = { t: 0, yaw: 0, pitch: 0 }; this.dress(a, e); g.afoot.guests(); T.J.aboard(); T.still = 0; g.sim.hist = []; g.input.rumble(p.i, .1, .25, 70); g.reroute(); const ph = g.phones.of(p); ph.dirty = true; p.hud.message(`${T.o.first} is in`, `To ${T.o.to.name}`, '', 3400);
  }
  /** Open the door for them. False when it cannot be opened here. */
  _get(a, p, T) {
    const g = this.g, w = a.w, e = a.e, s = w.exit(e, true); if (!s) { if (p && (T?.told || 0) < (T?.t || 0)) { T.told = T.t + 4; p.hud.message(`No room to get ${e.car.k.bike ? 'off' : 'out'}`, `Move the ${what(e)} a little`, '', 2600); g.audio.play('ui_error'); } return false; } free(w); a.L = null; this.dress(a); w.leave(e, s, true); g.sim.hist = []; g.afoot.guests(); return true;
  }
  /** The driver holds still while somebody is in the door. */
  hold(p, I) { const a = this.cast.find(a => a.e === p.e), s = a?.w.seq; if (!s || (!s.out && s.t < 0)) return; I.throttle = I.brake = I.steer = 0; I.hand = 1; I.hit.reset = I.resetHeld = false; }
  /** At somebody's door, or getting out: nobody else can use it. */
  busy(e) { return this.cast.some(a => a.e === e && !!a.w.seq); }
  /** What a vehicle does, for those inside and what they hold. */
  _s(p, T, dt) {
    const g = this.g, c = p.e.car, s = T.s ||= {}, R = g.audio.music, to = T.J.stage === 'ride' || T.J.stage === 'carry' ? T.o.to : T.o.from, dx = to.x - c.p[0], dz = to.z - c.p[2], foot = p.foot && !g.guest.seated(p); if (c.grounded === 0) { T.air += dt; s.air = 0; } else { s.air = T.air; T.air = 0; }
    s.v = foot ? p.foot.w.v : c.speed; s.kmh = Math.abs(c.kmh); s.af = foot ? 0 : c.af || 0; s.al = foot ? 0 : c.w[1] * c.speed; s.hits = T.hits.splice(0); s.dirt = !foot && c.wheels.filter(w => w.on && !TAR.has(w.surf)).length > 1; s.drift = !foot && c.speed > 8 && Math.abs(c.vl || 0) > 3.2; s.radio = !!R.id && !R.away && R.phase !== 'off'; s.horn = !!p.inp?.hit.horn; s.in = !p.foot; s.near = g.phones.of(p).nav?.left ?? hypot2(dx, dz); s.side = dx * c.f[2] - dz * c.f[0]; if (foot) s.air = 0; return s;
  }
  /** Something has hit a vehicle, or somebody has come down hard from a jump. */
  hit(e, v) { for (const p of this.g.players) { const T = this.now[p.i]; if (T && (T.o.app === 'ride' ? p.e : this._carrier(T)?.e) === e) T.hits.push(v); } }
  fell(p, v) { for (const T of this.now) if (T?.bag?.who === p.i && v > 5.5) T.hits.push(v - 3.6); }
  /** Passengers look out of the window, at the road, and at whoever they are talking to. */
  _gaze(a, dt, J) { const S = a.see, L = a.L; if (!S || !L) return; const side = L.w || 0; if ((S.t -= dt) <= 0) { const r = Math.random(), talk = J && J.quiet > 1; S.t = talk ? 1.4 + Math.random() * 1.6 : 2 + Math.random() * 4.5; S.yaw = talk && r < .65 ? -side * 1.05 : r < .45 ? side * (.7 + Math.random() * .7) : r < .8 ? 0 : -side * .5; S.pitch = r < .12 ? -.5 : -.06 + Math.random() * .1; } L.yaw = damp(L.yaw, S.yaw, 5, dt); L.pitch = damp(L.pitch, S.pitch, 5, dt); }
  /** Once the vehicles are where they will be drawn. */
  settle(dt) { for (const a of this.cast) { const V = a.L && a.e?.vis; if (!V) continue; if (a.k === 'sulk') this._gaze(a, dt, null); if (a.L.spec !== a.e.spec && !a.L.on(a.e.spec)) continue; a.L.ride(a.w, a.e, V.p, V.q, dt); a.w.car = V; } }

  // ---- afterwards
  _leave(a, dt) {
    const g = this.g, w = a.w; a.t += dt; if (a.bye > 0) { a.bye -= dt; this._pose(a, dt, 'wave', { x: 0, z: 0, face: Math.atan2(w.look[0] - w.x, w.look[2] - w.z) }); if (a.bye <= 0) w.look = undefined; return; } const far = Math.min(...g.players.map(p => { const q = g.at(p); return hypot2(q[0] - w.x, q[2] - w.z); })); if (far > 90 || (far > 40 && a.t > 25) || (a.t > 150 && far > 18)) { this.drop(a); return; }
    if (a.in) { a.in -= dt; const d = a.home.door; w.x = damp(w.x, d.x + Math.sin(d.yaw) * .1, 5, dt); w.z = damp(w.z, d.z + Math.cos(d.yaw) * .1, 5, dt); w.yaw += wrapPi(d.yaw + Math.PI - w.yaw) * Math.min(1, dt * 9); if (a.in <= .35) this.door(a.home, 0); if (a.in <= .05) this.drop(a); return; }
    const t = a.way?.[0]; if (!t) { if (a.home && !a.in) { this.door(a.home, 1); a.in = 1.5; return; } this._pose(a, dt, a.t % 40 < 26 ? 'phone' : 'stand'); return; } let [x, z] = t; const e = g.sim.cars.find(e => Math.abs(e.car.p[0] - w.x) < 14 && Math.abs(e.car.p[2] - w.z) < 14 && this._blocks(e, w, x, z)); if (e) [x, z] = this._round(e, w, x, z); const d = hypot2(x - w.x, z - w.z), X = w.x, Z = w.z; if (d < .3 && !e) { a.way.shift(); a.stuck = 0; return; } this._pose(a, dt, 'stand', { x: (x - w.x) / (d || 1), z: (z - w.z) / (d || 1), run: false }); a.stuck = hypot2(w.x - X, w.z - Z) < .25 * dt ? a.stuck + dt : 0; if (a.stuck > 1.2) { a.stuck = 0; a.way.shift(); if (!a.way.length) a.home = null; }
  }
  /** Does a vehicle stand between somebody and where they want to go? */
  _blocks(e, w, x, z) { const p = reach(e, w.x, w.z), q = reach(e, x, z), k = e.car.k, A = k.hx + .32, B = k.hz + .32; let t0 = 0, t1 = 1; for (const [s, d, m] of [[p.a, q.a - p.a, A], [p.b, q.b - p.b, B]]) { if (Math.abs(d) < 1e-6) { if (Math.abs(s) >= m) return false; continue; } let a = (-m - s) / d, b = (m - s) / d; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b); } return t0 < t1 - 1e-6; }
  /** The corner to walk round. */
  _round(e, w, x, z) { const p = reach(e, w.x, w.z), q = reach(e, x, z), c = e.car, k = c.k, A = k.hx + .55, B = k.hz + .55; let b = null; for (const u of [-A, A]) for (const v of [-B, B]) { const l = hypot2(u - p.a, v - p.b) + hypot2(u - q.a, v - q.b), X = c.p[0] + p.fz * u + p.fx * v, Z = c.p[2] - p.fx * u + p.fz * v; if (hypot2(u - p.a, v - p.b) < .35) continue; if (this._blocks({ car: { ...c, p: c.p, f: c.f, k: { ...k, hx: k.hx - .1, hz: k.hz - .1 } } }, w, X, Z)) continue; if (!b || l < b.l) b = { l, X, Z }; } return b ? [b.X, b.Z] : [x, z]; }
  _out(a, dt) { const w = a.w, e = a.e; a.t += dt; if (a.L) { if (e.car.speed < .6 && a.t > .8 && !this.g.guest.busy(e)) { if (!this._get(a) && a.t > 8) this.drop(a); } return; } w.update(dt, STAND); this.g.afoot._door(a.q, dt); if (!w.seq && !a.q.door) { a.e = null; this._off(a); } }
  /** Open (1) or shut (0) somebody's front door. */
  door(home, to) { let d = this.doors.find(d => d.a === home); if (!d) { if (!to) return; this.doors.push(d = { a: home, t: 0, to: 0 }); } if (to && !d.to) this.g.audio.play('home_open', { pos: [home.door.x, home.door.y + 1, home.door.z] }); d.to = to; }

  // ---- a delivery
  /** Whoever has the bag: a player, or null while it is on the shelf. */
  _carrier(T) { return T?.bag && T.bag.who >= 0 ? this.g.players[T.bag.who] || null : null; }
  _food(p, T, dt) {
    const g = this.g, { J, o, bag } = T, q = this._carrier(T); if (bag) bag.t += dt; if (J.stage === 'carry') { if (!q) { this.cancel(p, 'The bag is lost'); return; } J.update(dt, this._s(q, T, dt)); return; } if (J.stage !== 'ring') return;
    // at the front door
    T.r += dt; const D = o.to.door, w = q?.foot?.w; if (T.r > T.open && !T.a) { this.door(o.to, 1); const a = T.a = this.person(o.look, { x: D.x + Math.sin(D.yaw) * .16, z: D.z + Math.cos(D.yaw) * .16, y: D.y, yaw: D.yaw }, o.seed, o.first); a.k = 'door'; a.w.y = Math.max(D.y, o.to.at.y); }
    const a = T.a; if (a) { a.w.t += dt; a.w.act = T.r > T.open + 1.5 ? 'wave' : 'talk'; if (w) a.w.look = [w.x, w.y + 1.6 * w.size, w.z]; if (T.r > T.open + .75 && bag.who >= 0) { bag.who = -2; bag.a = a; g.audio.play('bag', { pos: [D.x, D.y + 1, D.z] }); const n = J.stars(); T.word = J.bye(n); this.say(p, o, T.word); if (q !== p) q?.hud.say(T.word, o.first); a.w.hold = 'bag'; a.bag = o.shop.b; } if (T.r > T.open + 1.9) { a.k = 'done'; a.home = o.to; this._paid(p); this._shut(a, o.to); } }
  }
  /** They go back in with their dinner. */
  _shut(a, home) { a.k = 'off'; a.t = 0; a.way = null; a.home = home; a.in = 1.35; a.w.look = undefined; a.w.act = 'stand'; }
  /** What somebody on foot can do here, for the key that uses things. */
  offer(p) {
    const w = p.foot?.w; if (!w || p.trip || p.ride || w.seq || w.sat || w.air || w.lh > 0) return null; for (const T of this.now) {
      if (!T?.bag || !T.J) continue; const { J, o, bag } = T, S = o.shop; if (J.stage === 'fetch') { if (hypot2(w.x - S.pick.x, w.z - S.pick.z) < SHELF && Math.abs(w.y - S.y) < 1.4) return { text: `Take the bag for ${o.first}`, go: () => this.take(p, T) }; }
      else if (J.stage === 'carry' && bag.who === p.i) { const A = o.to.at; if (hypot2(w.x - A.x, w.z - A.z) < DOOR && Math.abs(w.y - A.y) < 1.6) return o.step ? { text: 'Leave it on the step', go: () => this.leave(p, T) } : { text: 'Ring the bell', go: () => this.ring(p, T) }; }
    } return null;
  }
  take(p, T) { const g = this.g, { J, o, bag } = T, S = o.shop; bag.who = p.i; bag.t = 0; J.aboard(); T.reach = p.i; p.foot.w.grab = .5; g.audio.play('bag', { pos: [S.pick.x, S.y + 1, S.pick.z] }); g.input.rumble(p.i, .05, .15, 80); p.hud.message(`${o.items.map(i => (i[0] > 1 ? i[0] + ' ' : '') + i[1]).join(', ')}`, `For ${o.first}, ${o.to.name}`, 'orange', 4400); g.reroute(); for (const q of g.players) g.phones.of(q).dirty = true; }
  ring(p, T) { const { J, o } = T, D = o.to.door; J.stage = 'ring'; T.r = 0; T.open = 1.2 + Math.random() * 1.1; p.foot.w.grab = .45; this.g.audio.play('doorbell', { pos: [D.x, D.y + 1.4, D.z] }); this.g.input.rumble(p.i, .03, .1, 60); }
  /** On the step, with a picture as proof. */
  leave(p, T) {
    const g = this.g, { J, o, bag } = T, A = o.to.at, D = o.to.door, own = g.players.find(q => this.now[q.i] === T); J.stage = 'done'; bag.who = -2; const s = { x: D.x + Math.sin(D.yaw) * .42 + Math.cos(D.yaw) * .24, z: D.z + Math.cos(D.yaw) * .42 - Math.sin(D.yaw) * .24, y: Math.max(D.y, A.y), yaw: D.yaw + .3, b: o.shop.b, t: 0 }; this.steps.push(s); p.foot.w.grab = .5; g.audio.play('bag', { pos: [s.x, s.y, s.z] }); setTimeout(() => g.audio.play('camera', { gain: .7 }), 420); g.flash?.(p); this._paid(own || p);
  }

  // ---- the money
  _paid(p) {
    const g = this.g, D = this.desks[p.i], b = D.finish(); if (!b) return; this.now[p.i] = null; { const k = g.meals.boost(p, 'full'); if (k > 1) { const m = Math.round(b.cr * (k - 1)); b.cr += m; b.lines.push(['Well fed', m]); } } g.pf.pay(b.cr); g.pf.save(); const ph = g.phones.of(p); ph.home(); ph.open(PAGES.bill, b); ph.peek = 7; ph.dirty = true; g.audio.play('cash'); if (b.rank) setTimeout(() => g.audio.play('stripe'), 900); p.hud.message(cr(b.cr), `${b.stars} ${b.stars === 1 ? 'star' : 'stars'} from ${b.first}`, b.stars > 3 ? 'yellow' : 'dark', 3600); g.reroute();
  }

  // ---- finding the way
  /** Where this player has to go for their job, or for that of whoever they ride with: on foot to the shelf or the door, on wheels to the kerb. */
  goal(p) {
    const g = this.g, h = g.guest.seated(p) && g.guest.host(p); if (h) return this.goal(h); const T = this.now[p.i]; if (!T) return null; const { J, o } = T, foot = !!p.foot; if (o.app === 'ride') return J.stage === 'fetch' || J.stage === 'board' ? { ...o.from.stop, name: `${o.first}, ${o.from.name}` } : { ...o.to.stop, name: o.to.name };
    if (J.stage === 'fetch') { const S = o.shop; return foot ? { x: S.pick.x, z: S.pick.z, y: S.y, name: S.name } : { ...o.from.stop, name: S.name }; } return foot ? { ...o.to.at, name: o.to.name } : { ...o.to.stop, name: o.to.name };
  }
  /** The line at the top of the picture. */
  task(p) {
    const T = this.now[p.i]; if (!T) return null; const g = this.g, { J, o } = T, G = this.goal(p), q = g.at(p), m = g.phones.of(p).nav?.left ?? hypot2(G.x - q[0], G.z - q[2]), far = g.afoot.far(m); if (o.app === 'ride') return J.stage === 'fetch' ? { task: `Pick up ${o.first}`, taskNum: far } : J.stage === 'board' ? { task: `${o.first} is getting ${p.e.car.k.bike ? 'on' : 'in'}`, taskNum: '' } : J.stage === 'alight' ? { task: `${o.first} is getting ${p.e.car.k.bike ? 'off' : 'out'}`, taskNum: '' } : J.wish ? { task: J.wish.task, taskNum: clock(J.wish.ok - J.wish.t) } : { task: `To ${o.to.name}`, taskNum: J.left > 0 ? clock(J.left) : 'Late' };
    return J.stage === 'fetch' ? { task: `Get the order at ${o.shop.name}`, taskNum: far } : J.stage === 'ring' ? { task: 'Somebody is coming', taskNum: '' } : { task: `To ${o.to.name}`, taskNum: J.left > 0 ? clock(J.left) : 'Late' };
  }
  /** A ring of light on the ground where a car should stop. */
  gate(p) { const T = this.now[p.i]; if (!T || p.foot || !['fetch', 'ride', 'carry'].includes(T.J.stage)) return null; const s = T.J.stage === 'fetch' ? T.o.from.stop : T.o.to.stop, q = this.g.at(p); if (hypot2(s.x - q[0], s.z - q[2]) > 260) return null; return { x: s.x, y: s.y, z: s.z, w: 3.2, tx: Math.sin(s.yaw), tz: Math.cos(s.yaw) }; }
  /** The point that the tag hangs over: above somebody's head, over the shelf, over the door. */
  _spot(p) { const T = this.now[p.i]; if (!T) return null; const { J, o, a } = T; if (o.app === 'ride') return J.stage === 'fetch' && a ? [a.w.x, a.w.y + 2.15 * a.w.size, a.w.z, o.first] : J.stage === 'ride' ? [o.to.x, o.to.y + 2.4, o.to.z, o.to.name] : null; if (J.stage === 'fetch') { const S = o.shop, F = p.foot && hypot2(p.foot.w.x - S.pick.x, p.foot.w.z - S.pick.z) < 26; return F ? [S.pick.x, S.y + 1.9, S.pick.z, 'Orders'] : [S.x, S.y + (S.kind === 'town' ? 4.2 : 5.2), S.z, S.name]; } if (J.stage === 'carry') { const D = o.to.door; return [D.x, D.y + 2.75, D.z, o.to.name]; } return null; }
  /** The tag itself, a little sign in the picture; at the edge with an arrow when what it means is not in sight. */
  tag(p, dt, aspect) {
    const H = p.hud.el, W = H.clientWidth, Y = H.clientHeight, S = this._spot(p); let t = this.tags[p.i]; if (t && t.el.parentNode !== H) { t.el.remove(); t = this.tags[p.i] = null; } if (!S || !W) { if (t && t.op !== 0) t.el.style.opacity = t.op = 0; return; } if (!t) { const b = h('b'), s = h('span'), el = h('div', { class: 'jobtag' }, h('i'), h('p', {}, b, s)); H.prepend(el); t = this.tags[p.i] = { el, b, s, txt: '', name: '', op: 0, a: 0, mx: null }; }
    const T = this.now[p.i], v = p.v, X = S[0] - v.x, Q = S[1] - v.y, Z = S[2] - v.z, D = Math.hypot(X, Q, Z); let fx = v.tx - v.x, fy = v.ty - v.y, fz = v.tz - v.z; const l = Math.hypot(fx, fy, fz) || 1; fx /= l; fy /= l; fz /= l; const hl = hypot2(fx, fz) || 1, rx = -fz / hl, rz = fx / hl, ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy, F = Math.tan(v.fov * Math.PI / 360), d = X * fx + Q * fy + Z * fz, x = X * rx + Z * rz, y = X * ux + Q * uy + Z * uz, q = Math.max(d, 1e-3) * F; let sx = .5 + x / (q * aspect) / 2, sy = .5 - y / q / 2; const mx = clamp(70 / W, .04, .3), my = clamp(74 / Y, .06, .3), rm = 1 - mx - (p.hud.side || 0), seen = d > .3 && sx > mx && sx < rm && sy > my * .7 && sy < 1 - my;
    if (!seen) { const flat = Math.max(hypot2(x, d), 1) * F; sx = d > .3 ? clamp(sx, mx, rm) : x > 0 ? rm : mx; sy = clamp(d > .3 && sx > mx && sx < rm ? sy : .5 - y / flat / 2, .24, 1 - my * 1.6); } if (t.mx === null || (seen && t.was)) { t.mx = sx; t.my = sy; } else { t.mx = damp(t.mx, sx, 14, dt); t.my = damp(t.my, sy, 14, dt); } t.was = seen; const want = D > (p.foot ? 420 : 520) || (!seen && !p.foot) ? 0 : p.foot || D > 7 ? 1 : 0; t.a = damp(t.a, want, 9, dt); const op = Math.round(t.a * 40) / 40; if (t.op !== op) t.el.style.opacity = t.op = op; if (!op) return;
    t.el.style.transform = `translate(${(t.mx * W).toFixed(1)}px,${(t.my * Y).toFixed(1)}px)`; const c = APPS[T.o.app].c; if (t.c !== c) t.el.style.setProperty('--c', t.c = c); const s = this.g.afoot.far(D); if (t.txt !== s) t.s.textContent = t.txt = s; if (t.name !== S[3]) t.b.textContent = t.name = S[3]; const e = seen ? '' : sx > .5 ? 'r' : 'l'; if (t.side !== e) { t.side = e; t.el.classList.toggle('r', e === 'r'); t.el.classList.toggle('l', e === 'l'); }
  }
  /** Bags and phones for the renderer: where they are, or who holds them. */
  things(L) {
    const g = this.g; for (const T of this.now) { const b = T?.bag; if (!b) continue; const S = T.o.shop, q = this._carrier(T); if (T.J.stage === 'fetch') { L.push({ k: 'bag', b: S.b, shelf: S }); continue; } if (q) { const e = g.guest.car(q); if (!e) L.push({ k: 'bag', b: S.b, w: q.foot.w, t: b.t }); else L.push({ k: 'bag', b: S.b, e, on: !!(g.guest.of(g.players.find(o => o.e === e) || q) || this.cast.some(a => a.L && a.e === e)) }); } else if (b.a) L.push({ k: 'bag', b: S.b, w: b.a.w, right: true, t: 9 }); }
    for (const a of this.cast) { if (a.bag && !L.some(t => t.w === a.w)) L.push({ k: 'bag', b: a.bag, w: a.w, right: true, t: 9 }); if (a.w.act === 'phone') L.push({ k: 'phone', w: a.w }); } for (const s of this.steps) L.push({ k: 'bag', b: s.b, at: s }); return L;
  }
}
export { smooth };
