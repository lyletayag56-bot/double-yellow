// Live voices built from the synthesised loops: engines and tyres. One update() per voice per frame.
// All loops of an engine start on the same sample and take their speed from one ConstantSource, so they stay phase
// locked: moving through the rev range is a blend between loops, never a jump, and pitch is rpm times a constant.
import { LAYOUTS, bankFor, toneFor } from './engines.js';
import { clamp, lerp, smooth } from './dsp.js';

const HALF_PI = Math.PI / 2;
const ALIAS = { v8: 'v8x', cross: 'v8x', flat: 'v8f', h4: 'f4', b4: 'f4', h6: 'f6', b6: 'f6', i5: 'i6', electric: 'ev', wankel: 'rotary' };

/** An AudioParam that is only touched when its target really moves. */
class Knob {
  constructor(param, tau = 0.03, eps = 0.002) { this.p = param; this.tau = tau; this.eps = eps; this.v = param.value; }
  to(v, t, tau = this.tau) { if (!(Math.abs(v - this.v) > this.eps * Math.max(0.05, Math.abs(this.v))) && !(v === 0 && this.v !== 0)) return; this.v = v; this.p.setTargetAtTime(v, t, tau); }
}
const gainNode = (c, v = 1) => { const g = c.createGain(); g.gain.value = v; return g; };
const filter = (c, type, f, q = 0.7, g = 0) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = g; return b; };

export class EngineVoice {
  constructor(au, opt = {}) {
    const o = this.o = { layout: 'i4', redline: 7000, idle: 900, turbo: 0, supercharger: 0, loudness: 1, detail: 'full', ...opt };
    o.layout = LAYOUTS[o.layout] ? o.layout : ALIAS[o.layout] || 'i4'; o.turbo = clamp(+o.turbo || 0, 0, 1); o.supercharger = clamp(+o.supercharger || 0, 0, 1);
    o.redline = +o.redline || 7000; o.idle = Math.max(0, +o.idle || 0); this.bank = bankFor(o.layout, o.redline);
    o.tone = o.tone !== undefined && o.tone !== null && Number.isFinite(+o.tone) ? clamp(+o.tone, 0, 1) : toneFor(o.layout, o.redline, o.idle, o.turbo); o.loudness = clamp(Number.isFinite(+o.loudness) ? +o.loudness : 1, 0, 3);
    this.au = au; this.full = o.detail !== 'lite'; this.dead = false; this.live = false; this.awake = true; this.boost = 0; this.mix = 0; this.peak = 0; this.last = 0; this.hold = 0; this.popAt = 0; this.sources = []; this.touched = 0; this.asleep = false; this.drift = Math.random() * 9;
    au._whenContext(() => this._build());
  }
  _build() {
    if (this.dead) return;
    const { au, o } = this, c = au.ctx, ev = o.layout === 'ev';
    this.rpm = c.createConstantSource(); this.rpm.offset.value = o.idle; this.rpmK = new Knob(this.rpm.offset, 0.014, 0.0004);
    this.bus = gainNode(c); this.cut = gainNode(c); this.out = gainNode(c, 0); this.outK = new Knob(this.out.gain, 0.035);
    this.air = filter(c, 'lowpass', 6000, 0.5); this.airK = new Knob(this.air.frequency, 0.05, 0.01);
    this.pan = c.createStereoPanner ? c.createStereoPanner() : gainNode(c); this.panK = this.pan.pan ? new Knob(this.pan.pan, 0.06, 0.004) : null;
    this.cars = gainNode(c); // everything of this car that is not the engine note itself
    this.bus.connect(this.cut);
    if (this.full) {
      this.lim = gainNode(c); this.limDepth = gainNode(c, 0); this.limK = new Knob(this.limDepth.gain, 0.012); this.limDepth.connect(this.lim.gain);
      this.low = filter(c, 'lowshelf', 170, 0.7, lerp(4.5, -2.5, o.tone)); this.edge = filter(c, 'peaking', 2300, 0.55, lerp(-7, 7, o.tone));
      this.cut.connect(this.lim); this.lim.connect(this.low); this.low.connect(this.edge); this.edge.connect(this.air);
      this.body = null; this.air.connect(this.out);
      au._body(o.layout).then(b => { if (this.dead || !b) return; const k = c.createConvolver(); k.normalize = false; k.buffer = b; this.body = k; this.air.disconnect(); this.air.connect(k); k.connect(this.out); }).catch(() => {});
      au._loop('cutter', 2).then(b => this._add(b, this.limDepth, false)).catch(() => {});
      if (o.turbo && !ev) { this.whG = gainNode(c, 0); this.whK = new Knob(this.whG.gain, 0.05); au._loop('whistle', 3).then(b => { this.wh = this._add(b, this.whG, false); if (this.wh) this.whR = new Knob(this.wh.playbackRate, 0.06); }).catch(() => {}); this.whG.connect(this.cars); }
      if (o.supercharger && !ev) { this.blG = gainNode(c, 0); this.blK = new Knob(this.blG.gain, 0.04); au._loop('blower', 3).then(b => this._add(b, this.blG, 4000)).catch(() => {}); this.blG.connect(this.cars); }
      if (ev) { this.inG = gainNode(c, 0); this.inK = new Knob(this.inG.gain, 0.06); au._loop('inverter', 3).then(b => this._add(b, this.inG, false)).catch(() => {}); this.inG.connect(this.cars); }
      this.cars.connect(this.out);
    } else { this.cut.connect(this.air); this.air.connect(this.out); }
    this.out.connect(this.pan); this.pan.connect(au.bus.engine); this.rpm.start();
    au._bank(this.bank, this.full ? 0 : 1).then(b => this._attach(b)).catch(() => {});
  }
  /** Start a looped buffer. ref: rpm at which it plays at natural speed, or false for a free-running loop. */
  _add(buffer, to, ref, when = 0) {
    if (this.dead || !buffer) return null;
    const c = this.au.ctx, s = c.createBufferSource(); s.buffer = buffer; s.loop = true;
    if (ref) { s.playbackRate.value = 0; const k = gainNode(c, 1 / ref); this.rpm.connect(k); k.connect(s.playbackRate); }
    s.connect(to); s.start(when, ref ? 0 : Math.random() * buffer.duration); this.sources.push(s); return s;
  }
  _attach(bank) {
    if (this.dead || !bank) return;
    const c = this.au.ctx, t = c.currentTime + 0.02, pick = (l, k) => (this.full || l.length < 5 ? l : l.filter((_, i) => i % k === 1));
    const wire = l => { const g = gainNode(c, 0); g.connect(this.bus); this._add(l.buffer, g, l.rpm, t); return { lr: Math.log(l.rpm), k: new Knob(g.gain, 0.018) }; };
    this.on = pick(bank.on, 2).map(wire); this.off = (this.full ? bank.off : bank.off.filter((_, i) => i % 2 === (bank.off.length > 3 ? 1 : 0))).map(wire);
    this.live = true; if (this.state) this.update(this.state);
  }
  /** Weights for the two loops either side of this speed: equal power, or equal gain for the motor, whose loops match exactly. */
  _blend(list, lr, g, t) {
    let i = 0; const n = list.length; while (i < n - 1 && lr > list[i + 1].lr) i++;
    let x = i < n - 1 ? clamp((lr - list[i].lr) / (list[i + 1].lr - list[i].lr), 0, 1) : 0; x = clamp((x - 0.5) * 1.3 + 0.5, 0, 1);
    const p = this.bank === 'ev' ? 2 : 1, a = g * Math.cos(x * HALF_PI) ** p, b = g * Math.sin(x * HALF_PI) ** p;
    for (let j = 0; j < n; j++) list[j].k.to(j === i ? a : j === i + 1 ? b : 0, t);
  }
  /** Fade out until the next update. */
  sleep() { if (!this.out) return; this.asleep = true; this.outK.to(0, this.au.ctx.currentTime, 0.05); if (this.wnK) this.wnK.to(0, this.au.ctx.currentTime, 0.05); }
  update(s) {
    this.state = s; if (!this.live || this.dead) return; this.touched = performance.now(); this.asleep = false;
    const { au, o } = this, c = au.ctx, t = c.currentTime, dt = clamp(t - this.last, 0, 0.1); this.last = t;
    const owner = s.owner === undefined ? -1 : s.owner, rpm = clamp(+s.rpm || 0, 0, o.redline * 1.25), speed = Math.abs(+s.speed || 0);
    const throttle = clamp(+s.throttle || 0, 0, 1), load = s.load === undefined ? throttle : clamp(+s.load || 0, 0, 1);
    let place = null;
    if (owner < 0 && s.pos) {
      place = au._place(s.pos, s.vel, 7, 340);
      const hear = place.gain > 0.004 && !s.muted;
      if (hear !== this.awake) { this.awake = hear; if (hear) this.pan.connect(au.bus.engine); else { this.outK.v = 0; this.out.gain.cancelScheduledValues(t); this.out.gain.setValueAtTime(0, t); this.pan.disconnect(); } }
      if (!hear) return;
    }
    const r = clamp((rpm - o.idle) / Math.max(500, o.redline - o.idle), 0, 1.12), lr = Math.log(Math.max(120, rpm));
    // nothing idles perfectly still
    const hunt = o.layout === 'ev' ? 1 : 1 + 0.0035 * (1 - smooth(0.02, 0.2, r)) * (Math.sin(t * 2.3 + this.drift) + Math.sin(t * 3.9 + this.drift * 2));
    this.rpmK.to(rpm * hunt * (place ? place.doppler : 1), t);
    // how hard it is working, 0 coasting to 1 flat out
    let want = clamp(0.3 * throttle + 0.7 * load, 0, 1); if (t < this.hold) want = this.holdMix;
    this.mix += (want - this.mix) * (1 - Math.exp(-dt / (want > this.mix ? 0.035 : 0.055)));
    const m = smooth(0, 1, this.mix) * 0.6 + this.mix * 0.4, on = Math.sin(m * HALF_PI) * lerp(0.34, 1, Math.pow(r, 0.7)), off = Math.cos(m * HALF_PI) * lerp(0.25, 0.47, Math.pow(r, 0.8));
    this._blend(this.on, lr, on, t); this._blend(this.off, lr, off, t);
    const alive = smooth(150, 420, rpm);
    this.airK.to(clamp(lerp(2400, 9500, Math.pow(m, 0.8)) * lerp(0.6, 1.5, o.tone) * lerp(0.75, 1.35, r) * (place ? place.bright : 1), 300, 18000), t);
    this.outK.to(s.muted ? 0 : alive * o.loudness * (place ? 0.62 * place.gain : au.listeners.length > 1 ? 0.9 : 1.15), t, s.muted ? 0.02 : 0.035);
    if (this.panK) this.panK.to(place ? place.pan : au._side(owner), t);
    if (!this.full) return;

    this.limK.to(s.limiter ? -0.86 : 0, t, s.limiter ? 0.006 : 0.012);
    // turbo: spools towards the work being done, sighs when you lift
    if (o.turbo) {
      const goal = m * smooth(0.18, 0.62, r); this.boost += (goal - this.boost) * (1 - Math.exp(-dt / (goal > this.boost ? 0.32 : 0.16)));
      if (this.whK) { this.whK.to(o.turbo * 0.12 * this.boost * this.boost * (0.4 + 0.6 * m), t); if (this.whR) this.whR.to(lerp(0.45, 1.3, this.boost) * lerp(0.9, 1.1, r), t); }
      if (want < 0.25 && this.boost > 0.45 && t > (this.bovAt || 0)) { this.bovAt = t + 0.5; this._shot(this.boost > 0.8 && o.turbo > 0.6 ? 'flutter' : 'bov', 0.4 * o.turbo * this.boost, 0.9 + 0.2 * Math.random()); this.boost *= 0.35; }
    }
    if (this.blK) this.blK.to(o.supercharger * lerp(0.05, 0.42, m) * lerp(0.25, 1, r), t);
    if (this.inK) this.inK.to(0.2 * m * (1 - smooth(0.1, 0.55, r)) * smooth(0.2, 3, speed) + 0.03 * smooth(0.5, 4, speed), t);
    // unburnt fuel lights in the pipes when you lift at high revs
    if (this.mix > 0.7) this.peak = Math.max(this.peak, r);
    else if (this.mix < 0.22) {
      const d = (LAYOUTS[this.bank].pop || 0) * lerp(0.6, 1.3, o.tone); if (this.peak > 0.5 && r > 0.42 && t > this.popAt) this._crackle(d * this.peak, t); this.peak = 0;
      if (r > 0.3 && Math.random() < dt * d * 5 * r) this._shot('pop' + (1 + Math.floor(Math.random() * 6)), (0.05 + 0.16 * Math.random()) * r, 0.9 + 0.5 * Math.random()); // stray ones while coasting, never in a pattern
    }
    if (owner >= 0) this._wind(speed, owner, t);
  }
  /** Air rushing past the player's car. */
  _wind(speed, owner, t) {
    const au = this.au;
    if (!this.wnG) { const c = au.ctx; this.wnG = gainNode(c, 0); this.wnK = new Knob(this.wnG.gain, 0.12); this.wnF = filter(c, 'lowpass', 500, 0.4); this.wnFK = new Knob(this.wnF.frequency, 0.12, 0.01); this.wnG.connect(this.wnF); this.wnP = c.createStereoPanner ? c.createStereoPanner() : gainNode(c); this.wnF.connect(this.wnP); this.wnP.connect(au.bus.sfx); au._loop('rush', 3).then(b => this._add(b, this.wnG, false)).catch(() => {}); if (this.wnP.pan) this.wnPK = new Knob(this.wnP.pan, 0.06, 0.004); }
    const v = clamp(speed / 85, 0, 1.3); this.wnK.to(this.state.muted ? 0 : 0.62 * v * v, t); this.wnFK.to(350 + 5200 * v * v, t); if (this.wnPK) this.wnPK.to(au._side(owner), t);
  }
  _shot(name, gain, rate = 1, when = 0) { this.au._fire(name, { gain, rate, to: this.cars, when }); }
  _crackle(amount, t) {
    if (amount < 0.08) return; this.popAt = t + 0.6; const n = 1 + Math.floor(Math.random() * 2 + amount * 4); let at = t + 0.03 + 0.05 * Math.random();
    for (let i = 0; i < n; i++) { this._shot('pop' + (1 + Math.floor(Math.random() * 6)), (0.14 + 0.34 * Math.random()) * clamp(amount, 0.2, 1.1) * (1 - i / n * 0.5), 0.85 + 0.4 * Math.random(), at); at += 0.05 + 0.16 * Math.random(); }
  }
  /** Spark cut on the way up, a blip on the way down. The game still owns rpm. */
  shift(up = true) {
    if (!this.live || this.dead || !this.awake) return; const t = this.au.ctx.currentTime, g = this.cut.gain; if (this.o.layout === 'ev') return;
    g.cancelScheduledValues(t); g.setTargetAtTime(up ? 0.16 : 0.55, t, 0.007); g.setTargetAtTime(1, t + (up ? 0.07 : 0.045), 0.016);
    this.hold = t + (up ? 0.075 : 0.16); this.holdMix = up ? 0.1 : 0.8;
    if (!this.full) return; const s = this.state || {}, r = clamp(((+s.rpm || 0) - this.o.idle) / Math.max(500, this.o.redline - this.o.idle), 0, 1);
    this._shot('clunk', 0.22, 0.92 + 0.16 * Math.random());
    if (up && r > 0.5 && this.mix > 0.5) this._shot('pop' + (1 + Math.floor(Math.random() * 6)), 0.32 * r * lerp(0.6, 1.2, this.o.tone) * (LAYOUTS[this.bank].pop ?? 0.3) * 2, 1 + 0.25 * Math.random(), t + 0.055);
  }
  backfire() { if (!this.live || this.dead || !this.full || !LAYOUTS[this.bank].pop) return; const t = this.au.ctx.currentTime; this._shot('pop' + (1 + Math.floor(Math.random() * 6)), 0.75, 0.8 + 0.25 * Math.random(), t); if (Math.random() < 0.6) this._shot('pop' + (1 + Math.floor(Math.random() * 6)), 0.45, 0.95 + 0.3 * Math.random(), t + 0.07 + 0.07 * Math.random()); }
  dispose() {
    if (this.dead) return; this.dead = true; this.live = false; if (!this.out) return; const c = this.au.ctx, t = c.currentTime;
    this.out.gain.cancelScheduledValues(t); this.out.gain.setTargetAtTime(0, t, 0.02); if (this.wnG) this.wnG.gain.setTargetAtTime(0, t, 0.02);
    const end = () => { try { this.pan.disconnect(); if (this.wnP) this.wnP.disconnect(); for (const s of this.sources) s.disconnect(); this.rpm.disconnect(); } catch { /* already detached */ } this.sources = []; };
    for (const s of this.sources) try { s.stop(t + 0.15); } catch { /* never started */ } this.rpm.onended = end; this.rpm.stop(t + 0.16); if (!this.awake) end();
  }
}

/** A looped layer that only runs while it can be heard. */
class Layer {
  constructor(au, name, to, trim = 1) { this.au = au; this.name = name; this.to = to; this.trim = trim; this.src = null; this.quiet = 0; }
  set(gain, rate, t) {
    const c = this.au.ctx;
    if (gain > 0.0015 && !this.src && !this.wait) {
      this.wait = true; this.au._loop(this.name, 2).then(b => { this.wait = false; if (!b || this.gone) return; this.g = gainNode(c, 0); this.gk = new Knob(this.g.gain, 0.045); this.src = c.createBufferSource(); this.src.buffer = b; this.src.loop = true; this.src.connect(this.g); this.g.connect(this.to); this.src.start(0, Math.random() * b.duration); this.rk = new Knob(this.src.playbackRate, 0.06, 0.004); }).catch(() => {});
    }
    if (!this.src) return; this.gk.to(gain * this.trim, t); this.rk.to(rate, t);
    if (gain > 0.0015) this.quiet = 0; else if (!this.quiet) this.quiet = t; else if (t - this.quiet > 0.8) this.stop();
  }
  stop() { if (this.src) { try { this.src.stop(); } catch { /* idle */ } this.src.disconnect(); this.g.disconnect(); this.src = null; } this.quiet = 0; }
  end() { this.gone = true; this.stop(); }
}

const SURFACES = ['asphalt', 'dirt', 'gravel', 'grass', 'sand', 'snow', 'water'];
// how loud each surface is while rolling, how much sliding on it adds, and how its pitch moves with speed
const GROUND = { asphalt: [0.36, 0, 0.62, 1.1], dirt: [0.6, 0.75, 0.6, 0.8], gravel: [0.78, 0.8, 0.62, 0.72], grass: [0.5, 0.6, 0.6, 0.8], sand: [0.5, 0.75, 0.55, 0.75], snow: [0.46, 0.65, 0.6, 0.7], water: [0.85, 0.6, 0.6, 0.7] };

export class TyreVoice {
  constructor(au, owner = 0) { this.au = au; this.owner = owner; this.dead = false; au._whenContext(() => this._build()); }
  _build() {
    if (this.dead) return; const au = this.au, c = au.ctx;
    this.out = gainNode(c); this.outK = new Knob(this.out.gain, 0.04); this.pan = c.createStereoPanner ? c.createStereoPanner() : gainNode(c); this.panK = this.pan.pan ? new Knob(this.pan.pan, 0.06, 0.004) : null;
    this.out.connect(this.pan); this.pan.connect(au.bus.sfx);
    this.roll = {}; for (const s of SURFACES) this.roll[s] = new Layer(au, 'roll_' + s, this.out);
    this.sqA = new Layer(au, 'squeal_a', this.out); this.sqB = new Layer(au, 'squeal_b', this.out); this.scrub = new Layer(au, 'scrub', this.out); this.wet = new Layer(au, 'wet', this.out);
    this.all = [...Object.values(this.roll), this.sqA, this.sqB, this.scrub, this.wet];
  }
  sleep() { this.asleep = true; if (this.out) this.outK.to(0, this.au.ctx.currentTime, 0.05); }
  update(s = {}) {
    if (this.dead || !this.out) return; this.touched = performance.now(); this.asleep = false; const au = this.au, t = au.ctx.currentTime;
    const skid = clamp(+s.skid || 0, 0, 1), spin = clamp(+s.spin || 0, 0, 1), wet = clamp(+s.wet || 0, 0, 1), v = Math.abs(+s.speed || 0), surf = GROUND[s.surface] ? s.surface : 'asphalt';
    const slide = Math.max(skid, spin * 0.92), move = clamp(v / 45, 0, 1.4), tar = surf === 'asphalt', turn = Math.max(smooth(0.5, 7, v), spin);
    for (const n of SURFACES) { const [lv, add, r0, r1] = GROUND[n], here = n === surf; this.roll[n].set(here ? lv * Math.pow(move, 1.15) + add * slide * turn * (0.45 + 0.4 * move) : 0, r0 + r1 * clamp(v / 60 + slide * 0.25, 0, 1.3), t); }
    const dry = 1 - 0.85 * wet, sq = tar ? smooth(0.22, 0.85, slide) * dry * turn : 0, tilt = smooth(0.35, 0.95, slide) * 0.6 + smooth(6, 40, v) * 0.4;
    this.sqA.set(sq * 0.62 * (0.35 + 0.65 * tilt), 0.8 + 0.3 * slide + 0.09 * smooth(5, 45, v), t); this.sqB.set(sq * 0.4 * (1.05 - 0.6 * tilt), 0.84 + 0.22 * slide + 0.14 * spin, t);
    this.scrub.set(tar ? smooth(0.04, 0.6, slide) * turn * 0.55 * (1 - 0.4 * wet) : 0, 0.75 + 0.5 * slide, t);
    this.wet.set(tar ? wet * (0.55 * Math.pow(move, 1.3) + 0.45 * slide * turn) : 0, 0.8 + 0.35 * clamp(v / 60, 0, 1), t);
    const place = this.owner < 0 && s.pos ? au._place(s.pos, s.vel, 6, 160) : null;
    this.outK.to(s.muted ? 0 : place ? place.gain : 1, t); if (this.panK) this.panK.to(place ? place.pan : au._side(this.owner), t);
  }
  dispose() { if (this.dead) return; this.dead = true; if (!this.out) return; const c = this.au.ctx, t = c.currentTime; this.out.gain.setTargetAtTime(0, t, 0.02); const end = () => { this.all.forEach(l => l.end()); this.pan.disconnect(); }; if (typeof setTimeout === 'function' && !this.au.offline) setTimeout(end, 140); else end(); }
}
// Planes. near: up to here one is as loud as it gets, far: gone (metres). air: the wind over its wings.
// L: [loop, level at rest, level at full power, speed at rest, speed at full power, more of it ahead (+) or behind (-)].
const CRAFT = {
  jet: { near: 42, far: 2300, loud: 1.45, air: 0.5, L: [['jet_fan', 0.4, 0.5, 0.56, 1, 0.7], ['jet_roar', 0.16, 1.25, 0.72, 1.08, -0.55]] },
  prop: { near: 30, far: 1700, loud: 1.1, air: 0.3, L: [['prop', 0.5, 1, 0.66, 1, 0], ['jet_fan', 0.2, 0.12, 1.5, 1.9, 0.6], ['jet_roar', 0.05, 0.3, 0.9, 1.2, -0.4]] },
  hop: { near: 24, far: 1500, loud: 1, air: 0.25, L: [['prop', 0.5, 1, 0.74, 1.13, 0], ['jet_fan', 0.16, 0.1, 1.7, 2.1, 0.6], ['jet_roar', 0.04, 0.2, 1, 1.3, -0.4]] },
  /* a station of the cable car, and one of its cabins */ lift: { near: 11, far: 150, loud: 0.5, air: 0, L: [['lift', 1, 1, 0.6, 1, 0]] },
  cabin: { near: 9, far: 90, loud: 0.5, air: 0.55, L: [['lift_roll', 0.02, 0.95, 0.82, 1, 0], ['lift', 0.12, 0.05, 0.8, 0.8, 0]] },
  heli: { near: 26, far: 1900, loud: 1.15, air: 0.15, L: [['rotor', 0.22, 1, 0.1, 1, 0], ['jet_fan', 0.2, 0.16, 0.6, 1.6, 0.3], ['jet_roar', 0.04, 0.2, 0.9, 1.1, 0]] },
};
export class PlaneVoice {
  constructor(au, type) { this.au = au; this.P = CRAFT[type]; this.dead = !this.P; if (this.P) au._whenContext(() => this._build()); }
  _build() {
    if (this.dead) return; const au = this.au, c = au.ctx; this.out = gainNode(c, 0); this.outK = new Knob(this.out.gain, 0.06); this.air = filter(c, 'lowpass', 6000, 0.5); this.airK = new Knob(this.air.frequency, 0.12, 0.01); this.pan = c.createStereoPanner ? c.createStereoPanner() : gainNode(c); this.panK = this.pan.pan ? new Knob(this.pan.pan, 0.08, 0.004) : null;
    this.out.connect(this.air); this.air.connect(this.pan); this.pan.connect(au.bus.engine); this.L = this.P.L.map(l => new Layer(au, l[0], this.out)); this.rush = new Layer(au, 'rush', this.out);
  }
  sleep() { this.asleep = true; if (this.out) this.outK.to(0, this.au.ctx.currentTime, 0.08); }
  /** s: { pos, vel, fwd: [x, z] where its nose points, power 0..1, speed, owner: who sits in it, muted } */
  update(s) {
    if (this.dead || !this.out) return; this.touched = performance.now(); this.asleep = false; const { au, P } = this, t = au.ctx.currentTime, on = smooth(0.015, 0.16, s.power), sit = s.owner >= 0, q = sit ? null : au._place(s.pos, s.vel, P.near, P.far), g = s.muted || !on ? 0 : sit ? 0.55 : q.gain * P.loud;
    if (g < 0.003) { this.outK.to(0, t, 0.08); if (this.idle !== true) { this.idle = true; } for (const l of this.L) l.set(0, 1, t); this.rush.set(0, 1, t); return; } this.idle = false;
    const at = q && au.listeners[q.who], d = q ? Math.max(1, q.distance) : 1, ahead = q ? ((at.pos[0] - s.pos[0]) * s.fwd[0] + (at.pos[2] - s.pos[2]) * s.fwd[1]) / d : 0, shut = q ? at.shut : 0, dop = q ? q.doppler : 1;
    P.L.forEach(([, a, b, r0, r1, dir], i) => this.L[i].set((a + (b - a) * s.power ** 1.4) * on * (1 + dir * (sit ? -0.3 : ahead)), lerp(r0, r1, s.power) * dop, t)); this.rush.set(P.air * smooth(18, 70, s.speed), (0.75 + s.speed / 190) * dop, t);
    this.outK.to(g * (1 - 0.6 * shut), t); this.airK.to(sit ? 520 + 700 * s.power : clamp(15000 / (1 + d / 190) * (1 - 0.93 * shut), 260, 18000), t); if (this.panK) this.panK.to(q ? q.pan : au._side(s.owner), t);
  }
  dispose() { if (this.dead) return; this.dead = true; if (!this.out) return; this.out.gain.setTargetAtTime(0, this.au.ctx.currentTime, 0.02); const end = () => { this.L.forEach(l => l.end()); this.rush.end(); this.pan.disconnect(); }; if (typeof setTimeout === 'function' && !this.au.offline) setTimeout(end, 140); else end(); }
}
/** One loop that belongs to a place: it gets louder, brighter and wider the nearer one comes. wide: how many metres it is across, so that it stands all round somebody in the middle of it. */
export class PlaceVoice {
  constructor(au, name, near = 8, far = 200) { Object.assign(this, { au, name, near, far, dead: false }); au._whenContext(() => this._build()); }
  _build() {
    if (this.dead) return; const au = this.au, c = au.ctx; this.out = gainNode(c, 0); this.outK = new Knob(this.out.gain, 0.12); this.air = filter(c, 'lowpass', 9000, 0.4); this.airK = new Knob(this.air.frequency, 0.15, 0.01); this.pan = c.createStereoPanner ? c.createStereoPanner() : gainNode(c); this.panK = this.pan.pan ? new Knob(this.pan.pan, 0.12, 0.004) : null; this.out.connect(this.air); this.air.connect(this.pan); this.pan.connect(au.bus.ambience); this.L = new Layer(au, this.name, this.out);
  }
  sleep() { this.asleep = true; if (this.out) this.outK.to(0, this.au.ctx.currentTime, 0.12); }
  /** s: { pos, gain 0..1, rate, muted } */
  update(s) {
    if (this.dead || !this.out) return; this.touched = performance.now(); this.asleep = false; const { au } = this, t = au.ctx.currentTime, q = au._place(s.pos, null, this.near, this.far), g = s.muted ? 0 : q.gain * (s.gain ?? 1), shut = au.listeners[q.who]?.shut || 0; if (g < 0.003) { this.outK.to(0, t, 0.12); this.L.set(0, 1, t); return; }
    this.L.set(1, s.rate || 1, t); this.outK.to(g * (1 - 0.7 * shut * (s.inside ? 0 : 1)), t); this.airK.to(clamp(19000 / (1 + q.distance / 85) * (s.inside ? 1 : 1 - 0.9 * shut), 260, 18000), t); if (this.panK) this.panK.to(q.pan * clamp(q.distance / (this.near * 1.4), 0, 1), t);
  }
  dispose() { if (this.dead) return; this.dead = true; if (!this.out) return; this.out.gain.setTargetAtTime(0, this.au.ctx.currentTime, 0.03); const end = () => { this.L.end(); this.pan.disconnect(); }; if (typeof setTimeout === 'function' && !this.au.offline) setTimeout(end, 200); else end(); }
}
export { gainNode };
