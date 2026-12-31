// What the lights under the cars dance to: how loud the beat is right now, and how many beats there have been. It listens to the bass of the radio.
// Where there is nothing to listen to (radio off, a live station that does not allow it, no sound yet) it counts for itself.
import { clamp } from './dsp.js';

const ALONE = 112 / 60 /* beats a second when it counts for itself */, SIZE = 1024;
export class Pulse {
  constructor(au) { this.au = au; this.beat = 0; this.hit = 0; this.n = 0; this.since = 0; this.gap = .52; this.top = .3; this.low = 0; this.was = 0; this.quiet = 9; }
  /** Bass of what the radio plays, 0..1, or null if nothing can be heard of it. */
  _bass() {
    const au = this.au, node = au?.music?.duckG; if (!node || au.offline || au.ctx.state !== 'running') return null; if (!this.an) { try { const a = this.an = au.ctx.createAnalyser(); a.fftSize = SIZE; a.smoothingTimeConstant = 0; a.minDecibels = -78; a.maxDecibels = -14; node.connect(a); this.d = new Uint8Array(a.frequencyBinCount); } catch { return null; } }
    this.an.getByteFrequencyData(this.d); const hz = au.ctx.sampleRate / SIZE; let s = 0, n = 0; for (let i = Math.max(1, Math.round(40 / hz)); i <= Math.round(170 / hz); i++) { s += this.d[i]; n++; } return n ? s / n / 255 : null;
  }
  /** disc: the DJ, for whoever is near enough to hear him. His beat is known. Returns itself: { beat, hit }. */
  update(dt, disc) {
    if (disc) { const b = disc.beat; this.beat = b; this.hit = Math.exp(-(b - Math.floor(b)) * 3.3); this.n = Math.floor(b); this.since = 0; return this; }
    const e = this._bass(); if (e !== null && e > .04) this.quiet = 0; else this.quiet += dt; this.since += dt;
    if (this.quiet > 1.2) { this.gap = 1 / ALONE; while (this.since >= this.gap) { this.since -= this.gap; this.n++; } this.hit = Math.exp(-this.since / this.gap * 3.3); }
    else {
      const v = e || 0; this.top = Math.max(v, this.top - dt * .05); this.low = Math.min(v, this.low + dt * .10); const k = clamp((v - this.low) / Math.max(.10, this.top - this.low), 0, 1), up = k - this.was; this.was += (k - this.was) * (1 - Math.exp(-14 * dt));
      if (up > .20 && k > .52 && this.since > Math.max(.24, this.gap * .55)) { if (this.since < 1.25) this.gap += (clamp(this.since, .30, .95) - this.gap) * .22; this.n++; this.since = 0; } else if (this.since > this.gap * 1.3) { this.n++; this.since -= this.gap; } /* a bar without a drum: carry on in time */
      this.hit = Math.max(k * k, this.hit - dt * 4);
    }
    this.beat = this.n + Math.min(.98, this.since / this.gap); return this;
  }
}
