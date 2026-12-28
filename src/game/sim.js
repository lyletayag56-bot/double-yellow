// Fixed-step simulation of every car on the island, with interpolation and a rewind buffer.
import { Car, STEP, collideCars } from '../vehicles/physics.js';
import { lerp, hypot2 } from '../core/math.js';
import { rot } from './camera.js';
import { Trailer } from '../vehicles/trailer.js';
const mul = (q, x, y, z, w) => { const [a, b, c, d] = q; q[0] = d * x + a * w + b * z - c * y; q[1] = d * y - a * z + b * w + c * x; q[2] = d * z + a * y - b * x + c * w; q[3] = d * w - a * x - b * y - c * z; };
let uid = 0;
/** Motorcycles lean (th) about the line their tyres roll on, and may lift the front wheel (w). */
export function leanPose(c, p, q, th, w = 0) { const k = c.k, d = c.spec.dims, half = d.wheelbase / 2, u = rot(q, 0, 1, 0), f = rot(q, 0, 0, 1), r = d.tyreWR * .46, x = [0, 1, 2].map(i => p[i] - u[i] * k.h - f[i] * k.cgz + u[i] * r * (1 - Math.cos(th)) - f[i] * half); /* the rear contact */ mul(q, Math.sin(-w / 2), 0, 0, Math.cos(w / 2)); mul(q, 0, 0, Math.sin(-th / 2), Math.cos(th / 2)); const U = rot(q, 0, 1, 0), F = rot(q, 0, 0, 1); for (let i = 0; i < 3; i++) p[i] = x[i] + F[i] * (half + k.cgz) + U[i] * k.h; }
export class Sim {
  constructor(world) { this.world = world; this.cars = []; this.acc = 0; this.t = 0; this.alpha = 0; this.env = { wet: 0 }; this.before = []; this.after = []; this.hist = []; this.histT = 0; this.keep = 0; }
  add(spec, o = {}) { const e = { id: ++uid, spec, car: new Car(spec, o.setup), ctl: { steer: 0, throttle: 0, brake: 0, hand: 0 }, kind: o.kind || 'ai', player: o.player ?? -1, name: o.name || '', custom: o.custom || spec.defaults || {}, driver: null, ...o.extra }; if (o.assist) Object.assign(e.car.assist, o.assist); if (o.trailer) e.trailer = new Trailer(o.trailer, e.car); this.cars.push(e); return e; }
  remove(e) { const i = this.cars.indexOf(e); if (i >= 0) this.cars.splice(i, 1); e.gone = true; }
  place(e, x, z, yaw, y) { const g = this.world.ground(x, z, y ?? 1e9, {}); e.car.place(x, g.y, z, yaw); e.trailer?.reset(this.world); e.jump = true; }
  update(dt) { this.acc += Math.min(dt, .10); let n = 0; while (this.acc >= STEP && n++ < 14) { this.step(STEP); this.acc -= STEP; } if (n >= 14) this.acc = 0; this.alpha = this.acc / STEP; }
  step(dt) {
    this.t += dt; for (const f of this.before) f(dt); const C = this.cars; for (const e of C) { if (e.driver) e.driver.update(dt); if (!e.frozen) { e.car.step(dt, e.ctl, this.world, this.env); e.trailer?.step(dt, this.world); } e.ctl.up = e.ctl.down = false; }
    // slipstream and contacts
    for (let i = 0; i < C.length; i++) { if (C[i].frozen) continue; const a = C[i].car; let dr = 0; for (let j = 0; j < C.length; j++) { if (i === j) continue; const b = C[j].car, dx = b.p[0] - a.p[0], dz = b.p[2] - a.p[2]; if (dx * dx + dz * dz > 1600 || a.speed < 22) continue; const f = dx * a.f[0] + dz * a.f[2], s = Math.abs(dx * a.l[0] + dz * a.l[2]); if (f > 3 && s < 1.9) dr = Math.max(dr, (1 - f / 40) * (1 - s / 1.9) * Math.min(1, b.speed / 40)); } a.draft += (dr - a.draft) * dt * 3; }
    for (let i = 0; i < C.length; i++) for (let j = i + 1; j < C.length; j++) if (!C[i].ghost && !C[j].ghost && !(C[i].frozen && C[j].frozen)) { const A = C[i], B = C[j], a = A.car.p, b = B.car.p, r = A.car.k.hz + B.car.k.hz + 1; if (Math.abs(a[0] - b[0]) < r && Math.abs(a[2] - b[2]) < r) { const v = collideCars(A.car, B.car); if (v > 0) { A.driver?.bumped?.(v, B); B.driver?.bumped?.(v, A); } } }
    for (const A of C) if (A.trailer && !A.ghost) for (const B of C) if (B !== A && !B.ghost && !(A.frozen && B.frozen)) { const t = A.trailer, r = t.k.hz + B.car.k.hz + 1, a = t.p, b = B.car.p; if (Math.abs(a[0] - b[0]) < r && Math.abs(a[2] - b[2]) < r) { let v = 0; t.knock(() => { v = collideCars(t, B.car); }); if (v > 0) { A.driver?.bumped?.(v, B); B.driver?.bumped?.(v, A); } } }
    for (const f of this.after) f(dt);
    if (this.keep) { this.histT += dt; if (this.histT > 1 / 15) { this.histT = 0; this.hist.push(C.map(e => e.driver?.rail ? [e.id, e.driver.save()] : [e.id, [...e.car.p], [...e.car.v], [...e.car.q], [...e.car.w], e.car.gear, e.car.rpm, e.car.wheels.map(w => w.w), this.snap?.(e), e.trailer && [...e.trailer.R]])); if (this.hist.length > this.keep * 15) this.hist.shift(); } }
  }
  /** Step back through history; returns seconds left, or -1 when empty. */
  rewind(dt) { this._rw = (this._rw || 0) + dt * 15; let h = null; while (this._rw >= 1 && this.hist.length > 1) { h = this.hist.pop(); this._rw -= 1; } if (h) for (const [id, p, v, q, w, g, r, ws, sn, tr] of h) { const e = this.cars.find(c => c.id === id); if (!e) continue; if (p.T) { e.driver?.load?.(p); continue; } if (e.driver?.rail) e.driver.leave(); const c = e.car; c.p = [...p]; c.pp = [...p]; c.v = [...v]; c.q = [...q]; c.pq = [...q]; c.w = [...w]; c.gear = g; c.rpm = r; c.wheels.forEach((o, i) => o.w = ws[i]); c.shiftT = 0; c.axes(); if (tr && e.trailer) { const t = e.trailer; t.R = [...tr]; t.step(0, this.world); t.pp = [...t.p]; t.pq = [...t.q]; } this.unsnap?.(e, sn); } return this.hist.length / 15; }
  /** Where to draw a car between two physics steps. */
  pose(e, p, q) { this._pose(e, p, q); const c = e.car, a = this.alpha; if (c.k.bike) leanPose(c, p, q, lerp(c.leanP, c.lean, a), lerp(c.rearP, c.rear, a)); }
  poseTrailer(e, p, q) { this._pose({ car: e.trailer }, p, q); }
  _pose(e, p, q) { const c = e.car, a = this.alpha; p[0] = lerp(c.pp[0], c.p[0], a); p[1] = lerp(c.pp[1], c.p[1], a); p[2] = lerp(c.pp[2], c.p[2], a); let d = 0; for (let i = 0; i < 4; i++) d += c.pq[i] * c.q[i]; const s = d < 0 ? -1 : 1; let l = 0; for (let i = 0; i < 4; i++) { q[i] = c.pq[i] * (1 - a) + c.q[i] * a * s; l += q[i] * q[i]; } l = 1 / Math.sqrt(l); for (let i = 0; i < 4; i++) q[i] *= l; }
  near(x, z, r) { return this.cars.filter(e => hypot2(e.car.p[0] - x, e.car.p[2] - z) < r); }
}
