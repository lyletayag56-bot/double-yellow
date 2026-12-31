// The underglow page in the garage: every pattern as a small car seen from above with its light moving, whole looks to start from, and everything that can be set.
// What the lights do is worked out in src/game/glow.js, the same way as under the real car.
import { h } from './hud.js';
import { PATTERNS, PATTERN, READY, COLOURS, PATHS, WAYS, DRIVES, LIGHTS, Strip, settings, knobs, partner, surprise, glowOf } from '../game/glow.js';

const W = 44, H = 24 /* dots in a small picture; the browser makes them smooth */, HL = 13.4, HW = 5.0, GAMMA = new Uint8ClampedArray(1025); for (let i = 0; i < 1025; i++) GAMMA[i] = 255 * (i / 1024) ** (1 / 2.2);
const FIRST = '#1ce0ff', words = (...w) => v => w[Math.round(v * (w.length - 1))];
/** For every dot: which light is nearest, and how much of it gets there. The car drives to the right. */
const SPOT = (() => { const s = new Strip(); s.set({ glow: FIRST }, HW, HL); const L = []; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const z = x + .5 - W / 2, u = H / 2 - y - .5, q = Math.abs(u) - HW, p = Math.abs(z) - HL, out = Math.hypot(Math.max(q, 0), Math.max(p, 0)), r = out || -Math.max(q, p); L.push([Math.floor(s.spot(u, z) * LIGHTS) % LIGHTS, Math.exp(-r * r / 12) * .9 + Math.exp(-r * r / 1.1) * .8]); } return { j: L.map(l => l[0]), w: L.map(l => l[1]) }; })();

/** A small moving picture of one look. */
export class Peek {
  constructor(seed, c) { this.s = new Strip(seed); this.cv = h('canvas', { width: W, height: H }); this.g = this.cv.getContext('2d'); this.im = this.g.createImageData(W, H); for (let i = 3; i < this.im.data.length; i += 4) this.im.data[i] = 255; this.seen = true; this.look(c); }
  look(c) { this.s.set(c, .75, 1.95); this.draw(); }
  draw() { const d = this.im.data; if (!this.s.on) { for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = 14; this.g.putImageData(this.im, 0, 0); return; } const p = this.s.lights(), b = Math.min(1.5, this.s.on.bright ** .6); for (let i = 0, o = 0; o < d.length; i++, o += 4) { const j = SPOT.j[i] * 3, w = SPOT.w[i] * b * 1024; d[o] = GAMMA[Math.min(1024, p[j] * w + 5 | 0)]; d[o + 1] = GAMMA[Math.min(1024, p[j + 1] * w + 5 | 0)]; d[o + 2] = GAMMA[Math.min(1024, p[j + 2] * w + 6 | 0)]; } this.g.putImageData(this.im, 0, 0); }
}

/** ui: the menus. C: the look of the car. Returns what goes on the page, and stop() for when it closes. */
export function glowPage(ui, C) {
  const g = ui.g, s = settings(C), peeks = [], own = ['glowB', 'glowX', 'glowW', 'glowI'] /* stays when another pattern is chosen */, colours = ['glow', 'glow2', 'glowC'], pick = L => Object.fromEntries(L.filter(k => C[k] !== undefined).map(k => [k, C[k]])), was = C.glow || C.glow0 || FIRST;
  const put = o => { for (const k in o) if (o[k] === undefined) delete C[k]; else C[k] = o[k]; if (C.glow) C.glow0 = C.glow; g.pf.save(); g.relight(); }, set = (o, snd = 'ui_select') => { put(o); g.audio?.play(snd); ui.redraw(); }, whole = c => { const o = {}; for (const k in glowOf(C)) if (!own.includes(k)) o[k] = undefined; return { ...o, ...c }; };
  const same = c => { const a = settings({ ...pick(own), ...c }); return !!s && ['k', 'C', 'a', 'path', 'way', 'v', 'l', 'n', 'by'].every(k => a[k] === s[k]) && (s.C !== 2 || a.b === s.b); };
  const tile = (name, c, sel, go, note) => { const p = new Peek(peeks.length * 7 + 3, c), e = h('button', { class: 'glowt f' + (sel ? ' sel' : ''), on: { click: go } }, h('span', { class: 'pic' }, p.cv, h('i')), h('b', {}, name)); p.el = e; if (note) e._focus = () => note(name); peeks.push(p); return e; };
  const live = P => s && s.k === P.id, say = h('p', { class: 'sub glows-say' }, s ? s.P.say : 'Choose how it should move.'), swatches = (k, now, go) => h('div', { class: 'chips tight' }, COLOURS.map(c => h('button', { class: 'sw f' + (now === c ? ' sel' : ''), style: `background:${c}`, 'aria-label': c, on: { click: () => go(c) } })));
  const head = t => h('div', { class: 'big', style: 'font-size:18px;margin-top:8px' }, t), knob = knobs(C), yes = (t, k) => ui.opt(t, [false, true], () => !!C[k], v => put({ [k]: v || undefined }), ['Off', 'On']), later = f => v => { f(v); setTimeout(() => ui.redraw()); };
  const now = () => { for (const p of peeks) if (p.now) p.look(p.now()); }, slide = (t, k, get, names, o) => ui.range(t, get, v => { put({ [k]: +v.toFixed(2) }); now(); }, { step: .05, ...o, fmt: names });
  let sure = 0; const all = h('button', { class: 'chip f', on: { click: () => { const L = g.pf.d.cars; if (!sure) { sure = 1; all.textContent = `Really? All ${L.length} get this light`; g.audio?.play('ui_select'); return; } const c = glowOf(C); for (const o of L) if (o.custom !== C) { for (const k in glowOf(o.custom)) delete o.custom[k]; Object.assign(o.custom, c); g.relight(o); } g.pf.save(); g.audio?.play('buy'); sure = 0; all.textContent = `Done. All ${L.length} have it`; } } }, 'Put it on all my cars');
  const L = [
    h('div', { class: 'chips' }, h('button', { class: 'chip f' + (s ? '' : ' sel'), on: { click: () => set({ glow: null }) } }, 'Off'), h('button', { class: 'chip f' + (s ? ' sel' : ''), on: { click: () => set({ glow: was }) } }, 'On'), h('button', { class: 'chip go f', on: { click: () => set(whole(surprise(Math.random, C.glowK)), 'spray') } }, 'Surprise me')),
    head('Ready to go'), h('div', { class: 'chips glows' }, READY.map(([n, c]) => tile(n, c, same(c), () => set(whole(c), 'spray')))),
    head('How it moves'), h('div', { class: 'chips glows' }, PATTERNS.map(P => { const c = () => ({ ...pick(own), ...pick(colours), glow: was, glowK: P.id }), mine = () => ({ ...glowOf(C), glow: was }), e = tile(P.name, live(P) ? mine() : c(), live(P), () => set(whole({ ...pick(colours), glow: was, glowK: P.id })), () => { say.textContent = P.say; }); peeks.at(-1).now = live(P) ? mine : c; return e; })), say,
    s && [head('Colours'), h('div', { class: 'chips' }, [[1, 'One colour'], [2, 'Two colours'], [9, 'All colours']].map(([v, t]) => h('button', { class: 'chip f' + (s.C === v ? ' sel' : ''), on: { click: () => set({ glowC: v, ...(v === 2 && !C.glow2 ? { glow2: partner(C.glow) } : {}) }) } }, t))),
      s.C !== 9 && swatches('glow', s.a, c => set({ glow: c }, 'spray')), s.C === 2 && h('p', { class: 'sub', style: 'margin:0' }, 'and'), s.C === 2 && swatches('glow2', s.b, c => set({ glow2: c }, 'spray')),
      head('Settings'), h('div', { class: 'panel', style: 'padding:8px;display:grid;gap:2px' },
        knob.includes('V') && s.by !== 'road' && slide('Speed', 'glowV', () => settings(C).v, words('Very slow', 'Slow', 'Normal', 'Fast', 'Very fast')), slide('Brightness', 'glowB', () => C.glowB ?? .5, words('Dim', 'Soft', 'Normal', 'Bright', 'Very bright')),
        knob.includes('L') && slide('Length', 'glowL', () => settings(C).l, words('Very short', 'Short', 'Medium', 'Long', 'Very long')), knob.includes('N') && slide('How many', 'glowN', () => settings(C).n, v => String(v), { min: 1, max: 8, step: 1 }),
        knob.includes('P') && ui.opt('Path', PATHS.map(p => p[0]), () => settings(C).path, v => { put({ glowP: v }); now(); }, PATHS.map(p => p[1])), knob.includes('D') && ui.opt('Direction', WAYS.map(w => w[0]), () => settings(C).way, v => { put({ glowD: v }); now(); }, WAYS.map(w => w[1])),
        knob.includes('S') && ui.opt('Goes by', DRIVES.map(d => d[0]), () => settings(C).by, later(v => put({ glowS: v || undefined })), DRIVES.map(d => d[1])), yes('Red when you brake', 'glowX'), g.bench && yes('Lit wheels', 'glowW'), !['bike'].includes(g.disp?.car.spec.kind) && yes('Light inside, too', 'glowI')),
      h('div', { class: 'chips', style: 'margin-top:4px' }, all)]
  ];
  // the small pictures move while they can be seen
  const eye = 'IntersectionObserver' in globalThis ? new IntersectionObserver(E => { for (const e of E) { const p = peeks.find(p => p.el === e.target); if (p) p.seen = e.isIntersecting; } }) : null; for (const p of peeks) eye?.observe(p.el); let raf = 0, last = 0; const o = {};
  const loop = t => { raf = requestAnimationFrame(loop); const dt = Math.min(.1, (t - last) / 1000); if (dt < .028) return; last = t; const m = g.engine.cars.music, q = t / 1000; o.beat = m.beat; o.hit = m.hit; o.v = 13 + 7 * Math.sin(q * .6); o.revs = .20 + .80 * Math.abs(Math.sin(q * .8)) ** 1.5; o.soft = !g.pf.set.flashes; for (const p of peeks) if (p.seen) { p.s.run(dt, o); p.draw(); } }; raf = requestAnimationFrame(loop);
  return { body: L, stop: () => { cancelAnimationFrame(raf); eye?.disconnect(); }, peeks };
}
export { PATTERN };
