// How the light in each tunnel is set up. Everything that can be inside one reads these numbers: the walls, the road, the cars, the people (see GLSL_LIGHT in shared.js).
import * as THREE from 'three';

export const lin = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
/** What a face of a tunnel is made of. */
export const K = { PLAIN: 0, PANEL: 1, VAULT: 2, PATH: 3, KERB: 4, GUTTER: 5, LAMP: 6, SHEET: 7, ROCK: 9, TIMBER: 10, STONE: 11, SMOOTH: 12, DAY: 13, RIB: 14 };

const V = (...a) => ({ value: new THREE.Vector4(...a) }), FAR = 1e6, made = new Map();
/** lamp: [height, metres between them, how far off the centre line, how strong], light: their colour, haze: [colour, density], kind: 0 the mountain, 1 the sea, 2 the mine. */
export const STYLE = {
  orrin: { kind: 0, lamp: [6.55, 10, 4.3, 132], light: [1.10, .74, .42], haze: [.21, .125, .055, .0028] },
  gull: { kind: 1, lamp: [6.55, 10, 4.3, 126], light: [.92, 1.04, 1.08], haze: [.070, .150, .165, .0030] },
  mine: { kind: 2, lamp: [4.55, 8, .02, 62], light: [1.0, .74, .46], haze: [.085, .058, .034, .0055] }
};
/** The uniforms of one tunnel, shared by all its materials and copied for whoever drives through it. */
export function styleOf(T) {
  let u = made.get(T); if (u) return u; const S = STYLE[T.id] || STYLE.orrin, H = T.hall, G = T.glass, [lh, ld, lx, lk] = S.lamp;
  made.set(T, u = { uTubeA: V(T.B.wall, lh, ld, lx), uTubeC: V(...S.light, lk), uTubeE: V(T.s0, T.s1, H ? H.s0 : FAR, H ? H.s1 : FAR + 1), uTubeG: V(G ? G.s0 : FAR, G ? G.s1 : FAR + 1, H ? H.open : 0, S.kind), uTubeH: V(...S.haze), uTubeB: H ? V(H.bay[0], H.bay[1], H.ease, H.more) : V(FAR, FAR, 1, 0) }); return u;
}
