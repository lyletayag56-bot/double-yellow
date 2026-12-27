// node tools/cars/shot.mjs out.png "car=falena&views=rq,fq,side,rear" [w h]
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url), { chromium } = require('playwright'), root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const jobs = []; for (let i = 2; i < process.argv.length; i += 2) jobs.push([process.argv[i], process.argv[i + 1]]);
const port = 8300 + (process.pid % 500), srv = spawn('node', [path.join(root, 'tools/serve.mjs'), String(port)], { stdio: 'ignore' }); await new Promise(r => setTimeout(r, 400));
const br = await chromium.launch(); let bad = false; try {
  for (const [out, qs] of jobs) { const q = new URLSearchParams(qs), w = +(q.get('w') || 1280), h = +(q.get('h') || 800), pg = await br.newPage({ viewport: { width: w, height: h } }); pg.on('pageerror', e => { bad = true; console.log('PAGE ERROR', e.message); }); pg.on('console', m => m.type() === 'error' && console.log('console', m.text()));
    const t = Date.now(); await pg.goto(`http://localhost:${port}/tools/cars/preview.html?${qs}`); for (;;) { if (bad || await pg.title() === 'ready') break; if (Date.now() - t > 120000) { console.log('timeout'); break; } await new Promise(r => setTimeout(r, 60)); } bad = false; await pg.screenshot({ path: out }); console.log(out, ((Date.now() - t) / 1000).toFixed(1) + 's'); await pg.close(); }
} finally { await br.close(); srv.kill(); }
