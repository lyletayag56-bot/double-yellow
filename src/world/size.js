// The square the world lies on: where its corner is, how many points of the ground there are and how far apart they stand. Everything that turns a place into a
// point of a map takes it from here, in the program and in the shaders. The square may grow to the north and to the east: x0 and z0 are its north-west corner.
export const PX = 2.5, N = 2560, SPAN = N * PX, X0 = -2560, Z0 = -3840, X1 = X0 + SPAN, Z1 = Z0 + SPAN;
/** Is there a map at this place? m: metres inside its edge. */
export const onMap = (x, z, m = 0) => x > X0 + m && x < X1 - m && z > Z0 + m && z < Z1 - m;
/** The point of the ground a place belongs to, as an index into maps of N by N. */
export const cellOf = (x, z) => { let i = (x - X0) / PX | 0, j = (z - Z0) / PX | 0; if (i < 0) i = 0; else if (i > N - 1) i = N - 1; if (j < 0) j = 0; else if (j > N - 1) j = N - 1; return j * N + i; };
const f = v => Number.isInteger(v) ? v + '.0' : String(v), O = `vec2(${f(X0)}, ${f(Z0)})`;
/** landUV: 0 to 1 across the world. landAt: back again. landPx: counted in points of the ground, for texelFetch and mixing by hand. landOut: how far beyond the edge. */
export const GLSL_LAND = /* glsl */`
vec2 landUV(vec2 p){ return (p - ${O}) / ${f(SPAN)}; }
vec2 landAt(vec2 u){ return u * ${f(SPAN)} + ${O}; }
vec2 landPx(vec2 p){ return clamp((p - ${O}) / ${f(PX)} - .5, vec2(0), vec2(${f(N - 1.01)})); }
float landOut(vec2 p){ vec2 q = max(${O} - p, p - vec2(${f(X1)}, ${f(Z1)})); return max(q.x, q.y); }
`;
