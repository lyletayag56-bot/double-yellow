// The phone: every player has one. On foot it is pulled out and held in the hand, in a vehicle it sits in a holder. This file has the device: its screen (one canvas,
// shown large at the edge of the picture and small on the thing itself), what is selected on it, how it is operated, and the notes that drop in from the top.
// The apps are in src/ui/phoneapps.js, what they are for in src/ui/jobs.js. The thing one sees in a hand or a holder is drawn by src/render/handy.js.
import { APPS as PAGES, home, avatar } from './phoneapps.js';
import { PEOPLE } from '../data/missions.js';
import { Roadmap, plan, follow } from './nav.js';
import { Pen, W, H, C } from './phonekit.js';
import { h } from './hud.js';
import { moves } from '../game/glow.js';
import { hull, at as point } from '../game/lift.js';
import { clamp, damp, lerp } from '../core/math.js';

/** One phone. */
export class Phone {
  constructor(phones, i) {
    this.P = phones; this.g = phones.g; this.i = i; this.cv = document.createElement('canvas'); this.k = 2; this.cv.width = W * this.k; this.cv.height = H * this.k; this.pen = null; this.stack = [{ f: home, sel: null, scroll: 0 }]; this.sel = null; this.scroll = 0; this.tall = this.view = 0; this.focus = false; this.out = 0; /* how far it is pulled out, 0 to 1 */ this.held = false; this.note = null; this.dirty = true; this.t = 0; this.last = 0; this.tap = 0; /* seconds since a finger touched it */ this.n = 0; /* counts the pictures, for the thing in the world */ this.press = 0; this.anim = 0; this.nav = null; /* the way to where they are going, from nav.js */ this.peek = 0; /* seconds it stays up by itself */
  }
  get p() { return this.g.players[this.i]; }
  get page() { return this.stack.at(-1); }
  // ---- pages
  open(f, arg) { this._keep(); this.stack.push({ f, arg, sel: null, scroll: 0 }); this._load(); this.g.audio.play('phone_open', { gain: .5 }); }
  swap(f, arg) { this.stack[this.stack.length - 1] = { f, arg, sel: null, scroll: 0 }; this._load(); }
  /** One page back; from the first one it goes back into the pocket or lets go of the keys. */
  back() { if (this.stack.length > 1) { this.stack.pop(); this._load(); this.g.audio.play('ui_back', { gain: .6 }); } else this.P.close(this.p); }
  home() { this.stack.length = 1; this._load(); }
  _keep() { const s = this.page; s.sel = this.sel; s.scroll = this.scroll; }
  _load() { const s = this.page; this.sel = s.sel; this.scroll = s.scroll; this.dirty = true; this.anim = 0; }
  /** A note drops in: { app: colour, icon(g, x, y, s), title, text, ask: a page to open, arg, ttl }. */
  tell(n) { this.note = { ttl: 7, ...n, t: 0 }; this.dirty = true; }

  // ---- what is selected
  /** 'up', 'down', 'left', 'right', 'next', 'prev', 'ok', 'back'. */
  nav_(a) {
    if (a === 'back') { if (this.note) { this.note.t = Math.max(this.note.t, this.note.ttl - .2); } this.back(); return; } const N = this.note, L = this.pen?.hits.filter(h => !h.off) || []; if (a === 'ok') { if (N?.ask && N.t > .6 /* or the key was meant for what lies below */ && N.t < N.ttl) { this.take(); return; } const h = L.find(h => h.id === this.sel) || L[0]; if (h) { this.touch(h); } return; } if (!L.length) return; const i = L.findIndex(h => h.id === this.sel), S = L[i]; let to = null;
    if (!S) to = L.find(h => h.first) || L.find(h => !h.late) || L[0]; else if (a === 'next' || a === 'prev') { const O = [...L].sort((p, q) => (p.late ? 1 : 0) - (q.late ? 1 : 0)), j = O.indexOf(S); to = O[(j + (a === 'next' ? 1 : -1) + O.length) % O.length]; } else { const cx = S.x + S.w / 2, cy = S.y + S.h / 2; let b = 1e9; for (const h of L) { if (h === S) continue; const x = h.x + h.w / 2, y = h.y + h.h / 2, d = a === 'up' ? cy - y : a === 'down' ? y - cy : a === 'left' ? cx - x : x - cx; if (d < 5) continue; const o = a === 'up' || a === 'down' ? Math.abs(x - cx) * .6 : Math.abs(y - cy) * 2.2; if (d + o < b) { b = d + o; to = h; } } if (!to && S.swipe && (a === 'left' || a === 'right')) { S.swipe(a === 'left' ? -1 : 1); this.dirty = true; return; } }
    if (S?.swipe && (a === 'left' || a === 'right')) { S.swipe(a === 'left' ? -1 : 1); this.dirty = true; this.g.audio.play('ui_move', { gain: .5 }); return; } if (to && to !== S) { this.sel = to.id; this.g.audio.play('ui_move', { gain: .5 }); this._show(to); this.dirty = true; } else if (!to && this.tall > this.view) { this.scroll = clamp(this.scroll + (a === 'down' ? 60 : a === 'up' ? -60 : 0), 0, this.tall - this.view); this.dirty = true; }
  }
  /** Scroll until all of it is on the screen. */
  _show(h) { if (!h.in) return; const y = h.y + this.scroll - this._y0(), m = 12; if (y - m < this.scroll) this.scroll = Math.max(0, y - m); else if (y + h.h + m > this.scroll + this.view) this.scroll = Math.min(Math.max(0, this.tall - this.view), y + h.h + m - this.view); }
  _y0() { return this.y0 || 0; }
  /** The note at the top is what one means. */
  take() { const n = this.note; if (!n) return false; this.note = null; this.tap = 0; if (n.ask) { this.home(); if (n.ask !== home) this.open(n.ask, n.arg); } this.dirty = true; return true; }
  touch(h) { this.tap = 0; this.press = .14; this.sel = h.id; h.act?.(); this.dirty = true; }
  /** A finger or the mouse, in units of the screen. Gives whether there was something. */
  poke(x, y) { if (this.note && this.note.t > .15 && y < (this.noteH || 90) + 14) return this.take(); const L = this.pen?.hits || []; for (let i = L.length - 1; i >= 0; i--) { const h = L[i]; if (h.off || x < h.x - 3 || x > h.x + h.w + 3 || y < h.y - 3 || y > h.y + h.h + 3 || (h.in && (y < this.y0 || y > this.y0 + this.view))) continue; this.touch(h); return true; } return false; }

  // ---- the picture
  /** Draws it again when something has changed; live pages (maps, counters) do so by themselves. */
  draw(dt) {
    this.t += dt; this.last += dt; this.tap += dt; const N = this.note; if (N) { N.t += dt; if (N.t < .3 || N.t > N.ttl - .3) this.dirty = true; if (N.t > N.ttl) { this.note = null; this.dirty = true; } } if (this.press > 0) { this.press -= dt; this.dirty = true; } if (this.anim < 1) { this.anim = Math.min(1, this.anim + dt / .16); this.dirty = true; } let live = this.page.f.live; if (live < .1 && this.g.engine.step > 0) live = .1; /* a computer that is short of breath gets fewer pictures of the map */ if (!(this.dirty && this.last > .03) && this.last < (live ? live : 1)) return false; this.last = 0; this.dirty = false; this.n++;
    const c = this.cv.getContext('2d'), k = this.k, p = this.pen = new Pen(this, c); c.setTransform(k, 0, 0, k, 0, 0); c.globalAlpha = 1; c.fillStyle = C.page; c.fillRect(0, 0, W, H); this.tall = this.view = 0; const slide = 1 - this.anim; if (slide > 0) { c.translate(slide * slide * 26, 0); } this.page.f(p, this, this.page.arg); this.y0 = p.hits.find(h => h.in) ? this._top : 0; c.setTransform(k, 0, 0, k, 0, 0); this._bar(p); if (N) this._note(p, N);
    if (this.focus && !p.hits.some(h => h.id === this.sel && !h.off)) { const f = p.hits.find(h => h.first && !h.off) || p.hits.find(h => !h.late && !h.off) || p.hits.find(h => !h.off); if (f && f.id !== this.sel) { this.sel = f.id; this.dirty = true; } } this.scroll = clamp(this.scroll, 0, Math.max(0, this.tall - this.view)); return true;
  }
  /** The line at the top: the time, and whether one is at work. */
  _bar(p) { const g = this.g, c = this.page.f.dark ? '#fff' : C.ink, D = this.desk; p.text(g.clock?.() || '', 14, 18, 13, { w: 800, c }); let x = W - 14; const q = p.g; q.strokeStyle = c; q.lineWidth = 1.4; q.strokeRect(x - 19, 8.5, 17, 9); q.fillStyle = c; q.fillRect(x - 17.4, 10, 12, 6); q.fillRect(x - 1.6, 11, 2, 4); x -= 27; for (let i = 0; i < 4; i++) q.fillRect(x - 14 + i * 4, 17.5 - 2.2 * (i + 1), 2.8, 2.2 * (i + 1)); x -= 22; if (D) for (const [a, col] of [['food', '#ff8a4e'], ['ride', '#39c493']]) if (D.on[a] || D.job?.o.app === a) { q.fillStyle = col; q.beginPath(); q.arc(x - 3, 13, 4, 0, 7); q.fill(); q.strokeStyle = '#0003'; q.lineWidth = 1; q.stroke(); x -= 13; } }
  _note(p, N) { const k = Math.min(1, N.t / .22, (N.ttl - N.t) / .22), g = p.g, x = N.icon ? 68 : 22, tall = p.wrap(N.text, 0, 0, W - x - 20, 13.5, { dry: true, lines: 3, lh: 16 }), h = Math.max(72, 47 + tall), y = -h - 4 + (h + 10) * (1 - (1 - k) ** 3); this.noteH = h; g.save(); g.shadowColor = '#0009'; g.shadowBlur = 14; g.shadowOffsetY = 4; p.box(7, y, W - 14, h, 15, N.app || C.ink); g.restore(); p.edge(11, y + 4, W - 22, h - 8, 11, '#ffffffcc', 1.6); N.icon?.(g, 19, y + (h - 40) / 2, 40); p.text(N.title, x, y + 32, 16, { w: 800, c: '#fff', max: W - x - 20 }); p.wrap(N.text, x, y + 51, W - x - 20, 13.5, { c: '#fff', lines: 3, w: 600, lh: 16 }); }
  get desk() { return this.g.jobs?.desks[this.i]; }
}

/** Both phones: keys, fingers, the picture at the edge of the screen. */
export class Phones {
  constructor(game) { this.g = game; this.L = [0, 1].map(i => new Phone(this, i)); this.L.forEach((ph, i) => ph.pocket = !!game.pf.set.pocket?.[i]); this.map = null; this.told = [0, 0]; this.root = document.getElementById('phones'); this.mouse = false; }
  /** Put everything away, as after a night's sleep. */
  reset() { for (const ph of this.L) { ph.focus = ph.held = false; ph.out = ph.peek = 0; ph.note = ph.nav = null; ph.stack = [{ f: home, sel: null, scroll: 0 }]; ph._load(); } this.g.input.phone.fill(false); }
  /** Roads for the maps, made when first needed. */
  get roads() { return this.map ||= new Roadmap(this.g.world); }
  of(p) { return this.L[p.i]; }
  /** May the phone be used now? Not in races and challenges, and not on somebody's back seat of an aeroplane. */
  free(p) { const g = this.g; return g.mode === 'roam' && !g.race && !g.versus && !p.scope?.lens; }
  /** Whether it sits in its holder in front of the driver's eyes. */
  mounted(p) { return !p.foot || this.g.guest.seated(p); }
  /** Take it out, or look at it. */
  show(p, page, arg) { const ph = this.of(p), g = this.g; if (!this.free(p)) { p.hud.message('Phone away for now', 'You can use it when this is over', '', 1800); g.audio.play('ui_error'); return; } if (p.meal?.tray && !p.meal.tray.at) { p.hud.message('Your hands are full', 'Put the tray on a table first', '', 2000); g.audio.play('ui_error'); return; } if (!ph.focus) { ph.focus = true; ph.dirty = true; ph.peek = 0; this.pocket(p, false); g.audio.play('phone_out', { gain: .7 }); if (!page && !ph.note && ph.page.f !== PAGES.bill && !g.jobs.desks[p.i].job && !ph.nav) ph.home(); if (p.foot) g.afoot._release?.(); if (this.told[p.i]++ < 1) this._hint(p); g.pf.d.phoned = true; } if (page) { ph.home(); ph.open(page, arg); } }
  _hint(p) { const I = this.g.input, solo = this.g.players.length === 1, k = a => I.hint(a, p.i), pad = /^D-pad/.test(k('phone')); if (I.lastDev === 'touch') return; p.hud.message('Your phone', pad ? 'The D-pad moves around on it, A chooses, B goes back' : solo ? 'Arrow keys or the mouse wheel, Enter chooses, Backspace goes back. You can click on it, too.' : `${k('look')} move around on it, ${k('action')} chooses, ${k('phone')} goes back`, 'dark', 6500); }
  /** Let go of it: back into the pocket, or only out of mind while it shows the way. */
  close(p) { const ph = this.of(p); this.g.input.phone[p.i] = false; if (!ph.focus) return; ph.focus = false; ph.peek = 0; ph.dirty = true; this.g.audio.play('phone_away', { gain: .6 }); this.rest(p); }
  /** Into the pocket on foot, until it is taken out again. */
  pocket(p, on) { const ph = this.of(p), L = this.g.pf.set.pocket ||= [false, false]; ph.pocket = on; if (L[p.i] !== on) { L[p.i] = on; this.g.pf.save(); } if (on) this.close(p); }
  /** Which page it shows while nobody touches it: the map. */
  rest(p) { const ph = this.of(p); ph.stack.length = 1; ph.stack.push({ f: PAGES.drive, sel: null, scroll: 0 }); ph._load(); ph.anim = 1; }

  // ---- keys
  /** Before a player's keys reach anything else. */
  input(p, I, dt) {
    const ph = this.of(p), g = this.g; if (I.hit.phone) { I.hit.phone = false; ph.down = 0; if (!ph.focus) { this.show(p); if (ph.note?.ask) ph.take(); } else ph.nav_('back'); } if (ph.focus && !this.free(p)) this.close(p); g.input.phone[p.i] = ph.focus || !!p.meal?.menu; /* the same keys move around on a menu */ if (!ph.focus) return;
    for (const a of I.nav || []) if (ph.focus) ph.nav_(a); if (I.notch) { ph.nav_(I.notch > 0 ? 'prev' : 'next'); I.notch = 0; } g.input.phone[p.i] = ph.focus; I.hit.action = false; I.glance = 0; if (I.pad) { for (const k of ['reset', 'sit', 'jump']) I.hit[k] = false; I.resetHeld = false; if (!p.foot) I.hand = 0; }
  }
  /** Esc and Backspace go back on a phone before they do anything else. True when one of them did. */
  esc() {
    const g = this.g, I = g.input, F = I.frame, solo = g.players.length === 1; if (g.ui.open || g.mode !== 'roam') return false; for (const p of g.players) { const ph = this.of(p); if (!ph.focus) continue; const d = I.dev[p.i], one = solo || d === 'kb1' || d === 'kbs', two = solo || d === 'kb2' || d === 'kbs'; if (one && F.has('Escape')) { F.delete('Escape'); this.close(p); I.phone[p.i] = false; return true; } for (const k of ['Backspace', 'NumpadSubtract']) if (two && F.has(k)) { F.delete(k); ph.nav_('back'); I.phone[p.i] = ph.focus; return true; } } return false;
  }
  /** A click on the picture of player i: on the phone in its holder, perhaps. */
  poke(i, x) { const g = this.g, p = g.players[i], C = g.engine.handy; if (!p || !C || !(p.foot ? g.guest.seated(p) : p.cam.inside)) return false; const r = g.rects[i], q = C.pick?.(i, ((x.clientX / innerWidth - r[0]) / r[2]) * 2 - 1, 1 - ((x.clientY / innerHeight - r[1]) / r[3]) * 2); if (!q) return false; const ph = this.of(p); if (!ph.focus) { this.show(p); if (ph.note?.ask) ph.take(); } else ph.poke(q[0] * W, q[1] * H); return true; }

  // ---- every frame
  update(dt, paused) {
    if (!paused) this.hello(dt); const g = this.g, off = g.ui.open || g.busy; this.root ||= document.getElementById('phones'); const V = off ? 'hidden' : ''; if (this.vis !== V) this.root.style.visibility = this.vis = V; for (const p of g.players) {
      const ph = this.of(p), D = p.hud.phone ||= this._frame(p), job = this.g.jobs.desks[p.i].job, on = g.mode === 'roam' && !g.race && !g.versus, sit = this.mounted(p), inside = on && !p.foot && p.cam.inside; D.fit(); if (!paused) { ph.held = !sit && !p.trip && !p.roast && (ph.focus || !(p.meal?.hands > 1)) && !p.foot?.w.seq && !p.top?.fly && !p.scope?.lens && on && (!ph.pocket || ph.focus || !!job || !!ph.nav || ph.peek > 0); /* outside it is in the hand, unless somebody has put it away */ if (ph.peek > 0) ph.peek -= dt; this._track(p, ph, dt); const w = p.foot?.w; if (w && !sit) { w.hold = ph.held ? 'phone' : ''; w.reads = ph.focus; } } ph.lit = on && (ph.focus || ph.held || !!ph.note || inside);
      const want = !on ? 0 : ph.focus || ph.peek > 0 ? 1 : ph.note ? .32 : !sit && ph.held ? .6 : 0; ph.out = damp(ph.out, want, want > ph.out ? 13 : 11, dt); if (Math.abs(ph.out - want) < .002) ph.out = want; const show = on && (!inside || (ph.note && !ph.focus && !(ph.peek > 0) && !(ph.near > .05))) && ph.out > .012; /* at the wheel only its top comes up, when somebody calls */ if (D.on !== show) { D.on = show; D.el.style.display = show ? '' : 'none'; }
      if (on && (show || inside || ph.held || g.guest.of(p))) { /* as long as anybody can see it */ if (ph.page.f === home && !ph.focus) this.rest(p); if (ph.draw(dt) || D.n !== ph.n) if (show) { D.n = ph.n; const c = D.c; if (c.width !== ph.cv.width) { c.width = ph.cv.width; c.height = ph.cv.height; } c.getContext('2d').drawImage(ph.cv, 0, 0); } }
      const big = show ? ph.out > .8 ? 'ph' : ph.out > .5 ? 'pm' : ph.note ? 'pn' : '' : inside && ph.near > .5 ? 'phc' : ''; if (D.big !== big) { if (D.big) p.hud.el.classList.remove(D.big); if (big) p.hud.el.classList.add(big); D.big = big; p.hud.side = show ? undefined : 0; } if (show && p.hud.side === undefined) p.hud.side = big ? D.el.offsetWidth * (big === 'ph' ? 1 : .64) / (D.box.clientWidth || 1) + .03 : 0; /* how much of the picture it takes, on the right */ if (show) { const k = Math.round(ph.out * 500) / 500, low = !ph.focus && !ph.held && k < .5, key = k + (low ? 'l' : ''); if (D.key !== key) { D.key = key; const f = Math.min(1, k / .6); D.el.style.transform = low ? `translateY(${(104 - 31 * Math.min(1, k / .32)).toFixed(1)}%)` : `translateY(${((1 - f) * 106).toFixed(1)}%) scale(${(.64 + .36 * Math.max(0, (k - .6) / .4)).toFixed(3)}) rotate(${((1 - f) * 7).toFixed(1)}deg)`; } if (D.focus !== ph.focus) { D.focus = ph.focus; D.el.classList.toggle('on', ph.focus); } const car = !p.foot; if (D.car !== car) { D.car = car; D.el.classList.toggle('car', car); } }
    }
  }
  /** Using the phone at the wheel, the driver leans towards its holder, with half an eye on the road. o: the view of this player, as main.js has made it. */
  lean(p, o, dt, aspect) {
    const ph = this.of(p), H = this.g.engine.handy, up = o.cockpit && o.seat === undefined && !p.foot; if (!up) { ph.near = 0; return; } const k0 = ph.near = damp(ph.near || 0, ph.focus || ph.peek > 0 ? 1 : 0, ph.focus ? 8 : 6, dt); if (k0 < .004) return; const q = H?.mount(p.i), V = p.e.vis; if (!q) return; const k = k0 * k0 * (3 - 2 * k0), P = point(ph._h = hull(p.e, V.p, V.q, ph._h), q.p.x, q.p.y, q.p.z), E = o.pos, wide = clamp((aspect - .8) / .9, 0, 1), d = [P[0] - E.x, P[1] - E.y, P[2] - E.z], L = Math.hypot(...d), l = Math.max(0, L - lerp(.36, .31, wide)) * k; let f = [o.target.x - E.x, o.target.y - E.y, o.target.z - E.z]; const m = Math.hypot(...f); f = f.map((v, i) => lerp(v / m, d[i] / L, k * lerp(.62, .52, wide))); E.x += d[0] / L * l; E.y += d[1] / L * l; E.z += d[2] / L * l; o.target.set(E.x + f[0] * 9, E.y + f[1] * 9, E.z + f[2] * 9); o.fov = lerp(o.fov, lerp(60, 47, wide), k);
  }
  /** The phone as part of the picture of one player: above everything, so that fingers and the mouse can reach it. */
  _frame(p) {
    const c = h('canvas'), el = h('div', { class: 'phone', style: 'display:none' }, h('div', { class: 'body' }, c, h('i'), h('u'))), box = h('div', { class: 'phonebox' }, el), at = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; }, ph = () => this.of(p); this.root.append(box); let d = null, was = '';
    el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); try { el.setPointerCapture(e.pointerId); } catch { } d = { at: at(e), y: e.clientY, m: 0, s: ph().scroll }; this.mouse = e.pointerType === 'mouse'; }); el.addEventListener('pointermove', e => { if (!d) return; const dy = (e.clientY - d.y) / c.getBoundingClientRect().height * H, q = ph(); d.m = Math.max(d.m, Math.abs(dy)); if (d.m > 7 && q.tall > q.view) { q.scroll = clamp(d.s - dy, 0, q.tall - q.view); q.dirty = true; } });
    el.addEventListener('pointerup', () => { if (!d) return; const q = d, f = ph(); d = null; if (!f.focus) { const n = f.note?.ask; this.show(p); if (n) f.take(); else if (f.peek > 0) f.poke(...q.at); return; } if (q.m <= 7) f.poke(...q.at); }); el.addEventListener('pointercancel', () => d = null); el.addEventListener('wheel', e => { e.preventDefault(); const q = ph(); if (q.tall > q.view) { q.scroll = clamp(q.scroll + e.deltaY * .5, 0, q.tall - q.view); q.dirty = true; } }, { passive: false });
    return { el, c, box, on: false, key: '', fit: () => { const s = p.hud.el.style, k = s.cssText; if (k !== was) { was = k; for (const n of ['left', 'top', 'width', 'height', 'display']) box.style[n] = s[n]; } } };
  }

  /** Whoever has never used it hears from Mags, once a visit. Everybody else hears from her once about each thing that is new: the light under a car, and dinner. */
  hello(dt) {
    const g = this.g, d = g.pf.d, P = g.players, news = !d.phoned ? 'phone' : !d.glowed && !P.some(p => moves(p.own?.custom)) ? 'glow' : !d.fed && !d.ordered ? 'food' : ''; if (!news || this.hi || P.some(p => this.of(p).note || this.of(p).focus) || g.mode !== 'roam' || g.mission || g.race || g.versus || P.some(p => p.trip) || (this.ht = (this.ht || 0) + dt) < 12) return; this.hi = true; const M = PEOPLE.mags, key = p => g.input.lastDev === 'touch' && !p.i ? 'Tap here.' : `Press ${g.input.hint('phone', p.i)}.`, [text, ask] = { phone: ['Two new apps on your phone. People pay for lifts and for dinner.', home], glow: ['I can make the light under your car move now. Have a look.', PAGES.glow], food: ['Every restaurant and every store serves you now. Walk in, go up to the counter and order. I take fries.', PAGES.book] }[news];
    for (const p of P) { g.audio.play('phone_ring', { gain: .7 }); this.of(p).tell({ app: C.blue, icon: (c, x, y, s) => c.drawImage(avatar('mags', M.colour), x, y, s, s), title: M.name, text: news === 'food' ? text : `${text} ${key(p)}`, ask, ttl: 12 }); } if (news !== 'phone') { d[news === 'glow' ? 'glowed' : 'fed'] = true; g.pf.save(); }
  }

  // ---- the way
  /** Where this player is being sent: { x, z, y, name, … }, on foot to the door, in a vehicle to the kerb. */
  goal(p) { const g = this.g; return g.jobs?.goal(p) || g.destOf(p) || g.mission?.target && !p.i && { ...g.mission.target, name: g.mission.step?.label || g.mission.title } || null; }
  _track(p, ph, dt) {
    const g = this.g, T = this.goal(p), at = g.at(p); ph.wait = (ph.wait || 0) - dt; const N = ph.nav; if (!T) { if (N) { ph.nav = null; ph.dirty = true; } return; } const same = N && N.goal.x === T.x && N.goal.z === T.z; if (same) follow(N, at[0], at[2]); if (!same || (N.off > 42 && ph.wait <= 0)) { const n = plan(g.world, { x: at[0], z: at[2], y: at[1] }, { x: T.x, z: T.z, y: T.y }, T); if (n) { n.goal = T; follow(n, at[0], at[2]); } ph.nav = n; ph.wait = 2.5; ph.dirty = true; }
  }
  /** What the thing in the world shows: the canvas and how it is held, for src/render/handy.js. */
  state(p) { const ph = this.of(p); return { cv: ph.cv, n: ph.n, focus: ph.focus, held: ph.held, tap: ph.tap, out: ph.out, lit: ph.focus || ph.held || !!ph.note || this.mounted(p) }; }
}
