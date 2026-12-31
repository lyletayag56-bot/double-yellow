// The car radio: four island stations with real songs, music for the menus, and live stations from the internet.
// Songs run through Web Audio on two decks, so the next one starts while the last one ends. Most live streams would be silent
// in there (their servers do not allow it), so they play on an element of their own, and its volume is set by hand.
import { STATIONS, MENU, label } from './stations.js';
import { country } from './live.js';
import { clamp } from './dsp.js';

const LAP = 1.8 /* seconds that two songs overlap */, BED = .55 /* the menu music stays in the background */, LIVE = .78 /* public stations are quieter than the songs here, commercial ones louder: this is in between */;
const patience = s => clamp(6000 + 1.05e6 / (s.kbps || 96), 12000, 26000); // ms. Browsers want about 128 KB before they start a stream: after this long a station is not there
const sound = (au, el) => { el.setAttribute('playsinline', ''); el.src = au.base + 'assets/sfx/silence.mp3'; const p = el.play(); /* inside the first click, so that phones let it play later on */ if (p && p.then) p.then(() => { if (/silence/.test(el.src)) el.pause(); }, () => {}); return el; };

/** One song at a time behind a fader. */
class Deck {
  constructor(radio) {
    const { au } = radio, c = au.ctx, el = this.el = new Audio(); el.preload = 'auto'; try { if (new URL(au.base, document.baseURI).origin !== location.origin) el.crossOrigin = 'anonymous'; } catch { /* odd base, same origin assumed */ }
    this.r = radio; this.song = null; this.gain = c.createGain(); this.gain.gain.value = 0; this.gain.connect(radio.duckG); try { c.createMediaElementSource(el).connect(this.gain); this.wired = true; } catch { this.wired = false; }
    for (const [e, f] of [['playing', '_onair'], ['timeupdate', '_clock'], ['ended', '_ended'], ['error', '_broken']]) el.addEventListener(e, () => { if (this.song) radio[f](this); }); sound(au, el);
  }
  cue(song, at = 0) { const src = this.r.au.base + song.file, el = this.el; if (el.getAttribute('src') !== src) el.src = src; this.song = song; el.currentTime = at; }
  play() { const p = this.el.play(); if (p && p.catch) p.catch(() => {}); return this; }
  fade(v, tau = .06) { const g = this.gain.gain, t = this.r.au.ctx.currentTime; this.v = v; g.cancelScheduledValues(t); g.setTargetAtTime(v, t, tau); this.level(); clearTimeout(this.rest); if (!v) this.rest = setTimeout(() => this.el.pause(), 200 + tau * 4000); return this; }
  level() { if (!this.wired) this.el.volume = clamp(this.v * this.r.below * this.r.au._musicLevel(), 0, 1); }
  get left() { const d = this.el.duration; return (Number.isFinite(d) ? d : this.song.seconds) - this.el.currentTime; }
}

/** A live station. It says how it is doing: tuning, on, lost (trying again) or dead. */
class Stream {
  constructor(radio) {
    this.r = radio; this.s = null; this.v = this.to = 0; const el = this.el = new Audio(); el.preload = 'none'; el.addEventListener('playing', () => { if (this.s && this.open) { clearTimeout(this.t); this.tries = 0; this.heard = true; this.fade(1); radio._live('on'); } });
    for (const e of ['error', 'ended']) el.addEventListener(e, () => this._lost()); el.addEventListener('waiting', () => { if (this.s && this.heard) this._watch(); }); sound(radio.au, el);
  }
  start(s) { this.s = s; this.tries = 0; this.heard = false; this._dial(); }
  _dial() { this.open = true; this._watch(); this.el.src = this.s.url; const p = this.el.play(), s = this.s; if (p && p.catch) p.catch(e => { if (s === this.s && e.name !== 'AbortError') this._lost(); }); }
  _watch() { clearTimeout(this.t); this.t = setTimeout(() => this._lost(true), patience(this.s)); }
  /** A station that was playing gets four more tries, one that refused gets one, one that only kept us waiting none. */
  _lost(slow) { if (!this.s || !this.open) return; this.open = false; clearTimeout(this.t); if (this.tries++ < (this.heard ? 4 : slow ? 0 : 1)) { this.r._live(this.heard ? 'lost' : 'tuning'); this.t = setTimeout(() => this._dial(), 900 * this.tries); } else { this.stop(); this.r._live('dead'); } }
  stop() { if (!this.s) return; this.s = null; clearTimeout(this.t); clearInterval(this.run); this.run = 0; this.v = this.to = 0; this.el.pause(); this.el.removeAttribute('src'); this.el.load(); }
  fade(v) { this.to = v; this.run ||= setInterval(() => { this.v += clamp(this.to - this.v, -.12, .12); this.level(); if (this.v === this.to) { clearInterval(this.run); this.run = 0; } }, 30); }
  level() { try { this.el.volume = clamp(this.v * this.r.near * this.r.below * this.r.au._musicLevel() * LIVE, 0, 1); } catch { /* some phones keep the volume to themselves */ } }
}

export class Radio {
  constructor(au) {
    this.au = au; this.stations = STATIONS; this.known = new Map(STATIONS.map(s => [s.id, s])); this.kept = []; this.id = ''; this.home = 'lantern'; this.phase = 'off'; this.menu = false; this.away = false; this.near = 1; this.below = 1; this.turn = 0; this.band = null; this.way = 1; this.hops = 0; this.silent = new Set(); this.skips = 0; this.fails = 0; this.listeners = new Set();
    // where each station is in its songs, and since when: they play on while nobody listens, like real ones
    this.place = Object.fromEntries([...STATIONS, MENU].map(s => { const i = s === MENU ? 0 : Math.floor(Math.random() * s.tracks.length); return [s.id, { i, at: s === MENU ? 0 : s.tracks[i].seconds * .4 * Math.random(), t: performance.now() }]; }));
  }
  // ---- stations
  find(id) { return this.known.get(id) || null; }
  learn(...list) { for (const s of list.flat()) if (s && s.id && !this.known.has(s.id)) this.known.set(s.id, s); return this; }
  /** Live stations the player kept: they join the island's when you go through the stations. */
  keep(list) { this.kept = list; return this.learn(list); }
  get list() { return [...STATIONS, ...this.kept]; }
  get station() { return this.find(this.id); }
  /** What "next station" goes through: the island's, the kept ones and off (null), or the live ones that shared the dial with this one (`band`). */
  get dial() { return this.band?.length > 1 && this.station?.live ? this.band : [...this.list, null]; }
  /** The next one along a list, past those that gave no signal (`silent`). */
  along(L, i, d) { const n = L.length; for (let k = 0; k < n; k++) { i = (i + d + n) % n; if (!L[i] || !this.silent.has(L[i].id)) break; } return L[i]; }
  _place(id) { const p = this.place[id], L = this.find(id).tracks, now = performance.now(); let t = p.at + (now - p.t) / 1000; while (t > L[p.i].seconds - 6) { t -= L[p.i].seconds; p.i = (p.i + 1) % L.length; } p.at = Math.max(0, t); p.t = now; return p; }
  _leave() { const s = this.station, d = this.next || this.now; if (s && !s.live && d && !this.menu) Object.assign(this.place[s.id], { at: d.el.currentTime, t: performance.now() }); }

  // ---- start-up
  /** Build the graph. Runs inside the unlock gesture. */
  _start() {
    const au = this.au, c = au.ctx; if (this.duckG) return; this.duckG = c.createGain(); this.duckG.connect(au.bus.music);
    if (typeof Audio === 'undefined' || au.offline) return; this.decks = [new Deck(this), new Deck(this)]; this.bed = new Deck(this); this.stream = new Stream(this); this.now = this.next = null;
    const ms = globalThis.navigator?.mediaSession; if (ms) for (const k of ['play', 'pause', 'nexttrack', 'previoustrack']) try { ms.setActionHandler(k, () => this.remote?.(k)); } catch { /* not on this browser */ }
    if (this.menu) this._menu(true); else if (this.id) this._go(false);
  }
  /** Sound was blocked until now: carry on with whatever should be playing. */
  _wake() { if (!this.decks) return; if (this.menu) this.bed.play(); else if (this.id) { if (this.now) this.now.play(); else this._go(false); } }

  // ---- changing station and song
  /** '' switches the radio off. */
  tune(id, hop) {
    const s = this.find(id); id = s ? s.id : ''; if (id === this.id && this.phase !== 'dead') return this; if (!hop) this.hops = 3; if (s && !s.live) this.band = null; this._leave(); this.id = id; this.near = 1; this.phase = s ? 'tuning' : 'off'; if (s && !s.live) { this.home = id; this._place(id); } this._tell(); this._go(true); return this;
  }
  /** Fade out, a burst of tuning static, then the station. */
  _go(hiss) {
    const turn = ++this.turn, s = this.station; clearTimeout(this.back); if (!this.decks || this.menu || this.away) return; this._hush(.035); if (hiss && s) this.au._fire('static', { gain: .5, to: this.duckG, rate: .9 + .2 * Math.random() });
    clearTimeout(this.timer); this.timer = setTimeout(() => { if (turn !== this.turn || this.held || this.menu) return; if (!s) return; if (s.live) { this.rustle(.16); this.stream.start(s); } else this._song(); }, s?.live ? 420 : hiss ? 240 : 60);
  }
  _hush(tau) { for (const d of this.decks) if (d.v) d.fade(0, tau); else d.el.pause(); this.now = this.next = null; this.cued = -1; this.stream.stop(); this.rustle(0); }
  _song() { const p = this._place(this.id), d = this.next || this.decks.find(d => d !== this.now), s = this.station; clearTimeout(d.rest); this.next = d; d.cue(s.tracks[p.i], p.at); d.play(); }
  /** Another song. Live radio plays what it plays: then this answers false. */
  skip(d = 1) {
    const s = this.station; if (!s || s.live) return false; const p = this.place[s.id], n = s.tracks.length; p.i = (p.i + d + n) % n; p.at = 0; p.t = performance.now(); this.skips++; this.cued = -1; this._tell(); if (this.decks && !this.menu && !this.away) { this.now?.fade(0, .1); this._song(); } return true;
  }

  // ---- what the decks report
  _onair(d) {
    if (d === this.bed) { if (this.menu) d.fade(BED, .4); return; } const s = this.station; if (!s || s.live || this.menu || this.away) { d.el.pause(); return; }
    if (d === this.next) { this.now = d; this.next = null; this.cued = -1; this.fails = 0; this.phase = 'on'; d.fade(Math.max(this.near, .001), .04); this._tell(); } else if (d === this.now) d.fade(Math.max(this.near, .001), .05); else if (!d.v) d.el.pause();
  }
  _clock(d) {
    if (d !== this.now || this.menu || this.next) return; const s = this.station, p = this.place[s.id], left = d.left; if (left > 16) return; const o = this.decks.find(x => x !== d), i = (p.i + 1) % s.tracks.length;
    if (this.cued !== i) { this.cued = i; clearTimeout(o.rest); o.cue(s.tracks[i]); } /* load it in time, start it while this one ends */ if (left < LAP) this._advance();
  }
  _advance() { const s = this.station, p = this.place[s.id], o = this.decks.find(x => x !== this.now); p.i = (p.i + 1) % s.tracks.length; p.at = 0; p.t = performance.now(); this.next = o; o.cue(s.tracks[p.i]); o.play(); }
  _ended(d) { if (d === this.bed) { const p = this.place.menu; p.i = (p.i + 1) % MENU.tracks.length; d.cue(MENU.tracks[p.i]); d.play(); this._tell(); } else if (d === this.now && !this.next && !this.menu) this._advance(); }
  _broken(d) { if (d === this.bed || d !== this.next) return; if (++this.fails > 3) { console.warn('radio: songs will not load'); this.fails = 0; this.tune(''); return; } const turn = this.turn; setTimeout(() => { if (turn === this.turn && this.next === d) { const p = this.place[this.id]; p.i = (p.i + 1) % this.station.tracks.length; p.at = 0; p.t = performance.now(); this._song(); } }, 600 * this.fails); }
  _live(phase) {
    const turn = this.turn; this.phase = phase; if (phase === 'on') { this.hops = 3; this.silent.delete(this.id); } else if (phase === 'dead') this.silent.add(this.id); this.rustle(phase === 'on' ? 0 : phase === 'dead' ? .10 : .16); this._tell(); if (phase !== 'dead' || turn !== this.turn) return;
    this.back = setTimeout(() => { if (turn !== this.turn || this.phase !== 'dead') return; this.rustle(0); if (!this.stay) this.moveOn(); }, this.band && this.hops ? 1300 : 4000); // while somebody is choosing stations, it waits for them
  }
  /** This station is not there: on to the next live one, like a seek button, and after a few of those back to the island. */
  moveOn() { const L = this.dial; if (L === this.band && this.hops-- > 0) { const s = this.along(L, L.findIndex(s => s.id === this.id), this.way); if (s && s.id !== this.id) return this.tune(s.id, true); } return this.tune(this.home); }
  /** The rustle between stations, 0..1. */
  rustle(v) {
    if (!this.duckG || (!this.noise && !v)) return; const c = this.au.ctx; if (!this.noise) {
      const n = c.sampleRate * 2, b = c.createBuffer(1, n, c.sampleRate), x = b.getChannelData(0), s = c.createBufferSource(), f = c.createBiquadFilter(); for (let i = 0; i < n; i++) x[i] = (Math.random() * 2 - 1) * (.72 + .28 * Math.sin(i / n * Math.PI * 14)) + (Math.random() < .0004 ? 2.4 * (Math.random() - .5) : 0);
      s.buffer = b; s.loop = true; f.type = 'bandpass'; f.frequency.value = 2300; f.Q.value = .55; this.noise = c.createGain(); this.noise.gain.value = 0; s.connect(f); f.connect(this.noise); this.noise.connect(this.duckG); s.start();
    } this.noise.gain.setTargetAtTime(v * .5, c.currentTime, .05);
  }
  /** A finger on the dial: 1 is right on the station, 0 between two of them. */
  drift(near) { if (Math.abs(near - this.near) < .01) return; this.near = near; if (this.now) this.now.fade(Math.max(near, .001), .03); this.stream?.level(); this.rustle((1 - near) * .42); }

  /** Something louder is going on outside: 1 is the full radio, 0 none of it. */
  under(k) { this.below = k; if (!this.duckG) return; this.duckG.gain.setTargetAtTime(k, this.au.ctx.currentTime, .25); this._level(); }

  // ---- the car, menus, volume, life cycle
  /** Nobody sits in a car any more: the radio goes off with the engine. With the next driver the same station comes on, at the very place in the song where it stopped. */
  setAway(on) {
    on = !!on; if (on === this.away) return this; if (on) this._leave(); this.away = on; const s = this.station; if (!on) { if (s && !s.live) this.place[s.id].t = performance.now(); if (!this.menu) this.phase = s ? 'tuning' : 'off'; }
    if (this.decks && !this.menu) { if (on) { this.turn++; clearTimeout(this.timer); clearTimeout(this.back); this._hush(.09); } else this._go(false); } this._tell(); return this;
  }
  _level() { if (!this.decks) return; for (const d of [...this.decks, this.bed]) if (d.song) d.level(); this.stream.level(); }
  /** Menus and garage have songs of their own. */
  setMenu(on) { on = !!on; if (on === this.menu) return this; if (on) this._leave(); this.menu = on; if (this.decks) this._menu(on); this._tell(); return this; }
  _menu(on) {
    const b = this.bed, p = this.place.menu; if (on) { this.turn++; clearTimeout(this.timer); clearTimeout(this.back); this._hush(.25); clearTimeout(b.rest); if (!b.song) b.cue(MENU.tracks[p.i], p.at); b.play(); if (!b.el.paused && b.el.readyState > 2) b.fade(BED, .4); }
    else { if (b.song) b.fade(0, .3); if (this.id) { this.phase = 'tuning'; this._go(false); } }
  }
  get nowPlaying() {
    if (this.menu) { const t = MENU.tracks[this.place.menu.i]; return { menu: true, id: 'menu', name: 'Garage', stationName: '', freq: null, phase: 'on', title: t.title, artist: t.artist, line: `${t.title}, ${t.artist}` }; }
    const s = this.station; if (!s) return null; const base = { menu: false, away: this.away, id: s.id, live: !!s.live, name: s.name, freq: s.freq, stationName: label(s), dj: s.dj, phase: this.phase };
    if (s.live) return { ...base, title: 'Live', artist: country(s.cc), line: { tuning: 'Tuning in', lost: 'Signal lost, trying again', dead: 'No signal' }[this.phase] || (s.cc ? `Live, ${country(s.cc)}` : 'Live') };
    const t = s.tracks[this.place[s.id].i]; return { ...base, title: t.title, artist: t.artist, line: `${t.title}, ${t.artist}`, seconds: t.seconds, position: this.now ? this.now.el.currentTime : 0 };
  }
  onChange(cb) { this.listeners.add(cb); return () => this.listeners.delete(cb); }
  _tell() {
    const n = this.nowPlaying; for (const f of this.listeners) try { f(n); } catch (e) { console.warn(e); }
    if (this.decks && globalThis.navigator?.mediaSession && globalThis.MediaMetadata) try { navigator.mediaSession.metadata = n && !n.away ? new MediaMetadata({ title: n.live ? n.name : n.title, artist: n.live ? n.line : n.artist, album: n.stationName || 'Double Yellow' }) : null; } catch { /* only a courtesy to the keyboard's media keys */ }
  }
  /** Out of sight, out of hearing. A stream is cut off, because a paused one would come back late. */
  _suspend() { if (!this.decks || this.held) return; this.held = true; for (const d of [...this.decks, this.bed]) { d.was = !d.el.paused && d.v > 0; d.el.pause(); } this.stream.stop(); }
  _resume() { if (!this.held) return; this.held = false; let any = false; for (const d of [...this.decks, this.bed]) if (d.was) { any = true; d.play(); } if (this.menu) { if (!any) this.bed.play(); } else if (this.id && (!any || this.next || this.station.live)) this._go(false); }
}
