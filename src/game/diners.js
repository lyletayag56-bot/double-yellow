// The other guests: whoever sits at a table in a restaurant or under a parasol has something in front of them, and eats it. Near the players only. No DOM, no three.js.
import { FOOD, menuOf } from '../data/food.js';
import { Eater, portions, trayHold, grip } from './eating.js';
import { hypot2, hash2, clamp, lerp, smooth, wrapPi } from '../core/math.js';

const NEAR = 17, GONE = 24, MOST = 14, PAUSE = 2.4; // metres; people; how much slower than a hungry driver they are
/** Dishes that are quickly drawn: a crowd of them has to fit into one picture. Street cafés have coffee and cake. */
const LIGHT = f => f.kind && !['pizza', 'six', 'corn', 'churros', 'nachos', 'loaf', 'ribs', 'taco', 'skewer', 'tub'].includes(f.kind), CAFE = ['idle/Flat white', 'crumb/Flat white', 'crumb/Butter croissant', 'kettle/Victoria sponge', 'crumb/Lemon drizzle cake', 'idle/Iced latte', 'idle/Banana bread', 'kettle/Pot of tea'];
/** Where a dish stands in the world when somebody sits at a table: their seat is s, its table s.t = [x, z, how high, how far from its middle to its edge]; edge: how far from there the dish is. */
export const placeAt = (s, edge = .14) => { const dx = s.t[0] - s.x, dz = s.t[1] - s.z, l = hypot2(dx, dz) || 1, far = s.t[3] - edge; return { x: s.t[0] - dx / l * far, z: s.t[1] - dz / l * far, yaw: Math.atan2(dx, dz) }; };

export class Diners {
  constructor(folk, shops) { this.folk = folk; this.shops = shops; this.on = new Map(); this.t = 0; }
  /** What this guest has ordered. */
  _menu(p, s) { const L = s.shop ? menuOf(this.shops.byId[s.shop].b).filter(k => LIGHT(FOOD[k])) : CAFE, h = hash2(p.seed | 0, 71); return FOOD[L[Math.min(L.length - 1, h * L.length | 0)]]; }
  update(dt, at) {
    this.t -= dt; if (this.t < 0) { this.t = .5; for (const p of this.folk.list) { const s = p.site?.seat; if (this.on.has(p) || this.on.size >= MOST || p.mode !== 'sit' || p.act !== 'sit' || !s?.t || !at.some(a => hypot2(a.x - p.x, a.z - p.z) < NEAR && Math.abs(a.y - p.y) < 3)) continue; const f = this._menu(p, s), E = new Eater(), n = portions(f); E.take(f, Math.floor(hash2(p.seed | 0, 5) * n * .75), true); E.wait = hash2(p.seed | 0, 9) * 5; const q = placeAt(s, f.kind === 'plate' ? .13 : .09), y = this.folk.w.ground(s.t[0], s.t[1], p.y + 1.2, {}).y; this.on.set(p, { p, s, f, E, at: { x: q.x, y: s.ty ?? (s.shop && this.shops.byId[s.shop].kind !== 'hut' ? this.shops.byId[s.shop].y : y) + s.t[2], z: q.z, yaw: q.yaw }, in: (!!s.shop && this.shops.byId[s.shop].kind !== 'hut') || !!this.folk.w.airport?.room(s.x, y + 1, s.z) }); p.hold = ''; } }
    for (const [p, o] of this.on) {
      if (p.mode !== 'sit' || p.site?.seat !== o.s || p.gone || !at.some(a => hypot2(a.x - p.x, a.z - p.z) < GONE)) { this.on.delete(p); p.feed = null; continue; } const E = o.E; if (E.done && !E.busy) { o.full = (o.full || 0) + dt; if (o.full > 14) { o.full = 0; E.take(o.f, 0, true); E.wait = 3; } } E.update(dt, true, PAUSE); const c = Math.cos(p.yaw), s = Math.sin(p.yaw), dx = o.at.x - p.x, dz = o.at.z - p.z; p.feed = E.feed({ x: dx * c - dz * s, y: o.at.y - p.y, z: dx * s + dz * c }); if (p.feed) { p.feed.lean += .12; if (E.done && !E.busy) p.feed.on = 0; }
    }
  }
  /** For src/render/food.js. */
  things(L) { for (const o of this.on.values()) o.E.show(L, o.p, { in: o.in, q: .6, lazy: true, far: 16 }, o.at); }
}

/**
 * Somebody behind a counter makes what was ordered: they turn to the kitchen, come back with it and put it down in front of whoever waits there. The order itself (src/ui/meals.js) counts the
 * seconds; this only shows them. at: where it goes { x, y, z, yaw }, what: 'tray', 'bag' or the one thing they carry.
 */
export class Serve {
  constructor(v, O, what) {
    this.v = v; this.O = O; this.what = what; this.out = false; /* is it in their hands */ this.after = 0; this.gone = false; const A = O.at, n = -Math.sin(A.yaw), c = -Math.cos(A.yaw); this.give = { x: A.x - n * .64, z: A.z - c * .64, yaw: Math.atan2(n, c) };
    this.hold = what === 'tray' ? trayHold(0) : what === 'bag' ? null : { things: [{ L: null, ...grip(what, 0) }], on: 0, nod: .05, lean: 0, mouth: 0, k: 0 }; if (this.hold) Object.assign(this.hold.things[0], { seat: true, k: 0, rest: what === 'tray' ? [0, 1.09, .36] : [this.hold.things[0].L ? 0 : -.11, 1.10, .34] }); v.job = this;
  }
  /** One moment of theirs, instead of what src/game/people.js would have them do. Gives false when they are done. */
  act(p, dt, folk) {
    const O = this.O, v = this.v, T = O.T, t = O.t, G = this.give, off = this.gone || O.ready; p.look = undefined; p.lookT = 0; if (off) this.after += dt; const walk = (x, z, yaw, pace = 1.15) => { const dx = x - p.x, dz = z - p.z, d = hypot2(dx, dz); if (d < .03) { p.v = 0; folk._turn(p, yaw, dt); folk._act(p, 'stand'); return Math.abs(wrapPi(p.yaw - yaw)) < .15; } const s = Math.min(d, pace * dt); folk._turn(p, d > .35 ? Math.atan2(dx, dz) : yaw, dt); p.x += dx / d * s; p.z += dz / d * s; p.v = pace; p.ph += s / .9; folk._act(p, 'walk'); return false; };
    if (!off && t < .5) { p.v = 0; folk._turn(p, Math.atan2(G.x + Math.sin(G.yaw) * 1.5 - p.x, G.z + Math.cos(G.yaw) * 1.5 - p.z), dt); folk._act(p, 'talk'); } else if (!off && t < T - 1.75) { p.v = 0; folk._turn(p, v.yaw + Math.PI, dt); folk._act(p, Math.abs(wrapPi(p.yaw - v.yaw - Math.PI)) < .5 ? 'serve' : 'stand'); }
    else if (!off) { this.out = true; walk(G.x, G.z, G.yaw); } else if (this.after < (this.gone ? 0 : 1.5)) { this.out = false; p.v = 0; folk._turn(p, G.yaw, dt); folk._act(p, this.after > .35 ? 'wave' : 'stand'); } else { this.out = false; if (walk(v.x, v.z, v.yaw, .95) || this.after > 9) { v.job = null; p.feed = null; return false; } }
    const H = this.hold; if (H) { const o = H.things[0], k = smooth(T - .55, T - .05, t), q = O.at, dx = q.x - p.x, dz = q.z - p.z, s = Math.sin(p.yaw), c = Math.cos(p.yaw), e = [dx * c - dz * s, q.y - p.y, dx * s + dz * c]; H.on = clamp(H.on + (this.out && !O.ready ? dt : -dt) * 4, 0, 1); o.c0 = o.rest.map((v, i) => lerp(v, e[i], k)); if (this.what !== 'tray') o.a0 = (o.a_ ||= o.a0).map(v => v * (1 - k)); H.lean = .16 * k; p.feed = H.on > 0 ? H : null; } else p.load = false; p.hold = ''; return true;
  }
}
