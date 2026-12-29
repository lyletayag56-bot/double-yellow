// Draws assets/shops.webp: every sign, badge, menu board, shelf and poster of the shops.
// The typefaces are only needed for drawing (all under the Open Font License or Apache 2.0) and are not part of the game. Get them once:
//   npm i @fontsource/{bowlby-one,shrikhand,berkshire-swash,krona-one,dela-gothic-one,bungee,fredoka,modak,abril-fatface,lalezar,rye,yellowtail,playfair-display-sc,pacifico,staatliches,alfa-slab-one,im-fell-double-pica-sc,unbounded,russo-one,caveat,overpass,barlow-condensed}
// then: FONTS=folder/node_modules/@fontsource node tools/shops/sheet.mjs [out.webp] [preview.png]
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path';
import * as D from '../../src/data/shops.js'; import { FONT } from './draw.js';
const pw = createRequire('/opt/')('playwright'), R = new URL('../../', import.meta.url).pathname, F = process.env.FONTS, out = process.argv[2] || R + 'assets/shops.webp';
const slug = n => n.toLowerCase().replace(/ /g, '-'), want = [...Object.values(FONT), ['Caveat', 600], ...[600, 700].map(w => ['Barlow Condensed', w]), ...[700, 900].map(w => ['Overpass', w])];
const faces = want.map(([n, w]) => { const f = path.join(F, slug(n), 'files', `${slug(n)}-latin-${w}-normal.woff2`); return [n, w, fs.readFileSync(f).toString('base64')]; });
const b = await pw.chromium.launch(), p = await b.newPage(); await p.goto('about:blank'); p.on('pageerror', e => { console.error(e); process.exitCode = 1; });
const src = fs.readFileSync(R + 'tools/shops/draw.js', 'utf8'), data = fs.readFileSync(R + 'src/data/shops.js', 'utf8');
const got = await p.evaluate(async ([src, data, faces]) => {
  for (const [n, w, d] of faces) { const f = new FontFace(n, `url(data:font/woff2;base64,${d})`, { weight: String(w) }); await f.load(); document.fonts.add(f); }
  const mod = s => import(URL.createObjectURL(new Blob([s], { type: 'text/javascript' }))), { draw } = await mod(src), D = await mod(data), c = document.createElement('canvas'); c.width = D.SHEET.w; c.height = D.SHEET.h; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#101112'; g.fillRect(0, 0, c.width, c.height); draw(g, D); const read = (type, q) => new Promise(r => c.toBlob(b => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.readAsDataURL(b); }, type, q)); return [await read('image/webp', .84), await read('image/png')];
}, [src, data, faces]);
fs.writeFileSync(out, Buffer.from(got[0], 'base64')); if (process.argv[3]) fs.writeFileSync(process.argv[3], Buffer.from(got[1], 'base64')); console.log(out, (fs.statSync(out).size / 1024 | 0) + ' kB'); await b.close();
