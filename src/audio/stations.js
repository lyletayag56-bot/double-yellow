// Radio stations and their tracks. All music is original, composed and rendered by tools/audio. Lengths are in seconds.
export const STATIONS = [
  { id: 'lantern', name: 'Lantern FM 98.6', dj: 'Dez', tagline: 'Windows down, volume up.', tracks: [
    { title: 'Longspan', artist: 'Pier Eleven', file: 'assets/music/lantern_longspan.mp3', seconds: 143 },
    { title: 'Green Wave', artist: 'Saffron Relay', file: 'assets/music/lantern_greenwave.mp3', seconds: 144 },
  ] },
  { id: 'lowtide', name: 'Low Tide 88.1', dj: 'Tobias', tagline: 'Old records for slow roads.', tracks: [
    { title: 'Kettle Lake, 6 a.m.', artist: 'Mothwing', file: 'assets/music/lowtide_kettle.mp3', seconds: 143 },
    { title: 'Salt on the Dash', artist: 'The Slow Ferries', file: 'assets/music/lowtide_salt.mp3', seconds: 141 },
  ] },
  { id: 'gravel', name: 'Gravel Radio', dj: 'Ines', tagline: 'Pace notes and bad manners.', tracks: [
    { title: "Don't Cut", artist: 'Loose Surface', file: 'assets/music/gravel_dontcut.mp3', seconds: 140 },
    { title: 'Flat Over Crest', artist: 'Hex Wrench Choir', file: 'assets/music/gravel_flatovercrest.mp3', seconds: 140 },
  ] },
];
// Seamless bed for menus and the garage. start and length mark the loop inside the file.
export const MENU_LOOP = { title: 'Drip Tray', artist: 'Bay Four', file: 'assets/music/garage.mp3', start: 1, length: 72 };
