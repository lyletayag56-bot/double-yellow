// Draws what the wheels throw up (src/game/grit.js): dust, smoke and spray as soft clouds, everything else as small pieces. Each of them is written down once, when it
// comes off the wheel. From then on the graphics card works out where it is, so that thousands cost next to nothing. The light on them is worked out per corner and not
// per pixel: sun and shadows, sky, street lamps, headlights, the lights below a car and the red ones behind it.
import * as THREE from 'three';
import { mat, U, GLSL_LIGHT, Pass, target } from './shared.js';
import { Grit } from '../game/grit.js';

const STEP = 20, CELL = 128, PICS = 8;
/** The light library for a vertex shader: without the part that only a pixel can ask for, and without what VS_TUBE has declared already. */
const LIGHT = (s => { const a = s.indexOf('// Follow a mirror ray'), b = s.indexOf('float D_GGX'); return s.slice(0, a) + s.slice(b); })(GLSL_LIGHT).replace(/in vec2 vTube, vTT; in vec3 vTP;[^\n]*/, '').replace('uniform vec4 uTubeA, uTubeC, uTubeE, uTubeG', 'uniform vec4 uTubeA, uTubeC, uTubeG');
/* a0: where on the ground, when it came off   a1: how fast and which way, how long it lasts   a2: size, height above the ground, kind, a number of its own   a3: colour, how thick   a4: how the ground climbs to x and z, growth */
const HEAD = LIGHT + /* glsl */`in vec4 a0, a1, a2, a3, a4; uniform float uNow, uPx; uniform vec3 uV, uWind; uniform vec4 uTail[4]; uniform int uTailN; uniform float uCarTop[12]; vec3 vW;
#define GONE { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
float ground(vec2 m){ return a0.y + dot(a4.xy, m); }
vec3 red(vec3 p){ vec3 o = vec3(0); for (int i = 0; i < uTailN; i++) { vec3 d = p - uTail[i].xyz; o += vec3(1.0, .045, .022) * uTail[i].w / (.22 + dot(d, d)); } return o * uEmi; }
bool aboard(vec3 p){ for (int i = 0; i < uCarN; i++) { vec3 d = p - uCarBox[i].xyz; if (dot(d.xz, d.xz) > 36.0 || d.y < .28 || d.y > uCarTop[i]) continue; float c = uCarBox[i].w, s = uCarBoxB[i].x; vec2 l = abs(vec2(d.x * c - d.z * s, d.x * s + d.z * c)) - uCarBoxB[i].yz; if (max(l.x, l.y) < -.04) return true; } return false; }
`;
const CLOUD_VS = HEAD + /* glsl */`uniform vec4 uOwn; out vec2 vU; out vec4 vC, vS; flat out vec4 vK; flat out vec2 vL;
void main(){
  float t = uNow - a0.w; if (t < 0.0 || t >= a1.w) GONE
  float k = t / a1.w, r = a2.x, y = a2.y, al = a3.a, seed = a2.w; int kind = int(a2.z + .5); vec3 v = a1.xyz, c, X, Y; vec2 q = position.xy; vec3 R0 = vec3(viewMatrix[0].x, viewMatrix[1].x, viewMatrix[2].x), U0 = vec3(viewMatrix[0].y, viewMatrix[1].y, viewMatrix[2].y); vL = vec2(0);
  if (kind < 2) { // a cloud: the air stops it, then carries it off
    float d = kind == 0 ? 2.3 : 3.0, s = (1.0 - exp(-d * t)) / d; vec2 m = v.xz * s + uWind.xy * uWind.z * 1.1 * (t - s); r += a4.z * sqrt(k); y = max(y + v.y * s + (kind == 0 ? .10 : -.16) * t, r * .30); c = vec3(a0.x + m.x, ground(m) + y, a0.z + m.y);
    float D = distance(c, uCam); al *= min(1.0, t * 22.0 + .25) * pow(1.0 - k, 1.35) * smoothstep(r * .35 + .15, r * .9 + 1.1, D) * smoothstep(1.25, .5, r / D); if (al < .002 || aboard(c)) GONE
    float a = seed * 6.2832 + (seed - .5) * 2.4 * k, sn = sin(a), cs = cos(a); X = (R0 * cs + U0 * sn) * r; Y = (U0 * cs - R0 * sn) * r; vec2 l = vec2(dot(uSunDir, R0), dot(uSunDir, U0)); vL = vec2(l.x * cs + l.y * sn, l.y * cs - l.x * sn); vK = vec4(0.0, k, floor(fract(seed * 7.3) * 4.0), r);
  } else { // a drop or a grain: it flies, and is gone where it comes down
    float d = kind == 2 ? .9 : 1.7, e = exp(-d * t), s = (1.0 - e) / d; vec2 m = v.xz * s; y += (v.y + 9.8 / d) * s - 9.8 / d * t; if (y < 0.0) GONE
    c = vec3(a0.x + m.x, ground(m) + y, a0.z + m.y); vec3 to = uCam - c, w = vec3(v.x * e, (v.y + 9.8 / d) * e - 9.8 / d, v.z * e) - uV * .8; float D = length(to), L = length(w), wide = max(r, D * uPx * .75); if (D < .5 || D > 70.0 || aboard(c)) GONE
    Y = w / max(L, .01); X = normalize(cross(Y, to)) * wide; Y *= clamp(L * .0075, wide, .24); al *= r / wide * smoothstep(1.0, .7, k) * smoothstep(.8, 2.4, D); vK = vec4(float(kind), 0.0, 0.0, r);
  }
  vW = c; tubeAt(vW); vec3 N = vec3(0, 1, 0), V = normalize(uCam - c); float vis = cascades(c, N) * terrainShade(c) * cloudShade(c), fw = saturate(-dot(V, uSunDir));
  vec3 L = ambient(N) / PI * 1.05 + uSunCol * vis * (max(uSunDir.y, .14) * .20 + .050 * pow(fw, 5.0)) + lamps(surf(vec3(.85), normalize(V + N * .4), .95), c, V) * .5 + red(c) * .55; if (uNeonN > 0) L += neon(surf(vec3(.9), N, .9), c) * .8; if (kind == 2) L = L * 1.25 + ambient(V) / PI * .35;
  vec3 B = fogged(vec3(0), c), A = fogged(vec3(1), c) - B; vC = vec4(a3.rgb * L * A + B, al); vU = position.xy; vec3 p = c + X * q.x + Y * q.y; vS = uSSRp.x > .5 ? uSSRm * vec4(p, 1.0) : vec4(0); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const CLOUD_FS = /* glsl */`in vec2 vU; in vec4 vC, vS; flat in vec4 vK; flat in vec2 vL; uniform sampler2D uPuff, uSSR; uniform vec4 uSSRp; void main(){
  if (vK.x > 1.5) { float a = (1.0 - vU.x * vU.x) * smoothstep(1.0, .35, abs(vU.y)) * vC.a; oCol = vec4(vC.rgb * a, a * (vK.x > 2.5 ? 1.0 : .55)); return; }
  vec2 u = (vU * .485 + .5 + vec2(mod(vK.z, 2.0), floor(vK.z * .5))) * .5; vec4 t = texture(uPuff, u); float a = smoothstep(vK.y * .42, vK.y * .42 + .62, t.r) * vC.a; if (a < .0015) discard;
  /* where it touches something it thins out: the last picture knows how far away everything was */ if (uSSRp.x > .5 && vS.w > .3) { vec2 s = vS.xy / vS.w * .5 + .5; if (s.x > 0.0 && s.x < 1.0 && s.y > 0.0 && s.y < 1.0) { float g = texelFetch(uSSR, ivec2(s * vec2(textureSize(uSSR, 0))), 0).a - vS.w; if (g > -.4) a *= smoothstep(-.02, min(.55, vK.w * .75), g); } }
  oCol = vec4(vC.rgb * (1.0 + .55 * dot(t.gb * 2.0 - 1.0, vL)) * a, a); }`;
const PIECE_VS = HEAD + /* glsl */`out vec2 vU; flat out vec4 vC, vK; flat out vec3 vA, vS, vL, vB;
/* a stone flies, hops a few times and rolls out */ vec3 hop(vec3 v, float y, float e, float t){ vec2 m = vec2(0), u = v.xz; float w = v.y; for (int i = 0; i < 4; i++) { float f = (w + sqrt(max(w * w + 19.6 * y, 0.0))) / 9.8; if (t < f) return vec3(m.x + u.x * t, y + w * t - 4.9 * t * t, m.y + u.y * t); m += u * f; t -= f; w = (9.8 * f - w) * e; y = 0.0; u *= .6; if (w < .3) break; } float s = (1.0 - exp(-5.0 * t)) / 5.0; return vec3(m.x + u.x * s, 0.0, m.y + u.y * s); }
void main(){
  float t = uNow - a0.w; if (t < 0.0 || t >= a1.w) GONE
  float k = t / a1.w, r = a2.x * smoothstep(1.0, .84, k), y, seed = a2.w; int kind = int(a2.z + .5); bool thin = kind > 3; vec3 m, c, X, Y, N; vec2 q = position.xy; vec3 R0 = vec3(viewMatrix[0].x, viewMatrix[1].x, viewMatrix[2].x), U0 = vec3(viewMatrix[0].y, viewMatrix[1].y, viewMatrix[2].y);
  if (!thin) { m = hop(a1.xyz, a2.y, kind == 0 ? .42 : kind == 3 ? .5 : .16, t); y = m.y + r * .5; }
  else { bool leaf = kind < 8; float d = leaf ? 2.5 : 3.3, sink = kind == 9 ? .75 : leaf ? 1.15 : 2.1, s = (1.0 - exp(-d * t)) / d; y = a2.y + a1.y * s * 1.35 - sink * (t - s); float fly = smoothstep(.0, .30, y); vec2 sw = vec2(sin(t * 3.3 + seed * 41.0), cos(t * 2.7 + seed * 73.0)) * (leaf ? .17 : .05) * fly * min(1.0, t * 2.0); m = vec3(a1.x * s, 0, a1.z * s); m.xz += uWind.xy * uWind.z * .8 * (t - s) * fly + sw; y = max(y, .006 + seed * .006);
    float a = seed * 50.0 + (leaf ? 5.5 : 11.0) * t * (.6 + .8 * fract(seed * 9.1)) * fly, b = seed * 90.0; vec3 ax = normalize(vec3(cos(b), .35, sin(b))), e = normalize(cross(ax, vec3(.3, 1, .1))), h = cross(ax, e); vec3 x1 = ax, y1 = e * cos(a) + h * sin(a), x0 = normalize(vec3(cos(b), a4.x * cos(b) + a4.y * sin(b), sin(b))), y0 = normalize(vec3(-sin(b), -a4.x * sin(b) + a4.y * cos(b), cos(b))); X = normalize(mix(x0, x1, fly)); Y = normalize(mix(y0, y1, fly)); }
  c = vec3(a0.x + m.x, ground(m.xz) + y, a0.z + m.z); vec3 to = uCam - c; float D = length(to), px = D * uPx; r *= smoothstep(.5, 1.5, D); /* nothing flies into the eye */ if (D < .5 || D > 90.0 || r < px * .22 || aboard(c)) GONE
  float s = thin ? 1.0 : max(1.0, px * .8 / r), cover = min(1.0, r / (px * .55)); if (!thin) { X = R0 * r * s; Y = U0 * r * s; N = vec3(0, 1, 0); } else { N = normalize(cross(Y, X)); if (dot(N, to) < 0.0) N = -N; X *= kind == 8 ? max(r * .30, px * .5) : kind > 9 ? max(r * (kind == 10 ? .085 : .18), px * .6) : r; Y *= r; }
  vW = c; tubeAt(vW); vec3 V = to / D; float vis = cascades(c, vec3(0, 1, 0)) * terrainShade(c) * cloudShade(c); vec3 E = thin ? N : normalize(V + vec3(0, .8, 0)), A = ambient(E) / PI + lamps(surf(vec3(1), E, .95), c, V) + red(c) * .6, S = uSunCol * vis / PI; if (uNeonN > 0) A += neon(surf(vec3(1), vec3(0, 1, 0), .95), c); if (thin) { float l = dot(N, uSunDir); S *= max(l, 0.0) + max(-l, 0.0) * .55 + .10; }
  vec3 B = fogged(vec3(0), c), F = fogged(vec3(1), c) - B; vA = A * F; vS = S * F; vB = B; vL = vec3(dot(uSunDir, R0), dot(uSunDir, U0), dot(uSunDir, normalize(cross(R0, U0)))); vC = vec4(a3.rgb, cover); vK = vec4(float(kind), seed, 0.0, 0.0); vU = q; gl_Position = projectionMatrix * viewMatrix * vec4(c + X * q.x + Y * q.y, 1.0);
}`;
const PIECE_FS = /* glsl */`in vec2 vU; flat in vec4 vC, vK; flat in vec3 vA, vS, vL, vB; uniform sampler2D uPics; void main(){
  if (vK.x > 3.5) { vec4 t = texture(uPics, vec2((vK.x - 4.0 + vU.x * .48 + .5) / ${PICS}.0, .5 - vU.y * .48)); float a = saturate((t.a - .42) / max(fwidth(t.a), .06) + .5) * vC.a; if (a < .04) discard; oCol = vec4(vC.rgb * (.35 + .85 * t.r / max(t.a, .05)) * (vA + vS) + vB, a); return; }
  float g = atan(vU.y, vU.x), d = length(vU) * (1.0 + .16 * sin(g * 3.0 + vK.y * 40.0) + .09 * sin(g * 5.0 + vK.y * 90.0)), a = saturate((1.0 - d) / max(fwidth(d), .05)) * vC.a; if (a < .04) discard; vec3 n = vec3(vU, sqrt(max(0.0, 1.0 - min(d * d, 1.0)))); n = normalize(mix(n, normalize(floor(n * 2.2 + vK.y * 3.0) + .5 - vK.y * 3.0), vK.x < .5 ? .6 : .2));
  float l = dot(n, vL); oCol = vec4(vC.rgb * (vA * (.85 + .25 * n.y) + vS * (vK.x > 1.5 && vK.x < 2.5 ? .35 + .5 * max(l, -.4) : .30 + .70 * max(l, -.25))) + vB, a); /* dust and ground around them throw light into their shade */ }`;

/** Four puffs side by side. r: how thick, g and b: which way its surface leans there. */
function puffs(r) {
  const t = target(512, 512, { type: THREE.UnsignedByteType, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true }); t.texture.generateMipmaps = true;
  new Pass(/* glsl */`float thick(vec2 u, float s){ float d = length(u); vec2 w = vec2(fbm2(u * 1.7 + s * 7.1), fbm2(u * 1.7 + s * 13.7 + 5.0)) - .47; float n = fbm2(u * 2.6 + w * 2.6 + s * 3.3); return smoothstep(1.0, .10, d + (n - .47) * 1.15) * smoothstep(1.0, .70, d); }
    void main(){ vec2 c = floor(vUv * 2.0), u = (fract(vUv * 2.0) - .5) / .485; float s = c.x + c.y * 2.0 + 1.0, a = thick(u, s), e = .05; vec2 g = vec2(a - thick(u + vec2(e, 0), s), a - thick(u + vec2(0, e), s)) / e * .55; g /= max(1.0, length(g)); oCol = vec4(a, g * .5 + .5, 1); }`).render(r, t); r.setRenderTarget(null); return t.texture;
}
/** Leaves and the like, drawn side by side in shades of grey: their colour comes with each of them. */
function pictures() {
  const c = document.createElement('canvas'); c.width = CELL * PICS; c.height = CELL; const g = c.getContext('2d'), cell = (i, f) => { g.save(); g.translate((i + .5) * CELL, CELL / 2); g.scale(CELL * .47, -CELL * .47); g.beginPath(); g.fillStyle = '#c4c4c4'; g.strokeStyle = '#8c8c8c'; g.lineCap = g.lineJoin = 'round'; g.lineWidth = .035; f(); g.restore(); };
  const shape = (P, both = true) => { g.beginPath(); P.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); if (both) for (const [x, y] of [...P].reverse()) g.lineTo(-x, y); g.closePath(); g.fill(); }, veins = L => { g.beginPath(); for (const [a, b, d, e] of L) { g.moveTo(a, b); g.lineTo(d, e); g.moveTo(-a, b); g.lineTo(-d, e); } g.stroke(); }, side = (w, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const y = 1 - 2 * i / n; return [Math.max(0, w(y)), y]; });
  cell(0, () => { shape([[0, .98], [.10, .66], [.25, .73], [.20, .38], [.50, .62], [.55, .45], [.93, .46], [.70, .20], [.86, .04], [.42, -.12], [.50, -.36], [.06, -.30], [.035, -.98]]); veins([[0, -.3, 0, .8], [0, -.28, .62, .36], [0, -.28, .55, -.02]]); });
  cell(1, () => { shape(side(y => (y < -.72 ? .03 : .44 * Math.sqrt(Math.max(0, 1 - ((y + .05) / .98) ** 2)) * (1 + .30 * Math.cos(y * 12.5))))); veins([[0, -.9, 0, .85], [0, -.35, .30, -.12], [0, .1, .32, .34], [0, .45, .22, .66]]); });
  cell(2, () => { shape(side(y => (y < -.66 ? .03 : .56 * Math.sin(Math.PI * clamp01((y + .68) / 1.68) ** .72) + .035 * Math.sin(y * 40)), 60)); veins([[0, -.95, 0, .9], [0, -.4, .36, -.08], [0, -.1, .38, .22], [0, .2, .26, .5]]); });
  cell(3, () => { shape(side(y => .36 * Math.cos(Math.PI / 2 * clamp01(Math.abs(y + .05))) ** .8)); veins([[0, -.95, 0, .9]]); });
  cell(4, () => { g.strokeStyle = '#c4c4c4'; g.lineWidth = .30; g.beginPath(); g.moveTo(0, -.85); g.lineTo(-.55, .85); g.moveTo(0, -.85); g.lineTo(.55, .80); g.stroke(); });
  cell(5, () => { shape([[0, .72], [.20, .92], [.52, .74], [.62, .30], [.44, -.28], [.10, -.86]]); g.globalAlpha = .35; veins([[0, -.7, .25, .5], [0, -.7, 0, .5]]); });
  cell(6, () => { g.fillRect(-.62, -.97, 1.24, 1.94); g.fillStyle = '#8f8f8f'; g.fillRect(-.62, .18, 1.24, .10); });
  cell(7, () => { shape([[.05, .98], [.50, .30], [.72, -.95]]); g.fillStyle = '#9c9c9c'; g.fillRect(-.07, -.95, .14, 1.7); });
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.premultiplyAlpha = true; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; return t;
}
const clamp01 = v => Math.min(1, Math.max(0, v));

/** So many of one sort at a time. The oldest makes room for the next. */
class Pool {
  constructor(n, material, order) {
    this.n = n; this.k = 0; this.used = 0; this.fresh = 0; this.until = -1; const A = this.A = new Float32Array(n * STEP), B = this.B = new THREE.InstancedInterleavedBuffer(A, STEP, 1); B.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < n; i++) A[i * STEP + 3] = -1e6;
    const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 1, 3, 2]); for (let i = 0; i < 5; i++) g.setAttribute('a' + i, new THREE.InterleavedBufferAttribute(B, 4, i * 4)); g.instanceCount = 0; const o = this.o = new THREE.Mesh(g, material); o.frustumCulled = false; o.renderOrder = order; o.visible = false; o.matrixAutoUpdate = false;
  }
  put(kind, x, y, z, over, vx, vy, vz, life, size, grow, r, g, b, a, sx, sz, born) { const A = this.A, i = this.k * STEP; A[i] = x; A[i + 1] = y; A[i + 2] = z; A[i + 3] = born; A[i + 4] = vx; A[i + 5] = vy; A[i + 6] = vz; A[i + 7] = life; A[i + 8] = size; A[i + 9] = over; A[i + 10] = kind; A[i + 11] = Math.random(); A[i + 12] = r; A[i + 13] = g; A[i + 14] = b; A[i + 15] = a; A[i + 16] = sx; A[i + 17] = sz; A[i + 18] = grow; A[i + 19] = 0; this.k++; if (this.k > this.used) this.used = this.k; if (this.k >= this.n) this.k = 0; this.fresh++; if (born + life > this.until) this.until = born + life; }
  flush(now) {
    const on = now < this.until; this.o.visible = on; if (!on) { this.k = this.used = this.fresh = 0; this.g.instanceCount = 0; return; } this.g.instanceCount = this.used; if (!this.fresh) return; const B = this.B, n = this.n; B.clearUpdateRanges(); if (this.fresh < n) { const a = this.k - this.fresh; if (a >= 0) B.addUpdateRange(a * STEP, this.fresh * STEP); else { B.addUpdateRange(0, this.k * STEP); B.addUpdateRange((n + a) * STEP, -a * STEP); } } B.needsUpdate = true; this.fresh = 0;
  }
  /** How many are still about. */
  alive(now) { let c = 0; const A = this.A; for (let i = 0, e = this.used * STEP; i < e; i += STEP) if (now < A[i + 3] + A[i + 7]) c++; return c; }
}

/** How many clouds and pieces there may be, and how freely they are given out, by the level of the graphics. */
const MANY = { Low: [520, 800, .5], Medium: [1100, 1900, .8], High: [1900, 3600, 1], Ultra: [2600, 5600, 1.25] };
export class Thrown {
  /** uV: how fast the one who looks is moving (src/render/fx.js). */
  constructor(engine, world, uV) {
    const [a, b, k] = MANY[engine.q.name] || MANY.High; this.e = engine; this.now = 0; this.tick = 0; const un = this.un = { uNow: { value: 0 }, uPx: { value: .001 }, uV, uTail: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uTailN: { value: 0 }, uPuff: { value: puffs(engine.r) }, uPics: { value: pictures() } };
    this.soft = new Pool(a, mat({ light: false, tube: true, uniforms: un, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, vs: CLOUD_VS, fs: CLOUD_FS }), 74); this.hard = new Pool(b, mat({ light: false, tube: true, uniforms: un, side: THREE.DoubleSide, transparent: true, depthWrite: false /* or the dust of the next picture would have holes in their shape */, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, /* what has no alpha in the picture is left out of the motion blur */ vs: PIECE_VS, fs: PIECE_FS }), 76 /* after the clouds, so that they can be seen in them */);
    this.group = new THREE.Group(); this.group.add(this.hard.o, this.soft.o); this.rules = new Grit(world, this); this.rules.power = k;
  }
  add(hard, kind, x, y, z, over, vx, vy, vz, life, size, grow, r, g, b, a, sx, sz, ago) { (hard ? this.hard : this.soft).put(kind, x, y, z, over, vx, vy, vz, life, size, grow, r, g, b, a, sx, sz, this.now - ago); }
  clear() { for (const P of [this.soft, this.hard]) P.until = -1; }
  update({ dt }) {
    this.now += dt; if (this.now > 3000) { /* so that a moment stays a moment */ for (const P of [this.soft, this.hard]) { for (let i = 3; i < P.A.length; i += STEP) P.A[i] -= 3000; P.until -= 3000; P.fresh = P.n; } this.now -= 3000; } this.un.uNow.value = this.now; for (const P of [this.soft, this.hard]) P.flush(this.now);
    if (++this.tick % 8 === 0) this.rules.full = Math.max(this.soft.alive(this.now) / this.soft.n, this.hard.alive(this.now) / this.hard.n);
  }
  /** px: how wide a pixel is one metre away. */
  view(px, eye) {
    this.un.uPx.value = px; const T = this.un.uTail.value, N = Math.max(U.uNight.value, this.e.cars?.murk || 0); let n = 0; if (this.soft.o.visible || this.hard.o.visible) for (const v of this.e.cars?.list || []) {
      if (n > 3 || !v.shown || v.root.position.distanceToSquared(eye) > 4900) continue; const k = (v.state.brake * .7 + .30 * Math.max(N, v.dug ? .5 : 0) * Math.max(v.state.head, 0)) * .55; if (k < .02) continue; let m = v.tail; if (!m) { const L = v.spec.taillights || []; if (!L.length) continue; m = v.tail = [0, 1, 2].map(i => L.reduce((s, p) => s + p[i], 0) / L.length); m[2] -= .25; } const q = this._q ||= new THREE.Vector3(); q.fromArray(m).applyMatrix4(v.root.matrixWorld); T[n++].set(q.x, q.y, q.z, k);
    } this.un.uTailN.value = n;
  }
}
