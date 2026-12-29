// Who drives: everything a player can choose about their character, ready-made outfits, a character out of a hat, and tidying up what was saved.
// Names and numbers only. src/render/people.js makes a figure out of them, src/ui/wardrobe.js is the screen. No DOM, no three.js.
import { clamp } from '../core/math.js';

/** From light to dark; anything between two of them works, too. */
export const SKINS = '#EFD2C1 #E6BFA6 #D9AA8B #C9946F #B47E5C #9B6A4C #81553C #674331 #4E3225 #3A251B #2B1B14'.split(' ');
export const HAIRS = { black: '#16110F', darkest: '#241812', dark: '#3A251A', brown: '#573A27', light: '#7A5637', sand: '#A07E50', blond: '#C5A268', auburn: '#6A301C', ginger: '#984A22', grey: '#85827F', silver: '#B9B5B0', white: '#D9D5CF', teal: '#2E6F74', rose: '#B4637A' };
/** The first twelve grow by themselves, the others come out of a bottle. */
export const HAIR_COLOURS = [...'black darkest dark brown light sand blond auburn ginger grey silver white'.split(' ').map(k => HAIRS[k]), '#A01F2C', '#E0607E', '#B4637A', '#7A3FA0', '#2F4FB0', '#2E6F74', '#2F8A4C', '#E07A2B'];
/** Cloth, leather and paint. */
export const COLOURS = '#ECEAE5 #DDD5C4 #969A9E #64676B #36383C #1B1B1D #1D2740 #2B4FA0 #47678A #8DB1CE #1E6769 #9CC7AE #264838 #5A5E38 #A9C23F #E8CE82 #C6932F #E07A2B #D66E5A #B72E2C #5B1F2B #C98C8E #9389B3 #55365A #C3AD8A #AA7F50 #8E6240 #5A3722 #4B3428'.split(' ');
export const EYES = { brown: ['Brown', '#5A3018'], hazel: ['Hazel', '#7A5A24'], green: ['Green', '#5C7A42'], blue: ['Blue', '#5A86B0'], grey: ['Grey', '#7E8A90'], dark: ['Dark', '#24140C'], amber: ['Amber', '#A8641C'], violet: ['Violet', '#6A58A8'] };
export const LIPS = '#8E2A38 #B3303C #C2475A #7A2036 #A8553E #D0727C #5A2A44'.split(' ');

const of = o => Object.entries(o).map(([k, v]) => [k, v]);
/** Every list on the screen: [what is saved, what it says]. */
export const LISTS = {
  sex: of({ m: 'Male', f: 'Female' }),
  hair: of({ bald: 'Bald', buzz: 'Buzz cut', crop: 'Short', side: 'Side parting', slick: 'Combed back', quiff: 'Quiff', mop: 'Tousled', curls: 'Curls', afro: 'Afro', hawk: 'Mohawk', bob: 'Bob', fringe: 'Bob with fringe', long: 'Long', waves: 'Long waves', pony: 'Ponytail', bun: 'Bun', buns: 'Two buns', braids: 'Braids', locs: 'Dreadlocks' }),
  beard: of({ none: 'None', stubble: 'Stubble', tache: 'Moustache', goatee: 'Goatee', full: 'Full beard' }),
  glasses: of({ none: 'None', clear: 'Glasses', dark: 'Sunglasses' }),
  hat: of({ none: 'None', cap: 'Cap', back: 'Cap, backwards', beanie: 'Beanie', bucket: 'Bucket hat', straw: 'Straw hat', cowboy: 'Cowboy hat', beret: 'Beret', phones: 'Headphones', hijab: 'Headscarf', hard: 'Hard hat', toque: 'Chef’s hat' }),
  helmet: of({ ride: 'On motorbikes and in races', always: 'Always', never: 'Never' }),
  top: of({ suit: 'Race suit', tee: 'T-shirt', polo: 'Polo shirt', tank: 'Tank top', shirt: 'Shirt', knit: 'Jumper', hoodie: 'Hoodie', leather: 'Leather jacket', denim: 'Denim jacket', bomber: 'Bomber jacket', blazer: 'Blazer', puffer: 'Puffer jacket', coat: 'Coat', dress: 'Dress' }),
  pat: of({ plain: 'Plain', stripes: 'Stripes', pin: 'Pinstripes', check: 'Check', gingham: 'Gingham', floral: 'Flowers', print: 'Print', number: 'Number', raglan: 'Two-tone sleeves', block: 'Broad band', melange: 'Mottled' }),
  legs: of({ suit: 'Race trousers', jeans: 'Jeans', chino: 'Chinos', smart: 'Smart trousers', jogger: 'Joggers', cargo: 'Cargo trousers', tights: 'Leggings', shorts: 'Shorts', skirt: 'Skirt' }),
  fit: of({ slim: 'Slim', regular: 'Regular', wide: 'Wide' }),
  shoes: of({ sneaker: 'Trainers', high: 'High-tops', leather: 'Leather shoes', boot: 'Boots', flat: 'Flats' }),
  bag: of({ none: 'None', pack: 'Backpack', sling: 'Shoulder bag' }),
};
/** Body types: a starting point for the two sliders. */
export const BODIES = { slim: ['Slim', { weight: -.8, muscle: 0, curve: 0 }], average: ['Average', { weight: 0, muscle: .1, curve: 0 }], athletic: ['Athletic', { weight: -.15, muscle: .55, curve: 0 }], muscular: ['Muscular', { weight: .10, muscle: 1, curve: 0 }], curvy: ['Curvy', { weight: .18, muscle: 0, curve: 1 }], heavy: ['Heavy', { weight: .95, muscle: .1, curve: .15 }] };
/** Sliders: from, to, step. */
export const RANGES = { tall: [150, 200, 1], weight: [-1, 1, .05], muscle: [0, 1, .05], curve: [0, 1, .05], skin: [0, 10, .5], age: [0, 1, .05], nose: [-1, 1, .1], jaw: [-1, 1, .1], mouth: [-1, 1, .1], brows: [-1, 1, .1], lips: [0, 1, .1], hem: [0, 1, .05], num: [0, 99, 1], motif: [0, 3, 1] };
/** Which patterns make sense on what, and what the second colour is for there. */
export const PATTERNS = { tee: 1, polo: 1, tank: 1, shirt: 1, knit: 1, hoodie: 1, dress: 1, blazer: ['plain', 'pin', 'check'], coat: ['plain', 'check'] };
export const patterns = top => { const p = PATTERNS[top]; return !p ? [] : p === 1 ? LISTS.pat.map(q => q[0]) : p; };
export const second = o => o.top === 'suit' ? 'Shoulders' : o.top === 'blazer' || o.top === 'coat' ? 'Shirt inside' : o.top === 'bomber' ? 'Cuffs and waistband' : patterns(o.top).includes(o.pat) && !['plain', 'melange'].includes(o.pat) ? 'Pattern colour' : null;
/** Hats that stay on in a vehicle. The others would hit the roof, or fly away. */
export const SNUG = new Set(['cap', 'back', 'beanie', 'beret', 'phones', 'hijab']);

/** How everybody starts: in a race suit with the colours of their vehicle (that is what null means). */
export const start = (i = 0) => ({
  sex: i ? 'f' : 'm', tall: i ? 170 : 180, weight: 0, muscle: .1, curve: 0, skin: i ? 5.5 : 2.5, age: .2, eyes: i ? 'dark' : 'brown', nose: 0, jaw: 0, mouth: .2, brows: 0, lips: i ? .4 : 0, lipC: LIPS[0], freckles: false,
  hair: i ? 'pony' : 'crop', hairC: i ? HAIRS.darkest : HAIRS.brown, beard: 'none', glasses: 'none',
  hat: 'none', hatC: '#1D2740', helmet: 'ride', shellC: null, stripeC: null,
  top: 'suit', topC: null, patC: null, trimC: null, pat: 'plain', motif: 0, num: i ? 22 : 7, tie: false, tieC: '#5B1F2B',
  legs: 'suit', legsC: null, fit: 'regular', hem: .4, shoes: 'boot', shoesC: '#1B1B1D',
  bag: 'none', bagC: '#36383C', scarf: false, vest: false, gloves: true, glovesC: '#1B1B1D',
});
/** Everything one puts on, as opposed to what one is. */
export const CLOTHES = 'hat hatC top topC patC trimC pat motif tie tieC legs legsC fit hem shoes shoesC bag bagC scarf vest gloves glovesC'.split(' ');
const fit_ = o => ({ hat: 'none', hatC: '#1D2740', topC: '#ECEAE5', patC: '#1D2740', trimC: null, pat: 'plain', motif: 0, tie: false, tieC: '#5B1F2B', legsC: '#27375A', fit: 'regular', hem: .4, shoes: 'sneaker', shoesC: '#ECEAE5', bag: 'none', bagC: '#36383C', scarf: false, vest: false, gloves: false, glovesC: '#1B1B1D', ...o });
export const OUTFITS = [
  ['race', 'Race driver', { ...Object.fromEntries(CLOTHES.map(k => [k, start()[k]])) }],
  ['street', 'Street', fit_({ top: 'hoodie', topC: '#969A9E', legs: 'jeans', shoes: 'high', shoesC: '#B72E2C', hat: 'back', hatC: '#B72E2C' })],
  ['classic', 'Rebel', fit_({ top: 'leather', topC: '#1B1B1D', legs: 'jeans', legsC: '#22304A', fit: 'slim', shoes: 'boot', shoesC: '#1B1B1D', gloves: true })],
  ['summer', 'Summer', fit_({ top: 'shirt', topC: '#1E6769', pat: 'floral', patC: '#E8CE82', legs: 'shorts', legsC: '#C3AD8A', shoesC: '#ECEAE5', hat: 'straw', hatC: '#D5B77C', bagC: '#1E6769' })],
  ['smart', 'Smart', fit_({ top: 'blazer', topC: '#1D2740', patC: '#ECEAE5', tie: true, legs: 'smart', legsC: '#1D2740', shoes: 'leather', shoesC: '#4B3428' })],
  ['dress', 'Sunday dress', fit_({ top: 'dress', topC: '#B72E2C', pat: 'floral', patC: '#ECEAE5', legs: 'skirt', hem: .45, shoes: 'flat', shoesC: '#ECEAE5' })],
  ['gym', 'Workout', fit_({ top: 'tank', topC: '#E07A2B', legs: 'tights', legsC: '#1B1B1D', shoesC: '#ECEAE5', hat: 'phones', hatC: '#ECEAE5' })],
  ['winter', 'Winter', fit_({ top: 'puffer', topC: '#C6932F', legs: 'chino', legsC: '#36383C', shoes: 'boot', shoesC: '#5A3722', hat: 'beanie', hatC: '#1E6769', scarf: true, bagC: '#1E6769', gloves: true, glovesC: '#1E6769' })],
  ['ranch', 'Ranch', fit_({ top: 'shirt', topC: '#B72E2C', pat: 'check', patC: '#1B1B1D', legs: 'jeans', legsC: '#47678A', shoes: 'boot', shoesC: '#8E6240', hat: 'cowboy', hatC: '#AA7F50' })],
  ['denim', 'Double denim', fit_({ top: 'denim', topC: '#47678A', legs: 'jeans', legsC: '#27375A', shoesC: '#ECEAE5' })],
  ['skate', 'Skater', fit_({ top: 'tee', topC: '#1B1B1D', pat: 'print', patC: '#A9C23F', motif: 0, legs: 'cargo', legsC: '#5A5E38', fit: 'wide', shoesC: '#1B1B1D', hat: 'beanie', hatC: '#E07A2B', bag: 'pack', bagC: '#36383C' })],
  ['team', 'Team shirt', fit_({ top: 'tee', topC: '#C6932F', pat: 'number', patC: '#1B1B1D', legs: 'jogger', legsC: '#1B1B1D', shoesC: '#C6932F', hat: 'cap', hatC: '#1B1B1D' })],
  ['work', 'Workshop', fit_({ top: 'shirt', topC: '#1D2740', legs: 'cargo', legsC: '#1D2740', shoes: 'boot', shoesC: '#8E6240', vest: true, hat: 'hard', hatC: '#C6932F', gloves: true, glovesC: '#C3AD8A' })],
  ['coat', 'City coat', fit_({ top: 'coat', topC: '#AA7F50', patC: '#1B1B1D', legs: 'smart', legsC: '#1B1B1D', fit: 'slim', shoes: 'leather', shoesC: '#1B1B1D', scarf: true, bagC: '#64676B' })],
];

const HEX = /^#[0-9a-f]{6}$/i, NULLED = new Set(['shellC', 'stripeC', 'topC', 'patC', 'trimC', 'legsC']);
/** A character that is whole and makes sense, whatever was saved. i: which player. */
export function clean(o, i = 0) {
  const s = start(i), r = {}; if (!o || typeof o !== 'object') return s; for (const k in s) {
    const v = o[k], d = s[k]; if (k in RANGES) r[k] = Number.isFinite(v) ? clamp(v, RANGES[k][0], RANGES[k][1]) : d; else if (k === 'eyes') r[k] = Object.hasOwn(EYES, v) ? v : d; else if (LISTS[k]) r[k] = LISTS[k].some(q => q[0] === v) ? v : d; else if (typeof d === 'boolean') r[k] = typeof v === 'boolean' ? v : d; else r[k] = typeof v === 'string' && HEX.test(v) ? v : v === null && NULLED.has(k) ? null : d;
  }
  return r;
}
/** Change into an outfit. */
export const change = (o, id) => ({ ...o, ...OUTFITS.find(f => f[0] === id)[2] });
/** Is this the outfit they are wearing, colours and all? */
export const wearing = (o, id) => { const f = OUTFITS.find(f => f[0] === id)[2]; return CLOTHES.every(k => (o[k] ?? null) === (f[k] ?? null)); };
/** Which body type the sliders stand for, if any. */
export const body = o => Object.keys(BODIES).find(k => Object.entries(BODIES[k][1]).every(([n, v]) => Math.abs(o[n] - v) < .026)) || null;

/** Somebody nobody has seen before. R: random numbers from 0 to 1. */
export function anybody(R = Math.random, i = 0) {
  const pick = a => a[Math.min(a.length - 1, R() * a.length | 0)], on = p => R() < p, some = (s, n = 1) => { const L = s.split(' ').flatMap(e => { const [k, w] = e.split(':'); return Array(+(w || 1)).fill(k); }); return pick(L); }, f = on(.5), skin = Math.round(R() * 20) / 2, dark = skin > 5.5, age = R() ** 1.7;
  const o = { ...start(i), sex: f ? 'f' : 'm', tall: Math.round((f ? 167 : 180) + (R() + R() + R() - 1.5) * 13), ...pick(Object.values(BODIES))[1], skin, age, eyes: skin < 4 ? pick(Object.keys(EYES).slice(0, 7)) : some('brown:4 dark:3 hazel amber'), nose: R() * 1.6 - .8, jaw: R() * 1.6 - .8, mouth: R() * 1.2 - .3, brows: R() * 1.4 - .7, lips: f && on(.6) ? R() * .9 : 0, lipC: pick(LIPS), freckles: skin < 4 && on(.2) };
  o.hair = f ? some('long:3 waves:3 bob:2 fringe:2 pony:3 bun:2 buns braids:2 crop curls:2 locs afro' + (dark ? ' afro:3 locs:2 braids:2' : '')) : some('crop:4 side:3 slick:2 quiff:3 mop:2 buzz:2 bald curls:2 hawk long locs afro' + (dark ? ' afro:2 locs:2 buzz:2' : '')); o.hairC = on(.12) ? pick(HAIR_COLOURS.slice(12)) : age > .75 ? HAIRS[some('grey silver white')] : HAIRS[dark ? some('black:4 darkest:3 dark') : some('darkest dark:2 brown:3 light:2 sand blond:2 auburn ginger')]; if (!f && on(.45)) o.beard = some('stubble:4 tache goatee:2 full:3'); if (on(.22)) o.glasses = on(.6) ? 'clear' : 'dark';
  const id = some(f ? 'street classic:2 summer:2 smart dress:3 gym:2 winter ranch denim:2 skate team coat:2' : 'street:2 classic:2 summer:2 smart:2 gym winter ranch:2 denim:2 skate:2 team:2 work coat'), c = change(o, id), n = () => pick(COLOURS); if (c.topC && !['leather', 'denim'].includes(c.top)) c.topC = n(); if (c.pat !== 'plain' || c.top === 'bomber') { do c.patC = n(); while (c.patC === c.topC); } if (on(.5)) c.shoesC = n(); if (c.hat !== 'none' && c.hat !== 'straw') { if (on(.5)) c.hat = 'none'; else c.hatC = n(); } if (!['jeans', 'cargo'].includes(c.legs) && on(.6)) c.legsC = some('#1B1B1D #36383C #1D2740 #C3AD8A #5A5E38 #4B3428'); if (c.top === 'tee') { c.pat = some('plain:2 stripes print number raglan'); c.motif = R() * 4 | 0; } c.num = R() * 100 | 0; for (const k of ['nose', 'jaw', 'mouth', 'brows', 'lips']) c[k] = Math.round(c[k] * 10) / 10; c.age = Math.round(c.age * 20) / 20; return clean(c, i);
}
/** One line about somebody's clothes, for a button. */
export const say = o => { const n = (k, v) => LISTS[k].find(q => q[0] === v)[1], t = n('top', o.top), l = n('legs', o.legs).toLowerCase(); const id = OUTFITS.find(f => wearing(o, f[0])); return id ? id[1] : o.top === 'dress' || o.top === 'suit' && o.legs === 'suit' ? t : `${t} and ${l}`; };
