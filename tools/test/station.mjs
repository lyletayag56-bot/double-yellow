// A small internet radio for the tests: a directory with invented stations, and streams that behave like real ones,
// good and bad. As on most real servers, the streams carry no permission for Web Audio to read them.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const music = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../assets/music'), RATE = 18000; // bytes a second, a little more than the songs need

/** Rows as the directory sends them. what: play, dead (refuses), hang (never answers), cut (drops out after eight seconds) */
const row = (origin, id, name, countrycode, tags, clicks, what = 'play', more = {}) => ({ stationuuid: `00000000-0000-4000-8000-${String(id).padStart(12, '0')}`, name, url: `${origin}/${what}/${id}`, url_resolved: `${origin}/${what}/${id}`, countrycode, country: '', tags, codec: 'MP3', bitrate: 128, hls: 0, lastcheckok: 1, ssl_error: 0, clickcount: clicks, ...more });
export const stations = o => [
  row(o, 1, 'Harbour 90.7', 'PH', 'pop,top 40,hits', 900), row(o, 2, '93.1 Monsoon', 'PH', 'dance,edm', 800), row(o, 3, 'Mango FM 96.3 Manila', 'PH', 'pop,opm', 700), row(o, 4, 'Night Market Radio', 'PH', 'chillout,lounge', 640),
  row(o, 5, 'Volcano Rock 100.3', 'PH', 'rock,alternative', 600), row(o, 6, 'Seven Thousand Isles 88.3', 'PH', 'easy listening', 500), row(o, 7, 'Jeepney 97.9 (MP3 128k)', 'PH', 'hip hop,rap', 450), row(o, 8, 'Closed Door 102.7', 'PH', 'pop', 400, 'dead'),
  row(o, 9, 'Endless Hold 105.1', 'PH', 'pop', 380, 'hang'), row(o, 10, 'Shaky Mast 99.5', 'PH', 'pop', 360, 'cut'), row(o, 11, 'Morning Papers 92.3', 'PH', 'news,talk', 350), row(o, 12, 'Old Gold 95.5', 'PH', 'oldies,80s', 330),
  row(o, 13, 'harbour  90,7', 'PH', 'pop', 20), row(o, 14, 'Playlist File 91.5', 'PH', 'pop', 20, 'play', { url: o + '/x.m3u8', url_resolved: o + '/x.m3u8', hls: 1 }), row(o, 15, 'Bad Certificate 94.7', 'PH', 'pop', 20, 'play', { ssl_error: 1 }),
  ...Array.from({ length: 40 }, (_, i) => row(o, 100 + i, `${['Bay', 'Hill', 'Reef', 'Palm', 'Cove', 'Dawn', 'Drift', 'Lagoon'][i % 8]} ${['Radio', 'FM', 'Waves', 'Sound', 'One'][i % 5]}${i % 3 ? ` ${(87.6 + i * .5).toFixed(1)}` : ''}`, 'PH', ['pop', 'dance', 'rock', 'news', 'chillout', 'oldies', 'hip hop', ''][i % 8], 300 - i)),
  ...['Kite Radio', 'Lantern Street', 'Dark Tower', 'Rice Field Sound', 'Old Bridge', 'Blank One', 'Blank Two', 'Blank Three', 'Far Shore', ...Array.from({ length: 60 }, (_, i) => `Signal Hill ${i + 1}`)].map((n, i) => row(o, 200 + i, n, 'JP', ['pop', 'dance', 'chillout'][i % 3], 900 - i, /Dark|Old|Blank/.test(n) ? 'dead' : 'play')), // a country where no station names a frequency
  row(o, 59, 'Closed to Web Pages', 'JP', 'pop', 990, 'play', { url: 'https://ice4.somafm.com/x', url_resolved: 'https://ice4.somafm.com/x' }),
  row(o, 60, 'Skyline 101.5', 'US', 'pop,hits', 5000), row(o, 61, 'Desert Hits 94.9', 'US', 'classic rock', 4000), row(o, 62, 'Windmill 92.1', 'NL', 'dance', 3000),
];
/** What the directory answers to /json/<ask>. */
export function answer(ask, origin) {
  const u = new URL(ask.replace(/^\/?json\//, ''), 'http://x/'), q = u.searchParams, all = stations(origin); if (u.pathname === '/servers') return [{ ip: '10.0.0.1', name: 'de1.api.radio-browser.info' }, { ip: '::1', name: 'de1.api.radio-browser.info' }];
  if (u.pathname === '/countries') return ['PH', 'US', 'NL', 'JP'].map(c => ({ name: c, iso_3166_1: c, stationcount: all.filter(s => s.countrycode === c).length })); if (u.pathname.startsWith('/url/')) return { ok: true };
  if (u.pathname === '/stations/search') return all.filter(s => (!q.get('countrycode') || s.countrycode === q.get('countrycode')) && (!q.get('tag') || s.tags.includes(q.get('tag'))) && (!q.get('name') || s.name.toLowerCase().includes(q.get('name').toLowerCase()))).sort((a, b) => b.clickcount - a.clickcount).slice(0, +q.get('limit') || 1000); return null;
}
export function open(port) {
  const song = fs.readFileSync(path.join(music, 'lantern_chords.mp3')), log = [], live = new Set(), srv = http.createServer((q, r) => {
    const [, what] = q.url.split('/'); log.push(q.url); if (q.url.startsWith('/json/')) { const a = answer(q.url, `http://localhost:${port}`); return r.writeHead(a ? 200 : 404, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }).end(JSON.stringify(a)); }
    if (what === 'dead') return r.writeHead(404).end('gone'); if (what === 'hang') return; r.writeHead(200, { 'content-type': 'audio/mpeg', 'icy-name': 'test' });
    let at = 200000, sent = 0; const t0 = Date.now(), put = n => { r.write(song.subarray(at, at + n)); sent += n; at += n; if (at > song.length - 60000) at = 200000; }; put(RATE * 8); /* browsers want 128 KB before they start */ const t = setInterval(() => { const due = RATE * (8 + (Date.now() - t0) / 1000); if (due > sent) put(Math.ceil(due - sent)); if (what === 'cut' && Date.now() - t0 > 300) { clearInterval(t); r.end(); } }, 100); live.add(r); r.on('close', () => { clearInterval(t); live.delete(r); });
  }); return new Promise(f => srv.listen(port, () => f({ log, live, origin: `http://localhost:${port}`, close: () => { srv.closeAllConnections(); srv.close(); } })));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const p = +process.argv[2] || 9700; await open(p); console.log(`fake radio on http://localhost:${p}`); }
