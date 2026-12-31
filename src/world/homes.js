// The front doors of all the houses on the island: which wall they are in, how high the sill lies and what they look like. The walls leave a gap there
// (src/render/structures.js), a door hangs in it and opens when somebody rings (src/render/homes.js), and the phone knows the way to it (src/game/addresses.js). No three.js.
import { N, PX, X0, Z0 } from './size.js';
export const DOOR = { w: .94, h: 2.05 }, PORCH = 2.1; // the door itself, and how far a porch stands out in front of a house
const KINDS = new Set(['house', 'villa', 'cottage', 'cabin', 'row']);
/**
 * { x, y, z: the middle of the sill, in the face of the wall; yaw: which way it looks; u: how far to the left of the middle of the wall; low: the lowest ground
 * before it; top: how high the porch has to be; row: a door in a terrace, straight in the front of the house }, or null where the hill is in the way.
 */
export function frontDoor(world, b) {
  if (b.fd !== undefined) return b.fd; if (!KINDS.has(b.kind)) return b.fd = null; const row = b.kind === 'row', S = Math.sin(b.yaw), C = Math.cos(b.yaw), u = row ? b.w * .28 : 0, f = b.d / 2 + (row ? 0 : PORCH), at = (u, f) => [b.x + u * C + f * S, b.z - u * S + f * C]; let hi = -1e9, low = 1e9, hall = -1e9; /* the ground before the door, and under the hall behind it */ for (const a of [-.5, 0, .5]) for (const q of [.05, .32]) { const y = world.ground(...at(u + a, f + q)).y; hi = Math.max(hi, y); low = Math.min(low, y); } for (const a of [-.74, 0, .74]) for (const q of [-.1, -.7, -1.3, -1.95]) hall = Math.max(hall, world.ground(...at(u + a, f + q)).y + .03);
  const [x, z] = at(u, f), y = Math.max(hi + .09, Math.min(hall, hi + .5), row ? b.y : b.y - .45 - (b.base || 0)); if (!row && y + DOOR.h + .26 > b.y + b.h) return b.fd = null; return b.fd = { x, y, z, yaw: b.yaw, u, low, top: Math.max(b.y + 2.4, y + DOOR.h + .22), row, seed: b.seed | 0, kind: b.kind, shut: hall > y + .03 /* the hill is in the hall: nobody opens here */ };
}
/**
 * Gardens outside the town: no wheat up to the windows, and a path of flagstones from the road to every front door, the way people really walk it (homes: from
 * src/game/addresses.js). Changes the map of the grass, so it has to happen before that is drawn; the paths are laid by src/render/shops.js.
 */
export function gardens(world, homes) {
  const G = world.control.gh, n = N, px = PX, spot = (x, z, r, most) => { for (let j = Math.floor((z - r - Z0) / px); j <= (z + r - Z0) / px; j++) for (let i = Math.floor((x - r - X0) / px); i <= (x + r - X0) / px; i++) { const k = j * n + i; if (G[k] > most && Math.hypot((i + .5) * px + X0 - x, (j + .5) * px + Z0 - z) < r + .4) G[k] = most; } }, out = world.paths = []; for (const b of world.props.buildings) { if (!frontDoor(world, b) || b.kind === 'row' || world.inCity(b.x, b.z)) continue; const S = Math.sin(b.yaw), C = Math.cos(b.yaw), hw = b.w / 2 + 3, hd = b.d / 2 + 4; for (let u = -hw; u <= hw + .1; u += px) for (let f = -hd; f <= hd + 1.6; f += px) spot(b.x + u * C + f * S, b.z - u * S + f * C, 1.6, 46); }
  for (const a of homes) { if (a.door.row || world.inCity(a.x, a.z)) continue; const S = Math.sin(a.door.yaw), C = Math.cos(a.door.yaw), P = [[a.x, a.z], ...a.via, [a.at.x + S * .5, a.at.z + C * .5], [a.door.x + S * .16, a.door.z + C * .16]]; out.push(P); for (let i = 1; i < P.length; i++) { const l = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]), m = Math.ceil(l / 1.2); for (let k = 0; k <= m; k++) spot(P[i - 1][0] + (P[i][0] - P[i - 1][0]) * k / (m || 1), P[i - 1][1] + (P[i][1] - P[i - 1][1]) * k / (m || 1), 1.5, 0); } } return out;
}
