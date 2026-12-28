// Sun shadow cascades packed in one depth atlas. Texel-snapped so edges do not crawl while driving.
import * as THREE from 'three';
import { U, mat } from './shared.js';
export class Shadows {
  constructor(r, size = 4096) { this.r = r; this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = false; this.cams = [0, 1, 2].map(() => new THREE.OrthographicCamera()); this.resize(size); this.f = 0; this.depth = mat({ light: false, vs: `void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`, fs: `void main(){ oCol = vec4(1); }`, side: THREE.DoubleSide }); this.depth.colorWrite = false; }
  resize(size) { this.size = size; this.rt?.dispose(); this.rt?.depthTexture?.dispose(); const d = new THREE.DepthTexture(size, size, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; this.rt = new THREE.WebGLRenderTarget(size, size, { depthTexture: d, format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); U.uShadowMap.value = d; U.uShadowTexel.value.x = 1 / size; this.r.initRenderTarget(this.rt); }
  /** centre: point of interest (usually the car), fwd: view direction. before(i, cam) lets systems pick casters. */
  render(centre, fwd, radii = [20, 72, 300], before, share) {
    // share: one view on screen, so the two wider maps can take turns. Nearby shadows are still drawn every frame.
    const F = this.f++, turn = [true, !share || F % 2 === 0, !share || F % 4 === 1];
    const r = this.r, S = U.uSunDir.value, T = this.size / 2, up = Math.abs(S.y) > .98 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0), ac = r.autoClear; r.setRenderTarget(this.rt); this.rt.scissorTest = false; this.rt.viewport.set(0, 0, this.size, this.size); r.setRenderTarget(this.rt); if (!share) r.clear(true, true, false); r.autoClear = false;
    for (let i = 0; i < 3; i++) {
      if (!turn[i]) continue;
      const R = radii[i], c = this.cams[i], o = new THREE.Vector3(fwd.x, 0, fwd.z).normalize().multiplyScalar(R * (i ? .72 : .30)).add(centre), z = i === 2 ? 700 : 260; c.left = c.bottom = -R; c.right = c.top = R; c.near = 1; c.far = z * 2; c.position.copy(o).addScaledVector(S, z); c.up.copy(up); c.lookAt(o); c.updateMatrixWorld();
      const tx = 2 * R / T, m = c.matrixWorld.elements, rx = new THREE.Vector3(m[0], m[1], m[2]), ry = new THREE.Vector3(m[4], m[5], m[6]), a = c.position.dot(rx), b = c.position.dot(ry); c.position.addScaledVector(rx, Math.round(a / tx) * tx - a).addScaledVector(ry, Math.round(b / tx) * tx - b); c.updateMatrixWorld(); c.updateProjectionMatrix();
      const x = i === 1 ? T : 0, y = i === 2 ? T : 0; this.rt.viewport.set(x, y, T, T); this.rt.scissor.set(x, y, T, T); this.rt.scissorTest = true; before?.(i, c, R); r.setRenderTarget(this.rt); if (share) r.clear(true, true, false); r.render(this.scene, c); U.uShadowM.value[i].set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    } this.rt.scissorTest = false; r.autoClear = ac;
  }
}
