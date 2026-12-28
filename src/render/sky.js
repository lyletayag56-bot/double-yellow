// Physical sky (Rayleigh, Mie, ozone) with ray-marched clouds, painted into a panorama a strip at a time.
// The same scattering maths runs on the CPU to get sunlight colour and ambient light.
import * as THREE from 'three';
import { U, Pass, target, mat } from './shared.js';
import { clamp, smooth, lerp, sat } from '../core/math.js';

const BR = [5.8e-3, 13.5e-3, 33.1e-3], BO = [0.65e-3, 1.88e-3, 0.085e-3], R = 6371, HR = 8, HM = 1.2, E0 = 21;
const chap = (h, H, c) => { const X = R / H, hh = h / H, q = Math.sqrt(X + hh); if (c >= 0) return q / (q * c + 1) * Math.exp(-hh); const x0 = Math.sqrt(1 - c * c) * (X + hh), q0 = Math.sqrt(x0); return Math.min(1e5, 2 * q0 * Math.exp(Math.min(60, X - x0)) - q / (1 - q * c) * Math.exp(-hh)); };
const depth = (h, c, bm) => { const r = chap(h, HR, c) * HR, m = chap(h, HM, c) * HM, o = r * 0.55; return [0, 1, 2].map(i => Math.min(80, BR[i] * r + bm * 1.1 * m + BO[i] * o * 3)); };
export function sunLight(sy, bm) { const d = depth(0.05, sy, bm); return d.map(x => E0 * Math.exp(-x)); }
function skyCPU(dx, dy, dz, S, bm, g = .76) {
  dy = Math.max(dy, 0.004); const c = dx * S.x + dy * S.y + dz * S.z, pr = .0597 * (1 + c * c), pm = .1194 * (1 - g * g) * (1 + c * c) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * c, 1.5)), tMax = Math.min(400, (-R * dy + Math.sqrt(R * R * dy * dy + 2 * R * 60 + 3600))), n = 10, o = [0, 0, 0], od = [0, 0, 0]; let t0 = 0;
  for (let i = 0; i < n; i++) { const t1 = tMax * ((i + 1) / n) ** 2.2, t = (t0 + t1) / 2, dt = t1 - t0; t0 = t1; const h = Math.sqrt(R * R + t * t + 2 * R * t * dy) - R, rr = Math.exp(-h / HR), rm = Math.exp(-h / HM), sc = clamp(S.y + (t * (S.x * dx + S.z * dz) + 0) / R, -1, 1), L = depth(h, sc, bm); for (let k = 0; k < 3; k++) { const e = (BR[k] * rr + bm * 1.1 * rm + BO[k] * rr * 1.6) * dt, T = Math.exp(-od[k] - e / 2); od[k] += e; o[k] += T * dt * ((BR[k] * rr * pr + bm * rm * pm) * Math.exp(-L[k]) + (BR[k] * rr + bm * rm) * .026 * Math.exp(-L[k] * .35) * smooth(-.16, .25, S.y)); } }
  return o.map(x => x * E0);
}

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
  constructor(renderer, { w = 2048, h = 512, strips = 24 } = {}) {
    this.r = renderer; this.w = w; this.h = h; this.strips = strips; this.i = 0; this.S = new THREE.Vector3(); this.mie = 0.0042; this.cover = .50; this.cirrus = .5; this.hour = 14; this.wind = new THREE.Vector2(); this.dirty = true;
    const o = { wrapS: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true }; this.A = target(w, h, o); this.B = target(w, h, o); U.uSkyLod.value = Math.log2(h) - .5;
    this._noise(); const S = this.u = { uS: { value: this.S }, uAtm: { value: new THREE.Vector4(this.mie, 0, 0, 0) }, uCl: { value: new THREE.Vector4() }, uVol: { value: this.vol.texture }, uCover: { value: this.coverTex.texture }, uMoon: { value: new THREE.Vector3() }, uSunL: { value: new THREE.Vector3() }, uAmbTop: { value: new THREE.Vector3() }, uHist: { value: null }, uMixIn: { value: 1 }, uJ: { value: 0 } }; this.pn = 0; U.uCloudTex.value = this.coverTex.texture;
    this.pass = new Pass(SKY_GLSL + /* glsl */`
      uniform float uNight, uMixIn, uJ; uniform sampler2D uHist;
      void main(){ float e = vUv.y >= .1 ? pow((vUv.y - .1) / .9, 1.0 / .66) : -pow((.1 - vUv.y) / .1, 1.0 / .66); e *= PI * .5; float a = (vUv.x - .5) * 2.0 * PI; vec3 d = vec3(sin(a) * cos(e), sin(e), cos(a) * cos(e)), T, sd = normalize(vec3(d.x, abs(d.y), d.z)); vec3 c = atmosphere(sd, uS, T);
        c += vec3(.0055, .0088, .0190) * uNight * (1.0 + .6 * (1.0 - sd.y)); vec4 k = clouds(sd, c, T, fract(fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) + uJ)); float ci = cirrus(sd); c = mix(c, c * .7 + uSunL * .055 + uAmbTop * .3, ci * .6); c = c * k.a + k.rgb;
        if (d.y < 0.0) c *= mix(vec3(1), vec3(.30, .34, .36), smoothstep(0.0, -.12, d.y)); oCol = mix(texture(uHist, vUv), vec4(min(c, vec3(60.0)), k.a * (1.0 - ci * .4)), uMixIn); }`, S);
    // Dome drawn behind everything, adds the sun, moon and stars on top of the panorama.
    this.mix = { value: 1 }; this.prev = { value: null }; this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), mat({ side: THREE.BackSide, depthWrite: false, depthTest: true, uniforms: { uS: S.uS, uMoon: S.uMoon, uSkyPrev: this.prev, uMix: this.mix, uDisc: this.disc = { value: new THREE.Vector3() } },
      vs: `out vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; gl_Position.z *= .99999; }`,
      fs: /* glsl */`in vec3 vD; uniform sampler2D uSkyPrev; uniform float uMix; uniform vec3 uS, uMoon, uDisc;
        void main(){ vec3 d = normalize(vD); vec2 uv = skyUV(d); vec4 c = mix(textureLod(uSkyPrev, uv, 0.0), textureLod(uSky, uv, 0.0), uMix); float s = dot(d, uS), up = smoothstep(-.012, .004, d.y);
          vec3 col = c.rgb; float disc = smoothstep(.99994, .99998, s); col += uDisc * disc * c.a * up * 46.0; col += uDisc * (pow(max(s, 0.0), 900.0) * .16 + pow(max(s, 0.0), 90.0) * .018) * up * (.25 + .75 * c.a);
          if (uNight > .02 && d.y > 0.0) { vec3 q = d * 210.0, id = floor(q); float h = hash13(id); vec3 f = fract(q) - .5; float tw = .7 + .3 * sin(uTime * 3.0 + h * 90.0); float st = smoothstep(.988, 1.0, h) * smoothstep(.30, .0, length(f)); col += vec3(.8, .88, 1.0) * st * tw * uNight * c.a * smoothstep(0.0, .25, d.y) * .55;
            float m = dot(d, uMoon); float md = smoothstep(.99985, .99990, m); vec3 mt = normalize(cross(uMoon, vec3(0, 1, 0))); vec2 mp = vec2(dot(d, mt), dot(d, cross(mt, uMoon))) * 160.0; col = mix(col, vec3(.95, .95, .88) * (.55 + .45 * vnoise(mp * 2.2 + 3.0)) * 1.9, md * uNight * c.a); col += vec3(.10, .13, .2) * pow(max(m, 0.0), 260.0) * uNight * c.a; }
          oCol = vec4(col, 1.0); }` })); this.dome.frustumCulled = false; this.dome.renderOrder = 50;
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
  /** hour 0..24, cover 0..1, haze multiplier. Recomputes sunlight and ambient. */
  set({ hour = this.hour, cover = this.cover, cirrus = this.cirrus, haze = 1, rain = 0 }) {
    this.hour = hour; this.cover = cover; this.cirrus = cirrus; this.haze = haze; this.rain = rain; const bm = this.mie * haze, a = (hour - 13) / 24 * 2 * Math.PI, dec = .32, lat = .62, sy = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(a), ex = -Math.cos(dec) * Math.sin(a), nz = Math.cos(lat) * Math.sin(dec) - Math.sin(lat) * Math.cos(dec) * Math.cos(a), S = this.S.set(ex, sy, -nz).normalize();
    const night = 1 - smooth(-.10, .035, S.y), sun = sunLight(Math.max(S.y, -.02), bm), dim = lerp(1, .10, smooth(.62, .95, cover)), day = smooth(-.035, .03, S.y); this.u.uAtm.value.x = bm; this.moon = new THREE.Vector3(-S.x * .7 + .25, Math.max(.35, -S.y * .8 + .1), -S.z * .7 + .2).normalize(); this.u.uMoon.value.copy(this.moon); this.disc.value.set(sun[0], sun[1], sun[2]).multiplyScalar(day);
    U.uNight.value = night; if (day > .02) { U.uSunDir.value.copy(S); if (S.y < .02) { U.uSunDir.value.y = .02; U.uSunDir.value.normalize(); } U.uSunCol.value.setRGB(sun[0] * dim * day, sun[1] * dim * day, sun[2] * dim * day); } else { U.uSunDir.value.copy(this.moon); U.uSunCol.value.setRGB(.10, .14, .23).multiplyScalar(dim * smooth(.02, -.10, S.y)); }
    // ambient: project CPU sky plus ground bounce onto spherical harmonics
    const sh = Array.from({ length: 9 }, () => [0, 0, 0]), n = 96, avg = [0, 0, 0], gs = U.uSunCol.value.toArray(); let up = 0; const dirs = []; for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + .5) / n, r = Math.sqrt(1 - y * y), t = i * 2.399963; dirs.push([Math.cos(t) * r, y, Math.sin(t) * r]); }
    const L = dirs.map(d => d[1] > 0 ? skyCPU(d[0], d[1], d[2], S, bm) : null); L.forEach((l, i) => { if (l) { for (let k = 0; k < 3; k++) avg[k] += l[k] * dirs[i][1]; up += dirs[i][1]; } }); for (let k = 0; k < 3; k++) avg[k] /= up; const g = avg[0] * .35 + avg[1] * .4 + avg[2] * .25, cg = smooth(.35, .95, cover);
    const nightSky = [.0072, .0108, .0215], irr = avg.map((x, k) => x * Math.PI + gs[k] * Math.max(0, U.uSunDir.value.y)), gb = [.16, .15, .12];
    dirs.forEach((d, i) => { const w = 4 * Math.PI / n, c = [0, 1, 2].map(k => L[i] ? lerp(L[i][k], (g * .75 + gs[k] * .05) * (1 - .25 * rain), cg) + nightSky[k] * night : irr[k] * gb[k] / Math.PI + nightSky[k] * night * .25), [x, y, z] = d, B = [.282095, .488603 * y, .488603 * z, .488603 * x, 1.092548 * x * y, 1.092548 * y * z, .315392 * (3 * z * z - 1), 1.092548 * x * z, .546274 * (x * x - y * y)]; for (let q = 0; q < 9; q++) for (let k = 0; k < 3; k++) sh[q][k] += c[k] * B[q] * w; });
    const A = [Math.PI, 2.094395, 2.094395, 2.094395, .785398, .785398, .785398, .785398, .785398], K = [.282095, .488603, .488603, .488603, 1.092548, 1.092548, .315392, 1.092548, .546274]; sh.forEach((c, q) => U.uSH.value[q].set(c[0], c[1], c[2]).multiplyScalar(A[q] * K[q]));
    this.u.uSunL.value.set(sun[0], sun[1], sun[2]).multiplyScalar(day).addScalar(.02 * night); this.u.uAmbTop.value.set(avg[0], avg[1], avg[2]).multiplyScalar(1.15 * (1 - .45 * rain)).add(new THREE.Vector3(.010, .013, .022).multiplyScalar(night)); this.exposure = lerp(.62, 4.7, smooth(.10, -.10, S.y)) * lerp(1.45, 1, smooth(0, .35, S.y)) * lerp(1, 1.25, cg * (1 - night)); this.avg = avg; U.uEmi.value = .62 / this.exposure;
    this.u.uCl.value.set(this.wind.x, this.wind.y, cover, cirrus); U.uCloud.value.set(this.wind.x, this.wind.y, cover, day * (1 - smooth(.8, .98, cover))); const f = U.uFog.value; f.x = this.fog = .00009 * haze * (1 + 1.4 * smooth(.25, 0, S.y)) + .0005 * rain; f.y = .0028; this.dirty = true;
  }
  _strip(i, n) { if (i === 0) { this.pn++; this.u.uJ.value = this.pn * .618034 % 1; } this.u.uHist.value = this.A.texture; const r = this.r, y = Math.floor(this.h * i / n), h = Math.ceil(this.h * (i + 1) / n) - y, t = this.B; t.scissorTest = true; t.scissor.set(0, y, this.w, h); t.viewport.set(0, 0, this.w, this.h); t.texture.generateMipmaps = i === n - 1; this.pass.render(r, t); if (i === n - 1) { t.scissorTest = false; } }
  _swap() { [this.A, this.B] = [this.B, this.A]; this.prev.value = this.B.texture; U.uSky.value = this.A.texture; this.mix.value = 0; this.age = 0; }
  /** Paint everything now (loading, event start). */
  flush(n = 6) { for (let k = 0; k < n; k++) { this.u.uMixIn.value = 1 / (k + 1); this._strip(0, 1); this._swap(); } this.u.uMixIn.value = .22; this.i = 0; this.mix.value = 1; this.r.setRenderTarget(null); }
  update(dt) {
    this.wind.x += dt * .00045; this.wind.y += dt * .00022; U.uCloud.value.x = this.wind.x; U.uCloud.value.y = this.wind.y; if (this.i === 0) this.u.uCl.value.set(this.wind.x, this.wind.y, this.cover, this.cirrus);
    // new panorama is written into B while B's old content is no longer visible (mix has reached 1)
    this.mix.value = Math.min(1, this.mix.value + 1 / 14); if (this.mix.value >= 1) { this._strip(this.i, this.strips); if (++this.i >= this.strips) { this.i = 0; this._swap(); } }
  }
}
