// Time and weather: a strip of the whole day to drag the sun along, a small picture of the island for every kind of
// weather, and the real thing changing above it while you choose. Opens with T, the D-pad held up, the Sky button or the pause menu.
import { h } from './hud.js';
import { KINDS, CLOCK, TIMES, SUN, wrap, partOf, clockText } from '../game/weather.js';
import { dayColours, sunAt } from '../render/sky.js';
import { weatherGrip } from '../vehicles/physics.js';
import { clamp, lerp, smooth, rng } from '../core/math.js';

const N = 192, INK = '20,22,26', YELLOW = '#f7b90a', PAINT = '#f5f2e7', TOP = sunAt(SUN.top).y, LOW = -sunAt(SUN.top + 12).y;
let COLS = null; const cols = () => COLS ||= dayColours(N), at = hour => cols()[clamp(wrap(hour) / 24 * N | 0, 0, N - 1)];
const rgb = (c, a = 1) => `rgba(${c.map(v => clamp(Math.round(v), 0, 255)).join()},${a})`, mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t)), lum = c => c[0] * .3 + c[1] * .59 + c[2] * .11;
const size = (cv, q = Math.min(2, devicePixelRatio || 1)) => { const w = Math.round(cv.clientWidth * q), t = Math.round(cv.clientHeight * q); if (!w || !t) return 0; if (cv.width !== w || cv.height !== t) { cv.width = w; cv.height = t; } return q; };
const dark = hour => smooth(.02, -.12, sunAt(hour).y);

// ---- the strip
/** How high the sun stands at this hour, or the moon at night: 0 on the horizon, 1 at its highest. */
const high = hour => { const y = sunAt(hour).y; return y > 0 ? y / TOP : -y / LOW * .72; };
/** Everything on the strip that never changes: the sky from midnight to midnight, and the island in front of it. */
function panorama(W, H, q) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), s = document.createElement('canvas'), C = cols(), r = rng(12), X = v => v * W, Y = v => H * (1 - v); s.width = N; s.height = 3;
  const sg = s.getContext('2d'), I = sg.createImageData(N, 3); C.forEach((k, i) => k.forEach((v, j) => I.data.set([...v, 255], (j * N + i) * 4))); sg.putImageData(I, 0, 0); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(s, 0, 0, W, H);
  for (let i = 0; i < 170; i++) { const x = r(), y = r() * .74, a = dark(x * 24) * (.25 + .75 * r()); if (a < .1) continue; g.fillStyle = `rgba(255,255,255,${a * .8})`; const d = (r() < .12 ? 1.6 : 1) * q; g.fillRect(X(x), y * H, d, d); }
  // the way the sun and the moon go
  g.setLineDash([2 * q, 5 * q]); g.lineWidth = 1.5 * q; g.strokeStyle = 'rgba(255,255,255,.5)'; g.beginPath(); for (let i = 0; i <= 240; i++) g[i ? 'lineTo' : 'moveTo'](X(i / 240), path(i / 10, H)); g.stroke(); g.setLineDash([]);
  // town at night, lighthouse at sunrise, the mountains at midday, the long bridge at sunset
  const land = f => { g.beginPath(); f(); g.fill(); }, poly = (...p) => land(() => { for (let i = 0; i < p.length; i += 2) g.lineTo(X(p[i]), Y(p[i + 1])); }); g.fillStyle = `rgba(${INK},.86)`; poly(0, 0, 0, .10, .19, .09, .27, .13, .33, .20, .39, .19, .455, .25, .49, .43, .508, .47, .548, .47, .566, .40, .60, .24, .625, .23, .648, .38, .668, .24, .70, .18, .765, .11, .80, .06, .87, .06, .885, .10, 1, .10, 1, 0);
  for (const [a, b] of [[0, .175], [.892, 1]]) for (let x = a; x < b;) { const w = lerp(.006, .014, r()), t = lerp(.20, .52, r() * r()); g.fillStyle = `rgba(${INK},.94)`; g.fillRect(X(x), Y(t), X(w * .92), H * t); g.fillStyle = 'rgba(255,214,120,.9)'; for (let i = 0; i < 6; i++) if (r() < .55) g.fillRect(X(x + w * (.18 + .3 * (i % 2 + r() * .4))), Y(t - .06 - .07 * (i >> 1)), 1.6 * q, 1.6 * q); x += w + .001; }
  g.fillStyle = `rgba(${INK},.94)`; poly(.2475, .12, .2492, .42, .2528, .42, .2545, .12); g.fillStyle = '#ffe6a0'; g.fillRect(X(.2488), Y(.49), X(.0044), H * .07); g.fillStyle = 'rgba(245,247,250,.92)'; poly(.497, .444, .508, .47, .548, .47, .557, .435, .54, .41, .53, .435, .515, .405, .506, .432); poly(.6415, .327, .648, .38, .6545, .333, .648, .347);
  g.strokeStyle = `rgba(${INK},.94)`; g.lineWidth = 2 * q; g.beginPath(); for (const x of [.806, .852]) { g.moveTo(X(x), Y(.05)); g.lineTo(X(x), Y(.44)); } g.moveTo(X(.762), Y(.15)); g.lineTo(X(.896), Y(.15)); g.stroke(); g.lineWidth = 1.2 * q; g.beginPath(); g.moveTo(X(.766), Y(.16)); g.quadraticCurveTo(X(.792), Y(.24), X(.806), Y(.44)); g.quadraticCurveTo(X(.829), Y(-.02), X(.852), Y(.44)); g.quadraticCurveTo(X(.866), Y(.24), X(.892), Y(.16)); g.stroke(); return c;
}
const path = (hour, H) => H * (.70 - .56 * high(hour));
function drawDay(cv, S, hour) {
  const q = size(cv); if (!q) return; const W = cv.width, H = cv.height, g = cv.getContext('2d'); if (S.w !== W || S.h !== H) { S.pic = panorama(W, H, q); S.w = W; S.h = H; } g.drawImage(S.pic, 0, 0); const x = hour / 24 * W, y = path(hour, H), r = 11 * q, sun = hour > SUN.up && hour < SUN.down;
  g.fillStyle = `rgba(${INK},.6)`; g.fillRect(x - 6.5 * q, 0, 13 * q, H); g.fillStyle = YELLOW; g.fillRect(x - 4.5 * q, 0, 3 * q, H); g.fillRect(x + 1.5 * q, 0, 3 * q, H); // no other line on the island means more
  const G = g.createRadialGradient(x, y, r * .5, x, y, r * 3.4); G.addColorStop(0, sun ? 'rgba(255,214,110,.85)' : 'rgba(190,206,255,.5)'); G.addColorStop(1, 'rgba(255,214,110,0)'); g.fillStyle = G; g.beginPath(); g.arc(x, y, r * 3.4, 0, 7); g.fill();
  g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = sun ? '#fff4cf' : '#dfe6fb'; g.fill(); if (!sun) { g.save(); g.clip(); g.beginPath(); g.arc(x + r * .62, y - r * .34, r * .92, 0, 7); g.fillStyle = '#34405f'; g.fill(); g.restore(); } g.beginPath(); g.arc(x, y, r, 0, 7); g.lineWidth = 2.5 * q; g.strokeStyle = `rgba(${INK},.85)`; g.stroke();
}

// ---- the pictures: Mount Orrin from the same field, in every kind of weather, at the hour that is chosen
const HILL = [0, .30, .09, .37, .17, .40, .25, .62, .31, .70, .46, .70, .54, .57, .62, .37, .70, .36, .775, .55, .85, .38, 1, .29, 1, 0, 0, 0], CAPS = [[.25, .62, .31, .70, .46, .70, .505, .625, .46, .60, .43, .64, .385, .585, .335, .63, .29, .59], [.745, .475, .775, .55, .81, .465, .775, .495]];
function picture(g, W, H, kind, hour) {
  const K = KINDS[kind], r = rng(7), night = dark(hour), soft = K.cover > .8 ? 1 : 0, veil = K.fog, C = at(hour).map((c, i) => { const L = lum(c); return mix(c, mix([L * .92, L * .96, L * 1.03], [L, L, L], .3).map(v => v * lerp(1, .80, K.storm)), soft * .88); }), day = clamp(lum(C[2]) / 185, .20, 1), lit = (c, k = 1) => c.map(v => v * day * k), poly = (p, c) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i] * W, (1 - p[i + 1]) * H); g.fillStyle = c; g.fill(); }, blob = (x, y, a, b, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(x * W, y * H, a * W, b * H, 0, 0, 7); g.fill(); };
  const G = g.createLinearGradient(0, 0, 0, H * .72); C.forEach((c, i) => G.addColorStop([0, .55, 1][i], rgb(c))); g.fillStyle = G; g.fillRect(0, 0, W, H); if (night > .3 && !soft && !veil) for (let i = 0; i < 14; i++) { g.fillStyle = `rgba(255,255,255,${night * (.3 + .6 * r())})`; g.fillRect(r() * W, r() * H * .5, 1.5, 1.5); }
  if (!soft) { const x = .64, y = .26, u = H * .10, S = g.createRadialGradient(x * W, y * H, u * .4, x * W, y * H, u * 3.6), k = night < .5; S.addColorStop(0, k ? 'rgba(255,240,196,.8)' : 'rgba(200,214,255,.45)'); S.addColorStop(1, 'rgba(255,240,196,0)'); g.fillStyle = S; g.fillRect(0, 0, W, H); blob(x, y, u / W, u / H, k ? '#fffbe9' : '#e8edff'); if (!k) blob(x + .035, y - .03, u * .9 / W, u * .9 / H, rgb(C[0])); }
  const cloud = (x, y, s, c) => { for (const [a, b, k] of [[-.5, .1, .62], [0, -.16, .86], [.52, .06, .66], [.05, .22, .95]]) blob(x + a * s, y + b * s * W / H, s * .52 * k, s * .44 * k * W / H * .8, c); }; if (kind === 'cloudy') { const c = lerp(1, .42, night) * 250; cloud(.20, .24, .13, rgb([c, c, c * 1.02])); cloud(.74, .36, .15, rgb([c * .95, c * .96, c])); cloud(.93, .17, .10, rgb([c, c, c * 1.02])); }
  if (soft) for (let i = 0; i < 9; i++) blob(i / 8, .02 + .13 * (i % 2) * r(), .15, .17 + .07 * r(), rgb(mix(C[0], [0, 0, 0], .10 + .16 * K.storm + .10 * r()), .75));
  const white = K.white, rock = white ? [214, 223, 236] : [78, 92, 84]; poly(HILL, rgb(mix(lit(rock), C[2], .22 + .2 * soft))); for (const p of CAPS) poly(p, rgb(mix(lit([244, 247, 252]), C[2], .12 + .2 * soft))); if (white) { g.fillStyle = rgb(lit([120, 136, 160]), .55); poly([.46, .70, .54, .57, .62, .37, .56, .35, .49, .50, .44, .56], rgb(lit([128, 143, 168]), .6)); }
  poly([0, 0, 0, .27, .22, .24, .5, .28, .78, .23, 1, .27, 1, 0], rgb(lit(white ? [240, 243, 248] : K.rain ? [62, 88, 60] : [96, 128, 66]))); for (const [x, s] of [[.10, .9], [.17, .62], [.90, 1], [.83, .66]]) { poly([x - .035 * s, .22, x, .22 + .26 * s, x + .035 * s, .22], rgb(lit([44, 66, 50]))); if (white) poly([x - .022 * s, .31 + .02 * s, x, .22 + .26 * s, x + .022 * s, .31 + .02 * s, x, .33], rgb(lit([244, 247, 252]))); }
  poly([.36, 0, .468, .25, .492, .25, .70, 0], rgb(lit(white ? [226, 231, 239] : K.rain ? [70, 76, 86] : [70, 71, 76]))); if (white) { poly([.44, 0, .4755, .25, .4775, .25, .485, 0], rgb(lit([92, 96, 106]))); poly([.565, 0, .4825, .25, .4845, .25, .615, 0], rgb(lit([92, 96, 106]))); } else { poly([.505, 0, .4785, .25, .4797, .25, .522, 0], rgb(lit([250, 190, 20], 1.05))); poly([.535, 0, .4808, .25, .482, .25, .552, 0], rgb(lit([250, 190, 20], 1.05))); }
  if (veil) { const F = g.createLinearGradient(0, H * .30, 0, H), c = mix(C[2], [L3(C[2]), L3(C[2]), L3(C[2])], .35); F.addColorStop(0, rgb(c, 0)); F.addColorStop(.22, rgb(c, .86)); F.addColorStop(.62, rgb(c, .88)); F.addColorStop(1, rgb(c, .42)); g.fillStyle = F; g.fillRect(0, 0, W, H); for (const [x, y, w] of [[.2, .44, .3], [.75, .52, .34], [.45, .62, .4]]) blob(x, y, w, .05, rgb(c.map(v => v * 1.06), .5)); }
  const u = H / 60; if (K.rain) { g.strokeStyle = `rgba(226,236,250,${.62 - .2 * night})`; g.lineWidth = 1.1 * u; g.beginPath(); for (let i = 0; i < (K.storm ? 34 : 24); i++) { const x = r() * W * 1.1, y = r() * H, l = H * (.13 + .10 * r()), t = K.storm ? .55 : .3; g.moveTo(x, y); g.lineTo(x - l * t, y + l); } g.stroke(); }
  if (K.storm) { g.lineJoin = 'miter'; for (const [w, c] of [[5 * u, 'rgba(255,240,180,.35)'], [2.3 * u, '#fff3b8']]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); for (const [x, y] of [[.70, .06], [.655, .27], [.70, .30], [.645, .52], [.685, .545], [.64, .76]]) g.lineTo(x * W, y * H); g.stroke(); } }
  if (K.snow) { g.fillStyle = `rgba(255,255,255,${.95 - .25 * night})`; for (let i = 0; i < 46; i++) { g.beginPath(); g.arc(r() * W, r() * H, (.6 + 1.0 * r() * r()) * u, 0, 7); g.fill(); } }
}
const L3 = c => lum(c);
function drawTile(cv, kind, hour) {
  const q = size(cv); if (!q) return false; const W = cv.width, H = cv.height, g = cv.getContext('2d'); if (kind !== 'auto') { picture(g, W, H, kind, hour); return true; }
  // the island decides: a bit of everything
  [['clear', -.2, .34], ['rain', .34, .67], ['fog', .67, 1.2]].forEach(([k, a, b], i) => { const s = .07; g.save(); g.beginPath(); g.moveTo((a + s) * W, 0); g.lineTo((b + s) * W, 0); g.lineTo((b - s) * W, H); g.lineTo((a - s) * W, H); g.clip(); picture(g, W, H, k, hour); g.restore(); if (i) { g.strokeStyle = PAINT; g.lineWidth = 2 * q; g.beginPath(); g.moveTo((a + s) * W, 0); g.lineTo((a - s) * W, H); g.stroke(); } }); return true;
}

// ---- the panel
/** How much grip the weather leaves each player, as the tyres feel it. */
export function gripText(cars, to) {
  const wet = Math.max(to.rain, .35 * to.white), snow = to.white, L = cars.map(c => [c.spec.name, Math.round(weatherGrip(c.k.tyre, wet, snow) * 100)]); if (wet < .02 && snow < .02) return to.fog > .5 ? 'Dry roads, but you see only about 200 metres.' : 'Dry roads, full grip.';
  const what = snow > .5 ? 'Snow on the roads' : 'Wet roads'; return L.length > 1 ? `${what}. Grip left: ${L.map(l => `${l[0]} ${l[1]}%`).join(', ')}.` : `${what}. The ${L[0][0]} has ${L[0][1]}% of its grip left.`;
}
export function skyPanel(ui) {
  const g = ui.g; return () => {
    const w = g.wx, S = {}, clock = h('b', { class: 'num' }), part = h('span'), cv = h('canvas'), day = h('div', { class: 'day f', role: 'slider', 'aria-label': 'Time of day', 'data-first': 1 }, cv), info = h('p', { class: 'sub' }), speed = h('p', { class: 'sub' });
    const mark = () => { const k = w.auto ? 'auto' : w.kind; for (const t of tiles) t.classList.toggle('sel', t._k === k); speed.textContent = CLOCK[w.speed].day + '.'; const R = g.pf.set, only = g.out && (g.race || g.versus ? 'Only for this race.' : 'Only for this job.'); info.textContent = [gripText(g.players.map(p => p.e.car), w.to), only || ((R.raceTime === 'here' || R.raceSky === 'here') && 'Races use this too, unless you pick something else at the start.')].filter(Boolean).join(' '); };
    const tiles = ['auto', ...Object.keys(KINDS)].map(k => { const t = h('button', { class: 'wx f', on: { click: () => { g.setKind(k); g.audio?.play('ui_select'); mark(); reach(true); } } }, h('canvas'), h('span', {}, k === 'auto' ? 'Changing' : KINDS[k].name)); t._k = k; return t; }), row = h('div', { class: 'wxs' }, tiles);
    /* where the pictures do not all fit, keep the chosen one in sight */ const reach = smoothly => { const t = tiles.find(e => e.classList.contains('sel')); if (t && row.scrollWidth > row.clientWidth) row.scrollTo({ left: t.offsetLeft - row.offsetLeft - (row.clientWidth - t.offsetWidth) / 2, behavior: smoothly ? 'smooth' : 'auto' }); }; row.addEventListener('wheel', e => { if (row.scrollWidth > row.clientWidth) { e.preventDefault(); row.scrollLeft += e.deltaX || e.deltaY; } }, { passive: false });
    // the strip: drag, wheel, or left and right, which gets quicker while it is held
    const to = e => { const r = cv.getBoundingClientRect(); g.setHour(Math.round(clamp((e.clientX - r.left) / r.width, 0, .99999) * 1440) / 60, 'seek'); mark(); }, step = (d, n = 1) => { const m = w.goal * 6; g.setHour((d > 0 ? Math.floor(m + 1e-4) + n : Math.ceil(m - 1e-4) - n) / 6, 'seek'); mark(); }; let last = 0, run = 0, dir = 0, drag = false;
    day._lr = d => { const t = performance.now(); run = d === dir && t - last < 260 ? run + 1 : 0; last = t; dir = d; step(d, run > 26 ? 3 : run > 10 ? 2 : 1); }; day.addEventListener('pointerdown', e => { drag = true; day.setPointerCapture(e.pointerId); ui.focus(day, true); to(e); }); day.addEventListener('pointermove', e => { if (drag) to(e); }); for (const n of ['pointerup', 'pointercancel']) day.addEventListener(n, () => drag = false); day.addEventListener('wheel', e => { e.preventDefault(); step(e.deltaY > 0 ? 1 : -1); }, { passive: false });
    const s = h('div', { class: 'screen sky' }, h('div', { class: 'skyp', role: 'group', 'aria-label': 'Time and weather' },
      h('div', { class: 'now' }, clock, part, h('div', { class: 'chips' }, TIMES.map(t => h('button', { class: 'chip f', on: { click: () => { g.setHour(t.hour); g.audio?.play('ui_select'); mark(); } } }, t.name))), h('button', { class: 'chip f go', on: { click: () => ui.back() } }, 'Done')),
      h('div', {}, day, h('div', { class: 'hours num' }, Array.from({ length: 9 }, (_, i) => h('span', { style: `left:${i * 12.5}%` }, i * 3)))), row, h('div', { class: 'foot' }, ui.opt('Clock speed', CLOCK.map((_, i) => i), () => w.speed, v => { g.setClock(v); mark(); }, CLOCK.map(c => c.name)), h('div', {}, speed, info))), ui.keys(['← →', 'move the sun'], ['↑ ↓', 'time, weather, clock'], ['Enter', 'choose'], [g.input.shut('sky'), 'done']));
    s.addEventListener('pointerdown', e => { if (e.target === s) ui.back(); });
    // up and down go row by row, and come out on the weather that is chosen
    s._nav = a => { if (a !== 'up' && a !== 'down') return false; const rows = [[...s.querySelectorAll('.now .f')], [day], tiles, [s.querySelector('.foot .f')]], i = rows.findIndex(r => r.includes(ui.foc)), R = rows[i + (a === 'up' ? -1 : 1)]; if (i < 0) return false; if (R) ui.focus(R === tiles ? tiles.find(t => t.classList.contains('sel')) : R[0]); return true; };
    let raf = 0, seen = -1, kind = '', stale = [], wide = 0; const loop = () => {
      raf = requestAnimationFrame(loop); const H = w.hour; if (cv.clientWidth !== wide) { wide = cv.clientWidth; seen = -1; stale = [...tiles]; reach(); }
      if (H !== seen) { if (Math.abs(H - (S.at ?? -9)) > .2 || !w.glide) { S.at = H; stale = [...tiles]; } seen = H; clock.textContent = clockText(H); drawDay(cv, S, H); day.setAttribute('aria-valuetext', clockText(H)); } const p = `${partOf(H)}, ${KINDS[w.kind].name.toLowerCase()}`; if (p !== kind) part.textContent = kind = p;
      for (let i = 0; i < 2 && stale.length; i++) { const t = stale.shift(); drawTile(t.firstChild, t._k, H); } // two pictures a frame keep the strip under the finger
    }; mark(); loop(); s._sky = true; s._off = () => { cancelAnimationFrame(raf); if (!g.out) g.pf.d.sky = w.save(); g.pf.save(); }; return s;
  };
}
