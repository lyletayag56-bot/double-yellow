// Everything on the island with a roof to stand under: the terminal and the hangars, shops, petrol pumps, the stations of the cable car, bus shelters,
// market stalls, kiosks, low bridges, and the hallway behind every front door. Below them no rain and no snow falls, the ground stays dry, umbrellas are folded and the rain is quieter.
// One list for the picture (render/weather.js, render/fx.js, render/shared.js), the people and the sound. Pure data and maths.
import { hypot2 } from '../core/math.js';
import { frontDoor } from './homes.js';

/** Things from the street with a roof of their own: half as deep, half as wide, how high its upper side is. */
const THINGS = { shelter: [.82, 2.0, 2.55], stall: [1.05, 1.6, 2.55], stallB: [1.05, 1.6, 2.55], stallC: [1.05, 1.6, 2.55], kiosk: [1.0, 1.3, 2.5] };
/** From how far away it matters that the ground under a big roof without walls is dry, and how far from the eye drops are drawn at all. */
const FAR = 110, NEAR = 20, CELL = 16;

export class Roofs {
  /** world: with its props, shops, airport and cable car already in place. */
  constructor(world) {
    this.list = []; this.cells = new Map(); const w = world, P = w.props;
    for (const q of [w.cable, w.airport, w.shops, w.meet, w.woods, ...(w.tops || [])]) for (const r of q?.roofs || []) this.add(...r);
    const loose = new Map((P?.smash || []).filter(o => THINGS[o.t]).map(o => [o.t + o.i, o])); for (const t in THINGS) for (const [i, [x, y, z, yaw, k]] of (P?.inst[t] || []).entries()) { const [l, b, h] = THINGS[t]; this.add(x, z, yaw, l * k, b * k, y - .5, y + h * k, false, loose.get(t + i)); }
    for (const b of P?.buildings || []) { const D = frontDoor(w, b); if (D && !D.shut) this.add(D.x - Math.sin(D.yaw), D.z - Math.cos(D.yaw), D.yaw, .95, .78, D.y - .3, D.y + 2.4); }
    this._bridges(w);
  }
  /** A roof: the middle, which way its length runs, half its length and width, from where to where it keeps dry. big: so big and open that the dry ground below can be seen from afar. thing: gone when that has been run over. */
  add(x, z, yaw, l, b, y0, y1, big = false, thing = null) {
    const r = { x, z, s: Math.sin(yaw), c: Math.cos(yaw), l, b, y0, y1, big, thing }, R = hypot2(l, b); this.list.push(r);
    for (let i = Math.floor((x - R) / CELL); i <= Math.floor((x + R) / CELL); i++) for (let j = Math.floor((z - R) / CELL); j <= Math.floor((z + R) / CELL); j++) { const k = i * 4096 + j, L = this.cells.get(k); L ? L.push(r) : this.cells.set(k, [r]); }
    return r;
  }
  /** Low bridges, piece by piece. Under a high one the wind blows the rain in. */
  _bridges(w) {
    for (const r of w.roads) { if (!r.br) continue; let a = -1; const end = i => { if (a >= 0 && i > a) { const x = (r.x[a] + r.x[i]) / 2, z = (r.z[a] + r.z[i]) / 2, dx = r.x[i] - r.x[a], dz = r.z[i] - r.z[a], y = Math.min(r.y[a], r.y[i]); this.add(x, z, Math.atan2(dx, dz), hypot2(dx, dz) / 2, r.hw + .4, y - 16, y - .9, true).deck = true; } a = -1; };
      for (let i = 0; i < r.n; i++) { const g = w.terrain(r.x[i], r.z[i]), h = r.y[i] - g, on = r.br[i] && h > 2.4 && h < 13 && g > .4; if (!on) { end(i - 1); continue; } if (a < 0) a = i; else if (i - a >= 5) { end(i); a = i; } } end(r.n - 1); }
  }
  /** The roof over a place, or null. */
  over(x, y, z) { const L = this.cells.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)); if (L) for (const r of L) { if (y < r.y0 || y > r.y1 || r.thing?.dead) continue; const a = x - r.x, b = z - r.z; if (Math.abs(a * r.s + b * r.c) < r.l && Math.abs(a * r.c - b * r.s) < r.b) return r; } return null; }
  /** The roofs that count for whoever looks from x, y, z, the nearest first: those among the falling drops, and the big ones farther away. */
  near(x, y, z, out = []) {
    out.length = 0; for (const r of this.list) { if (r.thing?.dead || y < r.y0 - 90 || y > r.y1 + (r.deck ? .5 : 90)) continue; /* from above nobody sees what is below a bridge */ const a = x - r.x, b = z - r.z, d = hypot2(Math.max(0, Math.abs(a * r.s + b * r.c) - r.l), Math.max(0, Math.abs(a * r.c - b * r.s) - r.b)); if (d < (r.big ? FAR : NEAR)) { r.d = d; out.push(r); } }
    return out.sort((p, q) => p.d - q.d);
  }
}
