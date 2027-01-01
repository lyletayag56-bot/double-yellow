// On foot: everybody can leave their vehicle, walk round the island, sit down anywhere, and find it again where they left it. p.foot is null behind the
// wheel; otherwise it holds the walker, their camera and the blue sign that points at the vehicle. Rules of walking: src/game/walk.js.
import { Walker, FootCam, Empty } from '../game/walk.js';
import { CAMS } from '../game/camera.js';
import { icon } from './icons.js';
import { h } from './hud.js';
import { clamp, damp, smooth, hypot2, wrapPi } from '../core/math.js';

const ROLL = 14; // m/s: slower than this, the car stops by itself and lets the driver out
const STEP = ['hard', 'dirt', 'dirt', 'grass', 'dirt', 'snow', 'hard', 'water', 'dirt', 'hard']; // what a foot sounds like, by SURF
const GLIDE = .72; // seconds between the camera of the car and that of the walker
const REST_ = .15; // how far a motorcycle leans on its stand
export const what = e => e.car.k.bike ? 'bike' : e.spec.id === 'citybus' ? 'bus' : e.spec.kind === 'truck' ? 'truck' : 'car';

export class Afoot {
  constructor(game) { this.g = game; this.all = []; this.view = [0, 0]; this.told = [0, 0]; this.lock = false; this.drag = false; this.lost = -1e9; this._mouse(); }
  /** Is getting out possible at all? Not in races and challenges. */
  free(p) { const g = this.g; return g.mode === 'roam' && !g.race && !g.versus && !p.e.ctlOff && !p.e.hold; }
  dist(p) { const c = p.e.car.p, w = p.foot.w; return hypot2(c[0] - w.x, c[2] - w.z); }
  far(m) { return this.g.pf.set.units === 'mph' ? (m < 161 ? `${Math.max(10, Math.round(m * 3.281 / 10) * 10)} ft` : `${(m / 1609.34).toFixed(1)} mi`) : m < 995 ? `${m < 50 ? Math.max(1, Math.round(m)) : Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`; }

  // ---- behind the wheel
  /** Before the keys reach the car. True when the driver has just climbed out. */
  drive(p, I, dt) {
    const g = this.g, e = p.e, c = e.car; p.stood = c.speed < .5 ? (p.stood || 0) + dt : 0; if (I.hit.foot || (I.hit.action && p.stood > .3 && this.free(p) && !g.offer(p))) { if (p.exit) p.exit = null; else this._ask(p); I.hit.action = false; }
    const x = p.exit; if (!x) return false; x.t += dt; if ((I.throttle > .3 && x.t > .5) || x.t > 6 || !this.free(p)) { p.exit = null; return false; }
    I.throttle = 0; I.steer *= .5; I.hand = c.speed < 1.5 ? 1 : 0; I.brake = I.hand ? 0 : .8; if (c.speed > .4 || (c.grounded < 2 && !(x.t > 1 && p.stood > .8 && c.u[1] > .5))) return false; /* propped up on something, it need not stand on its wheels */ p.exit = null; return this.out(p);
  }
  _ask(p) {
    const c = p.e.car; if (!this.free(p)) { p.hud.message('Stay in for now', 'You can get out when this is over', '', 2200); this.g.audio.play('ui_error'); return; } if (c.flipT > .2 || c.sunk > .3) return; if (c.speed > ROLL) { p.hud.message(`Slow down to get ${c.k.bike ? 'off' : 'out'}`, null, '', 1800); this.g.audio.play('ui_error'); return; } p.exit = { t: 0 };
  }
  /** Climb out beside the driver's door, or wherever there is room. */
  out(p) {
    const g = this.g, e = p.e; if (g.guest.busy(e, p)) { p.exit = { t: 0 }; return false; } /* the other one is in the door: in a moment */ const w = this.walker(p), s = w.exit(e); if (!s) { p.hud.message(`No room to get ${e.car.k.bike ? 'off' : 'out'}`, `Move the ${what(e)} a little and try again`, '', 2600); g.audio.play('ui_error'); return false; }
    const v = p.v, cut = !['chase', 'far'].includes(CAMS[p.cam.mode]); this.empty(p); const f = this.on(p, w); w.leave(e, s); f.cam.start(s.side ? w.seq.cam.turn : Math.atan2(v.tx - v.x, v.tz - v.z), cut ? null : v, GLIDE); if (cut) p.cut = true; p.glide = null; g.input.rumble(p.i, .1, .25, 70); f.tell = true; return true;
  }
  walker(p) { const g = this.g; return new Walker(g.world, { lot: g.lot, cars: () => g.sim.cars, folk: () => this.all, seats: (x, z, r, w) => [...g.folk.seats(x, z, r, w), ...(g.world.tunnels?.places(x, w.y, z, r, o => g.folk.taken(o, w)) || [])], seed: 11 + p.i * 6, id: -1 - p.i }); }
  empty(p) { const g = this.g, e = p.e; if (!e.empty) new Empty(e); e.vis.rider = false; g.sim.hist = []; p.flow.reset(); p.zone = p.ramp = p.exit = null; }
  /** From here on this player walks. */
  on(p, w) {
    const g = this.g; g.crew.dress(w, p.i, w.seq ? p.e : null);
    const mark = h('div', { class: 'mine' }, h('i'), icon('park', 42), h('b')), f = p.foot = { w, cam: new FootCam(), at: [w.x, w.y + .5, w.z], eye: [0, 0, 0], want: {}, t: 0, run: false, near: false, mark, no: mark.lastChild, mx: null, cars: [], still: 0 }; f.cam.mode = this.view[p.i]; p.hud.el.prepend(mark); /* under any message */ p.hud.el.classList.add('foot');
    w.onStep = v => this._step(p, v); w.onJump = () => g.audio.play('step_grass', { pos: [w.x, w.y, w.z], gain: .5, rate: .8 }); w.onLand = v => { g.jobs.fell(p, v); this._step(p, 4 + v); if (v > 6) { g.input.rumble(p.i, .3, .3, 90); g.audio.play('impact_light', { pos: [w.x, w.y, w.z], gain: clamp(v / 22, .1, .5), rate: .7 }); } }; w.onLeap = () => g.input.rumble(p.i, .5, .5, 160); w.onSit = k => { g.audio.play(k === 'ground' ? 'step_dirt' : 'step_hard', { pos: [w.x, w.y, w.z], gain: .5, rate: k === 'ground' ? .62 : .55 }); g.input.rumble(p.i, .04, .12, 60); }; this.guests(); return f;
  }
  /** The door of a vehicle follows the hand of whoever opens it, and falls shut by itself when they let go. A motorcycle comes up from its stand, or goes down on it. */
  _door(p, dt) {
    const w = p.foot.w, q = w.seq, f = q?.film, own = p.e, e = q?.e || p.door?.e || own /* it can be the one of the other player */, hand = f && (q.out || q.t >= 0) ? w.door : 0; if (p.door && p.door.e !== e) this.shut(p); let d = p.door; if (hand > 0 && !d) { d = p.door = { e, s: f.side, t: 0, v: 0 }; this.sound(e, 'door_open', f.side); this.g.input.rumble(p.i, .05, .12, 50); }
    if (d) { d.v = hand >= d.t ? 0 : d.v + dt * 4; d.t = Math.max(hand, d.t - d.v * dt); if (d.t <= 0) { this.shut(p); this.g.input.rumble(p.i, .12, .25, 70); } else e.vis.door = { s: d.s, t: d.t }; }
    if (f?.bike && !q.guest && own.empty && (q.out || q.t >= 0)) { const c = own.car, was = own.empty.lean, up = REST_ * .5; own.empty.lean = c.lean = c.leanP = w.tip; if ((was - up) * (w.tip - up) < 0) this.sound(own, 'bike_stand'); } else if (own.empty && own.car.k.bike) own.empty.lean = REST_;
  }
  /** The door this player has opened is closed now, however far it was open. */
  shut(p) { const d = p.door; if (!d) return; p.door = null; if (d.e.vis) d.e.vis.door = null; this.sound(d.e, 'door_close', d.s); }
  /** side: 1 for the left one, -1 for the right one. */
  sound(e, n, side = Math.sign(e.spec.cams.driver[0])) { const c = e.car, s = side * c.k.hx; this.g.audio.play(n, { pos: [c.p[0] + c.l[0] * s, c.p[1], c.p[2] + c.l[2] * s], gain: .9, rate: e.spec.kind === 'truck' ? .82 : 1 }); }
  /** The first two times: which keys do what. */
  _hint(p) {
    const n = this.told[p.i]++, d = this.g.pf.d, I = this.g.input, k = a => ({ ',': 'Comma', '/': 'Slash', ';': 'Semicolon' })[I.hint(a, p.i)] || I.hint(a, p.i); if (n > 1 || (this.g.players.length < 2 && (d.walked = (d.walked || 0) + 1) > 3)) return; const touch = I.lastDev === 'touch', pad = /^Hold/.test(k('foot'));
    p.hud.message('On foot', touch ? 'Left stick to walk, push it all the way to run. Drag anywhere else to look around.' : `${k('walk')} to walk, ${k('run')} to run, ${k('jump')} to jump, ${k('sit')} to sit down. ${pad ? 'The right stick looks around.' : 'Click to look around with the mouse.'} ${k('horn')} makes your ${what(p.e)} beep.`, 'blue', 7500);
  }

  // ---- walking
  /** The keys of somebody on foot. */
  keys(p, I, dt) {
    const f = p.foot, g = this.g, w = f.w; f.t += dt; if (f.tell && !w.seq) { f.tell = false; this._hint(p); } /* not in front of the door while it opens */ f.run = this._run(f, I, dt); f.near = w.near(p.e); if (I.hit.cam) { f.cam.next(); this.view[p.i] = f.cam.mode; g.audio.play('ui_move'); } if (I.hit.horn) this.beep(p); if (I.hit.sit) this.sit(p); else if (f.sit > f.t) this._sit(p); if (!(f.tick = ((f.tick || 0) + 1) % 8)) f.spot = w.findSeat();
    const o = I.hit.action && g.offer(p); if (o) g.use(p); else if (w.seq && I.hit.foot) w.seq.fast = true; /* in a hurry */ else if (I.hit.foot || (I.hit.action && f.near)) { if (w.near(p.e, 4.5)) { f.ask = f.t + (w.sat ? 4 : 1); /* a little early is fine, too */ w.getUp(); } else if (!I.hit.foot || !g.guest.take(p)) this._where(p); }
    if (f.ask > f.t && !w.seq && !w.sat && w.lh <= 0) { f.ask = 0; this.enter(p); }
  }
  /** Sit down on the nearest seat, or right here if there is none, and get up again. */
  sit(p) {
    const f = p.foot; if (f.w.sat) { f.w.getUp(); return; } f.sit = f.t + .8; this._sit(p);
  }
  /** What cannot be done this very moment is tried again for a little while: they may have to land first, or are just being moved out from between a table and a chair. */
  _sit(p) {
    const f = p.foot, w = f.w, early = f.sit - f.t > .3; if (w.seq || w.sat) f.sit = 0; if (!f.sit || w.air || w.lh > 0) return; const seat = w.findSeat(); if (!seat && early && (f.spot || w.seats(w.x, w.z, 1.7, w).length)) return; const r = w.sit(seat); if (r === 'busy' || (r === 'room' && early)) return; f.sit = 0; const no = { wet: ['Too wet to sit here', 'Find a dry place'], steep: ['Too steep to sit here', 'Find a flatter place'], room: ['No room to sit here', 'Take a step away and try again'] }[r]; if (no) { p.hud.message(...no, '', 2200); this.g.audio.play('ui_error'); }
  }
  /** Held, it runs. A quick tap keeps running until the walker stops, so that nobody has to hold Shift for minutes. */
  _run(f, I, dt) { if (I.run === 2) { f.down = f.keep = false; return true; } const on = !!I.run; if (on) { f.held = f.down ? f.held + dt : 0; f.down = true; } else if (f.down) { f.down = false; f.keep = f.held < .4 && !f.keep; } f.still = Math.abs(I.mx) + Math.abs(I.my) > .1 ? 0 : f.still + dt; if (f.still > .3 && !on) f.keep = false; return on || !!f.keep; }
  /** After the cars have moved. */
  walk(dt) {
    const P = this.g.players; if (!P.some(p => p.foot) && !this.g.jobs?.cast.length) return; const A = this.all; A.length = 0; for (const p of this.g.folk.list) A.push(p); for (const p of P) if (p.foot && !this.g.guest.seated(p)) A.push(p.foot.w); if (this.g.jobs) A.push(...this.g.jobs.about());
    for (const p of P) { const f = p.foot; if (!f || p.trip || this.g.guest.seated(p)) continue; /* src/ui/ride.js moves whoever flies, src/ui/guest.js whoever rides along */ const w = f.w, W = f.cam.want(p.inp, f.want); W.run = f.run; w.update(dt, W); if (p.foot !== f) continue; /* in the seat */ this._door(p, dt); f.at[0] = w.x; f.at[1] = w.y + .5; f.at[2] = w.z; if (w.sat && w.sat.k !== 'rest') w.look = undefined; if (w.lh > 0 || w.seq || (w.sat && w.sat.k !== 'rest')) continue; const a = f.cam.yaw, E = f.eye; /* the head follows the camera */ E[0] = w.x + Math.sin(a) * 9; E[1] = w.y + 1.62 * w.size + Math.tan(clamp(f.cam.pitch + .14, -.7, .7)) * 9; E[2] = w.z + Math.cos(a) * 9; w.look = Math.abs(wrapPi(a - w.yaw)) < 1.9 ? E : undefined; }
  }
  _step(p, v) { const g = this.g, w = p.foot?.w; if (!w) return; const W = g.world, k = w.wet > .04 ? 'water' : W.woods?.boards(w.x, w.y, w.z) && (g.wx.white <= .35 || W.roofs?.over(w.x, w.y + 1, w.z)) ? 'wood' : g.wx.white > .35 ? 'snow' : STEP[w.surface] || 'hard'; g.audio.play('step_' + k, { pos: [w.x, w.y, w.z], gain: clamp(.26 + v * .07, .3, .85), rate: .92 + Math.random() * .16 }); if (k === 'water') g.engine.fx.puff?.(w.x, w.y + w.wet + .03, w.z, 0, .8 + v * .1, 0, .07, .9, .4, [.85, .92, .95], .16); }

  // ---- back to the vehicle
  enter(p) { const f = p.foot; if (f.w.seq || f.w.sat || f.w.lh > 0) return; if (this.g.guest.busy(p.e, p)) { f.ask = f.t + .5; return; } /* after the other one */ f.w.enter(p.e, () => this._seated(p)); }
  _seated(p) { const f = p.foot, soft = ['chase', 'far'].includes(CAMS[p.cam.mode]) && !f.cam.eyes, from = { ...p.v }; this.shut(p); this.board(p); this.g.input.rumble(p.i, .1, .25, 70); if (soft) { p.glide = f.cam; f.cam.glide(from, GLIDE); } else p.cut = true; }
  /** Into the seat at once, wherever the vehicle is. */
  board(p) { const f = p.foot; p.exit = null; if (!f) return false; this.g.rides.drop(p); this.g.guest.drop(p); p.blink = null; const e = p.e; e.empty?.end(); if (p.door?.e.vis) p.door.e.vis.door = null; p.door = null; if (e.vis) { e.vis.rider = true; e.vis.door = null; } f.mark.remove(); p.hud.el.classList.remove('foot'); p.foot = null; p.glide = null; p.stood = -2; p.cam.first = true; this.g.sim.hist = []; this.guests(); return true; }
  boardAll() { for (const p of this.g.players) this.board(p); }
  /** Whom everybody else steps aside for: not those who sit in a car. */
  guests() { const g = this.g; g.folk.guests = [...g.players.filter(p => p.foot && !g.guest.seated(p)).map(p => p.foot.w), ...(g.jobs?.about() || [])]; }
  /** The key in the pocket: lights flash and it beeps, so it can be heard as well as seen. */
  beep(p, quiet) { const f = p.foot, e = p.e, t = this.g.engine.time; if (t < (f.rang || 0)) return; f.rang = t + .8; e.empty?.blink(1.5); this.g.audio.play('key_beep', { pos: [...e.car.p] }); f.mark.classList.remove('hey'); void f.mark.offsetWidth; f.mark.classList.add('hey'); if (!quiet && this.dist(p) > 60) this._where(p); }
  _where(p) { p.hud.message(`Your ${what(p.e)} is ${this.far(this.dist(p))} away`, 'Follow the blue sign. The pause menu can bring it here.', 'blue', 3000); }
  /** Put the vehicle on the walker's side of the nearest road, on a summit into a bay of its car park. Gives how far away that is. */
  fetch(p) {
    const g = this.g, { x, y, z } = p.foot.w, e = p.e, M = g.world.topAt(x, z, 34); p.put = 'on the road'; if (M && Math.abs(y - M.y) < 5) { const h = e.car.k.hz, o = M.berth(x, z, h * 2 + (e.trailer ? 14 : 0), (X, Z) => !g.lot.taken(X, Z, 1.4) && !g.sim.cars.some(q => q !== e && q !== e.trailer && hypot2(q.car.p[0] - X, q.car.p[2] - Z) < q.car.k.hz + 1.6)); if (o) { p.put = 'on the square'; g.sim.place(e, o.x, o.z, o.yaw, M.y + 1.4); e.empty?.wake(); return hypot2(o.x - x, o.z - z); } }
    const k = g.world.closestEdge(x, z, y), r = k.e.r, s0 = r.s[k.e.i0], len = k.e.len, m = Math.min(16, len * .3), long = e.trailer ? 16 : 0, near = r.point(s0 + k.s, 0), side = (x - near.x) * near.tz - (z - near.z) * near.tx > 0 ? 1 : -1; let best = null;
    for (const d of [7, -7, 12, -12, 18, -18, 26, -26, 38, -38, 55, -55]) { const s = clamp(k.s + d, m, len - m), q = r.point(s0 + s, 0), a = r.hw * .5 * side, X = q.x + q.tz * a, Z = q.z - q.tx * a, y = g.world.ground(X, Z, q.y + 2, this._o ||= {}).y; const o = { X, Z, y: q.y + 2, yaw: Math.atan2(-q.tx * side, -q.tz * side), d: hypot2(X - x, Z - z) }; if (o.d < e.car.k.hz + 1.2) continue; best ||= o; if (Math.abs(y - q.y) < 2 && !g.lot.taken(X, Z, 1.6) && !g.sim.cars.some(o => o !== e && hypot2(o.car.p[0] - X, o.car.p[2] - Z) < o.car.k.hz + e.car.k.hz + 2 + long)) { best = o; break; } }
    if (!best) return NaN; g.sim.place(e, best.X, best.Z, best.yaw, best.y); e.empty?.wake(); return best.d;
  }
  /** Off to the garage: the vehicle comes along, so that it stands outside afterwards. */
  garage(p) { const { x, z } = p.foot.w; if (hypot2(x - 18, z - 1685) < 45) { this.g.sim.place(p.e, 18, 1671, Math.PI / 2); p.e.empty?.wake(); } else this.fetch(p); this.board(p); }
  /** From the pause menu: bring the vehicle to the walker ('here'), or the walker to the vehicle. */
  meet(p, here) {
    const g = this.g; g.ui.close(); g.fade(async () => { if (!p.foot) return; if (here) { const d = this.fetch(p); if (Number.isNaN(d)) g.toast('There is no road near enough.'); else { p.foot.cam.first = true; g.toast(`Your ${what(p.e)} is waiting ${p.put}, ${this.far(d)} away.`); this.beep(p, true); } } else { this.board(p); await g.fillStreets(); } g.savePos(); });
  }

  // ---- remembering
  save(p) { const f = p?.foot; return f ? (this.g.rides.save(p) || f.w.stands()).map(v => Math.round(v * 100) / 100) : null; }
  /** Carry on walking where somebody stopped the last time. */
  resume(p, at) { if (!Array.isArray(at) || !at.every(Number.isFinite)) return; const w = this.walker(p); w.place(at[0], at[1], at[2], at[3]); if (Number.isNaN(w.fits(w.x, w.z, w.y)) && Number.isNaN(w.fits(w.x, w.z, w.y, 'cars'))) return; this.empty(p); this.on(p, w).cam.start(at[2]); }

  // ---- what the walker sees
  /** Point a player's camera, in the car or on foot. */
  aim(p, dt, aspect) {
    const g = this.g, e = p.e, f = p.foot; if (g.guest.seated(p)) { g.guest.aim(p, dt, aspect); return; } if (f) { f.cam.update(dt, f.w, p.inp, g.world, aspect, p.v, { cars: this._around(f), hold: this.lock && g.input.mouse.who === p.i }); return; }
    p.cam.update(dt, e, e.vis.p, e.vis.q, p.inp, g.world, aspect, p.v); if (p.glide) { p.glide.blend(dt, p.v); if (p.glide.mix <= 0 || p.cam.inside) p.glide = null; }
  }
  /** Everything on wheels that could be between the walker and the camera, parked cars included. */
  _around(f) {
    const g = this.g, { x, z } = f.w, L = f.cars; L.length = 0; for (const e of g.sim.cars) { const r = e.trailer ? 24 : 13; if (Math.abs(e.car.p[0] - x) < r && Math.abs(e.car.p[2] - z) < r) L.push(e); }
    g.lot.around(x, z, 9, s => { if (s.on && !s.e && Math.abs(s.x - x) < 9 && Math.abs(s.z - z) < 9) L.push(s.body ||= { spec: s.spec, car: { p: [s.M[3], s.M[7], s.M[11]], f: [Math.sin(s.yaw), 0, Math.cos(s.yaw)], k: { hx: s.spec.dims.width / 2, hz: s.spec.dims.length / 2, h: 0 } } }); }); return L;
  }
  /** What the renderer needs to know about the view of somebody on foot. */
  look(p, o) { const f = p.foot, w = f.w; o.focus.set(w.x, w.y + .4, w.z); o.own = null; o.mine = w; o.foot = true; o.blur = .3; o.radii = [12, 56, 280]; o.hide = f.cam.eyes && f.cam.mix < .35 ? w : null; o.enter = (w.seq?.e || p.door?.e)?.vis || null; /* it does not dissolve in front of somebody at its door */ }
  /** The blue sign: over the vehicle when it is in the picture, at the edge with an arrow when it is not. */
  sign(p, dt, aspect) {
    const f = p.foot, H = p.hud.el, W = H.clientWidth, Y = H.clientHeight, v = p.v, c = p.e.car; if (!W) return; let fx = v.tx - v.x, fy = v.ty - v.y, fz = v.tz - v.z; const l = Math.hypot(fx, fy, fz) || 1; fx /= l; fy /= l; fz /= l; const hl = hypot2(fx, fz) || 1, rx = -fz / hl, rz = fx / hl, ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy, T = Math.tan(v.fov * Math.PI / 360);
    const X = c.p[0] - v.x, Z = c.p[2] - v.z, D = this.dist(p), top = c.p[1] - c.k.h + c.spec.dims.height + .55 - v.y, d = X * fx + top * fy + Z * fz, x = X * rx + Z * rz, y = X * ux + top * uy + Z * uz, q = Math.max(d, 1e-3) * T; let sx = .5 + x / (q * aspect) / 2, sy = .5 - y / q / 2; const mx = clamp(46 / W, .03, .3), my = clamp(62 / Y, .05, .3), rm = 1 - mx - (p.hud.side || 0), seen = d > .3 && sx > mx && sx < rm && sy > my * .8 && sy < 1 - my;
    if (!seen) { const flat = Math.max(hypot2(x, d), 1) * T; sx = d > .3 ? clamp(sx, mx, rm) : x > 0 ? rm : mx; sy = clamp(d > .3 && sx > mx && sx < rm ? sy : .5 - y / flat / 2 + .16 * clamp(-d / flat, 0, 1), .3, 1 - my * 1.6); if (sx <= mx) { const m = f.mini ||= H.querySelector('canvas.mini'); if (m?.offsetHeight) sy = Math.min(sy, (m.offsetTop - 66) / Y); /* not behind the small map, nor the clock on top of it */ } }
    if (f.mx === null) { f.mx = sx; f.my = sy; } else { const k = seen && f.was ? 60 : 12; f.mx = damp(f.mx, sx, k, dt); f.my = damp(f.my, sy, k, dt); } f.was = seen; const a = f.near || f.w.seq || f.cam.mix > .3 ? 0 : seen ? smooth(5, 13, D) : smooth(2.5, 7, D), M = f.mark; M.style.transform = `translate(${(f.mx * W).toFixed(1)}px,${(f.my * Y).toFixed(1)}px)`; f.a = damp(f.a || 0, a, 8, dt); const op = Math.round(f.a * 50) / 50; if (f.op !== op) M.style.opacity = f.op = op; const side = seen ? '' : sx > .5 ? 'r' : 'l'; if (f.side !== side) { f.side = side; M.classList.toggle('r', side === 'r'); M.classList.toggle('l', side === 'l'); } const s = this.far(D); if (f.txt !== s) f.no.textContent = f.txt = s;
  }
  /** What can be done with the door or a seat, for the line at the bottom of the picture. busy: there is something else to use, which comes first. */
  prompt(p, busy) {
    const I = this.g.input, k = I.hint('foot', p.i), f = p.foot, w = f?.w, L = []; if (f) { if (w.seq || w.lh > 0) return L; if (f.near) L.push({ key: k === 'Out' ? 'In' : k, text: p.e.car.k.bike ? 'Get on' : 'Get in' }); const s = w.sat; if (s ? s.k === 'rest' && !s.off && s.kind !== 'scope' : f.spot || (f.still > 1.4 && !busy && !f.near && f.cam.mix <= 0)) L.push({ key: I.hint('sit', p.i), text: s ? 'Stand up' : 'Sit down' }); return [...this.g.meals.hints(p), ...L]; }
    return p.stood > 1.3 && this.free(p) && p.e.car.flipT < .2 && !p.top?.fly ? { key: k, text: p.e.car.k.bike ? 'Get off' : 'Get out' } : null;
  }

  // ---- every frame, whatever is on the screen
  frame(live) {
    const g = this.g, P = g.players; if (live && P.length) g.audio.music.setAway(P.every(p => !g.guest.car(p))); // the radio is in the car, and goes with the engine
    if (this.lock && (!live || g.ui.open || !P[g.input.mouse.who]?.foot)) this._release(); const T = g.touchUI, on = !!P[0]?.foot; if (T && T.classList.contains('foot') !== on) { T.classList.toggle('foot', on); const I = g.input.touch; I.steer = I.gas = I.brake = I.hand = I.mx = I.my = I.run = 0; I.turn = null; I.resetHeld = false; for (const e of T.querySelectorAll('.hit')) e.classList.remove('hit'); } T?.classList.toggle('lens', !!P[0]?.scope?.lens); T?.classList.toggle('trip', !!P[0]?.trip || g.guest.seated(P[0])); T?.classList.toggle('sky', !!P[0]?.trip?.q.flying); const w = P[0]?.foot?.w, st = P[0]?.trip ? P[0].trip.q.sky ? 'Seat' : 'Side' : w?.sat ? 'Stand' : 'Sit'; if (T && this.seatKey && this.seatKey.textContent !== st) this.seatKey.textContent = st; const E = g.engine.people; if (E) E.guests = live ? g.crew.figures(g.jobs.figures(g.guest.figures([...g.folk.guests]))) : g.wardrobe?.figures() || [];
  }

  // ---- fingers: a round stick that runs when it is pushed past its edge; anywhere else turns the camera
  touch(T, mk) {
    const I = this.g.input.touch, nub = h('i'), K = mk('', 'left:3vw;bottom:5vh;width:148px;height:148px', x => go(x), () => { I.mx = I.my = I.run = 0; nub.style.transform = ''; }, 'w stick'), go = x => { const r = K.getBoundingClientRect(), R = r.width * .34, a = (x.clientX - r.left) / R - r.width / R / 2, b = r.height / R / 2 - (x.clientY - r.top) / R, l = Math.hypot(a, b) || 1, m = Math.min(1, 1 / l); I.mx = l < .18 ? 0 : a * m; I.my = l < .18 ? 0 : b * m; I.run = l > 1.15 ? 1 : 0; nub.style.transform = `translate(${(a * m * R).toFixed(1)}px,${(-b * m * R).toFixed(1)}px)`; }; K.append(nub); K.addEventListener('pointermove', x => { if (K.classList.contains('hit')) go(x); });
    mk('Jump', 'right:3vw;bottom:5vh;width:104px;height:104px', () => I.hits.add('jump'), null, 'w'); mk('In', 'right:calc(3vw + 118px);bottom:5vh;width:84px;height:84px', () => I.hits.add('foot'), null, 'w'); mk('Off', 'right:calc(3vw + 118px);bottom:5vh;width:84px;height:84px', () => I.hits.add('foot'), null, 't'); mk('Beep', 'right:3vw;bottom:calc(5vh + 118px);width:72px;height:72px', () => I.hits.add('horn'), null, 'w'); this.seatKey = mk('Sit', 'right:calc(3vw + 96px);bottom:calc(5vh + 104px);width:72px;height:72px', () => I.hits.add('sit'), null, 'w side');
    for (const [t, v, y] of [['+', 1, 'calc(5vh + 98px)'], ['−', -1, '5vh']]) mk(t, `right:3vw;bottom:${y};width:84px;height:84px;font-size:34px`, () => I.zoom = v, () => I.zoom = 0, 's'); mk('Back', 'right:calc(3vw + 98px);bottom:5vh;width:84px;height:84px', () => I.hits.add('foot'), null, 's'); // at a telescope
    let d = null; T.addEventListener('pointerdown', x => { if (x.target !== T || !this.g.players[0]?.foot) return; d = { id: x.pointerId, x: x.clientX, y: x.clientY }; T.setPointerCapture(x.pointerId); }); T.addEventListener('pointermove', x => { if (d?.id !== x.pointerId) return; const t = I.turn ||= [0, 0]; t[0] -= (x.clientX - d.x) * .0062; t[1] -= (x.clientY - d.y) * .0045; d.x = x.clientX; d.y = x.clientY; }); for (const k of ['pointerup', 'pointercancel']) T.addEventListener(k, x => { if (d?.id === x.pointerId) d = null; });
  }

  // ---- the mouse: a click on somebody's half of the picture hands it to them, Esc gives it back
  _mouse() {
    const cv = document.getElementById('view'), M = this.g.input.mouse; cv.addEventListener('pointerdown', x => {
      const g = this.g; if (x.pointerType === 'touch' || x.button || !playing(g)) return; const i = Math.max(0, g.rects.findIndex(r => x.clientX >= r[0] * innerWidth && x.clientX < (r[0] + r[2]) * innerWidth && x.clientY >= r[1] * innerHeight && x.clientY < (r[1] + r[3]) * innerHeight)); if (g.phones?.poke(i, x)) return; if (!g.players[i]?.foot) return; M.who = i; M.dx = M.dy = 0; this.drag = true; if (g.input.phone[i]) return; /* the pointer stays free for the phone */ try { Promise.resolve(cv.requestPointerLock()).catch(() => { }); } catch { /* dragging still works */ }
    });
    addEventListener('mousemove', x => { if (!this.lock && !(this.drag && x.buttons & 1)) return; if (Math.abs(x.movementX) > 400 || Math.abs(x.movementY) > 400) return; /* some browsers jump once when the pointer is caught */ M.dx += x.movementX; M.dy += x.movementY; }); addEventListener('mouseup', () => this.drag = false);
    document.addEventListener('pointerlockchange', () => { const g = this.g, on = document.pointerLockElement === cv; if (on) { this.lock = true; this.freed = false; return; } if (!this.lock) return; this.lock = false; if (this.freed) { this.freed = false; return; } this.lost = performance.now(); if (playing(g)) { g.ui.show(g.ui.pause(M.who)); g.audio.play('page'); } });
  }
  _release() { this.freed = true; this.lock = false; try { document.exitPointerLock(); } catch { /* already free */ } }
}
const playing = g => g.mode === 'roam' && !g.ui.open && !g.busy;
