// Flying along: whoever walks up to the island hopper or to the helicopter while it waits can climb in, sit at a window and look out until it lands. Here are the keys, the
// picture and the words; the seats and the way up the steps are in src/game/aboard.js. p.trip holds the flight of a player, p.foot stays: the walker sits in the seat.
import * as THREE from 'three';
import { Trip, CRAFT, axes, spot, crowd, settle } from '../game/aboard.js';
import { HOPPER, PAD, STRIP } from '../world/airport.js';
import { what } from './afoot.js';
import { SkyRides } from './skyride.js';
import { clamp, hypot2, smooth, wrapPi } from '../core/math.js';

const DIP = .24, NEAR = 3, TOWN = { pan: 'Port Lantern', gull: 'Gull Key' }, FIRST = { hop: ['flew', 1, 4000], heli: ['toured', 1, 4000] };
/** Where the island hopper stands, whether it is there or not. */
const STAND = { pan: { ...HOPPER, t: 'hop', y: 7 }, gull: { ...STRIP.stand, t: 'hop', y: STRIP.y } }, FIELD = { x: PAD.x, y: 7, z: PAD.z, yaw: Math.PI, t: 'heli' };

export class Rides {
  constructor(game) { this.g = game; this.full = new Map(); /* aircraft with a player in it, and who else is */ this.sky = new SkyRides(this); /* the cable car is ridden like an aircraft is flown in: what differs is there */ }
  /** The aircraft whose cabin a player sits in and looks out of; null outside. */
  inside(p) { const T = p?.trip; return T && T.q.stage === 'in' && !T.q.out ? T.f : null; }
  /** Somebody in a seat, wherever their camera is. */
  seated(p) { return p?.trip?.q.stage === 'in'; }
  _others(p) { return this.g.players.filter(q => q !== p && q.trip); }
  /** The foot of the steps of an aircraft, or of the place where it will stand. */
  _foot(f) { const C = CRAFT[f.t], o = spot(f, axes(f), C.foot[0], 0, C.foot[1]); return { x: o[0], y: o[1], z: o[2] }; }
  _near(p, f, r = NEAR) { const w = p.foot?.w; if (!w || Math.abs(w.y - f.y) > 2) return false; const s = this._foot(f); return hypot2(w.x - s.x, w.z - s.z) < r; }
  /** The desk of the island hopper in the hall. */
  _desk(p) { const w = p.foot?.w, d = this.D ||= this.g.world.airport.desks.find(d => d.t === 'hop'); return w && d && Math.abs(w.y - 7) < 1.5 && Math.abs(w.x - d.x) < d.w / 2 + .4 && w.z > d.z && w.z < d.z + 2.2; }

  // ---- getting on
  /** What can be done here, for the key that uses things. */
  offer(p) {
    if (p.trip ? p.trip.q.sky : this.sky.here(p)) return this.sky.offer(p); const A = this.g.air, w = p.foot?.w; if (p.trip) return this.seated(p) && !p.trip.dip && !(p.trip.q.flew && !p.trip.q.flying) ? { text: p.trip.q.tour ? 'Skip to the landing' : 'Skip the flight', go: () => this.skip(p) } : null; if (!w || w.seq || w.sat || A.closed) return null;
    for (const f of [...A.hoppers, A.heli]) if (f.phase === 'gate' && f.door > .5 && this._seat(p, f) >= 0 && this._near(p, f)) return { text: f.t === 'heli' ? 'Fly round the island' : `Fly to ${f.town}`, go: () => this.board(p, f) };
    for (const k in STAND) if (this._near(p, STAND[k], 6) && !A.hoppers.some(f => f.phase === 'gate' && f.at === k)) return { text: 'Wait for the island hopper', go: () => this._wait(p, STAND[k], () => A.jump()) };
    if (this._near(p, FIELD, 6) && A.heli.phase !== 'gate' && A.heli.phase !== 'down') return { text: 'Wait for the helicopter', go: () => this._wait(p, FIELD, () => A.home()) };
    if (this._desk(p)) return { text: 'Fly to Gull Key', go: () => this._checkIn(p) }; return null;
  }
  /** A free seat for them, or -1. */
  _seat(p, f) { const t = this._others(p).filter(q => q.trip.f === f).map(q => q.trip.q.n); return [0, 1].find(n => !t.includes(n)) ?? -1; }
  _new(p, f, from, trip) { const g = this.g, T = p.trip = { q: trip || new Trip(g.air, f, this._seat(p, f), from), f, dip: null, fade: new THREE.Vector4(.012, .012, .014, 0), over: false }; p.foot.ask = p.foot.sit = 0; p.foot.run = false; p.hud.el.classList.add('trip'); return T; }
  board(p, f) { const w = p.foot?.w; if (!w || p.trip || w.seq || w.sat || w.air || w.lh > 0 || this._seat(p, f) < 0) return false; this._new(p, f, { x: w.x, z: w.z }); return true; }
  /** Nobody is here: it gets dark, some time goes by, and there it stands. Not while the other player sits in it. */
  _wait(p, S, bring) { if (p.blink) return; if (this._others(p).some(q => q.trip.f.t === S.t)) { p.hud.message('It is on its way', 'The other player is sitting in it', 'blue', 2600); return; } p.blink = { fade: new THREE.Vector4(.012, .012, .014, 0) }; this._dip(p.blink, bring); }
  /** From the desk straight to the seat. */
  _checkIn(p) {
    const g = this.g, A = g.air, busy = this._others(p).some(q => q.trip.f.t === 'hop'); if (busy && !A.hoppers.some(f => f.phase === 'gate' && f.at === 'pan' && this._seat(p, f) >= 0)) { p.hud.message('The next one leaves in a few minutes', 'The other player is in the air', 'blue', 2600); return; }
    const q = A.hoppers.find(f => f.phase === 'gate' && f.at === 'pan') || A.hoppers[0], T = this._new(p, q, null); T.f.hold = false; T.q.stage = 'wait'; this._dip(T, () => { if (!A.hoppers.some(f => f.phase === 'gate' && f.at === 'pan')) A.jump(); const f = A.hoppers.find(f => f.phase === 'gate' && f.at === 'pan') || q; if (T.f !== f) T.f.hold = false; T.f = f; T.q = new Trip(A, f, Math.max(0, this._seat(p, f)), null); this._sit(p, T); });
  }
  _dip(T, then) { T.dip = { t: 0, then }; }
  _sit(p, T) { const g = this.g, w = p.foot.w; T.q.sit(w); this._people(); g.audio.play('clunk', { gain: .35, rate: 1.5 }); g.input.rumble(p.i, .04, .1, 60); this._hello(p, T); }
  _hello(p, T) {
    if (T.q.sky) { this.sky.hello(p, T); return; }
    const g = this.g, I = g.input, d = g.pf.d, n = d.flown = (d.flown || 0) + 1, t = T.q.tour ? 'Round the island' : `To ${T.f.town}`; if (n > 3 && !T.q.tour) { p.hud.message(t, 'Sit back and enjoy the view', 'blue', 3400); return; }
    p.hud.message(t, I.lastDev === 'touch' && g.players.length < 2 ? 'Drag to look around. Cam shows it from outside.' : `${I.hint('look', p.i)} to look around, ${I.hint('cam', p.i)} to see it from outside.${T.q.tour ? '' : ` ${I.hint('sit', p.i)} takes the other window.`}`, 'blue', 7000);
  }

  // ---- keys
  /** Before a player's keys reach the walker. */
  input(p, I, dt) {
    const T = p.trip, g = this.g; if (!T) return; if (!p.foot || g.mode !== 'roam' || g.race || g.versus) { this.drop(p); return; } const q = T.q;
    if (q.stage === 'in' && !T.dip) {
      const t = I.turn, lx = I.lx || 0; q.look((t ? t[0] : 0) - (clamp(lx * Math.abs(lx) * 1.3 + (I.glance || 0), -1.3, 1.3) * 1.9 + clamp(I.mx || 0, -1, 1) * 1.6) * dt, (t ? t[1] : 0) + (-(I.ly || 0) * 1.4 + clamp(I.my || 0, -1, 1) * 1.1) * dt);
      if (I.hit.cam) { this._dip(T, () => { q.out = !q.out; }); g.audio.play('ui_move'); } else if (I.hit.sit && !q.out) { const taken = this._others(p).filter(o => o.trip.f === T.f).map(o => o.trip.q.n); if (q.sky || (!q.tour && !taken.includes(1 - q.n))) this._dip(T, () => { q.cross(q.sky ? taken : []); q.place(p.foot.w); this._people(); g.audio.play('step_hard', { gain: .3, rate: .6 }); }); else g.audio.play('ui_error'); }
      else if (q.sky && (I.hit.action || I.hit.foot)) { if (q.docked) this.sky.leave(p); else if (I.hit.action) this.skip(p); else g.audio.play('ui_error'); } else if (I.hit.action) this.skip(p); else if (I.hit.foot && !q.flying) { g.audio.play('ui_back'); this._dip(T, () => this._out(p, false)); }
    }
    I.steer = I.throttle = I.brake = I.hand = I.look = I.glance = I.lx = I.ly = I.mx = I.my = I.run = I.zoom = I.notch = 0; I.turn = null; I.hit = {}; I.horn = I.resetHeld = false;
  }
  /** What else can be done, for the line at the bottom. */
  keys(p) { const T = p.trip, I = this.g.input, q = T?.q, L = [], n = q && 1 - q.n; if (!q || q.stage !== 'in') return L; if (q.sky) return this.sky.keys(p); L.push({ key: I.hint('cam', p.i), text: q.out ? 'Back to the seat' : 'From outside' }); if (!q.out && !q.tour && !this._others(p).some(o => o.trip.f === T.f && o.trip.q.n === n)) L.push({ key: I.hint('sit', p.i), text: 'Other window' }); if (!q.flying) L.push({ key: I.hint('foot', p.i), text: 'Get out' }); return L; }
  /** The line at the top: where to, and how long it takes. */
  task(p) { const T = p.trip; if (!T || T.q.stage !== 'in') return null; if (T.q.sky) return this.sky.task(p); const f = T.f, s = T.q.eta(), n = s === null ? '' : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; return { task: T.q.tour ? 'Round the island' : T.q.flying ? `To ${TOWN[f.to || f.at]}` : T.q.flew ? TOWN[f.at] : `To ${f.town}`, taskNum: n }; }

  // ---- every frame, after the planes have moved
  update(dt) {
    const g = this.g, P = g.players; this.sky.update(dt); if (!P.some(p => p.trip)) { if (this.full.size) this._people(); return; }
    for (const p of P) {
      const T = p.trip, F = p.foot; if (!T) continue; if (!F) { this.drop(p); continue; } const { q, f } = T, w = F.w; if (q.stage === 'off') continue; /* they skipped the rest, the other player flies on */ f.hold = true;
      if (q.stage === 'up') { if (q.climb(dt, w) && !T.dip) this._dip(T, () => this._sit(p, T)); }
      else if (q.stage === 'down') { if (q.climb(dt, w, -1) && !T.dip) this._end(p); }
      else if (q.stage === 'in') {
        const near = q.sky ? 0 : P.some(o => o !== p && o.trip?.f === f && o.trip.q.stage === 'up') ? 2 : P.some(o => o !== p && o.foot && !o.trip && this._near(o, f, 14)) ? 1 : 0; if (near === 1 && !T.told) { T.told = true; p.hud.message('Waiting for the other player', 'They can climb in as well', 'blue', 3200); } q.update(dt, w, near); F.cam.yaw = f.yaw;
        const say = q.remark(q.sky ? f.y - g.world.terrain(f.x, f.z) : 0); if (say) { g.audio.play('gong', { gain: q.sky ? .28 : .45, rate: q.sky ? 1.5 : 1.12 }); p.hud.message(say[0], say[1], 'brown', 4600); }
        if (q.there && !T.dip) this._dip(T, () => this._out(p, true));
      }
      F.at[0] = w.x; F.at[1] = w.y + .5; F.at[2] = w.z; F.near = false; F.spot = null; F.still = 0;
    }
    const t = g.engine.time; for (const [f, L] of this.full) settle(L, f, axes(f, this._m ||= new Float64Array(9)), t);
  }
  /** Fills the seats around the players. */
  _people() { const g = this.g, on = new Set(g.players.filter(p => this.seated(p) && !p.trip.q.sky).map(p => p.trip.f)); for (const f of [...this.full.keys()]) if (!on.has(f)) this.full.delete(f); for (const f of on) if (!this.full.has(f)) this.full.set(f, crowd(f)); if (g.engine.people) g.engine.people.riders = [...[...this.full.values()].flat(), ...this.sky.crowd()]; }

  // ---- getting off
  /** Down the steps. flew: they have arrived, and their vehicle comes along. */
  _out(p, flew) {
    const g = this.g, T = p.trip, { q, f } = T, w = p.foot.w; q.rise(w, flew && q.n === 0 && this._others(p).some(o => o.trip.f === f) ? 1.1 : 0); this._people(); if (flew) { this._welcome(p, q, f.at); g.savePos(); }
    /* the picture shows them coming down the steps, from the side from which their vehicle is in view, too */ const c = p.e.car.p, to = Math.atan2(c[0] - w.x, c[2] - w.z), a = f.yaw - 1.15, b = f.yaw + 1.15 - Math.PI; p.foot.cam.start(Math.abs(wrapPi(to - a)) < Math.abs(wrapPi(to - b)) ? a : b);
  }
  _welcome(p, q, at) {
    const g = this.g, d = g.pf.d, [k, s, c] = FIRST[q.f.t], first = !d[k]; let line = q.tour ? 'That was the whole island' : this._car(p, at); if (first) { d[k] = 1; d.stripes += s; g.pf.pay(c); g.refreshMarkers(); line = `${line}. First flight: ${s}\u00a0stripe and ${c.toLocaleString('en-US')}\u00a0cr`; } g.audio.play(first ? 'finish_win' : 'checkpoint', { gain: .7 }); p.hud.message(q.tour ? 'Back on the ground' : `Welcome to ${TOWN[at]}`, line, 'blue', first ? 7000 : 5000); if (!q.tour) { p.cam.first = true; g.reroute?.(); }
  }
  /** Their vehicle has come along: it waits in the car park. Gives the words for it. */
  _car(p, at) {
    const g = this.g, e = p.e, A = g.world.airport, P = at === 'gull' ? A.park : A.kerb, c = e.car.p, n = what(e); if (hypot2(c[0] - P.x, c[2] - P.z) < 240) return `Your ${n} is where you left it`; if (g.guest.of(p)) return `Your ${n} is still at the other airfield`; /* somebody sits in it */ const L = e.car.k.hz, long = L > 4.2, free = (x, z) => !g.lot.taken(x, z, 1.2) && !g.sim.cars.some(o => o !== e && hypot2(o.car.p[0] - x, o.car.p[2] - z) < 2.5 + Math.max(0, o.car.k.hz - 2.4));
    if (!e.trailer && !long) for (const u of at === 'gull' ? g.players.length > 1 ? [-1.5, 1.6] : [0, -1.5, 1.6] : g.players.length > 1 ? [-2.7, 2.7, 0] : [0, -2.7, 2.7]) { if (!free(P.x + u, P.z)) continue; g.sim.place(e, P.x + u, P.z, P.yaw, 1e9); e.empty?.wake(); return `Your ${n} is waiting in the car park`; }
    const m = g.afoot.fetch(p); return Number.isNaN(m) ? `Your ${n} is still at the other airfield` : `Your ${n} is waiting on the road, ${g.afoot.far(m)} away`;
  }
  /** Both feet on the ground. */
  _end(p) { const T = p.trip, w = p.foot?.w; if (!T) return; T.q.end(w); if (w) { const { x, y, z, yaw } = w; w.place(x, z, yaw, y + .5); } p.trip = null; p.hud.el.classList.remove('trip'); this._people(); }
  /** The rest of the flight in a blink. Somebody else in the same cabin flies on. */
  skip(p) {
    const T = p.trip, g = this.g, A = g.air; if (!T || T.dip || !this.seated(p)) return; g.audio.play('ui_select'); this._dip(T, () => {
      if (T.q.sky) { this.sky.skip(p); return; }
      const { q, f } = T, w = p.foot.w; if (this._others(p).some(o => o.trip.f === f)) { const at = q.to, S = q.tour ? FIELD : STAND[at], s = this._foot(S); T.q.end(w); T.q.stage = 'off'; T.over = true; w.place(s.x, s.z, S.yaw + Math.PI / 2, s.y + .5); p.foot.cam.start(S.yaw - .6); p.hud.el.classList.remove('trip'); this._people(); this._welcome(p, q, at || 'pan'); return; }
      const over = q.flew && f.phase === 'gate'; if (!over) q.tour ? A.home() : A.jump(); this._out(p, true);
    });
  }
  /** Out of it at once, whatever is going on: they stand beside the steps they came up. */
  drop(p) { const T = p.trip; if (!T) return; const w = p.foot?.w, [x, z, yaw, y] = this._back(T.q); T.q.end(w); w?.place(x, z, yaw, y + .5); p.trip = null; p.hud.el.classList.remove('trip'); this._people(); }
  /** Where they carry on the next time: on the ground, not up here. */
  save(p) { const T = p?.trip; if (!T) return null; if (T.q.stage !== 'in') return null; return this._back(T.q); }
  /** Beside the steps, or on the platform, where they got in. */
  _back(q) { if (q.sky) { const s = this.sky.stand(q); return [s.x, s.z, s.yaw, s.y]; } const S = q.tour ? FIELD : STAND[q.home], s = this._foot(S); return [s.x, s.z, S.yaw + Math.PI / 2, s.y]; }

  // ---- the picture
  /** Take over a player's view while they sit in there. */
  view(p, i, o, dt, aspect) {
    const g = this.g, E = g.engine, K = p.blink; if (K) { const D = K.dip; D.t += dt; if (D.then && D.t >= DIP) { D.then(); D.then = null; o.cut = true; E.cars.cut(i); } K.fade.w = clamp(D.then ? D.t / DIP : 2 - D.t / DIP, 0, 1); o.fade = K.fade; if (D.t >= DIP * 2) p.blink = null; }
    const T = p.trip; if (!T) return; const D = T.dip;
    if (D) { D.t += dt; if (D.then && D.t >= DIP) { const f = D.then; D.then = null; f(); o.cut = true; E.cars.cut(i); if (T.q.stage !== 'in' && p.foot) { g.afoot.aim(p, 1e-4, aspect); const v = p.v; o.pos.set(v.x, v.y, v.z); o.target.set(v.tx, v.ty, v.tz); o.up.set(...v.up); o.fov = v.fov; o.near = v.near; o.focus.set(p.foot.w.x, p.foot.w.y + .4, p.foot.w.z); } } T.fade.w = clamp(D.then ? D.t / DIP : 2 - D.t / DIP, 0, 1); o.fade = T.fade; if (D.t >= DIP * 2) { T.dip = null; if (T.over && p.trip === T) p.trip = null; } }
    const q = T.q, f = T.f; if (q.stage !== 'in') return; const V = T.v ||= { p: [0, 0, 0], d: [0, 0, 1], up: [0, 1, 0], fov: 60 }, w = g.world, up = q.sky ? f.y - w.terrain(f.x, f.z) : f.y - (f.x < 0 ? 7 : 22.5); q.view(E.time, aspect, V, (x, z, y) => Math.max(w.ground(x, z, y, this._o ||= {}).y, w.waterLevel(x, z, y)));
    o.pos.set(...V.p); o.target.set(V.p[0] + V.d[0] * 20, V.p[1] + V.d[1] * 20, V.p[2] + V.d[2] * 20); o.up.set(...V.up); o.fov = V.fov; o.own = null; o.foot = true; o.blur = 0; o.enter = null; o.cockpit = false; o.dash = undefined; const k = smooth(10, 90, up);
    if (q.out) { o.near = .5; o.hide = null; o.focus.set(f.x, f.y + 1.5, f.z); o.radii = [24, 72 + 90 * k, 300 + 300 * k]; o.vignette = 0; return; }
    E.planes.inside[i] = f; o.near = .15 * E.planes.grow(f); o.hide = p.foot.w; o.focus.set(...V.p); o.radii = [8, 60 + 90 * k, 280 + 320 * k]; o.vignette = .2;
  }
}
