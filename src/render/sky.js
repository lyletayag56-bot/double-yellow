// Physical sky (Rayleigh, Mie, ozone) with ray-marched clouds, painted into a panorama a strip at a time.
// The same scattering maths runs on the CPU to get sunlight colour and ambient light.
// Every finished panorama is a key frame: sky, sun, shadows and ambient light always glide from one to the next together,
// so the time of day can be dragged about without a jump.
import * as THREE from 'three';
import { U, Pass, target, mat } from './shared.js';
import { clamp, smooth, lerp, sat } from '../core/math.js';

const BR = [5.8e-3, 13.5e-3, 33.1e-3], BO = [0.65e-3, 1.88e-3, 0.085e-3], R = 6371, HR = 8, HM = 1.2, E0 = 21;
const chap = (h, H, c) => { const X = R / H, hh = h / H, q = Math.sqrt(X + hh); if (c >= 0) return q / (q * c + 1) * Math.exp(-hh); const x0 = Math.sqrt(1 - c * c) * (X + hh), q0 = Math.sqrt(x0); return Math.min(1e5, 2 * q0 * Math.exp(Math.min(60, X - x0)) - q / (1 - q * c) * Math.exp(-hh)); };
const depth = (h, c, bm) => { const r = chap(h, HR, c) * HR, m = chap(h, HM, c) * HM, o = r * 0.55; return [0, 1, 2].map(i => Math.min(80, BR[i] * r + bm * 1.1 * m + BO[i] * o * 3)); };
export function sunLight(sy, bm) { const d = depth(0.05, sy, bm); return d.map(x => E0 * Math.exp(-x)); }
export function skyCPU(dx, dy, dz, S, bm, g = .76) {
  dy = Math.max(dy, 0.004); const c = dx * S.x + dy * S.y + dz * S.z, pr = .0597 * (1 + c * c), pm = .1194 * (1 - g * g) * (1 + c * c) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * c, 1.5)), tMax = Math.min(400, (-R * dy + Math.sqrt(R * R * dy * dy + 2 * R * 60 + 3600))), n = 10, o = [0, 0, 0], od = [0, 0, 0]; let t0 = 0;
  for (let i = 0; i < n; i++) { const t1 = tMax * ((i + 1) / n) ** 2.2, t = (t0 + t1) / 2, dt = t1 - t0; t0 = t1; const h = Math.sqrt(R * R + t * t + 2 * R * t * dy) - R, rr = Math.exp(-h / HR), rm = Math.exp(-h / HM), sc = clamp(S.y + (t * (S.x * dx + S.z * dz) + 0) / R, -1, 1), L = depth(h, sc, bm); for (let k = 0; k < 3; k++) { const e = (BR[k] * rr + bm * 1.1 * rm + BO[k] * rr * 1.6) * dt, T = Math.exp(-od[k] - e / 2); od[k] += e; o[k] += T * dt * ((BR[k] * rr * pr + bm * rm * pm) * Math.exp(-L[k]) + (BR[k] * rr + bm * rm) * .026 * Math.exp(-L[k] * .35) * smooth(-.16, .25, S.y)); } }
  return o.map(x => x * E0);
}

/** Where the sun stands at an hour of the day. */
export function sunAt(hour, o = new THREE.Vector3()) { const a = (hour - 13) / 24 * 2 * Math.PI, dec = .32, lat = .62; return o.set(-Math.cos(dec) * Math.sin(a), Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(a), -(Math.cos(lat) * Math.sin(dec) - Math.sin(lat) * Math.cos(dec) * Math.cos(a))).normalize(); }
/** What the sky is asked for. haze, rain, storm, fog, snow: how much is in the air; white: snow lying on the ground. */
const PLAIN = { hour: 14, cover: .5, cirrus: .5, haze: 1, rain: 0, storm: 0, fog: 0, snow: 0, white: 0 }, STEP = { cover: .06, cirrus: .3, haze: .4, rain: .25, storm: .2, fog: .2, snow: .3, white: .3 };
/** How different two skies are; 1 is enough for old clouds to show through new ones. */
const gap = (a, b) => { let d = Math.abs(a.hour - b.hour); if (d > 12) d = 24 - d; let m = d * .2618 / .03; for (const k in STEP) m = Math.max(m, Math.abs(a[k] - b[k]) / STEP[k]); return m; };
export const MIST = { d: .0135, k: .0086 }; // fog: density at sea level per metre, and how fast it thins out upwards

const SKY_GLSL = /* glsl */`
uniform vec3 uS; uniform vec4 uAtm; uniform vec4 uCl; uniform sampler3D uVol; uniform sampler2D uCover; uniform vec3 uMoon; uniform vec3 uSunL; uniform vec3 uAmbTop;
const vec3 BR = vec3(5.8e-3, 13.5e-3, 33.1e-3), BO = vec3(.65e-3, 1.88e-3, .085e-3); const float R = 6371.0, HR = 8.0, HM = 1.2;
float chap(float h, float H, float c){ float X = R / H, hh = h / H, q = sqrt(X + hh); if (c >= 0.0) return q / (q * c + 1.0) * exp(-hh); float x0 = sqrt(1.0 - c * c) * (X + hh), q0 = sqrt(x0); return min(1e5, 2.0 * q0 * exp(min(60.0, X - x0)) - q / (1.0 - q * c) * exp(-hh)); }
vec3 depthTo(float h, float c){ float r = chap(h, HR, c) * HR, m = chap(h, HM, c) * HM; return min(vec3(80.0), BR * r + uAtm.x * 1.1 * m + BO * r * 1.65); }
vec3 atmosphere(vec3 d, vec3 S, out vec3 T){
  float dy = max(d.y, .004), g = .76, c = dot(d, S), pr = .0597 * (1.0 + c * c), pm = .1194 * (1.0 - g * g) * (1.0 + c * c) / ((2.0 + g * g) * pow(1.0 + g * g - 2.0 * g * c, 1.5)), tM = min(400.0, -R * dy + sqrt(R * R * dy * dy + 2.0 * R * 60.0 + 3600.0)), t0 = 0.0; vec3 o = vec3(0), od = vec3(0); float ms = smoothstep(-.16, .25, S.y);
  for (int i = 0; i < 14; i++) { float t1 = tM * pow(float(i + 1) / 14.0, 2.2), t = (t0 + t1) * .5, dt = t1 - t0; t0 = t1; float h = sqrt(R * R + t * t + 2.0 * R * t * dy) - R, rr = exp(-h / HR), rm = exp(-h / HM), sc = clamp(S.y + t * dot(S.xz, d.xz) / R, -1.0, 1.0); vec3 L = depthTo(h, sc), e = (BR * rr + uAtm.x * 1.1 * rm + BO * rr * 1.6) * dt, Tr = exp(-od - e * .5); od += e; o += Tr * dt * ((BR * rr * pr + uAtm.x * rm * pm) * exp(-L) + (BR * rr + uAtm.x * rm) * .026 * exp(-L * .35) * ms); }
  T = exp(-od); return o * 21.0;
}
float remap(float x, float a, float b, float c, float d){ return c + (x - a) / (b - a) * (d - c); }
const float C0 = 1150.0, C1 = 2250.0;
float cover(vec2 p){ vec2 q = p * .000085 + uCl.xy; return texture(uCover, q).r * .74 + texture(uCover, q * 2.3 + .37).r * .26; }
float dens(vec3 p, float lod){
  float h = (p.y - C0) / (C1 - C0); if (h < 0.0 || h > 1.0) return 0.0; float cv = smoothstep(.90 - uCl.z, 1.24 - uCl.z, cover(p.xz)); if (cv < .01) return 0.0;
  float top = mix(.10, .95, cv * cv), shape = smoothstep(0.0, .08, h) * smoothstep(top, top * .30, h); vec2 n = texture(uVol, p * vec3(.00027, .00050, .00027) + vec3(uCl.x * 2.0, 0, uCl.y * 2.0)).rg; float b = saturate((n.r - (1.0 - cv * .92)) / (cv * .92 + .02)) * shape; if (b <= .001) return 0.0;
  if (lod < .5) { float e = texture(uVol, p * .0024 + vec3(uCl.x * 5.0, uTime * .001, 0)).g; b = saturate((b - (1.0 - e) * .40 * (1.0 - b)) * 1.35); } return b;
}
vec4 clouds(vec3 d, vec3 sky, vec3 T, float j){
  if (d.y < .012 || uCl.z < .02) return vec4(0, 0, 0, 1); float ry = d.y + .012, a = C0 / ry, b = min(C1 / ry, a + 7000.0); const int N = 46; float dt = (b - a) / float(N), t = a + dt * j, tr = 1.0; vec3 o = vec3(0); float c = dot(d, uS), ph = mix(.0796 * (1.0 - .5) / pow(1.5 - 1.42 * c, 1.5), .0796 * (1.0 - .06) / pow(1.06 + .5 * c, 1.5), .45) + .02, dist = 0.0, wd = 0.0;
  for (int i = 0; i < N; i++, t += dt) { vec3 p = vec3(d.x * t, t * ry, d.z * t); float s = dens(p, 0.0); if (s < .003) continue; float od = 0.0, st = 60.0; vec3 q = p; for (int k = 0; k < 5; k++) { q += uS * st; od += dens(q, 1.0) * st; st *= 1.7; }
    float h = (p.y - C0) / (C1 - C0), bl = exp(-od * .0125) + .34 * exp(-od * .0032) + .12 * exp(-od * .0008); vec3 li = uSunL * ph * bl * (1.0 - .45 * exp(-s * 6.0)) * 2.9 + uAmbTop * (.42 + .75 * h); float e = exp(-s * dt * .013); o += tr * (1.0 - e) * li; wd += tr * (1.0 - e); dist += t * tr * (1.0 - e); tr *= e; if (tr < .015) break; }
  if (wd > 0.0) { dist /= wd; float f = exp(-dist * .000060 * (1.0 + uAtm.x * 60.0)); o = o * f + sky * (1.0 - f) * (1.0 - tr); } return vec4(o, tr);
}
float cirrus(vec3 d){ if (d.y < .03) return 0.0; vec2 p = d.xz / (d.y + .08) * .55 + uCl.xy * 1.5; float n = texture(uCover, p * vec2(.16, .5)).r * .6 + texture(uCover, p * vec2(.5, 1.3) + .3).r * .4; return smoothstep(.50, .92, n) * uCl.w * smoothstep(.03, .3, d.y); }
`;

export class Sky {
  constructor(renderer, { w = 2048, h = 512, strips = 32 } = {}) {
    this.r = renderer; this.w = w; this.h = h; this.strips = strips; this.i = 0; this.n = 0; this.mie = 0.0042; this.wind = new THREE.Vector2(); this.want = { ...PLAIN };
    const o = { wrapS: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true }; [this.A, this.B, this.C] = [0, 1, 2].map(() => target(w, h, o)); /* shown, fading out, being painted */ U.uSkyLod.value = Math.log2(h) - .5;
    this._noise(); const S = this.u = { uS: { value: new THREE.Vector3() }, uNt: { value: 0 }, uAtm: { value: new THREE.Vector4(this.mie, 0, 0, 0) }, uCl: { value: new THREE.Vector4() }, uVol: { value: this.vol.texture }, uCover: { value: this.coverTex.texture }, uMoon: { value: new THREE.Vector3() }, /* only the pass that paints */ uSunL: { value: new THREE.Vector3() }, uAmbTop: { value: new THREE.Vector3() }, uHist: { value: null }, uMixIn: { value: 1 }, uJ: { value: 0 } }; this.pn = 0; U.uCloudTex.value = this.coverTex.texture;
    this.pass = new Pass(SKY_GLSL + /* glsl */`
      uniform float uNt, uMixIn, uJ; uniform sampler2D uHist;
      void main(){ float e = vUv.y >= .1 ? pow((vUv.y - .1) / .9, 1.0 / .66) : -pow((.1 - vUv.y) / .1, 1.0 / .66); e *= PI * .5; float a = (vUv.x - .5) * 2.0 * PI; vec3 d = vec3(sin(a) * cos(e), sin(e), cos(a) * cos(e)), T, sd = normalize(vec3(d.x, abs(d.y), d.z)); vec3 c = atmosphere(sd, uS, T);
        c += vec3(.0055, .0088, .0190) * uNt * (1.0 + .6 * (1.0 - sd.y)); vec4 k = clouds(sd, c, T, fract(fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) + uJ)); float ci = cirrus(sd); c = mix(c, c * .7 + uSunL * .055 + uAmbTop * .3, ci * .6); c = c * k.a + k.rgb;
        if (d.y < 0.0) c *= mix(vec3(1), vec3(.30, .34, .36), smoothstep(0.0, -.12, d.y)); oCol = mix(texture(uHist, vUv), vec4(min(c, vec3(60.0)), k.a * (1.0 - ci * .4)), uMixIn); }`, S);
    // Dome drawn behind everything, adds the sun, moon and stars on top of the panorama.
    this.mix = { value: 1 }; this.prev = { value: null }; this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), mat({ side: THREE.BackSide, depthWrite: false, depthTest: true, uniforms: { uS: this.sun = { value: new THREE.Vector3() }, uMoon: this.moon = { value: new THREE.Vector3() }, uSkyPrev: this.prev, uMix: this.mix, uDisc: this.disc = { value: new THREE.Vector3() } },
      vs: `out vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; gl_Position.z *= .99999; }`,
      fs: /* glsl */`in vec3 vD; uniform sampler2D uSkyPrev; uniform float uMix; uniform vec3 uS, uMoon, uDisc;
        void main(){ vec3 d = normalize(vD); vec2 uv = skyUV(d); vec4 c = mix(textureLod(uSkyPrev, uv, 0.0), textureLod(uSky, uv, 0.0), uMix); float s = dot(d, uS), up = smoothstep(-.012, .004, d.y);
          vec3 col = c.rgb; if (uFlash.w > 0.0) col += flashSky(d, 1.0 - c.a) * clamp(pow(dot(c.rgb, vec3(.33)) / (dot(textureLod(uSky, uv, uSkyLod - 3.0).rgb, vec3(.33)) + 1e-5), 3.0), .25, 2.2); /* the clouds show their shape in it */ float disc = smoothstep(.99994, .99998, s); col += uDisc * disc * c.a * up * 46.0; col += uDisc * (pow(max(s, 0.0), 900.0) * .16 + pow(max(s, 0.0), 90.0) * .018) * up * (.25 + .75 * c.a);
          if (uNight > .02 && d.y > 0.0) { vec3 q = d * 210.0, id = floor(q); float h = hash13(id); vec3 f = fract(q) - .5; float tw = .7 + .3 * sin(uTime * 3.0 + h * 90.0); float st = smoothstep(.988, 1.0, h) * smoothstep(.30, .0, length(f)); col += vec3(.8, .88, 1.0) * st * tw * uNight * c.a * smoothstep(0.0, .25, d.y) * .55;
            float m = dot(d, uMoon); float md = smoothstep(.99985, .99990, m); vec3 mt = normalize(cross(uMoon, vec3(0, 1, 0))); vec2 mp = vec2(dot(d, mt), dot(d, cross(mt, uMoon))) * 160.0; col = mix(col, vec3(.95, .95, .88) * (.55 + .45 * vnoise(mp * 2.2 + 3.0)) * 1.9, md * uNight * c.a); col += vec3(.10, .13, .2) * pow(max(m, 0.0), 260.0) * uNight * c.a; }
          oCol = vec4(mistSky(col, d), 1.0); }` })); this.dome.frustumCulled = false; this.dome.renderOrder = 50;
    this.set({});
  }
  _noise() {
    // Tileable volume (R: billowy base, G: fine worley) and a 2D coverage map, both computed on the GPU once.
    const S = 64, r = this.r; this.vol = new THREE.WebGL3DRenderTarget(S, S, S, { format: THREE.RGBAFormat, type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }); this.vol.texture.wrapS = this.vol.texture.wrapT = this.vol.texture.wrapR = THREE.RepeatWrapping;
    const W = /* glsl */`uniform float uZ; vec3 h3(ivec3 p, int m){ p = ((p % m) + m) % m; vec3 q = vec3(p) + .5; return fract(sin(vec3(dot(q, vec3(127.1, 311.7, 74.7)), dot(q, vec3(269.5, 183.3, 246.1)), dot(q, vec3(113.5, 271.9, 124.6)))) * 43758.5453); }
      float wor(vec3 p, int m){ p *= float(m); ivec3 i = ivec3(floor(p)); vec3 f = fract(p); float d = 1.0; for (int z = -1; z < 2; z++) for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec3 o = vec3(x, y, z), q = o + h3(i + ivec3(x, y, z), m) - f; d = min(d, dot(q, q)); } return 1.0 - sqrt(d); }
      float per(vec3 p, int m){ p *= float(m); ivec3 i = ivec3(floor(p)); vec3 f = fract(p), u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); float s = 0.0; for (int k = 0; k < 8; k++) { ivec3 o = ivec3(k & 1, k >> 1 & 1, k >> 2 & 1); vec3 g = h3(i + o, m) * 2.0 - 1.0, w = mix(1.0 - u, u, vec3(o)); s += dot(g, f - vec3(o)) * w.x * w.y * w.z; } return s; }`;
    const p = new Pass(W + `void main(){ vec3 q = vec3(vUv, uZ); float w = wor(q, 4) * .625 + wor(q, 8) * .25 + wor(q, 16) * .125, n = per(q, 4) * .55 + per(q, 8) * .3 + per(q, 16) * .15; n = n * 1.1 + .5; float b = clamp((n - (w - 1.0)) / (2.0 - w), 0.0, 1.0); float f = wor(q, 8) * .6 + wor(q, 16) * .3 + wor(q, 32) * .1; oCol = vec4(b * .55 + w * .5, f, 0, 1); }`, { uZ: { value: 0 } });
    for (let z = 0; z < S; z++) { p.u.uZ.value = (z + .5) / S; r.setRenderTarget(this.vol, z); r.render(p.scene, Pass.cam); }
    this.coverTex = target(512, 512, { type: THREE.UnsignedByteType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true });
    new Pass(W + `void main(){ vec3 q = vec3(vUv, .37); float n = per(q, 4) * .5 + per(q, 9) * .27 + per(q, 19) * .15 + per(q, 41) * .08; float w = wor(q, 5) * .6 + wor(q, 11) * .4; oCol = vec4(clamp((n * 1.25 + .5) * .62 + w * .42 - .08, 0.0, 1.0), 0, 0, 1); }`, { uZ: { value: 0 } }).render(r, this.coverTex); r.setRenderTarget(null);
  }
  /** Everything that follows from a time and a kind of weather: a plain list of numbers, nothing is drawn yet. */
  _state(o) {
    const { cover, cirrus, haze, rain, storm, fog, snow, white } = o, bm = this.mie * haze, S = sunAt(o.hour), night = 1 - smooth(-.10, .035, S.y), sun = sunLight(Math.max(S.y, -.02), bm), dim = lerp(1, .10, smooth(.62, .95, cover)) * (1 - .6 * storm), day = smooth(-.035, .03, S.y), moon = new THREE.Vector3(-S.x * .7 + .25, Math.max(.35, -S.y * .8 + .1), -S.z * .7 + .2).normalize(), by = day > .02;
    const dir = by ? S.clone() : moon.clone(); if (by && S.y < .02) { dir.y = .02; dir.normalize(); } const col = by ? sun.map(x => x * dim * day) : [.10, .14, .23].map(x => x * dim * smooth(-.033, -.115, S.y));
    // ambient: project CPU sky plus ground bounce onto spherical harmonics
    const sh = new Float64Array(27), n = 96, avg = [0, 0, 0]; let up = 0; if (!this.dirs) this.dirs = Array.from({ length: n }, (_, i) => { const y = 1 - 2 * (i + .5) / n, r = Math.sqrt(1 - y * y), t = i * 2.399963; return [Math.cos(t) * r, y, Math.sin(t) * r]; }); const dirs = this.dirs;
    const L = dirs.map(d => d[1] > 0 ? skyCPU(d[0], d[1], d[2], S, bm) : null); L.forEach((l, i) => { if (l) { for (let k = 0; k < 3; k++) avg[k] += l[k] * dirs[i][1]; up += dirs[i][1]; } }); for (let k = 0; k < 3; k++) avg[k] /= up; const g = avg[0] * .35 + avg[1] * .4 + avg[2] * .25, cg = smooth(.35, .95, cover), sy = Math.max(0, dir.y), murk = (1 - .25 * rain) * (1 - .42 * storm) * (1 - .10 * snow);
    // what the fog takes from the sun it hands out again in all directions
    const veil = fog * fog, tau = MIST.d * veil / (MIST.k * Math.max(sy, .1)), lost = col.map(c => c * sy * (1 - Math.exp(-tau)) * .30 / Math.PI), nightSky = [.0072, .0108, .0215], irr = avg.map((x, k) => x * Math.PI + col[k] * sy), gb = [lerp(.16, .56, white), lerp(.15, .59, white), lerp(.12, .64, white)];
    dirs.forEach((d, i) => { const w = 4 * Math.PI / n, [x, y, z] = d, B = [.282095, .488603 * y, .488603 * z, .488603 * x, 1.092548 * x * y, 1.092548 * y * z, .315392 * (3 * z * z - 1), 1.092548 * x * z, .546274 * (x * x - y * y)]; for (let k = 0; k < 3; k++) { const c = (L[i] ? lerp(L[i][k], (g * .75 + col[k] * .05) * murk, cg) + nightSky[k] * night : irr[k] * gb[k] / Math.PI + nightSky[k] * night * lerp(.25, .8, white)) + lost[k]; for (let q = 0; q < 9; q++) sh[q * 3 + k] += c * B[q] * w; } });
    const A = [Math.PI, 2.094395, 2.094395, 2.094395, .785398, .785398, .785398, .785398, .785398], K = [.282095, .488603, .488603, .488603, 1.092548, 1.092548, .315392, 1.092548, .546274]; for (let q = 0; q < 9; q++) for (let k = 0; k < 3; k++) sh[q * 3 + k] *= A[q] * K[q];
    // the colour of the fog itself: skylight without its blue, and some of that sunlight
    const uw = [0, 1, 2].map(k => Math.max(0, sh[k] + sh[3 + k] - sh[18 + k] - sh[24 + k]) / Math.PI), lum = uw[0] * .3 + uw[1] * .5 + uw[2] * .2, mist = uw.map((x, k) => lerp(x, lum, .55) * .92);
    return { o, S, moon, dir, by, col, night, sh, disc: sun.map(x => x * day), sunL: sun.map(x => (x * day + .02 * night) * (1 - .72 * storm)), ambTop: avg.map((x, k) => x * 1.15 * (1 - .45 * rain) * (1 - .52 * storm) + [.010, .013, .022][k] * night), bm, exposure: lerp(.62, 4.7, smooth(.10, -.10, S.y)) * lerp(1.45, 1, smooth(0, .35, S.y)) * lerp(1, 1.25, cg * (1 - night)) * lerp(1, .70, white * (1 - .75 * cg) * smooth(.04, .42, S.y)) * (1 + .16 * storm * (1 - night)),
      shade: day * (1 - smooth(.8, .98, cover)), haze: .00009 * haze * (1 + 1.4 * smooth(.25, 0, S.y)) + .0005 * rain + .0005 * storm + .0021 * snow, mist, veil };
  }
  /** Get the pass that paints the panorama ready for a state. */
  _aim(s) { const u = this.u, o = s.o; u.uS.value.copy(s.S); u.uNt.value = s.night; u.uAtm.value.x = s.bm; u.uMoon.value.copy(s.moon); u.uSunL.value.fromArray(s.sunL); u.uAmbTop.value.fromArray(s.ambTop); u.uCl.value.set(this.wind.x, this.wind.y, o.cover, o.cirrus); }
  /** Fog in full sun, above all seen from above, is as bright as snow: the eye closes down a little. y: height of the camera. */
  glare(y) { return 1 - (.24 + .10 * smooth(30, 170, y)) * sat(U.uMist.value.x / MIST.d) * smooth(.10, .55, U.uSunDir.value.y); }
  /** Light the island: t of the way from state a to state b. */
  _light(a, b, t) {
    const m = (x, y) => x + (y - x) * t, same = a.by === b.by, q = same ? null : t < .5 ? a : b, k = same ? 1 : Math.abs(t * 2 - 1), D = U.uSunDir.value, C = U.uSunCol.value; if (same) { D.lerpVectors(a.dir, b.dir, t).normalize(); C.setRGB(m(a.col[0], b.col[0]), m(a.col[1], b.col[1]), m(a.col[2], b.col[2])); } else { D.copy(q.dir); C.setRGB(q.col[0] * k, q.col[1] * k, q.col[2] * k); } // sun and moon hand over in the dark
    this.sun.value.lerpVectors(a.S, b.S, t).normalize(); this.moon.value.lerpVectors(a.moon, b.moon, t).normalize(); this.disc.value.set(m(a.disc[0], b.disc[0]), m(a.disc[1], b.disc[1]), m(a.disc[2], b.disc[2])); U.uNight.value = m(a.night, b.night); for (let i = 0; i < 9; i++) U.uSH.value[i].set(m(a.sh[i * 3], b.sh[i * 3]), m(a.sh[i * 3 + 1], b.sh[i * 3 + 1]), m(a.sh[i * 3 + 2], b.sh[i * 3 + 2]));
    U.uSkyT.value = t < 1 && gap(a.o, b.o) > .15 ? t : 1; /* reflections and haze follow the same fade while it matters */ this.exposure = a.exposure * Math.pow(b.exposure / a.exposure, t); U.uEmi.value = .62 / this.exposure; U.uCloud.value.z = m(a.o.cover, b.o.cover); U.uCloud.value.w = m(a.shade, b.shade); const f = U.uFog.value; f.x = this.fog = m(a.haze, b.haze); f.y = .0028; const M = U.uMist.value; M.x = MIST.d * m(a.veil, b.veil); M.y = MIST.k; M.z = .13 * (.3 + .7 * Math.max(0, D.y)); U.uMistCol.value.setRGB(m(a.mist[0], b.mist[0]), m(a.mist[1], b.mist[1]), m(a.mist[2], b.mist[2]));
    let h = b.o.hour - a.o.hour; if (h > 12) h -= 24; if (h < -12) h += 24; this.hour = (a.o.hour + h * t + 24) % 24; this.rain = Math.max(m(a.o.rain, b.o.rain), m(a.o.fog, b.o.fog), m(a.o.snow, b.o.snow));
  }
  /** Ask for a time (0..24) and weather. The sky gets there by itself, quicker the further it has to go. */
  aim(o) { Object.assign(this.want, PLAIN, o); }
  /** Have it at once; call flush() to paint it. */
  set(o) { this.aim(o); this.a = this.b = this.c = this._state({ ...this.want }); this._aim(this.c); this._light(this.a, this.b, 1); this.i = 0; }
  _strips(i, k) { const n = this.strips; if (i === 0) { this.pn++; this.u.uJ.value = this.pn * .618034 % 1; } this.u.uHist.value = this.A.texture; const r = this.r, y = Math.floor(this.h * i / n), h = Math.ceil(this.h * (i + k) / n) - y, t = this.C; t.scissorTest = true; t.scissor.set(0, y, this.w, h); t.viewport.set(0, 0, this.w, this.h); t.texture.generateMipmaps = i + k >= n; this.pass.render(r, t); if (i + k >= n) t.scissorTest = false; }
  _swap() { [this.A, this.B, this.C] = [this.C, this.A, this.B]; this.prev.value = U.uSkyB.value = this.B.texture; U.uSky.value = this.A.texture; this.a = this.b; this.b = this.c; }
  /** Paint everything now (loading, event start). */
  flush(n = 6) { for (let k = 0; k < n; k++) { this.u.uMixIn.value = 1 / (k + 1); this._strips(0, this.strips); this._swap(); } this.a = this.b; this.prev.value = U.uSkyB.value = this.A.texture; this.mix.value = 1; this._light(this.a, this.b, 1); this.i = 0; this.n = 4; this.r.setRenderTarget(null); }
  update(dt) {
    this.wind.x += dt * .00045 * U.uWind.value.z; this.wind.y += dt * .00022 * U.uWind.value.z; U.uCloud.value.x = this.wind.x; U.uCloud.value.y = this.wind.y;
    if (this.i === 0) { // the next key frame: clouds average out over several, but not while they change
      if (gap(this.want, this.c.o) > 1e-4) this.c = this._state({ ...this.want }); this._aim(this.c); const g = Math.min(1, gap(this.c.o, this.b.o)); this.n = Math.min(this.n + 1, 3.55) * (1 - g); this.u.uMixIn.value = 1 / (1 + this.n); }
    const far = Math.max(gap(this.want, this.c.o), gap(this.c.o, this.b.o), gap(this.b.o, this.a.o)), k = Math.min(this.strips - this.i, this.rush = far > 1.2 ? 6 : far > .5 ? 3 : 1); this._strips(this.i, k); this.i += k;
    // the picture on show is always on its way from the last panorama to this one, and arrives when the next is ready
    this.mix.value = this.i / this.strips; this._light(this.a, this.b, this.mix.value); if (this.i >= this.strips) { this.i = 0; this._swap(); this.mix.value = 0; }
  }
}
/** The colours of a whole day for the clock's strip: n columns of [top, middle, horizon] as sRGB 0..255. */
export function dayColours(n = 96) {
  const tone = c => { const e = c.map(x => Math.max(0, x)), a = e.map(x => (x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14)); return a.map(x => Math.round(255 * Math.pow(clamp(x, 0, 1), 1 / 2.2))); };
  return Array.from({ length: n }, (_, i) => { const S = sunAt((i + .5) / n * 24), ex = lerp(.62, 3.4, smooth(.10, -.10, S.y)) * lerp(1.45, 1, smooth(0, .35, S.y)) * .8, night = 1 - smooth(-.10, .035, S.y), l = Math.hypot(S.x, S.z) || 1; return [1.0, .34, .035].map((y, q) => { const r = Math.sqrt(1 - y * y), away = q === 2 ? .35 : .8, a = Math.atan2(S.x / l, S.z / l) + away; return tone(skyCPU(Math.sin(a) * r, y, Math.cos(a) * r, S, .0042).map((x, k) => (x + [.0055, .0088, .0190][k] * night * 1.3) * ex)); }); });
}
