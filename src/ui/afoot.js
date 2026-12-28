// On foot: everybody can leave their vehicle, walk round the island, and find it again where they left it. p.foot is null behind the
// wheel; otherwise it holds the walker, their camera and the blue sign that points at the vehicle. Rules of walking: src/game/walk.js.
import { Walker, FootCam, Empty } from '../game/walk.js';
import { CAMS } from '../game/camera.js';
import { racer } from '../render/people.js';
import { icon } from './icons.js';
import { h } from './hud.js';
import { clamp, damp, smooth, hypot2, wrapPi } from '../core/math.js';

const ROLL = 14; // m/s: slower than this, the car stops by itself and lets the driver out
const STEP = ['hard', 'dirt', 'dirt', 'grass', 'dirt', 'snow', 'hard', 'water', 'dirt', 'hard']; // what a foot sounds like, by SURF
const GLIDE = .72; // seconds between the camera of the car and that of the walker
export const what = e => e.car.k.bike ? 'bike' : e.spec.id === 'citybus' ? 'bus' : e.spec.kind === 'truck' ? 'truck' : 'car';

export class Afoot {
  constructor(game) { this.g = game; this.all = []; this.view = [0, 0]; this.told = [0, 0]; this.lock = false; this.drag = false; this.lost = -1e9; this.duck = 0; this._mouse(); }
  /** Is getting out possible at all? Not in races and challenges. */
  free(p) { const g = this.g; return g.mode === 'roam' && !g.race && !g.versus && !p.e.ctlOff && !p.e.hold; }
  dist(p) { const c = p.e.car.p, w = p.foot.w; return hypot2(c[0] - w.x, c[2] - w.z); }
  far(m) { return this.g.pf.set.units === 'mph' ? (m < 161 ? `${Math.max(10, Math.round(m * 3.281 / 10) * 10)} ft` : `${(m / 1609.34).toFixed(1)} mi`) : m < 995 ? `${m < 50 ? Math.max(1, Math.round(m)) : Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`; }

  // ---- behind the wheel
  /** Before the keys reach the car. True when the driver has just climbed out. */
  drive(p, I, dt) {
    const g = this.g, e = p.e, c = e.car; p.stood = c.speed < .5 ? (p.stood || 0) + dt : 0; if (I.hit.foot || (I.hit.action && p.stood > .3 && this.free(p) && !g.offer(p))) { if (p.exit) p.exit = null; else this._ask(p); I.hit.action = false; }
    const x = p.exit; if (!x) return false; x.t += dt; if ((I.throttle > .3 && x.t > .5) || x.t > 6 || !this.free(p)) { p.exit = null; return false; }
    I.throttle = 0; I.steer *= .5; I.hand = c.speed < 1.5 ? 1 : 0; I.brake = I.hand ? 0 : .8; if (c.speed > .4 || c.grounded < 2) return false; p.exit = null; return this.out(p);
  }
  _ask(p) {
    const c = p.e.car; if (!this.free(p)) { p.hud.message('Stay in for now', 'You can get out when this is over', '', 2200); this.g.audio.play('ui_error'); return; } if (c.flipT > .2 || c.sunk > .3) return; if (c.speed > ROLL) { p.hud.message(`Slow down to get ${c.k.bike ? 'off' : 'out'}`, null, '', 1800); this.g.audio.play('ui_error'); return; } p.exit = { t: 0 };
  }
  /** Climb out beside the driver's door, or wherever there is room. */
  out(p) {
    const g = this.g, e = p.e, w = this._walker(p), s = w.beside(e); if (!s) { p.hud.message(`No room to get ${e.car.k.bike ? 'off' : 'out'}`, `Move the ${what(e)} a little and try again`, '', 2600); g.audio.play('ui_error'); return false; }
    const v = p.v, cut = !['chase', 'far'].includes(CAMS[p.cam.mode]); this._sound(e, e.car.k.bike ? 'bike_stand' : 'door_open'); this._empty(p); const f = this._on(p, w); w.leave(e, s); f.cam.start(Math.atan2(v.tx - v.x, v.tz - v.z), cut ? null : v, GLIDE); if (cut) p.cut = true; p.glide = null; g.input.rumble(p.i, .1, .25, 70); this._hint(p); return true;
  }
  _walker(p) { const g = this.g; return new Walker(g.world, { lot: g.lot, cars: () => g.sim.cars, folk: () => this.all, seed: 11 + p.i * 6, id: -1 - p.i }); }
  _empty(p) { const g = this.g, e = p.e; if (!e.empty) new Empty(e); e.vis.rider = false; g.sim.hist = []; p.flow.reset(); p.zone = p.ramp = p.exit = null; }
  /** From here on this player walks. */
  _on(p, w) {
    const g = this.g, e = p.e, U = e.vis.u, rgb = c => [c.r, c.g, c.b], S = U.uSuit.value, shell = rgb(U.uPaint.value).map(v => .396 + v * .45), stripe = rgb(U.uPaint2.value); /* the helmet they wear in the car */ racer(w, e.car.k.bike ? { shell, stripe, suit: rgb(S[0]), trim: rgb(S[1]), legs: rgb(S[2]) } : { shell, stripe });
    const mark = h('div', { class: 'mine' }, h('i'), icon('park', 42), h('b')), f = p.foot = { w, cam: new FootCam(), at: [w.x, w.y + .5, w.z], eye: [0, 0, 0], want: {}, t: 0, run: false, near: false, mark, no: mark.lastChild, mx: null, cars: [], still: 0 }; f.cam.mode = this.view[p.i]; p.hud.el.prepend(mark); /* under any message */ p.hud.el.classList.add('foot');
    w.onStep = v => this._step(p, v); w.onJump = () => g.audio.play('step_grass', { pos: [w.x, w.y, w.z], gain: .5, rate: .8 }); w.onLand = v => { this._step(p, 4 + v); if (v > 6) { g.input.rumble(p.i, .3, .3, 90); g.audio.play('impact_light', { pos: [w.x, w.y, w.z], gain: clamp(v / 22, .1, .5), rate: .7 }); } }; w.onLeap = () => g.input.rumble(p.i, .5, .5, 160); w.onDoor = open => { if (!e.car.k.bike) this._sound(e, open ? 'door_open' : 'door_close'); else if (open) this._sound(e, 'bike_stand'); }; this._guests(); return f;
  }
  _sound(e, n) { const c = e.car, s = c.spec.cams.driver[0]; this.g.audio.play(n, { pos: [c.p[0] + c.l[0] * s * 2, c.p[1], c.p[2] + c.l[2] * s * 2], gain: .9, rate: e.spec.kind === 'truck' ? .82 : 1 }); }
  /** The first two times: which keys do what. */
  _hint(p) {
    const n = this.told[p.i]++, d = this.g.pf.d, I = this.g.input, k = a => ({ ',': 'Comma', '/': 'Slash' })[I.hint(a, p.i)] || I.hint(a, p.i); if (n > 1 || (this.g.players.length < 2 && (d.walked = (d.walked || 0) + 1) > 3)) return; const touch = I.lastDev === 'touch', pad = /^Hold/.test(k('foot'));
    p.hud.message('On foot', touch ? 'Left stick to walk, push it all the way to run. Drag anywhere else to look around.' : `${k('walk')} to walk, ${k('run')} to run, ${k('jump')} to jump. ${pad ? 'The right stick looks around.' : 'Click to look around with the mouse.'} ${k('horn')} makes your ${what(p.e)} beep.`, 'blue', 7500);
  }

  // ---- walking
  /** The keys of somebody on foot. */
  keys(p, I, dt) {
    const f = p.foot, g = this.g, w = f.w; f.t += dt; f.run = this._run(f, I, dt); f.near = w.near(p.e); if (I.hit.cam) { f.cam.next(); this.view[p.i] = f.cam.mode; g.audio.play('ui_move'); } if (I.hit.horn) this.beep(p);
    const o = I.hit.action && g.offer(p); if (o) g.use(p); else if (I.hit.foot || (I.hit.action && f.near)) { if (w.near(p.e, 4.5)) f.ask = f.t + 1; /* a little early is fine, too */ else this._where(p); }
    if (f.ask > f.t && !w.seq && w.lh <= 0) { f.ask = 0; this.enter(p); }
  }
  /** Held, it runs. A quick tap keeps running until the walker stops, so that nobody has to hold Shift for minutes. */
  _run(f, I, dt) { if (I.run === 2) { f.down = f.keep = false; return true; } const on = !!I.run; if (on) { f.held = f.down ? f.held + dt : 0; f.down = true; } else if (f.down) { f.down = false; f.keep = f.held < .4 && !f.keep; } f.still = Math.abs(I.mx) + Math.abs(I.my) > .1 ? 0 : f.still + dt; if (f.still > .3 && !on) f.keep = false; return on || !!f.keep; }
  /** After the cars have moved. */
  walk(dt) {
    const P = this.g.players; if (!P.some(p => p.foot)) return; const A = this.all; A.length = 0; for (const p of this.g.folk.list) A.push(p); for (const p of P) if (p.foot) A.push(p.foot.w);
    for (const p of P) { const f = p.foot; if (!f) continue; const w = f.w, W = f.cam.want(p.inp, f.want); W.run = f.run; w.update(dt, W); if (p.foot !== f) continue; /* in the seat */ f.at[0] = w.x; f.at[1] = w.y + .5; f.at[2] = w.z; if (w.lh > 0 || w.seq) continue; const a = f.cam.yaw, E = f.eye; /* the head follows the camera */ E[0] = w.x + Math.sin(a) * 9; E[1] = w.y + 1.62 + Math.tan(clamp(f.cam.pitch + .14, -.7, .7)) * 9; E[2] = w.z + Math.cos(a) * 9; w.look = Math.abs(wrapPi(a - w.yaw)) < 1.9 ? E : undefined; }
  }
  _step(p, v) { const g = this.g, w = p.foot?.w; if (!w) return; const k = w.wet > .04 ? 'water' : g.wx.white > .35 ? 'snow' : STEP[w.surface] || 'hard'; g.audio.play('step_' + k, { pos: [w.x, w.y, w.z], gain: clamp(.26 + v * .07, .3, .85), rate: .92 + Math.random() * .16 }); if (k === 'water') g.engine.fx.puff?.(w.x, w.y + w.wet + .03, w.z, 0, .8 + v * .1, 0, .07, .9, .4, [.85, .92, .95], .16); }

  // ---- back to the vehicle
  enter(p) { const f = p.foot; if (f.w.seq || f.w.lh > 0) return; f.w.enter(p.e, () => this._seated(p)); }
  _seated(p) { const f = p.foot, e = p.e, soft = ['chase', 'far'].includes(CAMS[p.cam.mode]) && !f.cam.eyes, from = { ...p.v }; if (!e.car.k.bike) this._sound(e, 'door_close'); this.board(p); this.g.input.rumble(p.i, .1, .25, 70); if (soft) { p.glide = f.cam; f.cam.glide(from, GLIDE); } else p.cut = true; }
  /** Into the seat at once, wherever the vehicle is. */
  board(p) { const f = p.foot; p.exit = null; if (!f) return false; const e = p.e; e.empty?.end(); if (e.vis) e.vis.rider = true; f.mark.remove(); p.hud.el.classList.remove('foot'); p.foot = null; p.glide = null; p.stood = -2; p.cam.first = true; this.g.sim.hist = []; this._guests(); return true; }
  boardAll() { for (const p of this.g.players) this.board(p); }
  _guests() { const g = this.g, L = g.players.filter(p => p.foot).map(p => p.foot.w); g.folk.guests = L; if (g.engine.people) g.engine.people.guests = L; }
  /** The key in the pocket: lights flash and it beeps, so it can be heard as well as seen. */
  beep(p, quiet) { const f = p.foot, e = p.e, t = this.g.engine.time; if (t < (f.rang || 0)) return; f.rang = t + .8; e.empty?.blink(1.5); this.g.audio.play('key_beep', { pos: [...e.car.p] }); f.mark.classList.remove('hey'); void f.mark.offsetWidth; f.mark.classList.add('hey'); if (!quiet && this.dist(p) > 60) this._where(p); }
  _where(p) { p.hud.message(`Your ${what(p.e)} is ${this.far(this.dist(p))} away`, 'Follow the blue sign. The pause menu can bring it here.', 'blue', 3000); }
  /** Put the vehicle on the walker's side of the nearest road. Gives how far away that is. */
  fetch(p) {
    const g = this.g, { x, z } = p.foot.w, e = p.e, k = g.world.closestEdge(x, z), r = k.e.r, s0 = r.s[k.e.i0], len = k.e.len, m = Math.min(16, len * .3), long = e.trailer ? 16 : 0, near = r.point(s0 + k.s, 0), side = (x - near.x) * near.tz - (z - near.z) * near.tx > 0 ? 1 : -1; let best = null;
    for (const d of [7, -7, 12, -12, 18, -18, 26, -26, 38, -38, 55, -55]) { const s = clamp(k.s + d, m, len - m), q = r.point(s0 + s, 0), a = r.hw * .5 * side, X = q.x + q.tz * a, Z = q.z - q.tx * a, y = g.world.ground(X, Z, q.y + 2, this._o ||= {}).y; const o = { X, Z, y: q.y + 2, yaw: Math.atan2(-q.tx * side, -q.tz * side), d: hypot2(X - x, Z - z) }; if (o.d < e.car.k.hz + 1.2) continue; best ||= o; if (Math.abs(y - q.y) < 2 && !g.lot.taken(X, Z, 1.6) && !g.sim.cars.some(o => o !== e && hypot2(o.car.p[0] - X, o.car.p[2] - Z) < o.car.k.hz + e.car.k.hz + 2 + long)) { best = o; break; } }
    if (!best) return NaN; g.sim.place(e, best.X, best.Z, best.yaw, best.y); e.empty?.wake(); return best.d;
  }
  /** Off to the garage: the vehicle comes along, so that it stands outside afterwards. */
  garage(p) { const { x, z } = p.foot.w; if (hypot2(x - 18, z - 1685) < 45) { this.g.sim.place(p.e, 18, 1671, Math.PI / 2); p.e.empty?.wake(); } else this.fetch(p); this.board(p); }
  /** From the pause menu: bring the vehicle to the walker ('here'), or the walker to the vehicle. */
  meet(p, here) {
    const g = this.g; g.ui.close(); g.fade(async () => { if (!p.foot) return; if (here) { const d = this.fetch(p); if (Number.isNaN(d)) g.toast('There is no road near enough.'); else { p.foot.cam.first = true; g.toast(`Your ${what(p.e)} is waiting on the road, ${this.far(d)} away.`); this.beep(p, true); } } else { this.board(p); await g.fillStreets(); } g.savePos(); });
  }

  // ---- remembering
  save(p) { const f = p?.foot; return f ? [f.w.x, f.w.z, f.w.yaw, f.w.y].map(v => Math.round(v * 100) / 100) : null; }
  /** Carry on walking where somebody stopped the last time. */
  resume(p, at) { if (!Array.isArray(at) || !at.every(Number.isFinite)) return; const w = this._walker(p); w.place(at[0], at[1], at[2], at[3]); if (Number.isNaN(w.fits(w.x, w.z, w.y)) && Number.isNaN(w.fits(w.x, w.z, w.y, 'cars'))) return; this._empty(p); this._on(p, w).cam.start(at[2]); }

  // ---- what the walker sees
  /** Point a player's camera, in the car or on foot. */
  aim(p, dt, aspect) {
    const g = this.g, e = p.e, f = p.foot; if (f) { f.cam.update(dt, f.w, p.inp, g.world, aspect, p.v, { cars: this._around(f), hold: this.lock && g.input.mouse.who === p.i }); return; }
    p.cam.update(dt, e, e.vis.p, e.vis.q, p.inp, g.world, aspect, p.v); if (p.glide) { p.glide.blend(dt, p.v); if (p.glide.mix <= 0 || p.cam.inside) p.glide = null; }
  }
  /** Everything on wheels that could be between the walker and the camera, parked cars included. */
  _around(f) {
    const g = this.g, { x, z } = f.w, L = f.cars; L.length = 0; for (const e of g.sim.cars) { const r = e.trailer ? 24 : 13; if (Math.abs(e.car.p[0] - x) < r && Math.abs(e.car.p[2] - z) < r) L.push(e); }
    g.lot.around(x, z, 9, s => { if (s.on && !s.e && Math.abs(s.x - x) < 9 && Math.abs(s.z - z) < 9) L.push(s.body ||= { spec: s.spec, car: { p: [s.M[3], s.M[7], s.M[11]], f: [Math.sin(s.yaw), 0, Math.cos(s.yaw)], k: { hx: s.spec.dims.width / 2, hz: s.spec.dims.length / 2, h: 0 } } }); }); return L;
  }
  /** What the renderer needs to know about the view of somebody on foot. */
  look(p, o) { const f = p.foot, w = f.w; o.focus.set(w.x, w.y + .4, w.z); o.own = null; o.foot = true; o.blur = .3; o.radii = [12, 56, 280]; o.hide = f.cam.eyes && f.cam.mix < .35 ? w : null; }
  /** The blue sign: over the vehicle when it is in the picture, at the edge with an arrow when it is not. */
  sign(p, dt, aspect) {
    const f = p.foot, H = p.hud.el, W = H.clientWidth, Y = H.clientHeight, v = p.v, c = p.e.car; if (!W) return; let fx = v.tx - v.x, fy = v.ty - v.y, fz = v.tz - v.z; const l = Math.hypot(fx, fy, fz) || 1; fx /= l; fy /= l; fz /= l; const hl = hypot2(fx, fz) || 1, rx = -fz / hl, rz = fx / hl, ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy, T = Math.tan(v.fov * Math.PI / 360);
    const X = c.p[0] - v.x, Z = c.p[2] - v.z, D = this.dist(p), top = c.p[1] - c.k.h + c.spec.dims.height + .55 - v.y, d = X * fx + top * fy + Z * fz, x = X * rx + Z * rz, y = X * ux + top * uy + Z * uz, q = Math.max(d, 1e-3) * T; let sx = .5 + x / (q * aspect) / 2, sy = .5 - y / q / 2; const mx = clamp(46 / W, .03, .3), my = clamp(62 / Y, .05, .3), seen = d > .3 && sx > mx && sx < 1 - mx && sy > my * .8 && sy < 1 - my;
    if (!seen) { const flat = Math.max(hypot2(x, d), 1) * T; sx = d > .3 ? clamp(sx, mx, 1 - mx) : x > 0 ? 1 - mx : mx; sy = clamp(d > .3 && sx > mx && sx < 1 - mx ? sy : .5 - y / flat / 2 + .16 * clamp(-d / flat, 0, 1), .3, 1 - my * 1.6); }
    if (f.mx === null) { f.mx = sx; f.my = sy; } else { const k = seen && f.was ? 60 : 12; f.mx = damp(f.mx, sx, k, dt); f.my = damp(f.my, sy, k, dt); } f.was = seen; const a = f.near || f.w.seq || f.cam.mix > .3 ? 0 : seen ? smooth(5, 13, D) : smooth(2.5, 7, D), M = f.mark; M.style.transform = `translate(${(f.mx * W).toFixed(1)}px,${(f.my * Y).toFixed(1)}px)`; f.a = damp(f.a || 0, a, 8, dt); const op = Math.round(f.a * 50) / 50; if (f.op !== op) M.style.opacity = f.op = op; const side = seen ? '' : sx > .5 ? 'r' : 'l'; if (f.side !== side) { f.side = side; M.classList.toggle('r', side === 'r'); M.classList.toggle('l', side === 'l'); } const s = this.far(D); if (f.txt !== s) f.no.textContent = f.txt = s;
  }
  /** What can be done with the door, for the line at the bottom of the picture. */
  prompt(p) { const k = this.g.input.hint('foot', p.i), f = p.foot; if (f) return f.near && !f.w.seq ? { key: k === 'Out' ? 'In' : k, text: p.e.car.k.bike ? 'Get on' : 'Get in' } : null; return p.stood > 1.3 && this.free(p) && p.e.car.flipT < .2 && !p.top?.fly ? { key: k, text: p.e.car.k.bike ? 'Get off' : 'Get out' } : null; }

  // ---- every frame, whatever is on the screen
  frame(live) {
    const g = this.g, P = g.players, all = live && P.length && P.every(p => p.foot), want = all ? smooth(5, 50, Math.min(...P.map(p => this.dist(p)))) * .6 : 0; if (Math.abs(want - this.duck) > .015 || (!want && this.duck)) g.audio.music.duck(this.duck = want); // the radio plays in the car; further away it is on the earphones
    if (this.lock && (!live || g.ui.open || !P[g.input.mouse.who]?.foot)) this._release(); const T = g.touchUI, on = !!P[0]?.foot; if (T && T.classList.contains('foot') !== on) { T.classList.toggle('foot', on); const I = g.input.touch; I.steer = I.gas = I.brake = I.hand = I.mx = I.my = I.run = 0; I.turn = null; I.resetHeld = false; for (const e of T.querySelectorAll('.hit')) e.classList.remove('hit'); } const E = g.engine.people; if (E) E.guests = live ? g.folk.guests || [] : [];
  }

  // ---- fingers: a round stick that runs when it is pushed past its edge; anywhere else turns the camera
  touch(T, mk) {
    const I = this.g.input.touch, nub = h('i'), K = mk('', 'left:3vw;bottom:5vh;width:148px;height:148px', x => go(x), () => { I.mx = I.my = I.run = 0; nub.style.transform = ''; }, 'w stick'), go = x => { const r = K.getBoundingClientRect(), R = r.width * .34, a = (x.clientX - r.left) / R - r.width / R / 2, b = r.height / R / 2 - (x.clientY - r.top) / R, l = Math.hypot(a, b) || 1, m = Math.min(1, 1 / l); I.mx = l < .18 ? 0 : a * m; I.my = l < .18 ? 0 : b * m; I.run = l > 1.15 ? 1 : 0; nub.style.transform = `translate(${(a * m * R).toFixed(1)}px,${(-b * m * R).toFixed(1)}px)`; }; K.append(nub); K.addEventListener('pointermove', x => { if (K.classList.contains('hit')) go(x); });
    mk('Jump', 'right:3vw;bottom:5vh;width:104px;height:104px', () => I.hits.add('jump'), null, 'w'); mk('In', 'right:calc(3vw + 118px);bottom:5vh;width:84px;height:84px', () => I.hits.add('foot'), null, 'w'); mk('Beep', 'right:3vw;bottom:calc(5vh + 118px);width:72px;height:72px', () => I.hits.add('horn'), null, 'w');
    let d = null; T.addEventListener('pointerdown', x => { if (x.target !== T || !this.g.players[0]?.foot) return; d = { id: x.pointerId, x: x.clientX, y: x.clientY }; T.setPointerCapture(x.pointerId); }); T.addEventListener('pointermove', x => { if (d?.id !== x.pointerId) return; const t = I.turn ||= [0, 0]; t[0] -= (x.clientX - d.x) * .0062; t[1] -= (x.clientY - d.y) * .0045; d.x = x.clientX; d.y = x.clientY; }); for (const k of ['pointerup', 'pointercancel']) T.addEventListener(k, x => { if (d?.id === x.pointerId) d = null; });
  }

  // ---- the mouse: a click on somebody's half of the picture hands it to them, Esc gives it back
  _mouse() {
    const cv = document.getElementById('view'), M = this.g.input.mouse; cv.addEventListener('pointerdown', x => {
      const g = this.g; if (x.pointerType === 'touch' || x.button || !playing(g)) return; const i = Math.max(0, g.rects.findIndex(r => x.clientX >= r[0] * innerWidth && x.clientX < (r[0] + r[2]) * innerWidth && x.clientY >= r[1] * innerHeight && x.clientY < (r[1] + r[3]) * innerHeight)); if (!g.players[i]?.foot) return; M.who = i; M.dx = M.dy = 0; this.drag = true; try { Promise.resolve(cv.requestPointerLock()).catch(() => { }); } catch { /* dragging still works */ }
    });
    addEventListener('mousemove', x => { if (!this.lock && !(this.drag && x.buttons & 1)) return; if (Math.abs(x.movementX) > 400 || Math.abs(x.movementY) > 400) return; /* some browsers jump once when the pointer is caught */ M.dx += x.movementX; M.dy += x.movementY; }); addEventListener('mouseup', () => this.drag = false);
    document.addEventListener('pointerlockchange', () => { const g = this.g, on = document.pointerLockElement === cv; if (on) { this.lock = true; this.freed = false; return; } if (!this.lock) return; this.lock = false; if (this.freed) { this.freed = false; return; } this.lost = performance.now(); if (playing(g)) { g.ui.show(g.ui.pause(M.who)); g.audio.play('page'); } });
  }
  _release() { this.freed = true; this.lock = false; try { document.exitPointerLock(); } catch { /* already free */ } }
}
const playing = g => g.mode === 'roam' && !g.ui.open && !g.busy;
