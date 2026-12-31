// What one can do in Tall Pines, and what one hears there: a bed and a wardrobe in the cabin, wood for the fires, marshmallows, and a hat that has been missing since 1903.
// The places are in src/world/woods.js, the fires in src/render/fires.js; what somebody holds in the hand is drawn by src/render/handy.js.
import { FALLS } from '../world/woods.js';
import { U } from '../render/shared.js';
import { h, cr } from './hud.js';
import { cellOf } from '../world/size.js';
import { clamp, lerp, smooth, damp, hypot2, wrapPi } from '../core/math.js';

const LAKE = { x: 2747, z: -2207, y: 36 }, BLOW = 5.5, NIGHT = [19.5, 5.5];
/** How far a marshmallow is: from raw to coal. up to: what is said about it, a line below it, what it pays. */
export const DONE = [
  { to: .26, t: 'Still cold inside', s: 'Give it a little longer next time', cr: 20 },
  { to: .50, t: 'Pale, but warm', s: 'A bit more colour would not hurt', cr: 120 },
  { to: .72, t: 'Golden brown', s: 'That is exactly how it should be', cr: 600, gold: true },
  { to: 1, t: 'Rather dark', s: 'Some people like it that way', cr: 150 },
  { to: 9, t: 'Charcoal', s: 'It happens to everybody', cr: 10 },
];
/** How fast it browns: near from 0, held away, to 1, right in the flames; the fire is never the same for long. */
export const heat = (near, t) => (.045 + .19 * near * near) * (.78 + .30 * Math.sin(t * 1.7) * Math.sin(t * .63 + 1) + .20 * Math.sin(t * 4.1));
const COLOURS = [[0, .80, .76, .68], [.30, .80, .68, .46], [.52, .66, .40, .13], [.66, .46, .22, .06], [.85, .17, .075, .026], [1.05, .022, .018, .015]];
export function colour(k, o = []) { let i = 1; while (i < COLOURS.length - 1 && COLOURS[i][0] < k) i++; const a = COLOURS[i - 1], b = COLOURS[i], u = clamp((k - a[0]) / (b[0] - a[0]), 0, 1); for (let j = 0; j < 3; j++) o[j] = lerp(a[j + 1], b[j + 1], u); return o; }
const css = c => `rgb(${c.map(v => Math.round(255 * Math.pow(clamp(v, 0, 1), 1 / 2.2))).join(',')})`;

/** Where the lake ends, all round it. */
function shore(world) { const L = []; for (let i = 0; i < 72; i++) { const a = i / 72 * 6.2832; for (let r = 60; r < 420; r += 4) { const x = LAKE.x + Math.sin(a) * r * 1.24, z = LAKE.z + Math.cos(a) * r; if (world.terrain(x, z) > LAKE.y + .1) { L.push([x, z]); break; } } } return L; }

export class Outdoors {
  constructor(game) {
    this.g = game; const w = game.world, W = this.W = w.woods; if (!W) return; const A = game.audio; this.fires = game.engine.fires?.list || []; this.shore = shore(w); this.t = 0; this.tick = 0; this.next = 6; this.ear = {};
    this.v = { falls: A.createPlace('falls', 30, 760), brook: A.createPlace('brook', 7, 110), fire: A.createPlace('fire', 3.4, 60), lap: A.createPlace('lap', 7, 75), frogs: A.createPlace('frogs', 18, 340) };
  }
  get found() { return !!this.g.pf.d.hat; }

  // ---- what the action key does out here
  offer(p) {
    const g = this.g, W = this.W, w = p.foot?.w; if (!W || !w || p.trip || w.seq || w.air || w.lh > 0 || g.mode !== 'roam' || w.x < 1700 || w.z > -1600) return null; const R = p.roast; if (R) return { text: R.burn ? 'Blow it out' : 'Take it out', go: () => this.take(p) };
    const s = w.sat; if (s) return s.k === 'rest' && !s.off && s.o?.seat.fire ? { text: 'Roast a marshmallow', go: () => this.roast(p, s.o.seat.fire) } : null; const near = (q, r) => hypot2(w.x - q.x, w.z - q.z) < r && Math.abs(w.y - q.y) < 1.2;
    if (near(W.bed, 1.15)) { const late = g.hour > NIGHT[0] || g.hour < NIGHT[1]; return { text: late ? 'Sleep until morning' : 'Sleep until evening', go: () => this.sleep(p, late) }; } if (near(W.robe, 1.05)) return { text: 'Change clothes', go: () => g.openWardrobe(p.i) };
    if (!this.found && near(W.hat, 2.3)) return { text: 'Pick up the hat', go: () => this.pick(p) }; const i = this.fires.findIndex(f => near(f, f.inn ? 1.9 : 3.1)); return i >= 0 && !(this.fires[i].fed > .4) ? { text: 'Put a log on the fire', go: () => this.feed(p, i) } : null;
  }
  /** A log more: the fire burns higher for a while. */
  feed(p, i) { const g = this.g, f = this.fires[i]; f.fed = 1; const at = [f.x, f.y + .3, f.z]; g.audio.play('smash_wood', { pos: at, gain: .35, rate: .8 }); g.audio.play('flare', { pos: at, gain: .55, rate: .8 }); g.input.rumble(p.i, .1, .1, 90); }
  /** On to the morning, or to the evening, behind a dark screen. Time is the same for both players. */
  sleep(p, late) {
    const g = this.g; g.audio.play('bed', { gain: .9 }); g.fade(async () => {
      await new Promise(r => setTimeout(r, 750)); g.setHour(late ? 7.1 : 20.3, 'at'); g.setSky(); await g.fillStreets(); g.pf.d.slept = (g.pf.d.slept || 0) + 1; g.savePos();
      const W = g.wx.air, wet = W.rain > .15, line = late ? wet ? 'It is raining. Stay by the fire, or do not' : 'The coffee is up to you' : wet ? 'It is raining on the lake' : 'The Night Shift in Port Lantern is open now'; for (const q of g.players) q.hud.message(late ? 'Good morning' : 'Good evening', q === p ? line : `Player ${p.i + 1} has slept`, 'blue', 4600);
    });
  }
  /** The hat somebody lost in 1903. It still fits. */
  pick(p) {
    const g = this.g, d = g.pf.d; if (this.found) return; d.hat = 1; d.stripes += 2; g.pf.pay(19030); g.pf.setLook(p.i, { ...g.pf.look(p.i), hat: 'straw', hatC: '#D5B77C', bagC: '#7A1B22' }); g.refreshMarkers(); g.audio.play('finish_win'); g.input.rumble(p.i, .1, .3, 160); p.hud.message('The lost hat, 1903', `It was behind the water all along, and it fits. 2\u00a0stripes and ${cr(19030)}`, 'yellow', 8000);
  }

  // ---- marshmallows
  roast(p, fire) {
    const g = this.g, w = p.foot.w, d = g.pf.d.camp ||= { n: 0, gold: 0, row: 0 }, f = this.fires.find(o => hypot2(o.x - fire.x, o.z - fire.z) < 1); if (!f || p.roast) return; w.pose('roast'); const R = p.roast = { f, t: 0, k: 0, near: .35, want: .5, burn: 0, tip: [0, 0, 0], c: [0, 0, 0], hand: [0, 0, 0] };
    R.el = h('div', { class: 'roast' }, h('b', {}, 'Marshmallow'), h('div', { class: 'brown' }, R.pin = h('i')), d.n < 5 && h('p', {}, h('kbd', {}, g.input.hint('walk', p.i)), ' Closer or further away'), R.line = h('em')); p.hud.el.append(R.el); if (!d.n) p.hud.message('Golden brown is what you want', 'Take it out before it burns', 'blue', 5200); this._place(p, R);
    const c = p.foot.cam, s = c.seat; c.idle = 9; if (c.eyes) { c.yaw = w.yaw; c.pitch = -.3; } else if (s) { /* over the right shoulder, so that one sees the stick and the fire */ s.to = wrapPi(w.yaw + .62); s.t = 1.3; s.T = 0; s.hand = false; }
  }
  /** Out of the fire: how did it go? */
  take(p) {
    const g = this.g, R = p.roast, d = g.pf.d.camp ||= { n: 0, gold: 0, row: 0 }; if (!R) return; const q = DONE.find(q => R.k <= q.to) || DONE.at(-1), burnt = R.burn > 0; this.stop(p); if (R.k < .04) return; d.n++; d.gold += q.gold ? 1 : 0; d.row = q.gold ? d.row + 1 : 0; const first = q.gold && d.gold === 1, pay = q.cr * (q.gold ? Math.min(3, d.row) : 1); g.pf.pay(pay); if (first) { g.pf.d.stripes++; g.refreshMarkers(); }
    if (burnt) g.audio.play('snort', { gain: .5, rate: .7 }); setTimeout(() => g.audio.play('munch', { gain: q.k ? .4 : .8, rate: burnt ? 1.25 : 1 }), burnt ? 700 : 260); if (q.gold) g.audio.play('checkpoint', { gain: .6 });
    p.hud.message(q.t, first ? `Your first perfect one: 1\u00a0stripe and ${cr(pay)}` : q.gold && d.row > 1 ? `${d.row} golden ones in a row, ${cr(pay)}` : `${q.s}, ${cr(pay)}`, q.gold ? 'yellow' : '', first ? 5600 : 3600);
  }
  stop(p) { const R = p.roast; if (!R) return; p.roast = null; R.el.remove(); this.g.engine.fires?.torch(p.i, null); p.foot?.w.pose(null); }
  /** Before the keys reach the feet: while the stick is over the fire, forward and back move it. */
  input(p, I, dt) {
    const R = p.roast; if (!R) return; const w = p.foot?.w, s = w?.sat; if (!s || s.k !== 'rest' || s.off || I.hit.sit || I.hit.foot || I.hit.jump || this.g.mission || this.g.race) { this.stop(p); return; } R.want = clamp(.5 + .5 * I.my, 0, 1); I.mx = I.my = I.run = 0;
  }
  _place(p, R) {
    const w = p.foot.w, f = R.f, dx = w.x - f.x, dz = w.z - f.z, l = hypot2(dx, dz) || 1, t = this.t + p.i * 7, r = lerp(.66, .30, R.near) * f.s, a = .05 * Math.sin(t * 1.3), y = f.y + lerp(.86, .58, R.near) * f.s + .015 * Math.sin(t * 2.1); R.tip[0] = f.x + dx / l * r + dz / l * a; R.tip[1] = y; R.tip[2] = f.z + dz / l * r - dx / l * a; colour(R.k, R.c); const n = Math.sin(w.yaw), c = Math.cos(w.yaw); /* where the hand is when nobody can see it */ R.hand[0] = w.x - c * .17 + n * .30; R.hand[1] = w.y + .80; R.hand[2] = w.z + n * .17 + c * .30;
  }
  _roast(p, dt) {
    const g = this.g, R = p.roast, near = R.near = damp(R.near, R.burn ? .3 : R.want, 5, dt), H = heat(near, this.t); R.t += dt; if (R.burn) { R.burn += dt; R.k = Math.min(1.3, R.k + dt * .3); if (R.burn > BLOW) { g.audio.play('ui_error', { gain: .5 }); this.stop(p); p.hud.message('It fell into the fire', 'The fire says thank you', '', 3200); return; } } else { R.k += H * dt; if (R.k > 1 || (near > .9 && R.k > .3 && Math.random() < dt * .22)) { R.burn = .01; R.k = Math.max(R.k, .8); g.audio.play('flare', { pos: R.tip, gain: .8 }); g.input.rumble(p.i, .1, .4, 200); } }
    this._place(p, R); g.engine.fires?.torch(p.i, R.burn ? [R.tip[0], R.tip[1] - .01, R.tip[2], .15 + .05 * Math.sin(this.t * 13)] : null); const x = Math.round(clamp(R.k / 1.1, 0, 1) * 1000) / 10; if (R.x !== x) { R.x = x; R.pin.style.left = x + '%'; R.pin.style.background = css(R.c); } const T = R.burn ? 'It is on fire' : R.k < .26 ? 'Still white' : R.k < .5 ? 'Getting warm' : R.k < .72 ? 'Golden now' : 'Too dark soon'; if (R.said !== T) { R.said = T; R.line.textContent = T; R.el.classList.toggle('gold', T === 'Golden now'); R.el.classList.toggle('hot', !!R.burn); }
  }
  /** What somebody holds, and what lies about, for src/render/handy.js. */
  things(L) { if (!this.W) return; for (const p of this.g.players) { const R = p.roast; if (R && p.foot) L.push({ k: 'stick', w: p.foot.w, tip: R.tip, hand: R.hand, c: R.c }); } if (!this.found) L.push({ k: 'hat', at: this.W.hat }); }

  // ---- every frame
  update(dt) {
    if (!this.W) return; this.t += dt; for (const p of this.g.players) if (p.roast) this._roast(p, dt); const d = this.g.pf.d; if (!this.found && !d.hatHint) for (const p of this.g.players) { const w = p.foot?.w; if (w && hypot2(w.x - this.W.hat.x, w.z - this.W.hat.z) < 11 && w.y < FALLS.pool + 8) { d.hatHint = 1; p.hud.message('There is something by the rock', null, 'brown', 3600); } }
  }
  leave() { for (const p of this.g.players) this.stop(p); for (const f of this.fires) f.fed = 0; }

  // ---- what one hears
  /** views: one for each player, with pos; calm: how little rain and storm there is; out: how much of the open air one hears. */
  sounds(mute, views, calm, out, dt) {
    if (!this.W) return; const g = this.g, E = this.ear, N = U.uNight.value, V = this.v, eyes = views.map(v => v.pos); if (!(this.tick = (this.tick + 1) % 6) || !E.brook) this._listen(eyes, E); const cold = 1 - U_white(g); const put = (v, e, gain, o) => v.update({ pos: e.pos, gain: gain * (e.k ?? 1), muted: mute || !e.on, ...o });
    put(V.falls, E.falls, 1); put(V.brook, E.brook, .9 * (.45 + .55 * out)); put(V.fire, E.fire, .8, { inside: E.fire.inn }); put(V.lap, E.lap, .55 * (.5 + .5 * out)); put(V.frogs, E.lap, .75 * smooth(.35, .8, N) * calm * cold); if (!mute && (this.next -= dt) <= 0) this._call(eyes, N, calm);
  }
  /** Which water and which fire is nearest to whoever listens. */
  _listen(eyes, E) {
    const near = (each, y) => { let b = 1e9, q = null; each((x, z, o) => { for (const e of eyes) { const d = hypot2(x - e.x, z - e.z); if (d < b) { b = d; q = [x, z, o]; } } }); return q && { d: b, x: q[0], z: q[1], o: q[2] }; }; E.falls ||= { pos: [FALLS.x, FALLS.pool + 10, FALLS.z - 30], on: true };
    const R = near(f => { for (const r of this.g.world.rivers || []) { const P = r.p; for (let i = 1; i < P.length - 1; i++) f(P[i][0], P[i][1], [P, i]); } }), b = E.brook ||= { pos: [0, -999, 0] }; if (R) { const [P, i] = R.o, fall = Math.abs(P[i - 1][2] - P[i + 1][2]) / (hypot2(P[i - 1][0] - P[i + 1][0], P[i - 1][1] - P[i + 1][1]) || 1); b.pos = [R.x, P[i][2], R.z]; b.k = .38 + clamp(fall * 7, 0, .62); b.on = R.d < 130 && P[i][2] > 1; }
    const F = near(f => this.fires.forEach(o => f(o.x, o.z, o))), e = E.fire ||= { pos: [0, -999, 0] }; if (F) { e.pos = [F.o.x, F.o.y + .3, F.o.z]; e.inn = !!F.o.inn && eyes.some(p => this.W.room(p.x, p.y, p.z, .5)); e.k = (F.o.inn ? .6 : 1) * (1 + .4 * (F.o.fed || 0)); e.on = F.d < 80; }
    const S = near(f => this.shore.forEach(q => f(q[0], q[1]))), l = E.lap ||= { pos: [0, -999, 0] }; if (S) { l.pos = [S.x, LAKE.y, S.z]; l.on = S.d < 360; }
  }
  /** Now and then somebody who lives in the trees says something. */
  _call(eyes, N, calm) {
    this.next = 8 + Math.random() * 21; if (calm < .55) return; const g = this.g, w = g.world, e = eyes[Math.random() * eyes.length | 0], j = cellOf(e.x, e.z), can = (w.control.can[j] || 0) / 255, lake = hypot2(e.x - LAKE.x, e.z - LAKE.z), H = g.hour, dusk = N > .3 || H > 19 || H < 7, at = (x, z, up, r, gain, name, rate) => { const dx = x - e.x, dz = z - e.z, l = hypot2(dx, dz) || 1, d = Math.min(l, r); g.audio.play(name, { pos: [e.x + dx / l * d, e.y + up, e.z + dz / l * d], gain, rate }); }, a = Math.random() * 6.283, far = 38 + Math.random() * 46;
    if (lake < 700 && dusk && Math.random() < .62) { const L = g.wild?.loon() || LAKE; at(L.x, L.z, 0, 95, clamp(3.6 * smooth(720, 160, lake), .4, 3.4), Math.random() < .62 ? 'loon' : 'loon_laugh', .96 + Math.random() * .08); } else if (can > .22 && N > .6) at(e.x + Math.sin(a) * far, e.z + Math.cos(a) * far, 9, far, 2.6, 'owl', .92 + Math.random() * .14); else if (can > .22 && N < .15 && w.inCity && !w.inCity(e.x, e.z, 0)) at(e.x + Math.sin(a) * far, e.z + Math.cos(a) * far, 7, far, 2.4, 'woodpecker', .9 + Math.random() * .25);
  }
}
const U_white = g => clamp(g.wx?.white || 0, 0, 1);
