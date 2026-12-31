// Owns the renderer and every world system, and draws one or two player views per frame.
import * as THREE from 'three';
import { U, Pass, target } from './shared.js';
import { Sky } from './sky.js';
import { Terrain, TerrainShadow, textureArray, LAYERS } from './terrain.js';
import { buildRoads } from './roads.js';
import { Water } from './water.js';
import { Post } from './post.js';
import { Shadows } from './shadows.js';
import { Horizon, Lowlands } from './occlude.js';
import { SIGHT, veil } from './pieces.js';
import { picture } from '../world/north.js';

export const QUALITY = {
  low: { name: 'Low', scale: .72, msaa: 0, fxaa: true, shadow: 2048, ao: false, rays: false, blur: true, ca: false, lod: 150, grass: .30, trees: .55, tex: 512, sky: [1024, 384], probe: 0, near: 90, mirror: 0 },
  medium: { name: 'Medium', scale: .85, msaa: 0, fxaa: true, shadow: 3072, ao: true, rays: true, blur: true, ca: false, lod: 190, grass: .6, trees: .8, tex: 1024, sky: [1536, 512], probe: 64, near: 120, mirror: .4 },
  high: { name: 'High', scale: 1, msaa: 4, fxaa: false, shadow: 4096, ao: true, rays: true, blur: true, ca: true, lod: 230, grass: 1, trees: 1, tex: 1024, sky: [2048, 704], probe: 128, near: 150, mirror: .5 },
  ultra: { name: 'Ultra', scale: 1, msaa: 4, fxaa: false, shadow: 4096, ao: true, rays: true, blur: true, ca: true, lod: 280, grass: 1.5, trees: 1.3, tex: 1024, sky: [3072, 1024], probe: 256, near: 190, mirror: .6 },
};
export class Engine {
  constructor(canvas, quality = 'high') {
    this.canvas = canvas; this.q = { ...QUALITY[quality] }; this.qName = quality; const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' }); r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.autoClear = false; r.info.autoReset = false; r.shadowMap.enabled = false;
    this.gl = r.getContext(); this.scene = new THREE.Scene(); this.scene.matrixAutoUpdate = this.scene.matrixWorldAutoUpdate = false; /* once a frame is enough: see frame() */ this.systems = []; this.res = 1; this.views = [0, 1, 2].map(() => ({ cam: new THREE.PerspectiveCamera(65, 1, .4, 9000), prev: null, frustum: new THREE.Frustum() })); this.time = 0; this._up = new THREE.Vector3(); this.blurAmt = 1; this.dpr = 1; /** Leave out what stands behind hills and houses: occlude.js */ this.cull = true;
  }
  async init(world, onStep = () => { }) {
    const r = this.r, q = this.q, tex = this.tex = {}; this.world = world; const L = n => LAYERS.map(l => `./assets/tex/${l}_${n}.webp`), ld = new THREE.TextureLoader(); let k = 0; const st = () => onStep(++k / (LAYERS.length * 2 + 1));
    [tex.detC, tex.detN, tex.macro] = await Promise.all([textureArray(r, L('c'), { srgb: true, size: q.tex, onStep: st }), textureArray(r, L('n'), { size: q.tex, onStep: st }), picture().then(c => { st(); const t = new THREE.CanvasTexture(c); t.flipY = false; t.anisotropy = 4; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; return t; })]);
    this.sky = new Sky(r, { w: q.sky[0], h: q.sky[1] }); this.scene.add(this.sky.dome); this.terrain = new Terrain(r, world, tex); this.terrain.meshes.forEach(m => this.scene.add(m)); this.tshadow = new TerrainShadow(r, this.terrain); this.roads = buildRoads(world, tex); this.scene.add(this.roads); const land = new Lowlands(world.H); if (world.tunnels) land.open(world.tunnels.open()); this.horizon = new Horizon(land); this.water = new Water(r, this.terrain, world); this.scene.add(this.water.group); this.shadows = new Shadows(r, q.shadow); this.post = new Post(r); this.keep = new Pass(`uniform sampler2D tCol, tDep; uniform vec2 uNF; void main(){ vec3 c = texture(tCol, vUv).rgb; if (any(isnan(c))) c = vec3(0); oCol = vec4(min(c, vec3(30.0)), min(uNF.x * uNF.y / (uNF.y - texture(tDep, vUv).r * (uNF.y - uNF.x)), 9000.0)); }`, { tCol: { value: null }, tDep: { value: null }, uNF: { value: new THREE.Vector2() } });
    const nt = new THREE.DataTexture(new Uint8Array(4), 1, 1); nt.needsUpdate = true; U.uNightTex.value = nt;
  }
  /** Compile every shader before play, in parallel where the browser can, so nothing stalls mid-drive. */
  async precompile() {
    const r = this.r, cam = this.views[0].cam, t = performance.now(); r.debug.checkShaderErrors = /debug|localhost/.test(location.href); this.post.size(64, 64, this.q); U.uSSRp.value.x = 0; const go = async (target, scene, c) => { r.setRenderTarget(target); try { await Promise.race([r.compileAsync(scene, c), new Promise(f => setTimeout(f, 45000))]); } catch (e) { console.warn('precompile', e); } };
    const hidden = []; this.scene.traverse(o => { if (!o.visible) { hidden.push(o); o.visible = true; } }); this.shadows.scene.traverse(o => { if (!o.visible) { hidden.push(o); o.visible = true; } }); await go(this.post.hdr, this.scene, cam); await go(this.shadows.rt, this.shadows.scene, this.shadows.cams[0]); for (const p of ['dn', 'up', 'ao', 'aob', 'rays', 'fin', 'fxaa']) await go(null, this.post[p].scene, cam); await go(null, this.sky.pass.scene, cam); await go(null, this.keep.scene, cam); hidden.forEach(o => o.visible = false); r.setRenderTarget(null); return performance.now() - t;
  }
  /** Trade detail for a steady frame rate, one step at a time. Each step may rebuild buffers, so they are few and far between. */
  static STEPS = [{}, { res: .9, mirror: 0 }, { res: .85, msaa: 2 }, { res: .8, msaa: 0 }, { res: .72, msaa: 0, rays: false }, { res: .64, msaa: 0, rays: false, ao: false }, { res: .55, msaa: 0, rays: false, ao: false }];
  govern(n) { const B = this.full ||= { ...this.q }, s = Engine.STEPS[this.step = Math.max(0, Math.min(Engine.STEPS.length - 1, n))]; this.res = s.res ?? 1; this.q.mirror = s.mirror ?? (n ? 0 : B.mirror); this.q.msaa = Math.min(B.msaa, s.msaa ?? 9); this.q.fxaa = B.fxaa || this.q.msaa < 2; this.q.rays = B.rays && s.rays !== false; this.q.ao = B.ao && s.ao !== false; return this.step; }
  /**
   * Anything with update(ctx) / view(i, cam, frustum, ctx) hooks. What it brings along can be hidden behind hills and houses, unless it lies under the ground (below).
   * Its groups stay at the middle of the world. Everything is put in its place once a frame, after update(): whoever writes into a .matrix there says
   * matrixWorldNeedsUpdate, and whoever moves something later, in view(), calls updateMatrixWorld on it (the cockpit does).
   */
  add(sys) { this.systems.push(sys); for (const g of [sys.group, sys.shadow]) if (g) g.matrixAutoUpdate = false; if (sys.group) { this.scene.add(sys.group); if (!sys.below) sys.group.traverse(o => { if ((o.isMesh || o.isPoints || o.isLine) && o.frustumCulled && !Object.hasOwn(o, 'intersectsFrustum') && ![o.material].flat().some(m => m.depthTest === false)) veil(o); }); } if (sys.shadow) this.shadows.scene.add(sys.shadow); return sys; }
  setTime(o) { this.sky.set(o); this.sky.flush(); this.tshadow.flush(); }
  resize(w, h, dpr = 1) { this.dpr = dpr; this.r.setPixelRatio(1); this.r.setSize(Math.round(w * dpr), Math.round(h * dpr), false); this.W = Math.round(w * dpr); this.H = Math.round(h * dpr); }
  /** views: [{pos, target | quat, up, fov, near, rect:[x,y,w,h] 0..1 from top-left, focus, blur, fade, lens: { at, zoom, glass }}] */
  frame(list, dt) {
    const r = this.r; this.time += dt; U.uTime.value = this.time; U.uGust.value += dt * U.uWind.value.z; r.info.reset(); this.hid = 0; if (!this.hold) { this.sky.update(dt); this.tshadow.update(this.sky.rush > 1 ? 4 : 1); } const ctx = { dt, time: this.time, q: this.q, engine: this, n: list.length }; for (const s of this.systems) s.update?.(ctx);
    this.scene.updateMatrixWorld(); this.shadows.scene.updateMatrixWorld();
    list.forEach((v, i) => {
      const V = this.views[i], c = V.cam, R = v.rect || [0, 0, 1, 1], w = Math.round(this.W * R[2]), h = Math.round(this.H * R[3]), sc = this.q.scale * this.res; c.fov = v.fov || 62; c.near = v.near || .4; c.aspect = w / h; c.position.copy(v.pos); if (v.quat) c.quaternion.copy(v.quat); else { c.up.copy(v.up || THREE.Object3D.DEFAULT_UP); c.lookAt(v.target); } c.updateProjectionMatrix(); c.updateMatrixWorld(); V.frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
      U.uCam.value.copy(c.position); U.uSSRp.value.x = 0; const lens = v.lens; ctx.zoom = U.uZoom.value = lens ? lens.zoom : 1; ctx.eye = lens ? lens.at : c.position; U.uEye.value.copy(ctx.eye); const fwd = c.getWorldDirection(new THREE.Vector3()), split = list.length > 1 ? .8 : 1; ctx.view = i; ctx.cam = c; ctx.frustum = V.frustum; ctx.fwd = fwd; ctx.v = v; ctx.occ = this.cull && c.position.y > 0 /* the floor of the sea is not drawn */ ? this.horizon.look(c.position, fwd, this._up.setFromMatrixColumn(c.matrixWorld, 1), 1 / c.projectionMatrix.elements[0], 1 / c.projectionMatrix.elements[5], this.q.lod * split * ctx.zoom) : null; for (const s of this.systems) s.view?.(i, c, V.frustum, ctx);
      const lit = U.uShadowOn.value; if (ctx.deep) { U.uShadowOn.value = 0; this.shared = false; } /* far underground the sun, the land and the sky can rest */ else this.shadows.render(v.focus || c.position, fwd, v.radii || [20, 72, 300], (k, sc, R, sees) => { for (const s of this.systems) s.cascade?.(k, sc, R, ctx, sees); }, list.length === 1 && !v.cut && this.shared); if (!ctx.deep) this.shared = list.length === 1;
      if (ctx.deep) ctx.occ = null; this.terrain.select(i, c.position, V.frustum, this.q.lod * split * ctx.zoom, ctx.occ); this.roads.look(c.position, 240 * split * ctx.zoom, V.frustum, ctx.occ); this.post.size(Math.max(8, Math.round(w * sc)), Math.max(8, Math.round(h * sc)), this.q); for (const s of this.systems) s.main?.(i, ctx);
      this._mirror(V, v, c); r.setRenderTarget(this.post.hdr); r.clear(true, true, false); SIGHT.now = ctx.occ; r.render(this.scene, c); SIGHT.now = null; if (ctx.occ) this.hid += ctx.occ.gone; for (const s of this.systems) s.done?.(i, ctx); U.uShadowOn.value = lit; this._keep(V, c, w, h); const fps = dt > 0 ? Math.min(1.6, .0135 / dt) : 0;
      const box = [Math.round(this.W * R[0]), this.H - Math.round(this.H * R[1]) - h, w, h]; V.prev = this.post.finish(c, v.cut ? null : V.prev, box, { quality: this.q, exposure: this.sky.exposure * (v.exposure || 1) * this.sky.glare(c.position.y), blur: (v.blur ?? 1) * this.blurAmt * fps, bloom: .045 + .02 * U.uNight.value, vignette: v.vignette, fade: v.fade, glass: lens?.glass, grain: .35 }); for (const s of this.systems) s.over?.(i, c, box, ctx); /* what is to be as sharp as the monitor */
    });
    r.setRenderTarget(null);
  }
  /** Reflections look things up in this view's previous frame, moved along with the camera. */
  _mirror(V, v, c) { const m = V.keep, P = U.uSSRp.value; if (!this.q.mirror || !m || !V.kept || v.cut) return; U.uSSR.value = m.texture; U.uSSRm.value.makeTranslation(V.kp.x - c.position.x, V.kp.y - c.position.y, V.kp.z - c.position.z).premultiply(V.kept); P.set(1, 5, m.height / (2 * Math.tan(c.fov * Math.PI / 360)), 0); }
  _keep(V, c, w, h) {
    const s = this.q.mirror; if (!s) return; const a = Math.max(16, Math.round(w * s / 8) * 8), b = Math.max(16, Math.round(h * s / 8) * 8); if (!V.keep || V.keep.width !== a || V.keep.height !== b) { V.keep?.dispose(); V.keep = target(a, b, { minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true }); }
    const u = this.keep.u; u.tCol.value = this.post.hdr.texture; u.tDep.value = this.post.hdr.depthTexture; u.uNF.value.set(c.near, c.far); this.keep.render(this.r, V.keep); (V.kept ||= new THREE.Matrix4()).multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); (V.kp ||= new THREE.Vector3()).copy(c.position);
  }
}
