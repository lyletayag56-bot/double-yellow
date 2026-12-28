// Tiny static server for local play: node tools/serve.mjs [port]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.mp3': 'audio/mpeg' };
export const serve = port => new Promise(ready => { const s = http.createServer((q, r) => {
  const f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname));
  if (!f.startsWith(root)) { r.writeHead(403).end(); return; }
  const file = fs.existsSync(f) && fs.statSync(f).isDirectory() ? path.join(f, 'index.html') : f;
  fs.readFile(file, (e, d) => {
    if (e) return r.writeHead(404).end('not found');
    const head = { 'content-type': mime[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store', 'accept-ranges': 'bytes' }, part = /^bytes=(\d*)-(\d*)$/.exec(q.headers.range || ''); // parts of a file: a song can start in the middle
    if (!part || (!part[1] && !part[2])) return r.writeHead(200, head).end(d);
    const from = part[1] ? +part[1] : Math.max(0, d.length - part[2]), to = part[1] && part[2] ? Math.min(+part[2], d.length - 1) : d.length - 1;
    if (from > to) return r.writeHead(416, { 'content-range': `bytes */${d.length}` }).end();
    r.writeHead(206, { ...head, 'content-range': `bytes ${from}-${to}/${d.length}`, 'content-length': to - from + 1 }).end(d.subarray(from, to + 1));
  });
}).listen(port, () => ready(s)); });
if (process.argv[1] === fileURLToPath(import.meta.url)) { const s = await serve(+(process.argv[2] || 8080)); console.log(`Double Yellow: http://localhost:${s.address().port}`); }
