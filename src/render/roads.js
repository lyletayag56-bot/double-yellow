// Road surfaces: one ribbon mesh per map cell, lane paint and wear drawn analytically in metres.
import * as THREE from 'three';
import { mat, GLSL_WETMIRROR } from './shared.js';
import { GLSL_GROUND } from './terrain.js';
import { lerp, hypot2 } from '../core/math.js';
const TYPE = { highway: 0, main: 1, pass: 1, dirt: 2, street: 3, circuit: 4, runway: 5 };

/** Twice the cross-sections, placed on a Catmull-Rom curve through the simulation's points. */
function refine(r) {
  const K = 2, n = r.closed ? r.n * K : (r.n - 1) * K + 1, o = Object.create(r), A = () => new Float32Array(n), c = (a, i, t) => { const p0 = a[r.prev(i)], p1 = a[i], j = r.next(i), p2 = a[j], p3 = a[r.next(j)]; return .5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t); };
  for (const k of ['x', 'y', 'z']) { o[k] = A(); for (let i = 0; i < n; i++) o[k][i] = c(r[k], i / K | 0, i % K / K); } for (const k of ['bank', 'tx', 'tz', 'wl', 'wr']) { o[k] = A(); for (let i = 0; i < n; i++) { const a = i / K | 0; o[k][i] = lerp(r[k][a], r[k][r.next(a)], i % K / K); } } o.s = A(); for (let i = 0; i < n; i++) { const a = i / K | 0, t = i % K / K; o.s[i] = lerp(r.s[a], r.closed && a === r.n - 1 ? r.length : r.s[r.next(a)], t); } o.br = new Uint8Array(n); for (let i = 0; i < n; i++) o.br[i] = r.br[i / K | 0]; o.n = n; o.src = r; o.K = K;
  o.next = i => i + 1 < n ? i + 1 : r.closed ? 0 : n - 1; o.prev = i => i > 0 ? i - 1 : r.closed ? n - 1 : 0; return o;
}

export function buildRoads(world, tex) {
  const cells = new Map(), C = 640, city = world.city;
  for (const r0 of world.roads) {
    const r = refine(r0), n = r.closed ? r.n : r.n - 1, T = TYPE[r.type], open = new Float32Array(r.n * 2).fill(1), cut = new Uint8Array(r.n);
    // edge lines stop where a side road joins
    for (const nd of world.nodes) for (const o of nd.on) if (o.r === r0 && nd.on.length > 1 && !nd.city) for (const m of nd.on) if (m.r !== r0 && nd.major === r0) { const k = m.i < 3 ? Math.min(8, m.r.n - 1) : Math.max(0, m.r.n - 9), side = (m.r.x[k] - r0.x[o.i]) * r0.tz[o.i] - (m.r.z[k] - r0.z[o.i]) * r0.tx[o.i] > 0 ? 0 : 1; for (let q = -5; q <= 5; q++) { const oi = o.i * 2, i = r.closed ? (oi + q + r.n) % r.n : Math.min(r.n - 1, Math.max(0, oi + q)); open[i * 2 + side] = 0; } }
    if (r.type === 'street' || r.name === 'coast') for (let i = 0; i < r.n; i++) { if (r.name !== 'coast' || (r.x[i] > city.xs[0] - 20 && r.x[i] < city.xs[6] + 20 && Math.abs(r.z[i] - 1560) < 4)) { const alongX = Math.abs(r.tx[i]) > .5; if (alongX ? city.xs.some(x => Math.abs(x - r.x[i]) < city.hs + 3) : city.zs.some(z => Math.abs(z - r.z[i]) < (z === 1560 ? city.hb : city.hs) + 3)) cut[i] = 1; } }
    const minor = !r.closed && r.type !== 'street' && r.type !== 'runway', ends = {}; if (minor) for (const e of [0, r.n - 1]) { const nd = world.nodes.find(q => q.on.some(o => o.r === r0 && o.i * 2 === e) && q.major && q.major !== r0); if (nd) ends[e] = nd; }
    for (let a = 0; a < n; a += 48) {
      const b = Math.min(n, a + 48), key = Math.floor(r.x[a] / C) * 100 + Math.floor(r.z[a] / C); let c = cells.get(key); if (!c) cells.set(key, c = { p: [], n: [], uv: [], f: [], ix: [] }); const base = c.p.length / 3, COL = 9;
      for (let q = a; q <= b; q++) {
        const i = q % r.n, wl = r.wl[i], wr = r.wr[i], deck = r.br[i]; let lx = r.tz[i], lz = -r.tx[i], sh = 1; const s = q >= r.n ? r.length : r.s[i];
        // the end of a side road lines up with the edge of the road it meets
        let pull = 0, under = null; for (const e in ends) { if (Math.abs(i - e) < 34) under = ends[e]; const d = Math.abs(i - e) / 2; if (d < 5) { const nd = ends[e], m = nd.major, k = nd.majorI, w = (1 - d / 5) ** 1.5; let mx = m.tx[k], mz = m.tz[k]; if (mx * lx + mz * lz < 0) { mx = -mx; mz = -mz; } lx = lerp(lx, mx, w); lz = lerp(lz, mz, w); const l = hypot2(lx, lz); lx /= l; lz /= l; pull = Math.max(0, m.hw - .5 - d * 4); sh = d < m.hw / 4 + 1 ? 0 : 1; } }
        const dir = i < r.n / 2 ? 1 : -1, cx = r.x[i] + r.tx[i] * pull * dir, cz = r.z[i] + r.tz[i] * pull * dir, lat = [wl + 2.3, wl + .95, wl, wl * .5, 0, -wr * .5, -wr, -wr - .95, -wr - 2.3], up = new THREE.Vector3(), t = new THREE.Vector3(r.tx[i], (r.y[r.next(i)] - r.y[r.prev(i)]) / 4, r.tz[i]);
        up.crossVectors(t, new THREE.Vector3(lx, -r.bank[i], lz)).normalize();
        for (let m = 0; m < COL; m++) { let u = lat[m], y = r.y[i] - u * r.bank[i]; const out = m === 0 || m === 8, shd = m === 1 || m === 7; if (deck) { if (out || shd) u = Math.sign(u) * (Math.abs(u) > r.hw ? r.hw + .45 : Math.abs(u)); } else { if (shd) y -= .06; if (out) y = sh ? Math.max(Math.min(world.terrain(cx + lx * u, cz + lz * u) - .30, y - .30), y - 1.1) : y - .35; } if (under) { const M = under.major, vx = cx + lx * u, vz = cz + lz * u; let D = 1e9; for (let g = -26; g <= 26; g++) { const k = under.majorI + g, q = M.closed ? (k + M.n) % M.n : Math.max(0, Math.min(M.n - 1, k)), a = M.tx[q], b = M.tz[q], ex = vx - M.x[q], ez = vz - M.z[q]; if (Math.abs(ex * a + ez * b) < 3.2) D = Math.min(D, Math.abs(ex * b - ez * a)); } y -= .045 * Math.max(0, Math.min(1, (M.hw - D) / 1.5)); } /* tucked under the road it joins */ c.p.push(cx + lx * u, y, cz + lz * u); c.n.push(up.x, up.y, up.z); c.uv.push(u, s); c.f.push(T, u >= 0 ? wl : wr, (u >= 0 ? open[i * 2] : open[i * 2 + 1]) * (r.closed ? 1 : Math.min(1, Math.abs(q - (i < r.n / 2 ? 0 : r.n - 1)) / 6 + (minor && !ends[i < r.n / 2 ? 0 : r.n - 1] ? 1 : 0))), deck ? 1 : 0); }
      }
      for (let q = 0; q < b - a; q++) { if (cut[(a + q) % r.n] || cut[(a + q + 1) % r.n]) continue; for (let m = 0; m < COL - 1; m++) { const o = base + q * COL + m; c.ix.push(o, o + 1, o + COL, o + 1, o + COL + 1, o + COL); } }
    }
  }
  const material = mat({ alphaToCoverage: true, uniforms: { uDetC: { value: tex.detC }, uDetN: { value: tex.detN } }, side: THREE.DoubleSide,
    vs: /* glsl */`in vec2 aUv; in vec4 aRoad; out vec3 vW, vNg; out vec2 vR; flat out float vT; out vec3 vI; void main(){ vW = position; vNg = normal; vR = aUv; vT = aRoad.x; vI = aRoad.yzw; vec4 m = viewMatrix * vec4(position, 1.0); m.xyz *= 1.0 - (.0005 + min(-m.z, 1600.0) * .0000050); gl_Position = projectionMatrix * m; }`,
    fs: GLSL_GROUND + GLSL_WETMIRROR + /* glsl */`in vec3 vW, vNg; in vec2 vR; flat in float vT; in vec3 vI;
    float ln(float x, float c, float w){ float a = fwidth(x) * .75; return saturate((w + a - abs(x - c)) / (2.0 * a)) * min(1.0, w * 2.2 / max(a, 1e-4)); }
    float dash(float s, float on, float per){ float a = fwidth(s); float f = abs(mod(s, per) - on * .5); return mix(saturate((on * .5 + a - f) / (2.0 * a + 1e-4)), on / per, smoothstep(per * .3, per * .8, a)); }
    void main(){
      float u = vR.x, s = vR.y, au = abs(u), w = vI.x, hw = w; vec3 V = uCam - vW; float dist = length(V); V /= dist; vec3 Ng = normalize(vNg); if (Ng.y < 0.0) Ng = -Ng; float ne = vnoise(vW.xz * 1.7), nb = vnoise(vW.xz * .13), nf = vnoise(vW.xz * 7.0); int T = int(vT + .5); vec3 c, n, alb; vec2 q; float cov = 1.0, rough = .86, paint = 0.0; vec3 pc = vec3(.78); float por = .9;
      if (T == 2) { q = vW.xz * .34; tap(3.0, q, dFdx(q), dFdy(q), nb, c, n); float rut = max(exp(-pow((au - 1.35) * 1.9, 2.0)), .8 * exp(-pow((au - 3.9) * 1.6, 2.0))); alb = vec3(.205, .150, .098) * c * 2.0 * mix(.86, 1.16, rut) * (.82 + .36 * nb); float mid = smoothstep(.62, .2, au + (ne - .5) * .7) + smoothstep(w - 1.3, w + .4, au + (ne - .5) * 1.5); alb = mix(alb, vec3(.115, .125, .048) * (.6 + c.g), saturate(mid) * .55); cov = smoothstep(w + 1.2, w - .1, au + (ne - .5) * 1.6 + (nf - .5) * .6); rough = .95; }
      else {
        q = vW.xz * .62; tap(10.0, q, dFdx(q), dFdy(q), nb, c, n); vec2 q2 = vW.xz * .055; vec3 cr = textureGrad(uDetC, vec3(q2, 7.0), dFdx(q2), dFdy(q2)).rgb; float age = T == 4 || T == 5 ? .15 : T == 0 ? .5 : .9; float crack = smoothstep(.30, .12, cr.g) * age * smoothstep(.35, .62, nb);
        float base = T == 4 ? .042 : T == 3 ? .060 : mix(.052, .078, nb); alb = vec3(base, base * .985, base * .96) * mix(vec3(1), c * 2.0, .75); alb *= .88 + .24 * vnoise(vec2(u * .6, s * .017)); float lane = T == 0 ? 3.5 : T == 3 ? 3.2 : 3.1, lw = T == 0 ? (hw - .6) / 3.0 : T == 3 ? 3.7 : (hw - .42) * .5, lc = T == 4 || T == 5 ? 2.6 : (min(floor(au / lw), T == 0 ? 2.0 : 1.0) + .5) * lw; float tk = exp(-pow((abs(au - lc) - .78) * 2.6, 2.0)); alb *= 1.0 - .17 * tk * (.6 + .8 * vnoise(vec2(u * 2.0, s * .05))); rough = mix(.84, .70, tk); alb *= 1.0 - .75 * crack; float patchy = smoothstep(.70, .72, vnoise(floor(vec2(s * .09, u * .33 + 8.0)) * 3.7)) * age; alb *= mix(1.0, .72, patchy * .8);
        float o = vI.y, wear = smoothstep(.10, .55, ne * .55 + nf * .45 + .22 - age * .10); vec3 yel = vec3(.80, .47, .035), wht = vec3(.74, .74, .70);
        if (T == 0) { float y2 = ln(au, .17, .075); paint = y2; pc = yel; float d = (ln(au, lw, .07) + ln(au, lw * 2.0, .07)) * dash(s, 3.0, 12.0); float e = ln(au, hw - .55, .08) * o; if (d + e > paint) { paint = min(1.0, d + e); pc = wht; } }
        else if (T == 1) { paint = ln(au, .16, .065) * step(.5, vI.y + 1.0); pc = yel; float e = max(ln(au, hw - .42, .07) * o, ln(au, lw, .06) * dash(s, 3.0, 12.0)); if (e > paint) { paint = e; pc = wht; } }
        else if (T == 3) { paint = ln(au, .13, .055); pc = yel; float e = max(ln(au, 3.7, .06) * dash(s + .6, 2.4, 8.0), ln(au, hw - 2.4, .05)); if (e > paint) { paint = e; pc = wht; } }
        else if (T == 4) { float e = ln(au, hw - .22, .13); paint = e; pc = wht; float k = smoothstep(hw - .05, hw, au); if (k > 0.0 && au < hw + 1.05) { float z = step(.5, fract(s / 3.2)); alb = mix(alb, mix(vec3(.62, .05, .035), vec3(.70), z), k); rough = .6; } float g = ln(s, 0.0, .3); }
        else { paint = ln(u, 0.0, .45) * dash(s, 30.0, 50.0) * step(60.0, s); float e = ln(au, hw - 1.0, .45); float th = step(6.0, s) * step(s, 36.0) * smoothstep(.45, .55, fract(au * .36)) * step(1.2, au) * step(au, hw - 2.0); paint = max(max(paint, e), th); pc = wht; }
        paint *= wear * (1.0 - crack); alb = mix(alb, pc * (.72 + .4 * c.g), paint); rough = mix(rough, .55, paint); n = mix(n, vec3(.5), paint * .5);
        if (T != 4) { float ed = au - hw - (ne - .5) * .28 - (nf - .5) * .10; float sh = smoothstep(-.05, .10, ed), op = smoothstep(.30, .60, vI.y + (ne - .5) * .25); if (sh > 0.0 && vI.z < .5) { vec2 q3 = vW.xz * .30; vec3 c3, n3; tap(3.0, q3, dFdx(q3), dFdy(q3), nb, c3, n3); alb = mix(alb, vec3(.185, .150, .110) * c3 * 2.0, sh * op); n = mix(n, n3, sh * op); rough = mix(rough, .95, sh * op); cov = smoothstep(hw + 2.1, hw + 1.0, au + (ne - .5) * 1.5 + (nf - .5) * .5) * max(op, 1.0 - sh); } }
        else { cov = smoothstep(hw + 2.2, hw + 1.6, au); if (au > hw + 1.05) alb = vec3(.09, .12, .04); }
      }
      if (vI.z > .5) cov = 1.0; if (cov < .05) discard; vec3 N = normalize(Ng + vec3(n.r - .5, 0, n.g - .5) * mix(1.1, 1.5, step(1.5, vT) * step(vT, 2.5)) * smoothstep(140.0, 15.0, dist)); Surf S = surf(alb, N, rough); S.Ng = Ng; S.ao = .62 + .55 * c.g; S.ao = min(S.ao, 1.0); wetten(S, vW, por * (1.0 - paint * .6), 1.0 - .4 * step(1.5, vT) * step(vT, 2.5)); S.ao *= carAO(vW); wetMirror(S, vW, V, dist); if (uNight > .02) S.alb = mix(S.alb, S.alb * 1.5, paint * uNight);
      oCol = vec4(fogged(shade(S, vW, V, sunVis(vW, Ng)), vW), cov); }` });
  const g = new THREE.Group(); for (const c of cells.values()) { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(c.p, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(c.n, 3)); q.setAttribute('aUv', new THREE.Float32BufferAttribute(c.uv, 2)); q.setAttribute('aRoad', new THREE.Float32BufferAttribute(c.f, 4)); q.setIndex(c.ix); q.computeBoundingSphere(); const m = new THREE.Mesh(q, material); m.matrixAutoUpdate = false; m.renderOrder = 10; g.add(m); } g.material = material; return g;
}
