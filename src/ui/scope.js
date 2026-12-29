// Telescopes: somebody on foot steps up to one, leans over the eyepieces and looks through. Here is what they see in there: the round picture, the keys, names on
// what stands in view, and the list of sights to find. Where a telescope points and what is in the middle of it: src/game/scope.js.
import * as THREE from 'three';
import { Lens, fovOf, glass, wind } from '../game/scope.js';
import { SIGHTS, sightsOf } from '../game/sights.js';
import { Names } from './names.js';
import { h } from './hud.js';
import { clamp, lerp, smooth, hypot2 } from '../core/math.js';

const DIP = .24, EACH = 500, ALL = { cr: 25000, stripes: 3 }, NORMAL = Math.tan(31 * Math.PI / 180); // NORMAL: half the picture one metre away, as everything is tuned for without a lens
export class Scopes {
  constructor(game) {
    this.g = game; const cv = document.getElementById('view'); cv.addEventListener('wheel', x => {
      if (game.mode !== 'roam' || game.ui.open || game.busy) return; const P = game.players, M = game.input.mouse, u = x.clientX / innerWidth, v = x.clientY / innerHeight; let i = game.afoot.lock ? M.who : game.rects.findIndex(r => u >= r[0] && u < r[0] + r[2] && v >= r[1] && v < r[1] + r[3]); if (!P[i]?.scope?.lens && !game.input.phone[i]) i = P.findIndex((p, j) => p.scope?.lens || game.input.phone[j]); if (i < 0) return; x.preventDefault(); M.who = i; M.wheel += clamp(-x.deltaY / (x.deltaMode ? 3 : 100), -1.5, 1.5);
    }, { passive: false });
  }
  get done() { const d = this.g.pf.d; return d.seen ||= []; }
  get left() { return Object.keys(SIGHTS).filter(k => !this.done.includes(k)); }
  /** Everything that could stand in the picture. */
  list() { const E = this.g.engine, V = E.vista; return this.L ||= sightsOf(this.g.world, { time: () => E.time, fair: () => (V?.fair?.value ?? 1) > .5, balloons: V?.balloons, gliders: V?.gliders, air: this.g.air }); }
  /** How far one can see in this weather, in metres. */
  far() { const W = this.g.wx; return lerp(12000, 700, smooth(0, .9, W.fog || 0)) * (1 - .6 * (W.rain || 0)) * (1 - .75 * (W.snow || 0)); }

  // ---- stepping up and stepping away
  offer(p) { const S = p.scope, w = p.foot?.w; if (!w) return null; if (S) return { text: 'Step away', go: () => this.leave(p) }; const f = w.findScope(); return f ? { text: 'Look through the telescope', go: () => this.start(p, f) } : null; }
  start(p, f = p.foot?.w.findScope()) { if (!f || p.scope || !p.foot.w.peek(f)) return false; p.scope = { at: f, lens: null, dip: null, fade: new THREE.Vector4(.012, .012, .014, 0), glass: new THREE.Vector4(), o: {}, stamp: this.g.engine.time }; return true; }
  leave(p) { const S = p.scope; if (!S || S.dip) return; if (!S.lens) { p.foot?.w.getUp(); p.scope = null; return; } this._dip(S, () => { const w = p.foot?.w; this.drop(p); if (w) { w.getUp(); const c = p.foot.cam; c.first = true; c.yaw = w.yaw; c.pitch = -.06; } this.g.fillStreets(p.i); }); }
  /** Away from it at once, whatever is going on. */
  drop(p) { const S = p.scope; if (!S) return; S.names?.clear(); S.box?.remove(); p.hud.el.classList.remove('lens'); S.lens = S.life = null; if (S.dip?.then || !S.dip) p.scope = null; }
  _dip(S, then) { S.dip = { t: 0, then }; }
  /** Eye to the glass. */
  _look(p) {
    const S = p.scope, f = S.at, g = this.g; S.lens = new Lens(g.world, f); S.lens.first(this.list().filter(s => !s.plain && s.id !== 'volcano')); S.life = null; S.names = new Names(p.hud); p.hud.el.classList.add('lens'); S.box = h('div', { class: 'tube' }, h('div', { class: 'read' }, S.b = h('b'), S.m = h('b'), S.d = h('b')), S.n = h('p')); S.ring = h('div', { class: 'aim' }); S.box.append(S.ring); p.hud.el.append(S.box);
    const I = g.input, d = g.pf.d; if ((d.peeked = (d.peeked || 0) + 1) < 4) p.hud.message('Telescope', I.lastDev === 'touch' && g.players.length < 2 ? 'Drag to aim, + and − to zoom. Hold a sight in the middle to spot it.' : `${I.hint('walk', p.i)} to aim, ${I.hint('zoom', p.i)} to zoom. Hold a sight in the middle to spot it.`, 'blue', 6500);
  }

  // ---- keys
  /** Before a player's keys reach the walker. */
  input(p, I, dt) {
    const S = p.scope, g = this.g; if (!S) return; const s = p.foot?.w.sat; if (g.mode !== 'roam' || g.race || g.versus || (!S.dip && s?.kind !== 'scope') || (S.lens && !S.dip?.then && s?.kind !== 'scope')) { this.drop(p); p.scope = null; return; }
    if (s?.kind === 'scope' && s.off && S.lens && !S.dip) this.leave(p); /* somebody drove into it */ if (!S.lens && !S.dip) { if (s.k === 'rest' && !s.off) this._dip(S, () => this._look(p)); return; }
    if (S.lens && !S.dip?.then) {
      if (I.hit.action || I.hit.foot || I.hit.sit || I.hit.jump || I.hit.reset) { g.audio.play('ui_back'); this.leave(p); } else {
        const L = S.lens; L.update(dt, { x: clamp(I.mx + I.lx, -1, 1), y: clamp(I.my - I.ly, -1, 1), turn: I.turn, zoom: clamp(I.glance + (I.zoom || 0), -1, 1), notch: I.notch }); this._life(p, S, dt); const got = L.seek(dt, this.list(), this.done, this.far()); if (got) this._found(p, got);
      }
    }
    I.steer = I.throttle = I.brake = I.hand = I.look = I.glance = I.lx = I.ly = I.mx = I.my = I.run = I.zoom = I.notch = 0; I.turn = null; I.hit = {}; I.horn = I.resetHeld = false;
  }
  _found(p, s) {
    const g = this.g, d = this.done; d.push(s.id); const n = Object.keys(SIGHTS).filter(k => d.includes(k)).length, m = Object.keys(SIGHTS).length, all = n === m && !g.pf.d.seenAll; g.input.rumble(p.i, .05, .2, 90); if (all) { g.pf.d.seenAll = 1; g.pf.d.stripes += ALL.stripes; g.refreshMarkers(); } g.pf.pay(EACH + (all ? ALL.cr : 0)); g.audio.play(all ? 'finish_win' : 'cone');
    p.hud.message(s.t, `${SIGHTS[s.id][1]}. Sight ${n} of ${m}, ${EACH} cr`, 'brown', 4200); if (all) p.hud.message('You have spotted them all', `${ALL.stripes} stripes and ${ALL.cr.toLocaleString('en-US')} cr`, 'yellow', 7000);
  }
  /** What else can be done, for the line at the bottom. */
  keys(p) { const I = this.g.input; return p.scope?.lens ? [{ key: I.hint('zoom', p.i), text: 'Zoom' }] : []; }

  // ---- the street that is being looked at is alive, wherever it is
  /** Where the cars and people of somebody at a telescope are. */
  eye(p) { const L = p.scope?.life; return L && { x: L[0], z: L[1], fx: 0, fz: 0, v: 0, min: L[2] }; }
  _life(p, S, dt) { const L = S.lens, A = L.at, W = L.wide, l = S.life; if (W > 900 || (l && hypot2(l[0] - A[0], l[1] - A[2]) < Math.max(30, W * .15))) { if (l) l[2] = Math.min(W * .9, 260); return; } if (L.still < .12 && !(l && hypot2(l[0] - A[0], l[1] - A[2]) < 60)) return; const jump = !l || hypot2(l[0] - A[0], l[1] - A[2]) > 130; S.life = [A[0], A[2], Math.min(W * .9, 260)]; if (jump) this.g.fillStreets(p.i, true); }

  // ---- the picture
  /** Take over a player's view while they look through. */
  view(p, i, o, dt, aspect) {
    const S = p.scope, g = this.g; if (!S || (!S.lens && !S.dip)) return; if (!p.foot) { this.drop(p); p.scope = null; return; } const D = S.dip; if (D) { D.t += dt; if (D.then && D.t >= DIP) { const f = D.then; D.then = null; f(); o.cut = true; g.engine.cars.cut(i); if (!S.lens && p.foot) { g.afoot.aim(p, 1e-4, aspect); const v = p.v; o.pos.set(v.x, v.y, v.z); o.target.set(v.tx, v.ty, v.tz); o.up.set(...v.up); o.fov = v.fov; o.near = v.near; } } S.fade.w = clamp(D.then ? D.t / DIP : 2 - D.t / DIP, 0, 1); o.fade = S.fade; if (D.t >= DIP * 2) { S.dip = null; if (!S.lens && p.scope === S) p.scope = null; } }
    const L = S.lens; if (!L) return; const t = g.engine.time, T = L.tall, a = T * .0022, yaw = L.yaw + a * (Math.sin(t * 1.9) + .6 * Math.sin(t * 3.1 + 1)), pit = L.pitch + a * (Math.sin(t * 2.3 + 2) + .5 * Math.sin(t * 4.1)), c = Math.cos(pit), W = L.wide * aspect; // nobody holds it perfectly still
    o.pos.set(...L.p); o.target.set(L.p[0] + Math.sin(yaw) * c * 50, L.p[1] + Math.sin(pit) * 50, L.p[2] + Math.cos(yaw) * c * 50); o.up.set(0, 1, 0); o.fov = fovOf(L.M); o.near = clamp(L.d * .008, .3, 24); (S.v ||= new THREE.Vector3()).set(...L.at); o.focus = S.v; o.radii = [clamp(W * .35, 20, 120), clamp(W * .7, 72, 300), clamp(W * 1.2, 300, 700)];
    o.own = null; o.foot = true; o.blur = 0; o.vignette = 0; o.hide = p.foot.w; o.enter = null; o.cockpit = false; o.dash = undefined; const G = glass(aspect); S.glass.set(G.r, G.gap, .008, 1); o.lens = { at: S.v, zoom: NORMAL / Math.tan(o.fov * Math.PI / 360), glass: S.glass }; this._labels(p, S, dt, aspect);
  }
  _labels(p, S, dt, aspect) {
    const L = S.lens, g = this.g, near = {}, put = []; for (const n of L.names || []) { const b = near[n.s.id]; if (n.s.id && (!b || n.off < b.off)) near[n.s.id] = n; }
    for (const n of L.names || []) { const { s, q } = n, T = L.tall, up = s.up / (q.d * T), x = .5 + q.x / aspect, y = .5 - q.y - Math.min(up, .2); put.push({ id: s.k, t: s.plain || n.found ? s.t : '?', d: q.d, x, y, r: q.d, on: q.ok && n.big && (s.plain || near[s.id] === n) && (y > .27 || Math.abs(q.x) > .42) /* clear of the numbers */ && hypot2(Math.max(0, Math.abs(q.x) - S.glass.y), Math.max(Math.abs(q.y), q.y + up + .1)) < S.glass.x * .95 }); }
    S.names.draw(put, dt, g.pf.set.units === 'mph'); const set = (k, e, v) => { if (S.o[k] !== v) e.textContent = S.o[k] = v; }, m = Object.keys(SIGHTS).length; set('b', S.b, wind(180 - L.yaw * 180 / Math.PI)); set('m', S.m, `×${L.M < 9.95 ? L.M.toFixed(1) : Math.round(L.M)}`); set('d', S.d, L.far < 9000 ? g.afoot.far(L.far) : ''); set('n', S.n, `${m - this.left.length} of ${m} sights spotted`); const k = Math.round(L.got * 40) / 40; if (S.o.k !== k) { S.o.k = k; S.ring.style.setProperty('--k', k); S.ring.classList.toggle('on', k > .04); }
  }
}
