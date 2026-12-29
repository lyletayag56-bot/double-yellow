// F3: how smoothly the game runs, how much it draws, and how much it leaves out because a house or a hill stands in front.
// Pressed again it draws the hidden things too, to compare. A third press puts it away.
import { h } from './hud.js';

const count = v => v >= 1e6 ? `${(v / 1e6).toFixed(2)} million` : Math.round(v).toLocaleString('en-US');

export class Perf {
  constructor(engine) { this.e = engine; this.mode = 0; this._zero(); this.el = h('div', { class: 'perf' }, [this.top = h('b'), this.mid = h('p'), this.low = h('p'), this.tip = h('small')]); }
  _zero() { this.t = this.n = this.calls = this.tris = this.hid = 0; }
  next() {
    this.mode = (this.mode + 1) % 3; this.e.cull = this.mode !== 2; this._zero(); if (!this.mode) return this.el.remove(); document.body.append(this.el);
    this.tip.textContent = this.mode === 1 ? 'F3: draw the hidden things too' : 'F3: close'; if (!this.top.textContent) this.top.textContent = 'Measuring'; this.low.textContent = this.mode === 1 ? '' : 'Hidden things are being drawn';
  }
  /** After every picture. dt: real seconds since the last one. */
  frame(dt) {
    if (!this.mode) return; const i = this.e.r.info.render; this.t += dt; this.n++; this.calls += i.calls; this.tris += i.triangles; this.hid += this.e.hid; if (this.t < .5) return;
    const n = this.n; this.top.textContent = `${Math.round(n / this.t)} frames a second`; this.mid.textContent = `${count(this.calls / n)} draw calls, ${count(this.tris / n)} triangles`; if (this.mode === 1) this.low.textContent = `${count(this.hid / n)} hidden things left out`; this._zero();
  }
}
