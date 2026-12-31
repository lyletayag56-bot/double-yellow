// Island ground: quadtree patches with vertex morphing, shaded from painted colour, splat weights and detail layers.
import * as THREE from 'three';
import { U, Pass, mat, target } from './shared.js';
import { N, PX, X0, Z0 } from '../world/size.js';

export const LAYERS = ['grass', 'meadow', 'forest', 'dirt', 'rock', 'redrock', 'sand', 'desert', 'snow', 'salt', 'asphalt', 'concrete'];

/** Upload images straight into a GPU texture array, one layer each. */
export async function textureArray(renderer, urls, { srgb = false, size = 1024, onStep } = {}) {
  const gl = renderer.getContext(), t = gl.createTexture(), levels = Math.log2(size) + 1; renderer.state.activeTexture(gl.TEXTURE0); renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, t);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, size, size, urls.length);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D_ARRAY, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  await Promise.all(urls.map(async (u, i) => {
    const b = await createImageBitmap(await (await fetch(u)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none', resizeWidth: size, resizeHeight: size });
    renderer.state.activeTexture(gl.TEXTURE0); renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, size, size, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); b.close(); onStep?.();
  }));
  renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, null);
  const tex = new THREE.DataArrayTexture(null, 1, 1, 1), p = renderer.properties.get(tex); p.__webglTexture = t; p.__webglInit = true; p.__version = tex.version = 0; return tex;
}

export const GLSL_GROUND = /* glsl */`
uniform sampler2DArray uDetC, uDetN;
// Two offset lookups mixed by low-frequency noise hide the repeat.
void tap(float id, vec2 uv, vec2 dx, vec2 dy, float vr, out vec3 c, out vec3 n){
  float k = vr * 8.0, i = floor(k), f = fract(k); vec2 a = sin(vec2(3.0, 7.0) * i), b = sin(vec2(3.0, 7.0) * (i + 1.0)); vec3 ca = textureGrad(uDetC, vec3(uv + a, id), dx, dy).rgb, cb = textureGrad(uDetC, vec3(uv + b, id), dx, dy).rgb; float m = smoothstep(.2, .8, f - .12 * dot(ca - cb, vec3(1)));
  c = mix(ca, cb, m); n = mix(textureGrad(uDetN, vec3(uv + a, id), dx, dy).rgb, textureGrad(uDetN, vec3(uv + b, id), dx, dy).rgb, m);
}
`;
const HGT = /* glsl */`uniform highp sampler2D uHeight; float hgt(vec2 p){ vec2 q = landPx(p); ivec2 i = ivec2(q); vec2 f = q - vec2(i); return mix(mix(texelFetch(uHeight, i, 0).r, texelFetch(uHeight, i + ivec2(1, 0), 0).r, f.x), mix(texelFetch(uHeight, i + ivec2(0, 1), 0).r, texelFetch(uHeight, i + ivec2(1, 1), 0).r, f.x), f.y); }`;
export const GLSL_HEIGHT = HGT;

export class Terrain {
  constructor(renderer, world, tex, views = 2) {
    this.w = world; this.r = renderer; const G = 16, g = new THREE.BufferGeometry(), v = [], ix = []; for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) v.push(i, 0, j);
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const a = j * (G + 1) + i, b = a + 1, c = a + G + 1, d = c + 1; (i + j) & 1 ? ix.push(a, c, b, b, c, d) : ix.push(a, c, d, a, d, b); } g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix);
    const f32 = new THREE.DataTexture(world.H, N, N, THREE.RedFormat, THREE.FloatType); f32.minFilter = f32.magFilter = THREE.NearestFilter; f32.needsUpdate = true; this.height = { value: f32 };
    const rgba = (n, ch) => { const o = new Uint8Array(n * n * 4); ch.forEach((c, k) => { for (let i = 0; i < n * n; i++) o[i * 4 + k] = c[i]; }); return o; }, dt = (n, d) => { const t = new THREE.DataTexture(d, n, n); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; };
    const c = world.control, s = world.splat; for (const M of world.tunnels?.mouths || []) for (let a = -1; a < 9; a += 1.2) for (let u = -M.T.B.wall - 1; u <= M.T.B.wall + 1; u += 1.2) { const i = (M.x + M.dz * u + M.dx * a - X0) / PX | 0, j = (M.z - M.dx * u + M.dz * a - Z0) / PX | 0; for (const [p, q] of [[0, 0], [1, 0], [0, 1], [1, 1]]) c.gh[(j + q) * N + i + p] = 0; } /* no grass where the ground is open */ this.control = { value: dt(N, rgba(N, [c.rd, c.gh, c.can, c.ao])) }; 
    const h2 = N / 2, two = new Uint8Array(h2 * h2 * 8); two.set(rgba(h2, [s.forest, s.dirt, s.sand, s.desert]), 0); two.set(rgba(h2, [s.salt, s.snow, s.red, s.crop]), h2 * h2 * 4); const arr = new THREE.DataArrayTexture(two, h2, h2, 2); arr.format = THREE.RGBAFormat; arr.minFilter = THREE.LinearMipmapLinearFilter; arr.magFilter = THREE.LinearFilter; arr.generateMipmaps = true; arr.needsUpdate = true; this.splat = { value: arr };
    this.normal = target(N, N, { type: THREE.UnsignedByteType, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true }); this.normal.texture.anisotropy = 4;
    new Pass(HGT + `void main(){ vec2 p = landAt(vUv); float a = hgt(p + vec2(2.5, 0)) - hgt(p - vec2(2.5, 0)), b = hgt(p + vec2(0, 2.5)) - hgt(p - vec2(0, 2.5)); vec3 n = normalize(vec3(-a, 5.0, -b)); oCol = vec4(n.xz * .5 + .5, n.y, 1); }`, { uHeight: this.height }).render(renderer, this.normal);
    this.uR0 = { value: 230 }; this.un = { uHeight: this.height, uControl: this.control, uSplat: this.splat, uNorm: { value: this.normal.texture }, uMacro: { value: tex.macro }, uDetC: { value: tex.detC }, uDetN: { value: tex.detN }, uR0: this.uR0 };
    this.holes = { uHole: { value: [0, 1].map(() => new THREE.Vector4()) }, uHoleD: { value: [0, 1].map(() => new THREE.Vector4(0, 1, 0, 0)) }, uHoleS: { value: [0, 1].map(() => new THREE.Vector4()) } }; /* where a tunnel goes into the ground: src/render/tunnels.js sets them */
    const src = { uniforms: { ...this.un, ...this.holes }, vs: HGT + /* glsl */`in vec4 aNode; uniform float uR0; out vec3 vW; void main(){ vec2 g = position.xz, w = aNode.xy + g * aNode.z; float h = hgt(w), d = distance(vec3(w.x, h, w.y), uCam), r = uR0 * exp2(aNode.w), k = clamp((d - .78 * r) / (.2 * r), 0.0, 1.0); g -= fract(g * .5) * 2.0 * k; w = aNode.xy + g * aNode.z; h = hgt(w); vW = vec3(w.x, h, w.y); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
      fs: GLSL_GROUND + /* glsl */`in vec3 vW; uniform sampler2D uControl, uNorm, uMacro; uniform sampler2DArray uSplat;
      vec3 C, NH; vec2 DX, DY; float VR; 
      void lay(float id, float a, vec2 uv, float k){ if (a < .015) return; vec3 c, n; tap(id, uv, DX, DY, VR, c, n); float b = a > .985 ? 1.0 : smoothstep(.28, .72, a + (n.b - .5) * .7); C = mix(C, c, b); NH = mix(NH, vec3((n.rg - .5) * k, 0), b); }
      #ifdef HOLE
      uniform vec4 uHole[2], uHoleD[2], uHoleS[2]; // the middle of the road at the mouth and whether it is open; the way in, how it bends and climbs; how far in, half width, where the roof starts to curve, its height
      void holes(){ for (int i = 0; i < 2; i++) { if (uHole[i].w < .5) continue; vec4 D = uHoleD[i], S = uHoleS[i]; vec2 r = vW.xz - uHole[i].xz; float a = dot(r, D.xy), u = (r.x * D.y - r.y * D.x - D.z * a * a * .5) / (S.y + .3), y = vW.y - uHole[i].y - D.w * a; if (a > -.55 && a < S.x && abs(u) < 1.0 && y > -.45 && y < S.z + (S.w - S.z) * sqrt(1.0 - u * u) + .25) discard; } }
      #endif
      void main(){
        #ifdef HOLE
        holes();
        #endif
        vec2 uv = landUV(vW.xz); vec3 V = uCam - vW; float dist = length(V); V /= dist; dist /= uZoom; vec4 ct = texture(uControl, uv); vec3 nm = texture(uNorm, uv).rgb; vec3 Ng = normalize(vec3(nm.r * 2.0 - 1.0, max(nm.b, .02), nm.g * 2.0 - 1.0)); vec4 s0 = texture(uSplat, vec3(uv, 0)), s1 = texture(uSplat, vec3(uv, 1)); vec3 mac = texture(uMacro, uv).rgb; mac = pow(mac, vec3(2.2));
        float n1 = vnoise(vW.xz * .11), n2 = vnoise(vW.xz * .021), slope = 1.0 - Ng.y; VR = vnoise(vW.xz * .043); vec2 q = vW.xz * .30; DX = dFdx(q); DY = dFdy(q); C = vec3(.5); NH = vec3(0); vec3 rc = vec3(.5), rn = vec3(0);
        float near = smoothstep(260.0, 60.0, dist), rock = smoothstep(.115, .235, slope + (n1 - .5) * .10) * (1.0 - s0.b) , dry = saturate((mac.r / max(mac.g, .001) - .72) * 1.9 + (n2 - .5) * .7);
        if (dist < 420.0) { lay(0.0, 1.0, q, 1.0); lay(1.0, dry * (1.0 - s0.a) , q, 1.0); lay(2.0, s0.r, q, 1.2); lay(7.0, s0.a, q * .7, 1.3); lay(3.0, s0.g * .95 + (n1 - .5) * .3 * step(.05, s0.g), q, 1.3); lay(6.0, s0.b, q * .55, .9); lay(9.0, s1.r, q * .35, .9); lay(8.0, s1.g, q * .5, .7); }
        vec3 far = mix(textureLod(uDetC, vec3(vW.xz * .031, mix(1.0, 7.0, step(.5, s0.a))), 2.0).rgb, vec3(.5), .35); vec3 det = mix(far, C, near); vec3 N = normalize(Ng + vec3(NH.x, 0, NH.y) * near * 1.5);
        if (rock > .01) { vec3 an = abs(Ng); vec2 qx = vec2(vW.z, -vW.y) * .115, qz = vec2(vW.x, -vW.y) * .115; float wx = saturate((an.x - an.z) * 3.0 + .5), id = s1.b > .45 ? 5.0 : 4.0; vec3 c1 = vec3(.5), n1v = vec3(.5), c2 = c1, n2v = n1v; if (wx > .02) { c1 = textureGrad(uDetC, vec3(qx, id), dFdx(qx), dFdy(qx)).rgb; n1v = textureGrad(uDetN, vec3(qx, id), dFdx(qx), dFdy(qx)).rgb; } if (wx < .98) { c2 = textureGrad(uDetC, vec3(qz, id), dFdx(qz), dFdy(qz)).rgb; n2v = textureGrad(uDetN, vec3(qz, id), dFdx(qz), dFdy(qz)).rgb; }
          vec2 qb = qz * .23 + .4, qa = qx * .23 + .4; vec3 big = mix(textureGrad(uDetC, vec3(qb, id), dFdx(qb), dFdy(qb)).rgb, textureGrad(uDetC, vec3(qa, id), dFdx(qa), dFdy(qa)).rgb, wx); vec2 qh = vec2(vW.x + vW.z, -vW.y * 1.4) * .0062; vec3 hug = textureGrad(uDetC, vec3(qh, id), dFdx(qh), dFdy(qh)).rgb; rc = mix(c2, c1, wx) * big * 2.0; rc = mix(rc, rc * hug * 2.1, smoothstep(40.0, 260.0, dist) * .8); vec3 na = vec3(0, -(n1v.g - .5), n1v.r - .5), nb = vec3(n2v.r - .5, -(n2v.g - .5), 0); rn = mix(nb, na, wx) * 2.2; float rb = smoothstep(.3, .7, rock + (rc.g - .5) * .5); det = mix(det, rc, rb); N = normalize(mix(N, normalize(Ng + rn * smoothstep(900.0, 80.0, dist)), rb)); }
        else rock = 0.0;
        det = mix(det, clamp((det - .5) * 1.9 + .5, 0.0, 1.0), s1.r * near); vec3 alb = mac * det * 2.0; alb *= mix(1.0, .74 + .52 * n2, .8); alb *= mix(vec3(1), vec3(.50, .487, .465), s1.r); float snow = smoothstep(.34, .60, s1.g + (N.y - .74) * .75 + (n1 - .5) * .22 + (det.g - .5) * .35) * step(.02, s1.g); alb = mix(alb / mix(1.0, 3.2, s1.g * (1.0 - snow)), vec3(.56, .60, .67) * (det.g * .62 + .69) * (.90 + .2 * n2), snow); N = normalize(mix(N, Ng, snow * .30)); if (snow > .3 && dist < 60.0) { float sp = hash12(floor(vW.xz * 60.0)); alb += step(.9965, sp) * near * .5 * snow; }
        Surf s = surf(alb, N, mix(mix(.94, .80, rock), .55, max(snow * .5, s1.r * .6))); s.Ng = Ng; s.ao = mix(1.0, ct.a, .85) * mix(1.0, .58, ct.b * (1.0 - snow * .5)) * mix(1.0, .62 + .76 * det.g, near * .6); s.spec = .55; s.trans = 0.0; wetten(s, vW, .8, .55); snowOn(s, vW, smoothstep(.4, 1.6, vW.y) * (1.0 - .26 * s1.a)); s.ao *= carAO(vW);
        if (vW.y < .9) { float w = smoothstep(.9, .1, vW.y); s.alb *= mix(1.0, .55, w); s.rough = mix(s.rough, .25, w); }
        float vis = sunVis(vW, Ng) * mix(1.0, .70, ct.b * smoothstep(150.0, 500.0, dist)); oCol = vec4(fogged(shade(s, vW, V, vis), vW), 1.0); }` }; this.mat = mat(src); this.holed = mat({ ...src, defines: { HOLE: 1 } });
    // CPU side: min/max height pyramid for culling
    this.pyr = []; let sz = this.pn = N / 16, cur = new Float32Array(sz * sz * 2); for (let j = 0; j < sz; j++) for (let i = 0; i < sz; i++) { let a = 1e9, b = -1e9; for (let y = 0; y <= 16; y++) for (let x = 0; x <= 16; x++) { const h = world.H[Math.min(N - 1, j * 16 + y) * N + Math.min(N - 1, i * 16 + x)]; if (h < a) a = h; if (h > b) b = h; } cur[(j * sz + i) * 2] = a - 2; cur[(j * sz + i) * 2 + 1] = b + 2; } this.pyr.push(cur);
    while (sz % 2 === 0) { const p = cur, o = sz; sz >>= 1; cur = new Float32Array(sz * sz * 2); for (let j = 0; j < sz; j++) for (let i = 0; i < sz; i++) { let a = 1e9, b = -1e9; for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const k = ((j * 2 + y) * o + i * 2 + x) * 2; a = Math.min(a, p[k]); b = Math.max(b, p[k + 1]); } cur[(j * sz + i) * 2] = a; cur[(j * sz + i) * 2 + 1] = b; } this.pyr.push(cur); }
    this.meshes = Array.from({ length: views + 1 }, () => { const q = new THREE.InstancedBufferGeometry(); q.setAttribute('position', g.attributes.position); q.setIndex(g.index); const a = new THREE.InstancedBufferAttribute(new Float32Array(1600 * 4), 4); a.setUsage(THREE.DynamicDrawUsage); q.setAttribute('aNode', a); q.instanceCount = 0; const m = new THREE.Mesh(q, this.mat); m.frustumCulled = false; m.visible = false; m.renderOrder = 20; return m; }); this.box = new THREE.Box3();
  }
  /** Choose patches for one view, nearest first, and make only that view's mesh visible. occ: its horizon, if land behind other land or behind houses is to be left out. */
  select(view, cam, frustum, r0 = 230, occ = null) {
    this.uR0.value = r0; const m = this.meshes[view], low = this.deep ? -99 : -9; m.material = this.open ? this.holed : this.mat; const a = m.geometry.attributes.aNode.array, B = this.box, c = cam; let n = 0; const top = this.pyr.length - 1, w0 = this.pn;
    const rec = (l, i, j) => { const s = 40 * 2 ** l, x = i * s + X0, z = j * s + Z0, k = (j * (w0 >> l) + i) * 2, lo = this.pyr[l][k], hi = this.pyr[l][k + 1]; if (hi < low) return; B.min.set(x, lo, z); B.max.set(x + s, hi, z + s); if (!frustum.intersectsBox(B)) return; if (occ && l < 6 && occ.box(x, z, x + s, z + s, hi)) return; const d = B.distanceToPoint(c); if (l === 0 || d > r0 * 2 ** (l - 1)) { if (n < 1600) { a[n * 4] = x + PX / 2; a[n * 4 + 1] = z + PX / 2; a[n * 4 + 2] = s / 16; a[n * 4 + 3] = l; n++; } return; } const p = c.x > x + s / 2 ? 1 : 0, q = c.z > z + s / 2 ? 1 : 0; i *= 2; j *= 2; rec(l - 1, i + p, j + q); rec(l - 1, i + 1 - p, j + q); rec(l - 1, i + p, j + 1 - q); rec(l - 1, i + 1 - p, j + 1 - q); };
    { /* the biggest squares, the nearest one first */ const w = w0 >> top, s = 40 * 2 ** top, L = this.roots ||= Array.from({ length: w * w }, (_, k) => [k % w, k / w | 0, 0]); for (const q of L) q[2] = Math.hypot(Math.max(0, q[0] * s + X0 - c.x, c.x - (q[0] + 1) * s - X0), Math.max(0, q[1] * s + Z0 - c.z, c.z - (q[1] + 1) * s - Z0)); if (w > 1) L.sort((a, b) => a[2] - b[2]); for (const q of L) rec(top, q[0], q[1]); } m.geometry.instanceCount = n; const at = m.geometry.attributes.aNode; at.clearUpdateRanges(); at.addUpdateRange(0, n * 4); at.needsUpdate = true; this.meshes.forEach((q, i) => q.visible = i === view); return n;
  }
}

/** Sun occlusion by the land itself: for each texel, the height a point must reach to see the sun. */
export class TerrainShadow {
  constructor(renderer, terrain) { this.r = renderer; this.S = N / 2; this.t = [0, 1].map(() => target(this.S, this.S, { format: THREE.RGFormat })); this.k = 0; this.i = 0; this.last = new THREE.Vector3(); this.p = new Pass(HGT + `uniform vec3 uL; void main(){ vec2 p = landAt(vUv); vec2 d = normalize(uL.xz); float tn = uL.y / max(length(uL.xz), 1e-3), m = -60.0, at = 0.0, t = 5.0; for (int i = 0; i < 56; i++) { vec2 q = p + d * t; if (landOut(q) > 0.0) break; float h = hgt(q) - t * tn; if (h > m) { m = h; at = t; } t = t * 1.085 + 3.0; } oCol = vec4((m + 60.0) / 720.0, min(1.0, at * .0022), 0, 1); }`, { uHeight: terrain.height, uL: { value: new THREE.Vector3(0, 1, 0) } }); }
  strip(i, n, k = 1) { const t = this.t[1 - this.k], y = this.S * i / n; t.scissorTest = true; t.scissor.set(0, y, this.S, this.S / n * k); this.p.render(this.r, t); }
  flush() { this.p.u.uL.value.copy(U.uSunDir.value); this.strip(0, 1); this.k = 1 - this.k; this.i = 0; U.uTerrSh.value = this.t[this.k].texture; this.last.copy(U.uSunDir.value); this.r.setRenderTarget(null); }
  /** k: strips per frame, more while the sun is moving fast */
  update(k = 1) { if (this.i === 0) { if (this.last.distanceToSquared(U.uSunDir.value) < 2e-5) return; this.last.copy(U.uSunDir.value); this.p.u.uL.value.copy(this.last); } this.strip(this.i, 16, k = Math.min(k, 16 - this.i)); if ((this.i += k) >= 16) { this.i = 0; this.k = 1 - this.k; U.uTerrSh.value = this.t[this.k].texture; } }
}
