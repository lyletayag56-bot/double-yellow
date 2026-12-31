// The light under a car, and how it moves. A strip of 96 lights runs once round the car: it starts in the middle of the front bumper, goes down the left side, across the back
// and up the right side. What every one of them shows right now is worked out here. The game, the little cars in the garage and the tests all ask this file. No DOM, no three.js.
import { clamp, lerp, smooth, hash2 } from '../core/math.js';

/** Lights in a strip, and copies of it, each more blurred than the one before: further away from a strip its colours run into each other. */
export const LIGHTS = 96, BLUR = 4;
/** What is kept with a car. glow: colour, or nothing for no light at all. Whatever is missing is as the pattern likes it best. */
export const KEYS = ['glow', 'glow2', 'glowK' /* pattern */, 'glowC' /* 1 one colour, 2 two, 9 all of them */, 'glowP' /* path */, 'glowD' /* 1 one way, -1 the other, 0 there and back */, 'glowV' /* speed 0..1 */, 'glowL' /* length 0..1 */, 'glowN' /* how many */, 'glowB' /* brightness 0..1 */, 'glowS' /* what it goes by: '' itself, road, music */, 'glowX' /* shows the brakes */, 'glowW' /* the wheels are lit as well */, 'glowI' /* and it shines into the footwells */];
export const glowOf = c => { const o = {}; for (const k of KEYS) if (c?.[k] !== undefined) o[k] = c[k]; return o; };

export const COLOURS = ['#ff2a2a', '#ff5a1c', '#ff8a1c', '#ffd21c', '#b8ff1c', '#38ff6a', '#1cffc0', '#1ce0ff', '#3a9bff', '#3a5bff', '#7a3aff', '#b04bff', '#ff4bd0', '#ff2f7a', '#ffffff', '#ffc890'];
/** Colours that look good together. */
export const PAIRS = [['#ff4bd0', '#1ce0ff'], ['#ff2a2a', '#3a5bff'], ['#38ff6a', '#b04bff'], ['#ffd21c', '#ff2a2a'], ['#1ce0ff', '#ffffff'], ['#b04bff', '#ff8a1c'], ['#38ff6a', '#1ce0ff'], ['#ff8a1c', '#3a5bff'], ['#ff2f7a', '#ffd21c'], ['#ffffff', '#ff2a2a'], ['#3a5bff', '#1cffc0'], ['#b8ff1c', '#7a3aff'], ['#ffc890', '#ff5a1c'], ['#7a3aff', '#ff4bd0']];
export const PATHS = [['round', 'Round the car'], ['back', 'Front to back'], ['side', 'Side to side'], ['doors', 'From the doors']];
export const WAYS = [[1, 'One way'], [-1, 'The other way'], [0, 'There and back']];
export const DRIVES = [['', 'Its own speed'], ['road', 'The road'], ['music', 'The music']];

const TAU = Math.PI * 2, fr = x => x - Math.floor(x), S = smooth, { floor, exp, cos, abs, min, max } = Math;
/** 1 from 0 to w, with soft edges of e. x goes round from 0 to 1. */
const bit = (x, w, e) => S(0, e, x) * (1 - S(w, w + e, x));
/** Soft noise that goes round after p steps of c, so that it has no seam. */
function noise(c, p, t, s) { const x = c * p, i = floor(x), f = x - i, j = floor(t), g = t - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), a = ((i % p) + p) % p, b = (a + 1) % p; return lerp(lerp(hash2(a, j, s), hash2(b, j, s), u), lerp(hash2(a, j + 1, s), hash2(b, j + 1, s), u), v); }

// Every pattern says how much of the first (q.a) and of the second colour (q.b) there is at c, its place along the path, 0 to 1.
// q.t: where it has got to, runs backwards as well   q.T: time, in the same steps   q.s: which way it is moving   q.n, q.l: how many, how long   q.two: there is a second colour
// q.e: how wide one light is   q.loop: the path ends where it began   q.hit: how loud the beat is   q.rev: how fast the engine turns   q.soft: no flashes, please
// use: what can be set: Path, Direction, V speed, Length, Number, S what it goes by.   v: steps a second   m: steps in a beat   cap: never more steps a second than this. Whatever
// flashes stays at three flashes a second or fewer: faster ones can bring on a fit in some people.
export const PATTERNS = [
  { id: 'steady', name: 'Steady', say: 'Simply on.', use: '', v: .10, m: 1 / 16, p: 'back', at(c, q) { const w = q.two ? q.loop ? .5 - .5 * cos(TAU * c) : S(.25, .75, c) : 0; q.a = 1 - w; q.b = w; } },
  { id: 'breathe', name: 'Breathing', say: 'In, and out again.', use: 'VS', v: .28, m: 1 / 4, flat: 1, at(c, q) { const v = .02 + .98 * (.5 - .5 * cos(TAU * q.T)) ** 1.6, k = q.two && floor(q.T) & 1; q.a = k ? 0 : v; q.b = k ? v : 0; } },
  { id: 'heart', name: 'Heartbeat', say: 'Two beats and a rest.', use: 'VS', v: .85, m: 1 / 2, cap: 1.2, flat: 1, at(c, q) { const p = fr(q.T), r = p - .27, x = S(0, .04, p) * exp(-p * 8) * 1.4, y = r > 0 ? S(0, .04, r) * exp(-r * 8.5) * 1.15 : 0; q.a = .03 + (q.two ? x : x + y); q.b = q.two ? y : 0; } },
  { id: 'change', name: 'Colour change', say: 'Slowly from one to the other.', use: 'VS', v: .14, m: 1 / 16, flat: 1, at(c, q) { const w = .5 - .5 * cos(TAU * q.T); q.a = q.two ? 1 - w : .25 + .75 * (1 - w); q.b = q.two ? w : 0; } },
  { id: 'comet', name: 'Comet', say: 'A light with a long tail.', use: 'PDVLNS', v: .42, m: 1 / 4, n: 1, p: 'round', at(c, q) { const x = fr(q.n * q.s * (q.t - c)), v = max(exp(-x * lerp(15, 2.6, q.l)), S(1 - q.e * q.n * 1.6, 1, x)) * 1.35, h = exp(-x * lerp(26, 6, q.l)); q.a = q.two ? v * max(h, S(1 - q.e * q.n * 1.6, 1, x)) : v; q.b = q.two ? v * (1 - h) : 0; } },
  { id: 'dashes', name: 'Dashes', say: 'One after the other, all in a row.', use: 'PDVLNS', v: .16, m: 1 / 16, n: 5, p: 'round', at(c, q) { const w = bit(fr(q.n * (c - q.t)), lerp(.12, .74, q.l), min(.22, q.e * q.n)); q.a = q.two ? w : .015 + w; q.b = q.two ? (1 - w) * .85 : 0; } },
  { id: 'wave', name: 'Waves', say: 'They roll along and never break.', use: 'PDVLNS', v: .26, m: 1 / 8, n: 2, p: 'back', at(c, q) { const w = (.5 + .5 * cos(TAU * q.n * (c - q.t))) ** lerp(3.4, .7, q.l); q.a = q.two ? w : .03 + .97 * w; q.b = q.two ? 1 - w : 0; } },
  { id: 'band', name: 'Rubber band', say: 'The front end runs off, the back end snaps after it.', use: 'PDVNS', v: .55, m: 1 / 4, n: 1, p: 'round', at(c, q) { const p = fr(q.T), a = p ** 2.6, b = 1 - (1 - p) ** 2.6, x = fr(q.n * (q.s < 0 ? 1 - c : c) - a), w = min(.97, b - a + .05), on = bit(x, w, min(.1, q.e * q.n)); q.a = q.two ? on : .015 + on; q.b = q.two ? 1 - on : 0; } },
  { id: 'headon', name: 'Head-on', say: 'Two lights, one road, no brakes.', use: 'PVLNS', v: .34, m: 1 / 4, n: 1, p: 'round', at(c, q) { const k = lerp(16, 3.4, q.l), e = q.e * q.n * 1.6, x = fr(q.n * (q.T - c)), y = fr(q.n * (q.T + c)), v = max(exp(-x * k), S(1 - e, 1, x)) * 1.2, w = max(exp(-y * k), S(1 - e, 1, y)) * 1.2; q.a = q.two ? v : max(v, w) + min(v, w) * .6; q.b = q.two ? w : 0; } },
  { id: 'fill', name: 'Fill up', say: 'Light by light, then it runs out.', use: 'PDVS', v: .38, m: 1 / 8, p: 'back', at(c, q) { const p = fr(q.T), x = q.s < 0 ? 1 - c : c, e = q.e, P = lerp(-e, 1 + e, p < .5 ? p * 2 : p * 2 - 1), on = p < .5 ? 1 - S(P - e, P + e, x) : S(P - e, P + e, x); q.a = q.two ? on : .015 + on; q.b = q.two ? 1 - on : 0; } },
  { id: 'ball', name: 'Bouncing ball', say: 'Dropped at the front, lands on the rear bumper.', use: 'PVLS', v: .30, m: 1 / 8, p: 'back', at(c, q) { let x = fr(q.T) * 2.90, r = 1, k = 0; while (x > r && k < 4) { x -= r; r *= .72; k++; } x = min(1, x / r); const h = r * r * 4 * x * (1 - x), w = lerp(.05, .16, q.l), d = (c - 1 + h) / w, g = (1 - c) / .22, land = exp(-g * g) * exp(-x * 7) * r * (k ? 1 : 0); q.a = exp(-d * d) * 1.4 + (q.two ? 0 : .02 + land); q.b = q.two ? .10 + land * 1.2 : 0; } },
  { id: 'wheel', name: 'Fortune wheel', say: 'Round and round. Where it stops, nobody knows.', use: 'VLS', v: .17, m: 1 / 16, cap: .3, p: 'round', at(c, q) { const k = floor(q.T), p = fr(q.T), g = min(1, p / .72), from = hash2(k - 1, 31, 5), to = hash2(k, 31, 5), e = 1 - (1 - g) ** 2, at = from + e * (2 + fr(to - from)), fast = 1 - g, x = fr(at - c), y = 1 - x, w = lerp(.035, .10, q.l), v = max(exp(-x / (w + fast * .22)), exp(-(y * y) / (w * w * .4))), blink = g < 1 ? 1 : q.soft ? .8 : .30 + .70 * S(-.2, .2, cos(TAU * (p - .72) / .28 * 3)), f = q.two && fr(c * 8) < .5 ? .30 : .10; q.a = v * blink * 1.4; q.b = q.two ? f * (1 - min(1, v)) : 0; if (!q.two) q.a += .02; } },
  { id: 'sparks', name: 'Sparks', say: 'Here, there, somewhere else.', use: 'VLS', v: 1.1, m: 1 / 2, at(c, q) { const x = q.u * 32, j = floor(x), w = 1 - abs(fr(x) - .5) * 1.5, r = q.T * (.65 + .7 * hash2(j, 3)) + hash2(j, 4) * 9, k = floor(r), p = r - k, on = hash2(j, k, 6) < lerp(.22, .85, q.l) ? S(0, .07, p) * exp(-p * 5.5) : 0; q.a = on * w * 1.9 + (q.two ? 0 : .04); q.b = q.two ? .30 * (1 - min(1, on * 2)) : 0; } },
  { id: 'fire', name: 'Fire', say: 'Warm feet for everybody.', use: 'VS', v: 2.4, m: 1, cap: 4.5, at(c, q) { const f = noise(q.u, 9, q.T * .9, 1) * .52 + noise(q.u, 21, q.T * 2.1, 2) * .30 + noise(q.u, 41, q.T * 3.9, 3) * .18, h = clamp((f - .26) * 2.2, 0, 1), w = S(.50, .95, h); q.a = q.two ? h * (1 - w * .75) * 1.15 : .05 + h * h * 1.5; q.b = q.two ? w * h * 1.1 : 0; } },
  { id: 'north', name: 'Northern lights', say: 'Drifting curtains. No jacket needed.', use: 'VS', v: .42, m: 1 / 4, at(c, q) { const a = S(.24, .78, noise(q.u, 4, q.T, 7)), b = S(.30, .80, noise(q.u, 5, q.T * .83 + 50, 8)); q.a = q.two ? a : .08 + .92 * a; q.b = q.two ? b * .9 : 0; } },
  { id: 'rain', name: 'Raindrops', say: 'They land and spread out.', use: 'VNS', v: .75, m: 1 / 4, n: 4, at(c, q) { let a = 0, b = 0; for (let j = 0, k = q.n + 1; j < k; j++) { const r = q.T * (.85 + .3 * hash2(j, 5)) + j / k, i = floor(r), p = r - i, x = q.u - hash2(j * 7 + 1, i, 9), d = abs(x - Math.round(x)), y = (d - p * .17) / .016, z = d / .018; a += exp(-y * y) * (1 - p) ** 1.4 * 1.2; b += exp(-z * z) * exp(-p * 9) * 1.7; } q.a = q.two ? a : a + b + .03; q.b = q.two ? b + .10 : 0; } },
  { id: 'disco', name: 'Disco floor', say: 'Square by square, never the same twice.', use: 'PVNS', v: 1.5, m: 1, cap: 2.5, n: 4, p: 'round', at(c, q) { const j = floor(c * q.n * 4 - 1e-6), k = floor(q.T), g = S(.78, 1, q.T - k), x = hash2(j, k, 11), y = hash2(j, k + 1, 11), t = v => q.two ? +(v < .5) : v < .3 ? .03 : v; q.a = lerp(t(x), t(y), g); q.b = q.two ? 1 - q.a : 0; if (q.all) { q.h = x; q.a = 1 - .6 * g * (1 - g) * 2; } } },
  { id: 'turns', name: 'Take turns', say: 'You, me, you, me.', use: 'PVS', v: .72, m: 1 / 2, cap: 1, p: 'side', at(c, q) { const f = p => q.soft ? p < .5 ? Math.sin(p * TAU) ** 2 : 0 : bit(p, .10, .03) + bit(p - .18, .10, .03), p = fr(q.T), one = c < .5, x = one ? f(p) : f(fr(p + .5)); q.a = (one || !q.two ? x : 0) * 1.3; q.b = !one && q.two ? x * 1.3 : 0; } },
  { id: 'strobe', name: 'Flash', say: 'Three quick ones, then a break.', use: 'VS', v: .52, m: 1 / 4, cap: .75, flat: 1, at(c, q) { const p = fr(q.T), k = floor(p * 5), x = q.soft ? .5 - .5 * cos(TAU * p) : k < 3 ? bit(p * 5 - k, .30, .06) : 0, y = q.two && (q.soft ? floor(q.T) & 1 : k === 1); q.a = y ? 0 : x * 1.5; q.b = y ? x * 1.5 : 0; } },
  { id: 'storm', name: 'Lightning', say: 'Dark clouds, and every now and then a bolt.', use: 'VS', v: .70, m: 1 / 2, cap: 1, at(c, q) { const k = floor(q.T), p = q.T - k, x = q.u - hash2(k, 3, 13), d = abs(x - Math.round(x)), on = hash2(k, 1, 13) < .62, f = on ? (exp(-p * 9) + (p > .2 ? exp(-(p - .2) * 7) * .7 : 0)) * exp(-d * d * 14) * (q.soft ? .4 : 1.9) : 0, w = .07 + .10 * noise(q.u, 5, q.T * .5, 14); q.a = q.two ? w : w + f; q.b = q.two ? f : 0; } },
  { id: 'wire', name: 'Loose wire', say: 'It was like that when I bought it.', use: 'VS', v: .8, m: 1 / 2, cap: 1, at(c, q) { const j = floor(q.u * 4), k = floor(q.T), p = q.T - k, h = hash2(j, k, 15), on = q.soft ? h < .8 ? 1 : .55 : h < .66 ? 1 : h < .80 ? 1 - bit(p, .22, .05) * .95 : h < .92 ? .06 + .94 * S(.55, .75, p) : .62 + .30 * cos(TAU * p * 3), g = .90 + .10 * noise(q.u, 16, q.T * 2, 16); q.a = on * g; q.b = q.two ? 1 - on : 0; } },
  { id: 'bars', name: 'Music bars', say: 'As loud as the radio.', use: 'P', v: 1, m: 1, always: 'music', p: 'doors', at(c, q) { const g = S(.06, .22, fr(c * 9)), on = c < .08 + .92 * q.hit ? g : 0, top = c > q.top - .07 && c < q.top + .05 ? g : 0, w = S(.45, .75, c); q.a = (q.two ? on * (1 - w) : on + top * .8) + .015; q.b = q.two ? on * w + top : 0; } },
  { id: 'revs', name: 'Rev counter', say: 'Shows what the engine is up to.', use: 'P', v: 1, m: 1, cap: 1, always: 'engine', p: 'back', at(c, q) { const x = 1 - c, on = 1 - S(q.rev - q.e, q.rev + q.e, x), w = S(.55, .85, x), k = q.rev > .97 && !q.soft ? .55 + .45 * cos(TAU * q.T * 2.4) : 1; q.a = .03 + on * (q.two ? 1 - w : 1) * k; q.b = q.two ? on * w * 1.2 * k : 0; } }
];
export const PATTERN = Object.fromEntries(PATTERNS.map(p => [p.id, p]));

/** Whole looks to start from. */
export const READY = [
  ['Shooting star', { glow: '#ffffff', glow2: '#3a5bff', glowK: 'comet', glowC: 2, glowL: .8 }], ['Rainbow', { glow: '#ff4bd0', glowK: 'steady', glowC: 9, glowP: 'round' }], ['Lava', { glow: '#ff2a2a', glow2: '#ffd21c', glowK: 'fire', glowC: 2 }],
  ['Polar night', { glow: '#38ff6a', glow2: '#b04bff', glowK: 'north', glowC: 2 }], ['Scanner', { glow: '#ff2a2a', glowK: 'comet', glowC: 1, glowP: 'back', glowD: 0, glowL: .35, glowV: .56 }], ['Candy cane', { glow: '#ff2f7a', glow2: '#ffffff', glowK: 'dashes', glowC: 2, glowN: 6, glowL: .6 }],
  ['Carousel', { glow: '#ffd21c', glowK: 'dashes', glowC: 9, glowN: 8, glowL: .7 }], ['Runway', { glow: '#ffc890', glowK: 'dashes', glowC: 1, glowP: 'back', glowN: 5, glowL: .2, glowS: 'road' }], ['Deep sea', { glow: '#1ce0ff', glow2: '#3a5bff', glowK: 'wave', glowC: 2, glowL: .55, glowV: .38 }],
  ['Blue and red', { glow: '#3a5bff', glow2: '#ff2a2a', glowK: 'turns', glowC: 2 }], ['Party', { glow: '#ff4bd0', glow2: '#1ce0ff', glowK: 'bars', glowC: 2 }], ['Thunder', { glow: '#7a3aff', glow2: '#ffffff', glowK: 'storm', glowC: 2 }],
  ['Champagne', { glow: '#ffd21c', glowK: 'sparks', glowC: 1, glowL: .8 }], ['Red line', { glow: '#38ff6a', glow2: '#ff2a2a', glowK: 'revs', glowC: 2 }]
];

const clean = h => typeof h === 'string' && /^#[0-9a-f]{6}$/i.test(h) ? h : null, LIN = new Map();
/** Colour as light: red, green and blue, 0 to 1. */
export function lin(h) { let v = LIN.get(h); if (!v) { v = [1, 3, 5].map(i => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }); LIN.set(h, v); } return v; }
/** The second colour somebody gets who has not chosen one. */
export const partner = h => PAIRS.find(p => p[0] === h)?.[1] || PAIRS.find(p => p[1] === h)?.[0] || (h === '#ffffff' ? '#1ce0ff' : '#ffffff');
/** What is chosen, with everything filled in. null: no light. */
export function settings(c) {
  const a = clean(c?.glow); if (!a) return null; const P = PATTERN[c.glowK] || PATTERN.steady, num = (v, d, x = 0, y = 1) => Number.isFinite(v) ? clamp(v, x, y) : d, C = [1, 2, 9].includes(c.glowC) ? c.glowC : 1;
  return { k: P.id, P, C, a, b: clean(c.glow2) || partner(a), path: P.p ? PATHS.some(p => p[0] === c.glowP) ? c.glowP : P.p : 'round', way: P.use.includes('D') || P.id === 'steady' ? [1, -1, 0].includes(c.glowD) ? c.glowD : 1 : 1, v: num(c.glowV, .5), l: num(c.glowL, .5), n: Math.round(num(c.glowN, P.n || 1, 1, 8)), bright: 2 ** ((num(c.glowB, .5) - .5) * 2.6), by: P.always || (P.use.includes('S') || (P.id === 'steady' && C === 9) ? ['road', 'music'].includes(c.glowS) ? c.glowS : '' : ''), brakes: !!c.glowX, wheels: !!c.glowW, inside: !!c.glowI };
}
/** Does it do anything besides shining? */
export const moves = c => { const s = settings(c); return !!s && (s.k !== 'steady' || s.C === 9); };
/** What can be set for this one: the letters of `use`, plus C for the colours. */
export function knobs(c) { const s = settings(c); return !s ? '' : s.k === 'steady' ? s.C === 9 ? 'PDVNS' : s.C === 2 ? 'P' : '' : s.P.use; }
/** In a few words, for cards and lists. */
export function inWords(c) { const s = settings(c); return !s ? null : s.k === 'steady' ? s.C === 9 ? 'Rainbow underglow' : s.C === 2 ? 'Two-colour underglow' : 'Underglow' : `Underglow: ${s.P.name.toLowerCase()}${s.C === 9 ? ' in all colours' : ''}`; }
/** Something nobody has thought of. r: random numbers from 0 to 1. */
export function surprise(r = Math.random, not) {
  const L = PATTERNS.filter(p => p.id !== 'steady' && p.id !== not && !p.always), P = L[floor(r() * L.length)], pair = PAIRS[floor(r() * PAIRS.length)], [a, b] = r() < .5 ? pair : [pair[1], pair[0]], o = { glow: a, glow2: b, glowK: P.id, glowC: r() < .62 ? 2 : r() < .5 ? 1 : 9, glowV: +(.35 + r() * .35).toFixed(2), glowL: +(.2 + r() * .7).toFixed(2) };
  if (P.use.includes('P')) o.glowP = P.id === 'ball' || P.id === 'turns' ? P.p : PATHS[floor(r() * PATHS.length)][0]; if (P.use.includes('D')) o.glowD = [1, 1, -1, 0][floor(r() * 4)]; if (P.use.includes('N')) o.glowN = clamp(Math.round((P.n || 1) + (r() - .4) * 4), 1, 8); if (P.id === 'fire') Object.assign(o, { glow: '#ff2a2a', glow2: '#ffd21c', glowC: 2 }); return o;
}

/** From one colour to the other in 32 steps. They go by way of the hues in between: pink and cyan meet in violet and blue. Simply added up they would be white. */
const RAMP = new Map(), STEPS = 32;
function ramp(a, b) {
  const k = a + b; let r = RAMP.get(k); if (r) return r; const hsv = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), M = max(...c), m = min(...c), d = M - m; return [d < .02 ? NaN : M === c[0] ? fr((c[1] - c[2]) / d / 6) : M === c[1] ? ((c[2] - c[0]) / d + 2) / 6 : ((c[0] - c[1]) / d + 4) / 6, M ? d / M : 0, M]; }, A = hsv(a), B = hsv(b); if (Number.isNaN(A[0])) A[0] = Number.isNaN(B[0]) ? 0 : B[0]; if (Number.isNaN(B[0])) B[0] = A[0];
  const d = fr(B[0] - A[0] + .5) - .5; r = new Float32Array((STEPS + 2) * 3); for (let i = 0; i <= STEPS + 1; i++) { const w = min(1, i / STEPS), h = fr(A[0] + d * w) * 6, s = lerp(A[1], B[1], w), v = lerp(A[2], B[2], w); [5, 3, 1].forEach((n, z) => { const q = (n + h) % 6, c = v - v * s * max(0, min(q, 4 - q, 1)); r[i * 3 + z] = c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }); } if (RAMP.size > 60) RAMP.clear(); RAMP.set(k, r); return r;
}
/** The colours of the rainbow, as light. */
function hue(h, o) { h = fr(h) * 6; const f = x => { const v = clamp(abs((h + x) % 6 - 3) - 1, 0, 1); return v * v * (1.5 - .5 * v); }; o[0] = f(0); o[1] = f(4) * .82; o[2] = f(2); return o; }
const CODE = new Uint8Array(4097); for (let i = 0; i <= 4096; i++) CODE[i] = Math.round(Math.sqrt(i / 4096) * 255);
/** A bit of light lies in the texture as the root of half its strength, so that the dark end keeps its shades and two are the most there can be. */
export const code = v => CODE[v <= 0 ? 0 : v >= 2 ? 4096 : v * 2048 | 0];

const Q = { a: 0, b: 0, h: 0, c: 0, u: 0, t: 0, T: 0, s: 1, n: 1, l: .5, e: .01, two: false, all: false, loop: false, hit: 0, top: 0, rev: 0, soft: false }, H = [0, 0, 0], K = [0, 0, 0];
/** The strip of one car. */
export class Strip {
  constructor(seed = 0) { this.seed = seed; this.t = hash2(seed, 77) * 40; /* two cars next to each other are not in step */ this.px = new Float32Array(LIGHTS * 3); this.tmp = new Float32Array(LIGHTS * 3); this.at = new Float32Array(LIGHTS); this.z = new Float32Array(LIGHTS); this.b = [0, 0]; this.now = null; this.red = 0; this.back = 0; this.top = 0; this.hit = 0; this.rev = 0; this.on = null; }
  /** c: the look of the car. hw, hl: half the width and length of the ring. Returns itself, or null if there is no light. */
  set(c, hw = .75, hl = 1.95) {
    const s = settings(c); if (!s) { this.on = null; return null; } if (!this.on || s.path !== this.on.path || hw !== this.b[0] || hl !== this.b[1]) this._lay(s.path, hw, hl); if (this.on && this.on.k !== s.k) { this.top = 0; if (s.k !== 'steady') this.t = floor(this.t) + (s.P.flat ? 0 : .02); /* a new pattern starts at its beginning */ } this.on = s; return this;
  }
  /** Where each light is along the path. */
  _lay(path, w, l) {
    const P = 4 * (w + l); this.b = [w, l]; this.len = path === 'round' ? P : path === 'back' ? P / 2 : path === 'side' ? 2 * w : P / 4; this.gap = P / LIGHTS;
    for (let j = 0; j < LIGHTS; j++) { const u = (j + .5) / LIGHTS, s = u * P, x = s < w ? s : s < w + 2 * l ? w : s < 3 * w + 2 * l ? 2 * w + 2 * l - s : s < 3 * w + 4 * l ? -w : s - P, z = s < w || s > 3 * w + 4 * l ? l : s < w + 2 * l ? w + l - s : s < 3 * w + 2 * l ? -l : s - 3 * w - 3 * l; this.z[j] = z / l; this.at[j] = path === 'round' ? u : path === 'back' ? u < .5 ? 2 * u : 2 - 2 * u : path === 'side' ? .5 - .46 * x / w : min(abs(u - .25), abs(u - .75)) * 4; }
  }
  /** Time goes by. o: { v: metres a second forwards, revs: 0..1, brake: 0..1, rev: in reverse, beat: beats so far, hit: how loud, 0..1, soft: no flashes } */
  run(dt, o = {}) {
    const s = this.on; if (!s) return; const P = s.P, k = 2 ** ((s.v - .5) * 4); let v = min(P.v * k, 9 / (P.use.includes('N') ? s.n : 1), P.cap || 99);
    if (s.by === 'road') { v = (o.v || 0) / this.len; const top = 9 / (s.n || 1); v = clamp(v, -top, top); /* any faster, and the eye sees it going backwards */ if (abs(o.v || 0) < .3) v = P.v * .12; if (P.cap) v = clamp(v, -P.cap, P.cap); this.t += v * dt; }
    else if (s.by === 'music') { const B = o.beat || 0, m = P.m * 2 ** Math.round((s.v - .5) * 4), w = this.beat === undefined ? 0 : clamp(B - this.beat, 0, 1); this.beat = B; const q = w * (P.cap && dt > 0 ? min(m, P.cap * dt / max(w, 1e-6)) : m); this.t += q; } else this.t += v * dt; if (s.by !== 'music') this.beat = undefined; if (this.t > 1e5 || this.t < 0) this.t = fr(this.t) + 64;
    const hit = clamp(o.hit || 0, 0, 1); this.hit = hit > this.hit ? hit : max(hit, this.hit - dt * 3.2); this.top = this.hit > this.top ? this.hit : max(0, this.top - dt * .42); this.rev += (clamp(o.revs || 0, 0, 1) - this.rev) * (1 - exp(-14 * dt)); this.red += ((s.brakes ? clamp((o.brake || 0) * 1.6, 0, 1) : 0) - this.red) * (1 - exp(-18 * dt)); this.back += ((s.brakes && o.rev ? 1 : 0) - this.back) * (1 - exp(-12 * dt)); this.soft = !!o.soft;
  }
  /** What every light shows now, three numbers each, 0 to 2. */
  lights() {
    const s = this.on, A = lin(s.a), R = s.C === 2 ? ramp(s.a, s.b) : null, px = this.px, q = Q, P = s.P, all = s.C === 9, t = this.t, loop = s.path === 'round', still = P.id === 'steady'; q.T = t; q.s = s.way || (Math.sin(Math.PI * t) >= 0 ? 1 : -1); q.t = s.way ? t * s.way : .5 - .5 * cos(Math.PI * t); q.n = s.n; q.l = s.l; q.two = s.C === 2; q.all = all; q.loop = loop; q.e = (loop ? 1.2 : 2.4) / LIGHTS * (s.path === 'doors' ? 2 : 1); q.hit = this.hit; q.top = this.top; q.rev = this.rev; q.soft = this.soft;
    const pump = s.by === 'music' && P.id !== 'bars' ? .42 + .70 * this.hit : 1, turn = still ? q.t : q.t * .35 + t * .06;
    for (let j = 0, o = 0; j < LIGHTS; j++, o += 3) {
      const c = this.at[j]; q.u = (j + .5) / LIGHTS; q.h = 0; P.at(c, q); let r, g, b; const x = q.a * pump, y = q.b * pump; if (all) { hue(q.h || (P.flat ? P.id === 'change' ? t * .5 : floor(t) * .19 : (still ? c * s.n : c) - turn), H); r = H[0] * x; g = H[1] * x; b = H[2] * x; if (y > 0) { hue((P.flat ? floor(t) * .19 : c - turn) + .5, K); r += K[0] * y; g += K[1] * y; b += K[2] * y; } } else if (R) { const I = x + y, w = I > 0 ? y / I * STEPS : 0, i = w | 0, f = w - i, k = i * 3; r = (R[k] + (R[k + 3] - R[k]) * f) * I; g = (R[k + 1] + (R[k + 4] - R[k + 1]) * f) * I; b = (R[k + 2] + (R[k + 5] - R[k + 2]) * f) * I; } else { r = A[0] * x; g = A[1] * x; b = A[2] * x; }
      if (this.red > .01 || this.back > .01) { const w = S(-.30, -.62, this.z[j]), k = w * this.red, m = w * this.back * (1 - this.red); r = r * (1 - k - m) + 1.5 * k + .9 * m; g = g * (1 - k - m) + .012 * k + .88 * m; b = b * (1 - k - m) + .008 * k + .80 * m; } px[o] = r; px[o + 1] = g; px[o + 2] = b;
    } return px;
  }
  /** Lay it down in a texture: BLUR rows of LIGHTS dots, four bytes each, from row on. Each row is what somebody sees who is twice as far from the strip as in the row before, starting at 16 cm. */
  print(d, row) {
    let a = this.lights(), b = this.tmp; const N = LIGHTS; for (let k = 0; k < BLUR; k++) {
      if (k) { const w = max(1, Math.round(.16 * 2 ** k * .62 / this.gap)), m = 1 / (2 * w + 1); for (let z = 0; z < 3; z++) { let sum = 0; for (let j = -w; j <= w; j++) sum += a[((j % N + N) % N) * 3 + z]; for (let j = 0; j < N; j++) { b[j * 3 + z] = sum * m; sum += a[((j + w + 1) % N) * 3 + z] - a[((j - w + N) % N) * 3 + z]; } } [a, b] = [b, a]; }
      let o = (row + k) * N * 4; for (let j = 0; j < N * 3; j += 3, o += 4) { d[o] = code(a[j]); d[o + 1] = code(a[j + 1]); d[o + 2] = code(a[j + 2]); d[o + 3] = 255; }
    }
  }
  /** Which place on the strip is nearest to something x metres to the left of the middle of the car and z ahead of it. */
  spot(x, z) { const [w, l] = this.b, P = 4 * (w + l), c = clamp(z, -l, l); return z > l ? fr(clamp(x, -w, w) / P) : z < -l ? (2 * (w + l) - clamp(x, -w, w)) / P : x > 0 ? (w + l - c) / P : (3 * (w + l) + c) / P; }
  /** The colour at one place, 0 to 1 round the car, softly. For whatever has only one colour to give: a wheel, a sill, a far-off car. */
  near(u, o = [0, 0, 0], w = 3) { const j = floor(fr(u) * LIGHTS); o[0] = o[1] = o[2] = 0; for (let k = -w; k <= w; k++) { const i = ((j + k + LIGHTS) % LIGHTS) * 3; for (let z = 0; z < 3; z++) o[z] += this.px[i + z]; } for (let z = 0; z < 3; z++) o[z] /= 2 * w + 1; return o; }
}
