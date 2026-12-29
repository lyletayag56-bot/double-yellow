// Riding along: with two players, one can get in with the other, sit beside the driver, on the back of the motorcycle or in the bus, and look round while they drive.
// p.ride holds who drives and how far they have got: 'go' (waiting for the door), 'in', 'sit', 'out'. p.foot stays, it is the walker who sits there, and their own vehicle waits where
// they left it. The seats and the way into them are in src/game/board.js, how somebody sits and what they see in src/game/lift.js.
import { Lift, driver, free } from '../game/lift.js';
import { guest as seatOf } from '../game/board.js';
import { ChaseCam } from '../game/camera.js';
import { dress, what } from './afoot.js';
import { clamp, hypot2 } from '../core/math.js';

const STILL = .7, REACH = 1.6, NONE = {}, VIEW = ['From outside', 'From further away', 'Back to the seat'];
const name = p => `Player ${p.i + 1}`;

export class Guests {
  constructor(game) { this.g = game; this.outside = [0, 0]; /* the view each player had the last time */ this.told = [0, 0]; this.heads = [null, null]; /* the drivers, as the one beside them sees them */ }
  /** Whoever drives the vehicle that this player sits in, or is climbing into or out of. */
  host(p) { return p?.ride ? this.g.players[p.ride.h] || null : null; }
  /** In the seat, wherever their camera is. */
  seated(p) { return p?.ride?.stage === 'sit'; }
  /** The vehicle somebody sits in, at the wheel or beside it; null on foot. */
  car(p) { return this.seated(p) ? this.host(p)?.e || null : p.foot ? null : p.e; }
  /** Who rides with this player, or is about to. */
  of(q) { return this.g.players.find(p => p.ride?.h === q.i) || null; }
  /** Is somebody else at one of its doors? */
  busy(e, but) { return this.g.players.some(p => p !== but && (p.foot?.w.seq?.e === e || p.door?.e === e)); }
  /** Why this player cannot ride with that one, in two lines; null when they can. */
  _why(q) { const e = q.e; return !seatOf(e.spec) ? ['There is only one seat', `The ${e.spec.name} is built for one`] : e.car.k.bike && q.foot ? [`Wait for ${name(q)}`, 'The rider gets on first'] : null; }

  /** The same for the menu, where it happens behind a dark screen: one short reason, or null. */
  no(p, q) { const n = name(q); return !seatOf(q.e.spec) ? `The ${q.e.spec.name} has only one seat` : p.trip ? `${name(p)} is on a flight` : q.trip ? `${n} is on a flight` : q.foot ? `${n} is on foot` : null; }

  // ---- getting in
  /** What can be done here, for the key that uses things. */
  offer(p) { const w = p.foot?.w; if (!w || p.ride || p.trip || w.seq || w.sat || w.air || w.lh > 0) return null; const q = this.g.players.find(q => q !== p && this.host(q) !== p && w.near(q.e, REACH) && q.e.car.speed < 3); return q ? { text: `Ride with ${name(q)}`, go: () => this.board(p, q) } : null; }
  /** The key for the own door also opens this one, when the own vehicle is somewhere else. */
  take(p) { const o = this.offer(p); if (o) { this.g.audio.play('ui_select'); o.go(); } return !!o; }
  board(p, q) { const g = this.g, no = this._why(q) || (q.e.car.speed > 1.6 ? [`${name(q)} has to stop first`, ''] : null); if (no) { p.hud.message(no[0], no[1], '', 2600); g.audio.play('ui_error'); return false; } p.ride = this._new(p, q, 'go'); return true; }
  _new(p, q, stage) { return { h: q.i, stage, t: 0, out: this.outside[p.i], want: false, still: 0, L: null, cam: null, at: null }; }
  /** Straight into the seat, behind a dark screen. */
  put(p, q) {
    const g = this.g, A = g.afoot; if (!q || p === q || q.trip || this.host(q) === p || this._why(q)) return false; if (p.ride) this.drop(p); if (p.foot) g.rides.drop(p); else { const c = p.e.car, fast = c.speed > 3, w = A.walker(p); w.place(c.p[0], c.p[2], c.yaw, c.p[1] + .5); A.empty(p); A.on(p, w); if (fast) A.fetch(p); /* not in the middle of the road */ }
    p.ride = this._new(p, q, 'in'); this._sit(p); return true;
  }
  _sit(p) {
    const g = this.g, r = p.ride, q = this.host(p), e = q.e, F = p.foot; g.afoot.shut(p); r.L = new Lift(e.spec); r.stage = 'sit'; r.want = false; r.at = null; F.ask = F.sit = 0; F.run = F.keep = F.tell = false; p.cut = true; p.hud.el.classList.add('trip'); g.afoot.guests(); g.input.rumble(p.i, .1, .25, 70); this.settle(0); this._place(p);
    const I = g.input, k = a => ({ ',': 'Comma', '.': 'Full stop', '\\': 'Backslash' })[I.hint(a, p.i)] || I.hint(a, p.i), first = this.told[p.i]++ < 2; p.hud.message(`Riding with ${name(q)}`, first ? `${k('look')} to look around, ${k('cam')} to see it from outside, ${k('foot')} to get ${e.car.k.bike ? 'off' : 'out'}` : null, 'blue', first ? 6500 : 2400); if (!q.foot) q.hud.message(`${name(p)} rides with you`, null, 'blue', 2400);
  }

  // ---- the driver
  /** Before the keys reach the car: it stands still while the other one is in the door. */
  hold(p, I) { const q = this.of(p), s = q?.foot?.w.seq; if (!s || q.ride.stage === 'sit' || (!s.out && s.t < 0)) return; I.throttle = I.brake = I.steer = 0; I.hand = 1; I.hit.reset = false; }

  // ---- keys
  /** Before a player's keys reach the walker. */
  input(p, I, dt) {
    const r = p.ride, g = this.g; if (!r) return; if (!p.foot || !this.host(p) || g.mode !== 'roam' || g.race || g.versus) { this.drop(p); return; } if (r.stage !== 'sit') return;
    const t = I.turn, lx = I.lx || 0, L = r.L; L.look((t ? t[0] : 0) - (clamp(lx * Math.abs(lx) * 1.3 + (I.glance || 0), -1.3, 1.3) * 1.9 + clamp(I.mx || 0, -1, 1) * 1.6) * dt, (t ? t[1] : 0) + (-(I.ly || 0) * 1.4 + clamp(I.my || 0, -1, 1) * 1.1) * dt);
    if (I.hit.cam) { r.out = this.outside[p.i] = (r.out + 1) % 3; if (r.cam) r.cam.first = true; L.free[0] = L.free[1] = 0; p.cut = true; g.audio.play('ui_move'); } if (I.hit.foot) this.ask(p);
    I.steer = I.throttle = I.brake = I.hand = I.look = I.glance = I.lx = I.ly = I.mx = I.my = I.run = I.zoom = I.notch = 0; I.turn = null; I.hit = {}; I.horn = I.resetHeld = false;
  }
  /** They would like to get out: at once when it stands, otherwise the driver is told, and it happens at the next stop. */
  ask(p) {
    const g = this.g, r = p.ride, q = this.host(p); if (r.want) { r.want = false; g.audio.play('ui_back'); return; } r.want = true; r.still = q.e.car.speed < STILL ? 1 : 0; if (r.still) return; g.audio.play('ui_select'); p.hud.message(`You get ${q.e.car.k.bike ? 'off' : 'out'} at the next stop`, null, 'blue', 2600); q.hud.message(`${name(p)} wants to get ${q.e.car.k.bike ? 'off' : 'out'}`, 'Stop wherever you like', 'blue', 4200);
  }
  /** What else can be done, for the line at the bottom. */
  keys(p) { const r = p.ride, I = this.g.input; if (r?.stage !== 'sit') return []; return [{ key: I.hint('cam', p.i), text: VIEW[r.out] }, { key: I.hint('foot', p.i), text: r.want ? 'Stay' : this.host(p)?.e.car.k.bike ? 'Get off' : 'Get out' }]; }
  /** The line at the top: who drives, and how fast. */
  task(p) { const q = this.seated(p) && this.host(p); if (!q) return null; const mph = this.g.pf.set.units === 'mph', v = Math.round(Math.abs(q.e.car.kmh) * (mph ? .621371 : 1)); return q.foot ? { task: `Waiting for ${name(q)}`, taskNum: '' } : { task: `Riding with ${name(q)}`, taskNum: `${v} ${mph ? 'mph' : 'km/h'}` }; }

  // ---- every frame
  /** After the cars have moved. */
  update(dt) {
    const g = this.g; for (const p of g.players) {
      const r = p.ride; if (!r) continue; const q = this.host(p), F = p.foot, w = F?.w; if (!q || !F) { this.drop(p); continue; } const e = q.e, c = e.car; r.t += dt;
      if (r.stage === 'go') { // the driver may be in the door just now
        if (w.seq || w.sat || r.t > 7 || !w.near(e, 2.6)) p.ride = null; else if (c.speed > 1.6) this._gone(p, q); else if (!this.busy(e, p) && !w.air && w.lh <= 0) { r.stage = 'in'; w.enter(e, () => this._sit(p), true); q.hud.message(`${name(p)} is getting ${c.k.bike ? 'on' : 'in'}`, null, 'blue', 2600); }
      } else if (r.stage === 'in') { const s = w.seq; if (!s || s.e !== e) p.ride = null; else if (s.t < 0 && c.speed > 1.6) { w.seq = null; w.v = w.vx = w.vz = 0; w.act = 'stand'; this._gone(p, q); } }
      else if (r.stage === 'out') { if (!w.seq) p.ride = null; }
      else {
        if (r.L.spec !== e.spec && !r.L.on(e.spec)) { this.drop(p); p.hud.message('There is only one seat', `The ${e.spec.name} is built for one`, '', 3000); F.cam.first = true; p.cut = true; continue; } this._place(p); r.L.rest(dt, c.speed);
        if (r.want) { r.still = c.speed < STILL ? r.still + dt : 0; if (r.still > .2) this.out(p); }
      }
    }
  }
  _gone(p, q) { p.ride = null; p.hud.message(`${name(q)} drove off`, null, '', 2200); }
  /** Where the walker counts as being, for the map, the traffic and everything else that looks after players. */
  _place(p) { const F = p.foot, c = this.host(p).e.car; F.at[0] = c.p[0]; F.at[1] = c.p[1]; F.at[2] = c.p[2]; F.cam.yaw = c.yaw; F.near = false; F.spot = null; F.still = 0; }
  /** A knock, for whoever sits in there as well: how hard, 0 to 2. */
  shake(e, k, lo, hi, ms) { for (const p of this.g.players) if (this.seated(p) && this.host(p).e === e) { const L = p.ride.L; L.kick = Math.max(L.kick, k); if (p.ride.cam) p.ride.cam.kick = Math.max(p.ride.cam.kick, k); this.g.input.rumble(p.i, lo, hi, ms); } }

  // ---- getting out
  out(p) {
    const g = this.g, r = p.ride, e = this.host(p).e, F = p.foot, w = F.w, v = p.v; if (this.busy(e, p)) return false; /* the driver is in the door: in a moment */ const s = w.exit(e, true); r.want = false; if (!s) { p.hud.message(`No room to get ${e.car.k.bike ? 'off' : 'out'}`, `The ${what(e)} has to stand somewhere else`, '', 2600); g.audio.play('ui_error'); return false; }
    free(w); w.leave(e, s, true); r.stage = 'out'; p.hud.el.classList.remove('trip'); g.afoot.guests(); F.cam.start(s.side ? w.seq.cam.turn : Math.atan2(v.tx - v.x, v.tz - v.z), r.out ? v : null, .72); if (!r.out) p.cut = true; g.input.rumble(p.i, .1, .25, 70); return true;
  }
  /** Out of it at once, whatever is going on: they stand beside it. */
  drop(p) {
    const r = p.ride, w = p.foot?.w, q = this.host(p); if (!r) return; p.ride = null; const d = p.door; if (d) { if (d.e.vis) d.e.vis.door = null; p.door = null; } p.hud.el.classList.remove('trip'); if (w) { w.seq = null; if (w.frame) { const s = q && w.beside(q.e, true), { x, y, z, yaw } = w; free(w); if (s) w.place(s.x, s.z, s.yaw, s.y); else w.place(x, z, yaw, y + .5); } else w.act = 'stand'; } this.g.afoot.guests();
  }
  /** Who rides with whom, to put them back after everybody has been moved somewhere else. */
  pairs() { return this.g.players.filter(p => this.seated(p)).map(p => [p.i, p.ride.h]); }

  // ---- the picture
  /** Once the vehicles are where they will be drawn: everybody into their seats. */
  settle(dt) {
    const g = this.g; for (const p of g.players) {
      if (!this.seated(p)) continue; const r = p.ride, q = this.host(p), e = q?.e, V = e?.vis; if (!V || !p.foot) continue; const w = p.foot.w; if (r.at && hypot2(V.p[0] - r.at[0], V.p[2] - r.at[2]) > 14) { p.cut = true; if (r.cam) r.cam.first = true; } r.at = [...V.p]; r.L.out = this._outside(p, q); r.L.ride(w, e, V.p, V.q, dt); w.car = V;
      if (!q.foot && this._cabin(q)) { // the driver, seen from the next seat
        const H = this.heads[q.i]?.e === e ? this.heads[q.i] : this.heads[q.i] = { e, w: dress(g.afoot.walker(q), e), gaze: [0, 0] }, I = q.inp || NONE, look = clamp((I.glance || 0) + (I.lx || 0), -1, 1), G = H.gaze, k = 1 - Math.exp(-7 * dt); G[0] += (clamp((e.car.steer || 0) * .55 - look * 1.15, -1.2, 1.2) - G[0]) * k; G[1] += (-.06 - G[1]) * k; H.w.car = V; H.w.only = p.i; driver(H.w, r.L.H, e.spec, g.engine.cockpit.seats[q.i].act, G, r.L.side, r.L.ahead);
      }
    }
  }
  /** Is there a detailed cabin to look around in? Motorcycles and the back of the bus need none. */
  _cabin(q) { const e = q.e; return !e.car.k.bike && e.spec.id !== 'citybus' && this.g.engine.cockpit.ready(q.i, e.vis); }
  _outside(p, q) { return p.ride.out || (!this._cabin(q) && !q.e.car.k.bike && q.e.spec.id !== 'citybus' ? 1 : 0); }
  /** Everybody who sits in a car with a player, for the renderer. */
  figures(L) { for (const p of this.g.players) { if (!this.seated(p)) continue; const q = this.host(p), H = q && this.heads[q.i]; L.push(p.foot.w); if (H && H.e === q.e && !q.foot && !this._outside(p, q) && this._cabin(q)) L.push(H.w); } return L; }
  /** Point the camera of somebody in the seat. */
  aim(p, dt, aspect) {
    const g = this.g, r = p.ride, q = this.host(p), e = q.e, v = p.v, out = this._outside(p, q); if (out) { const C = r.cam ||= new ChaseCam(); C.mode = out === 2 ? 2 : 0; C.free = r.L.free; C.update(dt, e, e.vis.p, e.vis.q, NONE, g.world, aspect, v); return; }
    const o = this._v ||= { p: [0, 0, 0], t: [0, 0, 0], up: [0, 1, 0], fov: 60 }; r.L.view(e, g.engine.time, aspect, o); [v.x, v.y, v.z] = o.p; [v.tx, v.ty, v.tz] = o.t; v.up = [...o.up]; v.fov = o.fov; v.near = e.car.k.bike || e.spec.id === 'citybus' ? .12 : g.engine.cockpit.seats[q.i].m?.open ? .16 : .30;
  }
  /** What the renderer needs to know about it. */
  look(p, o, dt) { const g = this.g, q = this.host(p), e = q.e; o.focus.set(...e.vis.p); o.own = e.vis; if (this._outside(p, q)) return; o.hide = p.foot.w; if (!this._cabin(q)) return; o.cockpit = true; o.seat = q.i; o.dash = g.dashState(q, dt); o.vignette = .35; }
}
