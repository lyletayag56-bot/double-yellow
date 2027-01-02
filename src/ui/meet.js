// The Night Shift for the players: the card in front of every show car, driving into a bay, the vote with its camera, what it pays, copying a look,
// waiting for the evening. Who is there and what happens is in src/game/meet.js.
import * as THREE from 'three';
import { Show, mods, verdict, Vote, PARTS } from '../game/meet.js';
import { HOURS } from '../data/meet.js';
import { settings } from '../game/glow.js';
import { CARS } from '../data/cars.js';
import { setupFor } from '../game/profile.js';
import { APPS as PAGES } from './phoneapps.js';
import { h, cr, ordinal } from './hud.js';
import { clamp, lerp, hypot2, smooth } from '../core/math.js';

const CAR = id => CARS.find(c => c.id === id), DIP = .24, full = s => `${s.make} ${s.name}`, poss = n => n + (/s$/.test(n) ? '’' : '’s');
export class Nights {
  constructor(game) { this.g = game; this.M = game.world.meet; this.show = new Show(game.world, game.folk, game.pf.d.meet ||= {}); if (game.engine.meet) game.engine.meet.show = this.show; this.show.in = [null, null]; this.x = this.M.x; this.z = this.M.z; }
  _of(p) { return p.night ||= { bay: null, card: null, el: null, push: 0, dip: null, cam: null, fade: new THREE.Vector4(.012, .012, .014, 0), inside: false }; }
  get open() { return !!this.show.want; }
  /** The DJ, if somebody is near enough to hear him over their own radio. */
  get near() { const S = this.show; return S.on && S.want && S.near < 110 ? S.disc : null; }
  /** The cars that make a noise of their own, besides those in the simulation. */
  get loud() { const r = this.show.on && this.show.ring; return r?.voice ? [r] : []; }

  // ---- every frame of the game
  update(dt) {
    const g = this.g, S = this.show, P = g.players, busy = g.race || g.versus, d = g.pf.d.meet ||= {}; if (d !== S.d) S.load(d); /* somebody started all over */ S.level = busy ? 0 : g.engine.qName === 'low' ? 1 : 2; const jump = Math.abs(g.hour - (this.hour ?? g.hour)) > .2 && Math.abs(g.hour - this.hour) < 23.8; this.hour = g.hour; const had = S.ring; S.update(dt, g.hour, P.map(p => { const a = g.at(p); return { x: a[0], z: a[2] }; }), jump); if (had && had !== S.ring) this._hush(had);
    /* the car in the ring is as solid as a plane that taxies */ const L = g.world.movers ||= [], b = S.mover, i = this.box ? L.indexOf(this.box) : -1; if (i >= 0 && this.box !== b) L.splice(i, 1); if (b && !L.includes(b)) L.push(b); this.box = b; const r = S.on && S.ring; if (r?.vis) { if (!r.voice) { r.player = -1; g.voices(r, -1); } if (S.near < 130) g.engine.fx.car(r, dt, S.near, false); }
    if (S.news) { S.news = false; this._call(); } for (const p of P) this._watch(p, dt);
  }
  /** Nobody is playing any more: everything is taken down. */
  leave() { const S = this.show, r = S.ring; if (S.on) S.stop(); if (r) this._hush(r); S.in[0] = S.in[1] = S.last[0] = S.last[1] = null; this.pair = {}; this.hour = undefined; }
  _hush(r) { r.voice?.dispose?.(); r.voice = null; }
  /** Somebody writes when it begins: the first evenings, and only to people who have nothing else to do. */
  _call() { const g = this.g; if (g.mode !== 'roam' || g.mission || g.race || g.versus || this.show.near < 60) return; for (const p of g.players) { if (p.trip || g.jobs.desks[p.i]?.job) continue; const k = g.input.lastDev === 'touch' && !p.i ? 'Tap here' : `Press ${g.input.hint('phone', p.i)}`; g.audio.play('phone_ring', { gain: .6 }); g.phones.of(p).tell({ app: '#ff2f8a', icon: badge, title: 'The Night Shift', text: `The car park on Weaver Street is filling up. ${this.show.line.motto ? `Tonight: ${this.show.line.motto.t}. ` : ''}${k} to see who is there.`, ask: PAGES.night, ttl: 9 }); } }
  /** One player: what they stand in front of, which bay they are in. */
  _watch(p, dt) {
    const g = this.g, S = this.show, N = this._of(p), at = g.at(p), foot = !!p.foot && !g.guest.seated(p), c = p.e.car, v = Math.abs(g.pace(p)), here = this.M.on(at[0], at[2], 2) && g.mode === 'roam' && !p.trip && !g.guest.seated(p);
    const bay = S.on && !p.e.gone && c.speed < 1.2 ? this.M.bay(c.p[0], c.p[2]) : null, voting = N.bay !== null && S.votes[N.bay]; if (voting && !bay) { S.cancel(N.bay); this._end(p); p.hud.message('You drove off', 'They will still be here if you come back', '', 3000); }
    if (!voting) { const b = bay ? bay.i : null, taken = b !== null && g.players.some(q => q !== p && q.night?.bay === b); if (N.bay !== null && N.bay !== b) { S.in[N.bay] = null; S.last[N.bay] = null; } N.bay = taken ? null : b; if (N.bay !== null && !S.last[N.bay]) S.in[N.bay] = p.own.custom.plate || p.e.spec.name; }
    if (here && S.on && S.want && !N.inside) { N.inside = true; if (N.greeted !== S.d.n) { N.greeted = S.d.n; this._greet(p); } } else if (!this.M.on(at[0], at[2], 40)) N.inside = false;
    const n = here && S.on && !voting && N.bay === null && (foot ? v < 6 : v < 2.6) ? S.at(at[0], at[2], foot ? 2.4 : 3.1) : null; if (n !== N.card) { N.card = n; this._card(p, n); } if (voting) this._count(p, S.votes[N.bay]);
  }
  _greet(p) { const S = this.show, n = S.count; if (!(this.g.pf.d.places || []).includes('night')) return; /* the sign for a new find says it all */ const m = S.line.motto; p.hud.message('The Night Shift', S.d.top?.n === S.d.n ? 'Your car is on the turntable' : (m ? `${m.t}. ${n} cars` : `${n} cars tonight`) + (S.line.n > 1 ? ', and none of them like last night' : ''), 'brown', 4200); this.g.audio.play('checkpoint', { gain: .7 }); }

  // ---- what the action key does here
  offer(p) {
    const g = this.g, S = this.show, N = this._of(p), at = g.at(p); if (g.mode !== 'roam' || g.mission || p.trip || !this.M.on(at[0], at[2], 1)) return null; const v = N.bay !== null && S.votes[N.bay]; if (v) return v.t > 2.5 && v.t < Vote.LONG - 1.5 ? { text: 'Skip to the result', go: () => { v.t = Vote.LONG - .05; } } : null;
    if (!S.on || !S.want) return !this.open && Math.abs(g.pace(p)) < 3 ? { text: 'Wait for the show', go: () => this.wait() } : null;
    if (N.bay !== null && (!p.foot || hypot2(at[0] - p.e.car.p[0], at[2] - p.e.car.p[2]) < 6)) { const l = S.last[N.bay], same = l && Show.key(this._mine(p)) === l.key; return same ? null : { text: 'Show your car', go: () => this.begin(p) }; }
    const n = N.card; if (n && p.foot && !n.mine) { const o = this._own(p, n.e.id), s = CAR(n.e.id); return o.was?.of === n.e.name ? { text: `Give my ${s.name} its old look back`, go: () => this.undo(p, o) } : { text: `Copy this look to my ${s.name}`, go: () => this.copy(p, n, o) }; }
    const F = this.M.stage; if (p.foot && Math.abs(at[2] - F.z) < 6.5 && at[0] - F.x > 3 && at[0] - F.x < 6.6) return { text: 'Ask for another song', go: () => this.next(p) }; return null;
  }
  /** On to the evening, behind a dark screen. */
  wait() { const g = this.g; g.fade(async () => { g.setHour(HOURS[0] + 1, 'at'); g.setSky(); g.audio.play('page'); for (const p of g.players) this._of(p).greeted = -1; this.update(0); this.show.due.splice(0).forEach(q => this.show._park(q)); await g.fillStreets(); }); }
  next(p) { const S = this.show; if (this.g.engine.time - (this.asked || -9) < 3) return; this.asked = this.g.engine.time; S.disc.skip(); const s = S.disc.song; p.hud.message(s.title, s.artist, '', 2600); this.g.audio.play('airhorn', { gain: .5, pos: this._desk() }); }
  _desk() { const F = this.M.stage; return [F.x + 3, F.y + 2, F.z]; }

  // ---- the card in front of a car
  _card(p, n) {
    const N = this._of(p); N.el?.remove(); N.el = null; if (!n) return; const S = this.show, s = n.spec, r = n.i >= 0 && !n.mine ? S.rank(n.i) : null, L = [S.fits({ id: s.id, custom: n.e.c, tune: { ride: n.e.low } }) && 'Fits the motto', ...mods(s.id, { ...s.defaults, ...n.e.c })].filter(Boolean), G = settings(n.e.c), top = n.mine && S.shown.find(q => q.who === n.mine && q.e.id === s.id);
    N.el = h('div', { class: 'showcard', style: `--g:${n.e.c.glow || '#f4f1e8'};--h:${G?.C === 2 ? G.b : n.e.c.glow || '#f4f1e8'}` }, h('b', {}, n.e.name), h('p', {}, n.mine ? `${n.mine === 'You' ? 'Yours' : n.mine}, ${full(s)}` : `${poss(n.e.own)} ${full(s)}`), h('q', {}, n.mine || S.line.n < 2 ? n.e.say : `“${n.e.say}”`), h('ul', {}, L.slice(0, 6).map(t => h('li', {}, t))), r || top ? h('div', { class: 'pts' }, h('b', {}, String(r ? r.total : top.total)), h('span', {}, r ? `points, ${ordinal(r.rank)} tonight` : 'points')) : null); p.hud.el.append(N.el);
  }
  /** Which of the player's cars gets the look: the one they drive, if it is the same model, or the one in the garage. */
  _own(p, id) { return p.own.id === id ? p.own : this.g.pf.own(id) || this.g.carFor(id); }
  _dress(p, o) { const g = this.g; g.pf.save(); for (const q of g.players) if (q.own === o) { q.e.custom = o.custom; q.e.vis.setCustom(o.custom); const T = setupFor(o); q.e.car.configure(T); q.dirty = false; } g.audio.play('spray'); }
  copy(p, n, o = this._own(p, n.e.id)) { const s = CAR(n.e.id); o.was = { of: n.e.name, custom: o.was?.custom || { ...o.custom }, ride: o.was ? o.was.ride : o.tune?.ride || 0 }; o.custom = { ...s.defaults, ...n.e.c, plate: o.custom.plate || '', horn: o.custom.horn }; (o.tune ||= {}).ride = n.e.low ?? 0; this._dress(p, o); p.hud.message(`Your ${s.name} looks like ${n.e.name} now`, `${n.e.own} takes it as a compliment`, '', 3800); }
  undo(p, o) { const s = CAR(o.id); o.custom = { ...o.was.custom }; o.tune.ride = o.was.ride; o.was = null; delete o.was; this._dress(p, o); p.hud.message(`Your ${s.name} has its old look back`, null, '', 2600); }

  // ---- showing one's own car
  _mine(p) { const o = p.own; return { id: o.id, custom: { ...CAR(o.id).defaults, ...o.custom }, up: o.up, tune: o.tune }; }
  begin(p) {
    const g = this.g, S = this.show, N = this._of(p), e = p.e, two = g.players.length > 1; if (N.bay === null || S.votes[N.bay]) return; const v = S.begin(N.bay, two ? `Player ${p.i + 1}` : 'You', this._mine(p), { damage: e.car.damage || 0, dirt: e.vis.dirt || 0 }, v => this._over(p, v)); this._card(p, null); N.push = 0; N.said = -1; this._blink(p, () => { N.cam = { t: 0, bay: N.bay }; }); p.hud.el.classList.add('fly');
    N.el = h('div', { class: 'showvote' }, h('h4', {}, 'What they think'), N.rows = PARTS.filter(([k]) => v.q[k] !== null).map(([k, t]) => { const i = h('i'), b = h('b', {}, '0'); return { k, i, b, n: PARTS.findIndex(q => q[0] === k), el: h('div', { class: 'row' }, h('span', {}, t), h('u', {}, i), b) }; }), h('div', { class: 'sum' }, h('span', {}, 'Points'), N.sum = h('b', {}, '0'))); N.el.replaceChildren(N.el.firstChild, ...N.rows.map(r => r.el), N.el.lastChild); p.hud.el.append(N.el); g.audio.play('cheer', { pos: this._bayAt(N.bay), gain: .9 }); g.audio.play('airhorn', { gain: .55, pos: this._desk() });
  }
  _bayAt(i) { const q = this.M.bays[i]; return [q.x, q.y + 1.5, q.z]; }
  _count(p, v) {
    const N = this._of(p), g = this.g; if (!N.rows) return; for (const r of N.rows) { const k = v.part(r.n), n = Math.round(v.q[r.k] * k); if (r.v !== n) { r.v = n; r.b.textContent = n; r.i.style.width = v.q[r.k] * k / 20 * 100 + '%'; } } const s = String(Math.round(v.shown)); if (N.sum.textContent !== s) N.sum.textContent = s; const step = Math.floor((v.t - 1.4) / 2); if (step !== N.said && step >= 0 && step < 5) { N.said = step; const r = v.q[PARTS[step][0]]; g.audio.play('ui_move', { gain: .6 }); if (r > 13) g.audio.play('cheer', { pos: this._bayAt(v.bay), gain: .35 + r / 40 }); }
  }
  /** Everybody has made up their mind. */
  _over(p, v) {
    const g = this.g, S = this.show, N = this._of(p); v.end = S.t; this._count(p, v); const el = N.el; N.el = null; setTimeout(() => el?.remove(), 5200); el?.append(h('p', { class: 'say' }, verdict(v.q, S.line.motto))); g.pf.pay(v.pay); S.in[v.bay] = null; const at = this._bayAt(v.bay), first = v.first && !v.again; if (first && S.d.won === 1) g.pf.d.stripes += 2; g.pf.save();
    g.audio.play(v.rank <= 3 ? 'finish_win' : 'finish_ok', { gain: .8 }); g.audio.play(v.q.total > 45 ? 'roar' : 'cheer', { pos: at, gain: v.q.total > 45 ? 1 : .5 }); const pay = v.pay ? `${v.q.total} points, ${cr(v.pay)}${first && S.d.won === 1 ? ' and 2 stripes' : ''}` : `${v.q.total} points. ${v.again ? 'They had seen it tonight, so there is no money' : ''}`; p.hud.message(v.rank === 1 ? 'Car of the night' : `${ordinal(v.rank)} of ${v.of}`, pay, v.rank === 1 ? 'yellow' : '', 6000);
    if (v.rank === 1) { N.cam = { ...(N.cam || { bay: v.bay }), end: 3.2 }; this._later(p, 3.2, () => this._blink(p, () => { S.crown(); N.cam = { t: 0, table: true }; this._later(p, 6.5, () => this._end(p)); })); g.audio.play('airhorn', { gain: .7, pos: this._desk() }); } else this._later(p, 4.2, () => this._end(p)); this._duel(v);
  }
  /** Two players, two cars, one evening. */
  _duel(v) { const g = this.g, S = this.show, o = S.last[1 - v.bay]; this.pair ||= {}; this.pair[v.who] = { n: S.d.n, total: v.q.total }; if (g.players.length < 2) return; const [a, b] = [1, 2].map(i => this.pair[`Player ${i}`]); if (!a || !b || a.n !== b.n || (o && !o.done)) return; const t = a.total === b.total ? 'Nobody wins' : `Player ${a.total > b.total ? 1 : 2} wins`; this.pair = {}; setTimeout(() => { for (const p of g.players) p.hud?.message(t, `${a.total} to ${b.total}`, 'yellow', 5200); }, 2600); }
  _later(p, s, f) { this._of(p).todo = { s, f }; }
  /** The camera goes back behind the car. */
  _end(p) { const N = this._of(p); N.el?.remove(); N.el = null; N.todo = null; if (N.cam) this._blink(p, () => { N.cam = null; (p.foot || p).cam.first = true; }); p.hud.el.classList.remove('fly'); }
  /** While they look at the car it stays where it is. Whoever really wants to go steps on it. */
  hold(p, I, dt) { const N = p.night, S = this.show, v = N && N.bay !== null && S.votes[N.bay]; if (!N || (!v && !N.cam)) return; N.push = I.throttle > .5 || I.brake > .5 ? N.push + dt : 0; if (N.push > .9) { N.push = 0; if (v) { S.cancel(N.bay); p.hud.message('Another time, then', 'They will still be here', '', 2600); } this._end(p); return; } I.throttle = I.brake = I.steer = 0; I.hand = 1; I.hit.reset = I.resetHeld = I.hit.cam = I.hit.foot = false; if (!v || !this.offer(p)) I.hit.action = false; }

  // ---- the camera
  _blink(p, then) { const N = this._of(p); if (N.dip?.then) N.dip.then(); N.dip = { t: 0, then }; }
  view(p, i, o, dt, aspect = 1.8) {
    const N = p.night; if (!N) return; if (N.todo && (N.todo.s -= dt) <= 0) { const f = N.todo.f; N.todo = null; f(); } const D = N.dip; if (D) { D.t += dt; if (D.then && D.t >= DIP) { const f = D.then; D.then = null; f(); o.cut = true; this.g.engine.cars.cut(i); if (!N.cam) { this.g.afoot.aim(p, 1e-4, 1); const v = p.v; o.pos.set(v.x, v.y, v.z); o.target.set(v.tx, v.ty, v.tz); o.fov = v.fov; } } N.fade.w = clamp(D.then ? D.t / DIP : 2 - D.t / DIP, 0, 1); o.fade = N.fade; if (D.t >= DIP * 2) N.dip = null; }
    const C = N.cam; if (!C) return; C.t += dt; const T = this.M.table; let x, y, z, tx, ty, tz, f; if (C.table) { /* inside the ring of lamps, with the picture wall behind the car */ const a = 1.14 + C.t * .13, r = 6.0 - C.t * .05; x = T.x + Math.sin(a) * r; z = T.z + Math.cos(a) * r; y = T.y + 1.15 + C.t * .09; tx = T.x; ty = T.y + .85; tz = T.z; f = 50; }
    else { /* round the side that looks at the middle of the show: first low and near, then up and over the crowd */ const c = p.e.vis.p, q = this.M.bays[C.bay], s = q.i ? 1 : -1, u = clamp(C.t / Vote.LONG, 0, 1), e = smooth(0, 1, u), L = p.e.spec.dims.length, a = lerp(-1.12, .8, e), r = lerp(4.6, 6.0, smooth(.25, .75, u)) + (L - 4.4) * .75; x = c[0] + Math.sin(a) * r; z = c[2] - s * Math.cos(a) * r * .92; y = q.y + lerp(1.05, 3.3, smooth(.15, .8, u)) + (L - 4.4) * .15; tx = c[0]; ty = q.y + lerp(.55, .75, e); tz = c[2]; f = 46; const d = hypot2(tx - x, tz - z) || 1, wide = aspect > 1.3, k = r * (wide ? .17 : 0) / d, fx = tx - x, fz = tz - z; /* the board needs room: on the left, or above in a narrow half */ tx += fz * k; tz -= fx * k; if (!wide) ty += r * .16; }
    y = Math.max(y, this.g.world.ground(x, z, y + 1, this._gr ||= {}).y + .35); o.pos.set(x, y, z); o.target.set(tx, ty, tz); o.up.set(0, 1, 0); o.fov = f; o.near = .15; o.cockpit = false; o.dash = undefined; o.vignette = .5; o.blur = 0; if (C.table) o.focus.set(T.x, T.y, T.z);
  }

  // ---- sound
  /** Returns how loud the crowd is where the players are, 0..1. */
  sound(paused, views, shut) { const S = this.show, on = S.on && S.want && this.g.mode !== 'title' && this.g.mode !== 'garage' ? 1 : 0, A = this.g.audio, inn = this.g.players.length && this.g.players.every(p => !p.foot && p.cam.inside && !p.night?.cam) ? .45 : 0; A.party.update({ disc: S.disc, pos: this._desk(), on, paused, shut: Math.max(inn, shut) }); if (!on || paused) return 0; const d = views.reduce((m, v) => Math.min(m, this.M.far(v.pos.x, v.pos.z)), 1e9); return .55 * (1 - smooth(4, 90, d)); }
}
/** The sign of the show on phone and map: two stripes and a moon. */
export function badge(g, x, y, s) { g.save(); g.translate(x, y); g.scale(s / 60, s / 60); g.beginPath(); g.roundRect(0, 0, 60, 60, 14.4); g.fillStyle = '#15161a'; g.fill(); g.clip(); g.fillStyle = '#f7b90a'; g.fillRect(24, 34, 4.4, 30); g.fillRect(31.6, 34, 4.4, 30); g.fillStyle = '#ff2f8a'; g.beginPath(); g.arc(30, 24, 13.5, 0, 7); g.arc(36, 19.5, 11.5, 0, 7, true); g.fill('evenodd'); g.restore(); }
