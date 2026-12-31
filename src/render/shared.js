// Shared uniforms and the GLSL lighting library. Every material in the game includes this,
// so sun, sky, shadows, fog, wetness and night lighting always agree.
import * as THREE from 'three';
import { GLSL_LAND } from '../world/size.js';
import { BLUR } from '../game/glow.js';

const v = value => ({ value });
/** So many cars can have light under them at once; each has BLUR rows in uGlowTex. */
export const GLOWS = 44;
export const U = {
  uMine: v(new THREE.Vector4()), // the aircraft somebody rides in; see MINE in planes.js
  uTime: v(0), uCam: v(new THREE.Vector3()), uEye: v(new THREE.Vector3()), uZoom: v(1), /* through a telescope: where it is pointed at, and how many times nearer that seems. Otherwise the camera itself, and 1 */ uSunDir: v(new THREE.Vector3(.4, .7, .3)), uSunCol: v(new THREE.Color(16, 15, 13)), uSH: v(Array.from({ length: 9 }, () => new THREE.Vector3())),
  uSky: v(null), uSkyLod: v(9), uFog: v(new THREE.Vector4(0.00022, 0.0035, 0, 1)), uShadowMap: v(null), uShadowM: v([0, 1, 2].map(() => new THREE.Matrix4())), uShadowTexel: v(new THREE.Vector4(1 / 4096, 0, 0, 0)), uShadowOn: v(1),
  uTerrSh: v(null), uCloudTex: v(null), uCloud: v(new THREE.Vector4(0, 0, .4, 1)), uNightTex: v(null), uNight: v(0), uWet: v(0), uLamps: v(Array.from({ length: 8 }, () => new THREE.Vector4())), uLampDir: v(Array.from({ length: 8 }, () => new THREE.Vector4())), uLampN: v(0),
  uWind: v(new THREE.Vector3(1, 0.4, 1)), uCarBox: v(Array.from({ length: 12 }, () => new THREE.Vector4())), uCarBoxB: v(Array.from({ length: 12 }, () => new THREE.Vector4())), uCarN: v(0), uCarTop: v(new Float32Array(12)), uNeonP: v(Array.from({ length: 6 }, () => new THREE.Vector4())), uNeonL: v(Array.from({ length: 6 }, () => new THREE.Vector4())), uNeonF: v(Array.from({ length: 6 }, () => new THREE.Vector4())), uNeonC: v(Array.from({ length: 6 }, () => new THREE.Vector4())), uNeonN: v(0), uGlowTex: v(null), uGigP: v(Array.from({ length: 5 }, () => new THREE.Vector4())), uGigD: v(Array.from({ length: 5 }, () => new THREE.Vector4())), uGigC: v(Array.from({ length: 5 }, () => new THREE.Vector4())), uGigN: v(0), uSnowCover: v(0), uEmi: v(1), uSSR: v(null), uSSRm: v(new THREE.Matrix4()), uSSRp: v(new THREE.Vector4()), uCityY: v(0), uSig: v(0),
  // weather. uRoof: the roofs around the eye, two vectors each: middle x, z and the way it runs; half its length and width, from and to which height it keeps dry   uFall: rain, snow in the air, water left by rain, how much of a storm   uMist: fog density at sea level, how it thins out upwards, how brightly the sun lights it, lamps in it   uFlash: where lightning is, how bright right now
  uFall: v(new THREE.Vector4()), uRoof: v(Array.from({ length: 16 }, () => new THREE.Vector4())), uRoofN: v(0), uMist: v(new THREE.Vector4(0, .0118, .1, .05)), uMistCol: v(new THREE.Color(0, 0, 0)), uFlash: v(new THREE.Vector4(0, 1, 0, 0)), uSkyB: v(null), uSkyT: v(1), uGust: v(0), uDug: v(0), uSea: v(new THREE.Vector2(1, 1)), uHgt: v(null), uTubeO: v(new THREE.Vector4()), uTubeT: v(new THREE.Vector4()), uTubeA: v(new THREE.Vector4(10, 6, 10, 4)), uTubeC: v(new THREE.Vector4(1, 1, 1, 100)), uTubeE: v(new THREE.Vector4(1e6, 1e6, 1e6, 1e6)), uTubeG: v(new THREE.Vector4(1e6, 1e6, 0, 0)), uTubeH: v(new THREE.Vector4(.1, .1, .1, .002)), uTubeB: v(new THREE.Vector4(1e6, 1e6, 1, 0)), // uGust: time as the wind counts it, so that flags and rotors speed up without a jump
};

export const GLSL_COMMON = GLSL_LAND + /* glsl */`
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
uniform vec4 uLamps[8], uLampDir[8]; uniform int uLampN; uniform vec4 uCarBox[12], uCarBoxB[12]; uniform int uCarN; uniform vec4 uNeonP[6], uNeonL[6], uNeonF[6], uNeonC[6]; uniform int uNeonN; uniform sampler2D uGlowTex; uniform vec4 uGigP[5], uGigD[5], uGigC[5]; uniform int uGigN; uniform sampler2D uSSR; uniform mat4 uSSRm; uniform vec4 uSSRp; uniform float uCityY;
uniform vec4 uRoof[16]; uniform int uRoofN; float gRoof = 0.0; // how much this pixel is under a roof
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
  vec3 m = mistLight(v / L, E) * (1.0 + 1.5 * b.y); if (uNight > .02) m += texture(uNightTex, landUV(uCam.xz + v.xz * min(1.0, 60.0 / L))).rgb * uNight * uMist.w * e; return mix(col, m, f);
}
// ---- Underground. Materials made with tube: true know where in a tunnel each of their points is; a tunnel's own walls and road say it exactly (tube: 'own').
#ifdef TUBE
in vec2 vTube, vTT; in vec3 vTP; // how far underground, how much daylight reaches there; which way the road runs; metres to the left of its centre line, above it, along it
uniform vec4 uTubeA, uTubeC, uTubeE, uTubeG, uTubeH, uTubeB; uniform float uDug; uniform vec2 uSea;
// uTubeA: wall, height of the lamps, metres between them, how far off the centre   uTubeC: their colour, how strong   uTubeE: where the tunnel and its cave begin and end   uTubeG: the glass part, open side of the cave, style   uTubeH: haze   uTubeB: where the cave has room to stop, and how much wider it is there   uDug: the camera is inside   uSea: daylight under water, how much of it is direct sun
#define gDug vTube.x
#define kWet (uWet * (1.0 - gDug) * (1.0 - gRoof))
#define kSnow (uSnowCover * (1.0 - gDug) * (1.0 - gRoof))
vec3 toTube(vec3 v){ return vec3(v.x * vTT.y - v.z * vTT.x, v.y, v.x * vTT.x + v.z * vTT.y); }
vec3 fromTube(vec3 v){ return vec3(v.x * vTT.y + v.z * vTT.x, v.y, v.z * vTT.y - v.x * vTT.x); }
float span(float s, vec2 e, float k){ return smoothstep(e.x - k, e.x + k, s) * (1.0 - smoothstep(e.y - k, e.y + k, s)); }
vec2 tubeParts(float s){ return vec2(span(s, uTubeE.zw, 5.0), span(s, uTubeG.xy, 2.5)); } // cave, glass
float tubeBay(float s){ return uTubeB.w * smoothstep(uTubeB.x, uTubeB.x + uTubeB.z, s) * (1.0 - smoothstep(uTubeB.y - uTubeB.z, uTubeB.y, s)); }
const vec3 SEA_DAY = vec3(.190, .55, .61), SEA_LED = vec3(.66, .78, .78), WORM = vec3(.10, .52, .80);
const vec3 LINE[3] = vec3[3](vec3(1.5, .62, .13), vec3(.10, .95, 1.10), vec3(0)); // strips of light along the top of the wall panels
vec3 seaLight(){ return SEA_DAY * uSea.x; }
vec3 tubeAmb(vec3 n){
  vec2 w = tubeParts(vTP.z); float b = .5 - .5 * cos(6.28318 * vTP.z / uTubeA.z); vec3 c = (uTubeC.rgb * (.44 - .10 * n.y) * (.86 + .28 * b) + LINE[int(uTubeG.w)] * exp(-abs(vTP.y - 3.5) * 1.1) * smoothstep(uTubeA.x - 6.0, uTubeA.x, abs(vTP.x))) * (1.0 - w.x - w.y);
  if (w.x > 0.0) c += w.x * (uTubeG.w > 1.5 ? vec3(.50, .39, .28) * (.8 - .2 * n.y) : WORM * .16 * (.75 + .5 * n.y) + vec3(.40, .23, .10) * (.62 - .38 * n.y) * exp(-max(abs(vTP.x) - 9.0, 0.0) * .075 - max(vTP.y - 3.0, 0.0) * .13));
  if (w.y > 0.0) c += w.y * (seaLight() * (.62 + .38 * n.y) * 1.5 + SEA_LED * (.34 - .10 * n.y)); return c * uEmi * PI;
}
// What a ray meets in there: roof, walls, road, and the two rows of lamps
vec3 skyOut(vec3 d, float lod);
vec3 tubeSky(vec3 R, float rough){
  vec3 P = vTP, d = toTube(R), C = uTubeC.rgb; vec2 w = tubeParts(P.z); float W = uTubeA.x, H = uTubeA.y, D = uTubeA.z, tx = ((d.x > 0.0 ? W : -W) - P.x) / (abs(d.x) < 1e-3 ? 1e-3 : d.x), ty = ((d.y > 0.0 ? H + .5 : -.05) - P.y) / (abs(d.y) < 1e-3 ? 1e-3 : d.y), t = clamp(min(abs(tx), abs(ty)), 0.0, 300.0); vec3 q = P + d * t;
  float bay = .5 - .5 * cos(6.28318 * q.z / D); vec3 c = C * (abs(ty) < abs(tx) ? d.y < 0.0 ? .035 : .10 : mix(.30, .14, saturate(q.y / H))) * (.75 + .5 * bay * exp(-t * .01));
  if (d.y > 0.0) { float tl = (H - .2 - P.y) / max(d.y, 1e-3); if (tl > 0.0 && tl < abs(tx) + 1.0) { vec3 l = P + d * tl; float b = .06 + rough * tl * .8, g = min(b, D * .5); vec2 e = vec2(abs(abs(l.x) - uTubeA.w) - .20, abs(mod(l.z, D) - .5 * D) - .80); c += C * 24.0 * smoothstep(b, -b, e.x) * smoothstep(g, -g, e.y) * (.20 / (.20 + b)) * mix(1.0, .55, saturate(g * .3)) * exp(-tl * .010); } }
  c = mix(c, uTubeH.rgb, 1.0 - exp(-t * .006)); if (w.x > 0.0) c = mix(c, uTubeG.w > 1.5 ? vec3(.16, .11, .07) * (d.y > 0.0 ? 1.0 : .4) : d.y > 0.0 ? WORM * (.05 + .16 * smoothstep(.2, .8, d.y)) : vec3(.012, .012, .014), w.x);
  if (w.y > 0.0) { float rib = mix(smoothstep(.962, .992, .5 - .5 * cos(6.28318 * q.z / 8.0)), .09, smoothstep(.6, 3.4, rough * t)); c = mix(c, d.y > -.05 ? seaLight() * (.35 + 1.5 * d.y * d.y) + SEA_LED * rib * .9 : seaLight() * .10, w.y); }
  c *= uEmi; float o = max(uTubeE.x - q.z, q.z - uTubeE.y); return o > -4.0 ? mix(c, skyOut(vec3(R.x, abs(R.y) + .05, R.z), 3.0 + rough * 5.0) * .8, smoothstep(-4.0, 8.0, o)) : c; // and daylight beyond the mouth
}
#else
#define gDug 0.0
#define kWet (uWet * (1.0 - gRoof))
#define kSnow (uSnowCover * (1.0 - gRoof))
#endif
vec3 skyOut(vec3 d, float lod){ return mistSky(skyPano(d, lod), d); }
vec3 skyAmb(vec3 n){
  return (uFlash.w > 0.0 ? BOLT * uFlash.w * (.5 + 2.2 * saturate(dot(n, uFlash.xyz) * .6 + n.y * .4)) : vec3(0)) + max(vec3(0), uSH[0] + uSH[1] * n.y + uSH[2] * n.z + uSH[3] * n.x + uSH[4] * (n.x * n.y) + uSH[5] * (n.y * n.z) + uSH[6] * (3.0 * n.z * n.z - 1.0) + uSH[7] * (n.x * n.z) + uSH[8] * (n.x * n.x - n.y * n.y));
}
#ifdef TUBE
vec3 skyAt(vec3 d, float lod){ if (gDug < .001) return skyOut(d, lod); vec3 c = tubeSky(d, pow(lod / uSkyLod, 2.0)); return gDug > .999 ? c : mix(skyOut(d, lod), c, gDug); }
vec3 ambient(vec3 n){ if (gDug < .001) return skyAmb(n); vec3 c = tubeAmb(n) + skyAmb(n) * vTube.y * .55; return gDug > .999 ? c : mix(skyAmb(n), c, gDug); }
#else
#define skyAt skyOut
#define ambient skyAmb
#endif
float cloudShade(vec3 p){
  vec2 q = (p.xz + uSunDir.xz / max(uSunDir.y, .12) * (1200.0 - p.y)) * .000085 + uCloud.xy; float c = texture(uCloudTex, q).r * .74 + texture(uCloudTex, q * 2.3 + .37).r * .26;
  return mix(1.0, .22, smoothstep(.93 - uCloud.z, 1.16 - uCloud.z, c) * uCloud.w) * (uMist.x > 1e-5 ? exp(-uMist.x / (uMist.y * max(uSunDir.y, .10)) * exp(-uMist.y * max(p.y, 0.0))) : 1.0);
}
float terrainShade(vec3 p){ if (gDug > .995) return 0.0; vec2 t = texture(uTerrSh, landUV(p.xz)).rg; return mix(1.0, smoothstep(-.6, 1.4, p.y - (t.r * 720.0 - 60.0) + t.g * 6.0), uShadowOn) * (1.0 - gDug); }
float pcf(vec3 c, float r){
  vec2 t = uShadowTexel.xx * r; float s = 0.0;
  s += texture(uShadowMap, c + vec3(-.94, -.40, 0) * vec3(t, 0)); s += texture(uShadowMap, c + vec3(.95, -.77, 0) * vec3(t, 0)); s += texture(uShadowMap, c + vec3(-.09, -.93, 0) * vec3(t, 0)); s += texture(uShadowMap, c + vec3(.34, .29, 0) * vec3(t, 0));
  s += texture(uShadowMap, c + vec3(-.92, .46, 0) * vec3(t, 0)); s += texture(uShadowMap, c + vec3(-.24, 1.0, 0) * vec3(t, 0)); s += texture(uShadowMap, c + vec3(.97, .28, 0) * vec3(t, 0)); s += texture(uShadowMap, c + vec3(.44, -.97, 0) * vec3(t, 0)); s += texture(uShadowMap, c); return s / 9.0;
}
// Three cascades live in a 2x2 atlas.
float cascades(vec3 p, vec3 n){
  if (uShadowOn < .5 || gDug > .995) return 1.0; float nl = saturate(dot(n, uSunDir)), sl = sqrt(1.0 - nl * nl);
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
#ifdef TUBE
// The lamps overhead: the two nearest of each row do the work, the rest is in tubeAmb(). In a cave there are low lights along the kerb instead.
vec3 tubeRow(Surf q, vec3 P, vec3 v, vec2 X, float H, float D, vec3 C, float down){
  vec3 o = vec3(0); float z0 = (floor(P.z / D) + .5) * D; for (int i = 0; i < 6; i++) { vec3 L = vec3((i < 3 ? X.x : -X.y) - P.x, H - P.y, z0 + float(i % 3 - 1) * D - P.z); float w = 1.0 - smoothstep(D, D * 1.5, abs(L.z)); if (w <= 0.0) continue; float r2 = dot(L, L) + .05, r = sqrt(r2); L /= r; float f = mix(1.0, max(L.y, 0.0), down); o += direct(q, v, L, C * w * f / r2); } return o;
}
vec3 tubeLamps(Surf s, vec3 V){
  Surf q = s; q.N = toTube(s.N); vec3 v = toTube(V); vec2 w = tubeParts(vTP.z); vec3 o = vec3(0); float b = 1.0 - w.x - w.y;
  if (b > .01) o += tubeRow(q, vTP, v, uTubeA.ww, uTubeA.y, uTubeA.z, uTubeC.rgb * uTubeC.w * b, 1.0);
  if (w.x > .01) { vec2 X = vec2(uTubeA.x - .15) + vec2(max(uTubeG.z, 0.0), max(-uTubeG.z, 0.0)) * tubeBay(vTP.z); o += uTubeG.w > 1.5 ? tubeRow(q, vTP, v, X, 4.2, 12.0, vec3(1.0, .80, .56) * 115.0 * w.x, .4) : tubeRow(q, vTP, v, X, .82, 8.0, vec3(1.0, .60, .26) * 11.0 * w.x, 0.0); }
  if (w.y > .01) { float z = vTP.z; o += (direct(q, v, vec3(0, 1, 0), seaLight() * 3.2) * (.7 + .6 * vnoise(vTP.xz * .55 + vec2(uTime * .45, -uTime * .3)) * smoothstep(.25, .75, vnoise(vTP.xz * .9 - uTime * .5))) + tubeRow(q, vTP, v, vec2(9.6), 5.0, 8.0, SEA_LED * 32.0, .3)) * w.y; }
  return o * uEmi;
}
#endif
vec3 lamps(Surf s, vec3 p, vec3 V){
  vec3 o = vec3(0); if (max(uNight, gDug) < .02) return o; float own = mix(1.0, uEmi * .8, gDug); /* headlights: in a lit tunnel they add little */
  for (int i = 0; i < uLampN; i++) { vec3 d = uLamps[i].xyz - p; float r2 = dot(d, d), rng = uLamps[i].w; if (r2 > rng * rng) continue; float r = sqrt(r2); vec3 L = d / r; float c = dot(-L, uLampDir[i].xyz), cone = smoothstep(uLampDir[i].w, mix(uLampDir[i].w, 1.0, .55), c); if (cone <= 0.0) continue; float f = 1.0 - r / rng; o += direct(s, V, L, vec3(1.0, .94, .82) * 3.7 * (rng / 95.0) * cone * f * f * (.12 + .88 * smoothstep(1.0, 13.0, r)) * own); }
  /* spotlights at the car show. uGigP: where, how far   uGigD: which way, how wide (cosine)   uGigC: colour */ for (int i = 0; i < uGigN; i++) { vec3 d = uGigP[i].xyz - p; float r2 = dot(d, d), rng = uGigP[i].w; if (r2 > rng * rng) continue; float r = sqrt(r2); vec3 L = d / r; float cone = smoothstep(uGigD[i].w, mix(uGigD[i].w, 1.0, .5), dot(-L, uGigD[i].xyz)); if (cone <= 0.0) continue; float f = 1.0 - r / rng; o += direct(s, V, L, uGigC[i].rgb * cone * f * (1.0 - gDug)); }
#ifdef TUBE
  if (gDug > .001) o += tubeLamps(s, V) * gDug; if (gDug > .995) return o;
#endif
  vec3 nl = texture(uNightTex, landUV(p.xz)).rgb * exp(-max(gHt - 4.5, 0.0) * .17); o += s.alb * (1.0 - s.metal * .7) * nl * .15 * uNight * (.16 + .84 * saturate(s.N.y * .75 + .25)) * s.ao * (1.0 - gDug); return o;
}
// Underglow: a ring of light strips tucked under a car's sills and bumpers, shining on whatever is really there.
// uNeonP: ground point below the car, strip height   uNeonL / uNeonF: its left and forward, half width / half length of the ring   uNeonC: how strong, and in w the first of its rows in uGlowTex
// uGlowTex: what every light of the strips shows right now (src/game/glow.js), once round the car from the middle of the front bumper by way of the left side. Each row is more blurred than the one before.
vec3 strip(vec2 e, vec2 b, float row, float r){ float h = b.x + b.y, u = abs(e.y) > b.y - .001 ? (e.y > 0.0 ? e.x : 2.0 * h - e.x) : e.x > 0.0 ? h - e.y : 3.0 * h + e.y; vec3 c = textureLod(uGlowTex, vec2(u / (4.0 * h), (row + .5 + clamp(log2(r * 6.25), 0.0, ${BLUR - 1}.0)) / ${GLOWS * BLUR}.0), 0.0).rgb; return c * c * 2.0; }
vec3 neon(Surf s, vec3 p){
  vec3 o = vec3(0); for (int i = 0; i < uNeonN; i++) {
    vec3 d = p - uNeonP[i].xyz; if (dot(d, d) > 90.0) continue; vec3 X = uNeonL[i].xyz, Z = uNeonF[i].xyz, Y = cross(Z, X); vec3 l = vec3(dot(d, X), dot(d, Y), dot(d, Z)); vec2 b = vec2(uNeonL[i].w, uNeonF[i].w), q = abs(l.xz) - b, g = vec2(l.x < 0.0 ? -1.0 : 1.0, l.z < 0.0 ? -1.0 : 1.0);
    vec2 e = max(q.x, q.y) > 0.0 ? clamp(l.xz, -b, b) : q.x > q.y ? vec2(g.x * b.x, l.z) : vec2(l.x, g.y * b.y); // nearest point of the ring
    vec3 D = vec3(e.x - l.x, uNeonP[i].w - l.y, e.y - l.z); float r2 = dot(D, D) + .012, r = sqrt(r2); vec3 L = (X * D.x + Y * D.y + Z * D.z) / r; float w = smoothstep(1.9, .35, r) * smoothstep(4.0 * uNeonP[i].w, 1.4 * uNeonP[i].w, l.y); /* the floor keeps it out of the cabin */ if (w < .002) continue;
    vec3 c = strip(e, b, uNeonC[i].w, r); if (max(q.x, q.y) < 0.0) { /* below the car the colours of the strips next to each other run together, in the corners and in the middle, or there would be hard edges */ float k = abs(q.x - q.y), m = q.x > q.y ? .5 - .5 * smoothstep(0.0, .6, abs(l.x) / b.x) : 0.0; if (m > 0.0) c = mix(c, strip(vec2(-e.x, e.y), b, uNeonC[i].w, r), m); if (k < .45) c = mix(c, strip(q.x > q.y ? vec2(l.x, g.y * b.y) : vec2(g.x * b.x, l.z), b, uNeonC[i].w, r), .5 - .5 * smoothstep(0.0, .45, k)); }
    o += c * uNeonC[i].rgb * w * (saturate(dot(s.N, L)) / r + .10 * saturate(.6 - .4 * dot(s.N, Y)) * exp(-3.2 * max(l.y, 0.0)) * step(.02, l.y)); // straight light, plus a little thrown back up by the road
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
#ifdef TUBE
  if (gDug > .5) { float a = min(vTP.z - uTubeE.x, uTubeE.y - vTP.z), D = distance(p, uCam); vec2 w = tubeParts(vTP.z); col = mix(col, mix(uTubeH.rgb, seaLight() * .30 + .02, w.y) * mix(1.0, .10, w.x) * uEmi, 1.0 - exp(-uTubeH.w * (uDug > .5 ? D : min(D, max(a, 0.0))) * (1.0 - .6 * w.x))); if (uDug > .5) return col; }
#endif
  vec3 d = p - uCam; float l = length(d); vec3 v = d / max(l, 1e-3); float k = uFog.y, h0 = exp(-max(uCam.y, 0.0) * k), t = v.y * l * k, w = abs(t) > 1e-3 ? (1.0 - exp(-t)) / t : 1.0, od = uFog.x * l * h0 * w;
  float f = 1.0 - exp(-od); vec3 sky = skyPano(normalize(vec3(v.x, max(v.y, 0.0) + .035, v.z)), uSkyLod - 4.0);
  if (uFog.z > 0.0 && v.y < 0.0) { // dawn: mist in the low places, seen from the heights
    float lay = max(exp(-max(p.y, 0.0) * .019) - exp(-uCam.y * .019), 0.0) * 53.0 / max(-v.y, .055), pat = smoothstep(.34, .74, vnoise(p.xz * .0013 + uTime * .0021) * .62 + vnoise(p.xz * .0049 - uTime * .004) * .38); f = 1.0 - (1.0 - f) * exp(-min(uFog.z * lay * (.10 + .90 * pat), 2.6)); }
  return mist(mix(col, sky, vec3(pow(f, 1.12), pow(f, 1.03), f) * uFog.w), p);
}
// Under a roof it stays dry; at its edge a little is blown in. src/world/roofs.js has the list, render/weather.js picks the ones near the eye.
float roofed(vec3 p){ float k = 0.0; for (int i = 0; i < uRoofN; i++) { vec4 A = uRoof[i * 2], B = uRoof[i * 2 + 1]; if (p.y < B.z || p.y > B.w) continue; vec2 r = p.xz - A.xy, q = B.xy - abs(vec2(dot(r, A.zw), r.x * A.w - r.y * A.z)); k = max(k, smoothstep(-.1, .55, min(q.x, q.y))); } return k; }
// Rain: darker, glossier ground with puddles in the low spots.
void wetten(inout Surf s, vec3 p, float porous, float flatness){
  if (uWet < .01) return; if (uRoofN > 0) gRoof = roofed(p); if (kWet < .01) return; float pud = smoothstep(.52, .70, vnoise(p.xz * .23) * .6 + vnoise(p.xz * .9 + 7.0) * .25 + flatness * .25) * smoothstep(.93, .995, s.Ng.y) * kWet * flatness;
  s.alb *= mix(1.0, .52, kWet * porous); s.rough = mix(s.rough, s.rough * .42, kWet * (.25 + .75 * flatness)); s.rough = mix(s.rough, .045, pud); vec2 rp = p.xz * 3.0; float rn = hash12(floor(rp)); float rt = fract(uTime * 1.3 + rn), rd = length(fract(rp) - .5); float ring = sin((rd - rt * .5) * 60.0) * smoothstep(.08, 0.0, abs(rd - rt * .5)) * (1.0 - rt); ring *= smoothstep(38.0, 9.0, distance(p, uCam) / uZoom) * smoothstep(.02, .4, uFall.x); s.N = normalize(mix(s.N, vec3(ring * .10, 1.0, ring * .07), pud)); s.spec = mix(s.spec, 1.0, kWet * flatness);
}
// Snow: settles on what faces up, in patches first, then everywhere. hold: how well it stays on this (1 on the ground, less on leaves). Call it after wetten().
float snowNoise(vec3 p, float d){ float n = d < 900.0 ? vnoise(p.xz * .42) * .45 + vnoise(p.xz * 1.9 + 5.0) * .33 + (d < 90.0 ? vnoise(p.xz * 9.0) : .5) * .22 : .5; return d > 200.0 ? mix(n, vnoise(p.xz * .020) * .6 + vnoise(p.xz * .071) * .4, smoothstep(200.0, 900.0, d)) : n; }
float snowLies(float n){ return smoothstep(1.02 - uSnowCover * 1.25, 1.30 - uSnowCover * 1.25, n + .02); }
void snowSkin(inout Surf s, vec3 p, float a, float n, float d){
  if (uRoofN > 0) gRoof = roofed(p); a *= (1.0 - gDug) * (1.0 - gRoof); gSnow = a; if (a < .01) return; s.alb = mix(s.alb, vec3(.505, .535, .585) * (.86 + .22 * n), a); s.rough = mix(s.rough, .58, a); s.metal *= 1.0 - a; s.trans *= 1.0 - a; s.spec = mix(s.spec, .75, a); s.ao = mix(s.ao, min(1.0, s.ao * 1.15 + .06), a); s.N = normalize(mix(s.N, s.Ng, a * .72)); s.emi *= 1.0 - a * .8;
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
export const GLSL_WETMIRROR = /* glsl */`void wetMirror(Surf s, vec3 p, vec3 V, float dist){ if (kWet < .05 || uSSRp.x < .5 || dist > 170.0 || gSnow > .7) return; vec3 n = normalize(mix(s.Ng, s.N, .30)), R = reflect(-V, n); R.xz += (hash22(floor(p.xz * 170.0)) - .5) * s.rough * mix(.42, .06, smoothstep(6.0, 60.0, dist)); R.y = abs(R.y) + .01; gRefl = mirrorRay(p, normalize(R), s.rough, .30 + dist * .012); gRefl.a *= smoothstep(170.0, 110.0, dist) * smoothstep(.02, .35, kWet) * (1.0 - gSnow); }
`;
const VS_HEAD = GLSL_COMMON;
/** For things that move about: where they are in the tunnel around this view. uTubeO: a place on its road, and how far along that is   uTubeT: which way the road runs there, how much it bends, how steep it is. */
const VS_TUBE = /* glsl */`uniform vec4 uTubeO, uTubeT, uTubeE; uniform highp sampler2D uHgt; out vec2 vTube, vTT; out vec3 vTP;
void tubeAt(vec3 p){
  vTube = vec2(0); vTT = vec2(0, 1); vTP = vec3(0); if (abs(uTubeT.x) + abs(uTubeT.y) < .5) return; vec2 q = landPx(p.xz); ivec2 i = ivec2(q); vec2 f = q - vec2(i);
  float g = mix(mix(texelFetch(uHgt, i, 0).r, texelFetch(uHgt, i + ivec2(1, 0), 0).r, f.x), mix(texelFetch(uHgt, i + ivec2(0, 1), 0).r, texelFetch(uHgt, i + ivec2(1, 1), 0).r, f.x), f.y), dug = max(step(p.y, -2.5), smoothstep(1.0, 4.0, g - p.y)); if (dug <= 0.0) return;
  vec2 r = p.xz - uTubeO.xz; float al = dot(r, uTubeT.xy), la = r.x * uTubeT.y - r.y * uTubeT.x, k = uTubeT.z, s = al, u = la; if (abs(k) > 1e-4) { s = atan(k * al, 1.0 - k * la) / k; u = (1.0 - length(vec2(k * al, 1.0 - k * la))) / k; } float c = cos(k * s), n = sin(k * s); vTT = vec2(uTubeT.x * c + uTubeT.y * n, uTubeT.y * c - uTubeT.x * n);
  vTP = vec3(u, p.y - uTubeO.y - uTubeT.w * s, uTubeO.w + s); float a = min(vTP.z - uTubeE.x, uTubeE.y - vTP.z); vTube = vec2(dug, exp(-max(a, 0.0) / 14.0));
}
`;
/** tube: true for what may be driven or carried into a tunnel (its vertex shader has to set vW), 'own' for the tunnels themselves, which fill vTube, vTP and vTT on their own. */
export function mat({ vs, fs, uniforms = {}, light = true, tube, defines, ...o }) {
  if (tube) { defines = { ...defines, TUBE: 1 }; if (tube !== 'own') { const k = vs.lastIndexOf('}'); vs = VS_TUBE + vs.slice(0, k) + ' tubeAt(vW); ' + vs.slice(k); } else vs = 'out vec2 vTube, vTT; out vec3 vTP;\n' + vs; }
  return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS_HEAD + vs, fragmentShader: GLSL_COMMON + (light ? GLSL_LIGHT : '') + '\nlayout(location = 0) out highp vec4 oCol;\n' + fs, uniforms: { ...U, ...uniforms }, ...(defines ? { defines } : {}), ...o });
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
