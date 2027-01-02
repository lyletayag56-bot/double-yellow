// Player progress: credits, stripes, cars, paint, upgrades, results. Saved in this browser.
import { CARS, CAR_BY_ID } from '../data/cars.js';
import { clean } from './look.js';
const KEY = 'double-yellow-save-1';
/** Every car is yours from the start. Set to false to bring back buying and finding them. */
export const ALL_CARS = true;
/** Nothing costs anything, unless somebody switches that off in the wallet on the phone. What is earned is counted all the same. */
export const FREE_SPENDING = true;
export const CLASSES = [['D', 0], ['C', 300], ['B', 500], ['A', 600], ['S', 800], ['X', 900]];
export const classOf = r => { let c = 'D'; for (const [k, v] of CLASSES) if (r >= v) c = k; return c; };
export const UPGRADES = {
  engine: { name: 'Engine', lv: [[1.10, 14, .10], [1.22, 30, .22], [1.36, 48, .42]], unit: 'power', set: (t, v) => t.power = (t.power || 1) * v },
  tyres: { name: 'Tyres', lv: [[1.05, 14, .08], [1.10, 28, .18], [1.16, 44, .34]], unit: 'grip', set: (t, v) => t.grip = (t.grip || 1) * v },
  weight: { name: 'Weight', lv: [[.95, 10, .09], [.90, 20, .20], [.84, 32, .38]], unit: 'mass', set: (t, v) => t.mass = (t.mass || 1) * v },
  brakes: { name: 'Brakes', lv: [[1.12, 5, .05], [1.25, 9, .12]], unit: 'stopping', set: (t, v) => t.brakes = (t.brakes || 1) * v },
  gearbox: { name: 'Gearbox', lv: [[.70, 5, .06], [.40, 9, .14]], unit: 'shift time', set: (t, v) => t.shift = (t.shift || 1) * v },
  aero: { name: 'Aero', lv: [[.35, 7, .07], [.80, 13, .16]], unit: 'downforce', set: (t, v) => { t.downF = (t.downF || 0) + v * .42; t.downR = (t.downR || 0) + v * .55; } },
};
export const SPOILER_AERO = { gt: .5, duck: .12, lip: .06 };
const DEF = () => ({ v: 1, cr: 25000, stripes: 0, cars: [], cur: 0, events: {}, spots: {}, cones: [], lost: [], missions: {}, km: 0, flow: 0, pos: null, foot: null, looks: [null, null], jobs: null, sky: null, started: false, set: { free: FREE_SPENDING, quality: 'auto', difficulty: 1, line: 1, units: 'kmh', abs: true, tcs: true, esc: true, auto: true, steer: 1, split: 'v', vol: { master: .8, engine: .8, sfx: .8, music: .55, ambience: .7, ui: .7 }, station: 'lantern', fm: { cc: null, kind: '', kept: [], last: null }, traffic: 1, people: 1, shake: true, dust: 1, raceTime: 'plan', raceSky: 'plan', flashes: !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches } });
export class Profile {
  constructor() { this.d = DEF(); this.ok = true; try { const s = localStorage.getItem(KEY); if (s) { const o = JSON.parse(s), b = DEF(), S = o.set || {}; this.d = { ...b, ...o, set: { ...b.set, ...S, vol: { ...b.set.vol, ...S.vol }, fm: { ...b.set.fm, ...S.fm } } }; if (typeof S.station === 'number') this.set.station = ['lantern', 'lowtide', 'gravel'][S.station] || ''; /* saves from before stations had names */ } } catch { this.ok = false; } this.unlock(); }
  unlock() { if (!ALL_CARS) return; const had = this.car?.id; for (const s of CARS) if (!this.own(s.id)) this.d.cars.push({ id: s.id, custom: { ...s.defaults }, up: {}, tune: {}, km: 0 }); this.d.cur = Math.max(0, this.d.cars.findIndex(c => c.id === (had || 'kaido'))); }
  save() { clearTimeout(this._t); this._t = setTimeout(() => this.flush(), 400); }
  flush() { try { localStorage.setItem(KEY, JSON.stringify(this.d)); this.ok = true; } catch { this.ok = false; } }
  reset() { const s = this.d.set; this.d = DEF(); this._look = []; this.d.set = s; this.unlock(); this.flush(); }
  /** How the character of player i looks (src/game/look.js). A new object every time something changes. */
  look(i) { return (this._look ||= [])[i] ||= clean((this.d.looks ||= [null, null])[i], i); }
  setLook(i, o) { const c = (this._look ||= [])[i] = clean(o, i); (this.d.looks ||= [null, null])[i] = c; this.save(); return c; }
  get set() { return this.d.set; } get car() { return this.d.cars[this.d.cur]; }
  own(id) { return this.d.cars.find(c => c.id === id); }
  addCar(id, custom) { if (this.own(id)) return this.own(id); const s = CAR_BY_ID[id] || CARS.find(c => c.id === id), c = { id, custom: { ...s.defaults, ...custom }, up: {}, tune: {}, km: 0 }; this.d.cars.push(c); this.save(); return c; }
  buy(id) { const s = CARS.find(c => c.id === id); if (this.own(id) || !this.spend(s.price)) return false; this.addCar(id); return true; }
  get purse() { return this.set.free ? Infinity : this.d.cr; }
  spend(n) { if (this.purse < n) return false; if (!this.set.free) { this.d.cr -= n; this.save(); } return true; }
  pay(n) { this.d.cr += Math.round(n); this.save(); }
  record(kind, id, stripes, best) { const t = this.d[kind], o = t[id] || { s: 0 }, gain = Math.max(0, stripes - o.s); o.s = Math.max(o.s, stripes); if (best !== undefined && (o.b === undefined || (kind === 'spots' ? best > o.b : best < o.b))) o.b = best; t[id] = o; this.d.stripes += gain; this.save(); return gain; }
}
/** Physics setup for an owned (or loaned) car. */
export function setupFor(o) { const t = {}, u = o.up || {}, n = o.tune || {}, spec = CARS.find(c => c.id === o.id); for (const k in u) if (u[k]) UPGRADES[k].set(t, UPGRADES[k].lv[u[k] - 1][0]); const a = SPOILER_AERO[o.custom?.spoiler]; if (a && o.custom.spoiler !== spec.defaults.spoiler) { t.downR = (t.downR || 0) + a * .5; t.drag = (t.drag || 1) * (1 + a * .06); } if (o.custom?.kit && o.custom.kit !== 'stock') t.downF = (t.downF || 0) + (o.custom.kit === 'race' ? .22 : .10); if (o.custom?.tyre) t.tyre = o.custom.tyre; t.final = 1 + (n.final || 0) * .15; t.stiff = 1 + (n.stiff || 0) * .45; t.brakeBias = (n.bias || 0) * .10; t.awdBias = (n.awd || 0) * .25; t.arbF = 1 - (n.balance || 0) * .5; t.arbR = 1 + (n.balance || 0) * .5; t.lock = n.lock ? 37 + n.lock * 16 : undefined; t.ride = (n.ride || 0) * .05; t.lsd = 1 + (n.diff || 0) * .8; return t; }
export function ratingOf(o) { const s = CARS.find(c => c.id === o.id); let r = s.rating; for (const k in o.up || {}) if (o.up[k]) r += UPGRADES[k].lv[o.up[k] - 1][1] * (s.rating > 850 ? .45 : s.rating > 600 ? .75 : 1.15); return Math.min(999, Math.round(r)); }
export const upgradeCost = (o, k, lv) => { const s = CARS.find(c => c.id === o.id); return Math.round((1800 + s.price * UPGRADES[k].lv[lv - 1][2] * .55) / 100) * 100; };
