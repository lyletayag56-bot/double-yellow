// Draws whoever src/game/wild.js says is about: deer, whose bones move in the vertex shader, loons, and at night the fireflies along the edge of every wood.
import * as THREE from 'three';
import { mat, U } from './shared.js';
import { GLSL_HEIGHT } from './terrain.js';
import { clamp, lerp, smooth } from '../core/math.js';

const { sin, cos, PI, hypot, max, min } = Math, MOST = 40, TAN = [.178, .100, .049], BACK = [.120, .066, .032], PALE = [.50, .43, .33], LEG = [.150, .088, .046], DARK = [.030, .022, .018], HORN = [.36, .27, .17];
/** What moves: 0 the body, 1 the neck, 2 the head, 3 to 6 the upper legs, 7 to 10 what is below the knee, 11 the tail, 12 the ears, 13 the antlers. */
const PIVOT = [[0, .8, 0], [0, .885, .44], [0, 1.315, .640], [.10, .74, .35], [-.10, .74, .35], [.105, .80, -.42], [-.105, .80, -.42], [.10, .415, .362], [-.10, .415, .362], [.105, .435, -.525], [-.105, .435, -.525], [0, .895, -.605], [0, 1.37, .62], [0, 1.39, .635]];

/** Skins made of rings. */
class Hide {
  constructor() { this.p = []; this.n = []; this.b = []; this.c = []; this.i = []; }
  /** L: rings { at: [x, y, z], r: [across, along up], d: which way the tube runs, c: colour or (angle => colour), b, w: bone and how much it follows }. seg: points in a ring. */
  tube(L, seg = 10, ends = 3) {
    const base = this.p.length / 3; L.forEach((q, k) => { const a = L[max(0, k - 1)].at, e = L[min(L.length - 1, k + 1)].at, d = q.d || [e[0] - a[0], e[1] - a[1], e[2] - a[2]], l = hypot(...d) || 1, D = d.map(v => v / l), X = q.x || (Math.abs(D[0]) > .8 ? [0, 0, 1] : [1, 0, 0]), dot = X[0] * D[0] + X[1] * D[1] + X[2] * D[2], A = X.map((v, i) => v - D[i] * dot), m = hypot(...A), a1 = A.map(v => v / m), b1 = [D[1] * a1[2] - D[2] * a1[1], D[2] * a1[0] - D[0] * a1[2], D[0] * a1[1] - D[1] * a1[0]]; /* b1 lies at a right angle to both; for a tube that runs ahead it points up */
      for (let i = 0; i < seg; i++) { const t = i / seg * 2 * PI, u = cos(t), v = sin(t), [rx, ry] = q.r, c = typeof q.c === 'function' ? q.c(v, u) : q.c; this.p.push(...[0, 1, 2].map(j => q.at[j] + a1[j] * u * rx + b1[j] * v * ry)); const N = [0, 1, 2].map(j => a1[j] * u * ry + b1[j] * v * rx), s = hypot(...N) || 1; this.n.push(...N.map(v => v / s)); this.b.push(q.b || 0, q.w ?? 1, q.k || 0); this.c.push(...c); } });
    for (let k = 0; k < L.length - 1; k++) for (let i = 0; i < seg; i++) { const a = base + k * seg + i, b = base + k * seg + (i + 1) % seg, c = a + seg, d = b + seg; this.i.push(a, b, c, b, d, c); } if (ends & 1) this._cap(base, seg, L[0], -1); if (ends & 2) this._cap(base + (L.length - 1) * seg, seg, L[L.length - 1], 1); return this;
  }
  _cap(at, seg, q, s) { const k = this.p.length / 3, c = typeof q.c === 'function' ? q.c(0, 0) : q.c; this.p.push(...q.at); const a = at * 3, b = (at + (seg >> 2)) * 3, P = this.p, u = [0, 1, 2].map(j => P[a + j] - q.at[j]), v = [0, 1, 2].map(j => P[b + j] - q.at[j]), N = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = (hypot(...N) || 1) * s; this.n.push(...N.map(v => v / l)); this.b.push(q.b || 0, q.w ?? 1, q.k || 0); this.c.push(...c); for (let i = 0; i < seg; i++) { const x = at + i, y = at + (i + 1) % seg; s > 0 ? this.i.push(k, x, y) : this.i.push(k, y, x); } }
  /** A thin leaf: an ear, a fin. P: its corners, seen from ahead. */
  leaf(P, c, b, c2 = c) { const k = this.p.length / 3, [A, B, C] = P, u = B.map((v, i) => v - A[i]), v = C.map((q, i) => q - A[i]), N = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = hypot(...N) || 1; for (const s of [1, -1]) P.forEach(q => { this.p.push(...q.map((v, i) => v + s * N[i] / l * .004)); this.n.push(...N.map(v => v / l * s)); this.b.push(b, 1, 0); this.c.push(...(s > 0 ? c : c2)); }); for (let i = 1; i < P.length - 1; i++) { this.i.push(k, k + i, k + i + 1); const m = k + P.length; this.i.push(m, m + i + 1, m + i); } }
  geometry(more) { const g = new THREE.InstancedBufferGeometry(), a = (n, v, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(v, s)); a('position', this.p, 3); a('normal', this.n, 3); a('aB', this.b, 3); a('aC', this.c, 3); g.setIndex(this.i); for (const k of ['iP', 'iA', 'iB']) { const q = new THREE.InstancedBufferAttribute(new Float32Array(more * 4), 4); q.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, q); } g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); return g; }
}
const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], clamp(t, 0, 1)));
/** A deer, 95 cm at the shoulder, looking along +z. */
function deer() {
  const H = new Hide(), coat = v => v > 0 ? mix(TAN, BACK, smooth(.25, .95, v)) : mix(TAN, PALE, smooth(.45, .9, -v)), ring = (z, y, rx, ry) => ({ at: [0, y, z], r: [rx, ry], d: [0, 0, 1], c: coat }); H.tube([ring(-.625, .830, .035, .060), ring(-.600, .825, .100, .130), ring(-.520, .815, .165, .190), ring(-.380, .805, .188, .212), ring(-.160, .785, .182, .212), ring(.060, .770, .188, .222), ring(.250, .780, .178, .222), ring(.390, .812, .145, .190), ring(.480, .850, .095, .130), ring(.520, .870, .050, .070)], 12);
  const neck = v => v < -.3 ? mix(TAN, PALE, .55) : TAN; H.tube([[.835, .400, .110, .165, 0], [.900, .470, .098, .140, .35], [.990, .525, .078, .112, .75], [1.100, .565, .064, .088, 1], [1.210, .600, .058, .076, 1], [1.330, .632, .057, .070, 1]].map(([y, z, a, b, w]) => ({ at: [0, y, z], r: [a, b], c: neck, b: 1, w })), 10);
  const face = (v, u) => v < -.35 ? PALE : TAN, F = [[1.350, .570, .040, .045], [1.352, .610, .064, .068], [1.335, .670, .068, .070], [1.300, .740, .050, .055], [1.262, .815, .036, .042], [1.238, .865, .033, .036]]; H.tube(F.map(([y, z, a, b]) => ({ at: [0, y, z], r: [a, b], c: face, b: 2 })), 10); H.tube([{ at: [0, 1.238, .862], r: [.034, .036], c: DARK, b: 2 }, { at: [0, 1.226, .888], r: [.026, .026], c: DARK, b: 2 }], 8);
  for (const s of [-1, 1]) {
    H.tube([{ at: [s * .050, 1.352, .676], r: [.017, .019], d: [s, .1, .45], c: [3, 0, 0], b: 2 }, { at: [s * .066, 1.353, .682], r: [.010, .012], d: [s, .1, .35], c: [3, 0, 0], b: 2 }], 6); H.leaf([[s * .040, 1.385, .612], [s * .085, 1.418, .612], [s * .158, 1.482, .598], [s * .118, 1.492, .590], [s * .052, 1.436, .598]].map(p => p), s > 0 ? PALE : BACK, 12, s > 0 ? BACK : PALE);
    const horn = L => H.tube(L.map(([x, y, z, r]) => ({ at: [s * x, y, z], r: [r, r], c: HORN, b: 13 })), 5); horn([[.030, 1.395, .625, .013], [.075, 1.490, .585, .011], [.135, 1.590, .575, .009], [.150, 1.690, .640, .004]]); horn([[.072, 1.484, .588, .008], [.082, 1.560, .660, .003]]); horn([[.132, 1.585, .576, .007], [.170, 1.680, .545, .003]]);
    const i = s > 0 ? 0 : 1, leg = (L, b) => { H.tube(L.map(([y, z, a, c, w]) => ({ at: [s * (b < 5 ? .10 : .105), y, z], r: [a, c], c: mix(LEG, TAN, smooth(.52, .72, y)), b, w })), 8); }; leg([[.800, .345, .055, .095, 0], [.700, .352, .054, .078, 1], [.560, .360, .037, .046, 1], [.440, .362, .030, .034, 1], [.400, .362, .028, .031, 1]], 3 + i); leg([[.440, .362, .029, .033, 1], [.390, .362, .024, .027, 1], [.230, .366, .018, .020, 1], [.100, .372, .021, .024, 1]], 7 + i); H.tube([{ at: [s * .10, .105, .373], r: [.022, .026], c: LEG, b: 7 + i }, { at: [s * .10, .055, .388], r: [.020, .024], c: DARK, b: 7 + i }, { at: [s * .10, .0, .398], r: [.026, .038], c: DARK, b: 7 + i }], 7);
    leg([[.850, -.420, .066, .135, 0], [.740, -.415, .080, .135, 1], [.600, -.440, .052, .082, 1], [.500, -.500, .033, .046, 1], [.430, -.525, .028, .037, 1]], 5 + i); leg([[.455, -.530, .028, .036, 1], [.400, -.522, .025, .029, 1], [.230, -.500, .019, .021, 1], [.100, -.480, .022, .025, 1]], 9 + i); H.tube([{ at: [s * .105, .105, -.480], r: [.023, .026], c: LEG, b: 9 + i }, { at: [s * .105, .055, -.466], r: [.021, .024], c: DARK, b: 9 + i }, { at: [s * .105, .0, -.456], r: [.026, .038], c: DARK, b: 9 + i }], 7);
  }
  H.tube([[.905, -.600, .030, .022], [.850, -.640, .042, .024], [.760, -.655, .036, .020], [.700, -.655, .012, .010]].map(([y, z, a, b]) => ({ at: [0, y, z], r: [a, b], c: v => v < 0 ? [.80, .76, .70] : BACK, b: 11 })), 7); return H.geometry(MOST);
}
/** A loon on the water, its water line at 0. */
function loon() {
  const H = new Hide(), INK = [.012, .015, .016], SNOW = [.72, .73, .72], back = v => v > -.15 ? INK : SNOW, ring = (z, y, rx, ry, k = 1) => ({ at: [0, y, z], r: [rx, ry], d: [0, 0, 1], c: back, k }); H.tube([ring(-.400, .070, .030, .012, 0), ring(-.330, .062, .085, .040), ring(-.190, .048, .130, .086), ring(.0, .040, .145, .104), ring(.170, .040, .120, .100), ring(.270, .046, .075, .076, 0), ring(.310, .056, .040, .044, 0)], 14); const throat = v => v < -.25 ? SNOW : INK;
  H.tube([[.070, .240, .062, .070, throat], [.150, .300, .046, .052, throat], [.230, .318, .041, .045, INK], [.300, .318, .043, .047, INK], [.345, .325, .030, .032, INK]].map(([y, z, a, b, c], i) => ({ at: [0, y, z], r: [a, b], c, b: 2, w: [0, .4, .8, 1, 1][i] })), 10); H.tube([{ at: [0, .305, .318], r: [.040, .040], d: [0, -.1, 1], c: INK, b: 2 }, { at: [0, .303, .372], r: [.026, .028], d: [0, -.1, 1], c: INK, b: 2 }, { at: [0, .297, .420], r: [.011, .015], d: [0, -.1, 1], c: [.05, .055, .06], b: 2 }, { at: [0, .286, .505], r: [.003, .004], d: [0, -.1, 1], c: [.05, .055, .06], b: 2 }], 8); for (const s of [-1, 1]) H.tube([{ at: [s * .030, .315, .352], r: [.008, .008], d: [s, 0, .3], c: [4, 0, 0], b: 2 }, { at: [s * .037, .315, .354], r: [.004, .004], d: [s, 0, .3], c: [4, 0, 0], b: 2 }], 6); return H.geometry(4);
}
const f3 = v => `vec3(${v.map(x => x.toFixed(4)).join(', ')})`;
/** iP: where, and which way; iA: how far through a stride, moving, running, head down; iB: which way it looks, how big, antlers, how steep. BIRD: only the neck turns. */
const VS = dark => /* glsl */`in vec3 aB, aC; in vec4 iP, iA, iB; ${dark ? '' : 'out vec3 vW, vN, vC, vO; out float vK;'}
const vec3 PV[14] = vec3[14](${PIVOT.map(f3).join(', ')});
void rx(inout vec3 p, inout vec3 n, vec3 c, float a){ float s = sin(a), k = cos(a); p -= c; p = c + vec3(p.x, p.y * k - p.z * s, p.y * s + p.z * k); n = vec3(n.x, n.y * k - n.z * s, n.y * s + n.z * k); }
void ry(inout vec3 p, inout vec3 n, vec3 c, float a){ float s = sin(a), k = cos(a); p -= c; p = c + vec3(p.x * k + p.z * s, p.y, p.z * k - p.x * s); n = vec3(n.x * k + n.z * s, n.y, n.z * k - n.x * s); }
void main(){
  vec3 p = position, n = normal; int b = int(aB.x + .5); float w = aB.y;
#ifdef BIRD
  if (b == 2) ry(p, n, vec3(0, .1, .30), iB.x * w);
#else
  float ph = iA.x, mv = iA.y, run = iA.z, down = iA.w;
  if (b == 13 && iB.z < .5) p = PV[13];
  if (b >= 3 && b <= 10) { int l = (b - 3) % 4; bool hind = l > 1; float off = mix(l == 0 ? .25 : l == 1 ? .75 : l == 2 ? .0 : .5, l == 0 ? .52 : l == 1 ? .60 : l == 2 ? .02 : .10, run), c = 6.28318 * (ph + off), up = -sin(c) * mix(.38, hind ? .95 : .88, run) * mv + (hind ? -.10 : .12) * run * mv, lift = max(0.0, cos(c)) * mv;
    if (b > 6) rx(p, n, PV[b], hind ? -lift * mix(.45, .55, run) + run * mv * max(0.0, -cos(c)) * .25 : lift * mix(.85, 1.75, run)); else w = min(w, 1.0); rx(p, n, PV[l + 3], up * (b > 6 ? 1.0 : w)); }
  if (b == 1 || b == 2 || b >= 12) { float f = b == 1 ? w : 1.0, nod = run * mv * .10 * sin(6.28318 * ph + .6);
    if (b >= 12 && b == 12) rx(p, n, PV[12], run * -.7 + (1.0 - run) * .12 * sin(uTime * 2.3 + iP.x)); if (b != 1) rx(p, n, PV[2], -down * .42 + run * -.30); ry(p, n, PV[1], iB.x * f); rx(p, n, PV[1], (down * 1.92 + run * .42 + nod) * f); }
  if (b == 11) { rx(p, n, PV[11], run * 2.35 + .10 * sin(uTime * 5.0 + iP.z)); }
  { float r = run * mv; rx(p, n, vec3(0, .8, 0), r * .13 * sin(6.28318 * ph + 2.6)); p.y += r * (.05 + .20 * max(0.0, sin(6.28318 * ph + 4.1))) + (1.0 - run) * mv * .012 * sin(12.566 * ph); }
#endif
  ${dark ? '' : 'vO = position; vC = aC; vK = aB.z;'} rx(p, n, vec3(0), -iB.w); p *= iB.y; float s = sin(iP.w), k = cos(iP.w); p = vec3(p.x * k + p.z * s, p.y, p.z * k - p.x * s) + iP.xyz;
  ${dark ? '' : 'n = vec3(n.x * k + n.z * s, n.y, n.z * k - n.x * s); vW = p; vN = n;'} gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`;
const FS = /* glsl */`in vec3 vW, vN, vC, vO; in float vK; void main(){
  vec3 V = uCam - vW; float dist = length(V); V /= dist; vec3 N = normalize(vN), a = vC, e = vec3(0); float rough = .82;
#ifdef BIRD
  rough = .5; if (vK > .5 && vO.y > .06) { vec2 q = vec2(vO.x * 34.0, vO.z * 24.0); q.x += .5 * mod(floor(q.y), 2.0); vec2 f = abs(fract(q) - .5), w = fwidth(q); a = mix(a, vec3(.70), (1.0 - smoothstep(.22, .22 + max(w.x, .12), max(f.x, f.y))) * smoothstep(1.1, .4, max(w.x, w.y))); } if (vK < .5 && abs(vO.y - .185) < .016 && vO.z > .2) a = mix(vec3(.02), vec3(.72), step(.5, fract(atan(vO.x, vO.z - .31) * 4.0)));
  if (vC.r > 3.5) { a = vec3(.35, .02, .015); rough = .15; }
#else
  /* fur: short strokes that follow the body, a white patch behind */ float h = vnoise(vec2(vO.z * 34.0 + vO.y * 9.0, atan(vO.x, vO.y - .8) * 26.0)); a *= .80 + .42 * h * smoothstep(30.0, 6.0, dist) + .18 * smoothstep(6.0, 30.0, dist); a = mix(a, vec3(.62, .57, .50), smoothstep(-.565, -.610, vO.z) * step(.68, vO.y) * step(vC.r, 1.0)); a *= mix(.72, 1.0, smoothstep(.0, .5, vO.y));
  if (vC.r > 2.5) { /* an eye: dark by day, and it throws the light back at night */ a = vec3(.012); rough = .08; e = vec3(.62, .95, .50) * uNight * uEmi * 1.5 * smoothstep(70.0, 25.0, dist) * pow(saturate(dot(N, V)), 2.0); }
#endif
  Surf s = surf(a, N, rough); s.emi = e; s.ao = mix(.62, 1.0, smoothstep(.1, .9, vO.y * 1.1 + N.y * .3)); s.spec = .6; if (uWet > .01) wetten(s, vW, .35, 0.0); oCol = vec4(fogged(shade(s, vW, V, sunVis(vW, N)), vW), 1.0); }`;

export class Critters {
  constructor(engine) {
    this.e = engine; this.group = new THREE.Group(); this.shadow = new THREE.Group(); this.of = null; /* src/game/wild.js */ const make = (g, bird) => { const o = { defines: bird ? { BIRD: 1 } : {}, side: THREE.DoubleSide }, m = new THREE.Mesh(g, mat({ ...o, vs: VS(false), fs: FS })), d = mat({ ...o, light: false, vs: VS(true), fs: 'void main(){ oCol = vec4(1); }' }); d.colorWrite = false; const s = new THREE.Mesh(g, d); for (const q of [m, s]) { q.frustumCulled = false; q.matrixAutoUpdate = false; q.visible = false; } m.renderOrder = 5; this.group.add(m); this.shadow.add(s); return { g, m, s }; }; this.deer = make(deer(), false); this.loons = make(loon(), true);
    // fireflies: a grid of cells of 7 m that moves with the camera; each cell has the same ones every night
    const n = 13, per = 3, q = new THREE.InstancedBufferGeometry(), I = new Float32Array(n * n * per); for (let i = 0; i < I.length; i++) I[i] = i; q.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); q.setIndex([0, 1, 2, 2, 1, 3]); q.setAttribute('aI', new THREE.InstancedBufferAttribute(I, 1)); q.instanceCount = I.length; this.uGlow = { value: 0 };
    this.flies = new THREE.Mesh(q, mat({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { uHeight: engine.terrain.height, uControl: engine.terrain.control, uGlow: this.uGlow },
      vs: GLSL_HEIGHT + /* glsl */`in float aI; uniform sampler2D uControl; uniform float uGlow; out vec2 vU; out float vA; void main(){ const float S = 7.0, M = ${n}.0; float k = floor(aI / (M * M)), j = mod(aI, M * M); vec2 c = floor(uCam.xz / S) + vec2(mod(j, M), floor(j / M)) - floor(M * .5), h = hash22(c * 1.37 + k * 19.7 + 4.0), g = hash22(c * 2.11 - k * 7.3), w = (c + h) * S; vU = position.xy; vA = 0.0; gl_Position = vec4(2, 2, 2, 1);
        vec4 t = textureLod(uControl, landUV(w), 0.0); float edge = max(smoothstep(.05, .25, t.b) * mix(1.0, .5, smoothstep(.8, 1.0, t.b)), .8 * step(1500.0, w.x) * step(w.y, -1600.0) /* in Tall Pines on the open grass as well */) * smoothstep(.04, .14, t.g); if (landOut(w) > -20.0 || hash12(c + k * 3.7) > edge * (.42 + 1.0 * vnoise(w * .021 + 5.0))) return;
        float a = uTime * (.16 + .20 * g.x) + g.y * 40.0; vec3 p = vec3(w.x + sin(a * 1.3) * 1.5 + sin(a * 3.1) * .35, 0.0, w.y + cos(a) * 1.5 + cos(a * 2.7 + 1.0) * .35); p.y = max(hgt(p.xz), hgt(w)) + .45 + 1.5 * h.y * h.y + .35 * sin(a * 2.3 + h.x * 9.0);
        float d = distance(p, uCam), b = fract(uTime * (.20 + .16 * g.y) + g.x * 9.0), on = smoothstep(.0, .06, b) * smoothstep(.42, .12, b); vA = on * uGlow * smoothstep(S * M * .5, S * M * .36, d) * smoothstep(.6, 1.6, d); if (vA < .01) return; vec3 r = vec3(viewMatrix[0].x, viewMatrix[1].x, viewMatrix[2].x), u = vec3(viewMatrix[0].y, viewMatrix[1].y, viewMatrix[2].y); float s = .040 + .0052 * d; gl_Position = projectionMatrix * viewMatrix * vec4(p + (r * position.x + u * position.y) * s, 1.0); }`,
      fs: `in vec2 vU; in float vA; void main(){ float r = dot(vU, vU); if (r > 1.0 || vA < .01) discard; float c = smoothstep(.16, .0, r), g = (1.0 - r) * (1.0 - r); oCol = vec4((vec3(.62, 1.0, .16) * g * .9 + vec3(1.0, 1.0, .55) * c * 4.0) * vA * uEmi * 2.2, 0.0); }` })); this.flies.frustumCulled = false; this.flies.matrixAutoUpdate = false; this.flies.renderOrder = 66; this.flies.visible = false; this.group.add(this.flies);
  }
  _fill(o, L, put) { const n = min(L.length, o.g.attributes.iP.count), P = o.g.attributes.iP, A = o.g.attributes.iA, B = o.g.attributes.iB; for (let i = 0; i < n; i++) put(L[i], i * 4, P.array, A.array, B.array); o.g.instanceCount = n; o.n = n; if (n) for (const a of [P, A, B]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; } }
  update(ctx) {
    const W = this.of; if (!W) return; const V = this.e.views.slice(0, max(1, this.e.count || ctx.n || 1)).map(v => v.cam.position), z = U.uZoom.value, far = (260 * max(1, z)) ** 2, near = b => V.some(p => (p.x - b.x) ** 2 + (p.z - b.z) ** 2 < far);
    this._fill(this.deer, W.list.filter(near).slice(0, MOST), (b, k, P, A, B) => { P[k] = b.x; P[k + 1] = b.y; P[k + 2] = b.z; P[k + 3] = b.yaw; A[k] = b.ph; A[k + 1] = b.move; A[k + 2] = b.run; A[k + 3] = b.head; B[k] = b.gaze; B[k + 1] = b.size; B[k + 2] = b.buck; B[k + 3] = b.pitch; }); this._fill(this.loons, W.loons.filter(b => b.sink < .95 && near(b)), (b, k, P, A, B) => { P[k] = b.x; P[k + 1] = b.y; P[k + 2] = b.z; P[k + 3] = b.yaw; A.fill(0, k, k + 4); B[k] = b.turn; B[k + 1] = 1.15; B[k + 2] = 0; B[k + 3] = b.pitch; });
    for (const o of [this.deer, this.loons]) o.m.visible = o.s.visible = o.n > 0; const F = U.uFall.value; this.uGlow.value = smooth(.55, .95, U.uNight.value) * (1 - smooth(.02, .3, F.x + F.y)) * (1 - smooth(.1, .4, U.uSnowCover?.value || 0)); this.flies.visible = this.uGlow.value > .02 && this.e.qName !== 'low';
  }
}
export async function install(engine) { const c = new Critters(engine); engine.add(c); engine.wild = c; return c; }
