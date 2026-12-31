"""Python twin of tools/lib/pack.mjs. Predictors: 0 none, 1 delta by stride, 2 plane (needs width)."""
import json, struct, zlib, numpy as np
JS = {'int8':'Int8Array','uint8':'Uint8Array','int16':'Int16Array','uint16':'Uint16Array','int32':'Int32Array','uint32':'Uint32Array','float32':'Float32Array'}
def png(b, width=2048):
    h = max(1, -(-len(b) // width)); a = np.zeros(h * width, np.uint8); a[:len(b)] = np.frombuffer(b, np.uint8)
    raw = np.zeros((h, width + 1), np.uint8); raw[:, 1:] = a.reshape(h, width)
    ch = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    return b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', width, h, 8, 0, 0, 0, 0)) + ch(b'IDAT', zlib.compress(raw.tobytes(), 9)) + ch(b'IEND', b'')
def write(path, arrays, meta=None):
    """arrays: name -> (ndarray, stride) or (ndarray2d, 'plane')"""
    items, blobs, off = [], [], 0
    for name, v in arrays.items():
        a, st = v if isinstance(v, tuple) else (v, 1); U = {1: np.uint8, 2: np.uint16, 4: np.uint32}[a.dtype.itemsize]; u = np.ascontiguousarray(a).view(U); it = {}
        if st == 'plane':
            r = u.copy().astype(np.int64); p = np.zeros((r.shape[0] + 1, r.shape[1] + 1), np.int64); p[1:, 1:] = u
            d = (p[1:, 1:] - p[1:, :-1] - p[:-1, 1:] + p[:-1, :-1]).astype(np.int64); n = 8 * a.dtype.itemsize
            d = ((d + (1 << (n - 1))) % (1 << n)) - (1 << (n - 1)); d = np.where(d >= 0, d * 2, -d * 2 - 1).astype(U).ravel(); it = {'p': 2, 'w': u.shape[1]}; st = 1
        else:
            f = u.ravel(); d = f.copy(); d[st:] = f[st:] - f[:-st]
        by = d.view(np.uint8).reshape(-1, st, a.dtype.itemsize); enc = b''.join(by[:, s, b].tobytes() for s in range(st) for b in range(a.dtype.itemsize))
        items.append({'n': name, 't': JS[a.dtype.name], 'l': int(u.size), 's': st, 'o': off, **it}); blobs.append(enc); off += len(enc)
    h = json.dumps({'meta': meta or {}, 'items': items}).encode(); out = png(b'DYPK' + struct.pack('<I', len(h)) + h + b''.join(blobs)); open(path, 'wb').write(out); return len(out)
def read(path):
    """What write() has written: ({name: array}, meta). Planes come back in two dimensions."""
    b = open(path, 'rb').read(); i, raw, width = 8, b'', 0
    while i < len(b):
        n, t = struct.unpack('>I4s', b[i:i + 8]); d = b[i + 8:i + 8 + n]; i += 12 + n
        if t == b'IHDR': width, height = struct.unpack('>II', d[:8])
        elif t == b'IDAT': raw += d
    a = np.frombuffer(zlib.decompress(raw), np.uint8).reshape(height, width + 1); assert not a[:, 0].any(); a = a[:, 1:].tobytes(); assert a[:4] == b'DYPK'; n = struct.unpack('<I', a[4:8])[0]; h = json.loads(a[8:8 + n]); a = a[8 + n:]; out = {}
    for it in h['items']:
        T = np.dtype(it['t'][:-5].lower()); k = T.itemsize; st = it['s']; m = it['l']; by = np.frombuffer(a, np.uint8, m * k, it['o']); u = by.reshape(st, k, m // st).transpose(2, 0, 1).reshape(-1).copy().view({1: np.uint8, 2: np.uint16, 4: np.uint32}[k])
        if it.get('p') == 2: w = it['w']; d = u.astype(np.int64).reshape(-1, w); d = np.where(d & 1, -(d + 1) // 2, d // 2); u = (np.cumsum(np.cumsum(d, 0), 1) % (1 << (8 * k))).astype(u.dtype)
        else: u = (np.cumsum(u.reshape(-1, st).astype(np.uint64), 0) % (1 << (8 * k))).astype(u.dtype).reshape(-1)
        out[it['n']] = u.view(T)
    return out, h['meta']
