// Flow: the running combo score for driving with style. Bank it by driving clean, lose it by crashing.
import { clamp, smooth } from '../core/math.js';
export class Flow {
  constructor(emit) { this.emit = emit; this.total = 0; this.reset(); }
  reset() { this.pts = 0; this.mult = 1; this.t = 0; this.last = ''; this.drift = 0; this.kinds = new Set(); this.cool = {}; this.fast = 0; this.dr = 0; this.nm = new Map(); }
  add(label, n, keep = 2.6) { this.pts += n; this.t = Math.max(this.t, keep); if (label !== this.last || !this.kinds.has(label)) { if (!this.kinds.has(label)) { this.kinds.add(label); this.mult = Math.min(6, 1 + (this.kinds.size - 1) * .5); } this.last = label; } this.label = label; this.flash = 1; }
  update(dt, e, sim) {
    const c = e.car; this.flash = Math.max(0, (this.flash || 0) - dt * 2); const b = Math.abs(Math.atan2(c.vl, Math.abs(c.vf))), v = c.speed; if (v > 9 && b > .20 && b < 1.6 && c.grounded > 2) { this.drift += dt; const r = dt * v * smooth(.18, .75, b) * 14; this.driftPts = (this.driftPts || 0) + r; if (this.drift > .5) this.add(this.driftPts > 1800 ? 'Huge drift' : this.driftPts > 600 ? 'Long drift' : 'Drift', r); } else { this.drift = Math.max(0, this.drift - dt * 2); if (!this.drift) this.driftPts = 0; }
    if (v > 62) { this.fast += dt; if (this.fast > 1) this.add(v > 83 ? 'Flat out' : 'High speed', dt * (v - 45) * 2.4, 1.4); } else this.fast = 0; if (c.draft > .45) { this.dr += dt; if (this.dr > .8) this.add('Slipstream', dt * 90, 1.4); } else this.dr = 0; if (c.air > .45) this.add('Air time', dt * 420);
    for (const o of sim.cars) { if (o === e || o.kind === 'parked') continue; const dx = o.car.p[0] - c.p[0], dz = o.car.p[2] - c.p[2], d2 = dx * dx + dz * dz, s = this.nm.get(o.id); if (d2 < 90 && v > 18) { const f = dx * c.f[0] + dz * c.f[2], l = Math.abs(dx * c.l[0] + dz * c.l[2]); if (Math.abs(f) < 3.4 && l < c.k.hx + o.car.k.hx + .75 && Math.abs(v - o.car.speed) > 6) { if (!s) this.nm.set(o.id, { t: 0 }); } } if (s) { s.t += dt; if (s.t > .35 && !s.done) { s.done = true; this.add('Near miss', 220 + v * 4); this.emit('near_miss'); } if (d2 > 900) this.nm.delete(o.id); } }
    if (this.pts > 0) { this.t -= dt; if (this.t <= 0) { const n = Math.round(this.pts * this.mult); if (n > 80) { this.total += n; this.emit('bank', n, this.label); } this.pts = 0; this.mult = 1; this.kinds.clear(); this.last = ''; } }
  }
  smash(label = 'Smash') { this.add(label, 60); }
  crash(v) { for (const s of this.nm.values()) s.done = true; if (v > 5 && this.pts > 60) { this.emit('lost', Math.round(this.pts * this.mult)); this.pts = 0; this.mult = 1; this.kinds.clear(); this.last = ''; } }
}
