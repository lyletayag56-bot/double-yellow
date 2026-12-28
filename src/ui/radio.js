// The radio: a lit tuner dial to drag along, the island's stations with the people who run them, and live stations from all
// over the world. Opens with J, D-pad left, the FM button or the pause menu. Also the song credits.
import { h } from './hud.js';
import { face } from './icons.js';
import { PEOPLE } from '../data/missions.js';
import { STATIONS, MENU, mhz, label } from '../audio/stations.js';
import { LICENCES } from '../audio/songs.js';
import { Directory, KINDS, LOW, HIGH, country, home, kindName } from '../audio/live.js';
import { clamp, lerp } from '../core/math.js';

const INK = '#2b1d10', RED = '#a8231b', YELLOW = '#f7b90a', X0 = .032, X1 = .925, WEB = .963; // the scale runs from X0 to X1 across the glass; stations without a frequency live behind it
const xAt = f => X0 + (f - LOW) / (HIGH - LOW) * (X1 - X0), fAt = x => clamp(LOW + (x - X0) / (X1 - X0) * (HIGH - LOW), LOW, HIGH);
const F = (w, px, f = '"Barlow Condensed","Arial Narrow",sans-serif') => `${w} ${px}px ${f}`, OVER = 'Overpass,sans-serif';
const CODECS = { MP3: 'audio/mpeg', AAC: 'audio/aac', 'AAC+': 'audio/aac', OGG: 'audio/ogg; codecs="vorbis"', OPUS: 'audio/ogg; codecs="opus"', FLAC: 'audio/flac', HLS: 'application/vnd.apple.mpegurl' };
let ear, dir; const plays = c => { const m = CODECS[String(c).toUpperCase()]; return !!m && (ear ||= document.createElement('audio')).canPlayType(m) !== ''; }, directory = () => dir ||= new Directory(plays), told = new Set();
/** Tells the directory, once, that this station is being listened to. */
export function heard(s) { if (!told.has(s.id)) { told.add(s.id); directory().heard(s); } }
const size = (cv, q = Math.min(2, devicePixelRatio || 1)) => { const w = Math.round(cv.clientWidth * q), t = Math.round(cv.clientHeight * q); if (!w || !t) return 0; if (cv.width !== w || cv.height !== t) { cv.width = w; cv.height = t; } return q; };

// ---- the dial
/** The glass: cream, with two bulbs behind it. */
function glass(W, H) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), wash = (G, ...s) => { for (const [t, v] of s) G.addColorStop(t, v); g.fillStyle = G; g.fillRect(0, 0, W, H); };
  wash(g.createLinearGradient(0, 0, 0, H), [0, '#e6c27a'], [.45, '#f4dea6'], [1, '#d3a657']); for (const x of [.25, .74]) wash(g.createRadialGradient(x * W, H * .55, 0, x * W, H * .55, W * .27), [0, 'rgba(255,250,230,.96)'], [.5, 'rgba(255,244,208,.5)'], [1, 'rgba(255,240,200,0)']);
  wash(g.createLinearGradient(0, 0, W, 0), [0, 'rgba(86,48,8,.55)'], [.09, 'rgba(86,48,8,0)'], [.91, 'rgba(86,48,8,0)'], [1, 'rgba(86,48,8,.55)']); wash(g.createLinearGradient(0, 0, 0, H), [0, 'rgba(255,255,255,.42)'], [.2, 'rgba(255,255,255,.10)'], [.34, 'rgba(255,255,255,0)'], [1, 'rgba(90,50,0,.14)']); return c;
}
/** What is printed on it: the scale and the names, the most popular first, where there is room, like the cities on an old set. */
function print(W, H, q, { list, live, flat, at }) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), tall = H / q > 77, k = H / (tall ? 94 : 60), fx = f => xAt(f) * W, Y = (tall ? 31 : 22) * k, top = (tall ? 17 : 11.5) * k, near = fx(90) - fx(88) < 44 * k * (tall ? 1 : .8); // a narrow dial has fewer numbers
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = INK; g.fillRect(fx(LOW), Y, (flat ? (1 - X0) * W : fx(HIGH)) - fx(LOW), 1.3 * k); g.font = F(700, (tall ? 20 : 15) * k);
  if (!flat) for (let i = 175; i <= 216; i++) { const f = i / 2, even = f % 2 === 0, l = (even ? 14 : i % 2 ? 6 : 10) * (tall ? 1 : .75); if (near && i % 2) continue; g.fillRect(fx(f) - (even ? 1 : .6) * k, Y, (even ? 2 : 1.2) * k, l * k); if (even && !(near && (f % 4 || f > 106))) g.fillText(f, fx(f), top); }
  if (!flat && (live || !near)) { g.globalAlpha = .4; g.fillRect(((X1 + WEB) / 2 - (WEB - X1) * .12) * W, H * .1, 1.2 * k, H * .8); g.globalAlpha = 1; g.font = F(700, (tall ? 17 : 14) * k); g.fillText(live ? 'Web' : 'MHz', Math.min(WEB * W, W - 16 * k), top); }
  const ys = tall ? live ? [60, 79] : [62, 81] : [47], room = !live && tall && W / k > 760; if (flat) ys.push(top / k); const rows = ys.map(() => []); for (const s of list) {
    if (!at.has(s.id) || !(s.freq || flat)) continue; const x = at.get(s.id) * W; g.fillStyle = RED; g.beginPath(); if (live) g.rect(x - .9 * k, Y - 5 * k, 1.8 * k, (tall ? 21 : 16) * k); else { const y = Y + (tall ? 11 : 6) * k; g.moveTo(x, y); g.lineTo(x - 5 * k, y + 9 * k); g.lineTo(x + 5 * k, y + 9 * k); } g.fill(); g.fillStyle = INK;
    if (room) { g.font = F(800, 16.5 * k, OVER); const a = g.measureText(s.name).width / 2; g.font = F(600, 14.5 * k); const w = Math.max(a, g.measureText(s.plays).width / 2) + 12 * k, m = clamp(x, w, W * X1 - w); g.fillText(s.plays, m, 81 * k); g.font = F(800, 16.5 * k, OVER); g.fillText(s.name, m, 64 * k); continue; }
    g.font = F(700, (tall ? 15 : 13) * k); const t = s.name.length > 20 ? s.name.slice(0, 19).trimEnd() + '…' : s.name, w = g.measureText(t).width / 2 + 6 * k, m = clamp(x, w + 4 * k, W * (flat ? 1 : X1) - w - 4 * k), r = rows.findIndex(R => R.every(([a, b]) => m + w < a || m - w > b)); if (r < 0) continue; rows[r].push([m - w, m + w]); g.fillText(t, m, ys[r] * k);
  } return c;
}
/** x: where the needle stands, 0..1 across the glass. lit: a station is playing. The needle runs behind the print. */
function drawDial(cv, S, x, lit) {
  const q = size(cv); if (!q) return; const W = cv.width, H = cv.height, g = cv.getContext('2d'); if (S.w !== W || S.h !== H || S.old) { S.glass = glass(W, H); S.print = print(W, H, q, S); S.w = W; S.h = H; S.old = false; } g.drawImage(S.glass, 0, 0); const X = x * W, r = H * 1.1, G = g.createRadialGradient(X, H * .5, 0, X, H * .5, r);
  G.addColorStop(0, lit ? 'rgba(255,240,140,.95)' : 'rgba(255,246,214,.5)'); G.addColorStop(1, 'rgba(255,236,140,0)'); g.fillStyle = G; g.fillRect(X - r, 0, 2 * r, H); for (const d of [-4, 4]) { g.fillStyle = 'rgba(43,29,16,.85)'; g.fillRect(X + (d - 3.3) * q, 0, 6.6 * q, H); g.fillStyle = YELLOW; g.fillRect(X + (d - 2.2) * q, 0, 4.4 * q, H); } g.drawImage(S.print, 0, 0); // no other line on the island means more
}

// ---- the panel
export function radioPanel(ui) {
  const g = ui.g, R = g.audio.music, set = g.pf.set, fm = set.fm; let band = R.station?.live ? 'live' : 'own', list = [], state = '', job = 0, find = '', auto = 0, fresh = false;
  if (fm.cc === null) fm.cc = home(); if (fm.kind === 'kept' && !fm.kept.length) fm.kind = '';
  return () => {
    const S = { list: STATIONS, row: STATIONS, at: new Map() }, own = () => band === 'own', shown = () => own() ? STATIONS : list, chip = (t, on, cls = '') => h('button', { class: 'chip f ' + cls, on: { click: on } }, t), say = () => g.audio.play('ui_select');
    const freq = h('b', { class: 'num' }), name = h('strong'), line = h('span'), cv = h('canvas'), dial = h('div', { class: 'dial f', role: 'slider', 'aria-label': 'Station', 'data-first': 1 }, cv), info = h('p', { class: 'sub' });
    const last = chip('Last song', () => g.nextSong(-1)), next = chip('Next song', () => g.nextSong()), keep = chip('', () => { g.keepStation(); say(); chips(); mark(); }), power = chip('', () => { say(); if (R.id) g.tuneTo(''); else g.tuneTo(own() ? R.home : fm.last?.id || R.home); }), where = h('div', { class: 'chips' }), kinds = h('div', { class: 'chips kinds' }), bands = h('div', { class: 'bands' }, where, kinds), tiles = h('div', { class: 'fms' });
    let drag = false, over = null, rest = 0, wait = 0, drawn = '', raf = 0, then = performance.now();
    /** Who stands where on the dial. Stations without a frequency share a place behind the scale. Where hardly any station names one, the whole dial is theirs, a page at a time. */
    const lay = () => {
      const L = S.list = shown(), fm = L.filter(s => s.freq).sort((a, b) => a.freq - b.freq), web = L.filter(s => !s.freq); S.live = !own(); S.flat = S.live && fm.length * 12 < L.length; S.old = true; S.wide = cv.clientWidth;
      if (S.flat) { const n = clamp(Math.floor(S.wide / 19), 12, 44), p = Math.floor(Math.max(0, L.findIndex(s => s.id === R.id)) / n) * n, P = L.slice(p, p + n); S.row = L; S.at = new Map(P.map((s, i) => [s.id, P.length > 1 ? lerp(X0 + .01, .99 - X0, i / (P.length - 1)) : .5])); S.reach = .4 / P.length; }
      else { S.row = [...fm, ...web]; S.at = new Map([...fm.map(s => [s.id, xAt(s.freq)]), ...web.map((s, i) => [s.id, WEB + .026 * ((i + .5) / web.length - .5)])]); S.reach = own() ? .026 : .007; } if (S.live && L.some(s => s.id === R.id)) R.band = S.row;
    }, spot = s => S.at.get(s.id) ?? (s.freq && !S.flat ? xAt(s.freq) : WEB), web = () => S.flat || x > X1 + .012;
    const tune = (s, d = 1) => { R.learn(s, S.row); R.way = d; g.tuneTo(s.id); if (s.live && S.row.some(r => r.id === s.id)) R.band = S.row; }; lay(); let x = R.id ? spot(R.station) : .5, goal = x;

    // ---- what is on
    const mark = () => {
      const n = R.nowPlaying?.menu ? null : R.nowPlaying, s = drag ? over : R.station; const dead = R.silent; if (!drag && R.id) { if (S.flat && !S.at.has(R.id) && S.row.some(s => s.id === R.id)) lay(); goal = spot(R.station); }
      freq.textContent = drag ? web() ? 'Web' : mhz(Math.round(fAt(x) * 10) / 10) : s ? s.freq ? mhz(s.freq) : 'Web' : 'Off'; name.textContent = s ? s.name : drag ? '' : 'Radio off'; line.textContent = drag ? (s ? '' : 'Only static here') : n ? n.line : 'Pick a station to switch it on.';
      last.style.display = next.style.display = own() ? '' : 'none'; last.disabled = next.disabled = !R.id; const L = R.station?.live; keep.style.display = !own() && L ? '' : 'none'; keep.textContent = L && fm.kept.some(k => k.id === R.id) ? 'Forget station' : 'Keep station'; power.textContent = R.id ? 'Radio off' : 'Radio on';
      for (const t of tiles.querySelectorAll('.stn')) { const me = t._s.id === R.id; t.classList.toggle('sel', me); t.classList.toggle('dead', dead.has(t._s.id) && !me); if (t._sub) { const v = me && n?.phase !== 'on' ? n.line : dead.has(t._s.id) ? 'No signal' : t._sub[0]; if (t._sub[1].textContent !== v) t._sub[1].textContent = v; } }
      info.textContent = own() ? 'Real songs by independent artists. The stations play on while you listen to another one.' : `Real stations, live over the internet${L && R.station.kbps ? `: this one uses about ${Math.round(R.station.kbps * .45)} MB an hour` : ', which uses data'}. The list comes from radio-browser.info.`;
      if (n?.live && n.phase === 'dead' && auto > 0) { auto--; const s = R.along(list, list.findIndex(s => s.id === n.id), 1); if (s && s.id !== n.id) tune(s); } dial.setAttribute('aria-valuetext', s ? label(s) : 'Off');
    };

    // ---- the stations to choose from
    const tile = s => { const sub = h('small', {}, s.live ? [s.freq && mhz(s.freq), kindName(s.kind) || (fm.cc ? '' : country(s.cc))].filter(Boolean).join(', ') || 'On the web' : `${s.dj} plays ${s.plays[0].toLowerCase()}${s.plays.slice(1)}`), t = h('button', { class: 'stn f', on: { click: () => { say(); auto = 0; tune(s); } } }, s.live ? '' : Object.assign(face(s.who, PEOPLE[s.who].colour, 50), { className: 'face' }), h('span', {}, h('b', {}, s.name, s.live ? null : h('i', {}, ' ' + mhz(s.freq))), sub)); t._s = s; if (s.live) t._sub = [sub.textContent, sub]; return t; };
    const note = (t, b) => h('div', { class: 'none' }, h('p', {}, t), b), chosen = () => { const t = tiles.querySelector('.sel'); if (t && tiles.scrollWidth > tiles.clientWidth) tiles.scrollTo({ left: t.offsetLeft - tiles.offsetLeft - (tiles.clientWidth - t.offsetWidth) / 2 }); };
    const fill = () => {
      const f = ui.foc && tiles.contains(ui.foc) ? ui.foc._s?.id : null, where = country(fm.cc); tiles.className = 'fms ' + (own() ? 'own' : 'live'); lay();
      tiles.replaceChildren(...own() ? STATIONS.map(tile) : list.length ? list.slice(0, 160).map(tile) : [state === 'wait' ? note(`Looking for stations: ${where}`) : state === 'bad' ? note('The list of stations did not arrive. Check your connection.', chip('Try again', () => { say(); load(); })) : note(find ? `No station called “${find}” here.` : `No such stations here: ${where}.`, fm.kind && !find ? chip('Show all kinds', () => { say(); fm.kind = ''; load(); }) : fm.cc ? chip('Look everywhere', () => { say(); fm.cc = ''; load(); }) : null)]);
      mark(); if (f) ui.focus([...tiles.querySelectorAll('.stn')].find(t => t._s.id === f) || dial, true); else if (!ui.foc?.isConnected) ui.focus(dial, true); chosen();
    };
    const load = async () => {
      const me = ++job; chips(); if (own()) return fill(); if (fm.kind === 'kept' && !find) { list = [...fm.kept]; state = ''; return fill(); } list = []; state = 'wait'; fill();
      try { const L = find ? await directory().search(find, fm.cc) : await directory().stations(fm.cc, fm.kind); if (me !== job) return; list = L; state = ''; } catch (e) { if (me !== job) return; console.warn('radio: no list of stations', e.message); state = 'bad'; } if (!s.isConnected) return; fill();
      if (list.length && auto && (fresh || !R.station?.live)) { fresh = false; tune(list.find(s => !R.silent.has(s.id)) || list[0]); }
    };
    const chips = () => {
      const all = () => [...bands.querySelectorAll('.f')], f = ui.foc && bands.contains(ui.foc) ? all().indexOf(ui.foc) : -1, go = b => { say(); if (band === b) return; band = b; find = ''; if (b === 'own') { auto = 0; tune(R.find(R.home)); } else { auto = 4; if (fm.last) tune(fm.last); } load(); }, pick = k => { say(); fm.kind = k; find = ''; g.pf.save(); load(); };
      if (document.activeElement !== box) { box.value = find; where.replaceChildren(chip('On the island', () => go('own'), own() ? 'sel' : ''), chip('Live FM', () => go('live'), own() ? '' : 'sel'), ...own() ? [chip('Song credits', () => { say(); ui.show(creditsPage(ui)); })] : [chip(country(fm.cc), () => { say(); ui.show(countryPage(ui, cc => { fm.cc = cc; if (fm.kind === 'kept') fm.kind = ''; find = ''; auto = 4; fresh = true; g.pf.save(); })); }, 'where'), box]); } kinds.replaceChildren(...own() ? [] : [...fm.kept.length ? [['kept', `Kept (${fm.kept.length})`]] : [], ['', 'All'], ...KINDS].map(([k, t]) => chip(t, () => pick(k), fm.kind === k && !find ? 'sel' : ''))); legend.children[4].style.display = own() ? '' : 'none'; if (f >= 0) { const L = all(); ui.focus(L[Math.min(f, L.length - 1)], true); }
    };
    const seek = () => { clearTimeout(wait); const v = box.value.trim(); if (v !== find && s.isConnected) { find = v; load(); } }, box = h('input', { type: 'text', class: 'f', placeholder: 'Search by name', 'aria-label': 'Search stations by name', autocomplete: 'off', spellcheck: false, maxLength: 40, value: find, on: { click: () => box.focus(), focus: () => { g.input.typing = true; }, blur: () => { g.input.typing = false; seek(); }, input: () => { clearTimeout(wait); if (box.value.trim().length !== 1) wait = setTimeout(seek, 550); }, keydown: e => { e.stopPropagation(); if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); if (e.key === 'Escape') box.value = find; box.blur(); } } } });

    // ---- the dial: drag it, turn the wheel, or left and right, which go from station to station
    const under = r => { if (!S.flat && web()) return R.station?.live && !R.station.freq ? R.station : S.row.find(s => !s.freq) || null; let b = null; for (const s of S.list) { if (!s.freq && !S.flat) continue; const d = Math.abs((S.at.get(s.id) ?? 9) - x); if (d < r - .001) { b = s; r = d; } } return b; }, to = e => {
      const r = cv.getBoundingClientRect(); x = goal = clamp((e.clientX - r.left) / r.width, X0, S.flat ? 1 - X0 : S.live ? WEB + .013 : X1); const b = over = under(S.reach), c = S.at.get(R.id); R.drift(b && b.id === R.id && !b.freq && !S.flat ? 1 : c === undefined ? 0 : clamp(1.25 - Math.abs(c - x) / S.reach, 0, 1));
      clearTimeout(rest); if (b && b.id !== R.id) rest = setTimeout(() => { if (drag && over === b) { auto = 0; tune(b); } }, 200); mark();
    }, drop = () => { if (!drag) return; drag = false; clearTimeout(rest); const s = over || under(9); over = null; R.drift(1); auto = 0; if (s && s.id !== R.id) tune(s); mark(); };
    const step = d => { const L = S.row, n = L.length; if (!n) return; let i = L.findIndex(s => s.id === R.id); if (i < 0) { const P = L.map(s => S.at.get(s.id)); i = d > 0 ? Math.max(-1, P.findIndex(p => p > goal) - 1) : P.findLastIndex(p => p < goal) + 1; } auto = 0; tune(R.along(L, i, d), d); chosen(); };
    dial._lr = step; dial.addEventListener('pointerdown', e => { drag = true; dial.setPointerCapture(e.pointerId); ui.focus(dial, true); to(e); }); dial.addEventListener('pointermove', e => { if (drag) to(e); }); for (const n of ['pointerup', 'pointercancel']) dial.addEventListener(n, drop); let turned = 0; dial.addEventListener('wheel', e => { e.preventDefault(); if (performance.now() - turned > 140) { turned = performance.now(); step(e.deltaY > 0 ? 1 : -1); } }, { passive: false });
    for (const e of [tiles, kinds]) e.addEventListener('wheel', w => { if (e.scrollWidth > e.clientWidth) { w.preventDefault(); e.scrollLeft += w.deltaX || w.deltaY; } }, { passive: false });

    const legend = ui.keys(['← →', 'tune'], ['↑ ↓', 'stations, volume'], ['Enter', 'choose'], [g.input.hint('radio'), 'next station'], [g.input.hint('song') || 'Next song', 'next song'], [g.input.shut('tuner'), 'done']);
    const s = h('div', { class: 'screen sky tuner' }, h('div', { class: 'skyp', role: 'group', 'aria-label': 'Radio' }, h('div', { class: 'now' }, freq, h('div', { class: 'who' }, name, line), h('div', { class: 'chips' }, last, next, keep, power, chip('Done', () => ui.back(), 'go'))), dial, bands, tiles,
      h('div', { class: 'foot' }, ui.range('Volume', () => set.vol.music, v => { set.vol.music = v; g.pf.save(); g.applySettings('vol'); }, { step: .05 }), h('div', {}, info))), legend);
    s.addEventListener('pointerdown', e => { if (e.target === s) ui.back(); });
    // up and down go row by row; live stations stand in two rows of their own
    s._nav = a => {
      if (a !== 'up' && a !== 'down') return false; const see = L => [...L].filter(e => e.offsetParent !== null && !e.disabled), rows = [see(s.querySelectorAll('.now .f')), [dial], see(bands.querySelectorAll('.f')), see(tiles.querySelectorAll('.f')), see(s.querySelectorAll('.foot .f'))].filter(r => r.length), i = rows.findIndex(r => r.includes(ui.foc)), d = a === 'up' ? -1 : 1; if (i < 0) return false;
      if (tiles.contains(ui.foc) && ui.foc._s?.live) { const L = rows[i], k = L.indexOf(ui.foc); if (k % 2 === (d > 0 ? 0 : 1) && L[k + d]) { ui.focus(L[k + d]); return true; } } const r = rows[i + d]; if (r) ui.focus(r.find(e => e.classList.contains('sel') && r[0] !== rows[0][0]) || r[0]); return true;
    };
    const loop = t => { raf = requestAnimationFrame(loop); const dt = Math.min(.1, (t - then) / 1000); then = t; if (cv.clientWidth !== S.wide) lay(); x += (goal - x) * (1 - Math.exp(-13 * dt)); if (Math.abs(goal - x) < 2e-4) x = goal; const lit = R.phase === 'on' && !drag, k = [x.toFixed(4), lit, cv.clientWidth, cv.clientHeight, S.old].join(); if (k !== drawn) { drawn = k; drawDial(cv, S, x, lit); } };
    const off = R.onChange(mark); R.stay = true; s._fm = step; s._off = () => { cancelAnimationFrame(raf); clearTimeout(rest); clearTimeout(wait); off(); g.input.typing = false; if (drag) R.drift(1); R.stay = false; setTimeout(() => { if (!R.stay && R.phase === 'dead') R.moveOn(); }); g.pf.save(); };
    setTimeout(() => { if (s.isConnected) load(); }); fill(); chips(); mark(); then = performance.now(); raf = requestAnimationFrame(loop); document.fonts?.ready?.then(() => { S.old = true; }); return s;
  };
}

/** Every country that has stations, with a field to narrow the list down. */
function countryPage(ui, pick) {
  const g = ui.g, R = g.audio.music, mine = home(); let all = null, bad = false, typed = '';
  return () => { R.stay = true;
    const box = h('input', { type: 'text', class: 'f', placeholder: 'Type a country', 'aria-label': 'Type a country', autocomplete: 'off', spellcheck: false, style: 'text-transform:none', value: typed, on: { click: () => box.focus(), focus: () => { g.input.typing = true; }, blur: () => { g.input.typing = false; }, input: () => { typed = box.value; fill(); }, keydown: e => { e.stopPropagation(); if (e.key === 'Enter' || e.key === 'Escape' || e.key === 'ArrowDown') { e.preventDefault(); box.blur(); if (e.key === 'Enter' && typed) grid.querySelector('.f')?.click(); else if (e.key !== 'Escape') ui.focus(grid.querySelector('.f') || box, true); } } } }), grid = h('div', { class: 'scroll grow lands' });
    const go = cc => { g.audio.play('ui_select'); pick(cc); ui.back(); }, one = (cc, name, n) => h('button', { class: 'chip f' + (cc === g.pf.set.fm.cc ? ' sel' : ''), on: { click: () => go(cc) } }, h('span', {}, name), n ? h('small', { class: 'num' }, n) : null);
    const fill = () => { const q = typed.trim().toLowerCase(), hit = c => c.name.toLowerCase().includes(q), L = all ? all.filter(hit) : []; grid.replaceChildren(...!q ? [one('', 'Everywhere'), mine && one(mine, country(mine), all?.find(c => c.cc === mine)?.n)].filter(Boolean) : [], ...L.filter(c => q || c.cc !== mine).map(c => one(c.cc, c.name, c.n)), ...all ? L.length ? [] : [h('p', { class: 'lead' }, 'No country by that name has stations.')] : [h('p', { class: 'lead' }, bad ? 'The list of countries did not arrive. Check your connection.' : 'Getting the list of countries')]); };
    if (!all) directory().countries().then(l => { all = l; }, () => { bad = true; }).then(() => { if (!grid.isConnected) return; const at = ui.foc && grid.contains(ui.foc) ? [...grid.children].indexOf(ui.foc) : -1; fill(); if (at >= 0) ui.focus(grid.children[at], true); }); fill();
    const s = h('div', { class: 'screen shade' }, h('div', { class: 'col', style: 'width:min(760px,100%)' }, h('h2', { class: 'title' }, 'Radio from which country?'), box, grid), ui.keys(['↑ ↓ ← →', 'choose'], ['Enter', 'listen there'], ['Q E', 'next letter'], ['Esc', 'back']));
    s._tab = d => { const L = [...grid.querySelectorAll('.f')], c = e => e.textContent[0], i = L.indexOf(ui.foc), n = d > 0 ? L.findIndex((e, k) => k > Math.max(i, 1) && c(e) !== c(L[Math.max(i, 1)])) : L.findIndex((e, k) => k > 1 && c(e) === c(L[Math.max(2, L.findLastIndex((e, k) => k < i && c(e) !== c(L[i])))])); if (n >= 0) ui.focus(L[n]); }; s._off = () => { g.input.typing = false; R.stay = false; }; setTimeout(() => { if (s.isConnected && ui.foc === box) ui.focus(grid.querySelector('.f'), true); }); return s;
  };
}

/** Who made the music. The licences ask for it, and they have earned it. */
export function creditsPage(ui) {
  return () => h('div', { class: 'screen shade' }, h('div', { class: 'col', style: 'width:min(760px,100%)' }, h('h2', { class: 'title' }, 'Songs and credits'), h('p', { class: 'lead' }, 'Made by independent artists who let everybody use their songs. All of them come from the Free Music Archive.'),
    h('div', { class: 'scroll grow' }, h('div', { class: 'panel songs' }, [...STATIONS, MENU].map(s => [h('h3', {}, s === MENU ? 'Menus and garage' : label(s)), s.tracks.map(t => h('p', {}, h('a', { class: 'f', href: t.page, target: '_blank', rel: 'noopener' }, h('b', {}, t.title), ` by ${t.credit || t.artist}`), h('a', { href: LICENCES[t.licence], target: '_blank', rel: 'noopener', tabIndex: -1 }, t.licence)))]), h('p', { class: 'sub' }, 'Changed for the game: silence at both ends cut off, loudness evened out, compressed. The artists have no connection with the game.')))), ui.keys(['↑ ↓', 'look around'], ['Enter', 'open its page'], ['Esc', 'back']));
}
