// node tools/cars/sheet.mjs outDir   renders line-up sheets of every car
import { execFileSync } from 'node:child_process'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { CARS } from '../../src/data/cars.js';
const here = path.dirname(fileURLToPath(import.meta.url)), out = process.argv[2], W = +(process.argv[3] || 520), H = Math.round(W * 0.6), only = process.argv[4]?.split(',');
const views = only || ['rq', 'fq'], list = [], groups = {}; for (const v of views) { groups[v] = []; for (const c of CARS) { const f = path.join(out, `_${v}_${c.id}.png`); groups[v].push(f); list.push(f, `car=${c.id}&stock=1&w=${W}&h=${H}&views=${v}`); } }
execFileSync('node', [path.join(here, 'shot.mjs'), ...list], { stdio: ['ignore', 'pipe', 'inherit'] });
for (const v of views) { execFileSync('montage', [...groups[v], '-tile', '3x', '-geometry', '+3+3', '-background', '#222', path.join(out, `lineup_${v}.png`)]); execFileSync('rm', groups[v]); console.log(path.join(out, `lineup_${v}.png`)); }
