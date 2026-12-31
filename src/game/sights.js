// What somebody can find with a telescope, and where each of it is right now. Pure sums: the picture is drawn elsewhere.
import { TOWER, Y } from '../world/airport.js';
import { YACHTS, VOLCANO, yacht, ferry, balloon, glider } from './afar.js';

/** Name, and a line about it. */
export const SIGHTS = {
  light: ['Lighthouse', 'On the cape in the east'], bridge: ['Longspan Bridge', 'Nearly eight hundred metres long'], key: ['Gull Key', 'The island behind the bridge'], clock: ['Town clock', 'In the middle of Port Lantern'], chapel: ['White chapel', 'At the end of Beacon Avenue'],
  crane: ['Harbour cranes', 'On the quay of Port Lantern'], lake: ['Kettle Lake', '78 metres above the sea'], ring: ['Saltmarsh Ring', 'The race track in the south-west'], ferry: ['Ferry', 'It goes round the bay all day'], yacht: ['Yacht', 'Out for the wind'],
  tower: ['Control tower', 'At the airport on The Pan'], jet: ['Airliner', 'On its way in or out'], hop: ['Island hopper', 'It shuttles between The Pan and Gull Key'], heli: ['Helicopter', 'Once round the island and back'],
  balloon: ['Hot-air balloon', 'They fly in fair weather'], glider: ['Paraglider', 'Riding the wind off the mountain'], volcano: ['Volcano', 'Across the water, 29 km away'], falls: ['Lost Hat Falls', '58 metres, and no hat yet'], loon: ['Loon Lake', 'With a cabin and a camp on its shore'], strait: ['Strait Bridge', 'It hangs on two cables, and people say it hums'], lookout: ['Lookout Tower', 'Somebody up there may be looking back'], cabin: ['Cable car', 'Between Mount Orrin and Mount Maeve'],
};

/** Everything that could stand in the picture: { id, k: one of several with that id, t: name, r: size in metres, at(): [x, y, z] or null, up: how far above it its name stands }; plain: a name and nothing to find.
 *  sky: { time(), fair(): do balloons fly, balloons, gliders }, as render/vista.js has them; air: the planes, src/game/flights.js. */
export function sightsOf(world, sky = {}) {
  const w = world, I = w.props.inst, L = [], y = (x, z) => Math.max(w.terrain(x, z), 0), time = sky.time || (() => 0), fair = f => () => !sky.fair || sky.fair() ? f(time()) : null, add = (id, r, at, o = {}) => L.push({ id, k: id + L.length, t: SIGHTS[id]?.[0], r, up: r * .9, at: typeof at === 'function' ? at : () => at, moves: typeof at === 'function', ...o });
  const lh = w.buildings.find(b => b.kind === 'lighthouse'), R = w.byName['Longspan Bridge'], B = R?.point(R.length * .5), clock = I.clock?.[0], G = w.buildings.filter(b => b.kind === 'grandstand')[2]; if (lh) add('light', 16, [lh.x, lh.y + 17, lh.z], { show: true }); if (B) add('bridge', 46, [B.x, B.y + 16, B.z], { show: true }); if (clock) add('clock', 13, [clock[0], clock[1] + 15, clock[2]]);
  add('chapel', 13, [250.5, y(250.5, 1175) + 28, 1175]); for (const c of I.crane || []) add('crane', 15, [c[0], c[1] + 22, c[2]]); add('key', 130, [1968, y(1968, 1950) + 14, 1950], { up: 60 }); add('lake', 150, [760, 79, -640], { up: 30 }); if (G) add('ring', 40, [G.x, G.y + 7, G.z]); add('volcano', 1500, VOLCANO, { far: 3.2, up: 1100 }); { const W = w.woods, S = w.byName['Strait Road'], q = S?.point(S.length * .72); if (W) { add('falls', 26, [2538, 84, -2745]); add('loon', 130, [2755, 37, -2210], { up: 26 }); add('lookout', 9, [W.tower.x, W.tower.y + 13, W.tower.z]); if (q) add('strait', 46, [q.x, q.y + 22, q.z]); } }
  add('tower', 15, [TOWER.x, Y + TOWER.h * .8, TOWER.z]); for (const f of sky.air?.list || []) add(f.t === 'hop' || f.t === 'heli' ? f.t : 'jet', f.T.len * .6, () => f.air && f.fade > .9 ? [f.x, f.y + f.T.axis, f.z] : null);
  add('ferry', 24, () => ferry(time())); for (const q of YACHTS) add('yacht', 9, () => yacht(q, time())); (sky.balloons || []).forEach((b, i) => add('balloon', 11, fair(t => balloon(b, i, t)))); for (const q of sky.gliders || []) add('glider', 6, fair(t => glider(q, t)));
  for (const f of w.cable?.cabins || []) add('cabin', 2.6, () => f.hall < 0 && f.u > 60 ? [f.x, f.y + 1.6, f.z] : null, { up: 3.4 });
  const said = new Set(); for (const p of (w.tops || []).flatMap(T => T.places())) if (!said.has(p.t) && !Object.values(SIGHTS).some(s => s[0] === p.t) && said.add(p.t)) add('', 90, [p.x, y(p.x, p.z) + (p.up ?? 14), p.z], { t: p.t, plain: true, up: 20 }); return L;
}
