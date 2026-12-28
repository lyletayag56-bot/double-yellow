// Everything placed on top of the terrain: rails, signs, lamps, fences, city blocks, harbour.
// Pure data. Registers colliders on the world and returns lists the renderer turns into meshes.
import { rng, clamp, lerp, hypot2, hash2 } from '../core/math.js';
import { Network, LIMIT } from '../game/lanes.js';
import { inCity } from './hill.js';
import { buildCity } from './city.js';
/** Cells of the sign sheet. */
export const SIGN = { stop: 4, 50: 5, 60: 12, 80: 13, 100: 14, zebra: 15, town: 17, bus: 18, park: 19, stand: 20, walk: 21 };

export const SMASH = { bench: [.62, 45], chair: [.26, 5], stall: [1.1, 120], stallB: [1.1, 120], stallC: [1.1, 120], cart: [.7, 90], kiosk: [1.15, 700], hedge: [.6, 28], picket: [.6, 16], mailbox: [.26, 60], hydrant: [.18, 90], cone: [.3, 4], post: [.12, 8], sign: [.10, 26], fence: [.9, 45], bale: [.7, 160], bin: [.35, 30], crate: [.5, 40], lamp: [.12, 160], pole: [.16, 1e9], board: [.2, 1e9], barrel: [.4, 60], planter: [.6, 300], parasol: [.2, 14], light: [.14, 200], ped: [.1, 60], chev: [.12, 20], plate: [.10, 26] };

export function buildProps(world) {
  const R = rng(4242), out = { rails: [], inst: {}, wires: [], lamps: [], buildings: [], smash: [], smashCells: new Map(), piers: [], blocks: [] }, city = world.city;
  const put = (t, x, y, z, yaw = 0, s = 1, v = 0) => { (out.inst[t] ||= []).push([x, y, z, yaw, s, v]); return out.inst[t].length - 1; };
  const smash = (t, x, y, z, yaw, s = 1, v = 0) => { const i = put(t, x, y, z, yaw, s, v), S = SMASH[t], o = { t, i, x, y, z, r: S[0] * s, m: S[1], dead: false }; const k = out.smash.push(o) - 1, c = Math.floor(x / 16) * 4096 + Math.floor(z / 16), l = out.smashCells.get(c); l ? l.push(k) : out.smashCells.set(c, [k]); return o; };
  const g = (x, z) => world.ground(x, z).y, nearJ = (r, i, m = 7) => r.joins.some(j => { let d = Math.abs(j.i - i); if (r.closed) d = Math.min(d, r.n - d); return d < m && j.n.on.length > 1; });
  const q = {}; const clear = (x, z, r, self) => { world.nearest(x, z, q); return !q.road || q.d > q.road.hw + r || (self && q.road === self && q.d > self.hw + r); };

  // a barrier may never stand on another road
  const blocks = (r, x, z, y, at) => { const c = world.cells[clamp((z + 2560) / 16 | 0, 0, 319) * 320 + clamp((x + 2560) / 16 | 0, 0, 319)]; if (!c) return false; for (const k of c) { const o = world.roads[k >> 16]; const i = k & 65535; if (o === r && Math.min(Math.abs(i - at), r.closed ? r.n - Math.abs(i - at) : 1e9) < 16) continue; const j = o.next(i), ax = o.x[i], az = o.z[i], dx = o.x[j] - ax, dz = o.z[j] - az, L = dx * dx + dz * dz || 1, t = clamp(((x - ax) * dx + (z - az) * dz) / L, 0, 1); if (hypot2(x - ax - dx * t, z - az - dz * t) < Math.max(o.wl[i], o.wr[i]) + 1.5 && Math.abs(o.y[i] - y) < 4.5) return true; } return false; };
  // ---- barriers
  for (const r of world.roads) {
    if (r.type === 'street' || r.type === 'runway') continue; const n = r.n;
    if (r.type === 'circuit') { for (const side of [1, -1]) { const pts = []; for (let i = 0; i <= n; i += 2) { const k = i % n, out_ = r.k[k] * side < -.004 ? 15 : 8.5, o = (r.hw + out_) * side; pts.push([r.x[k] + r.tz[k] * o, 0, r.z[k] - r.tx[k] * o]); } for (let s = 0; s < 3; s++) for (let i = 1; i < pts.length - 1; i++) { pts[i][0] = (pts[i - 1][0] + pts[i + 1][0]) / 2; pts[i][2] = (pts[i - 1][2] + pts[i + 1][2]) / 2; } for (const p of pts) p[1] = g(p[0], p[2]); out.rails.push({ t: 'tyre', pts, side }); } continue; }
    for (const side of [1, -1]) {
      const need = new Uint8Array(n); for (let i = 0; i < n; i++) { if (inCity(r.x[i], r.z[i])) continue; if (r.br[i]) { need[i] = 2; continue; } if (nearJ(r, i, 6)) continue; const o = (r.hw + 6.5) * side, x = r.x[i] + r.tz[i] * o, z = r.z[i] - r.tx[i] * o, drop = r.y[i] - world.terrain(x, z), bend = -r.k[i] * side; if (r.dirt ? drop > 3.2 : drop > 2.1 || (bend > .009 && drop > .4) || bend > .017 || world.terrain(x, z) < 1.2) need[i] = 1; }
      // close small gaps, drop short runs
      const m = need.slice(); for (let i = 0; i < n; i++) if (!m[i]) { let a = 0, b = 0; for (let k = 1; k < 6; k++) { a = a || m[r.closed ? (i - k + n) % n : Math.max(0, i - k)]; b = b || m[r.closed ? (i + k) % n : Math.min(n - 1, i + k)]; } if (a && b && !nearJ(r, i, 6) && !inCity(r.x[i], r.z[i])) need[i] = 1; }
      let run = null; const end = () => { if (run && run.pts.length > 3) out.rails.push(run); run = null; }; for (let i = 0; i < n + (r.closed ? 1 : 0); i++) { const k = i % n, v = need[k]; if (!v) { end(); continue; } const t = v === 2 ? (r.dirt ? 'timber' : 'parapet') : r.dirt ? 'timber' : 'steel'; if (run && run.t !== t) { const l = run.pts[run.pts.length - 1]; end(); run = { t, pts: [], side, road: r }; } run ||= { t, pts: [], side, road: r }; const o = (v === 2 ? r.hw + .35 : Math.max(side > 0 ? r.wl[k] : r.wr[k], r.hw) + 1.15) * side; run.pts.push([r.x[k] + r.tz[k] * o, r.y[k] - o * r.bank[k] - (v === 2 ? 0 : .06), r.z[k] - r.tx[k] * o]); if (blocks(r, r.x[k] + r.tz[k] * o, r.z[k] - r.tx[k] * o, r.y[k], k)) { run.pts.pop(); end(); } } end();
    }
  }
  for (const L of out.rails) for (let i = 0; i < L.pts.length - 1; i++) { const a = L.pts[i], b = L.pts[i + 1]; world.addWall(a[0], a[2], b[0], b[2], Math.min(a[1], b[1]), L.t === 'tyre' ? 1.1 : 1.0, L.t); }
  // bridge piers
  for (const r of world.roads) for (let i = 3; i < r.n - 3; i += r.name === 'Longspan Bridge' ? 9 : 6) if (r.br[i] && r.br[i - 1] && r.br[i + 1]) { const t = world.terrain(r.x[i], r.z[i]); if (r.y[i] - t > 3) out.piers.push({ x: r.x[i], z: r.z[i], y0: t - 1, y1: r.y[i] - .9, yaw: Math.atan2(r.tx[i], r.tz[i]), w: r.hw * 1.3, t: r.name === 'Longspan Bridge' ? 1 : r.dirt ? 2 : 0 }); }

  // ---- roadside furniture
  for (const r of world.roads) {
    if (r.type === 'street' || r.type === 'runway' || r.type === 'circuit') continue; const hwy = r.type === 'highway', rails = new Set(); for (const L of out.rails) if (L.road === r) for (const p of L.pts) rails.add(Math.round(p[0]) + ',' + Math.round(p[2]));
    const poles = ['Fenn Road', 'Pan Road', 'Wood Road', 'Foothill Road', 'Gull Key Loop'].includes(r.name) ? (r.name === 'Fenn Road' ? -1 : 1) : 0; let last = null;
    for (let i = 4; i < r.n - 4; i++) {
      if (inCity(r.x[i], r.z[i]) || r.br[i]) { last = null; continue; } const yaw = Math.atan2(r.tx[i], r.tz[i]), at = (o) => [r.x[i] + r.tz[i] * o, r.z[i] - r.tx[i] * o], k = Math.abs(r.k[i]);
      if (!r.dirt && i % 7 === 0 && !nearJ(r, i, 5)) for (const s of [1, -1]) { const [x, z] = at((r.hw + 1.75) * s); if (!rails.has(Math.round(r.x[i] + r.tz[i] * (r.hw + 1.15) * s) + ',' + Math.round(r.z[i] - r.tx[i] * (r.hw + 1.15) * s)) && clear(x, z, 1, r)) smash('post', x, g(x, z), z, yaw, 1, s > 0 ? 1 : 0); }
      if (!r.dirt && k > (hwy ? .0085 : .019) && i % (hwy ? 5 : 3) === 0 && !nearJ(r, i, 4)) { const s = -Math.sign(r.k[i]), [x, z] = at((r.hw + 2.5) * s); if (clear(x, z, 1.4, r)) { smash('chev', x, g(x, z), z, yaw + Math.PI, 1, s > 0 ? 1 : 0); smash('chev', x + r.tx[i] * .15, g(x, z), z + r.tz[i] * .15, yaw, 1, s > 0 ? 0 : 1); } }
      if (!r.dirt && i % 11 === 5) { // bend warnings ahead of the tight ones
        for (const dir of [1, -1]) { let hit = 0; for (let d = 22; d < 32; d++) { const j = i + d * dir; if (j < 0 || j >= r.n) break; if (Math.abs(r.k[j]) > .022) { hit = r.k[j] * dir; break; } } let already = 0; for (let d = 0; d < 20; d++) if (Math.abs(r.k[clamp(i + d * dir, 0, r.n - 1)]) > .018) already = 1; if (hit && !already) { const [x, z] = at(-(r.hw + 2.7) * dir); if (clear(x, z, 1.5, r) && !nearJ(r, i, 6)) smash('sign', x, g(x, z), z, dir > 0 ? yaw + Math.PI : yaw, 1, hit > 0 ? 0 : 1); } }
      }
      if (poles && i % 11 === 0 && !nearJ(r, i, 3)) { const [x, z] = at((r.hw + 6.2) * poles); if (clear(x, z, 2)) { const y = g(x, z); put('pole', x, y, z, yaw, 1, 0); world.addBox({ x, z, yaw, hx: .16, hz: .16, y: y - 1, h: 9, kind: 'pole' }); if (last) out.wires.push([last, [x, y + 8.2, z], yaw]); last = [x, y + 8.2, z]; } else last = null; }
      if (hwy && i % 260 === 130) for (const s of [1, -1]) { const [x, z] = at((r.hw + 8.5) * s); const lvl = [[3.6, 0], [-3.6, 0], [0, 3.6], [0, -3.6]].map(([a, b]) => world.terrain(x + a, z + b)); if (clear(x, z, 4) && world.terrain(x, z) > 2 && Math.max(...lvl) - Math.min(...lvl) < 2.2) { const y = g(x, z), v = (i / 130 + (s > 0 ? 0 : 3) | 0) % 6; put('board', x, y, z, yaw + (s > 0 ? Math.PI - .35 : .35), 1, v); world.addBox({ x, z, yaw, hx: 3.4, hz: .3, y, h: 7, kind: 'metal' }); break; } }
    }
  }
  // side roads stop for the road they join; limits are posted after every junction
  { const net = world.net ||= new Network(world); for (const J of net.J.values()) { if (J.city) continue; net.ways(J); for (const a of J.arms) {
    if (a.r.dirt || a.r.type === 'circuit' || a.r.type === 'runway') continue; const at = (d, u) => net.on(a, d, u * a.away), put_ = (d, u, cell, flip) => { const p = at(d, u), yaw = Math.atan2(p.tx, p.tz) + ((a.away > 0) !== flip ? 0 : Math.PI); if (a.r.br[a.r.at(a.s0 + a.away * d)[0]]) return; if (clear(p.x, p.z, .9)) smash('plate', p.x, g(p.x, p.z), p.z, yaw, 1, cell); };
    const W = J.ways.filter(w => w.arm === a && w.stop && w.hold !== null); if (W.length) { const d = a.trim - Math.min(...W.map(w => w.hold)) - .25; (out.lines ||= []).push({ a, d }); put_(d + .4, a.r.hw + 1.7 + 4 * Math.max(0, 1 - d / 26), SIGN.stop, false); }
    if (a.e.len > 170 && J.arms.length > 2) put_(a.trim + 26, -(a.r.hw + 2.1), SIGN[LIMIT[a.r.type]], true); } } }
  // farm fences beside the lanes, in breakable panels
  for (const [name, a, b, s] of [['Fenn Road', 14, 123, 1], ['Fenn Road', 14, 123, -1], ['Hedge Lane', 14, 215, 1], ['Hedge Lane', 14, 215, -1], ['Miller Lane', 12, 240, 1], ['Pan Road', 40, 210, 1], ['Mesa Road', 40, 150, -1], ['Wood Road', 30, 150, 1]]) { const r = world.byName[name]; for (let i = a; i < Math.min(b, r.n - 6); i++) { if (nearJ(r, i, 5) || r.br[i] || i % 48 > 40) continue; const o = (r.hw + (name === 'Fenn Road' ? 5.4 : 3.2)) * s, x = r.x[i] + r.tz[i] * o, z = r.z[i] - r.tx[i] * o, x2 = r.x[i + 1] + r.tz[i + 1] * o, z2 = r.z[i + 1] - r.tx[i + 1] * o; if (!clear(x, z, 1.5)) continue; const y = g(x, z); smash('fence', (x + x2) / 2, (y + g(x2, z2)) / 2, (z + z2) / 2, Math.atan2(x2 - x, z2 - z), hypot2(x2 - x, z2 - z) / 4, (g(x2, z2) - y) / 4); } }
  for (let i = 0; i < 1500 && (out.inst.bale?.length || 0) < 90; i++) { const x = lerp(-900, 620, R()), z = lerp(-60, 1150, R()), c = world.control.gh[clamp((z + 2560) / 2.5 | 0, 0, 2047) * 2048 + clamp((x + 2560) / 2.5 | 0, 0, 2047)]; if (c > 225 && clear(x, z, 9)) smash('bale', x, g(x, z), z, R() * 6.28, 1); }
  // the circuit: cones, boards, start gantry
  { const r = world.byName['Saltmarsh Ring'], i = world.places.circuitStart, yaw = Math.atan2(r.tx[i], r.tz[i]); put('gantry', r.x[i], r.y[i], r.z[i], yaw, 1, 0); for (const s of [1, -1]) world.addBox({ x: r.x[i] + r.tz[i] * (r.hw + 1.9) * s, z: r.z[i] - r.tx[i] * (r.hw + 1.9) * s, yaw, hx: .4, hz: .4, y: r.y[i], h: 7, kind: 'metal' }); for (let k = 0; k < r.n; k += 3) if (Math.abs(r.k[k]) > .010) { const s = -Math.sign(r.k[k]), o = (r.hw + 13.2) * s; if (k % 6 === 0) put('stack', r.x[k] + r.tz[k] * o, g(r.x[k] + r.tz[k] * o, r.z[k] - r.tx[k] * o), r.z[k] - r.tx[k] * o, Math.atan2(r.tx[k], r.tz[k]), 1, k % 2); } }
  for (let i = 0; i < 26; i++) { const x = -1640 + i * 30; for (const z of [1070, 1110]) smash('post', x, 7, z, 0, 1, 2); }

  const lamp = buildCity(world, out, { R, put, smash, SIGN });
  const co = world.byName.coast; for (let i = 0; i < co.n; i += 9) { const e = Math.min(i, co.n - i); if (inCity(co.x[i], co.z[i]) || e > 150 || co.br[i]) continue; const s = (i / 9 | 0) % 2 ? 1 : -1, o = (co.hw + 2.3) * s, x = co.x[i] + co.tz[i] * o, z = co.z[i] - co.tx[i] * o, yaw = Math.atan2(-co.tz[i] * s, co.tx[i] * s); lamp(x, z, yaw, g(x, z), 0, 19); }
  const lb = world.byName['Longspan Bridge']; for (let i = 6; i < lb.n - 6; i += 9) for (const s of [1, -1]) { const o = (lb.hw + .3) * s; put('lamp', lb.x[i] + lb.tz[i] * o, lb.y[i], lb.z[i] - lb.tx[i] * o, Math.atan2(-lb.tz[i] * s, lb.tx[i] * s), 1, 1); out.lamps.push({ x: lb.x[i], y: lb.y[i] + 7, z: lb.z[i], r: 20, c: 1 }); }
  for (const [n, a, b] of [['Fenn Road', 133, 233], ['Mesa Road', 3, 90], ['Wood Road', 4, 40], ['Orrin Pass', 4, 40]]) { const r = world.byName[n]; for (let i = a, k = 0; i < Math.min(b, r.n - 3); i += 9, k++) { const s = k % 2 ? 1 : -1, o = (r.hw + 2.1) * s, x = r.x[i] + r.tz[i] * o, z = r.z[i] - r.tx[i] * o; if (clear(x, z, 1, r)) lamp(x, z, Math.atan2(-r.tz[i] * s, r.tx[i] * s), g(x, z), 1, 15); } }
  for (let x = -1620; x < -880; x += 40) for (const z of [1070.5, 1109.5]) out.lamps.push({ x, y: 7.4, z, r: 5, c: 2 });

  // ---- buildings: colliders
  world.buildings = world.buildings.filter(b => { if (b.kind === 'pits' || b.kind === 'grandstand') return true; if (inCity(b.x, b.z, 8)) return false; const c = Math.cos(b.yaw), s = Math.sin(b.yaw); for (const u of [-1, -.5, 0, .5, 1]) for (const v of [-1, 0, 1]) { const x = b.x + c * u * b.w / 2 + s * v * b.d / 2, z = b.z - s * u * b.w / 2 + c * v * b.d / 2; world.nearest(x, z, q); if (q.road && q.d < q.road.hw + 1.4) return false; } return true; });
  for (const b of world.buildings) out.buildings.push({ ...b }); for (const b of out.buildings) { if (b.slim) continue; if (b.kind === 'grandstand' || b.kind === 'turbine' || b.kind === 'lighthouse' || b.kind === 'silo' || b.kind === 'observatory') world.addBox({ x: b.x, z: b.z, yaw: b.yaw, hx: Math.max(1.2, b.w * .42), hz: Math.max(1.2, b.d * .42), y: b.y - 2, h: b.h + 4, kind: 'stone' }); else if (b.kind === 'hangar') { for (const s of [1, -1]) world.addBox({ x: b.x + Math.cos(b.yaw) * b.w / 2 * s, z: b.z - Math.sin(b.yaw) * b.w / 2 * s, yaw: b.yaw, hx: .5, hz: b.d / 2, y: b.y - 1, h: 12, kind: 'metal' }); world.addBox({ x: b.x - Math.sin(b.yaw) * b.d / 2, z: b.z - Math.cos(b.yaw) * b.d / 2, yaw: b.yaw, hx: b.w / 2, hz: .5, y: b.y - 1, h: 12, kind: 'metal' }); } else world.addBox({ x: b.x, z: b.z, yaw: b.yaw, hx: b.w / 2, hz: b.d / 2, y: b.y - 2 - (b.base || 0), h: b.h + 3 + (b.base || 0), kind: 'stone' }); }
  for (const [x, y, z, , s] of out.inst.cityTree || []) world.addBox({ x, z, yaw: 0, hx: .2 * s + .06, hz: .2 * s + .06, y, h: 6, kind: 'tree' });
  return out;
}
/** Check a car against breakable props. Calls hit(prop) for each one knocked down. */
export function smashNear(props, car, hit) {
  const p = car.p, k = car.k; if (car.speed < 1.2) return; const cx = Math.floor(p[0] / 16), cz = Math.floor(p[2] / 16); for (let i = cx - 1; i <= cx + 1; i++) for (let j = cz - 1; j <= cz + 1; j++) { const l = props.smashCells.get(i * 4096 + j); if (!l) continue; for (const id of l) { const o = props.smash[id]; if (o.dead || Math.abs(o.y - p[1]) > 2.4) continue; const dx = o.x - p[0], dz = o.z - p[2], a = Math.abs(dx * car.l[0] + dz * car.l[2]) - k.hx, b = Math.abs(dx * car.f[0] + dz * car.f[2]) - k.hz; if (a < o.r && b < o.r) { o.dead = true; const f = Math.min(.25, o.m / k.m * .9); car.v[0] *= 1 - f; car.v[2] *= 1 - f; hit(o); } } }
}
