// Up at the lookout: the sign that greets you, and the slow flight round the terrace. It starts with a key, or by itself
// when a car has been standing there for a while, and any key brings you back to the wheel.
import * as THREE from 'three';
import { Panorama } from '../game/view.js';
import { Names } from './names.js';
import { hypot2 } from '../core/math.js';

const IDLE = 8, DIP = .26, REWARD = { stripes: 2, cr: 10000 };
const still = I => !(I.throttle > .05 || I.brake > .05 || I.hand || I.horn || I.look || I.glance || I.resetHeld || Math.abs(I.steer) > .1 || Math.abs(I.lx) > .1 || Math.abs(I.ly) > .1 || Math.abs(I.mx) > .1 || Math.abs(I.my) > .1 || I.turn || Object.values(I.hit).some(Boolean));

export class Lookout {
  constructor(game) { this.g = game; this.M = game.world.summit; this.pan = new Panorama(game.world); const p = this.M.at(2, 4); this.x = p[0]; this.z = p[1]; }
  _of(p) { return p.top ||= { idle: 0, left: null, seen: false, fly: null, dip: null, fade: new THREE.Vector4(.012, .012, .014, 0) }; }
  _here(p) { const c = this.g.at(p); return Math.abs(c[1] - this.M.y) < 5 && this.M.on(c[0], c[2]); }
  /** Before a player's keys reach the car. */
  input(p, I, dt) {
    const g = this.g, T = this._of(p), c = g.at(p), free = g.mode === 'roam' && !g.race && !g.mission && !g.versus, here = free && this._here(p), now = g.engine.time; if (T.fly && (!here || now - T.stamp > .5)) this._stop(p); if (T.dip && now - T.stamp > .5) T.dip = null;
    if (here && !T.seen) { T.seen = true; this._greet(p); } else if (T.seen && !this.M.near(c[0], c[2], 260)) T.seen = false;
    const quiet = still(I); if (T.fly || T.dip) { if (T.fly && !quiet && !T.dip) this._dip(p, () => { this._stop(p); (p.foot || p).cam.first = true; T.left = [c[0], c[2]]; }); I.steer = I.throttle = I.brake = I.hand = I.look = I.glance = I.lx = I.ly = I.mx = I.my = I.run = 0; I.turn = null; I.hit = {}; I.horn = I.resetHeld = false; return; }
    if (T.left && hypot2(c[0] - T.left[0], c[2] - T.left[1]) > 4) T.left = null; T.idle = here && quiet && g.pace(p) < .4 && !p.exit && !p.scope && !p.ride && !T.left ? T.idle + dt : 0; if (T.idle > IDLE) this.start(p);
  }
  _greet(p) {
    const g = this.g, d = g.pf.d, first = !d.top; if (first) { d.top = 1; d.stripes += REWARD.stripes; g.pf.pay(REWARD.cr); g.refreshMarkers(); }
    g.audio.play(first ? 'finish_win' : 'checkpoint'); p.hud.message('Mount Orrin, 603 m above the sea', first ? `First time at the top: ${REWARD.stripes} stripes and ${REWARD.cr.toLocaleString('en-US')} cr` : 'Park up and enjoy the view', 'brown', first ? 6500 : 4200);
  }
  offer(p) { return p.top?.fly ? { text: p.foot ? 'Back' : 'Back to the car', go() { } } : this._here(p) && this.g.pace(p) < 4 ? { text: 'Enjoy the view', go: () => this.start(p) } : null; }
  start(p) {
    const T = this._of(p); if (T.fly || T.dip) return; T.idle = 0; T.stamp = this.g.engine.time; const v = p.v, from = { x: v.x, y: v.y, z: v.z, tx: v.tx, ty: v.ty, tz: v.tz, fov: v.fov }, go = f => { T.fly = this.pan.start(f); p.hud.el.classList.add('fly'); };
    if ((p.foot ? !p.foot.cam.eyes : !p.cam.inside) && this.pan.free(from)) go(from); else this._dip(p, () => go(null));
  }
  _stop(p) { const T = p.top; T.fly = null; p.hud.el.classList.remove('fly', 'calm'); T.names?.clear(); T.names = null; }
  /** A blink: dark, then something else, then light again. */
  _dip(p, then) { p.top.dip = { t: 0, then }; p.top.stamp = this.g.engine.time; }
  /** Take over a player's view while they fly round. */
  view(p, i, o, dt, aspect) {
    const T = p.top; if (!T || (!T.fly && !T.dip)) return; T.stamp = this.g.engine.time; const D = T.dip; if (D) { D.t += dt; if (D.then && D.t >= DIP) { D.then(); D.then = null; o.cut = true; this.g.engine.cars.cut(i); if (!T.fly) this.g.afoot.aim(p, 1e-4, aspect), this._back(p, o); } const k = D.then ? D.t / DIP : 2 - D.t / DIP; T.fade.w = Math.min(1, Math.max(0, k)); o.fade = T.fade; if (D.t >= DIP * 2) T.dip = null; }
    if (!T.fly) return; this.pan.pose(T.fly, dt, aspect, o); o.cockpit = false; o.dash = undefined; o.vignette = .42; o.blur = .4; if (T.fly.t > 7) p.hud.el.classList.add('calm'); this._names(p, o, dt, aspect);
  }
  _back(p, o) { const v = p.v; o.pos.set(v.x, v.y, v.z); o.target.set(v.tx, v.ty, v.tz); o.up.set(...v.up); o.fov = v.fov; o.near = v.near; }
  /** Names over the places below. */
  _names(p, o, dt, aspect) { const T = p.top; T.names ||= new Names(p.hud); T.names.draw(this.pan.names(T.fly, o, aspect, dt).map(q => { const P = this.pan.places.find(P => P.t === q.t); return { ...q, id: q.t, r: hypot2(P.x - this.x, P.z - this.z) }; }), dt, this.g.pf.set.units === 'mph'); }
}
