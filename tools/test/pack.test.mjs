import { writePack } from '../lib/pack.mjs'; import { decodePNG, decodePack } from '../../src/core/pack.js'; import fs from 'node:fs';
const a = Float32Array.from({ length: 3003 }, (_, i) => Math.sin(i / 7) * i), b = Int16Array.from({ length: 999 }, (_, i) => i * 37 - 16000), c = Uint8Array.from([1, 2, 3, 250]);
const f = process.argv[2]; console.log('bytes', writePack(f, { a: { data: a, stride: 3 }, b, c }, { hi: 'é' }));
const r = decodePack((await decodePNG(fs.readFileSync(f))).data);
const ok = ['a', 'b', 'c'].every(k => ({ a, b, c })[k].every((v, i) => v === r.arrays[k][i])); console.log(ok && r.meta.hi === 'é' ? 'PACK OK' : 'PACK FAIL');
