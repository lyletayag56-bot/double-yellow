// Parked cars. They stand there for free until somebody comes close; then the nearest few become real, can be knocked about, and set off
// their alarms. src/render/parked.js draws them. No drawing in here.
import { hash2, hypot2 } from '../core/math.js';
import { citySlope } from '../world/hill.js';

/** What stands at the kerb, and how often. */
export const MODELS = [['kei', 5], ['puce', 5], ['wren', 3], ['tora', 3], ['fjell', 3], ['raiko', 2], ['kaido', 2], ['k5', 2], ['parcel', 2], ['kontor', 1.5], ['overland', 1.5], ['stella', 1], ['cab', 0], ['canteen', 0]];
const AWAKE = 16, SOLID = .2;

export class Lot {
  constructor(sim, cars) {
    this.sim = sim; this.w = sim.world; this.n = 0; this.live = []; this.cells = new Map(); this.onAlarm = null; this.level = 1; const M = MODELS.map(([id, w]) => [cars.find(c => c.id === id), w]).filter(m => m[0]); this.models = M.map(m => m[0]); const sum = M.reduce((a, m) => a + m[1], 0);
    this.slots = (this.w.props?.parked || []).map((o, i) => {
      let r = hash2(o.seed, 3) * sum, k = o.id ? this.models.findIndex(m => m.id === o.id) : 0; if (k < 0) k = 0; if (!o.id) while (k < M.length - 1 && (r -= M[k][1]) > 0) k++; const S = this.models[k], c = S.colors[(S.id === 'cab' ? hash2(o.seed, 5) ** 3 * 4 : hash2(o.seed, 5) * S.colors.length) | 0], side = o.shop ? 0 : (hash2(o.seed, 7) - .5) * .22, turn = o.shop ? 0 : (hash2(o.seed, 9) - .5) * .05, yaw = o.yaw + turn, sl = citySlope(o.z), wide = o.kerb ? Math.max(0, S.dims.width - 1.8) * .5 : 0;
      const x = o.x + Math.cos(o.yaw) * (side + wide), z = o.z - Math.sin(o.yaw) * (side + wide), y = o.y + sl * (z - o.z), l = Math.hypot(1, sl), u = [0, 1 / l, -sl / l], f = [Math.sin(yaw), 0, Math.cos(yaw)], d = f[0] * u[0] + f[1] * u[1] + f[2] * u[2]; for (let a = 0; a < 3; a++) f[a] -= u[a] * d; const q = Math.hypot(...f); for (let a = 0; a < 3; a++) f[a] /= q; const L = [u[1] * f[2] - u[2] * f[1], u[2] * f[0] - u[0] * f[2], u[0] * f[1] - u[1] * f[0]];
      const s = { i, x, y, z, yaw, k, spec: S, paint: c.hex, finish: c.finish, dirt: hash2(o.seed, 11) ** 2 * .7, kerb: o.kerb, shop: o.shop, on: true, e: null, near: 0, M: new Float32Array([L[0], u[0], f[0], x, L[1], u[1], f[1], y, L[2], u[2], f[2], z]) }; const key = Math.floor(x / 32) * 4096 + Math.floor(z / 32); let g = this.cells.get(key); if (!g) this.cells.set(key, g = []); g.push(s); return s;
    });
  }
  around(x, z, r, f) { for (let i = Math.floor((x - r) / 32); i <= (x + r) / 32; i++) for (let j = Math.floor((z - r) / 32); j <= (z + r) / 32; j++) { const g = this.cells.get(i * 4096 + j); if (g) for (const s of g) f(s); } }
  /** Is this spot under a parked car? */
  taken(x, z, r = SOLID) { let hit = false; this.around(x, z, 4, s => { if (hit || !s.on || s.e?.moved) return; const M = s.M, dx = x - M[3], dz = z - M[11]; if (Math.abs(dx * M[0] + dz * M[8]) < s.spec.dims.width / 2 + r && Math.abs(dx * M[2] + dz * M[10]) < s.spec.dims.length / 2 + r) hit = true; }); return hit; }
  /** Keep a race course free: path from line.js, or null to put them all back. */
  course(P) { for (const s of this.slots) { s.on = true; } if (!P) return; for (let q = 0; q < P.end; q += 6) { const o = P.at(q, 0, {}); if (!this.w.inCity(o.x, o.z, 20)) continue; this.around(o.x, o.z, o.w + 7, s => { if (s.on && hypot2(s.x - o.x, s.z - o.z) < o.w + 3.4) { s.on = false; if (s.e) this.sleep(s); } }); } }
  /** Nobody parks where somebody is about to be picked up. Gives the spots that have been cleared, for fill(). */
  gap(x, z, r = 4.2) { const L = []; this.around(x, z, r + 5, s => { if (s.on && !s.shop && hypot2(s.x - x, s.z - z) < r + s.spec.dims.length / 2 - 1) { s.on = false; if (s.e) this.sleep(s); L.push(s); } }); return L; }
  fill(L) { for (const s of L) s.on = true; }
  wake(s) {
    const S = s.spec, e = this.sim.add(S, { kind: 'parked', name: 'Parked', custom: { ...S.defaults, paint: s.paint, finish: s.finish } }), c = e.car, M = s.M; c.place(s.x, s.y, s.z, s.yaw);
    // stand on the slope of the street: rotation from the three axes
    const m = [M[0], M[4], M[8], M[1], M[5], M[9], M[2], M[6], M[10]], t = m[0] + m[4] + m[8], q = c.q; if (t > 0) { const k = Math.sqrt(t + 1) * 2; q[3] = k / 4; q[0] = (m[5] - m[7]) / k; q[1] = (m[6] - m[2]) / k; q[2] = (m[1] - m[3]) / k; } else { q[0] = 0; q[1] = Math.sin(s.yaw / 2); q[2] = 0; q[3] = Math.cos(s.yaw / 2); } c.axes(); for (let a = 0; a < 3; a++) c.p[a] = M[a * 4 + 3] + c.u[a] * c.k.h + c.f[a] * c.k.cgz; c.pp = c.p.slice(); c.pq = c.q.slice(); c.speed = 0;
    e.frozen = true; e.slot = s; e.still = 0; e.ctl.hand = 1; e.driver = { update: dt => { e.ctl.hand = 1; e.ctl.throttle = 0; e.ctl.brake = e.moved && c.speed < 1.5 ? .4 : 0; if (e.alarm > 0) e.alarm -= dt; }, bumped: v => { if (v < .35) return; if (!e.moved || e.frozen) { e.frozen = false; e.moved = true; e.still = 0; if (s.shop) s.shop.dead = true; } if (v > 2.2 && !e.alarmed) { e.alarmed = true; e.alarm = 7 + (s.i % 5); this.onAlarm?.(e); } } }; s.e = e; this.live.push(s); return e;
  }
  sleep(s) { const i = this.live.indexOf(s); if (i >= 0) this.live.splice(i, 1); if (s.e) this.sim.remove(s.e); s.e = null; if (s.shop) s.shop.dead = false; }
  clear() { for (const s of [...this.live]) this.sleep(s); }
  /** free: everything that is not on rails (from Traffic). eyes: [{x, z}] where the players are. */
  update(dt, free, eyes) {
    this.n++; for (const b of free) { if (b.e.kind === 'parked' && b.v < .5) continue; const r = Math.min(26, 5.5 + b.hz + b.v * .42), ax = b.x + b.vx * .16, az = b.z + b.vz * .16; this.around(ax, az, r, s => { if (!s.on) return; if (s.e) { s.near = this.n; return; } if (hypot2(s.x - ax, s.z - az) < r && this.live.length < AWAKE) { s.near = this.n; this.wake(s); } }); }
    for (let i = this.live.length - 1; i >= 0; i--) { const s = this.live[i], e = s.e; if (e.gone) { s.e = null; this.live.splice(i, 1); continue; } if (!e.moved) { if (s.near < this.n - 40) this.sleep(s); continue; } if (!e.frozen) { e.still = e.car.speed < .06 && Math.abs(e.car.w[1]) < .03 ? e.still + dt : 0; if (e.still > 1.2) e.frozen = true; } const p = e.car.p; if (eyes.every(a => hypot2(a.x - p[0], a.z - p[2]) > 150 && hypot2(a.x - s.x, a.z - s.z) > 150)) this.sleep(s); }
  }
}
