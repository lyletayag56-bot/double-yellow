// The DJ at the car show: real songs out of a wall of loudspeakers. By the stage it is loud and full, a street further on only the bass is left.
// The nearer somebody is, the more the radio in the car gives way.
import { clamp } from './dsp.js';

const NEAR = 15, FAR = 330;
export class Party {
  constructor(au) { this.au = au; this.v = 0; this.turn = -1; }
  /** Inside the click that switches the sound on: phones only let an element play later on if it has been touched by then. */
  _start() {
    const au = this.au, c = au.ctx; if (this.el || typeof Audio === 'undefined' || au.offline) return; const el = this.el = new Audio(); el.preload = 'auto'; el.setAttribute('playsinline', ''); el.src = au.base + 'assets/sfx/silence.mp3'; this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.Q.value = .3; this.lp.frequency.value = 400; this.low = c.createBiquadFilter(); this.low.type = 'lowshelf'; this.low.frequency.value = 110; this.low.gain.value = 5; this.gain = c.createGain(); this.gain.gain.value = 0;
    try { c.createMediaElementSource(el).connect(this.low); this.low.connect(this.lp); this.lp.connect(this.gain); let o = this.gain; if (c.createStereoPanner) { this.pan = c.createStereoPanner(); o.connect(this.pan); o = this.pan; } o.connect(au.bus.music); } catch { this.el = null; return; } const p = el.play(); if (p && p.then) p.then(() => { if (/silence/.test(el.src)) el.pause(); }, () => {});
  }
  /** disc: what is on and how far (src/game/meet.js). pos: the loudspeakers. shut: 0..1, how much wall or window is in between. Returns 0..1, how much of it is heard. */
  update({ disc, pos, on, paused, shut = 0 }) {
    const au = this.au, el = this.el; if (!el || !au.bus) return 0; const P = on && !paused ? au._place(pos, null, NEAR, FAR) : null, v = P ? clamp(P.gain, 0, 1) * (1 - .55 * shut) : 0, t = au.ctx.currentTime; this.v = v;
    if (v > .004) {
      const s = disc.song; if (this.turn !== disc.turn || !el.src.includes(s.file)) { this.turn = disc.turn; if (!el.src.endsWith(s.file)) el.src = au.base + s.file; try { el.currentTime = Math.max(0, disc.t); } catch { /* not loaded yet: it is put right below */ } }
      if (el.paused) { const p = el.play(); if (p && p.catch) p.catch(() => {}); } else if (el.readyState > 2) { const d = el.currentTime - disc.t; if (Math.abs(d) > 1.5 && !el.seeking) { if (disc.t < (el.duration || s.seconds)) el.currentTime = disc.t; } else if (Math.abs(d) > .03) disc.t += d * .08; /* lamps and dancers follow what is really heard */ }
      this.lp.frequency.setTargetAtTime(clamp(17000 / (1 + (P.distance / 44) ** 2) * (1 - .82 * shut), 130, 17000), t, .12); this.pan?.pan.setTargetAtTime(P.pan * .55, t, .1);
    this.heard = performance.now(); } else if (!el.paused && performance.now() - (this.heard || 0) > 2500) el.pause(); this.gain.gain.setTargetAtTime(v * 1.15, t, .12);
    const k = clamp(v * 1.9 - .06, 0, .94); if (Math.abs(k - (this.k || 0)) > .01) { this.k = k; au.music.under(1 - k); } return v;
  }
}
