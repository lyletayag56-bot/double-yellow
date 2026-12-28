// Real radio stations from all over the world, found through the open directory at radio-browser.info.
// Nothing is asked for until somebody picks live radio. This file only finds stations: music.js plays them, ui/radio.js shows them.
import { ZONES } from '../data/zones.js';

/** Kinds of station: id, name, the word to ask the directory for, and what counts in a station's own words. */
export const KINDS = [
  ['hits', 'Hits', 'pop', /\b(pop|hits?|top ?\d0|charts?|chr|contemporary|variety|opm|[kj]-?pop|schlager|aktuell)\b/],
  ['dance', 'Dance', 'dance', /\b(dance|edm|\w*house|techno|\w*trance|electro\w*|club|clubbing|party|remix\w*|dj|djs|deejays?|budots|drum ?(and|n|&) ?bass|dnb|dubstep|eurodance)\b/],
  ['hiphop', 'Hip-hop', 'hip hop', /\b(hip[- ]?hop|rap|r ?('?n'?|&|and) ?b|rnb|urban|trap|reggaeton)\b/],
  ['rock', 'Rock', 'rock', /\b(\w*rock|metal|punk|alternative|indie|grunge)\b/],
  ['chill', 'Chill', 'chill', /\b(chill\w*|lounge|ambient|lo-?fi|jazz|easy listening|relax\w*|soul|smooth|downtempo|classical|love songs?)\b/],
  ['oldies', 'Oldies', 'oldies', /\b(oldies|classic hits|([5-9]0|2000|00)(er|s|'s)|retro|gold|nostalgia)\b/],
  ['news', 'News and talk', 'news', /\b(news|talk|sports?|information|politics|speech|nachrichten|noticias|info)\b/],
];
export const kindName = id => KINDS.find(k => k[0] === id)?.[1] || '';
export const LOW = 87.5, HIGH = 108;
/** Broadcasters whose servers refuse to play on other people's web pages. They get what they want: they are not in the list. */
const CLOSED = /^https?:\/\/([^/]+\.)?somafm\.com[:/]/i;

/** The place on the dial a station gives in its own name: "93.1 Monster", "Magic 89,9". Whole numbers are no proof. */
export function freqOf(name) { const m = /(?<![\d.,])(8[7-9]|9\d|10[0-8])[.,](\d{1,2})(?![\d]|[.,]\d)/.exec(name || ''), f = m ? +`${m[1]}.${m[2]}` : 0; return f >= LOW && f <= HIGH ? Math.round(f * 20) / 20 : null; }
/** Names come in every state: with codecs, bit rates, stars, advertising, and the frequency, which is shown on its own. */
export function tidy(name) {
  const ends = s => s.replace(/^[\s\-–—|:;,.@/*•~#+=<>]+|[\s\-–—|:;,@/*•~#+=<>]+$/g, '').replace(/\s{2,}/g, ' '), says = s => { const t = s.replace(/[^\p{L}\p{N}]/gu, ''); return t.length > 3 && !/^(the)?radio$/i.test(t); };
  let s = ends(String(name || '').replace(/[\u0000-\u001f\u200b-\u200f\u2028-\u202e\ufeff]/g, ' ').replace(/[([][^)\]]*\b(mp3|aac\+?|ogg|flac|opus|hls|kbps|kbit\/?s?|\d+ ?k)\b[^)\]]*[)\]]/gi, ' ').replace(/\b\d{2,3} ?(kbps|kbit\/?s?)\b/gi, ' ').replace(/[_*\s]+/g, ' '));
  const f = freqOf(s); if (f) { const bare = ends(s.replace(/\(?(?<![\d.,])(8[7-9]|9\d|10[0-8])[.,]\d{1,2}(?!\d)\s*(mhz|f\.?m\.?\b)?\)?/gi, m => (freqOf(m) === f ? ' ' : m)).replace(/(\s+[-–—/]+){2,}\s/g, ' - ').replace(/\s\/(?=\S)/, ' ')); if (bare.replace(/[^\p{L}\p{N}]/gu, '').replace(/^(fm|radio)$/i, '').length > 2) s = bare; }
  s = ends(s.replace(/[\s\-–—|:,]+(mp3|aac\+?|ogg|flac|opus|hls|\d{2,3} ?k)(?=$|[\s\-–—|])/gi, ' ')) || s; const bars = s.split('|').map(ends).filter(Boolean); if (bars[1]) s = says(bars[0]) || bars[1].length > 22 ? bars[0] : `${bars[0]} - ${bars[1]}`; if (s.includes('(') && !s.includes(')')) s = ends(s.slice(0, s.indexOf('('))) || s;
  if (s.length > 42) { const [a, b] = s.replace(/\s*\([^)]*\)/g, ' ').split(/\s+[-–—:]+>?\s+|\s*[-–—]{2,}>?\s*|: |\s+@\s*|\s*~+\s*|, /).map(ends).filter(Boolean), t = b && (!says(a) || a.length + b.length < 34) ? `${a} - ${b}` : a; if (t && says(t)) s = t; } /* what follows is advertising */
  return s.length > 42 ? s.slice(0, 41).trimEnd() + '…' : s;
}
const code = s => { const t = `${s.tags || ''} ${s.name || ''}`.toLowerCase().replace(/,/g, ' , '); return KINDS.find(k => k[3].test(t))?.[0] || ''; };
/** What the game keeps of a station: this is also what is saved when a player keeps it. */
export function station(s) { return { id: 'live:' + s.stationuuid, live: true, name: tidy(s.name) || 'Radio', freq: freqOf(s.name), url: s.url_resolved || s.url, cc: s.countrycode || '', kind: code(s), kbps: s.bitrate || 0 }; }

let names; export const country = cc => { if (!cc) return 'Everywhere'; try { return (names ||= new Intl.DisplayNames(['en'], { type: 'region' })).of(cc) || cc; } catch { return cc; } };
/** Where the player probably is: by the clock's time zone, then by the language. Nothing is looked up online. */
export function home(zone = Intl.DateTimeFormat().resolvedOptions().timeZone, lang = globalThis.navigator?.language) {
  const [a, ...b] = String(zone || '').split('/'), z = b.join('/'), part = ZONES.split(';').find(p => p.startsWith(a + ':')), hit = z && part && part.slice(a.length + 1).split(',').find(c => c.slice(3).split(' ').includes(z)); if (hit) return hit.slice(0, 2);
  const r = /[-_]([A-Z]{2})\b/.exec(lang || ''); return r ? r[1] : '';
}

export class Directory {
  /** plays: can this browser play that codec? Stations it cannot play are never shown. */
  constructor(plays = () => true) { this.plays = plays; this.hosts = null; this.memo = new Map(); this.secure = globalThis.location?.protocol !== 'http:'; }
  async _get(url, ms) { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); try { const r = await fetch(url, { signal: c.signal }); if (!r.ok) throw new Error(`${r.status}`); return await r.json(); } finally { clearTimeout(t); } }
  /** The directory runs on several servers. Any of them will do, so take one at random, as they ask. */
  _servers() { return this.hosts ||= this._get('https://all.api.radio-browser.info/json/servers', 6000).then(l => [...new Set(l.map(s => s.name))].filter(n => /^[\w-]+\.api\.radio-browser\.info$/.test(n)), () => []).then(l => { l.sort(() => Math.random() - .5); for (const n of ['de1', 'de2', 'fi1']) if (!l.includes(n + '.api.radio-browser.info')) l.push(n + '.api.radio-browser.info'); return l; }); }
  async ask(path) {
    if (this.memo.has(path)) return this.memo.get(path); const list = await this._servers(); let bad;
    for (const h of list.slice(0, 4)) try { const r = await this._get(`https://${h}/json/${path}`, 9000); if (!Array.isArray(r)) throw new Error('odd answer'); this.memo.set(path, r); return r; } catch (e) { bad = e; const i = list.indexOf(h); list.push(...list.splice(i, 1)); }
    this.hosts = null; throw bad || new Error('no server');
  }
  /** Only what can be heard here: safe addresses, codecs this browser knows, one entry for each station. */
  _clean(rows) {
    const seen = new Set(), out = []; for (const s of rows) {
      const url = s.url_resolved || s.url || ''; if (!s.stationuuid || !/^https?:\/\//.test(url) || CLOSED.test(url) || (this.secure && !url.startsWith('https:')) || s.ssl_error || s.lastcheckok === 0 || /\.(m3u8?|pls|asx|xspf)(\?|$)/i.test(url) || !this.plays(s.hls ? 'HLS' : s.codec || '')) continue;
      const t = station(s), k = `${t.name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')}|${t.freq || ''}`; if (seen.has(k) || seen.has(t.url)) continue; seen.add(k).add(t.url); out.push(t);
    } return out;
  }
  _find(q, limit) { return this.ask('stations/search?' + new URLSearchParams({ ...q, hidebroken: 'true', is_https: 'true', order: 'clickcount', reverse: 'true', limit })); }
  /** The most popular stations of a country ('' is the whole world), of one kind if asked. */
  async stations(cc = '', kind = '') {
    const at = cc ? { countrycode: cc } : {}, all = await this._find(at, 300); if (!kind) return this._clean(all); const K = KINDS.find(k => k[0] === kind), own = this._clean(all).filter(s => s.kind === kind); if (all.length < 300 || !K) return own;
    const more = this._clean(await this._find({ ...at, tag: K[2] }, 120)), have = new Set(own.map(s => s.id)); return [...own, ...more.filter(s => !have.has(s.id)).map(s => ({ ...s, kind: s.kind || kind }))];
  }
  async search(text, cc = '') { const q = text.trim(); return q ? this._clean(await this._find({ name: q, ...(cc ? { countrycode: cc } : {}) }, 100)) : []; }
  /** [{ cc, name, n }] by name. */
  async countries() { const m = new Map(); for (const c of await this.ask('countries?hidebroken=true')) { const cc = String(c.iso_3166_1 || '').toUpperCase(); if (/^[A-Z]{2}$/.test(cc) && c.stationcount > 0) m.set(cc, (m.get(cc) || 0) + c.stationcount); } return [...m].map(([cc, n]) => ({ cc, n, name: country(cc) })).filter(c => c.name !== c.cc).sort((a, b) => a.name.localeCompare(b.name)); }
  /** Tells the directory that somebody listens. That is how it knows which stations are popular. */
  heard(s) { this._servers().then(l => fetch(`https://${l[0]}/json/url/${s.id.slice(5)}`)).catch(() => {}); }
}
