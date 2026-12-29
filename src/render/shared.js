// Shared uniforms and the GLSL lighting library. Every material in the game includes this,
// so sun, sky, shadows, fog, wetness and night lighting always agree.
import * as THREE from 'three';

const v = value => ({ value });
export const U = {
  uTime: v(0), uCam: v(new THREE.Vector3()), uEye: v(new THREE.Vector3()), uZoom: v(1), /* through a telescope: where it is pointed at, and how many times nearer that seems. Otherwise the camera itself, and 1 */ uSunDir: v(new THREE.Vector3(.4, .7, .3)), uSunCol: v(new THREE.Color(16, 15, 13)), uSH: v(Array.from({ length: 9 }, () => new THREE.Vector3())),
  uSky: v(null), uSkyLod: v(9), uFog: v(new THREE.Vector4(0.00022, 0.0035, 0, 1)), uShadowMap: v(null), uShadowM: v([0, 1, 2].map(() => new THREE.Matrix4())), uShadowTexel: v(new THREE.Vector4(1 / 4096, 0, 0, 0)), uShadowOn: v(1),
  uTerrSh: v(null), uCloudTex: v(null), uCloud: v(new THREE.Vector4(0, 0, .4, 1)), uNightTex: v(null), uNight: v(0), uWet: v(0), uLamps: v(Array.from({ length: 8 }, () => new THREE.Vector4())), uLampDir: v(Array.from({ length: 8 }, () => new THREE.Vector4())), uLampN: v(0),
  uWind: v(new THREE.Vector3(1, 0.4, 1)), uCarBox: v(Array.from({ length: 12 }, () => new THREE.Vector4())), uCarBoxB: v(Array.from({ length: 12 }, () => new THREE.Vector4())), uCarN: v(0), uNeonP: v(Array.from({ length: 6 }, () => new THREE.Vector4())), uNeonL: v(Array.from({ length: 6 }, () => new THREE.Vector4())), uNeonF: v(Array.from({ length: 6 }, () => new THREE.Vector4())), uNeonC: v(Array.from({ length: 6 }, () => new THREE.Vector4())), uNeonN: v(0), uSnowCover: v(0), uEmi: v(1), uSSR: v(null), uSSRm: v(new THREE.Matrix4()), uSSRp: v(new THREE.Vector4()), uCityY: v(0), uSig: v(0),
  // weather. uFall: rain, snow in the air, water left by rain, how much of a storm   uMist: fog density at sea level, how it thins out upwards, how brightly the sun lights it, lamps in it   uFlash: where lightning is, how bright right now
  uFall: v(new THREE.Vector4()), uMist: v(new THREE.Vector4(0, .0118, .1, .05)), uMistCol: v(new THREE.Color(0, 0, 0)), uFlash: v(new THREE.Vector4(0, 1, 0, 0)), uSkyB: v(null), uSkyT: v(1), uGust: v(0), // uGust: time as the wind counts it, so that flags and rotors speed up without a jump
};

export const GLSL_COMMON = /* glsl */`
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow; precision highp sampler2DArray; precision highp sampler3D; precision highp samplerCube;
#define PI 3.14159265
#define saturate(x) clamp(x, 0.0, 1.0)
uniform float uTime, uSig, uZoom; uniform vec3 uCam, uEye;
float hash12(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hash22(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float hash13(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash12(i), hash12(i + vec2(1, 0)), f.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), f.x), f.y); }
float fbm2(vec2 p){ float s = 0.0, a = .5; for (int i = 0; i < 4; i++) { s += vnoise(p) * a; p = p * 2.03 + 17.1; a *= .5; } return s; }
`;

export const GLSL_LIGHT = /* glsl */`
uniform vec3 uSunDir, uSunCol, uSH[9]; uniform sampler2D uSky; uniform float uSkyLod; uniform vec4 uFog;
uniform sampler2DShadow uShadowMap; uniform mat4 uShadowM[3]; uniform vec4 uShadowTexel; uniform float uShadowOn;
uniform sampler2D uTerrSh, uCloudTex, uNightTex, uSkyB; uniform vec4 uCloud, uFall, uMist, uFlash; uniform vec3 uMistCol; uniform float uNight, uWet, uEmi, uSnowCover, uSkyT;
uniform vec4 uLamps[8], uLampDir[8]; uniform int uLampN; uniform vec4 uCarBox[12], uCarBoxB[12]; uniform int uCarN; uniform vec4 uNeonP[6], uNeonL[6], uNeonF[6], uNeonC[6]; uniform int uNeonN; uniform sampler2D uSSR; uniform mat4 uSSRm; uniform vec4 uSSRp; uniform float uCityY;
vec4 gRefl = vec4(0); float gHt = 0.0, gSnow = 0.0, gGlit = 0.0; // screen reflection for this pixel; height above the street for lamp light; how much of it lies under snow; a snow crystal catching the sun
struct Surf { vec3 alb; vec3 N; vec3 Ng; float rough; float metal; float ao; vec3 emi; float trans; float spec; };
Surf surf(vec3 alb, vec3 N, float rough){ Surf s; s.alb = alb; s.N = N; s.Ng = N; s.rough = rough; s.metal = 0.0; s.ao = 1.0; s.emi = vec3(0); s.trans = 0.0; s.spec = 1.0; return s; }

// Sky panorama: x = heading, y = elevation with extra resolution near the horizon.
vec2 skyUV(vec3 d){ float e = asin(clamp(d.y, -1.0, 1.0)) / (PI * .5); return vec2(atan(d.x, d.z) / (2.0 * PI) + .5, e >= 0.0 ? .1 + .9 * pow(e, .66) : .1 - .1 * pow(-e, .66)); }
const vec3 BOLT = vec3(.70, .82, 1.18);
vec3 flashSky(vec3 d, float cloud){ return uFlash.w > 0.0 ? BOLT * uFlash.w * (.15 + 1.3 * pow(saturate(dot(d, uFlash.xyz) * .5 + .5), 9.0)) * (.25 + .75 * cloud) : vec3(0); }
vec3 skyPano(vec3 d, float lod){ vec2 u = skyUV(d); vec3 c = textureLod(uSky, u, lod).rgb; if (uSkyT < 1.0) c = mix(textureLod(uSkyB, u, lod).rgb, c, uSkyT); return c + flashSky(d, 1.0); }
// Fog lies on the sea and thins out upwards, so the tops stand clear of it. E: how deep in it the light we see was scattered (1 at sea level, 0 above it all).
vec3 mistLight(vec3 d, float E){ float s = exp(-uMist.x / (uMist.y * max(uSunDir.y, .10)) * E), c = saturate(dot(d, uSunDir)); return uMistCol + uSunCol * s * uMist.z * (1.0 + 4.0 * pow(c, 8.0)) + (uFlash.w > 0.0 ? BOLT * uFlash.w * .4 : vec3(0)); }
// Seen from above the fog is a sea with waves in it. x: its height there, y: how much of the sun this side of the wave gets.
float swell(vec2 q){ return vnoise(q * .0017 + uTime * .0040) * .56 + vnoise(q * .0052 - uTime * .0060) * .29 + vnoise(q * .0150 + uTime * .0110) * .15; }
vec2 billow(vec3 v){ if (uCam.y < 190.0 || v.y > -.006) return vec2(.5, 0); float l = (uCam.y - 130.0) / -v.y, k = smoothstep(190.0, 330.0, uCam.y) * (1.0 - smoothstep(4500.0, 15000.0, l)); if (k <= 0.0) return vec2(.5, 0); vec2 q = uCam.xz + v.xz * l; float n = swell(q); return vec2(mix(.5, n, k), (n - swell(q + uSunDir.xz * 95.0)) * k); }
vec3 mistSky(vec3 col, vec3 d){ if (uMist.x < 1e-5) return col; float k = uMist.y, e = exp(-k * max(uCam.y, 0.0)); return mix(col, mistLight(d, d.y > 0.0 ? e * .8 : min(1.0, e - k * d.y / uMist.x)) * (1.0 + 1.5 * billow(d).y), d.y > 0.0 ? 1.0 - exp(-uMist.x * e / (k * max(d.y, .0015))) : 1.0); }
vec3 mist(vec3 col, vec3 p){
  if (uMist.x < 1e-5) return col; vec3 v = p - uCam; float L = max(length(v), 1e-3), k = uMist.y, a = k * v.y, e = exp(-k * max(uCam.y, 0.0)), q = exp(-k * max(p.y, 0.0)); vec2 b = billow(v / L); float f = 1.0 - exp(-uMist.x * (.45 + 1.1 * b.x) * e * L * (abs(a) > 1e-3 ? (1.0 - exp(-a)) / a : 1.0)), E = e - k * v.y / L / uMist.x; E = v.y < 0.0 ? min(q, E) : max(q, E);
  vec3 m = mistLight(v / L, E) * (1.0 + 1.5 * b.y); if (uNight > .02) m += texture(uNightTex, (uCam.xz + v.xz * min(1.0, 60.0 / L)) / 5120.0 + .5).rgb * uNight * uMist.w * e; return mix(col, m, f);
}
vec3 skyAt(vec3 d, float lod){ return mistSky(skyPano(d, lod), d); }
vec3 ambient(vec3 n){
  return (uFlash.w > 0.0 ? BOLT * uFlash.w * (.5 + 2.2 * saturate(dot(n, uFlash.xyz) * .6 + n.y * .4)) : vec3(0)) + max(vec3(0), uSH[0] + uSH[1] * n.y + uSH[2] * n.z + uSH[3] * n.x + uSH[4] * (n.x * n.y) + uSH[5] * (n.y * n.z) + uSH[6] * (3.0 * n.z * n.z - 1.0) + uSH[7] * (n.x * n.z) + uSH[8] * (n.x * n.x - n.y * n.y));
}
float cloudShade(vec3 p){
  vec2 q = (p.xz + uSunDir.xz / max(uSunDir.y, .12) * (1200.0 - p.y)) * .000085 + uCloud.xy; float c = texture(uCloudTex, q).r * .74 + texture(uCloudTex, q * 2.3 + .37).r * .26;
  return mix(1.0, .22, smoothstep(.93 - uCloud.z, 1.16 - uCloud.z, c) * uCloud.w) * (uMist.x > 1e-5 ? exp(-uMist.x / (uMist.y * max(uSunDir.y, .10)) * exp(-uMist.y * max(p.y, 0.0))) : 1.0);
}
float terrainShade(vec3 p){ vec2 t = texture(uTerrSh, p.xz / 5120.0 + .5).rg; return mix(1.0, smoothstep(-.6, 1.4, p.y - (t.r * 720.0 - 60.0) + t.g * 6.0), uShadowOn); }
float pcf(vec3 c, float r){
  vec2 t = uShadowTexel.xx * r; float s = 0.0;
  s += texture(uShadowMap, c + vec3(-.94, -.40, 0) * vec3(t, 0)); s += texture(uShadowMap, c + vec3(.95, -.77, 0) * vec3(t, 0)); s += texture(uShadowMap, c + vec3(-.09, -.93, 0) * vec3(t, 0)); s += texture(uShadowMap, c + vec3(.34, .29, 0) * vec3(t, 0));
  s += texture(uShadowMap, c + vec3(-.92, .46, 0) * vec3(t, 0)); s += texture(uShadowMap, c + vec3(-.24, 1.0, 0) * vec3(t, 0)); s += texture(uShadowMap, c + vec3(.97, .28, 0) * vec3(t, 0)); s += texture(uShadowMap, c + vec3(.44, -.97, 0) * vec3(t, 0)); s += texture(uShadowMap, c); return s / 9.0;
}
// Three cascades live in a 2x2 atlas.
float cascades(vec3 p, vec3 n){
  if (uShadowOn < .5) return 1.0; float nl = saturate(dot(n, uSunDir)), sl = sqrt(1.0 - nl * nl);
  for (int i = 0; i < 3; i++) {
    float off = (i == 0 ? .035 : i == 1 ? .12 : .45) * max(uShadowTexel.x * 4096.0, 1.0); vec4 c = uShadowM[i] * vec4(p + n * off * (.35 + sl), 1.0); vec2 e = abs(c.xy * 2.0 - 1.0); float m = max(e.x, e.y);
    if (m < .985 && c.z < 1.0 && c.z > 0.0) {
      vec2 o = vec2(i == 1 ? .5 : 0.0, i == 2 ? .5 : 0.0); float s = pcf(vec3(c.xy * .5 + o, c.z), i == 0 ? 1.7 : 1.35);
      return i == 2 ? mix(s, 1.0, smoothstep(.80, .98, m)) : s;
    }
  }
  return 1.0;
}
float sunVis(vec3 p, vec3 n){ return cascades(p, n) * terrainShade(p) * cloudShade(p); }
// Soft contact darkening under every nearby car.
float carAO(vec3 p){
  float o = 1.0; for (int i = 0; i < uCarN; i++) { vec3 d = p - uCarBox[i].xyz; if (dot(d.xz, d.xz) > 30.0) continue; float c = uCarBox[i].w, s = uCarBoxB[i].x; vec2 l = vec2(d.x * c - d.z * s, d.x * s + d.z * c), q = max(abs(l) - uCarBoxB[i].yz + .28, 0.0); float h = max(d.y + .6, 0.0) * step(d.y, .5); o *= 1.0 - .82 * exp(-dot(q, q) * 9.0) * exp(-abs(d.y) * 2.2) * uCarBoxB[i].w; } return o;
}
// Follow a mirror ray through the last frame of this view. rgb: what it meets, a: how far to trust it.
vec4 mirrorRay(vec3 p, vec3 R, float rough, float st){
  if (uSSRp.x < .5) return vec4(0); ivec2 sz = textureSize(uSSR, 0); vec2 S = vec2(sz); float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), t = 0.0, b = st * (.4 + .6 * j), g = 0.0; vec4 c = vec4(0); vec2 u = vec2(0); bool hit = false;
  for (int i = 0; i < 20; i++) { c = uSSRm * vec4(p + R * b, 1.0); if (c.w < .4) return vec4(0); u = c.xy / c.w * .5 + .5; if (u.x < 0.0 || u.x > 1.0 || u.y < 0.0 || u.y > 1.0) return vec4(0); g = c.w - texelFetch(uSSR, ivec2(u * S), 0).a; if (g > 0.0 && g < st * 1.6 + .25) { hit = true; break; } t = b; st *= 1.30; b += st; }
  if (!hit) return vec4(0);
  for (int i = 0; i < 5; i++) { float m = (t + b) * .5; c = uSSRm * vec4(p + R * m, 1.0); u = c.xy / c.w * .5 + .5; g = c.w - texelFetch(uSSR, ivec2(u * S), 0).a; if (g > 0.0) b = m; else t = m; }
  c = uSSRm * vec4(p + R * b, 1.0); u = c.xy / c.w * .5 + .5; float px = b * rough * .85 / c.w * uSSRp.z, lod = clamp(log2(1.0 + px * .55), 0.0, uSSRp.y); vec2 v = vec2(0, px * 1.1 / S.y);
  vec3 o = textureLod(uSSR, u, lod).rgb * .4 + textureLod(uSSR, u + v, lod).rgb * .3 + textureLod(uSSR, max(u - v, 0.0), lod).rgb * .3; return vec4(o, smoothstep(0.0, .07, u.x) * smoothstep(1.0, .93, u.x) * smoothstep(1.0, .90, u.y));
}
float D_GGX(float nh, float a){ float a2 = a * a, d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (PI * d * d + 1e-7); }
float V_Smith(float nv, float nl, float a){ float k = a * .5; return .25 / ((nv * (1.0 - k) + k) * (nl * (1.0 - k) + k) + 1e-5); }
vec3 F_Schlick(vec3 f0, float vh){ float f = pow(saturate(1.0 - vh), 5.0); return f0 + (1.0 - f0) * f; }
vec3 envBRDF(vec3 f0, float r, float nv){ vec4 c0 = vec4(-1, -.0275, -.572, .022), c1 = vec4(1, .0425, 1.04, -.04), q = r * c0 + c1; float a = min(q.x * q.x, exp2(-9.28 * nv)) * q.x + q.y; vec2 ab = vec2(-1.04, 1.04) * a + q.zw; return f0 * ab.x + ab.y; }
vec3 direct(Surf s, vec3 V, vec3 L, vec3 rad){
  float nl = dot(s.N, L), nv = clamp(dot(s.N, V), 1e-3, 1.0); vec3 H = normalize(L + V); float nh = saturate(dot(s.N, H)), vh = saturate(dot(V, H)), a = max(s.rough * s.rough, .0025);
  vec3 f0 = mix(vec3(.04 * s.spec), s.alb, s.metal), F = f0 + (mix(min(s.spec, 1.0), 1.0, s.metal) - f0) * pow(saturate(1.0 - vh), 5.0); float w = saturate(nl); // dull things (leaves, soil) never glare, however low the sun
  vec3 sp = D_GGX(nh, a) * V_Smith(nv, w, a) * F, df = s.alb * (1.0 - s.metal) * (1.0 - F) / PI; vec3 o = (df + min(sp, vec3(24.0))) * w;
  if (s.trans > 0.0) { float b = pow(saturate(dot(V, -L)), 3.0) * .75 + .25; o += s.alb * s.alb * vec3(2.0, 2.1, 1.0) * s.trans * b * saturate(-nl * .7 + .45) / PI; }
  return o * rad;
}
vec3 lamps(Surf s, vec3 p, vec3 V){
  vec3 o = vec3(0); if (uNight < .02) return o;
  for (int i = 0; i < uLampN; i++) { vec3 d = uLamps[i].xyz - p; float r2 = dot(d, d), rng = uLamps[i].w; if (r2 > rng * rng) continue; float r = sqrt(r2); vec3 L = d / r; float c = dot(-L, uLampDir[i].xyz), cone = smoothstep(uLampDir[i].w, mix(uLampDir[i].w, 1.0, .55), c); if (cone <= 0.0) continue; float f = 1.0 - r / rng; o += direct(s, V, L, vec3(1.0, .94, .82) * 3.7 * (rng / 95.0) * cone * f * f * (.12 + .88 * smoothstep(1.0, 13.0, r))); }
  vec3 nl = texture(uNightTex, p.xz / 5120.0 + .5).rgb * exp(-max(gHt - 4.5, 0.0) * .17); o += s.alb * (1.0 - s.metal * .7) * nl * .15 * uNight * (.16 + .84 * saturate(s.N.y * .75 + .25)) * s.ao; return o;
}
// Underglow: a ring of light strips tucked under a car's sills and bumpers, shining on whatever is really there.
// uNeonP: ground point below the car, strip height   uNeonL / uNeonF: its left and forward, half width / half length of the ring   uNeonC: colour
vec3 neon(Surf s, vec3 p){
  vec3 o = vec3(0); for (int i = 0; i < uNeonN; i++) {
    vec3 d = p - uNeonP[i].xyz; if (dot(d, d) > 90.0) continue; vec3 X = uNeonL[i].xyz, Z = uNeonF[i].xyz, Y = cross(Z, X); vec3 l = vec3(dot(d, X), dot(d, Y), dot(d, Z)); vec2 b = vec2(uNeonL[i].w, uNeonF[i].w), q = abs(l.xz) - b, g = vec2(l.x < 0.0 ? -1.0 : 1.0, l.z < 0.0 ? -1.0 : 1.0);
    vec2 e = max(q.x, q.y) > 0.0 ? clamp(l.xz, -b, b) : q.x > q.y ? vec2(g.x * b.x, l.z) : vec2(l.x, g.y * b.y); // nearest point of the ring
    vec3 D = vec3(e.x - l.x, uNeonP[i].w - l.y, e.y - l.z); float r2 = dot(D, D) + .012, r = sqrt(r2); vec3 L = (X * D.x + Y * D.y + Z * D.z) / r; float w = smoothstep(1.9, .35, r) * smoothstep(4.0 * uNeonP[i].w, 1.4 * uNeonP[i].w, l.y); /* the floor keeps it out of the cabin */
    o += uNeonC[i].rgb * w * (saturate(dot(s.N, L)) / r + .10 * saturate(.6 - .4 * dot(s.N, Y)) * exp(-3.2 * max(l.y, 0.0)) * step(.02, l.y)); // straight light, plus a little thrown back up by the road
  } return o * (s.alb * .55 + .045) * uEmi;
}
vec3 shade(Surf s, vec3 p, vec3 V, float vis){
  float nv = clamp(dot(s.N, V), 1e-3, 1.0); vec3 f0 = mix(vec3(.04 * s.spec), s.alb, s.metal), R = reflect(-V, s.N); R = normalize(mix(R, s.N, s.rough * s.rough * .7)); R.y = abs(R.y) * .96 + .04;
  vec3 amb = ambient(s.N) * s.ao, col = s.alb * (1.0 - s.metal) * amb / PI;
  float so = saturate(pow(nv + s.ao, exp2(-16.0 * s.rough - 1.0)) - 1.0 + s.ao); col += mix(skyAt(R, sqrt(s.rough) * uSkyLod), gRefl.rgb, gRefl.a) * envBRDF(f0, s.rough, nv) * mix(min(s.spec * 1.15, 1.0), 1.0, s.metal) * so * mix(1.0, .45, saturate(s.rough * 1.2));
  col += direct(s, V, uSunDir, uSunCol * vis) + uSunCol * vis * gGlit * .15; if (s.trans > 0.0) col += s.alb * ambient(-s.N) * s.ao * s.trans * .5 / PI;
  return col + lamps(s, p, V) + (uNeonN > 0 ? neon(s, p) : vec3(0)) + s.emi * uEmi;
}
// Aerial perspective: distance and height fog tinted by the actual sky in that direction.
vec3 fogged(vec3 col, vec3 p){
  vec3 d = p - uCam; float l = length(d); vec3 v = d / max(l, 1e-3); float k = uFog.y, h0 = exp(-max(uCam.y, 0.0) * k), t = v.y * l * k, w = abs(t) > 1e-3 ? (1.0 - exp(-t)) / t : 1.0, od = uFog.x * l * h0 * w;
  float f = 1.0 - exp(-od); vec3 sky = skyPano(normalize(vec3(v.x, max(v.y, 0.0) + .035, v.z)), uSkyLod - 4.0);
  if (uFog.z > 0.0 && v.y < 0.0) { // dawn: mist in the low places, seen from the heights
    float lay = max(exp(-max(p.y, 0.0) * .019) - exp(-uCam.y * .019), 0.0) * 53.0 / max(-v.y, .055), pat = smoothstep(.34, .74, vnoise(p.xz * .0013 + uTime * .0021) * .62 + vnoise(p.xz * .0049 - uTime * .004) * .38); f = 1.0 - (1.0 - f) * exp(-min(uFog.z * lay * (.10 + .90 * pat), 2.6)); }
  return mist(mix(col, sky, vec3(pow(f, 1.12), pow(f, 1.03), f) * uFog.w), p);
}
// Rain: darker, glossier ground with puddles in the low spots.
void wetten(inout Surf s, vec3 p, float porous, float flatness){
  if (uWet < .01) return; float pud = smoothstep(.52, .70, vnoise(p.xz * .23) * .6 + vnoise(p.xz * .9 + 7.0) * .25 + flatness * .25) * smoothstep(.93, .995, s.Ng.y) * uWet * flatness;
  s.alb *= mix(1.0, .52, uWet * porous); s.rough = mix(s.rough, s.rough * .42, uWet * (.25 + .75 * flatness)); s.rough = mix(s.rough, .045, pud); vec2 rp = p.xz * 3.0; float rn = hash12(floor(rp)); float rt = fract(uTime * 1.3 + rn), rd = length(fract(rp) - .5); float ring = sin((rd - rt * .5) * 60.0) * smoothstep(.08, 0.0, abs(rd - rt * .5)) * (1.0 - rt); ring *= smoothstep(38.0, 9.0, distance(p, uCam) / uZoom) * smoothstep(.02, .4, uFall.x); s.N = normalize(mix(s.N, vec3(ring * .10, 1.0, ring * .07), pud)); s.spec = mix(s.spec, 1.0, uWet * flatness);
}
// Snow: settles on what faces up, in patches first, then everywhere. hold: how well it stays on this (1 on the ground, less on leaves). Call it after wetten().
float snowNoise(vec3 p, float d){ float n = d < 900.0 ? vnoise(p.xz * .42) * .45 + vnoise(p.xz * 1.9 + 5.0) * .33 + (d < 90.0 ? vnoise(p.xz * 9.0) : .5) * .22 : .5; return d > 200.0 ? mix(n, vnoise(p.xz * .020) * .6 + vnoise(p.xz * .071) * .4, smoothstep(200.0, 900.0, d)) : n; }
float snowLies(float n){ return smoothstep(1.02 - uSnowCover * 1.25, 1.30 - uSnowCover * 1.25, n + .02); }
void snowSkin(inout Surf s, vec3 p, float a, float n, float d){
  gSnow = a; if (a < .01) return; s.alb = mix(s.alb, vec3(.505, .535, .585) * (.86 + .22 * n), a); s.rough = mix(s.rough, .58, a); s.metal *= 1.0 - a; s.trans *= 1.0 - a; s.spec = mix(s.spec, .75, a); s.ao = mix(s.ao, min(1.0, s.ao * 1.15 + .06), a); s.N = normalize(mix(s.N, s.Ng, a * .72)); s.emi *= 1.0 - a * .8;
  if (d < 60.0) { vec2 q = p.xz * 2.2; float e = .05, h = vnoise(q); s.N = normalize(s.N + vec3(h - vnoise(q + vec2(e * 6.0, 0)), 0, h - vnoise(q + vec2(0, e * 6.0))) * .22 * a * smoothstep(60.0, 25.0, d)); if (d < 20.0) { float w = fract(hash12(floor(p.xz * 60.0)) + dot((uCam - p) / d, vec3(1.9, 3.1, 2.3))); gGlit = step(.9962, w) * a * smoothstep(20.0, 5.0, d); } }
}
// Snow that has been driven or walked on. bare: 0 untouched .. 1 down to the ground.
void snowWorn(inout Surf s, vec3 p, float bare){
  if (uSnowCover < .01) return; float d = distance(p, uCam) / uZoom, n = snowNoise(p, d), a = snowLies(n) * smoothstep(0.0, .22, 1.0 - bare + (n - .5) * .55); snowSkin(s, p, a, n, d); gGlit = 0.0; s.alb *= 1.0 - (.08 + .22 * min(bare, 1.0)) * a;
}
// Leaves and needles: the white comes further down the crown, and what shows through is frosted.
void snowLeaf(inout Surf s, vec3 p){
  if (uSnowCover < .01) return; float d = distance(p, uCam) / uZoom, n = vnoise(p.xz * 1.3 + p.y * .9) * .6 + vnoise(p.xy * 3.1 + p.z * 1.7) * .4; s.alb = mix(s.alb, vec3(dot(s.alb, vec3(.3, .6, .1))) * 1.25 + .045, uSnowCover * .5); snowSkin(s, p, smoothstep(.10, .62, s.N.y * .75 + n * .55) * snowLies(n) * .95, n, d);
}
void snowOn(inout Surf s, vec3 p, float hold){
  if (uSnowCover < .01 || hold <= 0.0) return; float d = distance(p, uCam) / uZoom, n = snowNoise(p, d); snowSkin(s, p, smoothstep(.40, .72, s.Ng.y * .6 + s.N.y * .4 + (n - .5) * .5) * snowLies(n) * hold, n, d);
}
`;

/** Call after wetten() on flat wet ground: cars, lamps and shopfronts show up in the water film. */
export const GLSL_WETMIRROR = /* glsl */`void wetMirror(Surf s, vec3 p, vec3 V, float dist){ if (uWet < .05 || uSSRp.x < .5 || dist > 170.0 || gSnow > .7) return; vec3 n = normalize(mix(s.Ng, s.N, .30)), R = reflect(-V, n); R.xz += (hash22(floor(p.xz * 170.0)) - .5) * s.rough * mix(.42, .06, smoothstep(6.0, 60.0, dist)); R.y = abs(R.y) + .01; gRefl = mirrorRay(p, normalize(R), s.rough, .30 + dist * .012); gRefl.a *= smoothstep(170.0, 110.0, dist) * smoothstep(.02, .35, uWet) * (1.0 - gSnow); }
`;
const VS_HEAD = GLSL_COMMON;
export function mat({ vs, fs, uniforms = {}, light = true, ...o }) {
  return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS_HEAD + vs, fragmentShader: GLSL_COMMON + (light ? GLSL_LIGHT : '') + '\nlayout(location = 0) out highp vec4 oCol;\n' + fs, uniforms: { ...U, ...uniforms }, ...o });
}
/** Full-screen pass helper with one shared triangle. */
export class Pass {
  static geo = null; static cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  constructor(fs, uniforms = {}, o = {}) {
    Pass.geo ||= new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); this.u = uniforms;
    this.m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'out vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: GLSL_COMMON + (o.light ? GLSL_LIGHT : '') + 'in vec2 vUv; layout(location = 0) out highp vec4 oCol;\n' + fs, uniforms: { ...U, ...uniforms }, depthTest: false, depthWrite: false, blending: o.blending ?? THREE.NoBlending, transparent: !!o.blending });
    this.mesh = new THREE.Mesh(Pass.geo, this.m); this.mesh.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.mesh); this.scene.matrixWorldAutoUpdate = false;
  }
  render(r, target) { r.setRenderTarget(target); r.render(this.scene, Pass.cam); }
}
export const target = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false, ...o });
