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
