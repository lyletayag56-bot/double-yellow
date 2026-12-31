// Who is at the car show on a certain night, in what, and what has been done to it. Every night is another one, and the same night always looks the same: all of it follows from
// its number. The first evening somebody sees is the list in src/data/meet.js; the others are put together here from src/data/builds.js. No DOM, no three.js.
import { CREW, DONUT, SET } from '../data/meet.js';
import { REGULARS, RIDERS, BILL, PALETTES, BUILDS, SUITS, STARS, MOTTOS, LINES } from '../data/builds.js';
import { CARS } from '../data/cars.js';
import { PATTERNS, settings } from './glow.js';
import { rng, clamp } from '../core/math.js';

const CAR = id => CARS.find(c => c.id === id), MODELS = Object.keys(SUITS), BIKES = CARS.filter(c => c.kind === 'bike').map(c => c.id), N = PALETTES.length, GOLD = ['#b8862b', '#e0b84a', '#a8702e'];
const hsl = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), M = Math.max(...c), m = Math.min(...c), d = M - m, l = (M + m) / 2; return { h: !d ? 0 : M === c[0] ? ((c[1] - c[2]) / d * 60 + 360) % 360 : M === c[1] ? (c[2] - c[0]) / d * 60 + 120 : (c[0] - c[1]) / d * 60 + 240, s: d ? d / (1 - Math.abs(2 * l - 1)) : 0, l }; };
/** The same colour, but as light as l. */
const shade = (x, l) => { const { h, s } = hsl(x), a = s * Math.min(l, 1 - l); return '#' + [0, 8, 4].map(n => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }).join(''); };

/** Does a car go with the motto of the night? c: its look, low: how far it has been let down. */
export function fits(motto, id, c, low = 0) {
  if (!motto) return false; const S = CAR(id), P = hsl(c.paint), g = settings(c); switch (motto.id) {
    case 'chrome': return c.finish === 'chrome'; case 'low': return low <= -.8; case 'candy': return P.l > .42 && P.s > .28 && P.l < .93; case 'wings': return c.spoiler === 'gt'; case 'dark': return P.l < .22 && (S.kind === 'bike' || (c.tint ?? .45) >= .75); case 'mud': return ['offroad', 'rally'].includes(c.tyre || S.tyre);
    case 'rainbow': return g?.C === 9; case 'stripes': return S.kind === 'bike' ? c.paint2 !== S.defaults.paint2 : [1, 2, 3, 4, 7].includes(c.livery); case 'gold': { const r = hsl(c.rimColor); return r.h > 24 && r.h < 52 && r.s > .35 && r.l > .2 && r.l < .75; } case 'race': return S.kind === 'bike' ? S.cls <= 'B' : c.kit === 'race' && c.spoiler === 'gt'; case 'green': return P.h > 68 && P.h < 182 && P.s > .1;
    case 'matte': return c.finish === 'matte' || c.finish === 'satin'; case 'music': return g?.by === 'music'; case 'light': return P.l > .60 && P.s < .52; case 'blue': return P.h > 172 && P.h < 258 && P.s > .2; case 'old': return S.year < 1997; } return false;
}
/** Points for sticking to it. */
export const BONUS = 6;

/** The look of one car. r: random numbers, m: its place among the models, which makes sure that no two cars in a night share their colours and none has yesterday's. */
function dress(S, build, pal, kth, r, motto, pattern, star) {
  const B = BUILDS[build], P = S.parts || {}, bike = S.kind === 'bike', from = L => { const k = Math.floor(r() * L.length); return [...L.slice(k), ...L.slice(0, k)]; }, part = (k, L) => from(L).find(v => (P[k] || []).includes(v)) ?? S.defaults[k], plain = B?.plain; let low = bike ? 0 : B.low, hop = 0;
  const c = plain ? { paint: S.colors[Math.floor(r() * S.colors.length)].hex, finish: 'gloss', paint2: S.defaults.paint2, rimColor: S.defaults.rimColor } : { paint: pal.p, finish: pal.f[Math.floor(r() * pal.f.length)], paint2: pal.q, rimColor: pal.r };
  if (!bike) { Object.assign(c, { livery: B.livery[Math.floor(r() * B.livery.length)], livColor: pal.l, rim: plain ? S.defaults.rim : from(B.rim)[0], caliper: plain ? S.defaults.caliper : pal.c, spoiler: part('spoiler', B.spoiler), kit: part('kit', B.kit), hood: part('hood', B.hood), tint: B.tint[Math.floor(r() * B.tint.length)], tyre: B.tyre[0] === 'slick' && S.rating <= 580 ? 'sport' : B.tyre[0] }); hop = r() < (B.hop || 0) ? 1 : 0; if (S.dims.height > 1.6 && low < 0) low = -1; }
  // the light
  const two = pal.g, C = r() < .10 ? 9 : r() < .74 ? 2 : 1, x = r(), g = { glow: two[0], glow2: two[1], glowK: plain ? 'steady' : pattern.id, glowC: plain ? 1 : pattern.id === 'fire' ? 2 : C, glowV: +(.36 + r() * .26).toFixed(2), glowL: +(.25 + r() * .6).toFixed(2) }; if (!plain) { if (pattern.use.includes('P') && !['ball', 'turns'].includes(pattern.id)) g.glowP = ['round', 'round', 'back', 'back', 'side', 'doors'][Math.floor(r() * 6)]; if (pattern.use.includes('D')) g.glowD = [1, 1, -1, 0][Math.floor(r() * 4)]; if (pattern.use.includes('N')) g.glowN = clamp(Math.round((pattern.n || 1) + (r() - .4) * 3), 1, 8); if (pattern.use.includes('S') && x < .30) g.glowS = 'music'; if (r() < (star ? 1 : .38)) g.glowW = true; } Object.assign(c, g);
  // the motto
  if (motto && !plain) switch (motto.id) {
    case 'chrome': c.finish = 'chrome'; if (hsl(c.paint).l < .34) c.paint = shade(c.paint, .38); /* dark chrome only looks black */ break; case 'low': if (!bike) { low = -1; if (S.offroad < .6 && r() < .3) hop = 1; if (c.tyre === 'offroad' || c.tyre === 'rally') c.tyre = 'street'; if (c.hood === 'rack' || c.hood === 'box') c.hood = 'stock'; } break; case 'wings': if ((P.spoiler || []).includes('gt')) c.spoiler = 'gt'; break;
    case 'dark': if (!bike) c.tint = 1; break; case 'mud': if (!bike) { c.tyre = S.offroad > .5 ? 'offroad' : 'rally'; low = S.offroad > .5 ? 1 : .6; c.rim = S.offroad > .5 ? 'beadlock' : 'five'; hop = 0; } break; case 'rainbow': c.glowC = 9; break; case 'stripes': if (!bike) c.livery = [1, 2, 3, 4, 7][Math.floor(r() * 5)]; break;
    case 'gold': c.rimColor = GOLD[Math.floor(r() * 2)]; break; case 'race': if (!bike) { c.kit = part('kit', ['race']); if ((P.spoiler || []).includes('gt')) c.spoiler = 'gt'; c.livery ||= 4; } break; case 'matte': c.finish = r() < .6 ? 'matte' : 'satin'; break; case 'music': if (!pattern.use.includes('S')) c.glowK = 'bars'; else c.glowS = 'music'; break;
  }
  if (motto?.tag && kth > 0) { /* the second and third car in the same colours are a shade lighter or darker */ c.paint = shade(c.paint, clamp(hsl(c.paint).l * (kth % 2 ? .84 : 1.14), .05, .94)); }
  if (bike) { delete c.glowW; } return { c, low, hop };
}
/** What somebody could say about their car, the most striking things first. */
function topics(S, c, low, hop, build, r) {
  const L = [], g = settings(c), add = (w, k) => { if (k) L.push([w * (.55 + r() * .9), k]); }; if (BUILDS[build]?.plain) return ['plain', 'new']; if (S.kind === 'bike') add(2.6, 'bike'); if (g) add(1.7, 'glow:' + (g.C === 9 && r() < .5 ? 'all' : g.k)); if (hop) add(3, 'hop'); if (c.finish === 'chrome') add(1.8, 'chrome'); if (c.finish === 'matte') add(1.3, 'matte'); if (c.finish === 'pearl') add(1.1, 'pearl'); if (S.kind !== 'bike') { if (c.spoiler === 'gt') add(1.5, 'gt'); if (low <= -.8) add(1.3, 'low'); if (low >= .5) add(1.9, 'high'); if (c.kit === 'race') add(.8, 'race'); if (c.livery) add(.9, 'livery'); if (c.tyre === 'slick') add(1.2, 'slick'); if (c.tint === 1) add(.9, 'tint'); add(.8, 'rims'); if (['rack', 'box', 'skis'].includes(c.hood)) add(2.2, 'roof'); if (S.year < 1996) add(1.5, 'old'); if (S.dims.length < 3.8) add(1.8, 'small'); if (S.id === 'parcel') add(2, 'van'); if (S.id === 'cab') add(2, 'cab'); if (S.cls === 'S' || S.cls === 'X') add(1.4, 'super'); if (S.engine.layout === 'ev') add(1.8, 'ev'); } add(1.0, 'new'); return L.sort((a, b) => b[0] - a[0]).map(l => l[1]);
}

const DONE = new Map();
/** n: the number of the night. -> { n, motto, crew: [{ id, own, seed, old, name, say, low, hop, c }], donut, song }. The first one stands on the turntable, the bikes come last. */
export function lineup(n) {
  if (DONE.has(n)) return DONE.get(n); const L = n <= 1 ? { n, motto: null, crew: CREW, donut: DONUT, song: 0 } : another(draw(n), n > 2 ? draw(n - 1).crew : CREW, draw(n + 1).crew); if (DONE.size > 6) DONE.delete(DONE.keys().next().value); DONE.set(n, L); return L;
}
/** Whoever happens to come in the colours of the night before gets others. */
function another(L, was, next) {
  for (const e of L.crew) { if (!was.some(q => q.id === e.id && q.c.paint === e.c.paint)) continue; const c = e.c, tag = L.motto?.tag, P = PALETTES.filter(p => (!tag || p.t.split(' ').includes(tag)) && ![...was, ...next].some(q => q.id === e.id && q.c.paint === p.p)).sort((a, b) => L.crew.filter(q => q.c.paint === a.p).length - L.crew.filter(q => q.c.paint === b.p).length)[0], keep = ['chrome', 'matte'].includes(L.motto?.id); for (const [k, v] of [['paint', P.p], ['paint2', P.q], ['livColor', P.l], ['rimColor', L.motto?.id === 'gold' ? c.rimColor : P.r], ['caliper', P.c], ['glow', P.g[0]], ['glow2', P.g[1]], ['finish', keep || P.f.includes(c.finish) ? c.finish : P.f[0]]]) if (c[k] !== undefined) c[k] = v; e.name = [...P.n, ...PALETTES.flatMap(p => p.n)].find(t => !L.crew.some(q => q.name === t)); c.plate = e.name.toUpperCase(); } return L;
}
function draw(n) {
  const r = rng(n * 7919 + 13), mix = L => { const a = [...L]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  /* every third night or so is open house; otherwise the mottos take turns */ const motto = n % 4 === 1 ? null : MOTTOS[(n - 1 - Math.floor((n + 2) / 4)) % MOTTOS.length], likes = id => motto?.id === 'old' ? CAR(id).year < 1997 : motto?.id === 'mud' && CAR(id).offroad > .6;
  /* no model twice, except on nights that are about a few of them */ const stars = STARS.filter(id => !['old', 'mud'].includes(motto?.id) || likes(id)), star = stars[(n * 5) % stars.length], all = mix(MODELS), wanted = all.filter(likes), models = [...wanted, ...wanted, ...all.filter(id => !likes(id))], first = models.indexOf(star); models.splice(first, 1); models.length = 19; const bikes = mix(BIKES).slice(0, 3 + (r() < .6 ? 1 : 0) + (r() < .35 ? 1 : 0)), taken = new Set(), crew = [], names = new Set(), used = new Map(), said = new Set(), cast = [];
  /* somebody for every car: the ones with the fewest to choose from go first */ const who = (ids, L, at) => { const left = ids.map((id, i) => [id, i + at]).sort((a, b) => L.filter(o => o.cars.includes(a[0])).length - L.filter(o => o.cars.includes(b[0])).length); for (const [id, i] of left) { const other = o => o.cars.filter(k => k !== id && left.some(q => q[0] === k && !cast[q[1]])).length, C = mix(L).filter(o => !taken.has(o.own)), o = C.filter(o => o.cars.includes(id)).sort((a, b) => other(a) - other(b))[0] || C[0]; cast[i] = o; taken.add(o.own); } }; who([star, ...models], REGULARS, 0); who(bikes, RIDERS, 20);
  const deck = mix(PATTERNS.filter(p => p.id !== 'revs' && p.id !== 'steady')), fine = deck.findIndex(p => ['comet', 'dashes', 'wave', 'headon', 'band', 'fire', 'north', 'disco', 'wheel', 'rain'].includes(p.id)), base = (m, n) => (m * 5 + n * 11 + Math.floor(n / N) * 7) % N, tagged = motto?.tag ? PALETTES.filter(p => p.t.split(' ').includes(motto.tag)) : null; let t = 0, plain = false; [deck[0], deck[fine]] = [deck[fine], deck[0]];
  [star, ...models, ...bikes].forEach((id, i) => {
    const S = CAR(id), bike = S.kind === 'bike', m = bike ? MODELS.length + BIKES.indexOf(id) : MODELS.indexOf(id), sticks = motto && (!i || r() < .72), near = [base(m, n - 1), base(m, n + 1)], pattern = deck[i % deck.length], o = cast[i]; let pal; if (sticks && tagged) { do pal = tagged[(t++ + n) % tagged.length]; while (near.includes(PALETTES.indexOf(pal))); } else { let k = base(m, n); while (used.has(PALETTES[k]) || near.includes(k)) k = (k + 1) % N; pal = PALETTES[k]; }
    let build = null; if (!bike) { const L = SUITS[id].split(' ').filter(b => b !== 'sleeper' || (!plain && !sticks)); build = !i ? (L.includes('show') ? 'show' : L[0]) : L[Math.floor(r() * L.length)]; if (motto?.id === 'race' && sticks && L.includes('track')) build = 'track'; if (build === 'sleeper') plain = true; }
    const k = used.get(pal) || 0; used.set(pal, k + 1); const D = dress(S, build, pal, k, r, sticks ? motto : null, pattern, !i); let name = null; for (let q = 0; q < 3 && !name; q++) { const c = pal.n[(m + n + k + q) % 3]; if (!names.has(c)) name = c; } if (!name) for (const p of PALETTES) { name = p.n.find(c => !names.has(c)); if (name) break; } names.add(name); D.c.plate = name.toUpperCase();
    let say = null; for (const q of topics(S, D.c, D.low, D.hop, build, r)) { const L = q.startsWith('glow:') ? LINES.glow[q.slice(5)] : LINES[q], a = Math.floor(r() * L.length); for (let j = 0; j < L.length && !say; j++) { const s = L[(a + j) % L.length]; if (!said.has(s)) say = s; } if (say) break; } said.add(say);
    crew.push({ id, own: o.own, seed: o.seed, ...(o.old ? { old: 1 } : {}), name, say, ...(bike ? {} : { low: D.low }), ...(D.hop ? { hop: 1 } : {}), c: D.c });
  });
  /* somebody always jumps */ if (!crew.some(e => e.hop)) { const e = crew.slice(1).find(e => e.low <= -.8 && CAR(e.id).dims.height < 1.7); if (e) { e.hop = 1; } }
  const S = CAR(BILL.cars[n % BILL.cars.length]), pal = PALETTES[(n * 17 + 3) % N], D = dress(S, 'drift', pal, 0, r, null, deck[(n * 3) % deck.length], false), nm = BILL.names[n % BILL.names.length]; D.c.plate = nm[1]; return { n, motto, crew, donut: { id: S.id, own: 'Rubber Bill', name: nm[0], say: BILL.say[n % BILL.say.length], low: -.5, c: D.c }, song: n % SET.length };
}
