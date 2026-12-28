// Up at the lookout: the sign that greets you, and the slow flight round the terrace. It starts with a key, or by itself
// when a car has been standing there for a while, and any key brings you back to the wheel.
import * as THREE from 'three';
import { Panorama } from '../game/view.js';
import { h } from './hud.js';
import { clamp, hypot2 } from '../core/math.js';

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
    if (T.left && hypot2(c[0] - T.left[0], c[2] - T.left[1]) > 4) T.left = null; T.idle = here && quiet && g.pace(p) < .4 && !p.exit && !T.left ? T.idle + dt : 0; if (T.idle > IDLE) this.start(p);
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
  _stop(p) { const T = p.top; T.fly = null; p.hud.el.classList.remove('fly', 'calm'); for (const l of T.labels || []) l.e.remove(); T.labels = null; }
  /** A blink: dark, then something else, then light again. */
  _dip(p, then) { p.top.dip = { t: 0, then }; p.top.stamp = this.g.engine.time; }
  /** Take over a player's view while they fly round. */
  view(p, i, o, dt, aspect) {
    const T = p.top; if (!T || (!T.fly && !T.dip)) return; T.stamp = this.g.engine.time; const D = T.dip; if (D) { D.t += dt; if (D.then && D.t >= DIP) { D.then(); D.then = null; o.cut = true; this.g.engine.cars.cut(i); if (!T.fly) this.g.afoot.aim(p, 1e-4, aspect), this._back(p, o); } const k = D.then ? D.t / DIP : 2 - D.t / DIP; T.fade.w = Math.min(1, Math.max(0, k)); o.fade = T.fade; if (D.t >= DIP * 2) T.dip = null; }
    if (!T.fly) return; this.pan.pose(T.fly, dt, aspect, o); o.cockpit = false; o.dash = undefined; o.vignette = .42; o.blur = .4; if (T.fly.t > 7) p.hud.el.classList.add('calm'); this._names(p, o, dt, aspect);
  }
  _back(p, o) { const v = p.v; o.pos.set(v.x, v.y, v.z); o.target.set(v.tx, v.ty, v.tz); o.up.set(...v.up); o.fov = v.fov; o.near = v.near; }
  /** Names over the places below, each on its own stalk so that they never cover each other. */
  _names(p, o, dt, aspect) {
    const T = p.top, H = p.hud, W = H.el.clientWidth, Y = H.el.clientHeight, L = T.labels ||= this.pan.places.map(P => { const d = h('small'), t = h('b', {}, P.t), e = h('div', { class: 'nm' }, h('span', {}, t, d), h('i')); H.names.append(e); return { e, d, stalk: e.lastChild, box: e.firstChild, w: 0, h: 0, r: hypot2(P.x - this.x, P.z - this.z), t: -9, on: false }; }), mi = this.g.pf.set.units === 'mph', list = this.pan.names(T.fly, o, aspect, dt), show = new Set(), put = []; this.pan.places.forEach((P, k) => { const q = list.find(q => q.t === P.t), l = L[k]; l.t = q?.on ? Math.max(0, l.t) + dt : Math.min(0, l.t) - dt; if (l.t > .5) show.add(l); if (q && l.t > -.7) put.push([q, l]); }); // a new name first lets the others make room, and one that fades keeps its place
    put.sort((a, b) => a[1].r - b[1].r); /* always in the same order, so two of them never change places */ const used = []; for (const [q, l] of put) { const s = mi ? `${(q.d / 1609.34).toFixed(1)} mi` : `${(q.d / 1000).toFixed(1)} km`; if (l.s !== s) l.d.textContent = l.s = s; if (!l.w) { l.w = l.box.offsetWidth; l.k = l.box.offsetHeight + 7; } const x = q.x * W, y = q.y * Y, m = clamp(x, l.w / 2 + 8, Math.max(l.w / 2 + 8, W - l.w / 2 - 8)), a = m - l.w / 2 - 22, b = m + l.w / 2 + 22; /* the name stays inside the picture, its stalk stays on the place */ let to = 24; for (let n = 0; n < 9; n++) { const u = used.find(u => a < u[1] && b > u[0] && y - to > u[2] && y - to - l.k < u[3]); if (!u) break; to = y - u[2]; } used.push([a, b, y - to - l.k, y - to]); l.h = l.on || l.t < 0 ? l.h + (to - l.h) * Math.min(1, dt * 5) : to; l.e.style.transform = `translate(${x.toFixed(1)}px,${(q.y * Y).toFixed(1)}px)`; l.stalk.style.height = l.h.toFixed(1) + 'px'; l.box.style.bottom = (l.h + 3).toFixed(1) + 'px'; l.box.style.left = (m - x).toFixed(1) + 'px'; }
    for (const l of L) { const on = show.has(l); if (l.on !== on) { l.on = on; l.e.classList.toggle('on', on); } }
  }
}
