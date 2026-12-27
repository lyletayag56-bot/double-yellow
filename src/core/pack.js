// Reads data written by tools/lib/pack.mjs. Decodes PNG itself (no canvas), so browsers that
// add noise to canvas reads cannot corrupt heights or geometry.
const TYPES = { Int8Array, Uint8Array, Int16Array, Uint16Array, Int32Array, Uint32Array, Float32Array };

async function inflate(u8) {
  const s = new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
/** Decode an 8 or 16-bit, 1-4 channel, non-interlaced PNG to raw samples. */
export async function decodePNG(buf) {
  const u = new Uint8Array(buf), dv = new DataView(u.buffer, u.byteOffset, u.byteLength);
  let p = 8, w = 0, h = 0, bits = 8, ct = 0; const idat = [];
  while (p < u.length) {
    const len = dv.getUint32(p), type = String.fromCharCode(u[p + 4], u[p + 5], u[p + 6], u[p + 7]), d = p + 8;
    if (type === 'IHDR') { w = dv.getUint32(d); h = dv.getUint32(d + 4); bits = u[d + 8]; ct = u[d + 9]; }
    else if (type === 'IDAT') idat.push(u.subarray(d, d + len));
    else if (type === 'IEND') break;
    p = d + len + 4;
  }
  let z = idat[0];
  if (idat.length > 1) { z = new Uint8Array(idat.reduce((a, b) => a + b.length, 0)); let o = 0; for (const c of idat) { z.set(c, o); o += c.length; } }
  const raw = await inflate(z), ch = { 0: 1, 2: 3, 4: 2, 6: 4 }[ct] || 1, bpp = ch * bits >> 3, row = w * bpp;
  const out = new Uint8Array(row * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (row + 1)], s = y * (row + 1) + 1, o = y * row;
    if (f === 0) { out.set(raw.subarray(s, s + row), o); continue; }
    for (let x = 0; x < row; x++) {
      const a = x >= bpp ? out[o + x - bpp] : 0, b = y ? out[o + x - row] : 0, c = x >= bpp && y ? out[o + x - row - bpp] : 0;
      let v = raw[s + x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[o + x] = v;
    }
  }
  if (bits === 16) { const o16 = new Uint16Array(w * h * ch); for (let i = 0; i < o16.length; i++) o16[i] = out[i * 2] << 8 | out[i * 2 + 1]; return { w, h, ch, data: o16 }; }
  return { w, h, ch, data: out };
}
export function decodePack(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset), hl = dv.getUint32(4, true);
  const head = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + hl))), base = 8 + hl, arrays = {};
  for (const it of head.items) {
    const T = TYPES[it.t], bpe = T.BYTES_PER_ELEMENT, n = it.l, st = it.s, buf = new Uint8Array(n * bpe);
    let o = base + it.o;
    for (let s = 0; s < st; s++) for (let b = 0; b < bpe; b++) for (let i = s; i < n; i += st) buf[i * bpe + b] = bytes[o++];
    const U = { 1: Uint8Array, 2: Uint16Array, 4: Uint32Array }[bpe], v = new U(buf.buffer);
    if (it.p === 2) { // plane predictor, zigzag coded
      const w = it.w;
      for (let i = 0; i < n; i++) {
        const z = v[i], r = z & 1 ? -((z + 1) / 2) : z / 2, x = i % w;
        v[i] = r + (x ? v[i - 1] : 0) + (i >= w ? v[i - w] : 0) - (x && i >= w ? v[i - w - 1] : 0);
      }
    } else for (let i = st; i < n; i++) v[i] += v[i - st];
    arrays[it.n] = new T(buf.buffer);
  }
  return { meta: head.meta, arrays };
}
export async function loadPack(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return decodePack((await decodePNG(await r.arrayBuffer())).data);
}
