// Puts the weather into the picture: hands every material its wetness, snow, fog and wind, and draws the lightning.
// It only shows what src/game/weather.js decides.
import * as THREE from 'three';
import { mat, U } from './shared.js';
import { clamp, smooth, lerp, rng } from '../core/math.js';

const BOLTS = 3, SEG = 96; // strikes on show at once, pieces each one is made of
const ADD = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
/** The light in the showroom and behind the title: a dry, late afternoon. */
export const STUDIO = { hour: 17.15, air: { cover: .58, cirrus: .5, fog: 0, storm: 0, wind: 1, rain: 0, snow: 0 }, wet: 0, white: 0, flash: 0, strikes: [] };
/** The same place after dark, for work on the lights. */
export const DIM = { ...STUDIO, hour: 21.35, air: { ...STUDIO.air, cover: .22, cirrus: .3 } };

export class WeatherView {
  constructor(engine, world) {
    this.e = engine; this.w = world; this.group = new THREE.Group(); this.now = STUDIO; this.flashes = true; this.seen = new Map();
    // a strike: camera-facing ribbons, three metres wide close by and never thinner than a pixel or two
    const n = BOLTS * SEG, g = this.g = new THREE.BufferGeometry(), at = (k, m) => { const a = new THREE.BufferAttribute(new Float32Array(n * 4 * m), m).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }; this.a = at('position', 3); this.b = at('aB', 3); this.c = at('aC', 4); // other end; side, along, strength, which strike
    const ix = new Uint32Array(n * 6); for (let i = 0; i < n; i++) ix.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6); g.setIndex(new THREE.BufferAttribute(ix, 1)); this.glow = { value: new THREE.Vector3() };
    this.bolt = new THREE.Mesh(g, mat({ ...ADD, side: THREE.DoubleSide, uniforms: { uGlow: this.glow }, vs: `in vec3 aB; in vec4 aC; uniform vec3 uGlow; out vec2 vS; out vec3 vW; void main(){ float k = aC.w < .5 ? uGlow.x : aC.w < 1.5 ? uGlow.y : uGlow.z; vec3 p = position, d = normalize(aB - p) * (aC.y > .5 ? -1.0 : 1.0); float D = distance(p, uCam) / uZoom; vec3 s = normalize(cross(d, uCam - p)); float w = max(2.2, D * .0062) * (.5 + .5 * aC.z); vS = vec2(aC.x, k * aC.z); vW = p; p += s * aC.x * w - d * w * .2 * (aC.y > .5 ? -1.0 : 1.0); gl_Position = k * aC.z < .002 ? vec4(2, 2, 2, 1) : projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fs: `in vec2 vS; in vec3 vW; void main(){ float x = abs(vS.x), thin = max(.19, fwidth(vS.x) * 1.15), core = smoothstep(thin, thin * .3, x) * .19 / thin /* never thinner than a pixel, or it breaks into dots */, halo = pow(1.0 - x, 3.0) * .16; vec3 v = vW - uCam; float L = length(v), e = exp(-uMist.y * max(uCam.y, 0.0)); oCol = vec4((vec3(1.0, .98, 1.1) * core * 26.0 + vec3(.55, .62, 1.2) * halo * 20.0) * vS.y * uEmi * exp(-L * (.00022 + uMist.x * e)), 0.0); }` })); this.bolt.frustumCulled = false; this.bolt.renderOrder = 64; this.bolt.visible = false; this.group.add(this.bolt);
  }
  /** w: a Weather, or STUDIO. cut: be there at once instead of gliding over. */
  show(w, cut) {
    this.now = w; const A = w.air, o = { hour: w.hour, cover: A.cover, cirrus: A.cirrus, rain: A.rain, storm: A.storm, fog: A.fog, snow: A.snow, white: w.white }; if (cut) this.e.setTime(o); else this.e.sky.aim(o);
    U.uWet.value = w.wet; U.uSnowCover.value = w.white; U.uWind.value.z = A.wind; this.e.fx?.weather(A.rain, A.snow, w.wet, w.white);
  }
  /** One jagged way down from the clouds with a few forks, always the same for the same seed. */
  _strike(slot, s) {
    const r = rng(s.seed), P = this.a.array, B = this.b.array, C = this.c.array, y0 = Math.max(0, this.w.terrain(s.x, s.z)); let k = slot * SEG; const end = k + SEG;
    const piece = (p, q, m) => { if (k >= end) return; for (let i = 0; i < 4; i++) { const far = i > 1; P.set(far ? q : p, (k * 4 + i) * 3); B.set(far ? p : q, (k * 4 + i) * 3); C.set([i & 1 ? 1 : -1, far ? 1 : 0, m, slot], (k * 4 + i) * 4); } k++; };
    const run = (p, to, n, wild, m, forks) => { const o = p.slice(); for (let i = 1; i <= n; i++) { const t = i / n, q = [0, 1, 2].map(a => lerp(p[a], to[a], t) + (a === 1 ? .25 : 1) * (r() - .5) * wild * (i === n && forks ? 0 : Math.sin(Math.PI * Math.min(.96, t * .9 + .08)) + .25)); piece(o, q, m * lerp(1, forks ? .85 : .2, t)); if (forks && i > 3 && i < n - 3 && r() < .24) { const a = r() * 6.283, l = 90 + r() * 260; run(q, [q[0] + Math.cos(a) * l, Math.max(y0 + 60, q[1] - l * (.5 + r() * .8)), q[2] + Math.sin(a) * l], 5 + r() * 5 | 0, wild * .5, m * .45, 0); } o.splice(0, 3, ...q); } };
    const top = 1150 + r() * 250, a = r() * 6.283, lean = 120 + r() * 420; run([s.x + Math.cos(a) * lean, top, s.z + Math.sin(a) * lean], [s.x, y0 - 2, s.z], 30, 95, 1, 1); while (k < end) { for (let i = 0; i < 4; i++) C.set([0, 0, 0, slot], (k * 4 + i) * 4); k++; }
    this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = true;
  }
  update() {
    const L = this.flashes ? this.now.strikes : [], G = [0, 0, 0]; for (const [s] of this.seen) if (!L.includes(s)) this.seen.delete(s);
    for (const s of L) { if (!this.seen.has(s)) { const slot = [0, 1, 2].find(i => ![...this.seen.values()].includes(i)); if (slot === undefined) continue; this.seen.set(s, slot); this._strike(slot, s); } G[this.seen.get(s)] = s.power * Math.max(Math.exp(-s.t / .11), s.two && s.t > s.two ? .8 * Math.exp(-(s.t - s.two) / .17) : 0); }
    this.glow.value.fromArray(G); this.bolt.visible = Math.max(...G) > .004; this.top = L.length ? L.reduce((a, b) => b.power * Math.exp(-b.t) > a.power * Math.exp(-a.t) ? b : a) : null;
  }
  /** Under a roof it stays dry, though it can be seen coming down outside: the roofs around this eye (src/world/roofs.js), and the cabin of the cable car next to it. */
  _roofs(p) {
    const R = U.uRoof.value, L = this.w.roofs.near(p.x, p.y, p.z, this._near ||= []), put = (A, B, r) => { A.set(r.x, r.z, r.s, r.c); B.set(r.l, r.b, r.y0, r.y1); }, n = Math.min(L.length, R.length / 2); for (let k = 0; k < n; k++) put(R[k * 2], R[k * 2 + 1], L[k]); U.uRoofN.value = n;
    const C = this.w.cable, lid = this.e.fx?.lid?.value; if (!lid) return; let f = null, m = 18; if (C) for (const q of C.cabins) { const d = Math.hypot(q.x - p.x, q.y + 1.3 - p.y, q.z - p.z); if (d < m) { m = d; f = q; } } if (f) put(...lid, C.constructor.lid(f, this._lid ||= {})); else lid[1].set(0, 0, 0, 0);
  }
  view(i, cam, fr, ctx) {
    // up on the mountain the rain comes down as snow
    const p = cam.position, A = this.now.air, high = smooth(360, 440, p.y), rain = A.rain * (1 - high), snow = Math.max(A.snow, A.rain * high); U.uFall.value.set(rain, snow, clamp(this.now.wet - .35 * this.now.white, 0, 1), A.storm); const T = ctx.tube, mine = this.e.planes?.inside[i], Z = ctx.zoom > 1.5 || (mine && mine.t !== 'cable') ? 0 : T?.in ? 1 - smooth(1, 7, T.a) : 1; U.uRoofN.value = 0; if (this.w.roofs && (rain + snow > .02 || U.uWet.value > .01 || U.uSnowCover.value > .01)) this._roofs(ctx.zoom > 1.5 ? ctx.eye : p); this.e.fx?.fall(rain * Z, snow * Z); /* what falls right in front of a telescope is a blur, and in a tunnel or an aircraft nothing falls */
    const F = U.uFlash.value, s = this.top, f = this.flashes ? this.now.flash : 0; if (s && f > 0) { const x = s.x - p.x, z = s.z - p.z, l = Math.hypot(x, z) || 1; F.set(x / l * .92, .39, z / l * .92, f * lerp(.60, .36, U.uNight.value) / this.e.sky.exposure); } else F.w = 0;
  }
}
export async function install(engine, world) { const v = new WeatherView(engine, world); engine.add(v); engine.weather = v; return v; }
