// The wardrobe: players put their characters together, who stand in front of the camera meanwhile. What there is to choose is in src/game/look.js, src/ui/crew.js
// has them wear it. It opens from the title, the pause menu, the garage and the screen for two players, for each player separately.
import * as THREE from 'three';
import { h } from './hud.js';
import { LISTS, BODIES, EYES, SKINS, HAIR_COLOURS, COLOURS, LIPS, OUTFITS, RANGES, patterns, second, change, wearing, body, anybody } from '../game/look.js';
import { clamp, damp, wrapPi } from '../core/math.js';

const TABS = ['Body', 'Face', 'Hair', 'Outfits', 'Clothes', 'Extras'];
/** Where the camera is for what one is busy with: metres away, how high it is, how high it looks, angle. For somebody of 1.78 m. */
const SHOT = { all: [4.3, 1.08, .93, 28], head: [1.42, 1.66, 1.605, 24], top: [2.35, 1.42, 1.25, 30], feet: [2.2, .72, .36, 27] };
const ZOOM = ['all', 'head', 'head', 'all', 'all', 'top'], MOTIFS = ['Sunrise', 'Wave', 'Diamond', 'Bars'];
const near = (a, b) => Math.abs(a - b) < .026;

export class Wardrobe {
  constructor(game) { this.g = game; this.on = false; this.who = 0; this.tab = 0; this.turn = .30; this.want = .30; this.zoom = 'all'; this.trial = ''; this.cam = null; this.fresh = false; /* a tab that has just been opened starts with what is chosen there */ this.past = [[], []]; this.people = [null, null]; }

  // ---- the picture
  /** The figure of player i on the stage. */
  _figure(i) { return this.people[i] ||= { star: i, seed: 11 + i * 6, role: 'walker', act: 'stand', t: 0, v: 0, d: 0, hold: '', indoor: true, x: 0, y: 0, z: 0, yaw: 0, look: undefined }; }
  /** Who stands on the stage: the one who is being dressed, or beside the car on the title screen those who are about to play. */
  figures() { const g = this.g; if (!g.engine.people.stars.length) return []; if (this.on) return [this._figure(this.who)]; if (g.mode !== 'title' || !g.disp?.vis.G) return []; return (g.pair ? [0, 1] : [0]).map(i => this._figure(i)); }
  _stand(w, x, z, yaw) { w.x = x; w.z = z; w.y = this.g.world.ground(x, z, this.g.world.ground(x, z).y + 1).y; w.yaw = yaw; }
  /** The camera of the stage goes to whoever is being dressed. v: where it would be otherwise. */
  view(dt, v) {
    const g = this.g, P = g.STAGE, D = g.disp, len = D ? D.car.spec.dims.length : 4.4, V3 = THREE.Vector3; if (!this.on) { if (g.mode === 'title' && D) this._beside(dt, v); this.cam = null; return v; }
    const w = this._figure(this.who), a = P.yaw + 2.62, r = this.far = damp(this.far ?? len / 2 + 3.2, len / 2 + 3.2, 5, dt), wide = innerWidth > 800; for (const p of g.input.pads()) { const x = p.axes[2] || 0; if (Math.abs(x) > .18) this.want -= x * 2.6 * dt; } this.turn = damp(this.turn, this.want, 9, dt); this._stand(w, P.x + Math.sin(a) * r, P.z + Math.cos(a) * r, a + this.turn); w.t += dt; if (w.act === 'wave' && w.t > 1.5) { w.act = 'stand'; w.t = 0; }
    g.crew.dress(w, this.who, null, this.trial); const s = w.size || 1, S = SHOT[this.zoom], c = this.cam ||= [...SHOT.all]; for (let i = 0; i < 4; i++) c[i] = damp(c[i], S[i], 6, dt); const [d0, y, t, fov] = c, d = d0 * (wide ? 1 : 1.9) /* they only have the upper half of a narrow screen */, H = Math.tan(fov * Math.PI / 360), asp = innerWidth / innerHeight, k = wide ? H * d * asp * .44 : 0, up = wide ? 0 : -H * d * .50, b = a + .16, X = Math.cos(b), Z = -Math.sin(b), pos = new V3(w.x + Math.sin(b) * d - X * k, w.y + y * s, w.z + Math.cos(b) * d - Z * k), to = new V3(w.x - X * k, w.y + (t + up) * s, w.z - Z * k); // they stand on the right, the panel is on the left
    w.look = [w.x + Math.sin(b) * d, w.y + y * s, w.z + Math.cos(b) * d]; if (Math.abs(wrapPi(this.turn)) > 1.5) w.look = undefined; return { ...v, pos, target: to, fov, near: .1, focus: new V3(w.x, w.y + 1, w.z), radii: [3.2, 30, 200], vignette: .35 };
  }
  /** On the title screen they stand beside the car. */
  _beside(dt, v) {
    const g = this.g, D = g.disp, c = D.car, bike = c.k.bike; (g.pair ? [0, 1] : [0]).forEach(i => { const w = this._figure(i), truck = c.spec.kind === 'truck' /* seen from its other side */, side = truck ? 1 : -1, a = (c.k.hx + (bike ? .50 : .42) + (truck ? .3 : i * .82)) * side, f = truck ? -c.k.hz * .28 - i * .95 : (bike ? -.1 : Math.min(c.k.hz - .6, .55)) - i * .30, x = c.p[0] + c.l[0] * a + c.f[0] * f, z = c.p[2] + c.l[2] * a + c.f[2] * f, to = Math.atan2(v.pos.x - x, v.pos.z - z); this._stand(w, x, z, to + (i ? .22 : -.35)); w.t += dt; w.act = 'stand'; w.look = [v.pos.x, v.pos.y, v.pos.z]; g.crew.dress(w, i); });
  }

  // ---- the screen
  screen(who = 0) { this.who = who; this.tab = 0; this.want = this.turn = .30; this.zoom = 'all'; this.trial = ''; this.fresh = true; const w = this._figure(who); w.act = 'wave'; w.t = 0; delete w._ps; return () => this._draw(); }
  _draw() {
    const g = this.g, ui = g.ui, who = this.who, o = g.pf.look(who), past = this.past[who], two = g.players.length > 1 || g.pair || who > 0, save = n => { past.push(o); if (past.length > 60) past.shift(); g.pf.setLook(who, n); }, set = (n, snd = 'ui_select') => { save({ ...o, ...n }); g.audio?.play(snd); ui.redraw(); }, look = z => () => { this.trial = z === 'helmet' ? z : this.tab === 2 ? 'bare' : ''; /* try the helmet on; take the hat off to see the hair */ this.zoom = z === 'helmet' ? 'head' : z; };
    // the building blocks. Every one of them moves the camera to what it changes
    const sec = (t, z, ...x) => { const L = x.flat(9).filter(Boolean); if (!L.length) return null; const f = look(z || ZOOM[this.tab]); for (const e of L) for (const b of [e, ...e.querySelectorAll('.f')]) if (b.classList.contains('f')) b._focus = f; return [t && h('div', { class: 'big head' }, t), ...L]; };
    const chips = (vals, on, go) => h('div', { class: 'chips' }, vals.map(([v, t]) => h('button', { class: 'chip f' + (on(v) ? ' sel' : ''), on: { click: () => go(v) } }, t)));
    const list = (k, only) => chips(only ? LISTS[k].filter(q => only.includes(q[0])) : LISTS[k], v => o[k] === v, v => set({ [k]: v }));
    const yes = (k, no = 'No', yep = 'Yes') => chips([[false, no], [true, yep]], v => o[k] === v, v => set({ [k]: v }));
    const colours = (k, L = COLOURS, own) => h('div', { class: 'chips tight' }, own && h('button', { class: 'chip f' + (o[k] === null ? ' sel' : ''), on: { click: () => set({ [k]: null }) } }, own), L.map(c => h('button', { class: 'sw f' + (o[k]?.toLowerCase() === c.toLowerCase() ? ' sel' : ''), style: `background:${c}`, 'aria-label': c, on: { click: () => set({ [k]: c }) } })));
    const slide = (t, k, fmt) => { const [min, max, step] = RANGES[k]; let v = o[k]; return ui.range(t, () => v, n => { if (near(n, v) && step < 1) return; v = n; const p = g.pf.look(who); if (past.at(-1) !== o) save({ ...p, [k]: n }); else g.pf.setLook(who, { ...p, [k]: n }); }, { min, max, step, fmt }); };
    const between = (...w) => v => { const n = w.length - 1, a = (v + 1) / 2; return w[Math.round(a * n)]; }, tall = v => g.pf.set.units === 'mph' ? `${Math.floor(Math.round(v / 2.54) / 12)} ft ${Math.round(v / 2.54) % 12} in` : `${Math.round(v)} cm`, panel = (...x) => h('div', { class: 'panel', style: 'padding:8px;display:grid;gap:2px' }, x), dress = o.top === 'dress', car = 'Like my ride', T = this.tab;
    const body_ = () => [
      sec('Gender', 'all', list('sex')), sec('Body type', 'all', chips(Object.entries(BODIES).map(([k, v]) => [k, v[0]]), v => body(o) === v, v => set(BODIES[v][1]))),
      sec('Skin', 'top', h('div', { class: 'chips tight' }, SKINS.map((c, i) => h('button', { class: 'sw f' + (Math.abs(o.skin - i) < .3 ? ' sel' : ''), style: `background:${c}`, 'aria-label': `Skin tone ${i + 1}`, on: { click: () => set({ skin: i }) } })))),
      sec('Fine-tuning', 'all', panel(slide('Height', 'tall', tall), slide('Weight', 'weight', between('Very slim', 'Slim', 'Average', 'Full', 'Heavy')), slide('Muscles', 'muscle', v => between('Few', 'Some', 'Strong', 'Huge')(v * 2 - 1)), slide('Curves', 'curve', v => between('None', 'Some', 'Many')(v * 2 - 1)), slide('Age', 'age', v => between('Young', 'Grown up', 'Middle-aged', 'Old')(v * 2 - 1))))];
    const face = () => [
      sec('Eyes', 'head', h('div', { class: 'chips tight' }, Object.entries(EYES).map(([k, [t, c]]) => h('button', { class: 'sw f' + (o.eyes === k ? ' sel' : ''), style: `background:${c}`, title: t, 'aria-label': t, on: { click: () => set({ eyes: k }) } })))),
      sec('Features', 'head', panel(slide('Nose', 'nose', between('Tiny', 'Small', 'Average', 'Big', 'Huge')), slide('Jaw', 'jaw', between('Narrow', 'Slim', 'Average', 'Broad', 'Square')), slide('Mouth', 'mouth', between('Grumpy', 'Serious', 'Relaxed', 'Smiling', 'Grinning')), slide('Eyebrows', 'brows', between('Thin', 'Fine', 'Average', 'Thick', 'Bushy')))),
      sec('Beard', 'head', list('beard')), sec('Glasses', 'head', list('glasses')), sec('Lipstick', 'head', panel(slide('Colour', 'lips', v => between('None', 'A little', 'Clear', 'Strong')(v * 2 - 1))), o.lips > .05 && colours('lipC', LIPS)), sec('Freckles', 'head', yes('freckles'))];
    const hair = () => [sec('Hairstyle', 'head', list('hair')), sec('Hair colour', 'head', colours('hairC', HAIR_COLOURS))];
    const outfits = () => [h('p', { class: 'sub', style: 'margin:0' }, 'Whole outfits to start from. Change the colours and single pieces under Clothes and Extras.'), sec(null, 'all', h('div', { class: 'chips' }, OUTFITS.map(([k, t]) => h('button', { class: 'chip f' + (wearing(o, k) ? ' sel' : ''), on: { click: () => { save(change(o, k)); g.audio?.play('page'); ui.redraw(); } } }, t))))];
    const clothes = () => { const P = patterns(o.top), two_ = second(o), suit = o.top === 'suit'; return [
      sec('Top', 'top', list('top')), P.length > 1 && sec('Pattern', 'top', list('pat', P), o.pat === 'print' && chips(MOTIFS.map((t, i) => [i, t]), v => o.motif === v, v => set({ motif: v })), o.pat === 'number' && panel(slide('Your number', 'num', v => String(Math.round(v))))),
      sec(dress ? 'Dress colour' : 'Top colour', 'top', colours('topC', COLOURS, suit && 'Grey, as standard')), two_ && sec(two_, 'top', colours('patC', COLOURS, suit && car)), suit && sec('Piping', 'top', colours('trimC', COLOURS, car)), ['shirt', 'blazer', 'coat'].includes(o.top) && sec('Tie', 'top', yes('tie'), o.tie && colours('tieC')),
      dress ? sec('Length', 'all', panel(slide('Dress', 'hem', v => between('Short', 'Knee', 'Calf', 'Long')(v * 2 - 1)))) : [sec('Trousers', 'all', list('legs'), !['tights', 'skirt', 'shorts'].includes(o.legs) && list('fit'), o.legs === 'skirt' && panel(slide('Length', 'hem', v => between('Short', 'Knee', 'Calf', 'Long')(v * 2 - 1)))), sec(o.legs === 'skirt' ? 'Skirt colour' : 'Trouser colour', 'all', colours('legsC', COLOURS, o.legs === 'suit' && 'Grey, as standard'))],
      sec('Shoes', 'feet', list('shoes')), sec('Shoe colour', 'feet', colours('shoesC')), sec('Gloves', 'all', yes('gloves'), o.gloves && colours('glovesC'))]; };
    const extras = () => [
      sec('On the head', 'head', list('hat')), o.hat !== 'none' && sec({ phones: 'Headphone colour', hijab: 'Headscarf colour' }[o.hat] || 'Hat colour', 'head', colours('hatC')), sec('Helmet', 'helmet', list('helmet')), o.helmet !== 'never' && [sec('Helmet colour', 'helmet', colours('shellC', COLOURS, car)), sec('Helmet stripe', 'helmet', colours('stripeC', COLOURS, car))],
      sec('Bag', 'all', list('bag')), sec('Scarf', 'top', yes('scarf')), sec('High-visibility vest', 'top', yes('vest')), (o.bag !== 'none' || o.scarf) && sec(o.bag === 'none' ? 'Scarf colour' : o.scarf ? 'Bag and scarf colour' : 'Bag colour', 'top', colours('bagC'))];
    const rows = [body_, face, hair, outfits, clothes, extras][T](), P2 = who > 0 && g.players.length > 1, go = k => { open((T + k + TABS.length) % TABS.length); }, open = i => { this.tab = i; this.fresh = true; g.audio?.play('page'); ui.redraw(false); }, act = (t, fn, off) => h('button', { class: 'chip f', disabled: off, on: { click: fn } }, t);
    const s = h('div', { class: 'screen shade booth' }, h('div', { class: 'col wide' }, h('h2', { class: 'title' }, two ? `Player ${who + 1}’s character` : 'Your character'), h('div', { class: 'chips tabs' }, TABS.map((t, i) => h('button', { class: 'chip' + (i === T ? ' sel' : ''), on: { click: () => open(i) } }, t))), h('div', { class: 'scroll grow' }, rows),
      h('div', { class: 'chips' }, act('Surprise me', () => { save(anybody(Math.random, who)); const w = this._figure(who); w.act = 'wave'; w.t = 0; g.audio?.play('cone'); ui.redraw(); }), act('Undo', () => { const p = past.pop(); if (p) { g.pf.setLook(who, p); g.audio?.play('ui_back'); ui.redraw(); } }, !past.length), act('Done', () => ui.back()))), ui.keys([P2 ? '[ ]' : 'Q E', 'tabs'], ['Enter', 'choose'], ['T', 'turn around'], ['Esc', 'done']));
    this.on = true; if (this.fresh) { this.fresh = false; const e = s.querySelector('.scroll .f.sel') || s.querySelector('.scroll .f'); if (e) e.dataset.first = 1; } s._tab = go; s._nav = a => { if (a === 'alt') { this.want += Math.PI / 2; return true; } }; const kd = e => { if (e.code === 'KeyT' && !e.repeat) this.want += Math.PI / 2; }; addEventListener('keydown', kd);
    let d = null; s.addEventListener('pointerdown', x => { if (x.target !== s) return; d = x.clientX; s.setPointerCapture(x.pointerId); }); s.addEventListener('pointermove', x => { if (d === null) return; this.want += (x.clientX - d) * .011; this.turn = this.want; d = x.clientX; }); for (const k of ['pointerup', 'pointercancel']) s.addEventListener(k, () => d = null);
    s._off = () => { removeEventListener('keydown', kd); this.on = false; }; return s;
  }
}
