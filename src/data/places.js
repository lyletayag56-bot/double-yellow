// Places worth finding. Whoever gets there first time is paid; the map's list of finds leads to them.
// at: [x, z], or the part of a tunnel; r: how near one has to come; by: only counts by night; hint: what the list says before.
export const PLACES = [
  { id: 'falls', name: 'Lost Hat Falls', icon: 'falls', at: [2538, -2712], go: [2474, -2646], r: 58, hint: 'Follow the arrows in Tall Pines, the woods in the north-east.', say: 'There is a path behind the water' },
  { id: 'cabin', name: 'Loon Lake Cabin', icon: 'cabin', at: [2929, -2353], go: [2949, -2367], r: 17, hint: 'A log cabin by the lake in Tall Pines. The door is always open.', say: 'The fire is lit and the bed is made' },
  { id: 'camp', name: 'Camp Marshmallow', icon: 'camp', at: [2498, -2126], go: [2461, -2094], r: 32, hint: 'On the west shore of Loon Lake.', say: 'Sit down by the fire and roast one' },
  { id: 'lookout', name: 'Lookout Tower', icon: 'view', at: [2481, -3257], go: [2474, -3282], r: 28, hint: 'At the top of Tower Trail, high above the falls.', say: 'Twelve more metres if you take the stairs' },
  { id: 'giant', name: 'The Old Giant', icon: 'tree', at: [2145.5, -2251], r: 20, hint: 'A tree so big that the trail goes right through it.', say: 'Mind your mirrors' },
  { id: 'covered', name: 'Lost Hat Bridge', icon: 'bridge', at: [2620, -2540], r: 22, hint: 'A red bridge with a roof, below the falls.', say: 'The windows are there for the view' },
  { id: 'airport', name: 'Port Lantern Airport', icon: 'plane', at: [-1270, 1228], go: [-1270, 1262], r: 46, hint: 'Planes come and go all day. Walk in and look round.', say: 'Gate 1 has a seat for you, if you like' },
  { id: 'club', name: 'Pan Flying Club', icon: 'plane', at: [-1478, 1192], go: [-1400, 1290], r: 17, hint: 'An open hangar at the west end of the airport.', say: 'They keep the small ones here' },
  { id: 'strip', name: 'Gull Key airstrip', icon: 'plane', at: [1905, 1962], go: [1950, 1992], r: 44, hint: 'Grass, a windsock and a hut, on the island in the south-east.', say: 'The island hopper lands on this grass' },
  { id: 'glass', name: 'Glass tunnel', icon: 'tunnel', in: ['Gull Key Tunnel', 'glass'], r: 60, hint: 'Under the bay, on the way to Gull Key.', say: 'Look up, there may be a whale' },
  { id: 'cavern', name: 'Glowworm Cavern', icon: 'tunnel', in: ['Orrin Tunnel', 'hall'], r: 46, hint: 'Deep inside Mount Orrin.', say: 'Switch your lights off for a moment' },
  { id: 'copper', name: 'Copper Hall', icon: 'tunnel', in: ['Copper Mine', 'hall'], r: 40, hint: 'In the old mine under Amber Mesa.', say: 'They stopped digging in 1931' },
  { id: 'light', name: 'Kestrel Point lighthouse', icon: 'view', at: [2330, -835], r: 42, hint: 'On the cape in the east.', say: 'It has not missed a night yet' },
  { id: 'sky', name: 'Sky Ride', icon: 'cable', at: [446, -1294], go: [470, -1290], also: [-347, -1300], r: 15, hint: 'A cable car between Mount Maeve and Mount Orrin.', say: 'Twenty cabins, all day long. Walk in and take a seat' },
  { id: 'night', name: 'The Night Shift', icon: 'show', at: [15, 1395], go: [15, 1462], r: 44, by: 'night', hint: 'A car show on the big car park in Port Lantern, every night from 8 to 5.', say: 'Walk up to a car, or drive into a bay and show yours' },
  { id: 'wind', name: 'West cape wind farm', icon: 'view', at: [-1700, -1180], r: 90, hint: 'Where the wind never stops, in the north-west.', say: 'Every lamp on the island hangs on these' },
];
/** What one of them pays, and all of them together. */
export const FOUND = { cr: 1500, all: { stripes: 2, cr: 12000 } };
/** Where they are: fills in x, y, z and the road to go to. */
export function placesOf(world) {
  return PLACES.map(P => {
    const o = { ...P }; if (P.in) { const T = world.tunnels.list.find(t => t.name === P.in[0]), H = T?.[P.in[1]]; if (!H) return null; const q = T.r.point((H.s0 + H.s1) / 2, 0); o.x = o.gx = q.x; o.z = o.gz = q.z; o.y = q.y; } else { [o.x, o.z] = P.at; [o.gx, o.gz] = P.go || P.at; o.y = world.ground(o.x, o.z, 1e9, {}).y; if (P.also) o.also = { x: P.also[0], z: P.also[1], y: world.ground(...P.also, 1e9, {}).y }; } return o;
  }).filter(Boolean);
}
