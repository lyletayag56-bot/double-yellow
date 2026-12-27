// The car radio: three stations streamed through one <audio> element, and a seamless bed for menus and the garage.
import { STATIONS, MENU_LOOP } from './stations.js';
import { clamp } from './dsp.js';

export class Radio {
  constructor(au) {
    this.au = au; this.stations = STATIONS; this.station = -1; this.index = 0; this.menu = false; this.ducked = 0; this.level = 0; this.listeners = new Set(); this.fails = 0;
    this.order = STATIONS.map(s => Math.floor(Math.random() * s.tracks.length)); this.turn = 0;
  }
  /** Build the graph. Runs inside the unlock gesture, so phones let the element play later on. */
  _start() {
    const au = this.au, c = au.ctx; if (this.gain) return;
    this.duckG = c.createGain(); this.duckG.connect(au.bus.music); this.gain = c.createGain(); this.gain.gain.value = 0; this.gain.connect(this.duckG);
    this.bedG = c.createGain(); this.bedG.gain.value = 0; this.bedG.connect(this.duckG); this.duckG.gain.value = 1 - this.ducked;
    if (typeof Audio !== 'undefined' && !au.offline) {
      const el = this.el = new Audio(); el.preload = 'auto'; el.loop = false; el.setAttribute('playsinline', '');
      try { if (new URL(au.base, document.baseURI).origin !== location.origin) el.crossOrigin = 'anonymous'; } catch { /* odd base, same origin assumed */ }
      try { this.node = c.createMediaElementSource(el); this.node.connect(this.gain); } catch { this.node = null; }
      el.addEventListener('ended', () => { if (this._audible()) this._step(1); });
      el.addEventListener('playing', () => { this.fails = 0; if (this._audible()) this._fade(1, 0.05); });
      el.addEventListener('error', () => { if (this.station < 0 || !el.getAttribute('src') || /silence/.test(el.src)) return; if (++this.fails > 3) { console.warn('radio: tracks will not load'); this.station = -1; this._tell(); return; } setTimeout(() => this._step(1), 600 * this.fails); });
      if (this.station >= 0) this._load(this.station); else el.src = au.base + 'assets/sfx/silence.mp3';
      const p = el.play(); if (p && p.then) p.then(() => { if (!this._audible()) el.pause(); }, () => {});
    }
    if (this.menu) this._bed(true);
    if (this._audible()) this._play();
  }
  _audible() { return this.station >= 0 && !this.menu; }
  _track(st = this.station) { const s = this.stations[st]; return s ? s.tracks[this.order[st] % s.tracks.length] : null; }
  _load(st) { const t = this._track(st); if (!this.el || !t) return true; const src = this.au.base + t.file; if (this.el.getAttribute('src') === src) return false; this.el.src = src; return true; }
  _fade(v, tau = 0.08) { if (!this.gain) return; const t = this.au.ctx.currentTime, g = this.gain.gain; this.level = v; g.cancelScheduledValues(t); g.setTargetAtTime(v, t, tau); if (!this.node && this.el) this.el.volume = clamp(v * this.au._musicLevel(), 0, 1); }
  _play(restart) { if (!this.el) return; if (!this._load(this.station) && restart) this.el.currentTime = 0; const p = this.el.play(); if (p && p.catch) p.catch(() => {}); if (!this.el.paused && this.el.readyState > 2) this._fade(1); }
  /** Fade out, burst of tuning static, then the new station fades up when it starts. */
  _switch(hiss, change) {
    const turn = ++this.turn; change(); this._tell(); if (!this.gain || !this.el) return;
    const go = () => { if (turn !== this.turn) return; if (this._audible()) this._play(true); else this.el.pause(); };
    this._fade(0, 0.035); if (hiss) this.au._fire('static', { gain: 0.5, to: this.duckG, rate: 0.9 + 0.2 * Math.random() });
    setTimeout(go, hiss ? 260 : 130);
  }
  setStation(i) {
    i = i === null || i === undefined || i < 0 ? -1 : i % this.stations.length; if (i === this.want) return this; this.want = i;
    this._switch(!this.menu && i >= 0, () => { if (i >= 0 && this.station >= 0 && i !== this.station) this.order[i]++; this.station = i; }); return this;
  }
  _step(d) { if (this.station < 0) return this; const n = this.stations[this.station].tracks.length; this._switch(false, () => { this.order[this.station] = (this.order[this.station] + d + n * 8) % n; }); return this; }
  next() { return this._step(1); }
  prev() { return this._step(-1); }
  /** 0 leaves the music alone, 1 pushes it right down. */
  duck(amount = 0) { this.ducked = clamp(+amount || 0, 0, 1) * 0.92; if (this.duckG) this.duckG.gain.setTargetAtTime(1 - this.ducked, this.au.ctx.currentTime, 0.12); return this; }
  /** Menus and garage play their own loop; the radio holds its place until you drive off. */
  setMenu(on) {
    on = !!on; if (on === this.menu) return this; this.menu = on; if (!this.gain) return this;
    this._bed(on); this.turn++;
    if (on) { this._fade(0, 0.25); const k = this.turn; setTimeout(() => { if (k === this.turn && this.menu && this.el) this.el.pause(); }, 1200); }
    else if (this.station >= 0) this._play();
    this._tell(); return this;
  }
  async _bed(on) {
    const c = this.au.ctx, t = c.currentTime; this.bedG.gain.cancelScheduledValues(t); this.bedG.gain.setTargetAtTime(on ? 0.8 : 0, t, on ? 0.5 : 0.35);
    clearTimeout(this.bedDrop); if (!on) { this.bedDrop = setTimeout(() => { if (this.bedSrc) { this.bedSrc.stop(); this.bedSrc.disconnect(); this.bedSrc = null; } }, 15000); return; } // decoded it is 26 MB, so let go of it on the road
    if (this.bedSrc || this.bedWait) return; this.bedWait = true;
    try {
      const r = await fetch(this.au.base + MENU_LOOP.file); if (!r.ok) throw new Error(r.status);
      const b = await c.decodeAudioData(await r.arrayBuffer()), s = c.createBufferSource(); s.buffer = b; s.loop = true;
      // The file carries spare bars either side of the loop, so the codec's padding never lands on the join.
      s.loopStart = MENU_LOOP.start; s.loopEnd = MENU_LOOP.start + MENU_LOOP.length; s.connect(this.bedG); s.start(0, MENU_LOOP.start); this.bedSrc = s;
    } catch (e) { console.warn('menu music unavailable', e); } finally { this.bedWait = false; }
  }
  get nowPlaying() {
    if (this.menu) return { menu: true, station: -1, stationId: 'garage', stationName: '', title: MENU_LOOP.title, artist: MENU_LOOP.artist };
    if (this.station < 0) return null; const s = this.stations[this.station], t = this._track();
    return { menu: false, station: this.station, stationId: s.id, stationName: s.name, dj: s.dj, title: t.title, artist: t.artist, seconds: t.seconds, position: this.el ? this.el.currentTime : 0 };
  }
  onChange(cb) { this.listeners.add(cb); return () => this.listeners.delete(cb); }
  _tell() { const n = this.nowPlaying; for (const f of this.listeners) try { f(n); } catch (e) { console.warn(e); } }
  _suspend() { if (this.el && !this.el.paused) { this.el.pause(); this.held = true; } }
  _resume() { if (this.held && this._audible()) this._play(); this.held = false; }
}
