// Up on one of the two summits: the sign that greets you, and the slow flight round the square. It starts with a key, or by itself
// when a car has been standing there for a while, and any key brings you back to the wheel. On Mount Maeve there is a bell to ring and a frame to stand in.
import * as THREE from 'three';
import { Panorama } from '../game/view.js';
import { Names } from './names.js';
import { FRAMED, BELL } from '../world/maeve.js';
import { hypot2 } from '../core/math.js';

const IDLE = 8, DIP = .26;
/** id: the mark in the profile; what is said up there; what the first time pays; where a route leads to; what the map says before and afterwards. */
const TOPS = {
  'Mount Orrin': { id: 'top', say: 'Enjoy the view, or take the Sky Ride across', stripes: 2, cr: 10000, go: [2, 4], hint: 'Drive all the way up Summit Road for the best view on the island', done: 'The top of the island, 603 m up' },
  'Mount Maeve': { id: 'maeve', say: 'Ring the bell, or take the Sky Ride across', stripes: 1, cr: 8000, go: [-34, 3], hint: 'Take Maeve Road off Orrin Pass, up the mountain next to Mount Orrin', done: 'The best view of Mount Orrin, 458 m up' }
};
const still = I => !(I.throttle > .05 || I.brake > .05 || I.hand || I.horn || I.look || I.glance || I.resetHeld || Math.abs(I.steer) > .1 || Math.abs(I.lx) > .1 || Math.abs(I.ly) > .1 || Math.abs(I.mx) > .1 || Math.abs(I.my) > .1 || I.turn || Object.values(I.hit).some(Boolean));

export class Lookout {
  constructor(game) { this.g = game; this.tops = game.world.tops.map(M => { const T = TOPS[M.name], [x, z] = M.at(...T.go); return { ...T, M, name: `${M.name} lookout`, x, z, pan: new Panorama(game.world, M) }; }); this.x = this.tops[0].x; this.z = this.tops[0].z; this.rang = -9; this.echo = 0; }
  _of(p) { return p.top ||= { idle: 0, left: null, seen: {}, fly: null, dip: null, fade: new THREE.Vector4(.012, .012, .014, 0) }; }
  /** The summit somebody is on, or null. In a cabin of the cable car they are not there yet. */
  _here(p) { if (p.trip) return null; const c = this.g.at(p); return this.tops.find(T => Math.abs(c[1] - T.M.y) < 5 && T.M.on(c[0], c[2])) || null; }
  /** Before a player's keys reach the car. */
  input(p, I, dt) {
    const g = this.g, T = this._of(p), c = g.at(p), free = g.mode === 'roam' && !g.race && !g.mission && !g.versus, here = free && this._here(p), now = g.engine.time; if (T.fly && (!here || now - T.stamp > .5)) this._stop(p); if (T.dip && now - T.stamp > .5) T.dip = null;
    if (!p.i) this._answer(now); if (here && !T.seen[here.id]) { T.seen[here.id] = true; this._greet(p, here); } else if (!here) for (const q of this.tops) if (T.seen[q.id] && !q.M.near(c[0], c[2], 260)) T.seen[q.id] = false;
    const quiet = still(I); if (T.fly || T.dip) { if (T.fly && !quiet && !T.dip) this._dip(p, () => { this._stop(p); (p.foot || p).cam.first = true; T.left = [c[0], c[2]]; }); I.steer = I.throttle = I.brake = I.hand = I.look = I.glance = I.lx = I.ly = I.mx = I.my = I.run = 0; I.turn = null; I.hit = {}; I.horn = I.resetHeld = false; return; }
    if (T.left && hypot2(c[0] - T.left[0], c[2] - T.left[1]) > 4) T.left = null; T.idle = here && quiet && g.pace(p) < .4 && !p.exit && !p.scope && !p.ride && !T.left ? T.idle + dt : 0; if (T.idle > IDLE) this.start(p);
  }
  _greet(p, H) {
    const first = this._first(H); this.g.audio.play(first ? 'finish_win' : 'checkpoint'); p.hud.message(`${H.M.name}, ${Math.round(H.M.y)} m above the sea`, first || H.say, 'brown', first ? 6500 : 4200);
  }
  /** The first time at a top pays. What the sign says about it, or null. */
  _first(H) { const g = this.g, d = g.pf.d; if (d[H.id]) return null; d[H.id] = 1; d.stripes += H.stripes; g.pf.pay(H.cr); g.refreshMarkers(); return `First time at the top: ${H.stripes} ${H.stripes > 1 ? 'stripes' : 'stripe'} and ${H.cr.toLocaleString('en-US')}\u00a0cr`; }
  /** Somebody got here by cable car. The Sky Ride does the greeting, one sign is enough; the first time still pays. */
  came(p, name) { const H = this.tops.find(T => T.M.name === name); this._of(p).seen[H.id] = true; return this._first(H); }
  offer(p) {
    if (p.top?.fly) return { text: p.foot ? 'Back' : 'Back to the car', go() { } }; const H = this._here(p), g = this.g; if (!H || g.pace(p) >= 4) return null; const c = g.at(p); if (H.id === 'maeve') { if (p.foot && H.M.ring(c[0], c[2])) return { text: 'Ring the bell', go: () => this.ring(p, H.M) }; if (!p.i && H.M.posed(c[0], c[2])) return { text: 'Take the picture', go: () => this.shoot(p, H.M) }; }
    return { text: 'Enjoy the view', go: () => this.start(p) };
  }
  /** Somebody pulls the rope of the bell; five seconds later Mount Orrin sends it back. */
  ring(p, M) { const g = this.g, now = g.engine.time; if (now - this.rang < 2.4) return; this.rang = now; const [x, z] = M.at(BELL.a, BELL.b), O = this.tops[0].M; g.audio.play('bell', { pos: [x, M.y + 3, z] }); g.engine.maeve?.ring(); g.input.rumble(p.i, .2, .1, 120); g.folk.horn(x, z); const [a, b] = O.at(60, 0); this.echo = now + 2 * hypot2(a - x, b - z) / 343; this.from = [x + (a - x) * .05, M.y + 12, z + (b - z) * .05]; this.who = p; }
  _answer(now) { if (!this.echo || now < this.echo) return; const g = this.g, p = this.who; this.echo = 0; if (now - this.rang > 9 || !p?.hud) return; g.audio.play('bell_far', { pos: this.from }); if (!g.pf.d.bell) { g.pf.d.bell = 1; p.hud.message('Mount Orrin answers', 'It takes the sound five seconds, there and back', 'brown', 4600); } }
  /** A picture of whoever stands before the big frame, with Mount Orrin in it. */
  shoot(p, M) { const g = this.g, [a, b, h] = FRAMED.eye, [x, z] = M.at(a, b), c = p.foot ? [p.foot.w.x, p.foot.w.y, p.foot.w.z] : p.e.vis.p, dx = x - c[0], dz = z - c[2], d = hypot2(dx, dz) || 1, y = 2.2 + (M.y - c[1]); g.audio.play('ui_select'); g.photo({ yaw: Math.atan2(dx, dz), d, y, pitch: Math.asin(Math.max(-.4, Math.min(.4, (h - .3 - 1.8) / d))), fov: 40 }); }
  start(p) {
    const T = this._of(p), H = this._here(p); if (T.fly || T.dip || !H) return; T.idle = 0; T.at = H; T.stamp = this.g.engine.time; const v = p.v, from = { x: v.x, y: v.y, z: v.z, tx: v.tx, ty: v.ty, tz: v.tz, fov: v.fov }, go = f => { T.fly = H.pan.start(f); p.hud.el.classList.add('fly'); };
    if ((p.foot ? !p.foot.cam.eyes : !p.cam.inside) && H.pan.free(from)) go(from); else this._dip(p, () => go(null));
  }
  _stop(p) { const T = p.top; T.fly = null; p.hud.el.classList.remove('fly', 'calm'); T.names?.clear(); T.names = null; }
  /** A blink: dark, then something else, then light again. */
  _dip(p, then) { p.top.dip = { t: 0, then }; p.top.stamp = this.g.engine.time; }
  /** Take over a player's view while they fly round. */
  view(p, i, o, dt, aspect) {
    const T = p.top; if (!T || (!T.fly && !T.dip)) return; T.stamp = this.g.engine.time; const D = T.dip; if (D) { D.t += dt; if (D.then && D.t >= DIP) { D.then(); D.then = null; o.cut = true; this.g.engine.cars.cut(i); if (!T.fly) this.g.afoot.aim(p, 1e-4, aspect), this._back(p, o); } const k = D.then ? D.t / DIP : 2 - D.t / DIP; T.fade.w = Math.min(1, Math.max(0, k)); o.fade = T.fade; if (D.t >= DIP * 2) T.dip = null; }
    if (!T.fly) return; T.at.pan.pose(T.fly, dt, aspect, o); o.cockpit = false; o.dash = undefined; o.vignette = .42; o.blur = .4; if (T.fly.t > 7) p.hud.el.classList.add('calm'); this._names(p, o, dt, aspect);
  }
  _back(p, o) { const v = p.v; o.pos.set(v.x, v.y, v.z); o.target.set(v.tx, v.ty, v.tz); o.up.set(...v.up); o.fov = v.fov; o.near = v.near; }
  /** Names over the places below. */
  _names(p, o, dt, aspect) { const T = p.top, H = T.at; T.names ||= new Names(p.hud); T.names.draw(H.pan.names(T.fly, o, aspect, dt).map(q => { const P = H.pan.places.find(P => P.t === q.t); return { ...q, id: q.t, r: hypot2(P.x - H.x, P.z - H.z) }; }), dt, this.g.pf.set.units === 'mph'); }
}
