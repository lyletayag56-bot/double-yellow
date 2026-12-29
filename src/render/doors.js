// Doors that open. While the door of a player's vehicle is not shut, the vehicle is drawn with a real opening in its side: the detailed cabin
// shows through it, and the door itself hangs on its hinges. The rest of the time nothing in here is drawn. Where the door stands is in vis.door:
// { s: 1 left or -1 right, t: 0 shut to 1 wide open }, set by src/ui/afoot.js.
import * as THREE from 'three';
import { mat, U } from './shared.js';
import { VS, FS, GLASS } from './cars.js';
import { CABIN } from './cockpit.js';
import { loadDoor } from '../vehicles/carmesh.js';
import { doorOf, motion } from '../game/door.js';
import { lerp } from '../core/math.js';

const V = v => ({ value: v }), two = THREE.DoubleSide, TR = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
const pane = u => mat({ tube: true, vs: VS, fs: GLASS, uniforms: u, side: two, ...TR }); // a door's window is looked at from both sides

class Rig { // the open door of one player's vehicle
  constructor(D, i) {
    this.D = D; this.i = i; this.on = false; this.root = new THREE.Group(); this.root.visible = false; D.group.add(this.root); const u = { ...D.e.cockpit.seats[i].u, uHide: this.hide = V(0) }, cab = part => mat({ tube: true, ...CABIN, uniforms: { ...u, uPart: V(part) }, side: two }), a = cab(0), b = cab(1), mk = (m, o = 0) => { const x = new THREE.Mesh(D.stub, m); x.matrixAutoUpdate = false; x.frustumCulled = false; x.renderOrder = o; this.root.add(x); return x; };
    this.skin = this.glass = null; this.still = { cab: mk(a), cfill: mk(a), wheel: mk(b), brake: mk(b), shift: mk(b), fill: mk(D.any), gfill: mk(D.any, 64) }; this.leaves = [0, 1].map(() => ({ panel: mk(D.any), skin: mk(D.any), window: mk(D.any, 65), pane: mk(D.any, 65), trim: mk(a), card: mk(a), M: new THREE.Matrix4(), sh: [0, 1].map(() => { const x = new THREE.Mesh(D.stub, D.e.shadows.depth); x.matrixAutoUpdate = false; x.frustumCulled = false; x.visible = false; D.shadow.add(x); return x; }) }));
  }
  /** Get the door of a vehicle ready ahead of time. */
  use(vis) {
    if (this.vis === vis) return this.busy; this.show(false); this.vis = vis; this.P = this.s = null; const id = vis.spec.id, seat = this.D.e.cockpit.seats[this.i]; if (!doorOf(id)) return this.busy = null;
    return this.busy = Promise.all([loadDoor(id), seat.busy, vis.ready]).then(([P]) => { if (this.vis !== vis || !vis.G) return; this.skin?.dispose(); this.glass?.dispose(); this.skin = mat({ tube: true, vs: VS, fs: FS, uniforms: { ...vis.u, uDoor: V(0) } }); this.glass = pane(vis.u); const S = this.still, set = (o, m) => o.material = m; set(S.fill, this.skin); set(S.gfill, this.glass); for (const l of this.leaves) { set(l.panel, this.skin); set(l.skin, this.skin); set(l.window, this.glass); set(l.pane, this.glass); } this.P = P; P.side(P.meta.one || 1); /* cut now, not when somebody reaches for the handle */ });
  }
  /** Which door: 1 left, -1 right. */
  side(s) {
    if (this.s === s) return; this.s = s; const P = this.P, G = this.G = P.side(s), S = this.still, C = this.D.e.cockpit.seats[this.i].G, put = (o, g) => { o.geometry = g || this.D.stub; o.visible = !!g; }, own = !!G.cab; put(S.cab, G.cab); put(S.cfill, G.cfill); put(S.fill, G.fill); put(S.gfill, G.gfill); for (const k of ['wheel', 'brake', 'shift']) put(S[k], own && C[k]);
    this.leaves.forEach((l, i) => { const g = G.leaves[i]; for (const k of ['panel', 'skin', 'window', 'pane', 'trim', 'card']) put(l[k], g?.[k]); put(l.sh[0], g?.panel); put(l.sh[1], g?.skin); l.has = !!g; });
  }
  /** Everything in its place, once a frame. */
  pose(dt) {
    const v = this.vis, d = v.door, D = doorOf(v.spec.id), M = v.root.matrixWorld, S = this.still; this.side(D.one || d.s); this.leaves.forEach((l, i) => { if (!l.has) return; const m = motion(D, d.t, this.s, i, this._d ||= new Float64Array(12)); l.M.set(m[0], m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8], m[9], m[10], m[11], 0, 0, 0, 1).premultiply(M); for (const k of ['panel', 'skin', 'window', 'pane', 'trim', 'card']) l[k].matrix.copy(l.M); for (const o of l.sh) { o.matrix.copy(l.M); o.matrixWorld.copy(l.M); } });
    for (const k of ['cab', 'cfill', 'fill', 'gfill']) S[k].matrix.copy(M); if (!this.G.cab) return; const seat = this.D.e.cockpit.seats[this.i], m = seat.m, u = seat.u, V3 = THREE.Vector3, A = this._a ||= new THREE.Matrix4(), B = this._b ||= new THREE.Matrix4(), n = (this._n ||= new V3()).set(...m.wheel.n), x = (this._x ||= new V3()).set(-1, 0, 0), y = (this._y ||= new V3()).crossVectors(n, x).normalize();
    B.makeBasis(x, y, n).setPosition(...m.wheel.c).multiply(A.makeRotationZ(seat.ang)); S.wheel.matrix.multiplyMatrices(M, B); const b = m.brake, a = b.a1; n.set(0, Math.sin(a), Math.cos(a)); x.set(1, 0, 0); y.crossVectors(n, x); B.makeBasis(x, y, n).setPosition(...b.p); S.brake.matrix.multiplyMatrices(M, B); /* pulled: the vehicle is parked */ if (m.shift) { B.makeTranslation(...m.shift.p); S.shift.matrix.multiplyMatrices(M, B); }
    u.uUp.value.set(M.elements[4], M.elements[5], M.elements[6]); u.uCarInv.value.setFromMatrix4(M).transpose(); const N = Math.max(U.uNight.value, U.uDug.value * .8); u.uDay.value.set(lerp(1.15, .62, N), lerp(1.05, .42, N), N * .55, N * .75 + .02); if (v.dash) seat.dash?.draw(v.dash, dt);
  }
  /** Swap the closed vehicle for the open one, in the view that is about to be drawn, and back. */
  show(on) {
    const v = this.vis; this.root.visible = on; if (!v?.body?.[0] || (!on && !this.on)) { this.on = on; return; } this.on = on; const G = this.G, g = v.G; v.body[0].geometry = on ? G.body : g.body[0]; if (v.glass[0]) v.glass[0].geometry = on ? G.glass : g.glass[0]; v.sb[0].geometry = on ? G.body : g.body[1] || g.body[0];
    const m = this.D.e.cockpit.seats[this.i].m, E = v.spec.cams.driver; v.u.uDoor.value = on && G.cab ? m.open ? 2 : 1 : 0; if (on) { v.u.uIn.value.set(0, E[0], E[1], E[2]); this.hide.value = v.u.uHide.value; }
  }
}
export class Doors {
  constructor(e) { this.e = e; this.group = new THREE.Group(); this.shadow = new THREE.Group(); this.stub = e.cockpit.stub; this.any = pane({}); /* stands in until the paint of a vehicle is known, and has the glass compiled before play */ this.rigs = [0, 1].map(i => new Rig(this, i)); }
  prepare(i, vis) { return this.rigs[i]?.use(vis)?.catch(e => console.warn('door', e)); }
  /** Can the door of this player's vehicle be drawn? */
  ready(i, vis) { const r = this.rigs[i]; return !!r && r.vis === vis && !!r.P; }
  update(ctx) { for (const r of this.rigs) if (r.P && r.vis.door && r.vis.shown) r.pose(ctx.dt); }
  view(i, cam, fr, ctx) { for (const r of this.rigs) { const v = r.vis; r.show(!!(r.P && r.G && v.door && v.shown && v.body?.[0]?.visible && !(ctx.v.cockpit && ctx.v.own === v))); } }
  cascade(k) { for (const r of this.rigs) for (const l of r.leaves) for (const o of l.sh) o.visible = r.on && k < 2 && l.has && o.geometry !== this.stub; }
}
export async function install(engine) { const d = new Doors(engine); engine.add(d); engine.doors = d; return d; }
