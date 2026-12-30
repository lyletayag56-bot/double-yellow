// Taking in the view from one of the two summits: a slow flight round the square, with the names of what lies below.
// Pure maths: the game hands over the camera that follows the car and gets this one back.
import { clamp, lerp, hypot2 } from '../core/math.js';

/** The flight in the terrace's own frame: metres east, metres south, height above the paving, heading (0 is straight out to the view, positive to the east), pitch, lens. */
const ORRIN = [
  [2, 7, 5.6, 0, -7, 56], [2, 42, 4.8, .12, -12, 54], [-30, 54, 9, -.62, -10, 56], [-70, 40, 17, -4.16, -9, 54], [-22, 64, 21, -3.58, -14, 52], [46, 60, 23, -2.74, -15, 52],
  [100, 26, 25, -2.02, -14, 52], [112, -24, 29, -1.38, -11, 54], [66, -62, 37, -.76, -18, 54], [0, -66, 35, -.03, -14, 56], [-3, -30, 18, 0, -10, 56],
],
/** The same for Mount Maeve, metres west and metres north: along the rope towards Mount Orrin, out over the lake, and back round the north side. */
MAEVE = [
  [-32, 0, 8.4, 1.571, -4, 56], [22, -9, 11.5, 1.571, -3, 54], [98, -32, 17, 1.32, -8, 54], [142, -66, 22, 2.66, -13, 54], [66, -92, 25, 3.12, -13, 54],
  [-26, -84, 27, 3.62, -15, 52], [-112, -52, 29, 4.42, -10, 54], [-148, 14, 33, 5.62, -9, 54], [-92, 72, 33, 7.0, -10, 54], [-34, 48, 22, 7.7, -9, 55],
], LEG = 7.5, IN = 5.5, rad = Math.PI / 180;
const ease = t => t * t * t * (t * (t * 6 - 15) + 10), spline = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

export class Panorama {
  constructor(world, M = world.summit) {
    this.w = world; this.M = M; this.keys = M === world.maeve ? MAEVE : ORRIN; this.length = this.keys.length * LEG; this.places = this.M.places().map(p => ({ ...p, y: Math.max(world.terrain(p.x, p.z), 0) + (p.up ?? 14), seen: false }));
  }
  /** Where the camera is after t seconds of flight: { x, y, z, a, b, h, yaw, pitch, fov }. */
  at(t, o = {}) {
    const KEYS = this.keys, n = KEYS.length, u = t / LEG, i = Math.floor(u), f = u - i, k = q => KEYS[((i + q) % n + n) % n], v = j => spline(k(-1)[j], k(0)[j], k(1)[j], k(2)[j], f), M = this.M; o.a = v(0); o.b = v(1); o.h = v(2);
    // headings run on from one key to the next the short way round
    const turn = (a, b) => b - a - Math.round((b - a) / (2 * Math.PI)) * 2 * Math.PI, h0 = k(0)[3], h1 = h0 + turn(h0, k(1)[3]), h2 = h1 + turn(h1, k(2)[3]), hm = h0 - turn(k(-1)[3], h0); o.yaw = spline(hm, h0, h1, h2, f); o.pitch = v(4) * rad; o.fov = v(5); [o.x, o.z] = M.at(o.a, o.b); o.y = M.y + o.h; return o;
  }
  /** from: the camera to leave from, { x, y, z, tx, ty, tz, fov }, or null to begin out over the terrace at once. */
  start(from) { return { t: from ? 0 : IN, from: from && { ...from }, look: 0, o: {} }; }
  /** Can the camera go from there to the first station without passing through a wall? */
  free(F) { const o = this.at(IN * .45), M = this.M; for (let i = 1; i < 40; i++) { const k = i / 40, x = lerp(F.x, o.x, k), z = lerp(F.z, o.z, k), y = lerp(F.y, o.y, k) + Math.sin(k * Math.PI) * 2.5, g = M.floor(x, z); if (M.hides(x, y - 1, z) || y < Math.max(g === g ? g : -1e9, this.w.terrain(x, z)) + .5) return false; } return true; }
  /** Fill in a view for a flight q; aspect: width over height of the player's part of the screen. */
  pose(q, dt, aspect, out) {
    q.t += dt; const o = this.at(Math.max(0, q.t - IN * .55), q.o), M = this.M, cp = Math.cos(o.pitch), [ux, uz] = M.at(o.a + Math.sin(o.yaw) * cp * 60, o.b + Math.cos(o.yaw) * cp * 60), k = ease(clamp(q.t / IN, 0, 1)), wide = aspect > 2.2 ? .72 : aspect < 1.1 ? 1.26 : 1, F = q.from || { x: o.x, y: o.y, z: o.z, tx: ux, ty: o.y + Math.sin(o.pitch) * 60, tz: uz, fov: o.fov * wide }, mix = (a, b) => lerp(a, b, k), far = hypot2(F.tx - F.x, F.tz - F.z) || 1, r = 60 / far;
    out.pos.set(mix(F.x, o.x), mix(F.y, o.y) + (q.from ? Math.sin(k * Math.PI) * 2.5 : 0), mix(F.z, o.z)); out.target.set(mix(F.x + (F.tx - F.x) * r, ux), mix(F.y + (F.ty - F.y) * r, o.y + Math.sin(o.pitch) * 60), mix(F.z + (F.tz - F.z) * r, uz)); out.up.set(0, 1, 0); out.fov = mix(F.fov, o.fov * wide); out.near = .4;
    // shadows are drawn round the part of the terrace nearest the camera
    const [a, b] = M.local(out.pos.x, out.pos.z), [fx, fz] = M.at(clamp(a, -40, 50), clamp(b, -10, 12)); out.focus.set(fx, M.y, fz); return out;
  }
  /** Which places can be seen, and where they are on the screen (0..1, from the top left). */
  names(q, v, aspect, dt) {
    const { pos: p, target: t } = v, L = hypot2(hypot2(t.x - p.x, t.y - p.y), t.z - p.z) || 1, f = [(t.x - p.x) / L, (t.y - p.y) / L, (t.z - p.z) / L], hl = hypot2(f[0], f[2]) || 1, r = [-f[2] / hl, 0, f[0] / hl], u = [-f[1] * r[2], f[0] * r[2] - f[2] * r[0] , f[1] * r[0]], T = Math.tan(v.fov * rad / 2), out = []; if (u[1] < 0) { u[0] = -u[0]; u[1] = -u[1]; u[2] = -u[2]; } const check = (q.look -= dt) <= 0; if (check) q.look = .3;
    for (const P of this.places) {
      const x = P.x - p.x, y = P.y - p.y, z = P.z - p.z, d = x * f[0] + y * f[1] + z * f[2]; if (d < 50) continue; const X = .5 + (x * r[0] + z * r[2]) / (d * T * aspect) / 2, Y = .5 - (x * u[0] + y * u[1] + z * u[2]) / (d * T) / 2; if (X < -.02 || X > 1.02 || Y < .04 || Y > .97) { continue; }
      if (check || P.of !== q) { P.of = q; P.seen = this.clear(p, P); } out.push({ t: P.t, d: hypot2(x, z), x: X, y: Y, on: P.seen && X > .05 && X < .95 && Y > .2 && q.t > 2.5 });
    } return out;
  }
  /** Is the line from the camera to a place free of rock, terrace and buildings? */
  clear(p, P) {
    const M = this.M, dx = P.x - p.x, dy = P.y - p.y, dz = P.z - p.z, L = hypot2(dx, dz); for (let d = 1.5; d < 130; d += 2.2) { const k = d / L, x = p.x + dx * k, z = p.z + dz * k, y = p.y + dy * k, g = M.floor(x, z); if (g === g && y < g + 1.1) return false; if (M.hides(x, y, z)) return false; if (y < this.w.terrain(x, z)) return false; }
    for (let i = 1; i < 60; i++) { const k = i / 60, x = p.x + dx * k, z = p.z + dz * k; if (k * L > 125 && k < .97 && p.y + dy * k < this.w.terrain(x, z) + 1) return false; } return true;
  }
}
