// Earning money with the phone: rides (Hop In) and deliveries (Hot Bag). What is offered, how a job goes on from step to step, how happy the passenger is,
// how warm the food, and what it pays in the end. No DOM, no three.js: src/ui/jobs.js has the people and the bags, src/ui/phone.js the screens.
import { PAY, RANKS, RIDERS, REACT, WISHES, BYE, GOING, NOTES, THANKS, GOODS, NAMES, INITIALS } from '../data/jobs.js';
import { BRANDS } from '../data/shops.js';
import { anybody } from './look.js';
import { clamp, smooth, hypot2 } from '../core/math.js';

export const STOP = 10, STILL = 1.1, SLOTS = 3, KEEP = 14; // how near a car has to stop, in metres, and how slow; how many offers there are at a time; how many finished jobs are remembered
const pick = (a, R) => a[Math.min(a.length - 1, R() * a.length | 0)], round = n => Math.round(n / 10) * 10, weigh = (L, w, R) => { let r = R() * L.reduce((s, o) => s + w(o), 0); for (const o of L) if ((r -= w(o)) <= 0) return o; return L.at(-1); };
const clean = o => ({ n: o?.n | 0, row: o?.row | 0, best: o?.best | 0, cr: o?.cr | 0, stars: Array.isArray(o?.stars) ? o.stars.filter(s => s >= 1 && s <= 5).slice(-20) : [] });
/** What a player has done so far, whatever was saved. */
export const record = o => ({ ride: clean(o?.ride), food: clean(o?.food), log: Array.isArray(o?.log) ? o.log.filter(l => l && typeof l.who === 'string' && Number.isFinite(l.cr)).slice(-KEEP) : [] });
export const rankOf = r => { let k = 0; while (k < RANKS.length - 1 && r.n >= RANKS[k + 1]) k++; return k; };
/** Average of the last twenty, as the app shows it: new drivers start with five stars. */
export const rating = r => r.stars.length ? r.stars.reduce((a, s) => a + s, 0) / r.stars.length : 5;
/** How much more everything pays just now, and why: [factor, word]. */
export function busy(sky) { const B = PAY.busy, L = [[1, '']]; if (sky.hour >= 21.5 || sky.hour < 5) L.push([B.night, 'Night rate']); if (sky.storm > .4) L.push([B.storm, 'Storm rate']); else if (sky.white > .35) L.push([B.white, 'Snow rate']); else if (sky.rain > .25) L.push([B.wet, 'Rain rate']); return L.reduce((a, b) => b[0] > a[0] ? b : a); }

let serial = 0;
/** What comes in on one player's phone. */
export class Desk {
  /** A: the addresses. rec: what this player has done so far, from record(). */
  constructor(A, rec, R = Math.random) { this.A = A; this.rec = rec; this.R = R; this.on = { ride: false, food: false }; this.offers = { ride: [], food: [] }; this.wait = { ride: 1.2, food: 1.2 }; this.job = null; this.last = null; /* the bill of the last job */ this.used = []; /* whom one has just met, and where */ }
  rank(app) { return rankOf(this.rec[app]); }
  /** Go on or off duty. */
  duty(app, on) { this.on[app] = on; if (!on) this.offers[app].length = 0; else this.wait[app] = Math.min(this.wait[app], .6); }
  /** at: { x, y, z } of the player; sky: { hour, rain, storm, white }; seat: is there a free seat for a passenger. Gives what has just come in, or null. */
  update(dt, at, sky, seat = true) {
    let news = null; for (const app of ['ride', 'food']) { const L = this.offers[app]; for (let i = L.length - 1; i >= 0; i--) if ((L[i].left -= dt) <= 0) L.splice(i, 1); if (!this.on[app] || this.job || (app === 'ride' && !seat)) { if (app === 'ride' && !seat) L.length = 0; continue; } if (L.length < SLOTS && (this.wait[app] -= dt) <= 0) { const o = app === 'ride' ? this.ride(at, sky) : this.food(at, sky); this.wait[app] = o ? L.length ? 5 + this.R() * 9 : 1.6 : 2; if (o) { L.push(o); news = o; } } } return news;
  }
  _new(id) { this.used.push(id); if (this.used.length > 9) this.used.shift(); }
  _pay(app, len, more, sky) { const P = PAY[app], [k, why] = busy(sky); return { cr: round((P.cr + P.km * len / 1000 + P.walk) * more * (1 + PAY.up * this.rank(app)) * k), rate: k > 1 ? why : '' }; }
  /** Somebody wants to go somewhere. */
  ride(at, sky) {
    const { A, R } = this, rank = this.rank('ride'), night = sky.hour >= 21.5 || sky.hour < 5, near = [420, 700, 1200, 2600, 6000]; let from = null; for (const r of near) { const L = A.around(at.x, at.z, 45, r).filter(a => !this.used.includes(a.id)); if (L.length > 3) { from = weigh(L, a => (a.kind === 'home' || a.kind === 'flat' ? 1 : a.kind === 'shop' ? 6 : 9) / (1 + hypot2(a.x - at.x, a.z - at.z) / 500), R); break; } } if (!from) return null;
    const most = [1700, 2600, 3600, 5200, 7000][rank], least = rank > 1 ? 900 : 550; let to = null, len = 0; for (let k = 0; k < 9 && !to; k++) { const L = A.around(from.x, from.z, least * .7, most * .8).filter(a => a !== from && !this.used.includes(a.id)), t = L.length && weigh(L, a => a.kind === 'home' || a.kind === 'flat' ? 1 : a.kind === 'shop' ? 5 : 11, R); if (!t) break; len = A.far(from.stop, t.stop); if (len > least && len < most * 1.25) to = t; } if (!to) return null;
    const K = Object.keys(RIDERS).filter(k => (RIDERS[k].from || 0) <= rank && (!RIDERS[k].late || night)), type = weigh(K, k => RIDERS[k].w * (RIDERS[k].late ? 3 : 1), R), T = RIDERS[type], look = anybody(R), name = `${pick(NAMES[look.sex], R)} ${pick([...INITIALS], R)}.`; this._new(from.id); this._new(to.id);
    return { id: ++serial, app: 'ride', name, first: name.split(' ')[0], look, type, tag: T.tag, stars: Math.round((4.2 + R() * .8) * 10) / 10, from, to, len, away: A.far(at, from.stop), due: Math.round(len / 15.5 + 14), ...this._pay('ride', len, T.more, sky), left: 34 + R() * 26, seed: 1 + (R() * 1e6 | 0) };
  }
  /** Somebody is hungry. S: only from this shop. */
  food(at, sky, S = null) {
    const { A, R } = this, rank = this.rank('food'), shops = A.list.filter(a => a.S && (!S || a.S === S) && (S || !this.used.includes(a.id))).map(a => ({ a, d: hypot2(a.x - at.x, a.z - at.z) })).sort((p, q) => p.d - q.d).slice(0, 7); if (!shops.length) return null; const from = weigh(shops, q => 1 / (180 + q.d), R).a, B = from.S.B, most = [1300, 2000, 2800, 3800, 5000][rank];
    let to = null, len = 0; for (let k = 0; k < 9 && !to; k++) { const L = A.around(from.x, from.z, 90, most * .8, A.homes).filter(a => !this.used.includes(a.id)), t = L.length && pick(L, R); if (!t) break; len = A.far(from.stop, t.stop); if (len > 160 && len < most * 1.3) to = t; } if (!to) return null;
    const look = anybody(R), name = `${pick(NAMES[look.sex], R)} ${pick([...INITIALS], R)}.`, M = [...B.menu], n = 1 + (R() * 2.6 | 0), items = []; for (let k = 0; k < n; k++) { const [[t, p]] = M.splice(R() * M.length | 0, 1); items.push([R() < .28 ? 2 : 1, t, p]); } const step = R() < .3; this._new(from.id); this._new(to.id);
    return { id: ++serial, app: 'food', name, first: name.split(' ')[0], look, from, to, shop: from.S, items, sum: items.reduce((s, [n, , p]) => s + n * p, 0), goods: B.store ? 'dry' : from.S.b === 'cold' ? 'cold' : 'warm', step, note: pick(NOTES[step ? 'step' : 'door'], R), len, away: A.far(at, from.stop), due: Math.round(len / 14 + 52), ...this._pay('food', len, 1, sky), left: 40 + R() * 30, seed: 1 + (R() * 1e6 | 0) };
  }
  /** Take one of them. */
  accept(o) { if (this.job || !o) return null; this.offers.ride.length = this.offers.food.length = 0; this.job = o.app === 'ride' ? new Ride(o, this.R) : new Drop(o, this.R); this.last = null; return this.job; }
  decline(o) { const L = this.offers[o.app], i = L.indexOf(o); if (i >= 0) L.splice(i, 1); this.wait[o.app] = Math.min(this.wait[o.app], 2); }
  /** Give it up: nothing is paid, and the row of good ones ends. */
  drop(why = '') { const j = this.job; if (!j) return null; this.job = null; this.rec[j.o.app].row = 0; this.wait.ride = this.wait.food = 3; return { ...j.o, why }; }
  /** It is done: the bill, [what for, cr] line by line. */
  finish() {
    const j = this.job; if (!j) return null; const o = j.o, r = this.rec[o.app], stars = j.stars(), row = stars >= 4 ? r.row : 0, was = rankOf(r), L = [[o.app === 'ride' ? 'Fare' : 'Delivery', o.cr]], q = round(o.cr * PAY.quick * j.early()), tip = round(o.cr * PAY.tip[stars]); if (o.rate) L[0][0] += `, ${o.rate.toLowerCase()}`; if (q) L.push(['On time', q]); if (tip) L.push(['Tip', tip]); if (row) L.push([`${row + 1} good ones in a row`, round(o.cr * PAY.row * Math.min(PAY.rows, row))]);
    const cr = L.reduce((s, l) => s + l[1], 0); r.n++; r.row = stars >= 4 ? r.row + 1 : 0; r.best = Math.max(r.best, r.row); r.cr += cr; r.stars.push(stars); if (r.stars.length > 20) r.stars.shift(); this.rec.log.push({ app: o.app, who: o.name, to: o.to.name, cr, stars }); if (this.rec.log.length > KEEP) this.rec.log.shift(); this.job = null; this.wait.ride = this.wait.food = 3.5; const now = rankOf(r); return this.last = { app: o.app, name: o.name, first: o.first, to: o.to, look: o.look, stars, lines: L, cr, word: j.bye(stars), rank: now > was ? now : 0, row: r.row };
  }
}

/** Things that happen on the road, from what the vehicle does. Shared by both kinds of job: feel() gives a list of [what, how much]. */
class Bumps {
  constructor() { this.b = this.l = this.air = 0; this.cool = {}; }
  /** s: { v, af, al (accelerations ahead and to the side, m/s²), hits: [speeds], air: seconds it has just been in the air, dirt, drift: is it sliding } */
  feel(dt, s) {
    const out = [], c = this.cool, once = (k, n, t) => { if ((c[k] || 0) > 0) return; c[k] = t; out.push([k, n]); }; for (const k in c) c[k] -= dt; for (const v of s.hits || []) if (v > 1.3) out.push([v > 4.2 ? 'crash' : 'bump', Math.min(v, 11)]); if (s.air > .55) once('air', s.air, 1.5);
    this.b = s.af < -8.2 ? this.b + dt : 0; if (this.b > .28) once('brake', 1, 3); this.l = Math.abs(s.al) > 8.4 ? this.l + dt : 0; if (this.l > .4) once('bend', 1, 3); return out;
  }
}

class Job {
  constructor(o, R) { this.o = o; this.R = R; this.stage = 'fetch'; this.t = 0; /* since it was taken */ this.t1 = 0; /* since somebody is aboard */ this.feelers = new Bumps(); this.words = []; this.quiet = 0; this.used = {}; this.patience = Math.max(75, o.away / 9 + 70); }
  /** Something to say. n: how important; a joke waits, a scream does not. */
  say(t, n = 1) { if (!t || (this.quiet > 0 && n < 2)) return; this.words.push(t); this.quiet = 4.5 + t.length * .045; }
  line(L) { const k = L.join(), u = this.used[k] ||= []; if (u.length >= L.length) u.length = 0; const i = [...L.keys()].filter(i => !u.includes(i)); const q = pick(i, this.R); u.push(q); return L[q]; }
  /** 1 as long as they are on time, 0 when it took half as long again. */
  early() { return clamp(1 - (this.t1 - this.o.due) / (this.o.due * .5), 0, 1); }
  /** Seconds left to be on time. */
  get left() { return this.o.due - this.t1; }
}
export class Ride extends Job {
  constructor(o, R) { super(o, R); this.T = RIDERS[o.type]; this.joy = .80; this.calm = 0; this.stood = 0; this.next = 13 + R() * 8; this.wish = null; this.wished = 0; this.told = false; this.kind = 'ride'; }
  /** They are in. */
  aboard() { this.stage = 'ride'; this.t1 = 0; this.say(this.line(this.T.hello), 3); }
  /** One moment. s: see Bumps.feel, and { kmh, radio, horn: just now, in: is the driver at the wheel, near: metres to go, side }. */
  update(dt, s) {
    this.t += dt; this.quiet -= dt; if (this.stage === 'fetch') { this.patience -= dt; return this.patience <= 0 ? 'gone' : ''; } if (this.stage !== 'ride') return ''; this.t1 += dt; const L = this.T.like, add = d => { this.joy = clamp(this.joy + d, 0, 1); }; let calm = true;
    for (const [k, n] of this.feelers.feel(dt, s)) { const l = L[k] ?? 1, d = { crash: .035 + .020 * n, bump: .020 + .016 * n, air: .06, brake: .034, bend: .030 }[k] * l; add(-d); if (l > .25) { calm = false; this.say(this.line(REACT[k]), k === 'crash' ? 3 : 2); } else if (l < 0) this.say(this.line(REACT.woohoo), 2); }
    if (s.dirt && s.v > 5) { add(-.012 * L.dirt * dt); if (L.dirt > .3) { calm = false; if (this.quiet < 0 && this.R() < dt * .25) this.say(this.line(REACT.dirt)); } } if (s.drift) { add(-.045 * L.drift * dt); if (L.drift < 0 && this.R() < dt * .5) this.say(this.line(REACT.woohoo)); else if (L.drift > .5) calm = false; }
    if (this.T.fast && s.kmh > 115) { add(.010 * this.T.fast * dt); if (this.R() < dt * .05) this.say(this.line(REACT.fast)); } else if (L.bend > 1.4 && s.kmh > 125) add(-.010 * dt);
    this.stood = s.in && s.v > 1 ? 0 : this.stood + dt; if (this.stood > (s.in ? 16 : 7)) { add(-.006 * dt * (s.in ? 1 : 2)); calm = false; if (this.quiet < 0 && this.R() < dt * .12) this.say(this.line(s.in ? REACT.stop : REACT.out)); } if (this.t1 > this.o.due * 1.1) { add(-.0035 * this.T.time * dt); if (!this.told) { this.told = true; this.say(this.line(REACT.late)); } }
    this.calm = calm ? this.calm + dt : 0; if (calm && s.v > 3) add(.0058 * dt); if (this.calm > 38) { this.calm = 0; this.say(this.line(REACT.smooth)); }
    // what they ask for
    const w = this.wish; if (w) { w.t += dt; const done = w.kind === 'horn' ? s.horn : w.kind === 'radio' ? s.radio : w.kind === 'hush' ? !s.radio : s.kmh < 62 && (w.n = (w.n || 0) + dt) > 5; if (done) { add(.09); this.wish = null; this.wished++; this.say(w.kind === 'slow' ? this.line(REACT.hush) : this.line(REACT[w.kind]), 3); } else if (w.t > w.ok) { add(-.03); this.wish = null; } } else if (this.wished < 1 && this.t1 > 16 && s.near > 260 && s.v > 4 && this.quiet < 0 && this.R() < dt * .045) { const L = WISHES.filter(q => q.kind === 'horn' || (q.kind === 'radio' && !s.radio) || (q.kind === 'hush' && s.radio && this.o.type === 'night') || (q.kind === 'slow' && s.kmh > 90 && this.T.like.bend > 1.4)), q = L.length && pick(L, this.R); if (q) { this.wish = { ...q, t: 0 }; this.wished = .5; this.say(q.say, 3); } }
    // and what they talk about
    if ((this.next -= dt) <= 0 && this.quiet < 0 && s.near > 180) { const G = GOING[this.o.to.id] || GOING[this.o.to.kind]; this.next = (this.o.type === 'talk' ? 9 : this.o.type === 'night' ? 30 : 17) + this.R() * 9; this.say(!this.said && G ? this.line(G) : this.line(this.T.chat)); this.said = true; } if (!this.close && s.near < 130 && this.t1 > 6) { this.close = true; this.say(this.line(REACT.near).replace('{side}', s.side > 0 ? 'left' : 'right'), 2); } return '';
  }
  stars() { const j = this.joy; return j >= .86 ? 5 : j >= .68 ? 4 : j >= .48 ? 3 : j >= .28 ? 2 : 1; }
  bye(n) { return this.line(BYE[n]); }
}
export class Drop extends Job {
  constructor(o, R) { super(o, R); this.warm = 1; this.neat = 1; this.kind = 'food'; this.patience = Infinity; }
  /** The bag is in somebody's hands. */
  aboard() { this.stage = 'carry'; this.t1 = 0; }
  update(dt, s) {
    this.t += dt; if (this.stage !== 'carry') return ''; this.t1 += dt; if (this.o.goods !== 'dry') this.warm = Math.max(0, this.warm - dt / (this.o.due * 2.6)); for (const [k, n] of this.feelers.feel(dt, s)) this.neat = clamp(this.neat - { crash: .05 + .022 * n, bump: .020 + .016 * n, air: .055, brake: .018, bend: .016 }[k], 0, 1); return '';
  }
  /** How good it still is, from 0 to 1. */
  get good() { const w = smooth(.10, .55, this.warm); return this.o.goods === 'dry' ? this.neat : .5 * w + .5 * this.neat; }
  stars() { const q = this.good - .5 * clamp((this.t1 / this.o.due - 1.15) * .6, 0, .6); return q >= .86 ? 5 : q >= .68 ? 4 : q >= .45 ? 3 : q >= .22 ? 2 : 1; }
  bye(n) { return n < 3 && this.o.goods !== 'dry' && this.warm < .12 ? GOODS[this.o.goods].gone + '.' : this.line(THANKS[n]); }
}
/** Is a car at rest where somebody waits? */
export const arrived = (c, stop, v) => hypot2(c[0] - stop.x, c[2] - stop.z) < STOP && Math.abs(c[1] - stop.y) < 5 && v < STILL;
export { BRANDS };
