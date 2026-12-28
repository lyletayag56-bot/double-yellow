// The one slope Port Lantern is built on: level by the bay, then an even climb to the hill districts.
// tools/world/terrain.py holds the same numbers. Street level depends on z only, so every crossing is a plane.
export const CITY_Y = 4.2, HILL = { top: 1100, foot: 1530, slope: .06, k: .0009 };
const A = HILL.foot - HILL.top, L = HILL.slope / HILL.k, up = z => { const a = HILL.foot - z; return a < 0 ? 0 : a > A ? A : a; };
/** Height of the street at z. */
export function cityY(z) { const a = up(z); return CITY_Y + (a < L ? HILL.k * a * a / 2 : a < A - L ? HILL.slope * (a - L / 2) : HILL.slope * (A - L) - HILL.k * (A - a) * (A - a) / 2); }
/** dy/dz there: negative, because north is uphill. */
export function citySlope(z) { const a = up(z); return -(a < L ? HILL.k * a : a < A - L ? HILL.slope : HILL.k * (A - a)); }
/** Paved ground: the old town by the bay and the narrower hill districts above it. m widens it. */
export const inCity = (x, z, m = 0) => x > -152 - m && z < 1850 + m && (z > 1428 - m ? x < 905 + m : z > 1098 - m && x < 790 + m);
const f = v => Number.isInteger(v) ? v + '.0' : String(v);
export const GLSL_CITY = /* glsl */`float cityY(float z){ float a = clamp(${f(HILL.foot)} - z, 0.0, ${f(A)}), b = ${f(A)} - a; return ${f(CITY_Y)} + (a < ${f(L)} ? ${f(HILL.k / 2)} * a * a : b > ${f(L)} ? ${f(HILL.slope)} * (a - ${f(L / 2)}) : ${f(HILL.slope * (A - L))} - ${f(HILL.k / 2)} * b * b); }`;
