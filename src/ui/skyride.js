// The Sky Ride for whoever takes it: getting into a cabin that creeps past, the words on the way, getting out on the other summit or staying in for the way back.
// The keys, the darkness between two pictures and the camera are the same as on a flight (ride.js); seats and eyes are in src/game/skyride.js, the cabins in src/world/cable.js.
import { SkyTrip, company, seatThem } from '../game/skyride.js';
import { SEATS, HALL } from '../world/cable.js';
import { what } from './afoot.js';
import { hypot2 } from '../core/math.js';

const REACH = 6.2, SEEN = 150, MOST = 9, FIRST = [1, 4000];

export class SkyRides {
  constructor(rides) { this.r = rides; this.g = rides.g; this.C = this.g.world.cable; this.near = []; this.look = 0; this.patience = 0; this.next = new Map(); /* who has asked for the next cabin, and where they stood */ }
  /** The station somebody on foot stands in. */
  here(p) { const w = p.foot?.w; return w && this.C ? this.C.hall(w.x, w.y, w.z, .4) : null; }
  _in(f, but) { return this.g.players.filter(q => q !== but && q.trip?.f === f && q.trip.q.stage !== 'off'); }
  /** A free seat in this cabin, the two kept for the players first; or -1. */
  seat(p, f) { const t = this._in(f, p).map(q => q.trip.q.n); return SEATS.findIndex((_, n) => !t.includes(n)); }

  // ---- on the platform
  offer(p) {
    const T = p.trip, w = p.foot?.w; if (T) { if (!this.r.seated(p) || T.dip) return null; const D = T.q.docked; return D ? { text: `Get out on ${this.C.halls[D.hall].name}`, go: () => this.leave(p) } : { text: 'Skip the ride', go: () => this.r.skip(p) }; }
    const H = this.here(p); if (!w || w.seq || w.sat || !H) return null; return this.next.has(p) ? { text: 'Do not wait', go: () => this.next.delete(p) } : { text: `Ride to ${this.C.halls[1 - H.i].name}`, go: () => this.board(p) || this._next(p) };
  }
  /** None stands open right here: the next one is theirs, they only have to stay where they are. */
  _next(p) { const w = p.foot?.w; if (!w || w.air || w.lh > 0) return; this.next.set(p, { x: w.x, z: w.z, t: 0 }); p.hud.message('The next cabin is yours', null, 'blue', 2600); this.g.audio.play('ui_select'); }
  /** The cabin the other player sits in, if its doors stand open in this station. Two who go together sit together, however far along the platform that is: the rope waits. */
  _mate(p) { const H = this.here(p), f = this.g.players.find(q => q !== p && q.trip?.q.sky && (q.trip.q.stage === 'in' || q.trip.q.stage === 'up'))?.trip.f, N = f && this.C.next(f.at); return H && f && f.hall === H.i && N.open && N.left > 2.2 && f.door > .7 && this.seat(p, f) >= 0 ? f : null; }
  board(p) { const w = p.foot?.w; if (!w || p.trip || w.seq || w.sat || w.air || w.lh > 0) return false; const f = this._mate(p) || this.C.open(w.x, w.z, REACH, f => this.seat(p, f) >= 0)?.f; if (!f) return false; this.next.delete(p); this.r._new(p, f, { x: w.x, z: w.z }, new SkyTrip(this.C, f, this.seat(p, f), { x: w.x, z: w.z })); return true; }
  hello(p, T) {
    const g = this.g, I = g.input, d = g.pf.d, n = d.rode = (d.rode || 0) + 1, to = this.C.halls[1 - T.q.home].name; if (n > 3) { p.hud.message(`To ${to}`, 'Sit back and enjoy the view', 'blue', 3400); return; }
    p.hud.message(`To ${to}`, I.lastDev === 'touch' && g.players.length < 2 ? 'Drag to look around, down as well. Cam shows it from outside.' : `${I.hint('look', p.i)} to look around, ${I.hint('cam', p.i)} to see it from outside, ${I.hint('sit', p.i)} for another seat.`, 'blue', 7000);
  }
  // ---- on the way
  keys(p) { const T = p.trip, I = this.g.input, q = T.q, L = [{ key: I.hint('cam', p.i), text: q.out ? 'Back to the seat' : 'From outside' }]; if (!q.out) L.push({ key: I.hint('sit', p.i), text: 'Other seat' }); return L; }
  task(p) { const q = p.trip.q, D = q.docked, t = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; if (D) return { task: `${this.C.halls[D.hall].name}, doors close in`, taskNum: t(D.left) }; const N = this.C.next(p.trip.f.at); return { task: `To ${this.C.halls[N.hall].name}`, taskNum: t(N.left) }; }
  /** Through the door and out onto the platform. */
  leave(p) { const T = p.trip; if (!T || T.dip || !T.q.docked) return; this.g.audio.play('ui_select'); this.r._dip(T, () => { if (T.q.docked) this._out(p); }); }
  _out(p) {
    const g = this.g, T = p.trip, { q, f } = T, w = p.foot.w, H = this.C.halls[f.hall]; q.rise(w); this.r._people(); if (q.flew) { if (f.hall !== q.home) this.welcome(p, H); g.savePos(); } /* the picture shows them from the platform */ p.foot.cam.start(f.yaw + Math.PI / 2 + (f.hall ? .5 : -.5));
  }
  welcome(p, H) {
    const g = this.g, d = g.pf.d, first = !d.rides, c = p.e.car.p, n = what(p.e), far = hypot2(c[0] - H.x, c[2] - H.z), top = g.top.came(p, H.name); let line = g.guest.of(p) || far < 160 ? `${Math.round(H.y)} m above the sea` : `Your ${n} waits where you left it. The phone can bring it here`; if (first) { d.rides = 1; d.stripes += FIRST[0]; g.pf.pay(FIRST[1]); g.refreshMarkers(); line = `${line}. First ride: ${FIRST[0]}\u00a0stripe and ${FIRST[1].toLocaleString('en-US')}\u00a0cr`; } g.audio.play(first || top ? 'finish_win' : 'checkpoint', { gain: .7 }); p.hud.message(`Welcome to ${H.name}`, line, 'blue', first ? 7500 : 5200); if (top) p.hud.message(top, null, 'brown', 7500); g.reroute?.();
  }
  /** In a blink to the other station. If nobody else is about, the rope runs on by itself; otherwise only this one player gets there. */
  skip(p) {
    const T = p.trip, { q, f } = T, N = this.C.next(f.at), H = this.C.halls[N.hall]; if (N.open) return; const alone = !this.g.players.some(o => o !== p && (o.trip?.q.sky || (o.foot && !o.trip && this.C.halls.some(h => hypot2(o.foot.w.x - h.x, o.foot.w.z - h.z) < 260))));
    if (alone) { this.C.clock += N.left + 1.7; this.C.move(0); q.update(0, p.foot.w); q.flew = true; q.next = 0; q.oh = f.yaw; this.r._people(); return; }
    const w = p.foot.w, [x, z] = H.at(1.5, -HALL.hw + 2.2); q.end(w); T.q.stage = 'off'; T.over = true; w.place(x, z, H.yaw + Math.PI / 2, H.y + .5); p.foot.cam.start(H.yaw + Math.PI / 2); p.hud.el.classList.remove('trip'); this.r._people(); if (N.hall !== q.home) this.welcome(p, H);
  }
  /** Where somebody stands who is taken out of the cabin: on the platform they got in from. */
  stand(q) { const H = this.C.halls[q.home], [x, z] = H.at(1.5, -HALL.hw + 2.2); return { x, z, yaw: H.yaw + Math.PI / 2, y: H.y }; }

  // ---- every frame
  update(dt) {
    const g = this.g, C = this.C; if (!C) return; const P = g.players; for (const [p, q] of this.next) { const w = p.foot?.w; q.t += dt; if (!w || p.trip || q.t > 40 || !P.includes(p) || !this.here(p) || hypot2(w.x - q.x, w.z - q.z) > 2.2) this.next.delete(p); else this.board(p); }
    /* the operator slows the rope down while one player sits in there and the other is still on the platform, but not for ever */ let hold = false; for (const p of P) { const T = p.trip; if (!T?.q.sky) continue; if (T.q.stage === 'up' && P.some(o => o !== p && o.trip?.f === T.f)) hold = true; if (T.q.stage !== 'in' || !T.q.docked || T.q.flew || this.patience > 25) continue; const o = P.find(o => o !== p && o.foot && !o.trip && C.halls[T.q.docked.hall].on(o.foot.w.x, o.foot.w.z, 9)); if (o) { hold = true; if (!T.told) { T.told = true; p.hud.message('Waiting for the other player', 'They can get in as well', 'blue', 3200); o.hud.message('A cabin waits for you', 'Get in with the other player', 'blue', 3200); } } }
    this.patience = hold ? this.patience + dt : Math.max(0, this.patience - dt * .5); const want = hold ? .12 : 1; C.rate += Math.max(-dt * .7, Math.min(dt * .5, want - C.rate));
    // whoever sits in the cabins around the players
    if ((this.look -= dt) <= 0) { this.look = .4; const E = g._eyes(), L = []; for (const f of C.cabins) { let d = 1e9; for (const e of E) d = Math.min(d, Math.hypot(f.x - e.x, f.y - e.y, f.z - e.z)); if (d < SEEN) L.push([d, f]); } this.near = L.sort((a, b) => a[0] - b[0]).slice(0, MOST).map(q => q[1]); this.r._people(); }
    const t = g.engine.time; for (const f of this.near) { const N = C.next(f.at), o = N.open && f.hall >= 0; if (f.said !== undefined && f.said !== o && f.hall >= 0) g.audio.play('sky_door', { pos: [f.x, f.y + 1.2, f.z], gain: this._in(f).length ? 1 : .6, rate: o ? 1.05 : .95 }); f.said = o; }
    for (const f of this.near) seatThem(f, company(f), t, this._in(f).map(q => q.trip.q.n));
  }
  /** Everybody to be drawn in there, besides the players. */
  crowd() { return this.C ? this.near.flatMap(f => company(f)) : []; }
}
