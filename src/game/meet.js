// The Night Shift, the rules: what people think of a car, where that puts it among tonight's cars, and how a vote runs. No DOM, no three.js.
// What somebody has done to a car counts, not what it cost. A wreck, a dirty one or one straight from the factory leaves everybody cold.
import { HOURS, SET } from '../data/meet.js';
import { lineup, fits, BONUS } from './lineup.js';
import { KEYS, inWords, moves, settings } from './glow.js';
import { CARS } from '../data/cars.js';
import { Car } from '../vehicles/physics.js';
import { setupFor } from './profile.js';
import { citySlope } from '../world/hill.js';
import { SURF } from '../world/world.js';
import { clamp, lerp, hash2, hypot2 } from '../core/math.js';

const CAR = id => CARS.find(c => c.id === id), LOUD = { gloss: 2, metallic: 4, satin: 5, matte: 5, pearl: 8, chrome: 9 };
export const PARTS = [['paint', 'Paint'], ['wheels', 'Wheels'], ['body', 'Body'], ['lights', 'Lights'], ['stance', 'Stance']];
const NAMES = { spoiler: { gt: 'Big wing', duck: 'Ducktail', lip: 'Lip spoiler' }, kit: { race: 'Race kit', sport: 'Sport kit' }, hood: { vent: 'Vented bonnet', scoop: 'Scoop', rack: 'Roof rack', box: 'Roof box', skis: 'Skis on the roof' }, finish: { metallic: 'Metallic paint', satin: 'Satin paint', matte: 'Matte paint', pearl: 'Pearl paint', chrome: 'Chrome paint' }, tyre: { slick: 'Slicks', offroad: 'Off-road tyres', rally: 'Rally tyres' } };
const RIMS = { five: 'Five-spoke rims', split: 'Split rims', mesh: 'Mesh rims', multi: 'Multi-spoke rims', turbine: 'Turbine rims', dish: 'Deep dish rims', steelie: 'Steel rims', beadlock: 'Beadlock rims', aero: 'Aero rims', eight: 'Eight-spoke rims', wire: 'Wire wheels' };
const lum = h => { const n = parseInt(h.slice(1), 16); return ((n >> 16) * .3 + (n >> 8 & 255) * .59 + (n & 255) * .11) / 255; }, apart = (a, b) => { const p = parseInt(a.slice(1), 16), q = parseInt(b.slice(1), 16); return Math.hypot((p >> 16) - (q >> 16), (p >> 8 & 255) - (q >> 8 & 255), (p & 255) - (q & 255)) / 442; };

/** What has been done to a car, in words, the most striking things first. c: its look, D: how it left the factory. */
export function mods(id, c) {
  const S = CAR(id), D = S.defaults, L = [], put = (k, v) => { if (v) L.push(v); }; if (c.glow) L.push(inWords(c)); if (c.spoiler !== D.spoiler) put('spoiler', NAMES.spoiler[c.spoiler]); if (c.kit !== D.kit) put('kit', NAMES.kit[c.kit]); if (c.finish !== D.finish) put('finish', NAMES.finish[c.finish]); if (c.hood && c.hood !== D.hood) put('hood', NAMES.hood[c.hood]); if (c.rim && c.rim !== D.rim) put('rim', RIMS[c.rim]); else if (c.rimColor !== D.rimColor) L.push('Painted rims'); if (c.livery) L.push('Own design'); if ((c.tint ?? .45) >= .75) L.push('Dark glass'); if (c.tyre && c.tyre !== S.tyre) put('tyre', NAMES.tyre[c.tyre]); return L;
}
/** Points for a car, 0 to 20 for each part and 100 in all. o: { id, custom, up, tune }, state: { damage, dirt } 0..1, fresh: nobody here has seen this look before, fit: it goes with the motto of the night. */
export function rate(o, { damage = 0, dirt = 0, fresh = false, fit = false } = {}) {
  const S = CAR(o.id), D = S.defaults, c = { ...D, ...o.custom }, P = S.parts || {}, r = {}, has = k => (P[k] || []).length > 1, bike = S.kind === 'bike', truck = S.kind === 'truck'; const own = c.paint !== D.paint || c.finish !== D.finish;
  r.paint = own ? 3 + LOUD[c.finish] + (S.colors.some(q => q.hex === c.paint) ? 0 : 2) : 0; if (c.paint2 !== D.paint2) r.paint += 1; if (c.livery) r.paint += 3 + Math.round(clamp(apart(c.livColor || '#f2f0ea', c.paint) * 4, 0, 2)); r.paint = clamp(r.paint * (bike ? 1.5 : 1), 0, 20);
  let w = 0, W = 0; const add = (yes, n, can = true) => { if (!can) return; W += n; if (yes) w += n; }; add(c.rim !== D.rim, 8, !S.kind); add(c.rimColor !== D.rimColor, 6); add(c.caliper !== D.caliper, 3, !bike); add(c.tyre && c.tyre !== S.tyre, 1, !bike && !truck); add([c.livColor, c.glow, c.paint, c.paint2].some(q => q && apart(q, c.rimColor) < .16) || lum(c.rimColor) < .16 || lum(c.rimColor) > .78, 2, c.rimColor !== D.rimColor); r.wheels = W ? 20 * w / Math.max(W, 14) : 0;
  let b = 0, B = 0; if (has('spoiler')) { B += 9; if (c.spoiler !== D.spoiler) b += { gt: 9, duck: 6, lip: 4, none: 1 }[c.spoiler] ?? 3; } if (has('kit')) { B += 7; b += { race: 7, sport: 4 }[c.kit] || 0; } if (has('hood')) { B += 4; if (c.hood !== D.hood) b += 4; } r.body = B ? 20 * b / Math.max(B, 11) : null;
  { const g = settings(c); r.lights = clamp((g ? 10 + (moves(c) ? 4 : 0) + (g.C > 1 ? 1 : 0) + (g.wheels && !bike ? 2 : 0) : 0) + ((c.tint ?? .45) >= .75 && !bike ? 4 : bike && g ? 3 : 0) + (c.plate ? 3 : 0), 0, 20); }
  const ride = Math.abs(o.tune?.ride || 0), up = Object.values(o.up || {}).reduce((a, v) => a + (v || 0), 0); r.stance = clamp((bike ? 6 * Math.min(1, ride * 2 + (up ? .5 : 0)) : 9 * Math.min(1, ride * 1.6)) + Math.min(9, up * .9) + (c.horn ? 2 : 0) + (c.trailer && c.trailer !== 'none' ? 4 : 0), 0, 20);
  const ks = PARTS.map(p => p[0]).filter(k => r[k] !== null); for (const k of ks) r[k] = 3 + r[k] * .85; /* a car as it came from the factory is still a car */ let total = ks.reduce((a, k) => a + r[k], 0) / ks.length * 5; for (const k of ks) r[k] = Math.round(r[k]); const notes = []; if (damage > .22) { total -= 10; notes.push('dents'); } if (dirt > .5 && !['offroad', 'rally'].includes(c.tyre)) { total -= 6; notes.push('dirt'); } if (fresh && total > 25) { total += 4; notes.push('fresh'); } if (fit && total > 25) { total += BONUS; notes.push('motto'); } if (c.glow && !moves(c)) notes.push('still');
  return { ...r, total: Math.round(clamp(total, 0, 100)), notes };
}
/** Everybody who is here with their points, best first. L: the night, from lineup(). */
export function tonight(L) { return L.crew.map((e, i) => { const c = { ...CAR(e.id).defaults, ...e.c }, q = rate({ id: e.id, custom: c, tune: { ride: e.low ?? 0 }, up: { engine: 2, tyres: 2, brakes: 1 } }, { fit: fits(L.motto, e.id, c, e.low) }); return { i, e, total: clamp(q.total - 5 - (L.motto ? 4 : 0) + Math.round((hash2(i * 3 + 1, L.n) - .5) * 9) + (i ? 0 : 5), 20, 96), q }; }).sort((a, b) => b.total - a.total || a.i - b.i); }
/** What people say about it: about the best part, and about the one that lets it down. */
const GOOD = { paint: 'People keep walking round the paint.', wheels: 'Somebody asked where the wheels are from.', body: 'The body has its own queue.', lights: 'The glow does it.', stance: 'It sits just right.' };
const POOR = { paint: 'The paint came with the car. It shows.', wheels: 'Nobody looked at the wheels.', body: 'It could do with a wing. Everybody said so.', lights: 'It is dark underneath. Put some light there.', stance: 'It stands there like a bus stop. Bring it down a little.' };
export function verdict(q, motto = null) { const L = PARTS.map(p => p[0]).filter(k => q[k] !== null).sort((a, b) => q[b] - q[a]), top = L[0], low = L.at(-1); if (q.notes.includes('dents')) return 'They noticed the dents. Reset the car or drive it through the garage first.'; if (q.notes.includes('dirt')) return 'They wrote "wash me" on the back window.'; if (q.total < 22) return 'Nice car. What have you done to it? Nothing yet. The garage can help.'; const more = !motto ? '' : q.notes.includes('motto') ? ' And it fits the night.' : ` Tonight’s motto is ${motto.t}. That would have been ${BONUS} points more.`; return (q[low] < 11 ? `${GOOD[top]} ${POOR[low]}` : q.notes.includes('still') ? `${GOOD[top]} But the light just sits there. Make it move.` : `${GOOD[top]} There is nothing left to moan about.`) + more; }
/** What a place is worth. */
export const PRIZE = [12000, 8000, 5000], pay = rank => PRIZE[rank - 1] || (rank <= 10 ? 2500 : 800);

/** One car in front of the crowd, for as long as it takes to make up their minds. */
export class Vote {
  /** o, state: as in rate(). board: tonight's list. */
  constructor(o, state, board) { this.o = o; this.q = rate(o, state); this.board = board; this.rank = 1 + board.filter(b => b.total > this.q.total).length; this.of = board.length + 1; this.t = 0; this.done = false; this.cheer = 0; this.next = 0; }
  /** Seconds before the result is in. */
  static get LONG() { return 13; }
  /** How much of a part has been counted, 0 to 1. The parts come one after the other. */
  part(k) { return clamp((this.t - 1.4 - k * 2.0) / 1.7, 0, 1); }
  get shown() { return PARTS.reduce((a, [p], k) => a + (this.q[p] === null ? 0 : this.part(k)), 0) / PARTS.filter(([p]) => this.q[p] !== null).length * this.q.total; }
  /** True once, when the result is in. */
  update(dt) { if (this.done) return false; this.t += dt; if (this.t < Vote.LONG) return false; this.done = true; return true; }
}

/** The song that is on, and the beat of it: where in the set somebody would be who had been playing since the show began. */
export class Disc {
  constructor() { this.i = 0; this.t = 0; this.turn = 0; }
  get song() { return SET[this.i]; }
  update(dt) { this.t += dt; if (this.t > this.song.seconds - 1.2) this.skip(); }
  skip() { this.i = (this.i + 1) % SET.length; this.t = 0; this.turn++; }
  /** Beats since the first one; the fraction is where in the beat we are. */
  get beat() { return Math.max(0, (this.t - this.song.at) * this.song.bpm / 60); }
}

/** Where the car in the ring is at time t: { x, z, yaw, on }. It smokes for half a minute, then gets its breath back. */
export const ROUND = 46, SMOKE = 31;
export function donut(t, R, o) { const c = t % ROUND, on = c < SMOKE, k = on ? Math.min(1, c / 2.5, (SMOKE - c) / 2.5) : 0, n = Math.floor(t / ROUND), T = n * SMOKE + Math.min(c, SMOKE), a = -T * 1.18, r = R.drive + Math.sin(T * .43) * 1.5; o.on = on; o.k = k; o.a = a; o.x = R.x + Math.sin(a) * r; o.z = R.z + Math.cos(a) * r; o.yaw = a - Math.PI / 2 + .95 * k + .12 * Math.sin(T * 1.9); o.v = on ? r * 1.18 * k : 0; return o; }

// ------------------------------------------------------------------ a night on the car park
const HOLD = { steer: 0, throttle: 0, brake: 0, hand: 1 }, OFF = -9999, turnBy = (q, x, y, z, w) => { const [a, b, c, d] = q; q[0] = d * x + a * w + b * z - c * y; q[1] = d * y - a * z + b * w + c * x; q[2] = d * z + a * y - b * x + c * w; q[3] = d * w - a * x - b * y - c * z; };
/** Turn a car about its own axes, one after the other: up, left, ahead. up: the direction the ground faces (it only ever slopes north to south). */
function lay(c, x, y, z, yaw, sl = 0, roll = 0, pitch = 0) { const t = Math.atan(sl), q = c.q; q[0] = Math.sin(-t / 2); q[1] = q[2] = 0; q[3] = Math.cos(t / 2); turnBy(q, 0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)); if (pitch) turnBy(q, Math.sin(pitch / 2), 0, 0, Math.cos(pitch / 2)); if (roll) turnBy(q, 0, 0, Math.sin(roll / 2), Math.cos(roll / 2)); c.axes(); const h = c.k.h + c.k.ride; c.p[0] = x + c.u[0] * h + c.f[0] * c.k.cgz; c.p[1] = y + c.u[1] * h + c.f[1] * c.k.cgz; c.p[2] = z + c.u[2] * h + c.f[2] * c.k.cgz; for (let i = 0; i < 3; i++) c.pp[i] = c.p[i]; for (let i = 0; i < 4; i++) c.pq[i] = q[i]; return c; }

/** Everything that goes on there between eight and five. The game asks it to keep up, draws what it says and tells it who wants a vote. */
export class Show {
  /** saved: what the profile remembers of earlier nights: { n, top, best, won, seen }. */
  constructor(world, folk, saved = {}) {
    this.w = world; this.M = world.meet; this.folk = folk; for (const p of this.M.places) p.box ||= world.addBox({ x: p.x, z: p.z, yaw: p.yaw, hx: 1.3, hz: 2.9, y: OFF, h: 1.4, kind: 'car' }); this.disc = new Disc(); this.on = false; this.t = 0; this.turn = 0; this.level = 1; this.cars = []; this.votes = [null, null]; this.last = [null, null]; this.shown = []; this.due = []; this.load(saved); this.ringT = 0; this.round = donut(0, this.M.ring, {}); this.flash = []; this.was = null; this.near = 1e9;
  }
  load(d) { this.d = d; d.n ||= 0; d.seen ||= {}; this._draw(); }
  /** Who comes tonight, in what, and where they stand. */
  _draw() { const L = this.line = lineup(this.d.n), P = this.M.plan(L.crew, L.n); this.shown.length = 0; this.spots = P.spots; this.people = P.people; for (const q of this.spots) q.box = q.place.box; this.board = tonight(L); this.disc.i = L.song; this.disc.t = 0; this.disc.turn++; }
  /** Does this car go with the motto of the night? o: as in rate(). */
  fits(o) { return fits(this.line.motto, o.id, { ...CAR(o.id).defaults, ...o.custom }, o.tune?.ride || 0); }
  /** hour: of the day. eyes: [{x, z}], where the players are. jump: the clock has just been set, nobody was watching. */
  update(dt, hour, eyes, jump = false) {
    const M = this.M, want = hour >= HOURS[0] || hour < HOURS[1]; this.t += dt; this.near = eyes.reduce((d, a) => Math.min(d, M.far(a.x, a.z)), 1e9); if (this.was !== null && want && !this.was) this.dusk(); this.was = this.want = want; this.disc.update(dt);
    if (!this.on) { if (want && this.near < 300 && this.level) this.start(); else return; } else if (this.near > 340 || !this.level || (!want && (jump || this.near > 120 || hour > 7 && hour < 19))) { this.stop(); return; }
    if (this.due.length) { this._park(this.due.shift()); } this.turn = (this.turn + dt * .26) % (Math.PI * 2); this.ringT += dt; this._dance(); this._table(); this._ring(dt); this.votes.forEach((v, i) => { if (v?.update(dt)) { this.last[i] = v; this.votes[i] = null; v.over?.(v); } });
  }
  /** Another evening: other cars, other people, another motto. */
  dusk() { if (this.on) this.stop(); this.d.n++; this.d.seen = {}; this.last[0] = this.last[1] = null; this._draw(); this.news = true; }
  start() { this.on = true; this.due = this.spots.filter(q => this.level > 1 || q.i % 3 !== 2 || q.table).sort((a, b) => a.i - b.i); this.ringT = 0; /* on Low fewer come, and nobody waits beside a car that is not there */ const here = new Set(this.due.map(q => q.i)), part = { dance: .75, look: .5, ring: .55, bay: .7 }; this.folk?.show(this.people.filter(p => (p.i === undefined || here.has(p.i)) && (this.level > 1 || hash2(p.seed, 9) < (part[p.do] ?? 1))), this); }
  /** How many cars are here tonight. */
  get count() { return this.cars.length + this.due.length; }
  stop() { this.on = false; this.due.length = 0; for (const c of this.cars) c.q.box.y = OFF; this.cars.length = 0; this.ring = null; this.votes[0] = this.votes[1] = null; this.flash.length = 0; this.folk?.show([], this); }
  /** The car somebody has put in first place stands on the turntable until the next evening. */
  _entry(q) { const T = q.table && this.d.top?.n === this.d.n ? this.d.top : null, S = T && CAR(T.id); return S ? { i: 0, mine: T.who, spec: S, e: { id: T.id, own: T.who, name: T.name, say: 'First place tonight. Take a look at it.', low: T.tune?.ride ?? 0, c: T.custom }, tune: T.tune } : { i: q.i, spec: q.spec, e: q.e }; }
  _park(q) {
    const o = this._entry(q), D = o.spec.dims, c = new Car(o.spec, setupFor({ id: o.e.id, custom: { ...o.spec.defaults, ...o.e.c }, up: {}, tune: { ...o.tune, ride: o.e.low ?? 0 } })), n = { ...o, q, car: c, hop: o.e.hop || 0, p: null, r: null, vis: null, k: 0 }; if (q.table) lay(c, q.x, q.y, q.z, this.turn); else { lay(c, q.x, q.y, q.z, q.yaw, citySlope(q.z)); for (let i = 0; i < 60; i++) c.step(1 / 120, HOLD, this.w, {}); c.v.fill(0); c.w.fill(0); c.speed = 0; }
    for (const [i, w] of c.wheels.entries()) { const K = c.k.wheel[i], a = K.R - c.k.h - c.k.ride; w.on = true; w.w = 0; if (q.table) { w.x = K.x0; w.cx = c.p[0] + c.l[0] * K.x + c.f[0] * K.z; w.cz = c.p[2] + c.l[2] * K.x + c.f[2] * K.z; w.cy = q.y; } else w.cy = c.p[1] + c.l[1] * K.x + c.u[1] * (a - K.R) + c.f[1] * K.z; } if (c.k.bike) { n.lean = .15; }
    n.p = [...c.p]; n.r = [...c.q]; Object.assign(q.box, { hx: D.width / 2, hz: D.length / 2, h: D.height + .4, y: q.y - .3, r: Math.max(q.box.r, hypot2(D.width / 2, D.length / 2)) }); this.cars.push(n); return n;
  }
  /** Somebody's own car goes up on the turntable, or the car of the night comes back. */
  crown() { const i = this.cars.findIndex(c => c.q.table); if (i >= 0) { this.gone = this.cars.splice(i, 1)[0]; this.cars.push(this._park(this.gone.q)); this.cars.pop(); } }
  /** Hydraulics: the front goes up on the beat, now and then everything does. */
  _dance() {
    const B = this.disc.beat; for (const n of this.cars) if (n.hop) { const c = n.car, wb = c.k.wb, bar = Math.floor(B / 4), k = B - Math.floor(B), idle = hash2(n.i, Math.floor(bar / 4)) < .34, up = idle ? 0 : Math.sin(Math.min(1, k * 1.25) * Math.PI) * (.13 + .15 * hash2(bar, n.i)), back = !idle && bar % 4 === 3 ? up * .8 : 0, th = (up - back) / wb, lift = back + th * (wb / 2 + c.k.cgz); c.q.splice(0, 4, ...n.r); turnBy(c.q, Math.sin(-th / 2), 0, 0, Math.cos(th / 2)); c.axes(); for (let a = 0; a < 3; a++) c.p[a] = n.p[a] + c.u[a] * lift; for (let i = 0; i < 4; i++) c.wheels[i].x = c.k.wheel[i].x0 - Math.min(.10, i < 2 ? up : back); /* the wheels hang down as far as they can */ }
  }
  _table() { const n = this.cars.find(c => c.q.table); if (!n) return; const q = n.q, c = n.car, B = q.box; lay(c, q.x, q.y, q.z, this.turn); if (n.lean) for (const w of c.wheels) w.cy = q.y; for (const [i, w] of c.wheels.entries()) { const K = c.k.wheel[i]; w.cx = c.p[0] + c.l[0] * K.x + c.f[0] * K.z; w.cz = c.p[2] + c.l[2] * K.x + c.f[2] * K.z; w.cy = q.y; } B.yaw = this.turn; B.c = Math.cos(this.turn); B.s = Math.sin(this.turn); }
  /** Rubber Bill, round and round. */
  _ring(dt) {
    let r = this.ring; if (!r) { const e = this.line.donut, S = CAR(e.id); r = this.ring = { e, spec: S, car: new Car(S, setupFor({ id: S.id, custom: { ...S.defaults, ...e.c }, up: {}, tune: { ride: e.low } })), box: { hx: S.dims.width / 2, hz: S.dims.length / 2, h: S.dims.height, vx: 0, vz: 0, r: hypot2(S.dims.width, S.dims.length) / 2 }, vis: null, id: 'ring', kind: 'show', ctl: { ...HOLD }, k: 0 }; }
    const R = this.M.ring, o = donut(this.ringT, R, this.round), c = r.car, sl = citySlope(o.z), y = this.w.ground(o.x, o.z, 1e9, this._g ||= {}).y, vx = -Math.cos(o.a) * o.v, vz = Math.sin(o.a) * o.v, S = o.k; lay(c, o.x, y, o.z, o.yaw, sl, .055 * S * Math.sin(this.ringT * 2.3 + 1) * .4 - .045 * S); c.v[0] = vx; c.v[2] = vz; c.v[1] = vz * sl; c.speed = o.v; c.w[1] = -1.18 * S; c.steer = -.62 * S + .1 * Math.sin(this.ringT * 3.1) * S; c.throttle = S ? .55 + .4 * Math.sin(this.ringT * 2.7) ** 2 : 0; c.brake = 0; c.hand = S ? 0 : 1; const E = r.spec.engine; c.rpm += ((S ? lerp(.55, .96, .5 + .5 * Math.sin(this.ringT * 1.9)) * E.redline : E.idle) - c.rpm) * Math.min(1, dt * 5); c.gear = 2; c.limiter = c.rpm > E.redline * .94;
    for (const [i, w] of c.wheels.entries()) { const K = c.k.wheel[i], spin = i < 2 ? o.v * .62 / K.R : S * 58; w.w = spin; w.a += spin * dt; w.on = true; w.surf = SURF.asphalt; w.x = K.x0; w.cx = c.p[0] + c.l[0] * K.x + c.f[0] * K.z; w.cz = c.p[2] + c.l[2] * K.x + c.f[2] * K.z; w.cy = y + (w.cz - o.z) * sl; w.slip = i < 2 ? .7 : S * 2.2; w.slipX = i < 2 ? 0 : S * 15; w.slipY = i < 2 ? S * 1.5 : S * 8; } c.slipMax = S * 2.2;
    const B = r.box, yaw = o.yaw; B.x = o.x; B.z = o.z; B.y = y; B.yaw = yaw; B.c = Math.cos(yaw); B.s = Math.sin(yaw); B.vx = vx; B.vz = vz;
  }
  /** Solid things that move: the car in the ring. For World.movers, set anew every frame. */
  get mover() { return this.on && this.ring ? this.ring.box : null; }

  // ---- looking at a car and showing one's own
  /** The show car somebody at x, y, z stands in front of, within d metres of its bodywork. */
  at(x, z, d = 1.9) { let best = null, b = d; for (const n of this.cars) { const q = n.q.box, dx = x - q.x, dz = z - q.z, a = Math.max(0, Math.abs(dx * q.c - dz * q.s) - q.hx), c = Math.max(0, Math.abs(dx * q.s + dz * q.c) - q.hz), r = hypot2(a, c) - (n.q.table ? 2.6 : 0); if (r < b) { b = r; best = n; } } return best; }
  /** Where a car on the list stands tonight: { rank, of, total }. */
  rank(i) { const L = this.list(), k = L.findIndex(b => b.i === i); return { rank: k + 1, of: L.length, total: L[k]?.total ?? 0, q: L[k]?.q }; }
  /** Everybody who has had points tonight, players included, best first. */
  list() { return [...this.board, ...this.shown].sort((a, b) => b.total - a.total); }
  /** One look of one car counts once a night. */
  static key(o) { const c = o.custom || {}; return [o.id, c.paint, c.finish, c.paint2, c.livery, c.livColor, c.rim, c.rimColor, c.caliper, c.tyre, c.spoiler, c.kit, c.hood, c.tint, ...KEYS.map(k => c[k]), c.trailer, o.tune?.ride || 0].join('|'); }
  /** who: 'Player 1'. o: their car, state: see rate(). over(v) hears the result. */
  begin(bay, who, o, state, over) {
    const key = Show.key(o), again = !!this.d.seen[key], v = new Vote(o, { ...state, fresh: !again, fit: this.fits(o) }, this.board); v.who = who; v.bay = bay; v.key = key; v.again = again; v.over = v => { v.done = true; this._count(v); over?.(v); }; this.votes[bay] = v; this.last[bay] = null; return v;
  }
  _count(v) {
    const mine = this.shown.findIndex(s => s.key === v.key); if (mine >= 0) this.shown.splice(mine, 1); v.rank = 1 + this.list().filter(b => b.total > v.q.total).length; const e = { key: v.key, i: -1, who: v.who, total: v.q.total, q: v.q, e: { id: v.o.id, own: v.who, name: CAR(v.o.id).name } }; this.shown.push(e); v.of = this.board.length + this.shown.length; v.pay = v.again || v.q.total < 1 ? 0 : pay(v.rank); this.d.seen[v.key] = v.rank; this.d.best = Math.max(this.d.best || 0, v.q.total);
    v.first = v.rank === 1; if (v.first) { this.d.won = (this.d.won || 0) + (v.again ? 0 : 1); this.d.top = { n: this.d.n, who: v.who, id: v.o.id, name: v.o.custom.plate || CAR(v.o.id).name, custom: { ...v.o.custom }, tune: { ...v.o.tune } }; }
  }
  /** Drove off before everybody had made up their mind. */
  cancel(bay) { this.votes[bay] = null; }
}
