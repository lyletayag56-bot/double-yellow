// What moves far away: sails, the ferry, balloons and paragliders. The shaders in render/vista.js draw them where these sums say,
// so that somebody with a telescope can be told what they are looking at. t: the engine's clock in seconds.
const { sin, cos } = Math;
/** [x, z, radius of its round, speed, where it starts] */
export const YACHTS = [[3260, -640, 540, .021, 0], [2980, 900, 430, -.026, 2], [1450, 2960, 520, .022, 1], [-260, 3130, 560, -.018, 3.4], [-1500, 3050, 600, .02, 5], [-3050, 1300, 560, .024, .6], [-3150, -400, 700, -.017, 4], [2700, 3000, 800, .015, 2.8], [600, 3500, 900, -.013, 1.7], [-900, 3900, 900, .012, 4.6], [3700, 1900, 900, -.012, 5.5], [640, -3080, 460, .019, 2.2]];
export const FERRY = [700, 3350, 2500, 620];
export const yacht = (y, t) => { const g = y[4] + t * y[3] * 3.2 / y[2] * 100; return [y[0] + cos(g) * y[2], 6, y[1] + sin(g) * y[2]]; };
export const ferry = t => { const g = t * .0042 + 3.6; return [FERRY[0] + cos(g) * FERRY[2], 7, FERRY[1] + sin(g) * FERRY[3]]; };
/** b: [x, y, z], i: which one of them. Gives the middle of the envelope. */
export const balloon = (b, i, t) => { const f = i * 2.1 + .4; return [b[0] + sin(t * .012 + f) * 34, b[1] + 14 + sin(t * .021 + f * 2) * 13, b[2] + cos(t * .0095 + f * 1.7) * 34]; };
/** a: [x, y, z, radius, where it starts, speed] */
export const glider = (a, t) => { const g = a[4] + t * a[5], r = a[3] * (1 + .22 * sin(t * .037 + a[4] * 3)); return [a[0] + cos(g) * r, a[1] + 3 + sin(t * .05 + a[4] * 2) * 16, a[2] + sin(g) * r]; };
/** The volcano across the water: bearing from south over east, 29 km out. */
export const VOLCANO = [Math.sin(-41 * Math.PI / 180) * 29000, 620, Math.cos(-41 * Math.PI / 180) * 29000];
