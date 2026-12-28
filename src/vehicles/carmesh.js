// Loads car and wheel geometry packs and builds tyres. Geometry only: materials live in the renderer.
// Attributes: position (metres), normal, uv, aMat (Uint8 slot), aAO (Uint8 normalised). See docs/DESIGN.md for slots.
import * as THREE from 'three';
import { loadPack } from '../core/pack.js';

const BASE = new URL('../../assets/cars/', import.meta.url), cars = new Map(), tyres = new Map();
let wheels = null;

function build(arrays, key, scale) {
  const h = arrays[`${key}.h.p`] && 'h', x = arrays[`${key}.x.p`] && 'x'; if (!h && !x) return null;
  const A = (s, k) => arrays[`${key}.${s}.${k}`], nh = h ? A('h', 'm').length : 0, nx = x ? A('x', 'm').length : 0, n = nh * 2 + nx, k = scale / 32767;
  const P = new Float32Array(n * 3), N = new Int16Array(n * 3), U = new Uint16Array(n * 2), M = new Uint8Array(n), O = new Uint8Array(n);
  const ih = h ? A('h', 'i') : [], ix = x ? A('x', 'i') : [], I = n > 65535 ? new Uint32Array(ih.length * 2 + ix.length) : new Uint16Array(ih.length * 2 + ix.length);
  const put = (s, off, sx) => { const p = A(s, 'p'), q = A(s, 'n'); for (let i = 0; i < p.length; i += 3) { const o = off * 3 + i; P[o] = p[i] * k * sx; P[o + 1] = p[i + 1] * k; P[o + 2] = p[i + 2] * k; N[o] = q[i] * sx; N[o + 1] = q[i + 1]; N[o + 2] = q[i + 2]; } U.set(A(s, 'u'), off * 2); M.set(A(s, 'm'), off); O.set(A(s, 'a'), off); };
  if (h) { put('h', 0, 1); put('h', nh, -1); I.set(ih, 0); for (let i = 0, o = ih.length; i < ih.length; i += 3) { I[o++] = ih[i] + nh; I[o++] = ih[i + 2] + nh; I[o++] = ih[i + 1] + nh; } }
  if (x) { put('x', nh * 2, 1); const o = ih.length * 2; for (let i = 0; i < ix.length; i++) I[o + i] = ix[i] + nh * 2; }
  return geometry(P, N, U, M, O, I);
}
function geometry(P, N, U, M, O, I) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2, true));
  g.setAttribute('aMat', new THREE.BufferAttribute(M, 1)); g.setAttribute('aAO', new THREE.BufferAttribute(O, 1, true)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingBox(); g.computeBoundingSphere(); return g;
}
/** -> { meta, body:[lod0,lod1,lod2], glass:[lod0,lod1], parts:{ spoiler:{name:geo}, kit:{}, hood:{} } } */
export function loadCarGeometry(id) {
  if (!cars.has(id)) cars.set(id, loadPack(new URL(`${id}.png`, BASE)).then(({ meta, arrays }) => {
    const g = k => build(arrays, k, meta.scale), out = { meta, body: [g('body0'), g('body1'), g('body2')], glass: [g('glass0'), g('glass1')].filter(Boolean), parts: { spoiler: {}, kit: {}, hood: {} } }; for (const n of ['fork', 'stand', 'legs', 'torso', 'glove', 'wheelF', 'wheelR']) if (meta.keys.includes(n + '0')) out[n] = [g(n + '0'), g(n + '1') || g(n + '0')]; if (meta.keys.includes('limb')) out.limb = g('limb');
    for (const k of meta.keys) if (k.startsWith('part:')) { const [, kind, name] = k.split(':'); (out.parts[kind] ||= {})[name] = g(k); }
    return out;
  }).catch(e => { cars.delete(id); throw e; }));
  return cars.get(id);
}
/** The driver's-eye interior: { meta, cab, wheel, brake, shift, hand, arm }. The hand carries a second shape (aP2, aN2): open instead of gripping. Loaded only for cars a player sits in. */
export function loadCabin(id) { const k = id + '_in'; if (!cars.has(k)) cars.set(k, loadPack(new URL(`${k}.png`, BASE)).then(({ meta, arrays }) => { const G = { meta, ...Object.fromEntries(['cab', 'wheel', 'brake', 'shift', 'hand', 'arm'].map(n => [n, build(arrays, n, meta.scale)])) }; G.hand.setAttribute('aP2', new THREE.BufferAttribute(Float32Array.from(arrays['hand.x.q'], v => v * meta.scale / 32767), 3)); G.hand.setAttribute('aN2', new THREE.BufferAttribute(arrays['hand.x.o'], 3, true)); return G; }).catch(e => { cars.delete(k); throw e; })); return cars.get(k); }
/** -> { meta, rims:{ style:[lod0,lod1] }, disc, caliper }. Rims are unit radius and unit width, outer face toward +X. */
export function loadWheels() {
  return wheels ||= loadPack(new URL('wheels.png', BASE)).then(({ meta, arrays }) => {
    const rims = {}; for (const s of meta.styles) rims[s] = [build(arrays, `rim:${s}:0`, meta.scale), build(arrays, `rim:${s}:1`, meta.scale)];
    return { meta, rims, disc: build(arrays, 'disc', meta.scale), caliper: build(arrays, 'caliper', meta.scale) };
  }).catch(e => { wheels = null; throw e; });
}

/** Tyre centred on the origin, axle along X, outer sidewall toward +X. uv.x runs around, uv.y from inner bead (0) to outer bead (1). */
export function makeTyre(R, rimR, width, type = 'sport', lod = 0) {
  const key = [R, rimR, width, type, lod].join(); if (tyres.has(key)) return tyres.get(key);
  const off = type === 'offroad', rally = type === 'rally', slick = type === 'slick', H = R - rimR, w = width / 2, sh = off ? 0.16 : type === 'street' ? 0.26 : 0.17;
  const prof = [], add = (x, r, d = 0) => prof.push([x, r, d]); // d = tread flag, groove depth handled by angle for lugs
  const beadW = w * 0.90, bulge = w * 1.035;
  const sideIn = [[-beadW, rimR * 0.985], [-beadW - 0.004, rimR + H * 0.10], [-bulge, rimR + H * 0.46], [-w, rimR + H * 0.76]], sideOut = sideIn.map(([x, r]) => [-x, r]).reverse();
  const grooves = slick ? [] : off ? [-0.36, 0, 0.36] : rally ? [-0.45, -0.15, 0.15, 0.45] : type === 'street' ? [-0.5, -0.17, 0.17, 0.5] : [-0.42, -0.05, 0.38], gd = off ? 0.013 : 0.007, gw = off ? 0.012 : 0.0052;
  for (const [x, r] of sideIn) add(x, r);
  const crown = x => R - (off ? 0.008 : 0.004) * (x / w) ** 2 - sh * H * 0.5 * Math.pow(Math.abs(x / w), 9);
  if (lod < 2) {
    add(-w * 0.985, R - H * 0.10); const xs = [-w * 0.93, -w * 0.82]; for (const g of lod ? [] : grooves) xs.push([g * w]); xs.push(w * 0.82, w * 0.93);
    for (const x of xs) if (Array.isArray(x)) { const c = x[0]; add(c - gw, crown(c), 1); add(c - gw * 0.8, crown(c) - gd, 2); add(c + gw * 0.8, crown(c) - gd, 2); add(c + gw, crown(c), 1); } else add(x, crown(x), 1);
    if (lod) add(0, R, 1); prof.sort((a, b) => 0); add(w * 0.985, R - H * 0.10);
  } else { add(-w * 0.93, crown(w * 0.93), 1); add(w * 0.93, crown(w * 0.93), 1); }
  for (const [x, r] of sideOut) add(x, r);
  if (lod === 1) { const mid = prof.findIndex(p => p[0] === 0 && p[1] === R); const m = prof.splice(mid, 1)[0]; prof.splice(prof.findIndex(p => p[0] > 0), 0, m); }
  // profile with normals; corners sharper than ~35 degrees get two vertices so grooves shade crisply
  const L = prof.length, sn = []; for (let i = 0; i < L - 1; i++) { const dx = prof[i + 1][0] - prof[i][0], dr = prof[i + 1][1] - prof[i][1], l = Math.hypot(dx, dr) || 1; sn.push([-dr / l, dx / l]); }
  const pv = [], join = []; for (let i = 0; i < L; i++) { const A = sn[i - 1] || sn[i], B = sn[i] || sn[i - 1], c = A[0] * B[0] + A[1] * B[1]; if (c < 0.82 && i && i < L - 1) { pv.push([...prof[i], ...A, i]); pv.push([...prof[i], ...B, i]); } else { const n = [A[0] + B[0], A[1] + B[1]], l = Math.hypot(...n) || 1; pv.push([...prof[i], n[0] / l, n[1] / l, i]); } }
  const lugs = off ? 26 : rally ? 34 : 0, n = lod === 2 ? 14 : lod === 1 ? 26 : lugs ? lugs * 4 : 52, m = pv.length, P = [], N = [], U = [], A = [], I = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i < m; i++) {
    const [x, r0, d, nx, nr, k] = pv[i], a = j / n * 2 * Math.PI, ca = Math.cos(a), sa = Math.sin(a); let r = r0, ao = d === 2 ? 55 : k === 0 || k === L - 1 ? 120 : 225;
    if (lugs && lod === 0 && d === 1) { const ph = (j + (k % 2 ? 2 : 0)) % 4; if (ph === 3 || (ph === 0 && off)) { r -= off ? 0.011 : 0.005; ao = 95; } }
    P.push(x, r * ca, r * sa); N.push(nx, nr * ca, nr * sa); U.push(j / n, k / (L - 1)); A.push(ao);
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < m - 1; i++) { if (pv[i][5] === pv[i + 1][5]) continue; const a = j * m + i, b = a + 1, c = a + m, d = c + 1; I.push(a, d, b, a, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setIndex(I);
  g.setAttribute('normal', new THREE.BufferAttribute(Int16Array.from(N, v => Math.round(v * 32767)), 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(Uint16Array.from(U, v => Math.round(v * 65535)), 2, true));
  g.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(P.length / 3).fill(15), 1)); g.setAttribute('aAO', new THREE.BufferAttribute(Uint8Array.from(A), 1, true)); g.computeBoundingBox(); g.computeBoundingSphere();
  tyres.set(key, g); return g;
}
