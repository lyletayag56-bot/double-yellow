// Time of day and weather: what the clock says, what the sky is doing, and what that leaves on the ground.
// Pure logic: no DOM, no three.js. The picture, the tyres, the rivals, the people and the sound all read it from here.
import { clamp, lerp, smooth } from '../core/math.js';

/** What each kind of weather is made of. rain, snow, fog, storm: how much is in the air; white: snow lying on the ground. */
const K = (name, o) => ({ name, cover: .3, cirrus: .42, rain: 0, snow: 0, fog: 0, storm: 0, wind: 1, white: 0, ...o });
export const KINDS = {
  clear: K('Clear', {}),
  cloudy: K('Cloudy', { cover: .58, cirrus: .5 }),
  overcast: K('Overcast', { cover: .90, cirrus: .3, wind: 1.3 }),
  rain: K('Rain', { cover: .95, cirrus: 0, rain: .8, wind: 1.9 }),
  storm: K('Thunderstorm', { cover: 1, cirrus: 0, rain: 1, storm: 1, wind: 3 }),
  fog: K('Fog', { cover: .46, cirrus: .3, fog: 1, wind: .45 }),
  snow: K('Snowfall', { cover: .93, cirrus: 0, snow: 1, white: 1, wind: .8 }),
  winter: K('Fresh snow', { cover: .34, cirrus: .5, white: 1, wind: .7 }),
};
/** How fast the clock runs, in hours of the island's day for every real second. */
export const CLOCK = [{ name: 'Stopped', rate: 0, day: 'It stays the time you choose' }, { name: 'Slow', rate: 1 / 300, day: 'A day lasts two hours' }, { name: 'Normal', rate: 1 / 78, day: 'A day lasts half an hour' }, { name: 'Fast', rate: 1 / 15, day: 'A day lasts six minutes' }];
/** Sunrise, the sun at its highest, sunset: where the island lies, they hardly change. */
export const SUN = { up: 6.09, top: 13, down: 19.91 };
/** Times worth jumping to. */
export const TIMES = [{ id: 'dawn', name: 'Sunrise', hour: 6.35 }, { id: 'noon', name: 'Midday', hour: 13 }, { id: 'dusk', name: 'Sunset', hour: 19.4 }, { id: 'night', name: 'Night', hour: 23 }];
export const wrap = h => (h % 24 + 24) % 24;
export const partOf = h => [[5, 'Night'], [5.9, 'Dawn'], [7, 'Sunrise'], [11, 'Morning'], [14.5, 'Midday'], [18, 'Afternoon'], [19.2, 'Evening'], [20.2, 'Sunset'], [21, 'Dusk'], [25, 'Night']].find(p => h < p[0])[1];
export const clockText = h => { const m = Math.floor(wrap(h) * 60 + 1e-6); return `${String(m / 60 | 0).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };

const AIR = ['cover', 'cirrus', 'fog', 'storm', 'wind'], SPAN = { cover: 1, cirrus: 1, fog: 1, storm: 1, wind: 2.5 };
const HAND = 2.6, SLOW = 45; // seconds for a full swing when somebody picks it, and when it comes by itself

export class Weather {
  /** saved: what save() gave back last time */
  constructor(saved, rnd = Math.random) { this.rnd = rnd; this.hour = 15.5; this.kind = 'cloudy'; this.auto = true; this.speed = 2; this.air = {}; this.to = {}; this.strikes = []; this.rolls = []; this.bolt = 3; this.flash = 0; this.count = 0; this.load(saved); }
  load(s) { if (s && typeof s === 'object') { if (Number.isFinite(s.hour)) this.hour = wrap(s.hour); if (KINDS[s.kind]) this.kind = s.kind; this.auto = s.auto !== false; if (CLOCK[s.speed]) this.speed = s.speed; } this.next = 90; this.aim(this.kind); this.settle(); return this; }
  save() { return { hour: Math.round(this.hour * 1000) / 1000, kind: this.kind, auto: this.auto, speed: this.speed }; }
  get cover() { return this.air.cover; } get rain() { return this.air.rain; } get snow() { return this.air.snow; } get fog() { return this.air.fog; } get storm() { return this.air.storm; } get wind() { return this.air.wind; } get cirrus() { return this.air.cirrus; }
  /** Set course for a kind of weather. over: values that differ from the usual ones. */
  aim(kind, over) { this.kind = kind; Object.assign(this.to, KINDS[kind], over); delete this.to.name; }
  /** Arrive there at once, ground and all. */
  settle() { Object.assign(this.air, this.to); delete this.air.white; this.wet = this._wetTo(); this.white = this.to.white; this.quick = 0; this.glide = null; }
  _wetTo() { return Math.max(this.air.rain, .35 * this.to.white); }
  /** Somebody chose the weather: it comes quickly and stays. 'auto' hands it back to the island. */
  pick(kind) { if (kind === 'auto') { this.auto = true; this.next = 20 + this.rnd() * 40; if (KINDS[this.kind].white) { this.aim('cloudy'); this.quick = 0; } } else { this.auto = false; this.aim(kind); this.quick = 6; } }
  /** Run the clock to another time, the short way round. */
  go(hour) { let d = wrap(hour) - this.hour; if (d > 12) d -= 24; if (d < -12) d += 24; this.glide = { from: this.hour, d, t: 0, T: clamp(.45 + Math.abs(d) * .14, .45, 2) }; }
  /** Follow a hand that moves the clock: close behind it, without jumps. */
  seek(hour) { this.glide = { to: wrap(hour) }; }
  /** Where the clock is heading; the time it shows if it is not being moved. */
  get goal() { const G = this.glide; return !G ? this.hour : G.to ?? wrap(G.from + G.d); }
  /** Put the clock somewhere at once. */
  at(hour) { this.glide = null; this.hour = wrap(hour); }
  /** Conditions laid down for a race or a job: there at once, and they stay. */
  fix({ hour = this.hour, kind = this.kind, over, speed = 0, auto = false } = {}) { this.at(hour); this.speed = speed; this.auto = auto; this.next = 60; this.aim(kind, over); this.settle(); this.strikes = []; this.rolls = []; this.flash = 0; this.bolt = 2 + this.rnd() * 3; }
  copy() { const { hour, kind, auto, speed, wet, white, next } = this; return { hour, kind, auto, speed, wet, white, next, air: { ...this.air }, to: { ...this.to } }; }
  put(o) { Object.assign(this, o, { air: { ...o.air }, to: { ...o.to } }); this.quick = 0; this.glide = null; this.strikes = []; this.rolls = []; this.flash = 0; }
  _next() {
    const h = this.hour, odds = { clear: .34, cloudy: .30, overcast: .13, rain: .11, storm: .05, fog: h > 3.5 && h < 8.5 ? .16 : h > 20 ? .04 : .01 }; delete odds[this.kind]; let r = this.rnd() * Object.values(odds).reduce((a, b) => a + b); let k = 'cloudy'; for (const n in odds) { r -= odds[n]; if (r <= 0) { k = n; break; } }
    this.aim(k); this.next = { clear: 210, cloudy: 190, rain: 150, storm: 110, fog: 130 }[k] || 120; this.next *= .8 + this.rnd() * .6;
  }
  /**
   * rate: hours per second for the clock (default: the chosen speed). change: may the weather turn by itself?
   * eyes: [{ x, z, fx, fz }] where the players are and which way they look, so that lightning strikes where it can be seen.
   */
  update(dt, { rate = CLOCK[this.speed].rate, change = true, eyes = [] } = {}) {
    const G = this.glide; if (G?.to !== undefined) { const d = (G.to - this.hour + 36) % 24 - 12; if (Math.abs(d) < .004) { this.hour = G.to; this.glide = null; } else this.hour = wrap(this.hour + d * (1 - Math.exp(-dt * 12))); } else if (G) { G.t += dt; const k = smooth(0, 1, G.t / G.T); this.hour = wrap(G.from + G.d * k); if (G.t >= G.T) this.glide = null; } else this.hour = wrap(this.hour + dt * rate);
    if (this.auto && change && (this.next -= dt) < 0) this._next();
    const A = this.air, T = this.to, hand = this.quick > 0, s = dt / (hand ? HAND : SLOW), step = (a, b, m) => a + clamp(b - a, -m, m); this.quick = Math.max(0, this.quick - dt);
    for (const k of AIR) A[k] = step(A[k], T[k], s * SPAN[k]);
    // nothing falls before the clouds are there, and it stops before they part
    const full = smooth(.62, .86, A.cover), f = dt / (hand ? 1.6 : 14); A.rain = step(A.rain, Math.min(T.rain, full), f); A.snow = step(A.snow, Math.min(T.snow, full), f);
    // the ground soaks up faster than it dries, and snow takes its time both ways
    const w = this._wetTo(); this.wet = step(this.wet, w, dt / (hand ? 2.2 : w > this.wet ? 22 : 130)); this.white = step(this.white, T.white, dt / (hand ? 3.2 : T.white > this.white ? 70 : A.rain > .2 ? 18 : 110));
    this._lightning(dt, eyes);
  }
  /** Lightning now and then while a storm is overhead; its thunder follows at the speed of sound. */
  _lightning(dt, eyes) {
    this.count = 0; if (this.air.storm > .55 && (this.bolt -= dt) < 0) {
      const r = this.rnd, near = r() < .22, d = near ? lerp(420, 900, r()) : lerp(900, 3400, r()), e = eyes[r() * eyes.length | 0] || { x: 0, z: 0, fx: 0, fz: 1 }, look = Math.atan2(e.fx, e.fz), a = r() < .72 ? look + (r() - .5) * 1.5 : r() * 6.283;
      this.bolt = 3.5 + r() * r() * 15; this.count = 1; this.strikes.push({ t: 0, x: e.x + Math.sin(a) * d, z: e.z + Math.cos(a) * d, d, seed: r() * 1e6 | 0, power: lerp(1, .38, smooth(500, 3200, d)), two: r() < .6 ? .11 + r() * .06 : 0 });
      const side = (Math.sin(a) * -e.fz + Math.cos(a) * e.fx); this.rolls.push({ t: d / 340, gain: lerp(1, .26, smooth(350, 3300, d)), rate: lerp(1.08, .74, smooth(350, 3000, d)) * (.95 + r() * .1), pan: clamp(side * .6, -.6, .6) });
    }
    // brightness of the sky at this moment: a sharp start, sometimes a second stroke, never more than that
    let f = 0; for (const s of this.strikes) { s.t += dt; f = Math.max(f, s.power * Math.max(Math.exp(-s.t / .085), s.two && s.t > s.two ? .8 * Math.exp(-(s.t - s.two) / .14) : 0)); } this.flash = f > .004 ? f : 0; this.strikes = this.strikes.filter(s => s.t < .9); for (const o of this.rolls) o.t -= dt;
  }
  /** Thunder that has arrived since the last call. */
  thunder() { const now = this.rolls.filter(o => o.t <= 0); if (now.length) this.rolls = this.rolls.filter(o => o.t > 0); return now; }
  /** One line for menus: "17:24, cloudy". */
  get text() { return `${clockText(this.hour)}, ${KINDS[this.kind].name.toLowerCase()}`; }
}

/** The weather a race or a job was planned for, from its hour, cover and wet. */
export function plan(o) { const wet = o.wet || 0, cover = o.cover ?? .54, kind = o.sky || (wet >= .3 ? 'rain' : cover < .45 ? 'clear' : cover < .76 ? 'cloudy' : 'overcast'), over = o.sky ? {} : { cover, rain: wet }; return { hour: o.hour, kind, over }; }

/** Choices for a race: the way it was planned, the way it is on the island right now, or something picked for it. */
export const RACE_TIMES = ['plan', 'here', ...TIMES.map(t => t.id)], RACE_SKIES = ['plan', 'here', ...Object.keys(KINDS)];
/** o: the event; time, sky: one of the above; now: the island's Weather. Returns what fix() takes. */
export function conditions(o, time = 'plan', sky = 'plan', now) {
  const p = plan(o), t = TIMES.find(q => q.id === time), hour = t ? t.hour : time === 'here' && now ? now.hour : p.hour ?? now?.hour;
  // the clock stands still in a race, unless it was planned to run into the evening or keeps the island's own time
  const speed = t ? 0 : time === 'here' || p.hour === undefined ? now?.speed ?? 0 : o.dusk ? 2 : 0; if (KINDS[sky]) return { hour, speed, kind: sky };
  if (sky === 'here' && now) { const over = { ...now.to }; delete over.name; return { hour, speed, kind: now.kind, over }; } return { hour, speed, kind: p.kind, over: p.over };
}
