// Names over places in the picture, each on its own stalk so that they never cover each other.
import { h } from './hud.js';
import { clamp } from '../core/math.js';

export class Names {
  constructor(hud) { this.hud = hud; this.L = new Map(); }
  _make(q) { const d = h('small'), n = h('b', {}, q.t), e = h('div', { class: 'nm' }, h('span', {}, n, d), h('i')); this.hud.names.append(e); const l = { e, d, n, q: q.t, stalk: e.lastChild, box: e.firstChild, w: 0, h: 0, t: -9, on: false }; this.L.set(q.id, l); return l; }
  /** list: [{ id, t: the name, d: metres away, x, y: 0..1 from the top left, on: should it be read, r: the smallest goes first }]. miles: how to write distances. */
  draw(list, dt, miles) {
    const H = this.hud, W = H.el.clientWidth, Y = H.el.clientHeight, put = [], by = new Map(); for (const q of list) { by.set(q.id, q); if (!this.L.has(q.id)) this._make(q); }
    for (const [id, l] of this.L) { const q = by.get(id); l.t = q?.on ? Math.max(0, l.t) + dt : Math.min(0, l.t) - dt; if (q && l.t > -.7) put.push([q, l]); } // a new name first lets the others make room, and one that fades keeps its place
    put.sort((a, b) => a[0].r - b[0].r); /* always in the same order, so two of them never change places */ const used = []; for (const [q, l] of put) {
      if (l.q !== q.t) { l.n.textContent = l.q = q.t; l.w = 0; } const s = miles ? `${(q.d / 1609.34).toFixed(1)} mi` : `${(q.d / 1000).toFixed(1)} km`; if (l.s !== s) l.d.textContent = l.s = s; if (!l.w) { l.w = l.box.offsetWidth; l.k = l.box.offsetHeight + 7; } const x = q.x * W, y = q.y * Y, m = clamp(x, l.w / 2 + 8, Math.max(l.w / 2 + 8, W - l.w / 2 - 8)), a = m - l.w / 2 - 22, b = m + l.w / 2 + 22; /* the name stays inside the picture, its stalk stays on the place */
      let to = 24; for (let n = 0; n < 9; n++) { const u = used.find(u => a < u[1] && b > u[0] && y - to > u[2] && y - to - l.k < u[3]); if (!u) break; to = y - u[2]; } used.push([a, b, y - to - l.k, y - to]); l.h = l.on || l.t < 0 ? l.h + (to - l.h) * Math.min(1, dt * 5) : to; l.e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; l.stalk.style.height = l.h.toFixed(1) + 'px'; l.box.style.bottom = (l.h + 3).toFixed(1) + 'px'; l.box.style.left = (m - x).toFixed(1) + 'px';
    }
    for (const l of this.L.values()) { const on = l.t > .5; if (l.on !== on) { l.on = on; l.e.classList.toggle('on', on); } }
  }
  clear() { for (const l of this.L.values()) l.e.remove(); this.L.clear(); }
}
