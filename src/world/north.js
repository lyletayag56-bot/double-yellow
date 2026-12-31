// Tall Pines, the wooded land in the north-east, lies on a tile of its own (made by tools/world/north.py). Here the finished island and the tile are put together
// on the bigger square of size.js. The island keeps every one of its points; around both there is only the floor of the sea.
import { N, PX, X0, Z0 } from './size.js';

/** The island: 2048 points each way, up to the west and south edge of the square. The tile: where it begins, columns and rows. */
export const ISLAND = { n: 2048, i: 0, j: 512 }, TILE = { x: 1280, z: -3840, nx: 1024, nz: 1280, i: (1280 - X0) / PX, j: (-3840 - Z0) / PX };
const DEEP = -46, FALL = 170; // the floor of the sea falls away beyond the edge of the island as it does in north.py

/** A map of the whole square from the one of the island and the one of the tile, both k points of the ground to a point of the map. rest: what there is anywhere else. */
export function widen(island, tile, k = 1, rest = 0) {
  const S = N / k, n = ISLAND.n / k, nx = TILE.nx / k, nz = TILE.nz / k, o = new island.constructor(S * S); if (rest) o.fill(rest);
  for (let j = 0; j < n; j++) o.set(island.subarray(j * n, (j + 1) * n), (j + ISLAND.j / k) * S + ISLAND.i / k);
  for (let j = 0; j < nz; j++) o.set(tile.subarray(j * nx, (j + 1) * nx), (j + TILE.j / k) * S + TILE.i / k); return o;
}
/** The same for the heights, with the floor of the sea around them. */
export function ground(island, tile) {
  const H = widen(island, tile), n = ISLAND.n, i1 = ISLAND.i + n, at = (j, i) => island[Math.max(0, j - ISLAND.j) * n + Math.min(n - 1, i)] - DEEP;
  for (let j = 0; j < N; j++) { const v = Math.max(0, ISLAND.j - j), a = v ? 0 : i1; for (let i = a; i < N; i++) { if (i >= TILE.i && j < TILE.j + TILE.nz) break; const u = Math.max(0, i - i1 + 1); H[j * N + i] = DEEP + at(j, i) * Math.exp(-Math.hypot(u, v) * PX / FALL); } } return H;
}
/** The painted colours of the ground as one picture. */
export async function picture(base = './assets/world/') {
  const [a, b] = await Promise.all(['ground.webp', 'north.webp'].map(async f => createImageBitmap(await (await fetch(base + f)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }))), c = document.createElement('canvas'), g = c.getContext('2d'), n = ISLAND.n, { i, j } = ISLAND; c.width = c.height = N;
  g.imageSmoothingEnabled = false; g.drawImage(a, 0, 0, n, 1, i, 0, n, j); g.drawImage(a, n - 1, 0, 1, n, i + n, j, N - n - i, n); g.drawImage(a, i, j); g.drawImage(b, TILE.i, TILE.j); a.close(); b.close(); return c;
}
