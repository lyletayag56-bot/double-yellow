// Per-player heads-up display. Plain DOM, updated only when a value changes.
import { fmtTime, clamp } from '../core/math.js';
export const h = (t, p = {}, ...c) => { const e = document.createElement(t); for (const k in p) { const v = p[k]; if (v === undefined || v === null || v === false) continue; if (k === 'class') e.className = v; else if (k === 'on') for (const n in v) e.addEventListener(n, v[n]); else if (k === 'style') e.style.cssText = v; else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v); } for (const x of c.flat(9)) if (x !== null && x !== undefined && x !== false) e.append(x.nodeType ? x : String(x)); return e; };
export const stripes = (n, m = 3) => h('span', { class: 'stripes', title: `${n} of ${m} stripes` }, Array.from({ length: m }, (_, i) => h('i', { class: i < n ? 'y' : '' })));
export const cr = n => Math.round(n).toLocaleString('en-US') + ' cr';
const ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 >> 3 ^ 1 && n % 10) > 3 ? 0 : (n % 100 >> 3 ^ 1 && n % 10)] || 'th');
export const ordinal = ord;

export class Hud {
  constructor(root, map) {
    this.map = map; this.v = {}; const T = 14; this.el = h('div', { class: 'hud' }, this.pos = h('div', { class: 'pos' }, this.pb = h('b'), this.ps = h('span'), this.pp = h('p')), this.flow = h('div', { class: 'flow' }, h('div', {}, this.fb = h('b'), this.fe = h('em')), this.fp = h('p')), this.msg = h('div', { class: 'msg' }), this.task = h('div', { class: 'task' }), this.lights = h('div', { class: 'lights', style: 'display:none' }, h('i'), h('i'), h('i')), this.wrong = h('div', { class: 'wrong sign red', style: 'display:none' }, h('span', { class: 'big' }, 'Wrong way')), this.prompt = h('div', { class: 'prompt' }), this.mini = h('canvas', { class: 'mini' }), this.spd = h('div', { class: 'spd' }, h('div', {}, this.gear = h('span', { class: 'gear' }), this.sb = h('b'), this.su = h('small')), this.tach = h('div', { class: 'tach' }, Array.from({ length: T }, () => h('i')))), this.rw = h('div', { class: 'rw' }), this.names = h('div', { class: 'names' })); root.append(this.el); this.T = [...this.tach.children]; this.mini.width = this.mini.height = 220; this.fr = 0;
  }
  rect(r) { this.el.style.left = r[0] * 100 + '%'; this.el.style.top = r[1] * 100 + '%'; this.el.style.width = r[2] * 100 + '%'; this.el.style.height = r[3] * 100 + '%'; }
  set(k, v, f) { if (this.v[k] !== v) { this.v[k] = v; f(v); } }
  show(v) { this.set('vis', v, v => this.el.style.display = v ? '' : 'none'); }
  message(text, small, cls = '', ms = 2600) { while (this.msg.children.length > 2) this.msg.firstChild.remove(); const e = h('div', { class: 'sign ' + cls }, text, small && h('small', {}, small)); this.msg.append(e); setTimeout(() => e.remove(), ms); return e; }
  update(s) {
    const c = s.car, e = c.spec.engine, kmh = s.units === 'mph' ? c.speed * 2.23694 : c.speed * 3.6; this.set('sp', Math.round(kmh), v => this.sb.textContent = v); this.set('u', s.units, v => this.su.textContent = v === 'mph' ? 'mph' : 'km/h'); this.set('g', c.gear === -1 ? 'R' : c.speed < .4 && c.throttle < .05 ? 'N' : e.layout === 'ev' ? 'D' : c.gear, v => this.gear.textContent = v); const r = clamp((c.rpm - e.idle * .6) / (e.redline - e.idle * .6), 0, 1), n = Math.round(r * 14); this.set('t', n, v => this.T.forEach((t, i) => t.className = i < v ? (i > 11 ? 'r' : i > 9 ? 'y' : 'a') : ''));
    this.set('pos', s.pos || '', v => { this.pos.style.display = v ? '' : 'none'; if (v) this.pb.textContent = v; }); this.set('of', s.of || '', v => this.ps.textContent = v ? ` / ${v}` : ''); this.set('inf', s.info || '', v => { this.pp.textContent = ''; v.split('\n').forEach((l, i) => { if (i) this.pp.append(h('br')); this.pp.append(l); }); });
    const F = s.flow; this.set('fon', F && F.pts > 40, v => this.flow.classList.toggle('on', !!v)); if (F && F.pts > 40) { this.set('fp', Math.round(F.pts / 10) * 10, v => this.fb.textContent = v.toLocaleString('en-US')); this.set('fm', F.mult, v => this.fe.textContent = v > 1 ? '×' + v : ''); this.set('fl', F.label, v => this.fp.textContent = v || ''); }
    this.set('task', s.task || '', v => { this.task.textContent = ''; if (v) { this.task.append(v); if (s.taskNum !== undefined) this.task.append(this.tn = h('span', { class: 'num' })); } }); if (s.taskNum !== undefined && this.tn) this.set('tn', s.taskNum, v => this.tn.textContent = v); this.set('pr', s.prompt ? s.prompt.key + s.prompt.text : '', v => { this.prompt.textContent = ''; if (v) this.prompt.append(h('kbd', {}, s.prompt.key), ' ' + s.prompt.text); }); this.set('w', !!s.wrong, v => this.wrong.style.display = v ? '' : 'none'); this.set('rw', !!s.rewind, v => this.rw.classList.toggle('on', v));
    if (this.fr++ % 2 === 0 && s.mini) this.map.mini(this.mini, s.mini.x, s.mini.z, s.mini.yaw, s.mini.pts, s.mini.route, s.mini.span);
  }
  count(n) { this.lights.style.display = ''; this.lights.className = 'lights' + (n === 0 ? ' go' : ''); [...this.lights.children].forEach((l, i) => l.className = n > 0 && i <= 3 - n ? 'r' : ''); clearTimeout(this.ct); if (n === 0) this.ct = setTimeout(() => this.lights.style.display = 'none', 900); }
  flowLost() { this.flow.classList.add('lost', 'on'); clearTimeout(this.fl); this.fl = setTimeout(() => this.flow.classList.remove('lost', 'on'), 900); this.v.fon = undefined; }
  remove() { this.el.remove(); }
}
