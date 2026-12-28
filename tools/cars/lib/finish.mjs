// Simplify, bake ambient occlusion, quantise.
import { MeshoptSimplifier as S } from 'meshoptimizer';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { Geo } from './geo.mjs';

export async function ready() { await S.ready; }
/** target: triangle count, err: metres. nw: how strongly shading normals resist simplification. */
export function simplify(g, target, err, nw = 0.35, sloppy = false, lock = null) {
  target = Math.max(1, Math.round(target)); const idx = new Uint32Array(g.tri), P = new Float32Array(g.pos), at = new Float32Array(g.nv * 4);
  for (let i = 0; i < g.nv; i++) { at[i * 4] = g.nor[i * 3]; at[i * 4 + 1] = g.nor[i * 3 + 1]; at[i * 4 + 2] = g.nor[i * 3 + 2]; at[i * 4 + 3] = g.mat[i]; }
  const scale = S.getScale(P, 3); let r = S.simplifyWithAttributes(idx, P, 3, at, 4, [nw, nw, nw, 0], lock, target * 3, err / scale, [])[0];
  if (sloppy && r.length > target * 3 * 1.1) r = S.simplifyWithAttributes(idx, P, 3, at, 4, [nw * 0.2, nw * 0.2, nw * 0.2, 0], null, target * 3, err * 6 / scale, ['Permissive', 'Prune'])[0];
  return compact(g, r);
}
export function compact(g, tri = g.tri) {
  const o = new Geo(), map = new Int32Array(g.nv).fill(-1);
  for (const v of tri) { if (map[v] < 0) { map[v] = o.nv; for (let k = 0; k < 3; k++) { o.pos.push(g.pos[v * 3 + k]); o.nor.push(g.nor[v * 3 + k]); } o.uv.push(g.uv[v * 2], g.uv[v * 2 + 1]); o.mat.push(g.mat[v]); o.ao.push(g.ao[v]); } o.tri.push(map[v]); }
  return o;
}
export const filter = (g, keep) => { const t = []; for (let i = 0; i < g.tri.length; i += 3) if (keep(g.mat[g.tri[i]], i / 3)) t.push(g.tri[i], g.tri[i + 1], g.tri[i + 2]); return compact(g, t); };

const dirs = (() => { const n = 72, o = []; for (let i = 0; i < n; i++) { const r = Math.sqrt((i + 0.5) / n), a = i * 2.399963; o.push([r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - r * r)]); } return o; })();
export class Occluder {
  constructor(geos, ground = true) {
    const pos = [], idx = []; for (const g of geos) { const b = pos.length / 3; for (const x of g.pos) pos.push(x); for (const t of g.tri) idx.push(t + b); }
    if (ground) { const b = pos.length / 3; pos.push(-12, 0, -12, 12, 0, -12, 12, 0, 12, -12, 0, 12); idx.push(b, b + 2, b + 1, b, b + 3, b + 2); }
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); bg.setIndex(idx); this.bvh = new MeshBVH(bg, { maxLeafTris: 6 }); this.ray = new THREE.Ray();
  }
  bake(g, { dist = 0.9, power = 1.15, bias = 0.0035 } = {}) {
    const { ray, bvh } = this, fresh = new Uint8Array(g.nv);
    for (let i = 0; i < g.nv; i++) {
      if (g.ao[i] >= 0) continue; const n = [g.nor[i * 3], g.nor[i * 3 + 1], g.nor[i * 3 + 2]], s = Math.abs(n[1]) < 0.9 ? [n[2], 0, -n[0]] : [0, -n[2], n[1]], l = Math.hypot(...s); s[0] /= l; s[1] /= l; s[2] /= l; const t = [n[1] * s[2] - n[2] * s[1], n[2] * s[0] - n[0] * s[2], n[0] * s[1] - n[1] * s[0]];
      const bs = g.mat[i] <= 1 ? Math.max(bias, 0.012) : bias; let occ = 0; for (const d of dirs) { ray.origin.set(g.pos[i * 3] + n[0] * bs, g.pos[i * 3 + 1] + n[1] * bs, g.pos[i * 3 + 2] + n[2] * bs); ray.direction.set(s[0] * d[0] + t[0] * d[1] + n[0] * d[2], s[1] * d[0] + t[1] * d[1] + n[1] * d[2], s[2] * d[0] + t[2] * d[1] + n[2] * d[2]); const h = bvh.raycastFirst(ray, THREE.DoubleSide, 0, dist); if (h) occ += 1 - (h.distance / dist) ** 2 * 0.85; }
      g.ao[i] = Math.pow(Math.max(0, 1 - occ / dirs.length), power); fresh[i] = 1;
    }
    const id = new Map(), rep = new Int32Array(g.nv); for (let i = 0; i < g.nv; i++) { const k = g.mat[i] + ',' + [0, 1, 2].map(a => Math.round(g.pos[i * 3 + a] * 2000) + ',' + Math.round(g.nor[i * 3 + a] * 3)).join(); if (!id.has(k)) id.set(k, i); rep[i] = id.get(k); }
    for (let it = 0; it < 2; it++) { const s = new Float32Array(g.nv), w = new Float32Array(g.nv); for (let t = 0; t < g.tri.length; t += 3) for (let k = 0; k < 3; k++) { const a = rep[g.tri[t + k]], b = rep[g.tri[t + (k + 1) % 3]]; if (g.mat[a] !== g.mat[b]) continue; const d = g.nor[a * 3] * g.nor[b * 3] + g.nor[a * 3 + 1] * g.nor[b * 3 + 1] + g.nor[a * 3 + 2] * g.nor[b * 3 + 2]; if (d < 0.6) continue; s[a] += g.ao[b]; w[a]++; s[b] += g.ao[a]; w[b]++; } const o = g.ao.slice(); for (let i = 0; i < g.nv; i++) { const r = rep[i]; if (fresh[i] && w[r]) g.ao[i] = 0.5 * o[r] + 0.5 * s[r] / w[r]; } }
    return g;
  }
}
export const SCALE = 3.2767;
export function quant(g, SC = SCALE) {
  const n = g.nv, P = new Int16Array(n * 3), N = new Int16Array(n * 3), U = new Uint16Array(n * 2), M = new Uint8Array(n), A = new Uint8Array(n), q = x => Math.max(-32767, Math.min(32767, Math.round(x)));
  for (let i = 0; i < n * 3; i++) { P[i] = q(g.pos[i] / SC * 32767); N[i] = q(g.nor[i] * 127) * 258; }
  for (let i = 0; i < n * 2; i++) U[i] = Math.max(0, Math.min(65535, Math.round(g.uv[i] * 65535)));
  for (let i = 0; i < n; i++) { M[i] = g.mat[i]; A[i] = Math.round(255 * Math.max(0, Math.min(1, g.ao[i] < 0 ? 1 : g.ao[i]))); }
  return { P, N, U, M, A, I: n > 65535 ? new Uint32Array(g.tri) : new Uint16Array(g.tri) };
}
