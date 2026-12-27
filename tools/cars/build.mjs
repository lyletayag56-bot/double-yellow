// node tools/cars/build.mjs [id ...]   builds car packs into assets/cars
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { buildCar } from './lib/assemble.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), out = path.resolve(here, '../../assets/cars'), all = fs.readdirSync(path.join(here, 'specs')).filter(f => f.endsWith('.mjs')).map(f => f.slice(0, -4));
const ids = process.argv.slice(2).length ? process.argv.slice(2) : all; let sum = 0;
for (const id of ids) { const s = (await import(pathToFileURL(path.join(here, 'specs', `${id}.mjs`)))).default; sum += (await buildCar(s, path.join(out, `${id}.png`))).bytes; } console.log('total KB', (sum / 1024) | 0);
