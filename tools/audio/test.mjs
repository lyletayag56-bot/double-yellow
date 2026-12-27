// Automated checks for src/audio and the soundtrack, run in headless Chromium: node tools/audio/test.mjs [filter]
// There is nobody listening, so everything is measured: pitch against rpm, peaks, seams, clicks, loudness, and that nothing throws.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module'; import { execFileSync } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), only = process.argv[2] ? new RegExp(process.argv[2]) : null;
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.mp3': 'audio/mpeg' };
const server = http.createServer((q, r) => fs.readFile(path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)), (e, d) => (e ? r.writeHead(404).end() : r.writeHead(200, { 'content-type': mime[path.extname(new URL(q.url, 'http://x').pathname)] || 'application/octet-stream' }).end(d))));
await new Promise(r => server.listen(0, r)); const origin = `http://localhost:${server.address().port}`;
const browser = await chromium.launch(); let failed = 0; const problems = [];
const check = (name, ok, note = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note ? '  ' + note : ''}`); };
const open = async () => { const p = await browser.newPage(); p.on('pageerror', e => problems.push(e.message)); p.on('console', m => { if (m.type() === 'error') problems.push(m.text()); }); await p.goto(origin + '/tools/audio/test.html'); await p.addScriptTag({ content: HELP }); return p; };
const group = async (name, fn) => { if (only && !only.test(name)) return; console.log(`\n${name}`); await fn(); };

const HELP = `
window.offline = async ({ seconds, sr = 48000, fps = 60, workers = 2, setup, frame }) => {
  const { AudioEngine } = await import('/src/audio/audio.js'), ctx = new OfflineAudioContext(2, Math.round(seconds * sr), sr), au = new AudioEngine({ base: '/', context: ctx, workers });
  await au.unlock(); const st = (await setup(au, ctx)) || {}; await au.whenReady();
  for (let i = 0; i < Math.floor(seconds * fps); i++) ctx.suspend(i / fps).then(() => { frame && frame(au, i / fps, st); ctx.resume(); });
  const t = performance.now(), b = await ctx.startRendering(); au.builder.close();
  return { L: b.getChannelData(0), R: b.getChannelData(1), sr, ms: performance.now() - t, au, st };
};
window.stats = (...chs) => { let pk = 0, s = 0, bad = 0, n = 0; for (const x of chs) for (const v of x) { if (!Number.isFinite(v)) { bad++; continue; } pk = Math.max(pk, Math.abs(v)); s += v * v; n++; } return { peak: pk, rms: Math.sqrt(s / n), bad }; };
// Largest sample-to-sample curvature against what is normal nearby: a click stands far above its surroundings.
window.clicks = (x, from = 0, to = x.length) => { const w = 512; let worst = 0; const m = []; for (let i = from + 1; i + w < to - 1; i += w) { let a = 0, b = 0; for (let j = 0; j < w; j++) { const d = Math.abs(x[i + j + 1] - 2 * x[i + j] + x[i + j - 1]); a = Math.max(a, d); b += d; } m.push([a, b / w]); } for (let k = 2; k < m.length - 2; k++) { const near = (m[k - 2][1] + m[k - 1][1] + m[k + 1][1] + m[k + 2][1]) / 4; worst = Math.max(worst, m[k][0] / (near + 1e-5)); } return worst; };
// How fast is this engine turning? Slide a comb of its firing orders along the spectrum and see where it fits best.
window.speedOf = async (x, sr, rpm, events) => {
  const { fft } = await import('/src/audio/dsp.js'), n = 65536, re = new Float64Array(n), im = new Float64Array(n), m = Math.min(x.length, Math.round(sr * 0.45)); let mean = 0; for (let i = 0; i < m; i++) mean += x[i] / m;
  for (let i = 0; i < m; i++) re[i] = (x[i] - mean) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / m)); fft(n).forward(re, im); const mag = new Float64Array(n / 2); for (let k = 0; k < n / 2; k++) mag[k] = Math.hypot(re[k], im[k]);
  const at = f => { const p = f * n / sr, j = Math.floor(p); return j + 1 < n / 2 ? mag[j] + (mag[j + 1] - mag[j]) * (p - j) : 0; }; let best = 0, where = 1;
  for (let s = 0.9; s <= 1.1; s += 0.0005) { let v = 0; for (let h = 0.5; h <= 6; h += 0.5) v += at(rpm / 60 * events * h * s) * (h % 1 ? 0.5 : 1); if (v > best) { best = v; where = s; } } return where; };
`;

await group('start-up', async () => {
  const p = await open();
  const before = await p.evaluate(() => { const a = window.audio, e = a.createEngine({ layout: 'v8x' }), t = a.createTyres(0); try { e.update({ rpm: 2000, throttle: 1, load: 1, owner: 0 }); e.shift(true); e.backfire(); t.update({ skid: 1, surface: 'gravel', speed: 9 }); a.play('go'); a.setAmbience({ rain: 1 }); a.setListeners([{ pos: [0, 0, 0], fwd: [0, 0, 1], up: [0, 1, 0], vel: [0, 0, 0] }]); a.setVolumes({ music: 0.2 }); a.music.duck(0.5); a.suspend(); e.dispose(); t.dispose(); a.setAmbience({ rain: 0 }); a.setVolumes({ music: 0.7 }); a.music.duck(0); return a.ready === false; } catch (x) { return String(x); } });
  check('every call is harmless before unlock', before === true, before === true ? '' : before);
  await p.evaluate(() => { window.long = 0; new PerformanceObserver(l => { for (const e of l.getEntries()) window.long = Math.max(window.long, e.duration); }).observe({ entryTypes: ['longtask'] }); window.t0 = performance.now(); document.getElementById('start').addEventListener('click', () => (window.up = window.audio.unlock().then(v => [v, performance.now() - window.t0]))); });
  await p.click('#start'); const [ok, ms] = await p.evaluate(() => window.up); check('unlock from a click', ok, `${ms.toFixed(0)} ms`);
  const r = await p.evaluate(async () => { const t = performance.now(); await window.audio.whenReady(); const a = performance.now() - t; await window.audio.builder.whenIdle(); return { ready: a, all: performance.now() - t, long: window.long, threads: window.audio.builder.threads.length }; });
  check('everything builds in workers', r.threads > 0, `ready ${(r.ready / 1000).toFixed(1)} s, all banks ${(r.all / 1000).toFixed(1)} s`); check('main thread stays free', r.long < 60, `longest task ${r.long.toFixed(0)} ms`); await p.close();
  const q = await open(); const f = await q.evaluate(async () => { window.long = 0; new PerformanceObserver(l => { for (const e of l.getEntries()) window.long = Math.max(window.long, e.duration); }).observe({ entryTypes: ['longtask'] }); const { AudioEngine } = await import('/src/audio/audio.js'), c = new OfflineAudioContext(2, 48000, 48000), a = new AudioEngine({ base: '/', context: c, workers: 0 }), t = performance.now(); await a.unlock(); await a.whenReady(); await a.builder.whenIdle(); await new Promise(r => setTimeout(r, 100)); return { ms: performance.now() - t, long: window.long, local: a.builder.local }; });
  check('fallback without workers', f.local, `${(f.ms / 1000).toFixed(1)} s, longest task ${f.long.toFixed(0)} ms`); check('fallback keeps tasks short', f.long < 90); await q.close();
  const w = await browser.newPage(); await w.route('**/worker.js', r => r.abort()); await w.goto(origin + '/tools/audio/test.html'); const blocked = await w.evaluate(async () => { const { AudioEngine } = await import('/src/audio/audio.js'), c = new OfflineAudioContext(2, 48000, 48000), a = new AudioEngine({ base: '/', context: c }); await a.unlock(); a.createEngine({ layout: 'i4' }); await a.whenReady(); const v = a.builder.local; a.builder.close(); return v; });
  check('blocked worker script falls back to the main thread', blocked === true); await w.close();
  const z = await open(); const none = await z.evaluate(async () => { delete window.AudioContext; delete window.webkitAudioContext; window.AudioContext = undefined; const { AudioEngine } = await import('/src/audio/audio.js'), a = new AudioEngine({ base: '/' }); const v = await a.unlock(); const e = a.createEngine({ layout: 'i4' }); e.update({ rpm: 1000 }); a.play('go'); a.music.setStation(1); a.music.setMenu(true); await a.resume(); return v === false && !a.ready; });
  check('survives without Web Audio', none === true); await z.close();
});

await group('loops', async () => {
  const p = await open(); const r = await p.evaluate(async () => {
    const { job, BANK_IDS, LOOP_IDS } = await import('/src/audio/jobs.js'), run = g => { let r; do r = g.next(); while (!r.done); return r.value; }, out = [];
    const seam = x => { const n = x.length, d = Float64Array.from(x, (_, i) => Math.abs(x[(i + 1) % n] - 2 * x[i] + x[(i + n - 1) % n])), s = Float64Array.from(d).sort(); return Math.max(d[0], d[n - 1]) / (s[Math.floor(n * 0.9995)] || 1); };
    for (const id of BANK_IDS) for (const l of run(job({ kind: 'bank', id })).loops) out.push([`${id} ${l.on ? 'on' : 'off'} ${Math.round(l.rpm)}`, seam(l.data), window.stats(l.data)]);
    for (const id of LOOP_IDS) if (id !== 'cutter') { const l = run(job({ kind: 'loop', id })); out.push([id, seam(l.channels[0]), window.stats(l.channels[0])]); } return out;
  });
  const worst = r.reduce((a, b) => (b[1] > a[1] ? b : a)); check(`${r.length} loops, no seam rougher than the loop itself`, worst[1] < 2.5, `worst ${worst[0]} at ${worst[1].toFixed(2)}x its own 99.95th percentile`);
  check('loops are finite and below full scale', r.every(x => !x[2].bad && x[2].peak <= 1.0001), `highest peak ${Math.max(...r.map(x => x[2].peak)).toFixed(2)}`); await p.close();
});

await group('engines', async () => {
  const p = await open(), ids = await p.evaluate(async () => (await import('/src/audio/engines.js')).BANK_IDS);
  for (const id of ids) {
    const r = await p.evaluate(async id => {
      const { LAYOUTS, eventsPerRev } = await import('/src/audio/engines.js'), d = LAYOUTS[id], lo = Math.round(d.on[0] * 1.05), hi = Math.round(d.on[d.on.length - 1] * 0.97), steps = 11, hold = 0.62, at = k => lo * Math.pow(hi / lo, k / (steps - 1)), T0 = steps * hold;
      // staircase of held speeds under load, then a pull, a shift, the limiter, a lift with overrun, and idle
      const o = await window.offline({ seconds: T0 + 5, setup: au => { au.setVolumes({ master: 1, engine: 1, sfx: 1 }); return { v: au.createEngine({ layout: id.replace(/d$/, ''), redline: hi, idle: lo, turbo: 0.6, supercharger: 0 }) }; }, frame: (au, t, s) => {
        let rpm, th = 1, lim = false; if (t < T0) rpm = at(Math.floor(t / hold)); else { const u = t - T0; if (u < 2) rpm = lo * Math.pow(hi / lo, u / 2); else if (u < 2.6) { rpm = hi; lim = true; } else if (u < 4.2) { rpm = hi * Math.pow(lo / hi, (u - 2.6) / 1.6); th = 0; } else { rpm = lo; th = 0.05; } if (Math.abs(u - 1.2) < 0.009) s.v.shift(true); }
        s.v.update({ rpm, throttle: th, load: th, gear: 2, speed: 0, slip: 0, limiter: lim, owner: 0 });
      } });
      const x = o.L.map((v, i) => (v + o.R[i]) / 2), err = []; for (let k = 0; k < steps; k++) { const a = Math.round((k * hold + 0.13) * o.sr); err.push(await window.speedOf(x.subarray(a, a + Math.round(0.45 * o.sr)), o.sr, at(k), eventsPerRev(id)) - 1); }
      const st = window.stats(o.L, o.R), part = (a, b) => window.stats(x.subarray(Math.round(a * o.sr), Math.round(b * o.sr))).rms;
      return { err: Math.max(...err.map(Math.abs)), st, click: window.clicks(x, Math.round(0.2 * o.sr), Math.round((T0 + 1.9) * o.sr)), full: part(T0 + 1.6, T0 + 1.95), coast: part(T0 + 3.4, T0 + 3.8), idle: part(T0 + 4.5, T0 + 4.95), load: o.ms / 1000 / (T0 + 5) };
    }, id);
    check(id.padEnd(7), r.err < 0.02 && !r.st.bad && r.st.peak < 0.99 && r.click < (/d$|rotary/.test(id) ? 45 : 22) && r.idle > 0.004 && r.full > r.coast * 1.3, `pitch within ${(r.err * 100).toFixed(2)}%, peak ${r.st.peak.toFixed(2)}, sharpest edge ${r.click.toFixed(1)}x, flat out ${(20 * Math.log10(r.full)).toFixed(1)} dB, coasting ${(20 * Math.log10(r.coast)).toFixed(1)}, idle ${(20 * Math.log10(r.idle)).toFixed(1)}, ${(r.load * 100).toFixed(1)}% of one core`);
  }
  await p.close();
});

await group('a full grid', async () => {
  const p = await open(); const r = await p.evaluate(async () => {
    const lays = ['v10', 'v8x', 'i4', 'f4', 'i6', 'f6', 'v6', 'ev'], o = await window.offline({ seconds: 8, setup: au => {
      au.setVolumes({ master: 1, engine: 1, sfx: 1, ambience: 1 }); au.setAmbience({ wind: 0.4, crowd: 0.6, rain: 0.5 });
      return { v: lays.map((layout, i) => au.createEngine({ layout, detail: i < 2 ? 'full' : 'lite', redline: 7500, idle: 850, turbo: i & 1, supercharger: i === 1 ? 1 : 0 })), t: [au.createTyres(0), au.createTyres(1)] };
    }, frame: (au, t, s) => {
      au.setListeners([0, 1].map(k => ({ pos: [k * 30, 1.5, t * 40], fwd: [0, 0, 1], up: [0, 1, 0], vel: [0, 0, 40] })), { layout: 'v' });
      s.v.forEach((v, i) => v.update({ rpm: 2500 + 4500 * Math.abs(Math.sin(t * 0.7 + i)), throttle: 1, load: 0.9, gear: 3, speed: 40, slip: 0, limiter: i === 0 && t > 6, owner: i < 2 ? i : -1, pos: i < 2 ? [i * 30, 0, t * 40] : [i * 4 - 8, 0, -60 + i * 6 + t * (34 + i * 6)], vel: [0, 0, 34 + i * 6] }));
      s.t.forEach((v, i) => v.update({ skid: Math.max(0, Math.sin(t * 2 + i)), spin: 0.2, surface: ['asphalt', 'gravel', 'grass', 'snow', 'water'][Math.floor(t + i) % 5], speed: 30, wet: 0.3 })); if (Math.floor(t * 60) % 40 === 0) au.play(['impact_heavy', 'smash_wood', 'near_miss', 'glass'][Math.floor(t) % 4], { pos: [5, 0, t * 40 + 5] });
    } });
    return { st: window.stats(o.L, o.R), ms: o.ms, side: window.stats(o.L.map((v, i) => v - o.R[i])).rms };
  });
  check('eight engines, two sets of tyres, weather and crashes', !r.st.bad && r.st.peak < 0.99 && r.st.rms > 0.05, `peak ${r.st.peak.toFixed(2)}, ${(20 * Math.log10(r.st.rms)).toFixed(1)} dB rms, renders ${(8000 / r.ms).toFixed(1)}x faster than real time`);
  const d = await p.evaluate(async () => { const out = []; for (const v of [0, 26]) { const o = await window.offline({ seconds: 2.4, setup: au => ({ v: au.createEngine({ layout: 'i6', detail: 'lite', redline: 7000, idle: 800 }) }), frame: (au, t, s) => { au.setListeners([{ pos: [0, 0, 0], fwd: [0, 0, 1], up: [0, 1, 0], vel: [0, 0, 0] }]); s.v.update({ rpm: 5000, throttle: 1, load: 1, owner: -1, pos: [6, 0, v ? -31 + v * t : 6], vel: [0, 0, v], speed: v }); } }); const x = o.L.map((q, i) => q + o.R[i]), get = a => window.speedOf(x.subarray(a * o.sr, (a + 0.45) * o.sr), o.sr, 5000, 3); out.push([await get(0.4), await get(1.8)]); } return out; });
  check('Doppler: a car passing at 26 m/s drops in pitch', Math.abs(d[0][0] - 1) < 0.01 && d[1][0] > 1.05 && d[1][1] < 0.95, `approaching x${d[1][0].toFixed(3)}, leaving x${d[1][1].toFixed(3)}, parked x${d[0][0].toFixed(3)}`); await p.close();
});

await group('one-shots', async () => {
  const p = await open(); const r = await p.evaluate(async () => {
    const { SOUND_NAMES } = await import('/src/audio/audio.js'), gap = 1.2, res = [], o = await window.offline({ seconds: SOUND_NAMES.length * gap, setup: au => { au.setVolumes({ master: 1, sfx: 1, ui: 1 }); return { done: 0 }; }, frame: (au, t, s) => { const i = Math.floor(t / gap); if (i === s.done && i < SOUND_NAMES.length) { s.done++; res.push(!!au.play(SOUND_NAMES[i])); } } });
    return SOUND_NAMES.map((n, i) => { const a = Math.round(i * gap * o.sr), st = window.stats(o.L.subarray(a, a + gap * o.sr), o.R.subarray(a, a + gap * o.sr)); return [n, res[i], st]; });
  });
  for (const n of 'ui_move ui_select ui_back ui_error buy spray wrench count go checkpoint lap finish_win finish_ok event_fail stripe cone flow_bank flow_lost impact_light impact_heavy scrape glass smash_wood smash_metal splash thunder camera horn_a horn_b horn_c rewind near_miss page'.split(' ')) if (!r.some(x => x[0] === n)) check(n, false, 'missing');
  const bad = r.filter(x => !x[1] || x[2].bad || x[2].peak >= 0.99 || x[2].rms < 0.002); check(`${r.length} names play, none silent or clipped`, !bad.length, bad.map(x => x[0]).join(' ') || `peaks ${Math.min(...r.map(x => x[2].peak)).toFixed(2)} to ${Math.max(...r.map(x => x[2].peak)).toFixed(2)}`); await p.close();
});

await group('radio', async () => {
  const p = await open(), info = await p.evaluate(async () => { const { STATIONS, MENU_LOOP } = await import('/src/audio/stations.js'); return { STATIONS, MENU_LOOP }; }); let total = 0;
  for (const f of [...info.STATIONS.flatMap(s => s.tracks), info.MENU_LOOP]) {
    const file = path.join(root, f.file); if (!fs.existsSync(file)) { check(f.file, false, 'missing'); continue; } const size = fs.statSync(file).size; total += size;
    const log = execFileSync('sh', ['-c', `ffmpeg -hide_banner -nostats -i "${file}" -filter_complex ebur128=peak=true -f null - 2>&1`]).toString(), I = +log.match(/I:\s+(-?[\d.]+) LUFS/g).pop().match(/-?[\d.]+/)[0], tp = +log.match(/Peak:\s+(-?[\d.]+) dBFS/).pop(), dur = log.match(/Duration: (\d+):(\d+):([\d.]+)/), sec = +dur[1] * 3600 + +dur[2] * 60 + +dur[3], menu = f === info.MENU_LOOP;
    check(`${f.title}`.padEnd(20), tp < -1 && (menu ? Math.abs(sec - f.length - 2 * f.start) < 0.2 : I > -15.2 && I < -13 && Math.abs(sec - f.seconds) < 1.5), `${sec.toFixed(1)} s, ${I} LUFS, ${tp} dBTP, ${(size / 1e6).toFixed(2)} MB`);
  }
  check('soundtrack under 13 MB', total > 0 && total < 13e6, `${(total / 1e6).toFixed(2)} MB`);
  const loop = await p.evaluate(async () => { const { MENU_LOOP: m } = await import('/src/audio/stations.js'), c = new OfflineAudioContext(2, 44100, 44100), b = await c.decodeAudioData(await (await fetch('/' + m.file)).arrayBuffer()), x = b.getChannelData(0), a = Math.round(m.start * 44100), e = Math.round((m.start + m.length) * 44100); let s = 0, d = 0; for (let i = -2000; i < 2000; i++) { d += (x[a + i] - x[e + i]) ** 2; s += x[a + i] ** 2; } return Math.sqrt(d / s); });
  check('garage loop joins up', loop < 0.12, `mismatch across the join ${(loop * 100).toFixed(1)}%`);
  await p.click('#start'); await p.evaluate(() => window.audio.unlock()); const live = await p.evaluate(async () => {
    const a = window.audio, seen = [], ana = a.ctx.createAnalyser(); ana.fftSize = 32768; a.bus.music.connect(ana); const b = new Float32Array(32768), level = () => { ana.getFloatTimeDomainData(b); return window.stats(b).rms; }, wait = ms => new Promise(r => setTimeout(r, ms)), off = a.music.onChange(n => seen.push(n && n.title));
    const out = {}; a.music.setStation(0); await wait(1800); out.on = level(); out.first = a.music.nowPlaying; a.music.next(); await wait(1500); out.second = a.music.nowPlaying; out.on2 = level(); a.music.setStation(2); await wait(1500); out.third = a.music.nowPlaying; out.on3 = level(); a.music.duck(1); await wait(900); out.duck = level(); a.music.duck(0); a.music.setMenu(true); await wait(2600); out.menu = level(); out.bed = a.music.nowPlaying; a.music.setMenu(false); await wait(1500); out.back = a.music.nowPlaying; out.on4 = level(); a.music.setStation(-1); await wait(900); out.off = level(); out.none = a.music.nowPlaying; off(); return { ...out, seen };
  });
  check('station plays and tracks change', live.on > 0.004 && live.on2 > 0.004 && live.first.title !== live.second.title && live.third.station === 2 && live.on3 > 0.004, `${live.seen.filter(Boolean).join(' > ')}`);
  check('ducking, garage bed, back to the road, off', live.duck < live.on3 * 0.35 && live.menu > 0.004 && live.bed.menu && live.back.station === 2 && live.on4 > 0.004 && live.off < 0.001 && live.none === null, `levels ${[live.on, live.duck, live.menu, live.on4, live.off].map(v => v.toFixed(3)).join(' ')}`); await p.close();
});

check('\nno page errors', !problems.length, [...new Set(problems)].slice(0, 5).join(' | ')); await browser.close(); server.close();
console.log(failed ? `\n${failed} failed` : '\nall passed'); process.exit(failed ? 1 : 0);
