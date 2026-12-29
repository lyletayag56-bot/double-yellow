// How the doors of the vehicles move. No DOM, no three.js: the drawing and the people who open them share these numbers.
// Places are in the vehicle's own space: metres, ground at y 0, z forwards, x to the left. A door is described on the left side; the right one is its mirror image.
import { DOOR } from '../data/doors.js';
const S = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** The front door of a vehicle, or null when it has none. */
export const doorOf = id => DOOR[id] || null;
/** Where a door stands when it is open by t (0 shut, 1 wide open): a matrix of three rows and four columns. side: 1 left, -1 right. leaf: which half of a folding door. */
export function motion(D, t, side = 1, leaf = 0, m = new Float64Array(12)) {
  m.fill(0); if (D.k === 'slide') { m[0] = m[5] = m[10] = 1; m[3] = side * D.out * S(0, .20, t); m[11] = -D.back * Math.max(0, t - .07) / .93; return m; } // out of its frame first, then back along the side
  const L = D.leaf ? D.leaf[leaf] : D, a = L.a * t, c = Math.cos(a), s = Math.sin(a), [x, q] = L.h;
  if (D.k === 'lift') { m[0] = m[5] = c; m[1] = -s * side; m[3] = side * (x - c * x + s * q); m[4] = s * side; m[7] = q - s * x - c * q; m[10] = 1; return m; }
  m[0] = m[10] = c; m[2] = -s * side; m[3] = side * (x - c * x + s * q); m[5] = 1; m[8] = s * side; m[11] = q - s * x - c * q; return m;
}
/** Carry a place along with the door. */
export const carry = (m, p, o = [0, 0, 0]) => { const [x, y, z] = p; o[0] = m[0] * x + m[1] * y + m[2] * z + m[3]; o[1] = m[4] * x + m[5] * y + m[6] * z + m[7]; o[2] = m[8] * x + m[9] * y + m[10] * z + m[11]; return o; };
