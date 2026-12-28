import os as _root_; _root_.chdir(_root_.path.join(_root_.path.dirname(_root_.path.abspath(__file__)), '..', '..'))  # paths below are from the project folder
"""Tileable ground textures built from simulated height fields: strokes, stones, facets, cracks.
Writes <name>_c.webp (colour variation, mean 0.5) and <name>_n.webp (normal xy, height)."""
import numpy as np, sys, time
from numba import njit, prange
from scipy import ndimage as ndi
from PIL import Image
N = 1024; DEST = 'assets/tex'

@njit(parallel=True, fastmath=True)
def pnoise(N, per, octv, seed, gain=0.5, ridged=False):
    o = np.zeros((N, N))
    for j in prange(N):
        for i in range(N):
            s = 0.0; a = 1.0; n = 0.0; p = per
            for k in range(octv):
                x, y = i / N * p, j / N * p; ix, iy = int(x), int(y); fx, fy = x - ix, y - iy; u = fx * fx * fx * (fx * (fx * 6 - 15) + 10); v = fy * fy * fy * (fy * (fy * 6 - 15) + 10); g = 0.0
                for dy in (0, 1):
                    for dx in (0, 1):
                        h = ((ix + dx) % p * 374761393 + (iy + dy) % p * 668265263 + (seed + k) * 1274126177) & 0xffffffff; h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff; an = (h ^ (h >> 16)) * 1.4629e-9
                        g += (np.cos(an) * (fx - dx) + np.sin(an) * (fy - dy)) * (u if dx else 1 - u) * (v if dy else 1 - v)
                g *= 1.5; s += ((1 - abs(g)) ** 2 * 2 - 1 if ridged else g) * a; n += a; a *= gain; p *= 2
            o[j, i] = s / n
    return o

@njit(parallel=True, fastmath=True)
def worley(N, per, seed, wx, wy, jit=1.0):
    F1 = np.empty((N, N)); F2 = np.empty((N, N)); ID = np.empty((N, N)); DX = np.empty((N, N)); DY = np.empty((N, N))
    for j in prange(N):
        for i in range(N):
            x, y = i / N * per + wx[j, i], j / N * per + wy[j, i]; ix, iy = int(np.floor(x)), int(np.floor(y)); a = b = 9.0; d = 0.0; gx = gy = 0.0
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    cx, cy = ix + dx, iy + dy; h = ((cx % per) * 374761393 + (cy % per) * 668265263 + seed * 1274126177) & 0xffffffff; h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff; h ^= h >> 16
                    px = cx + 0.5 + ((h & 1023) / 1023 - 0.5) * jit; py = cy + 0.5 + ((h >> 10 & 1023) / 1023 - 0.5) * jit; r = np.sqrt((px - x) ** 2 + (py - y) ** 2)
                    if r < a: b = a; a = r; d = (h >> 20) / 4095; gx = x - px; gy = y - py
                    elif r < b: b = r
            F1[j, i] = a; F2[j, i] = b; ID[j, i] = d; DX[j, i] = gx; DY[j, i] = gy
    return F1, F2, ID, DX, DY

@njit
def strokes(H, C, n, ln, wd, lift, curl, seed, cols, base, ori=-1.0):
    """Bent tapering strokes (blades, needles, twigs) composited by height."""
    N = H.shape[0]; np.random.seed(seed)
    for _ in range(n):
        x = np.random.random() * N; y = np.random.random() * N; a = np.random.random() * 6.2832 if ori < 0 else ori + np.random.normal() * 0.35; L = ln * (0.55 + np.random.random() * 0.9); w0 = wd * (0.7 + np.random.random() * 0.6); k = (np.random.random() - 0.5) * curl; hb = base + np.random.random() * 0.35; c = cols[np.random.randint(cols.shape[0])]; sh = 0.72 + np.random.random() * 0.56; st = int(L * 1.6) + 2; li = lift * (0.5 + np.random.random())
        for s in range(st):
            t = s / (st - 1); a += k / st; x += np.cos(a) * L / st; y += np.sin(a) * L / st; w = w0 * (1 - t * t) + 0.35; h = hb + li * (t - 0.55 * t * t); r = int(w) + 1; nx, ny = -np.sin(a), np.cos(a)
            for q in range(-r, r + 1):
                for p in range(-r, r + 1):
                    d = abs(p * nx + q * ny) / w
                    if d > 1 or p * p + q * q > (w + 0.8) ** 2: continue
                    zz = h + 0.05 * (1 - d * d); X = int(x + p) % N; Y = int(y + q) % N
                    if zz > H[Y, X]:
                        H[Y, X] = zz; f = sh * (0.80 + 0.32 * t) * (0.86 + 0.22 * (1 - d))
                        for m in range(3): C[Y, X, m] = c[m] * f

@njit
def stones(H, C, n, rmin, rmax, seed, cols, flat, bury, power):
    N = H.shape[0]; np.random.seed(seed)
    for _ in range(n):
        x, y = np.random.random() * N, np.random.random() * N; r = rmin + (rmax - rmin) * np.random.random() ** power; e = 0.62 + np.random.random() * 0.38; a = np.random.random() * 3.1416; ca, sa = np.cos(a), np.sin(a); R = int(r * 1.25) + 1; c = cols[np.random.randint(cols.shape[0])]; sh = 0.75 + np.random.random() * 0.5; base = H[int(y), int(x)]; p1, p2, p3 = np.random.random() * 6.28, np.random.random() * 6.28, np.random.random() * 6.28; tx, ty = np.random.normal() * 0.18, np.random.normal() * 0.18; hs = r / N * flat
        for q in range(-R, R + 1):
            for p in range(-R, R + 1):
                u, v = p * ca + q * sa, (-p * sa + q * ca) / e; th = np.arctan2(v, u); rr = r * (1 + 0.10 * np.sin(3 * th + p1) + 0.07 * np.sin(5 * th + p2) + 0.04 * np.sin(9 * th + p3)); d = np.sqrt(u * u + v * v) / rr
                if d >= 1: continue
                z = base - hs * bury + hs * ((1 - d ** 2.6) ** 0.55 + tx * u / r + ty * v / r); X, Y = int(x + p) % N, int(y + q) % N
                if z > H[Y, X]:
                    H[Y, X] = z; f = sh * (0.72 + 0.34 * (1 - d * d))
                    for m in range(3): C[Y, X, m] = c[m] * f

@njit
def leaves(H, C, n, size, seed, cols, base):
    N = H.shape[0]; np.random.seed(seed)
    for _ in range(n):
        x, y = np.random.random() * N, np.random.random() * N; L = size * (0.6 + np.random.random() * 0.8); a = np.random.random() * 6.2832; ca, sa = np.cos(a), np.sin(a); R = int(L) + 1; c = cols[np.random.randint(cols.shape[0])]; sh = 0.7 + np.random.random() * 0.6; hb = base + np.random.random() * 0.30; b1, b2 = np.random.normal() * 0.10, np.random.normal() * 0.10; lob = np.random.random() * 0.22; asp = 0.40 + np.random.random() * 0.22
        for q in range(-R, R + 1):
            for p in range(-R, R + 1):
                u, v = (p * ca + q * sa) / L, (-p * sa + q * ca) / L
                if abs(u) > 1: continue
                w = asp * (1 - u * u) ** 0.8 * (1 + lob * np.sin(u * 17)) + 1e-3; d = abs(v) / w
                if d > 1: continue
                z = hb + b1 * u + b2 * v * 2 + 0.10 * d * d - 0.02 * (d < 0.08); X, Y = int(x + p) % N, int(y + q) % N
                if z > H[Y, X]:
                    H[Y, X] = z; vein = 1.0 - 0.16 * (np.cos((abs(v) * 1.2 + u) * 46) > 0.86) + 0.16 * (abs(v) * L < 1.0); f = sh * vein * (0.9 + 0.12 * u)
                    for m in range(3): C[Y, X, m] = c[m] * f

def save(name, H, C, depth, soft=0.6):
    """depth: bump strength. Bakes cavity shading into colour so relief reads even in flat light."""
    H = H - H.min(); H = H / max(H.max(), 1e-9); Hs = ndi.gaussian_filter(H, soft, mode='wrap'); gx = (np.roll(Hs, -1, 1) - np.roll(Hs, 1, 1)) * N / 2; gy = (np.roll(Hs, -1, 0) - np.roll(Hs, 1, 0)) * N / 2
    nx, ny = -gx * depth, -gy * depth; l = np.sqrt(nx ** 2 + ny ** 2 + 1); cav = np.clip(1 + 2.2 * (Hs - ndi.gaussian_filter(Hs, 7, mode='wrap')), .55, 1.3) * np.clip(1 + 1.2 * (Hs - ndi.gaussian_filter(Hs, 26, mode='wrap')), .7, 1.2)
    C = C * cav[..., None]; C = C / C.mean((0, 1)) * 0.5; lum = C.mean(2, keepdims=True); low = np.stack([ndi.gaussian_filter(C[..., k], 90, mode='wrap') for k in range(3)], 2); C = C * (0.5 / np.maximum(low, .05)) ** 0.8
    Image.fromarray((np.clip(C, 0, 1) ** (1 / 2.2) * 255 + .5).astype(np.uint8)).save(f'{DEST}/{name}_c.webp', quality=82, method=5)
    B = np.stack([nx / l * .5 + .5, ny / l * .5 + .5, Hs], 2); Image.fromarray((np.clip(B, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{DEST}/{name}_n.webp', quality=86, method=5); print(name, flush=True)

A = lambda *c: np.array(c, float); base = lambda *c: np.ones((N, N, 3)) * A(*c)
def grass(name, cols, n, ln, wd, seed, dirt=(.10, .07, .04)):
    H = pnoise(N, 6, 5, seed) * .12; C = base(*dirt) * (1 + pnoise(N, 24, 4, seed + 1))[..., None]; tuft = pnoise(N, 9, 3, seed + 5)
    strokes(H, C, n // 2, ln * .7, wd, .25, 2.0, seed, A(*[(c[0] * .62, c[1] * .62, c[2] * .62) for c in cols]), .05); strokes(H, C, n, ln, wd, .55, 2.4, seed + 2, A(*cols), .22); save(name, H + tuft * .18, C * (1 + tuft * .5)[..., None], .011)
def L_grass(): grass('grass', [(.09, .17, .035), (.12, .20, .05), (.07, .14, .03), (.17, .20, .06), (.10, .18, .04)], 34000, 30, 1.7, 11)
def L_meadow(): grass('meadow', [(.30, .26, .10), (.38, .32, .14), (.17, .20, .06), (.25, .24, .09), (.44, .37, .18)], 26000, 44, 1.5, 31)
def L_forest():
    H = pnoise(N, 5, 6, 51) * .30; C = base(.10, .068, .038) * (1 + .7 * pnoise(N, 20, 5, 52))[..., None]
    strokes(H, C, 26000, 22, .9, .10, .8, 53, A((.26, .15, .07), (.20, .12, .06), (.32, .20, .09)), .04); leaves(H, C, 3400, 17, 54, A((.27, .15, .05), (.20, .12, .05), (.34, .20, .06), (.14, .10, .05), (.16, .17, .05)), .10); strokes(H, C, 150, 110, 3.2, .10, 1.2, 55, A((.15, .11, .08), (.19, .15, .11)), .34); strokes(H, C, 2600, 24, 1.5, .35, 2.4, 56, A((.09, .16, .04), (.12, .19, .05)), .25); save('forest', H, C, .012)
def L_dirt():
    H = pnoise(N, 4, 7, 71) * .10; C = base(.25, .185, .125) * (1 + .55 * pnoise(N, 12, 6, 72))[..., None]; cc = A((.33, .28, .22), (.26, .21, .16), (.40, .35, .29), (.22, .19, .16), (.30, .22, .15))
    stones(H, C, 26000, 1.2, 4, 73, cc, 2.2, .35, 1.5); stones(H, C, 2600, 4, 13, 74, cc, 2.0, .40, 2.4); stones(H, C, 170, 14, 34, 75, cc, 1.7, .45, 1.6); save('dirt', H, C, .030)
def rockbase(seed, per, strat):
    wx, wy = pnoise(N, 4, 4, seed) * .8, pnoise(N, 4, 4, seed + 1) * .8; H = np.zeros((N, N)); crack = np.zeros((N, N))
    for k, (p, a) in enumerate(((per, 1.0), (per * 2 + 1, .5), (per * 5, .22), (per * 11, .10))):
        F1, F2, ID, DX, DY = worley(N, p, seed + 10 + k, wx * (1 + k), wy * (1 + k)); an = ID * 40; H += a * ((np.cos(an) * DX + np.sin(an) * DY) * .75 + (ID - .5) * .55); e = F2 - F1; crack = np.maximum(crack, np.exp(-e * (26 if k else 34)) * a ** .6)
    H += pnoise(N, 14, 6, seed + 20, .55, True) * .16 + pnoise(N, 40, 4, seed + 21) * .06
    if strat: y = np.arange(N)[:, None] / N + pnoise(N, 3, 4, seed + 30) * .05; H += .32 * (np.abs(((y * 9) % 1) - .5) * 2) ** .5 + .12 * np.sin(y * 2 * np.pi * 31)
    return H - crack * .42, crack
def L_rock():
    H, k = rockbase(91, 4, False); t = pnoise(N, 6, 6, 95); C = base(.27, .262, .25) * (1 + .45 * t + .18 * pnoise(N, 50, 4, 96))[..., None]; li = np.clip(pnoise(N, 9, 5, 97) * 2.4 - .55, 0, 1)[..., None]; C = C * (1 - li * .5) + A(.30, .32, .20) * li * .5; save('rock', H, C * (1 - .6 * np.clip(k, 0, 1))[..., None], .075, .8)
def L_red():
    H, k = rockbase(121, 3, True); y = np.arange(N)[:, None] / N + pnoise(N, 3, 4, 151) * .05; b = np.sin(y * 2 * np.pi * 9) * .5 + np.sin(y * 2 * np.pi * 23 + 1) * .3; C = base(.40, .205, .115) * (1 + .22 * b + .3 * pnoise(N, 10, 6, 126))[..., None]; save('redrock', H, C * (1 - .5 * np.clip(k, 0, 1))[..., None], .070, .8)
def L_sand():
    w = pnoise(N, 4, 4, 141) * 1.3; y = np.arange(N)[:, None] / N; x = np.arange(N)[None, :] / N; rp = np.abs(np.sin((y * 17 + w * 1.2 + .15 * np.sin(x * 12.566)) * np.pi)) ** .75; H = rp * .5 * (.55 + .9 * np.clip(pnoise(N, 5, 3, 142) + .5, 0, 1)) + pnoise(N, 90, 3, 143) * .05; C = base(.50, .41, .285) * (1 + .10 * pnoise(N, 160, 2, 144) + .16 * pnoise(N, 7, 5, 145) - .10 * (rp < .3))[..., None]; stones(H, C, 420, 1.5, 5, 146, A((.55, .48, .38), (.36, .30, .24), (.68, .62, .52)), 1.6, .4, 2.0); save('sand', H, C, .020)
def L_desert():
    z = np.zeros((N, N)); wx, wy = pnoise(N, 7, 5, 161) * .55, pnoise(N, 7, 5, 162) * .55; F1, F2, ID, _, _ = worley(N, 9, 163, wx, wy); e = F2 - F1; cr = np.exp(-e * 24); m = np.clip(pnoise(N, 3, 4, 164) * 2.4 + .55, 0, 1); H = -cr * .20 * m + pnoise(N, 5, 6, 165) * .14 + (1 - F1) * .05 * m; C = base(.42, .27, .165) * (1 + .3 * pnoise(N, 10, 6, 166) - .55 * cr * m + (ID - .5) * .14 * m)[..., None]
    cc = A((.44, .28, .18), (.34, .20, .13), (.52, .37, .26), (.30, .22, .17)); stones(H, C, 9000, 1.2, 4, 167, cc, 2.2, .35, 1.5); stones(H, C, 620, 4, 15, 168, cc, 2.0, .38, 2.2); save('desert', H, C, .026)
def L_snow(): H = pnoise(N, 4, 5, 181) * .7 + pnoise(N, 18, 4, 182, .5, True) * .12 + pnoise(N, 120, 2, 183) * .03; save('snow', H, base(.8, .84, .9) * (1 + .05 * pnoise(N, 8, 4, 184) + .05 * pnoise(N, 200, 1, 185))[..., None], .016, 1.0)
def L_salt():
    wx, wy = pnoise(N, 6, 5, 201) * .45, pnoise(N, 6, 5, 202) * .45; F1, F2, ID, _, _ = worley(N, 5, 203, wx, wy); a = np.exp(-(F2 - F1) * 22); G1, G2, _, _, _ = worley(N, 13, 204, wx * 2, wy * 2); b = np.exp(-(G2 - G1) * 18); H = a * .30 * (.6 + .8 * np.clip(pnoise(N, 9, 4, 205) + .5, 0, 1)) + b * .08 + pnoise(N, 60, 4, 206) * .05; save('salt', H, base(.70, .68, .63) * (1 + .22 * a + .06 * b + .10 * pnoise(N, 12, 6, 207))[..., None], .022)
def L_asphalt():
    H = pnoise(N, 10, 4, 221) * .03; C = base(.055, .054, .053) * (1 + .25 * pnoise(N, 14, 5, 222))[..., None]; cc = A((.10, .098, .095), (.075, .073, .07), (.13, .127, .12), (.16, .155, .15), (.09, .083, .075)); stones(H, C, 60000, 1.3, 3.2, 223, cc, 1.7, .45, 1.2); stones(H, C, 16000, 3, 5.6, 224, cc, 1.5, .52, 1.6); H = np.minimum(H, np.percentile(H, 82)); save('asphalt', H, C, .016)
def L_concrete(): t = pnoise(N, 5, 7, 241); H = t * .10 + pnoise(N, 110, 3, 242) * .05; C = base(.36, .35, .33) * (1 + .20 * t + .10 * pnoise(N, 90, 3, 243))[..., None]; stones(H, C, 2600, .8, 2.4, 244, A((.24, .235, .22), (.46, .45, .43)), -1.2, .2, 1.4); save('concrete', H, C, .012)
if __name__ == '__main__':
    t = time.time(); fs = {k[2:]: v for k, v in list(globals().items()) if k.startswith('L_')}
    for k in (sys.argv[1:] or fs): fs[k]()
    print('s', round(time.time() - t, 1))
