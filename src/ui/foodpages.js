// The pages of the phone about eating: the bag with everything somebody has bought and not had yet, the food book with all there is to taste on the island, and the slip after paying.
import { C, W, H } from './phonekit.js';
import { APPS } from './phoneapps.js';
import { FOOD, BOOK, EFFECTS, PIC, picCell } from '../data/food.js';
import { BRANDS } from '../data/shops.js';
import { portions } from '../game/eating.js';
import { cr } from './hud.js';
import { clamp } from '../core/math.js';

const ROOM = 16, USE = { rain: 'Opens when it rains', wash: 'For a shiny car', fix: 'For dents and scratches', spark: 'Best in the dark' }, cap = s => s.charAt(0).toUpperCase() + s.slice(1), things = n => `${n} ${n === 1 ? 'thing' : 'things'}`, left = s => s < 60 ? `${Math.max(1, Math.round(s))} s` : `${Math.round(s / 60)} min`;
let sheet = null;
/** The picture of a dish, in any size. grey: 0 to 1, how much of a secret it still is. */
export function pic(p, key, x, y, s, grey = 0) { if (!sheet) { sheet = new Image(); sheet.onload = () => { sheet.ok = true; }; sheet.src = new URL('../../assets/food.webp', import.meta.url); } if (!sheet.ok) { p.ph.dirty = true; return; } const [a, b] = picCell(key), g = p.g; g.save(); if (grey) { g.globalAlpha = 1 - .55 * grey; g.filter = `grayscale(${grey})`; } g.drawImage(sheet, a, b, PIC.s, PIC.s, x, y, s, s); g.restore(); }
const icon = (p, key, grey) => (g, x, y, s) => pic(p, key, x - 3, y - 3, s + 6, grey);

/** Everything they have with them. */
export const bag = (p, ph) => {
  const G = ph.g, me = ph.p, M = G.meals, N = M.of(me), B = M.bag(me), fx = M.d.fx[me.i], on = Object.keys(EFFECTS).filter(k => fx[k] > 0), n = B.length, out = ph.out_ && n > 0; p.head('My bag', C.blue, { sub: n ? `${things(n)}${n > ROOM - 5 ? `, room for ${ROOM - n} more` : ''}` : 'Nothing in it' }); p.page(82, H); let y = 4;
  for (const k of on) { const e = EFFECTS[k]; p.box(12, y, W - 24, 32, 9, e.c); p.text(e.say, 24, y + 21, 14, { w: 800, c: '#fff', max: 168 }); p.text(left(fx[k]), W - 24, y + 21, 14, { w: 800, c: '#fff', al: 'right' }); y += 37; } if (on.length) y += 3;
  const row = (id, e, act, sub, o = {}) => { const f = e.f, k = f.kind ? 1 - e.u / portions(f) : 1; p.row(id, y, 54, act, { title: f.name, sub, icon: icon(p, f.key), c: out ? '#f6d9d3' : C.card, right: k < 1 ? (g, x, yy, h) => { p.bar(x - 32, yy + h - 20, 32, 6, k, C.line); return -8; /* in the lower line: the name has all the room */ } : undefined, ...o }); y += 59; };
  if (N.hand) row('hand', N.hand, () => { M.away(me); }, 'In your hand', { first: true }); if (N.tray) { p.box(12, y, W - 24, 40, 11, '#fff'); p.text(`On your tray: ${things(N.tray.L.length)}`, 24, y + 25, 14.5, { w: 700 }); y += 45; }
  B.forEach((e, i) => { const f = e.f, E = EFFECTS[f.gives]; row('b' + i, e, () => { if (out) { M.throw_(me, i); return; } if (f.use !== 'rain') ph.P.close(me); M.use(me, i); }, out ? 'Tap to throw it away' : E ? `${cap(E.short)} for ${f.min} min` : USE[f.use], { first: !i && !N.hand }); });
  if (!n && !N.hand) { p.wrap('Order something in a restaurant, or buy it in a store. What you do not finish comes along in your bag.', 22, y + 20, W - 44, 14.5, { c: C.grey }); y += 92; p.button('near', 12, y, W - 24, 46, 'Show me the nearest one', () => { const S = M.nearest(me); if (S) go(ph, S); }, { first: true, c: C.blue, s: 15.5 }); y += 54; }
  const all = M.all, got = M.count; p.row('book', y + 4, 58, () => ph.open(book), { title: 'Food book', sub: `${got} of ${all} tasted`, right: (g, x, yy, h) => { p.bar(x - 44, yy + h / 2 - 3, 44, 7, got / all, C.brown); return 46; }, icon: (g, x, y, s) => bookIcon(g, x, y, s) }); y += 67; if (n) { p.button('out', 12, y, W - 24, 38, out ? 'Done' : 'Throw something away', () => { ph.out_ = !out; }, { c: out ? C.red : '#8b877c', s: 14 }); y += 44; } p.done(y + 8);
}; bag.dark = true; bag.live = .5;
const go = (ph, S) => { const D = S.stop && !ph.p.foot ? S.stop : S; ph.g.guide(ph.p, { x: D.x, z: D.z, y: S.y, name: S.name }); ph.home(); ph.open(APPS.drive); };
function bookIcon(g, x, y, s) { g.save(); g.translate(x, y); g.scale(s / 60, s / 60); g.fillStyle = C.brown; g.beginPath(); g.roundRect(8, 7, 44, 47, 6); g.fill(); g.fillStyle = '#f5f2e7'; g.fillRect(14, 45, 38, 5); g.fillStyle = '#f5f2e7'; for (const [a, b] of [[22, 3], [27, 3], [32, 3]]) { g.beginPath(); g.roundRect(a, 14, b - .6, 12, 1); g.fill(); } g.beginPath(); g.roundRect(22, 23, 12.4, 4, 2); g.fill(); g.beginPath(); g.roundRect(26.6, 25, 3.2, 15, 1.6); g.fill(); g.beginPath(); g.ellipse(41, 20, 4.6, 7, 0, 0, 7); g.fill(); g.beginPath(); g.roundRect(39.4, 25, 3.2, 15, 1.6); g.fill(); g.restore(); }

/** All there is to taste, place by place. */
export const book = (p, ph) => {
  const G = ph.g, M = G.meals, D = M.d; p.head('Food book', C.brown, { sub: `${M.count} of ${M.all} tasted` }); p.page(82, H); p.wrap('Have everything a place has to offer, and it gives you a stripe.', 18, 20, W - 36, 14, { c: C.grey, lh: 18 }); let y = 50;
  BOOK.forEach((b, i) => { const n = b.keys.filter(k => D.tasted[k]).length, m = b.keys.length, all = n >= m; p.row('p' + b.id, y, 52, () => ph.open(menu, b), { title: b.name, sub: all ? 'All of it' : n ? `${n} of ${m}` : 'Nothing yet', first: !i, icon: b.id === 'store' ? (g, x, y, s) => p.badge('dusk', x, y, s) : (g, x, y, s) => p.badge(b.id, x, y, s), right: (g, x, yy, h) => { if (all) { tick(g, x - 15, yy + h / 2, 11, C.brown); return 30; } p.bar(x - 40, yy + h / 2 - 3, 40, 6, n / m, C.brown); return 42; } }); y += 57; }); p.done(y + 8);
}; book.dark = true;
function tick(g, x, y, r, c) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = r * .26; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(x - r * .45, y + r * .02); g.lineTo(x - r * .1, y + r * .38); g.lineTo(x + r * .48, y - r * .36); g.stroke(); }
/** One place in the book: what it has, and what of that one has had. */
const menu = (p, ph, b) => {
  const G = ph.g, M = G.meals, T = M.d.tasted, B = BRANDS[b.id] || BRANDS.dusk, n = b.keys.filter(k => T[k]).length; p.head(b.name, B.c, { sub: `${n} of ${b.keys.length} tasted` }); p.page(82, H); p.button('way', 12, 4, W - 24, 44, 'Show me the way', () => { const S = M.nearest(ph.p, b.id); if (S) go(ph, S); }, { c: C.green, first: true, s: 16 }); let y = 56;
  for (const k of b.keys) { const f = FOOD[k], m = T[k] || 0; p.row(k, y, 50, null, { title: f.name, sub: m ? m === 1 ? 'Had it once' : `Had it ${m} times` : `${f.price} cr`, icon: icon(p, k, m ? 0 : 1), right: m ? (g, x, yy, h) => { tick(g, x - 9, yy + h / 2, 9, C.brown); return 20; } : undefined }); y += 54; } p.done(y + 8);
}; menu.dark = true;

/** The slip that comes up when somebody has paid: { b: where, cr, n: how many things }. */
export const paid = (p, ph, o) => {
  const t = ph.t - (o.t ??= ph.t), g = p.g, k = clamp((t - .45) / .22, 0, 1); p.box(0, 0, W, H, 0, C.blue); p.sign(o.b, 24, 72, W - 48); p.text(cr(o.cr), W / 2, 196, 46, { w: 900, c: '#fff', al: 'center', max: W - 24 }); p.text(things(o.n), W / 2, 224, 15, { w: 600, c: '#ffffffc0', al: 'center' }); g.strokeStyle = '#ffffff40'; g.lineWidth = 7; g.beginPath(); g.arc(W / 2, 334, 52, 0, 7); g.stroke(); g.strokeStyle = '#fff'; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.arc(W / 2, 334, 52, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(t / .45, 0, 1)); g.stroke(); if (k > 0) { g.lineWidth = 9; g.beginPath(); const P = [[-22, 2], [-6, 18], [24, -16]].map(([a, b]) => [W / 2 + a, 334 + b]); g.moveTo(...P[0]); const a = Math.min(1, k / .4), b = clamp((k - .4) / .6, 0, 1); g.lineTo(P[0][0] + (P[1][0] - P[0][0]) * a, P[0][1] + (P[1][1] - P[0][1]) * a); if (b) g.lineTo(P[1][0] + (P[2][0] - P[1][0]) * b, P[1][1] + (P[2][1] - P[1][1]) * b); g.stroke(); } p.text(k > 0 ? 'Paid' : 'Hold it to the reader', W / 2, 426, k > 0 ? 26 : 17, { w: 900, c: '#fff', al: 'center' });
}; paid.dark = true; paid.live = .03;

/** What the home screen shows of the bag: a wide button with the first things in it. */
export function peekBag(p, ph, x, y, w, h) {
  const G = ph.g, M = G.meals, me = ph.p, B = M.bag(me), N = M.of(me), L = [...(N.hand ? [N.hand] : []), ...B], on = p.hit('bag', x, y, w, h, () => ph.open(bag)); p.box(x, y, w, h, 15, on ? '#ffffff4d' : '#ffffff2b'); if (on) p.edge(x - 2, y - 2, w + 4, h + 4, 17, C.line, 2.8); p.text('My bag', x + 14, y + h / 2 + 5.5, 15.5, { w: 800, c: '#fff' }); if (!L.length) { p.text('empty', x + w - 14, y + h / 2 + 5, 14, { w: 600, c: '#ffffffb0', al: 'right' }); return; } const s = h - 2, m = Math.min(4, L.length), d = Math.min(s * .84, 34); for (let i = 0; i < m; i++) pic(p, L[i].f.key, x + w - 8 - s - (m - 1 - i) * d, y + 1, s); if (L.length > m) { p.g.fillStyle = C.ink; p.g.beginPath(); p.g.arc(x + w - 9, y + 8, 10, 0, 7); p.g.fill(); p.text(L.length, x + w - 9, y + 12.5, 12, { w: 900, c: '#fff', al: 'center' }); }
}
