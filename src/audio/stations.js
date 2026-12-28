// The stations on Sorrel Island. The songs are real ones by independent artists: see songs.js and assets/music/CREDITS.md.
// freq is the place on the dial, who the person in data/missions.js that runs the station.
import { SONGS } from './songs.js';
export const STATIONS = [
  { id: 'lowtide', name: 'Low Tide', freq: 88.1, who: 'tobias', dj: 'Tobias', plays: 'Slow beats for slow roads', tracks: SONGS.lowtide },
  { id: 'gravel', name: 'Gravel Radio', freq: 93.3, who: 'ines', dj: 'Ines', plays: 'Drum and bass, phonk, big bass', tracks: SONGS.gravel },
  { id: 'lantern', name: 'Lantern FM', freq: 98.6, who: 'dez', dj: 'Dez', plays: 'Dance, house and future bass', tracks: SONGS.lantern },
  { id: 'taillight', name: 'Taillight', freq: 104.3, who: 'juno', dj: 'Juno', plays: 'Synthwave for night drives', tracks: SONGS.taillight },
];
/** Plays in the menus and the garage. */
export const MENU = { id: 'menu', tracks: SONGS.menu };
/** 98.6, or 100.35 where a station needs it. */
export const mhz = f => f.toFixed(Math.abs(f * 10 - Math.round(f * 10)) > .01 ? 2 : 1);
/** The name with the frequency behind it, unless it is in there already. */
export const label = s => s.freq && !s.name.includes(mhz(s.freq)) ? `${s.name} ${mhz(s.freq)}` : s.name;
