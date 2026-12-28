"""Stage 1: Sorrel Island base terrain. Stream-power erosion on an uplift map, then droplet erosion for detail."""
import numpy as np, heapq, sys, os
from numba import njit, prange
from scipy import ndimage as ndi

import os as _os
OUT = _os.environ.get('DY_CACHE', _os.path.join(_os.path.dirname(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__)))), '.cache', 'world')); _os.makedirs(OUT, exist_ok=True)
W = 5120.0
SEA = 0.0
CITY_Y = 4.2
# Port Lantern climbs the hill behind its boulevard: level up to HILL[1], then an even slope, level again beyond HILL[0].
# src/world/hill.js holds the same numbers.
HILL = (1100.0, 1530.0, .06, .0009)  # z at the top, z at the foot, slope, curvature of both ends (1/m)
def city_y(z):
    z0, z1, s, k = HILL; L = s / k; a = np.clip(z1 - np.asarray(z, float), 0, z1 - z0); A = z1 - z0
    return CITY_Y + np.where(a < L, k * a * a / 2, np.where(a < A - L, s * (a - L / 2), s * (A - L) - k * (A - a) ** 2 / 2))
def city_slope(z):
    """dy/dz: negative, because north is uphill."""
    z0, z1, s, k = HILL; L = s / k; a = np.clip(z1 - np.asarray(z, float), 0, z1 - z0); A = z1 - z0
    return -np.where(a < L, k * a, np.where(a < A - L, s, k * (A - a)))
def in_city(x, z, m=0.0):
    """The paved ground of the city: the old town by the bay, and the narrower hill districts above it."""
    return (x > -152 - m) & (z < 1850 + m) & (((z > 1428 - m) & (x < 905 + m)) | ((z > 1098 - m) & (x < 790 + m)))

@njit(inline='always')
def _hash(ix, iy, seed):
    h = (ix * 374761393 + iy * 668265263 + seed * 1274126177) & 0xffffffff
    h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff
    return (h ^ (h >> 16)) & 0xffffffff

@njit(inline='always')
def _g(ix, iy, fx, fy, seed):
    a = _hash(ix, iy, seed) * 1.4629180792671596e-09
    return np.cos(a) * fx + np.sin(a) * fy

@njit(parallel=True, fastmath=True)
def fbm(X, Z, wl, octv, seed, gain=0.5, ridged=False):
    out = np.zeros(X.shape, np.float64)
    H, V = X.shape
    for j in prange(H):
        for i in range(V):
            f = 1.0 / wl; a = 1.0; s = 0.0; n = 0.0; prev = 1.0
            for o in range(octv):
                x = X[j, i] * f + 137.31 * o; y = Z[j, i] * f - 71.7 * o
                ix = int(np.floor(x)); iy = int(np.floor(y)); fx = x - ix; fy = y - iy
                u = fx * fx * fx * (fx * (fx * 6 - 15) + 10); v = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
                g = (1 - v) * ((1 - u) * _g(ix, iy, fx, fy, seed + o) + u * _g(ix + 1, iy, fx - 1, fy, seed + o)) + v * ((1 - u) * _g(ix, iy + 1, fx, fy - 1, seed + o) + u * _g(ix + 1, iy + 1, fx - 1, fy - 1, seed + o))
                g *= 1.5
                if ridged:
                    r = 1.0 - abs(g); r = r * r * prev; prev = min(1.0, max(0.0, r * 1.6)); s += r * a
                else: s += g * a
                n += a; a *= gain; f *= 2.0
            out[j, i] = s / n
    return out

def grid(N):
    c = (np.arange(N) + 0.5) / N * W - W / 2
    return np.meshgrid(c, c)

def sm(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def gauss(X, Z, cx, cz, rx, rz=None, rot=0.0):
    rz = rz or rx; c, s = np.cos(rot), np.sin(rot)
    u = (X - cx) * c + (Z - cz) * s; v = -(X - cx) * s + (Z - cz) * c
    return np.exp(-((u / rx) ** 2 + (v / rz) ** 2))

def coast(X, Z):
    """Approximate signed distance to the shore in metres, positive on land."""
    wx = fbm(X, Z, 1500, 3, 11) * 300; wz = fbm(X, Z, 1500, 3, 23) * 300
    x, z = X + wx, Z + wz
    d = (1 - np.sqrt((x / 2290) ** 2 + (z / 2190) ** 2)) * 2240
    d += fbm(X, Z, 1150, 3, 131) * 330 + fbm(X, Z, 420, 4, 31) * 120
    d -= gauss(X, Z, 800, 2330, 470, 430) * 760      # Lantern Bay
    d -= gauss(X, Z, 1700, 1500, 430, 330, 0.75) * 640  # the strait to Gull Key
    d -= gauss(X, Z, -2380, 560, 330, 230, 0.3) * 620     # Copper Cove, west
    d -= gauss(X, Z, 1010, -2150, 190, 520, -0.25) * 640  # north inlet
    d -= gauss(X, Z, -1500, -2000, 420, 300, 0.6) * 380   # north-west bight
    d += gauss(X, Z, -190, 2080, 460, 230) * 420     # headland west of the city
    d += gauss(X, Z, 2250, -820, 250, 200, 0.4) * 520     # Kestrel Point, east
    d += gauss(X, Z, -2250, -900, 300, 220) * 330     # western cape
    key = 360 - np.sqrt((X - 1965) ** 2 + ((Z - 1930) * 1.12) ** 2) + fbm(X, Z, 260, 3, 77) * 85
    return np.maximum(d, key), key

@njit
def priority_flood(h, sea):
    """Receivers for every land cell, routed out of pits. Returns receiver index, distance, processing order."""
    N = h.shape[0]; n = N * N
    rec = np.arange(n); dist = np.ones(n); order = np.empty(n, np.int64); cnt = 0
    done = np.zeros(n, np.uint8); f = h.copy().reshape(n)
    heap = [(0.0, 0)]; heap.pop()
    fs = sea.reshape(n)
    for i in range(n):
        if fs[i]:
            done[i] = 1; order[cnt] = i; cnt += 1
            y, x = i // N, i % N
            edge = False
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    yy, xx = y + dy, x + dx
                    if 0 <= yy < N and 0 <= xx < N and not fs[yy * N + xx]: edge = True
            if edge: heapq.heappush(heap, (f[i], i))
    while heap:
        hv, i = heapq.heappop(heap); y, x = i // N, i % N
        if not fs[i]: order[cnt] = i; cnt += 1
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if dy == 0 and dx == 0: continue
                yy, xx = y + dy, x + dx
                if 0 <= yy < N and 0 <= xx < N:
                    k = yy * N + xx
                    if not done[k]:
                        done[k] = 1; rec[k] = i; dist[k] = 1.41421356 if dy and dx else 1.0
                        heapq.heappush(heap, (max(f[k], hv + 1e-4), k))
    # steepest descent wherever a real downhill neighbour exists
    for i in range(n):
        if fs[i]: continue
        y, x = i // N, i % N; best = 0.0
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if dy == 0 and dx == 0: continue
                yy, xx = y + dy, x + dx
                if 0 <= yy < N and 0 <= xx < N:
                    d = 1.41421356 if dy and dx else 1.0; s = (f[i] - f[yy * N + xx]) / d
                    if s > best: best = s; rec[i] = yy * N + xx; dist[i] = d
    return rec, dist, order

@njit
def topo(rec, n):
    cnt = np.zeros(n, np.int64)
    for i in range(n):
        if rec[i] != i: cnt[rec[i]] += 1
    st = np.empty(n, np.int64); top = 0; out = np.empty(n, np.int64); k = 0
    for i in range(n):
        if cnt[i] == 0: st[top] = i; top += 1
    while top:
        top -= 1; i = st[top]; out[k] = i; k += 1; r = rec[i]
        if r != i:
            cnt[r] -= 1
            if cnt[r] == 0: st[top] = r; top += 1
    return out[:k]

@njit
def sp_step(h, U, K, rec, dist, order, dx, dt, sea):
    n = h.size; A = np.ones(n) * dx * dx
    for q in range(order.size):
        i = order[q]
        if rec[i] != i: A[rec[i]] += A[i]
    for q in range(order.size - 1, -1, -1):
        i = order[q]
        if sea[i]: continue
        f = K[i] * np.sqrt(A[i]) * dt / (dist[i] * dx)
        h[i] = (h[i] + dt * U[i] + f * h[rec[i]]) / (1 + f)
    return A

@njit(parallel=True)
def talus(h, sea, dx, smax, rate):
    N = h.shape[0]; o = h.copy()
    for y in prange(1, N - 1):
        for x in range(1, N - 1):
            if sea[y, x]: continue
            s = 0.0
            for dy, dxx in ((0, 1), (1, 0), (0, -1), (-1, 0)):
                d = h[y + dy, x + dxx] - h[y, x]; m = smax[y, x] * dx
                if d > m: s += d - m
                elif d < -m: s += d + m
            o[y, x] = h[y, x] + s * rate
    return o

@njit
def droplets(h, n, seed, strength):
    N = h.shape[0]; np.random.seed(seed)
    for _ in range(n):
        x = np.random.random() * (N - 3) + 1; y = np.random.random() * (N - 3) + 1
        dx = dy = 0.0; sp = 1.0; w = 1.0; sed = 0.0
        for _s in range(72):
            ix, iy = int(x), int(y); u, v = x - ix, y - iy
            a, b, c, d = h[iy, ix], h[iy, ix + 1], h[iy + 1, ix], h[iy + 1, ix + 1]
            gx = (b - a) * (1 - v) + (d - c) * v; gy = (c - a) * (1 - u) + (d - b) * u
            h0 = a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v
            dx = dx * 0.08 - gx * 0.92; dy = dy * 0.08 - gy * 0.92
            l = np.sqrt(dx * dx + dy * dy)
            if l < 1e-7: break
            dx /= l; dy /= l; x += dx; y += dy
            if x < 1 or y < 1 or x > N - 3 or y > N - 3: break
            jx, jy = int(x), int(y); p, q = x - jx, y - jy
            h1 = h[jy, jx] * (1 - p) * (1 - q) + h[jy, jx + 1] * p * (1 - q) + h[jy + 1, jx] * (1 - p) * q + h[jy + 1, jx + 1] * p * q
            if h1 < 0.0: break
            dh = h1 - h0; cap = max(-dh, 0.004) * sp * w * 5.0; k = strength[iy, ix]
            if sed > cap or dh > 0:
                am = min(dh, sed) if dh > 0 else (sed - cap) * 0.25; sed -= am
                h[iy, ix] += am * (1 - u) * (1 - v); h[iy, ix + 1] += am * u * (1 - v); h[iy + 1, ix] += am * (1 - u) * v; h[iy + 1, ix + 1] += am * u * v
            else:
                am = min((cap - sed) * 0.28, -dh) * k; sed += am
                tw = 0.0
                for oy in range(-2, 3):
                    for ox in range(-2, 3):
                        r = 2.4 - np.sqrt(ox * ox + oy * oy)
                        if r > 0: tw += r
                for oy in range(-2, 3):
                    for ox in range(-2, 3):
                        r = 2.4 - np.sqrt(ox * ox + oy * oy); yy, xx = iy + oy, ix + ox
                        if r > 0 and 0 <= yy < N and 0 <= xx < N: h[yy, xx] -= am * r / tw
            sp = np.sqrt(max(0.0, sp * sp - dh * 4.0)); w *= 0.985

def build():
    N = 512; X, Z = grid(N); dx = W / N
    D, key = coast(X, Z)
    sea = D <= 0
    r = lambda *a, **k: fbm(X, Z, *a, **k)
    mount = gauss(X, Z, -120, -1330, 1120, 640, -0.08)
    peak = gauss(X, Z, -260, -1420, 330, 300) + 0.55 * gauss(X, Z, 470, -1330, 300, 230) + 0.5 * gauss(X, Z, -900, -1260, 280, 240)
    wood = gauss(X, Z, 1420, -250, 700, 980, 0.1)
    U = 0.05 + 1.0 * mount + 1.35 * peak + 0.34 * wood + 0.05 * gauss(X, Z, -100, 250, 900)
    U *= np.clip(1 + 1.15 * r(820, 3, 5) + 0.5 * r(300, 3, 6), 0.12, 3)
    U *= 1 - 0.86 * gauss(X, Z, 150, -1330, 150, 620, 0.12)   # the saddle that Orrin Pass uses
    U = np.maximum(U, 0.02) * sm(0, 160, D)
    K = np.ones((N, N)) * 0.0135 * (1 + 0.35 * r(500, 3, 9))
    h = np.maximum(0, r(300, 5, 3) * 6 + 6) * (~sea)
    kd = 0.40 + 0.35 * np.clip(wood, 0, 1)
    for it in range(150):
        rec, dist, _ = priority_flood(h, sea)
        order = topo(rec, N * N)
        flat = h.reshape(-1).copy()
        A = sp_step(flat, U.reshape(-1) * 1.0, K.reshape(-1), rec, dist, order, dx, 4.0, sea.reshape(-1))
        h = flat.reshape(N, N)
        for _ in range(2): h = talus(h, sea, dx, 0.60 + 0.42 * np.clip(peak, 0, 1), 0.2)
        h = np.where(sea, h, h + kd * (ndi.uniform_filter(h, 3) - h))
    print('stream power max', h.max(), 'at', np.unravel_index(h.argmax(), h.shape))
    np.save(f'{OUT}/sp512.npy', h)
    A = A.reshape(N, N)

    # upsample to 1024 and add finer erosion
    M = 1024; X, Z = grid(M); D, key = coast(X, Z)
    r = lambda *a, **k: fbm(X, Z, *a, **k)
    h = ndi.zoom(h, 2, order=3, mode='nearest', grid_mode=True)
    h = ndi.gaussian_filter(h, 0.8)
    target = 640.0; h *= target / h.max()
    hi = sm(60, 300, h)
    h += r(420, 5, 41) * (5 + 30 * hi) + r(110, 4, 43) * (0.7 + 4.5 * hi)

    # broad lowlands: rolling farmland
    mount = gauss(X, Z, -120, -1370, 1150, 640, -0.08); wood = gauss(X, Z, 1420, -250, 760, 1040, 0.1)
    low = 1 - np.clip(mount * 1.3 + wood * 1.1, 0, 1)
    roll = 25 + r(1000, 3, 51) * 46 + r(380, 3, 53) * 15
    h = h * (1 - 0.55 * low) + np.maximum(roll, 3) * low * sm(0, 420, D)

    # Amber Mesa: stacked flat-topped tablelands with canyons between
    mesa = sm(0.22, 0.62, gauss(X, Z, -1560, -180, 860, 830, 0.2) + r(500, 3, 61) * 0.10)
    n = r(620, 4, 63) + 0.55 * r(240, 3, 65)
    can = fbm(X + r(300, 2, 67) * 90, Z + r(300, 2, 69) * 90, 760, 2, 71, 0.5, True)
    t1 = sm(-0.02, 0.05, n - 0.02); t2 = sm(0.0, 0.05, n - 0.20); t3 = sm(0, 0.045, n - 0.36)
    mh = 26 + 5 * r(180, 3, 73) + t1 * (52 + 8 * r(130, 3, 75)) + t2 * 48 + t3 * 44
    mh -= sm(0.72, 0.9, can) * 26 * t1
    mh = np.maximum(mh, 14)
    strata = np.sin(mh * 0.42 + r(200, 2, 79) * 2.0) * 1.6 * sm(0.15, 0.6, np.hypot(*np.gradient(mh, W / M)))
    h = h * (1 - mesa) + (mh + strata) * mesa * sm(0, 170, D)

    # droplet erosion, strongest in the mountains
    st = np.clip(0.25 + 0.9 * mount + 0.5 * wood - 0.35 * mesa, 0.08, 1.0)
    hh = (h / (W / M)).copy(); droplets(hh, 260000, 7, st * 0.8); h = hh * (W / M)
    h = ndi.gaussian_filter(h, 0.55)

    # Kettle Lake basin
    LAKE = (760, -640, 78.0)
    dl = np.sqrt(((X - LAKE[0]) / 1.3) ** 2 + (Z - LAKE[1]) ** 2) + r(300, 3, 81) * 85
    bowl = LAKE[2] + np.where(dl < 215, np.maximum((dl - 215) * 0.17, -13), (dl - 215) * 0.075)
    k = sm(620, 230, dl); h = h * (1 - k) + bowl * k
    lip = LAKE[2] + 0.6 + np.minimum((dl - 215) * 0.04, (430 - dl) * 0.32)
    h = np.where(dl > 212, np.maximum(h, np.where(dl < 700, lip, -99)), h)

    # The Pan: dead-flat salt
    pan = sm(1.0, 0.70, np.sqrt(((X + 1390) / 710) ** 2 + ((Z - 1080) / 420) ** 2) + r(300, 3, 83) * 0.12)
    h = h * (1 - pan) + 7.0 * pan
    # Port Lantern plateau
    cx = np.maximum(np.abs(X - 330) - 470, 0); cz = np.maximum(np.abs(Z - 1640) - 250, 0)
    city = sm(210, 25, np.hypot(cx, cz) + r(200, 3, 87) * 40)
    h = h * (1 - city) + CITY_Y * city
    # Fennimore village green and the circuit ground, softened not flattened
    for (a, b, ra, rb, lev) in ((-150, 230, 330, 260, None), (-690, 1560, 520, 300, None)):
        m = sm(1.15, 0.6, np.hypot((X - a) / ra, (Z - b) / rb)); s = ndi.gaussian_filter(h, 22)
        h = h * (1 - m * 0.88) + s * m * 0.88

    # shoreline: beaches in the south and east, cliffs in the north and west
    beach = np.clip(sm(300, 1300, Z) + 0.6 * sm(1300, 2000, X) + sm(-120, 0, key), 0, 1) * (1 - 0.85 * mesa)
    prof = np.where(D < 34, D * 0.055, 1.87 + (D - 34) * (0.07 + 0.0011 * np.clip(D - 34, 0, 500)))
    h = np.where(D > 0, h * (1 - beach) + np.minimum(h, prof) * beach, h)
    h = np.where(D > 0, np.maximum(h, np.minimum(D * 0.06, 1.6)), h)
    floor = -np.minimum(46, np.where(-D < 60, -D * (0.05 + 0.10 * (1 - beach)), 60 * (0.05 + 0.10 * (1 - beach)) + (-D - 60) * 0.11))
    h = np.where(D <= 0, floor + r(150, 3, 85) * np.clip(-D / 120, 0, 1) * 3, h)
    # straight quay along the city's bay side, dredged water in front of it
    q = (X > 118) & (X < 902); dz = Z - 1850
    dredge = sm(20, 175, X) * sm(1010, 880, X) * sm(430, 250, dz) * (dz > 0)
    h = np.where(dz > 0, np.minimum(h, h * (1 - dredge) - 7.5 * dredge), h)
    h = np.where((dz > 0) & (dz < 200) & q, np.minimum(h, -7.0), h)
    h = np.where((dz <= 0) & (dz > -260) & q, CITY_Y, h)
    np.save(f'{OUT}/h1024.npy', h); np.save(f'{OUT}/D1024.npy', D); np.save(f'{OUT}/mesa1024.npy', mesa); np.save(f'{OUT}/pan1024.npy', pan); np.save(f'{OUT}/city1024.npy', city)
    print('height', h.min(), h.max(), 'land km2', (h > 0).mean() * (W / 1000) ** 2)
    return h

def shade(h, N, path, roads=None):
    from PIL import Image
    dx = W / h.shape[0]; gy, gx = np.gradient(h, dx)
    nx, nz = -gx, -gy; l = np.sqrt(nx ** 2 + nz ** 2 + 1); lam = np.clip((nx * -0.55 + nz * -0.45 + 0.7) / l, 0, 1)
    slope = np.hypot(gx, gy)
    c = np.zeros(h.shape + (3,)); c[:] = (0.42, 0.56, 0.27)
    def mix(m, col):
        c[:] = c * (1 - m[..., None]) + np.array(col) * m[..., None]
    X, Z = grid(h.shape[0])
    mix(sm(80, 220, h) * 0.6, (0.25, 0.40, 0.20)); mix(sm(0.55, 0.9, slope), (0.47, 0.44, 0.41)); mix(sm(330, 420, h) * (1 - sm(0.9, 1.3, slope)), (0.95, 0.96, 1.0))
    mix((h < 2.2).astype(float), (0.85, 0.78, 0.60))
    c *= (0.25 + 0.95 * lam)[..., None]
    w = h < 0; c[w] = np.array((0.10, 0.36, 0.48)) * (1 - np.clip(-h[w] / 46, 0, 1) * 0.65)[..., None]
    Image.fromarray((np.clip(c, 0, 1) ** 0.85 * 255).astype(np.uint8)).resize((N, N), Image.LANCZOS).save(path)

if __name__ == '__main__':
    h = build(); shade(h, 1024, f'{OUT}/preview1.png')
    from PIL import Image
    shade(ndi.zoom(h[150:450, 280:680], 2, order=1), 1000, f'{OUT}/crop1.png')
