// Packs named typed arrays plus JSON metadata into a lossless 8-bit grayscale PNG.
// Layout before PNG framing: 'DYPK' u32 headerLen, header JSON (utf8), then array payloads.
// Each payload is byte-shuffled per element and delta-coded, which roughly halves mesh data after deflate.
import zlib from 'node:zlib';
import fs from 'node:fs';

const TYPES = { Int8Array, Uint8Array, Int16Array, Uint16Array, Int32Array, Uint32Array, Float32Array };

function encode(arr, stride) {
  // stride = elements per record. Delta against the previous record, then split into byte planes.
  const bpe = arr.BYTES_PER_ELEMENT, n = arr.length;
  let src;
  if (arr instanceof Float32Array) src = new Uint32Array(arr.buffer.slice(arr.byteOffset, arr.byteOffset + arr.byteLength));
  else src = new ({ 1: Uint8Array, 2: Uint16Array, 4: Uint32Array }[bpe])(arr.buffer.slice(arr.byteOffset, arr.byteOffset + arr.byteLength));
  const d = new src.constructor(n);
  for (let i = 0; i < n; i++) d[i] = i >= stride ? src[i] - src[i - stride] : src[i];
  const bytes = new Uint8Array(d.buffer), out = new Uint8Array(bytes.length);
  let o = 0;
  for (let s = 0; s < stride; s++) for (let b = 0; b < bpe; b++) for (let i = s; i < n; i += stride) out[o++] = bytes[i * bpe + b];
  return out;
}

const crcT = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = b => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => {
  const t = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(data.length + 12);
  out.writeUInt32BE(data.length, 0); t.copy(out, 4); out.writeUInt32BE(crc(t), data.length + 8); return out;
};
export function bytesToPNG(bytes, width = 2048) {
  const h = Math.max(1, Math.ceil(bytes.length / width));
  const raw = Buffer.alloc(h * (width + 1));
  for (let y = 0; y < h; y++) Buffer.from(bytes.buffer, bytes.byteOffset + y * width, Math.min(width, bytes.length - y * width)).copy(raw, y * (width + 1) + 1);
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
/** arrays: { name: TypedArray | {data: TypedArray, stride} }  meta: any JSON */
export function writePack(path, arrays, meta = {}) {
  const items = [], blobs = [];
  let off = 0;
  for (const [name, v] of Object.entries(arrays)) {
    const data = v.data || v, stride = v.stride || 1;
    const enc = encode(data, stride);
    items.push({ n: name, t: data.constructor.name, l: data.length, s: stride, o: off });
    blobs.push(enc); off += enc.length;
  }
  const head = Buffer.from(JSON.stringify({ meta, items }));
  const pre = Buffer.alloc(8); pre.write('DYPK', 0); pre.writeUInt32LE(head.length, 4);
  const all = Buffer.concat([pre, head, ...blobs.map(b => Buffer.from(b.buffer, b.byteOffset, b.length))]);
  const png = bytesToPNG(all); fs.writeFileSync(path, png);
  return png.length;
}
