// Everything you hear. Construct once, call unlock() from a click or key press, then drive it from the game loop:
//   audio.setListeners([...]) and voice.update(...) once per frame; play(), setAmbience() and music whenever.
// Every call is safe before unlock, without Web Audio, or if the browser blocks sound: nothing throws, nothing plays.
import { Builder } from './builder.js';
import { LAYOUT_IDS, BANK_IDS, SHOT_IDS, LOOP_IDS } from './jobs.js';
import { LAYOUTS, eventsPerRev } from './engines.js';
import { EngineVoice, TyreVoice, PlaneVoice, PlaceVoice, gainNode } from './voices.js';
import { Party } from './party.js';
import { Radio } from './music.js';
import { clamp, smooth, SR } from './dsp.js';

const AMBIENCE = { wind: 0.5, birds: 0.6, sea: 0.7, city: 0.55, crickets: 0.45, rain: 0.8, crowd: 0.75 };
const UI = new Set(['ui_move', 'ui_select', 'ui_back', 'ui_error', 'buy', 'spray', 'wrench', 'page', 'count', 'go', 'checkpoint', 'lap', 'finish_win', 'finish_ok', 'event_fail', 'stripe', 'cone', 'flow_bank', 'flow_lost', 'camera', 'rewind']);
const HIDDEN = /^(pop\d|static|bov|flutter|clunk)$/;
// Places with an echo: how long it lasts in seconds, how bright it is, how loud, and when the first few walls answer.
const ROOMS = { tube: [2.3, 0.50, 0.62, [0.029, 0.047, 0.071, 0.098, 0.133]], mine: [1.0, 0.22, 0.50, [0.021, 0.037, 0.052]], cave: [3.8, 0.24, 0.85, [0.085, 0.131, 0.190, 0.262]], glass: [1.7, 0.62, 0.46, [0.024, 0.041, 0.060, 0.083]] };
// Shortest gap between two starts of the same sound, so a pile-up of contacts cannot stack into noise.
const GAP = { step_wood: 0.06, impact_light: 0.06, impact_heavy: 0.12, scrape: 0.34, smash_wood: 0.05, smash_metal: 0.07, glass: 0.09, splash: 0.2, near_miss: 0.12, ui_move: 0.03, flow_bank: 0.1, puddle: 0.13, stone_1: 0.05, stone_2: 0.05, stone_3: 0.05, step_hard: 0.06, step_dirt: 0.06, step_grass: 0.06, step_snow: 0.06, step_water: 0.09 };
// Slider positions the game starts with, and what each bus is worth at full slider.
const LEVELS = { master: 1, engine: 0.8, sfx: 0.8, music: 0.7, ambience: 0.7, ui: 0.8 };
const TRIM = { master: 1, engine: 1.15, sfx: 1.0, music: 1.5, ambience: 1.35, ui: 0.95 };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], ZERO = [0, 0, 0];
const v3 = (v, d = ZERO) => (v && Number.isFinite(v[0] + v[1] + v[2]) ? v : d);

export const SOUND_NAMES = SHOT_IDS.filter(n => !HIDDEN.test(n));
export { LAYOUT_IDS, eventsPerRev };

export class AudioEngine {
  /** base: folder that holds assets/. context: supply your own (tests pass an OfflineAudioContext). workers: 0 builds on the main thread. */
  constructor({ base = './', context = null, workers = 2 } = {}) {
    this.base = base.endsWith('/') ? base : base + '/'; this.ctx = null; this.given = context; this.offline = !!context && typeof context.startRendering === 'function'; this.workers = workers;
    this.levels = { ...LEVELS }; this.listeners = [{ pos: [0, 0, 0], fwd: [0, 0, -1], up: [0, 1, 0], right: [1, 0, 0], vel: ZERO }]; this.split = 'v';
    this.shots = new Map(); this.loops = new Map(); this.banks = new Map(); this.bodies = new Map(); this.waiting = []; this.voices = new Set(); this.playing = 0; this.lastAt = new Map(); this.ambience = {}; this.bus = null; this.core = 0; this.booted = false;
    this.music = new Radio(this); this.party = new Party(this);
  }
  // ---- start-up ------------------------------------------------------------------------------------------
  /**
   * Call from a user gesture. Resolves (never rejects) once the context runs and the interface sounds are in, usually
   * well under half a second; the rest keeps building in workers. True if there is sound. Safe to call again.
   */
  async unlock() {
    if (this.ctx) { this._wake(); if (this.boot) await this.boot; return this.running; }
    try {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!this.given && !AC) return false;
      this.ctx = this.given || new AC({ latencyHint: 0.025 }); this._graph(); this.music._start(); this.party._start();
      this.boot = this._boot(); for (const f of this.waiting.splice(0)) f(); this._ambient(); await this.boot;
    } catch (e) { console.warn('audio unavailable', e); this.ctx = null; this.bus = null; return false; }
    return this.running;
  }
  get running() { return !!this.ctx && (this.offline || this.ctx.state === 'running'); }
  /** True once sound is unlocked and running. Whatever is still being synthesised simply joins in when it is done. */
  get ready() { return this.running && this.booted; }
  /** True when all effects and every engine in use are built. */
  get complete() { return this.ready && this.core >= 1 && [...this.voices].every(v => v.live !== false || v.dead); }
  /** 0..1 over everything queued so far, for a loading bar. */
  get progress() { return this.builder && this.builder.total ? this.builder.done / this.builder.total : 0; }
  /** Resolves when `complete` turns true. */
  whenReady() { return new Promise(r => { const f = () => (this.complete ? r(true) : setTimeout(f, 60)); f(); }); }
  _wake() { const c = this.ctx; if (!c || this.offline || c.state === 'running' || c.state === 'closed') return Promise.resolve(); return Promise.race([Promise.resolve(c.resume()).catch(() => {}), new Promise(r => setTimeout(r, 1200))]); }
  /** Touch screens only allow sound when the finger lifts, so keep trying on later gestures until the context runs. */
  _nag() {
    if (typeof document === 'undefined') return; const on = ['pointerup', 'touchend', 'click', 'keydown'], off = () => on.forEach(e => document.removeEventListener(e, f, true));
    const f = () => { if (!this.ctx || this.running) return off(); this.ctx.resume().then(() => { if (this.running) { off(); this.music._wake(); } }).catch(() => {}); }; on.forEach(e => document.addEventListener(e, f, true));
  }
  async _boot() {
    this.builder = new Builder({ workers: this.workers }); await this._wake(); if (!this.running) this._nag();
    if (!this.offline) this.timer = setInterval(() => this._watch(), 200);
    const ui = SHOT_IDS.filter(n => /^ui_|^count$|^page$/.test(n)), rest = SHOT_IDS.filter(n => !ui.includes(n));
    const first = Promise.all(ui.map(n => this._load(n, 1))), later = Promise.all([...rest.map(n => this._load(n, n.startsWith('pop') || n === 'static' ? 2 : 4)), ...LOOP_IDS.filter(n => !(n in AMBIENCE)).map(n => this._loop(n, 4))].map(p => p.catch(() => null)));
    for (const n in AMBIENCE) this._loop(n, 6).catch(() => {});
    later.then(() => { this.core = 1; }); // spare time goes into every other engine (about 65 MB in all); small devices only build what they drive
    if (!(globalThis.navigator && navigator.deviceMemory < 4)) for (const id of BANK_IDS) this._bank(id, 8).catch(() => {});
    await Promise.race([first, new Promise(r => setTimeout(r, 2500))]); this.booted = true;
  }
  /** Voices that stop being updated (pause menu, hidden tab, a crash in the game loop) fade out instead of droning on. */
  _watch() { const now = performance.now(); for (const v of this.voices) if (v.live !== false && v.out && !v.dead && now - v.touched > 450 && !v.asleep) v.sleep(); }
  _whenContext(f) { if (this.ctx && this.bus) f(); else this.waiting.push(f); }
  /** Build these engine layouts next, for example the grid of the coming event. */
  preload(layouts = []) { for (const id of layouts) if (LAYOUTS[id]) this._whenContext(() => this._bank(id, 1).catch(() => {})); }
  _graph() {
    const c = this.ctx, out = gainNode(c), lim = c.createDynamicsCompressor(), clip = c.createWaveShaper(), pre = gainNode(c, 0.5 * 0.82); // the compressor adds make-up gain of its own
    lim.threshold.value = -6; lim.knee.value = 6; lim.ratio.value = 12; lim.attack.value = 0.003; lim.release.value = 0.14;
    // last safety net: straight up to 0.8, then bends so the output can never pass 0.985. Input range is +-2.
    const n = 4097, curve = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1) * 2 - 1) * 2, a = Math.abs(x); curve[i] = Math.sign(x) * (a < 0.8 ? a : 0.8 + 0.185 * Math.tanh((a - 0.8) / 0.185)); }
    clip.curve = curve; out.connect(lim); lim.connect(pre); pre.connect(clip); clip.connect(c.destination);
    this.master = out; this.bus = {}; for (const k of ['engine', 'sfx', 'music', 'ambience', 'ui']) { this.bus[k] = gainNode(c, 0); this.bus[k].connect(out); }
    this._applyVolumes(0);
  }
  // ---- buffers -------------------------------------------------------------------------------------------
  _buffer(channels, sr) { const b = this.ctx.createBuffer(channels.length, channels[0].length, sr); channels.forEach((d, i) => { if (b.copyToChannel) b.copyToChannel(d, i); else b.getChannelData(i).set(d); }); return b; }
  /** One promise per sound. .value holds the finished buffer, so hot paths need not wait on a promise. */
  _ask(kind, id, pr, map, make = r => this._buffer(r.channels, r.sr), opt) {
    let p = map.get(id); if (p) { if (!p.value) this.builder.raise(kind, id, pr); return p; } if (!this.builder) return Promise.reject(new Error('audio not started'));
    p = this.builder.get(kind, id, pr, opt).then(r => { this.builder.drop(kind, id); return make(r); }); map.set(id, p); p.then(v => { p.value = v; }, () => {}); return p;
  }
  _load(name, pr) { return this._ask('shot', name, pr, this.shots); }
  _loop(name, pr = 4) { return this._ask('loop', name, pr, this.loops); }
  _body(id) { return this._ask('body', id, 2, this.bodies, undefined, { size: { i3: 0.75, i4: 0.9, v8x: 1.25, i6: 1.05, f6: 0.85, ev: 0.8 }[id] || 1 }); }
  _bank(id, pr) { return this._ask('bank', id, pr, this.banks, b => { const all = b.loops.map(l => ({ rpm: l.rpm, on: l.on, buffer: this._buffer([l.data], SR) })); return { id, on: all.filter(l => l.on), off: all.filter(l => !l.on) }; }); }
  // ---- mixer ---------------------------------------------------------------------------------------------
  setVolumes(v = {}) { for (const k in LEVELS) if (Number.isFinite(+v[k]) && v[k] !== null) this.levels[k] = clamp(+v[k], 0, 1); this._applyVolumes(0.05); }
  _gainOf(k) { return Math.pow(this.levels[k], k === 'master' ? 1.3 : 1.7) * TRIM[k]; }
  _musicLevel() { return this._gainOf('master') * this._gainOf('music'); }
  _applyVolumes(tau) { if (!this.bus) return; const t = this.ctx.currentTime, put = (p, g) => (tau ? p.setTargetAtTime(g, t, tau) : (p.value = g)); put(this.master.gain, this._gainOf('master')); for (const k in this.bus) put(this.bus[k].gain, this._gainOf(k)); this.music._level(); }
  /** One listener per viewport. layout 'v' is side by side, 'h' is top and bottom. shut: how much wall there is between this one and the sky, 0..1. */
  setListeners(list, opt = {}) {
    if (!Array.isArray(list) || !list.length) return; if (opt.layout) this.split = opt.layout === 'h' ? 'h' : 'v'; this.together = !!opt.together; /* both sit in the same car */
    this.listeners = list.slice(0, 2).map(l => { const pos = v3(l && l.pos), fwd = v3(l && l.fwd, [0, 0, -1]), up = v3(l && l.up, [0, 1, 0]), r = cross(fwd, up), m = Math.hypot(...r) || 1; return { pos, fwd, up, vel: v3(l && l.vel), right: [r[0] / m, r[1] / m, r[2] / m], shut: clamp(+(l && l.shut) || 0, 0, 1) }; });
  }
  /** Where a player's own car sits in the stereo picture. */
  _side(owner) { return this.listeners.length < 2 || this.together || this.split === 'h' || owner < 0 ? 0 : owner === 0 ? -0.42 : 0.42; }
  /** Level, pan, Doppler and dulling of something in the world, as heard by whichever listener is nearest. */
  _place(pos, vel, near = 7, far = 340) {
    pos = v3(pos); vel = v3(vel); let best = null, bd = Infinity, who = 0; this.listeners.forEach((l, i) => { const d = Math.hypot(pos[0] - l.pos[0], pos[1] - l.pos[1], pos[2] - l.pos[2]); if (d < bd) { bd = d; best = l; who = i; } });
    const rel = sub(pos, best.pos), d = Math.max(bd, 0.01), dir = [rel[0] / d, rel[1] / d, rel[2] / d], close = Math.min(1, d / near);
    const gain = near / (near + Math.max(0, d - near) * 0.9) * smooth(far, far * 0.62, d), behind = clamp(-dot(dir, best.fwd), 0, 1);
    let pan = dot(dir, best.right) * 0.85 * close; if (this.listeners.length > 1 && this.split === 'v') pan = pan * 0.5 + (who ? 0.4 : -0.4);
    const C = 343, doppler = clamp((C + clamp(dot(best.vel, dir), -150, 150)) / (C + clamp(dot(vel, dir), -150, 150)), 0.55, 1.8);
    return { gain, pan: clamp(pan, -1, 1), doppler, bright: (1 - 0.35 * behind) / (1 + d / 95), distance: d, who };
  }
  // ---- voices --------------------------------------------------------------------------------------------
  createEngine(opt) { const v = new EngineVoice(this, opt); this.voices.add(v); const end = v.dispose.bind(v); v.dispose = () => { this.voices.delete(v); end(); }; return v; }
  createTyres(owner = 0) { const v = new TyreVoice(this, owner); this.voices.add(v); const end = v.dispose.bind(v); v.dispose = () => { this.voices.delete(v); end(); }; return v; }
  /** A plane or helicopter: jet, prop, hop or heli. */
  createPlane(type) { const v = new PlaneVoice(this, type); this.voices.add(v); const end = v.dispose.bind(v); v.dispose = () => { this.voices.delete(v); end(); }; return v; }
  /** A sound that never stops at one place: water, fire. near, far: as in _place(). */
  createPlace(name, near, far) { const v = new PlaceVoice(this, name, near, far); this.voices.add(v); const end = v.dispose.bind(v); v.dispose = () => { this.voices.delete(v); end(); }; return v; }
  /** One-shot by name. Returns { stop() } or null when nothing was started. */
  play(name, { gain = 1, rate = 1, pan = 0, pos = null } = {}) {
    if (!this.running || !SHOT_IDS.includes(name)) return null; const t = this.ctx.currentTime, gap = GAP[name] || 0;
    if (gap && t - (this.lastAt.has(name) ? this.lastAt.get(name) : -9) < gap) return null; this.lastAt.set(name, t);
    let p = null; if (pos) { p = this._place(pos, null, 8, 300); if (p.gain < 0.004) return null; }
    return this._fire(name, { gain: gain * (p ? p.gain : 1), rate: rate * (/^(impact|smash|scrape|splash|glass|puddle)/.test(name) ? 0.94 + 0.12 * Math.random() : 1), pan: p ? p.pan : pan, to: UI.has(name) ? this.bus.ui : this.bus.sfx, dull: p ? p.bright : 1 });
  }
  _fire(name, { gain = 1, rate = 1, pan = 0, to, when = 0, dull = 1 }) {
    if (!this.bus || this.playing > 40 || !Number.isFinite(gain * rate * pan)) return null; const held = this.shots.get(name), c = this.ctx;
    if (!held || !held.value) { this._load(name, 0).catch(() => {}); return null; }
    const s = c.createBufferSource(), g = gainNode(c, clamp(gain, 0, 4)); s.buffer = held.value; s.playbackRate.value = clamp(rate, 0.1, 6); s.connect(g); let last = g;
    if (dull < 0.8) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 14000 * dull; f.Q.value = 0.4; last.connect(f); last = f; }
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); last.connect(p); last = p; }
    last.connect(to || this.bus.sfx); this.playing++; s.onended = () => { this.playing--; s.disconnect(); last.disconnect(); }; s.start(when);
    return { stop: () => { try { g.gain.setTargetAtTime(0, c.currentTime, 0.015); s.stop(c.currentTime + 0.09); } catch { /* finished */ } } };
  }
  // ---- echo ----------------------------------------------------------------------------------------------
  /** What the walls around the listeners give back. kind: one of ROOMS, v: 0..1, how far inside. Call as often as you like. */
  setRoom(kind, v = 0) {
    if (!this.bus || !this.ctx.createConvolver) return; const c = this.ctx, t = c.currentTime, drop = R => { this.bus.engine.disconnect(R.pre); this.bus.sfx.disconnect(R.pre); R.conv.disconnect(); R.g.disconnect(); }; let R = this.room; if (!ROOMS[kind] || !(v > 0.01)) v = 0;
    if (v && R?.kind !== kind) { if (R) { R.g.gain.setTargetAtTime(0, t, 0.25); setTimeout(() => { try { drop(R); } catch { /* gone already */ } }, 1800); } R = this.room = { kind, pre: gainNode(c, 1), conv: c.createConvolver(), g: gainNode(c, 0), v: 0, quiet: t }; R.conv.buffer = this._echo(kind); this.bus.engine.connect(R.pre); this.bus.sfx.connect(R.pre); R.pre.connect(R.conv); R.conv.connect(R.g); R.g.connect(this.master); }
    if (!R) return; if (Math.abs(v - R.v) > 0.015 || (!v && R.v)) { R.v = v; R.quiet = t; R.g.gain.setTargetAtTime(v * ROOMS[R.kind][2], t, 0.22); } if (!v && t - R.quiet > 5) { drop(R); this.room = null; }
  }
  _echo(kind) {
    const held = (this.echoes ||= new Map()).get(kind); if (held) return held; const [len, tone, , first] = ROOMS[kind], sr = this.ctx.sampleRate, n = Math.round(len * sr), b = this.ctx.createBuffer(2, n, sr);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let y = 0, z = 0; for (let i = 0; i < n; i++) { const q = i / n, a = tone * (1 - 0.75 * q); y += (Math.random() * 2 - 1 - y) * a; z += (y - z) * 0.02; d[i] = (y - z) * Math.exp(-q * 6.2) * Math.min(1, i / (0.012 * sr)) / Math.sqrt(tone); } first.forEach((t, k) => { const at = Math.round((t + (ch ? 0.0021 : 0) * (k + 1)) * sr); for (let i = 0; i < 90 && at + i < n; i++) d[at + i] += (Math.random() * 2 - 1) * 2.4 * Math.exp(-i / 22) / (1 + k * 0.55); }); }
    this.echoes.set(kind, b); return b;
  }
  // ---- places --------------------------------------------------------------------------------------------
  /** Any subset of wind birds sea city crickets rain crowd, each 0..1. Call as often as you like. */
  setAmbience(mix = {}) { for (const k in AMBIENCE) if (Number.isFinite(+mix[k]) && mix[k] !== null) (this.ambience[k] = this.ambience[k] || { v: 0, now: 0 }).v = clamp(+mix[k], 0, 1); if (this.bus) this._ambient(); }
  _ambient() {
    const c = this.ctx, t = c.currentTime;
    for (const k in this.ambience) {
      const a = this.ambience[k]; if (a.v > 0.002 && !a.src && !a.wait) {
        a.wait = true; this._loop(k, 3).then(b => {
          a.wait = false; a.g = gainNode(c, 0); a.g.connect(this.bus.ambience); a.sent = -1;
          // the same loop twice, half a turn apart and panned wide, reads as a place rather than a point
          a.src = [-0.75, 0.75].map((p, i) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = i ? 0.985 : 1.01; let o = s; if (c.createStereoPanner) { o = c.createStereoPanner(); o.pan.value = p; s.connect(o); } o.connect(a.g); s.start(0, b.duration * (i * 0.5 + 0.23 * Math.random())); s.out = o; return s; }); this._ambient();
        }).catch(() => { a.wait = false; });
      }
      if (!a.src) continue; if (Math.abs(a.v - a.sent) > 0.004 || (a.v === 0 && a.sent !== 0)) { a.sent = a.v; a.g.gain.setTargetAtTime(Math.pow(a.v, 1.4) * AMBIENCE[k] * 0.72, t, 0.7); a.quiet = t; }
      if (a.v === 0 && t - a.quiet > 6) { for (const s of a.src) { try { s.stop(); } catch { /* idle */ } s.out.disconnect(); } a.g.disconnect(); a.src = null; }
    }
  }
  // ---- life cycle ----------------------------------------------------------------------------------------
  suspend() { this.music._suspend(); this.party.el?.pause(); if (this.ctx && !this.offline && this.ctx.state === 'running') return this.ctx.suspend().catch(() => {}); return Promise.resolve(); }
  async resume() { await this._wake(); this.music._resume(); return this.running; }
  /** Tear everything down. The object cannot be used again. */
  close() { clearInterval(this.timer); for (const v of [...this.voices]) v.dispose(); this.music.setMenu(false); this.music.tune(''); if (this.builder) this.builder.close(); if (this.ctx && this.ctx.close && !this.offline) this.ctx.close().catch(() => {}); }
}
