// The two caves the tunnels run through: rock, water, dripstone, and the lamps hidden in it. Laid out like the tunnels themselves:
// u metres to the left of the road, h above it, s along it.
import * as THREE from 'three';
import { U, mat } from './shared.js';
import { K, lin } from './tubes.js';
import { clamp, lerp, smooth, hypot2, hash2, rng } from '../core/math.js';

// ---- noise in three dimensions
const h3 = (x, y, z) => hash2(x, y, z), S3 = t => t * t * (3 - 2 * t);
export function noise3(x, y, z) { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), a = S3(x - i), b = S3(y - j), c = S3(z - k), e = (p, q) => lerp(h3(i, j + p, k + q), h3(i + 1, j + p, k + q), a); return lerp(lerp(e(0, 0), e(1, 0), b), lerp(e(0, 1), e(1, 1), b), c); }
export const fbm3 = (x, y, z, n = 4) => { let s = 0, a = .5; for (let i = 0; i < n; i++) { s += (noise3(x, y, z) - .5) * a; x = x * 2.03 + 11.7; y = y * 2.03 + 3.1; z = z * 2.03 + 7.9; a *= .5; } return s; };

/** How the two of them look. rock: colour; lights: hidden lamps [u, h, s, warm or cool, how strong]; pillars: [u, s, radius]; drip: how much hangs from the roof; isles: rocks in the water [u, s, radius, height]. u is counted towards the water here. */
const LOOK = {
  orrin: { rock: lin(0x77716a), type: 0, drip: 150, seed: 5, lights: [[32, .3, 843, 1, 1.0], [46.5, .3, 901, 0, 1.3], [27, .3, 963, 1, .9], [60, .3, 873, 0, 1.0], [56, .3, 930, 1, .8], [21, .5, 820, 0, .7], [24, .2, 878, 0, .5], [40, .3, 950, 0, .6], [21.5, .1, 873, 1, .30], [23.5, .1, 915, 1, .42], [21, .1, 948, 1, .25]], pillars: [[36, 842, 1.5], [51, 899, 2.3], [31, 966, 1.7], [64, 871, 1.6]], isles: [[24, 868, 1.7, 1.0], [27, 921, 2.4, 1.5], [43, 884, 3.0, 2.0], [40, 940, 2.2, 1.7], [19.5, 833, 1.6, 1.4], [22, 951, 1.5, .9], [55, 916, 3.2, 2.4], [34, 903, 1.2, .8], [47, 858, 1.8, 1.1]] },
  mine: { rock: lin(0x8a6a50), type: 1, drip: 26, seed: 9, lights: [[27, 0, 398, 1, .9], [33, -1, 428, 0, .8]], pillars: [], isles: [[21, 396, 1.5, .9], [26, 432, 2.2, 1.5], [31, 407, 1.8, 1.2]], shaft: [24, 415, 3.4] }
};

/** The shape of a cave. open: the side with the water; r(f, s): how far the rock is from a point above the road, f from 0 (the wall beside the road) over the top to PI (across the water). */
export class Cave {
  constructor(world, T) {
    this.w = world; this.T = T; const H = this.H = T.hall, B = T.B, L = this.L = LOOK[T.id]; this.o = H.open; this.h0 = 1.6; const W = B.wall, near = W + 2.6, a = (H.far + near) / 2, uc = (H.far - near) / 2, b = H.high - this.h0;
    this.bore = f => { const c = Math.cos(f), s = Math.sin(f), ry = B.top - B.side, k = this.h0 - B.side; if (Math.abs(c) > 1e-6) { const t = W / Math.abs(c); if (this.h0 + s * t <= B.side) return t; } const A = (c / W) ** 2 + (s / ry) ** 2, D = 2 * s * k / (ry * ry), E = (k / ry) ** 2 - 1; return (-D + Math.sqrt(D * D - 4 * A * E)) / (2 * A); };
    this.ell = (f, e) => { if (e < .02) return 0; const c = -Math.cos(f), s = Math.sin(f), A = a * e, Q = b * e, C = uc * e, p = (c / A) ** 2 + (s / Q) ** 2, q = -2 * c * C / (A * A), r = (C / A) ** 2 - 1; return (-q + Math.sqrt(Math.max(0, q * q - 4 * p * r))) / (2 * p); }; /* c points to the water */
    this.env = s => { const t = clamp((s - H.s0) / (H.s1 - H.s0), 0, 1) * 2 - 1; return Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(t), 2.6))); };
  }
  r(f, s) {
    const e = this.env(s), b = this.bore(f), l = this.ell(f, e), p = 6; let r = Math.pow(Math.pow(b, p) + Math.pow(l, p), 1 / p); const w = smooth(.2, 4, r - b) * smooth(0, .25, e), x = -Math.cos(f) * r, y = Math.sin(f) * r, z = s, q = this.L.seed;
    r += w * (fbm3(x * .075 + q, y * .09, z * .075, 4) * lerp(5, 13, smooth(10, 50, r)) + Math.abs(fbm3(x * .21, y * .16 + q, z * .21, 3)) * 2.6 - .4); return Math.max(r, b + .06 + .5 * w);
  }
  /** Where the lamps hidden in the cave throw their light: [warm, cool]. */
  glow(u, h, s, n) { const o = [0, 0]; for (const [lu, lh, ls, k, i] of this.L.lights) { const x = lu * this.o - u, y = lh - h, z = ls - s, d2 = x * x + y * y + z * z + 1.2, d = Math.sqrt(d2), c = n ? Math.max(0, (x * n[0] + y * n[1] + z * n[2]) / d) : .5; o[k] += i * c * 30 / (d2 + 6) * smooth(46, 12, d); } return o; }
  /** Height of the water there, seen from the road. */
  water(s) { return this.H.water - this.T.r.point(s, 0, this._p ||= {}).y; }

  /** The rock itself, and everything grown from it. */
  build(G) {
    const { T, H, L, o } = this, I = Math.round((H.s1 - H.s0) / 2.6), J = 60, F = Array.from({ length: J + 1 }, (_, j) => { const t = j / J; return Math.PI * (t + .16 * Math.sin(t * Math.PI * 2) / (2 * Math.PI)); }), P = [], R = this.rnd = rng(L.seed * 77 + 1), m = [.72, 0, K.ROCK, L.type];
    for (let i = 0; i <= I; i++) { const s = lerp(H.s0, H.s1, i / I), row = [[-o * T.B.wall, -.1, s]], lo = this.water(s); for (const f of F) { const r = this.r(f, s); row.push([-o * Math.cos(f) * r, this.h0 + Math.sin(f) * r, s]); } const e = row.at(-1); row.push([e[0] + o * .3, lerp(e[1], lo, .6), s], [e[0] - o * .6, lo - 1.4, s]); if (hypot2(row[1][0] - row[0][0], 0) < .1) row[1][0] = row[0][0]; P.push(row); }
    this.P = P; const col = (p, n) => { const c = .74 + .9 * (noise3(p[0] * .13, p[1] * .2 + 9, p[2] * .13) - .5) + .5 * (noise3(p[0] * .5, p[1] * .6, p[2] * .5) - .5); return L.rock.map((v, i) => v * c * (i === 0 ? 1 + .22 * (noise3(p[0] * .06, 3, p[2] * .06) - .5) : 1)); };
    this.col = col; this.m = m; G.grid(P, col, m, { uv: (p, n) => this.glow(p[0], p[1], p[2], n), flip: o > 0 }); this._map();
    // dripstone: long ones over the water, short ones nearer the road, none right above it
    for (let k = 0, made = 0; k < L.drip * 6 && made < L.drip; k++) { const s = lerp(H.s0 + 8, H.s1 - 8, R()), v = lerp(-9, H.far - 4, Math.pow(R(), .8)), u = v * o, t = this.top(u, s); if (!t) continue; const over = 1 - smooth(8, 15, v), room = t - (v < 13 ? 8.6 : this.water(s) + 1.2), q = noise3(u * .11, 5, s * .11); if (q < .45 || room < 1) continue; const l = Math.min(room, (.7 + 7.5 * Math.pow(R(), 3) + (q - .45) * 6) * lerp(1, .5, over)); this.drip(G, u, s, t + 2.6, t - l, .10 + l * lerp(.055, .10, R()), .03, 7); made++; }
    for (const [v, s, r] of L.pillars) { const u = v * o, t = this.top(u, s) || H.high * .6; this.drip(G, u, s, t + 5, this.water(s) - 1.6, r, r * 1.15, 14, true); }
    for (const [v, s, r, h] of L.isles) { const u = v * o, y = this.water(s); this.isle(G, u, s, y - .8, h + .8, r); if (R() < .7) this.drip(G, u + r * .2, s, y + h - .25, y + h + .5 + R() * 1.6, .26, .05, 7); }
  }
  /** A stone that hangs, stands or joins roof and floor, from (h0, r0) to (h1, r1). */
  drip(G, u, s, h0, h1, r0, r1, n, waist) { const J = waist ? 26 : 7, q = u * 1.7 + s; const P = []; for (let j = 0; j <= J; j++) { const t = j / J, h = lerp(h0, h1, t), row = []; for (let i = 0; i < n; i++) { const g = i / n * Math.PI * 2, x = Math.sin(g), z = Math.cos(g), b = waist ? r0 * (.60 + 1.1 * Math.exp((h1 + 1.2 - h) / 1.7) + 2.2 * Math.exp((h - h0 + 4.6) / 1.8)) : lerp(r0, r1, Math.pow(t, .62)) * (h1 < h0 ? 1 + 1.5 * Math.max(0, 1 - (h0 - h) / 3.6) ** 2 : 1), r = b * (1 + .75 * fbm3(x * .9 + q, h * (waist ? .33 : .8), z * .9, 3) + .20 * Math.sin(g * (waist ? 7 : 3) + q + h * .3) * (waist ? 1 : .6)); row.push([u + x * r + (waist ? 1.5 * fbm3(q, h * .12, 1, 2) : 0), h, s + z * r]); } P.push(row); } G.grid(P, this.col, this.m, { uv: (p, k) => this.glow(p[0], p[1], p[2], k), wrap: true, flip: h1 > h0 }); }
  isle(G, u, s, y, h, r) { const P = []; for (let j = 0; j <= 7; j++) { const t = j / 7, row = []; for (let i = 0; i < 13; i++) { const g = i / 13 * Math.PI * 2, x = Math.sin(g), z = Math.cos(g), k = r * Math.sqrt(1 - Math.pow(t, 2.4)) * (1 + 1.1 * fbm3(x + u, t * 1.4, z + s, 3)); row.push([u + x * k, y + h * t * (1 + .5 * fbm3(x * 1.4 + s, 2, z * 1.4, 2)), s + z * k * 1.25]); } P.push(row); } G.grid(P, this.col, this.m, { uv: (p, k) => this.glow(p[0], p[1], p[2], k), wrap: true, flip: true }); }

  /** The roof as a map, for whatever mirrors it: height above the road, warm light, cool light. */
  _map() {
    const { H, P, o } = this, N = 128, M = 96, D = new Float32Array(N * M * 4), v0 = -14, v1 = H.far + 12; this.box = [v0, v1, H.s0, H.s1]; for (let j = 0; j < M; j++) { const row = P[Math.round(j / (M - 1) * (P.length - 1))], s = lerp(H.s0, H.s1, j / (M - 1)); let k = 1; for (let i = 0; i < N; i++) { const v = lerp(v0, v1, i / (N - 1)); let h = this.h0; for (let q = 1; q < row.length - 3; q++) { const a = row[q][0] * o, b = row[q + 1][0] * o; if ((a <= v) !== (b <= v)) h = Math.max(h, lerp(row[q][1], row[q + 1][1], (v - a) / (b - a || 1))); } const g = this.glow(v * o, h, s, [0, -1, 0]), z = (j * N + i) * 4; D[z] = h; D[z + 1] = g[0]; D[z + 2] = g[1]; } }
    this.D = D; this.N = N; this.M = M;
  }
  /** Height of the roof above a place, 0 outside. */
  top(u, s) { const [a, b, c, d] = this.box, x = Math.round((u * this.o - a) / (b - a) * (this.N - 1)), y = Math.round((s - c) / (d - c) * (this.M - 1)); if (x < 0 || y < 0 || x >= this.N || y >= this.M) return 0; const h = this.D[(y * this.N + x) * 4]; return h > this.h0 + .5 ? h : 0; }
  texture() { const t = new THREE.DataTexture(this.D, this.N, this.M, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; }
}

/** Points of light on the roof of the cavern. The rock and its image in the lake both read this, so the two always match. q: metres to the left and along, px: how large a pixel is there. */
export const GLSL_WORMS = /* glsl */`
float wormLayer(vec2 q, vec2 gx, vec2 gy, float cell, float r0, float seed, float dens){
  vec2 g = q / cell, i = floor(g); float h = hash12(i + seed), px = max(length(gx), length(gy)), mn = min(length(gx), length(gy)), avg = dens * 3.14159 * r0 * r0 / (cell * cell) * 1.0; float fade = smoothstep(.22, .50, px / cell); if (h > dens) return avg * fade;
  vec2 c = (i + .5 + (vec2(hash12(i + seed + 3.7), hash12(i + seed + 9.1)) - .5) * .62) * cell, d = q - c; float det = gx.x * gy.y - gx.y * gy.x; vec2 sp = abs(det) > 1e-9 ? vec2(d.x * gy.y - d.y * gy.x, d.y * gx.x - d.x * gx.y) / det : d / max(px, 1e-4); /* pixels */
  float R = max(1.05, r0 / max(px, 1e-4)), k = hash12(i + seed + 21.3), a = smoothstep(R, R * .25, length(sp)) * min(1.0, pow(r0 / (max(px, 1e-4) * 1.05), 1.1)) * (.35 + 1.5 * k * k) * (.86 + .14 * sin(uTime * (.4 + k) + k * 40.0));
  return mix(a, avg, fade);
}
vec3 worms(vec2 q, vec2 gx, vec2 gy){
  float c = smoothstep(.36, .74, vnoise(q * .085 + 3.0) * .62 + vnoise(q * .27 + 9.0) * .38), l = wormLayer(q, gx, gy, .62, .034, 1.0, .62 * c + .05) * 1.0 + wormLayer(q + 7.3, gx, gy, .27, .015, 5.0, .62 * c * c) * .8 + wormLayer(q + 3.1, gx, gy, 1.7, .050, 11.0, .40) * 1.6; return mix(vec3(.05, .62, 1.0), vec3(.22, 1.0, .86), vnoise(q * .19 + 1.0)) * l;
}
`;

/** The water in a cave. */
export function lake(C, base) {
  const { T, H, o } = C, r = T.r, S = 40, V = 8, p = [], a = [], q = [], ix = [], P = {}; for (let i = 0; i <= S; i++) for (let j = 0; j <= V; j++) { const s = lerp(H.s0 + 1, H.s1 - 1, i / S), u = o * lerp(T.B.wall - 1, H.far + 16, j / V); r.point(s, u, P); p.push(P.x, H.water, P.z); a.push(u, H.water - P.y, s); q.push(P.tx, P.tz); } for (let i = 0; i < S; i++) for (let j = 0; j < V; j++) { const k = i * (V + 1) + j; ix.push(k, k + 1, k + V + 1, k + 1, k + V + 2, k + V + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aP', new THREE.Float32BufferAttribute(a, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(q, 2)); g.setIndex(ix); g.computeBoundingSphere();
  const pool = C.L.type === 1, [b0, b1, b2, b3] = C.box, sh = C.L.shaft || [0, 0, 1];
  const m = mat({ tube: 'own', side: THREE.DoubleSide, uniforms: { ...base, uVault: { value: C.texture() }, uBox: { value: new THREE.Vector4(b0, b1, b2, b3) }, uShaft: { value: new THREE.Vector4(sh[0] * o, H.water, sh[1], sh[2]) } }, vs: `in vec3 aP; in vec2 aT; out vec3 vW; void main(){ vW = position; vTP = aP; vTT = aT; vTube = vec2(1, 0); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
    fs: GLSL_WORMS + /* glsl */`in vec3 vW; uniform sampler2D uVault; uniform highp sampler2DArray uDetC; uniform vec4 uBox, uShaft;
    vec4 roof(vec2 q){ vec2 t = clamp(vec2((q.x * uTubeG.z - uBox.x) / (uBox.y - uBox.x), (q.y - uBox.z) / (uBox.w - uBox.z)), 0.0, 1.0) * vec2(${C.N - 1}.0, ${C.M - 1}.0); ivec2 i = ivec2(t), e = ivec2(${C.N - 1}, ${C.M - 1}); vec2 f = fract(t); return mix(mix(texelFetch(uVault, i, 0), texelFetch(uVault, min(i + ivec2(1, 0), e), 0), f.x), mix(texelFetch(uVault, min(i + ivec2(0, 1), e), 0), texelFetch(uVault, min(i + ivec2(1, 1), e), 0), f.x), f.y); }
    vec2 ripples(vec2 p, float d){ vec2 n = vec2(0); float w = smoothstep(70.0, 8.0, d); /* drops fall from the roof now and then */ for (int k = 0; k < 2; k++) { vec2 q = p * (k == 0 ? .13 : .19) + float(k) * 5.3, i = floor(q), f = fract(q) - .5; float h = hash12(i + 3.0 * float(k)), t = fract(uTime * (.055 + .03 * h) + h * 7.0), r = length(f), R = t * 1.1; vec2 c = (vec2(hash12(i + 1.7), hash12(i + 4.9)) - .5) * .3; f -= c; r = length(f); n += f / max(r, .02) * sin((r - R) * 90.0) * smoothstep(.07, 0.0, abs(r - R)) * smoothstep(.62, .2, t) * smoothstep(.5, .36, r) * .055 * w; } return n + (vec2(vnoise(p * .9 + uTime * .10), vnoise(p * .9 + 31.0 - uTime * .08)) - .5) * .012 + (vec2(vnoise(p * .21 - uTime * .05), vnoise(p * .21 + 17.0)) - .5) * .010; }
    void main(){
      vec3 V = uCam - vW; float dist = length(V); V /= dist; vec2 rp = ripples(vTP.xz, dist); vec3 N = normalize(vec3(rp.x, 1.0, rp.y)), v = toTube(V), R = reflect(-v, N); R.y = max(abs(R.y), .004); vec3 P = vTP; float F = .02 + .98 * pow(1.0 - clamp(dot(N, v), 0.0, 1.0), 5.0), px = dist * .0012;
      float t = 0.0, dt = 1.6; vec4 c = vec4(0); vec3 q = P; bool hit = false; for (int i = 0; i < 22; i++) { t += dt; dt *= 1.13; q = P + R * t; c = roof(q.xz); if (q.y > c.x) { hit = true; break; } } if (hit) { float a = t - dt / 1.13, b = t; for (int i = 0; i < 6; i++) { float m = (a + b) * .5; q = P + R * m; c = roof(q.xz); if (q.y > c.x) b = m; else a = m; } t = b; }
      float pr = (dist + t) * .0010 + t * .0012; vec3 rock = (vec3(1.0, .56, .26) * c.y + vec3(.13, .60, .80) * c.z) * .60, rf = rock + ${pool ? 'vec3(.055, .036, .022)' : '(hit ? worms(q.xz, vec2(pr, 0), vec2(0, pr)) * 7.0 : vec3(0)) + WORM * .03'};
      vec3 col = rf * uEmi * F; vec4 mr = mirrorRay(vW, normalize(fromTube(R)), .04, .35 + dist * .02); col = mix(col, max(mr.rgb * F, col), mr.a);
      ${pool ? `// copper water: clear, and as green as it gets
      vec3 L = refract(-v, N, .75); float dep = 2.6 + 1.6 * vnoise(P.xz * .16), k = dep / max(-L.y, .3); vec2 b = P.xz + L.xz * k; vec3 bed = texture(uDetC, vec3(b * .21, 5.0)).rgb * (.6 + .8 * texture(uDetC, vec3(b * .05, 4.0)).g); vec2 d = b - uShaft.xz; float day = uSea.x, sun = exp(-dot(d, d) / (uShaft.w * uShaft.w * 2.4)), ca = pow(1.0 - abs(vnoise(b * 1.1 + uTime * .22) + vnoise(b * 1.9 - uTime * .17) - 1.0), 6.0), near = 1.0 / (1.0 + .010 * dot(vec2(P.x - uTubeG.z * 9.0, 0), vec2(P.x - uTubeG.z * 9.0, 0)));
      vec3 lit = vec3(1.0, .72, .42) * .75 * near + vec3(.75, .95, 1.0) * day * (sun * 5.0 * (.6 + 1.3 * ca) + .35 * exp(-length(d) * .06)); vec3 ab = exp(-vec3(1.15, .16, .22) * k); col += (bed * lit * ab + vec3(.004, .115, .105) * (lit.g * .55 + .10) * (1.0 - ab.b)) * uEmi * (1.0 - F);` : `col += vec3(.0010, .0028, .0036) * uEmi * (1.0 - F); /* deep, and black */`}
      Surf s = surf(vec3(.01), N, .10); s.N = normalize(fromTube(N)); col += tubeLamps(s, V) * .9; for (int i = 0; i < uLampN; i++) { vec3 d = uLamps[i].xyz - vW; float r = length(d); if (r > uLamps[i].w) continue; }
      oCol = vec4(fogged(col, vW), 1.0); }` });
  const o_ = new THREE.Mesh(g, m); o_.matrixAutoUpdate = false; o_.renderOrder = 4; return o_;
}

/** A shaft of daylight falling through the roof of the mine. */
export function daylight(C) {
  const { T, H, o } = C, [v, s, r] = C.L.shaft, u = v * o, P = {}; let low = 1e9; for (let i = 0; i < 12; i++) { const g = i / 12 * 6.283; low = Math.min(low, C.top(u + Math.sin(g) * r * .62, s - 3.2 + Math.cos(g) * r * .62) || 1e9); } const top = (low < 1e8 ? low : (C.top(u, s) || H.high)) - .12, lo = C.water(s), n = 24, p = [], a = [], ix = []; for (let j = 0; j <= 1; j++) for (let i = 0; i <= n; i++) { const g = i / n * Math.PI * 2, k = j ? r * 1.05 : r * .62, h = j ? lo : top; T.r.point(s + Math.cos(g) * k + (j ? 0 : -3.2), u + Math.sin(g) * k, P); p.push(P.x, P.y + h, P.z); a.push(Math.sin(g), Math.cos(g), j); } for (let i = 0; i < n; i++) ix.push(i, i + 1, i + n + 1, i + 1, i + n + 2, i + n + 1); { /* the hole it comes in by */ const h = top, k0 = p.length / 3; T.r.point(s - 3.2, u, P); p.push(P.x, P.y + h, P.z); a.push(0, 0, 2); for (let i = 0; i <= n; i++) { const g = i / n * Math.PI * 2, k = r * (.80 + .16 * Math.sin(g * 3 + 1) + .10 * Math.sin(g * 7)); T.r.point(s - 3.2 + Math.cos(g) * k, u + Math.sin(g) * k, P); p.push(P.x, P.y + h, P.z); a.push(1, 0, 2); if (i) ix.push(k0, k0 + i, k0 + i + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aA', new THREE.Float32BufferAttribute(a, 3)); g.setIndex(ix); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, mat({ side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, vs: `in vec3 aA; out vec3 vA, vW; void main(){ vA = aA; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`, fs: `in vec3 vA, vW; void main(){ if (vA.z > 1.5) { float day = 1.0 - .985 * uNight; oCol = vec4(vec3(.62, .84, 1.0) * day * smoothstep(1.0, .62, vA.x) * uEmi * 1.7, 0.0); return; } vec3 V = normalize(uCam - vW), N = normalize(cross(dFdx(vW), dFdy(vW))); float e = pow(abs(dot(N, V)), 2.2), d = vnoise(vec2(atan(vA.x, vA.y) * 3.0, vA.z * 1.4 - uTime * .03)) * .6 + vnoise(vec2(atan(vA.x, vA.y) * 9.0 + 4.0, vA.z * 3.0 + uTime * .05)) * .4, day = 1.0 - .985 * uNight; oCol = vec4(vec3(.72, .92, 1.0) * day * e * (.10 + .20 * d) * mix(1.0, .45, vA.z) * uEmi * 1.1, 0.0); }` })); m.matrixAutoUpdate = false; m.renderOrder = 70; return m;
}
