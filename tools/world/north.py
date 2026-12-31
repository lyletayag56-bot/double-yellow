"""Stage 5: Tall Pines, the wooded headland in the north-east. It lies on a tile of its own (assets/world/north.*), which the game lays over the finished island,
so nothing that was there before moves by a hair. The tile overlaps the old coast where the two grow together.
Runs on its own, after paint.py, from the files the game loads: python3 tools/world/north.py [look]     look: only the pictures, no files"""
import os, sys; os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')); sys.path[:0] = ['tools/lib', 'tools/world']
import numpy as np, json, time
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
from scipy.interpolate import CubicSpline, PchipInterpolator
import pack
from terrain import fbm, sm, droplets
PX = 2.5; X0, Z0 = 1280.0, -3840.0; NX, NZ = 1024, 1280          # the tile: its north-west corner, points eastwards and southwards. src/world/size.js has the same corner
g = (np.arange(NX) + .5) * PX + X0, (np.arange(NZ) + .5) * PX + Z0; X, Z = np.meshgrid(*g); OUT = os.environ.get('DY_LOOK', '.cache/north'); os.makedirs(OUT, exist_ok=True)
r = lambda wl, o, s, **k: fbm(X, Z, wl, o, s, **k)
at = lambda f, x, z: ndi.map_coordinates(f, [(np.asarray(z, float) - Z0) / PX - .5, (np.asarray(x, float) - X0) / PX - .5], order=1, mode='nearest')
def spline(P, step=4.0):
    """A smooth line through a few points, a station every so many metres. Further columns come along."""
    P = np.array(P, float); s = np.r_[0, np.cumsum(np.hypot(*np.diff(P[:, :2], axis=0).T))]; f = CubicSpline(s, P[:, :2]); t = np.linspace(0, s[-1], int(s[-1]) + 1); q = f(t); d = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; n = max(2, round(d[-1] / step)); u = np.linspace(0, d[-1], n + 1); k = np.interp(u, d, t); return np.column_stack([f(k), *[PchipInterpolator(s, P[:, i])(k) for i in range(2, P.shape[1])]])
def near(L, reach=1e9):
    """Distance to a line and how far along it, for the whole tile."""
    d, i = cKDTree(L[:, :2]).query(np.column_stack([X.ravel(), Z.ravel()]), distance_upper_bound=reach); return d.reshape(X.shape), np.minimum(i, len(L) - 1).reshape(X.shape)
def spread(L, v):
    """What is known along a line, for the whole tile: exactly on the line, softer and softer away from it, without a seam where two parts of the line are equally near."""
    num, den = np.zeros(X.shape), np.zeros(X.shape); k = (((L[:, 1] - Z0) / PX).astype(int) >= 0) & (L[:, 1] < Z0 + NZ * PX) & (L[:, 0] > X0) & (L[:, 0] < X0 + NX * PX); c = ((L[k, 1] - Z0) / PX).astype(int), ((L[k, 0] - X0) / PX).astype(int); np.add.at(num, c, np.asarray(v, float)[k]); np.add.at(den, c, 1.0); E = np.zeros(X.shape); W = E + 1e-15
    for q in (3, 9, 28, 60):
        k = 1 if q < 20 else 4; f = q ** 2 * 10.0 ** (-1.2 * np.log2(q)); blur = lambda a: ndi.gaussian_filter(a, q, truncate=5) if k == 1 else ndi.zoom(ndi.gaussian_filter(a.reshape(NZ // k, k, NX // k, k).mean((1, 3)), q / k, truncate=5), k, order=1, grid_mode=True, mode='nearest'); E += blur(num) * f; W += blur(den) * f
    return E / W
def smin(a, b, k): return np.minimum(a, b) - np.maximum(k - np.abs(a - b), 0) ** 2 / (4 * k)
def smax(a, b, k): return np.maximum(a, b) + np.maximum(k - np.abs(a - b), 0) ** 2 / (4 * k)

# ---- the plan
GRAVEL = [(2460, -2092, 10, 21, .03), (2947, -2364, 9, 6, -.3)]                         # car parks that need no levelling: middle, half axes, turned
SHORE = [(1520, -1700), (1600, -1880), (1655, -2070), (1585, -2250), (1690, -2410), (1600, -2620), (1545, -2860), (1690, -3050), (1810, -3240), (2050, -3320), (2190, -3500), (2450, -3575), (2640, -3470), (2800, -3600), (3080, -3570), (3300, -3400), (3390, -3180), (3620, -3050), (3700, -2810), (3545, -2590), (3670, -2370), (3610, -2090), (3400, -1900), (3270, -1700), (3050, -1650), (2950, -1590), (2760, -1470), (2520, -1435), (2330, -1530), (2200, -1700), (2050, -1800), (1930, -1830), (1820, -1730), (1765, -1580), (1700, -1420), (1500, -1330), (1400, -1500)]
ISLETS = [(3560, -3470, 62, 21), (3640, -3390, 30, 9), (1420, -2980, 44, 16), (3330, -1500, 34, 10)]      # x, z, radius, height
RIDGE = [(1890, -2980, 124), (2090, -3110, 152), (2300, -3225, 172), (2480, -3262, 184), (2700, -3300, 183), (2920, -3230, 174), (3130, -3090, 160), (3330, -2900, 135)]
HILLS = [(3230, -2650, 148, .33), (1850, -2640, 122, .30), (1830, -2250, 78, .30), (2280, -1880, 66, .26), (3300, -2110, 88, .30), (2210, -2420, 108, .27), (3010, -2570, 90, .30), (2640, -1640, 48, .22), (3440, -2420, 72, .30), (2110, -2890, 101, .24), (2230, -2850, 105, .26)]      # x, z, height, how steep
PLATEAU = (2640, -2905, 300, 175, 113.0)                      # middle, half axes, height
SPRING = [(2790, -3010, 113.0, 3.4), (2740, -2965, 112.85, 3.8), (2680, -2925, 112.7, 4.4), (2620, -2890, 112.55, 4.8), (2572, -2842, 112.4, 5.4), (2549, -2796, 112.2, 6.0), (2540, -2768, 112.08, 6.6), (2538, -2747, 112.0, 7.0)]         # the brook on the plateau: x, z, water, half width. It ends at the lip
POOL = (2538, -2712, 54.0, 27.0)                              # below the falls: middle, water, radius
PATHS = [   # footpaths: width and the way they take
    (2.6, [(2484, -2668), (2496, -2680), (2502, -2698), (2504, -2714), (2508, -2731), (2520, -2746), (2538, -2751.5), (2556, -2746), (2567.5, -2731), (2572, -2715), (2573, -2703), (2575, -2694)]),      # from the car park to the pool, behind the falls and round to the deck
    (2.4, [(2508, -2844), (2516, -2822), (2519, -2800), (2520, -2780), (2523, -2762), (2526, -2752)]),      # from the lay-by to the lookout at the lip
    (2.4, [(2923, -2347.5), (2914, -2343), (2903, -2338)]), (7.5, [(2966, -2386), (2954, -2376), (2947, -2365)]), (2.2, [(2941, -2360), (2930, -2363), (2919, -2358), (2920.5, -2349)]),      # from the porch to the jetty
    (3.0, [(2458, -2119), (2476, -2119.4), (2492, -2121.6), (2516, -2125.6), (2536, -2129.6), (2551, -2131)]), (2.4, [(2492, -2121.6), (2493, -2134), (2502.5, -2142), (2515, -2142.5), (2533, -2141), (2546, -2142)]), (2.4, [(2492, -2121.6), (2500, -2112.5), (2518, -2113.5), (2533, -2114), (2548, -2119)]), (7.0, [(2506, -2128), (2506.5, -2127)]), (4.5, [(2540.5, -2147), (2541, -2146.5)]),      # the camp: down to the beach, round the tents, worn grass by the fires
    (2.2, [(2476, -3260), (2474, -3272)])]
RIVER = [(2538, -2712, 54.0, 11), (2546, -2660, 53.7, 9), (2580, -2600, 52.6, 8), (2618, -2540, 50.2, 8), (2632, -2478, 45.6, 8), (2622, -2420, 39.8, 8.5), (2640, -2370, 36.15, 9.5), (2668, -2330, 36.0, 12), (2700, -2290, 36.0, 16)]
WALL = 36.0                                                   # the cliff stands this far from the river, all round the pool: a horseshoe. src/world/falls.js builds its face
LAKE = (2775, -2215, 36.0, 178)                               # Loon Lake: middle, water, radius; half as wide again from west to east
PADS = [('falls', 2474, -2652, 27, 20, .25, 55.0), ('top', 2499, -2853, 21, 11, -.2, 113.4), ('camp', 2492, -2140, 58, 74, .1, 39.6), ('cabin', 2937, -2352, 27, 23, -.15, 38.6), ('tower', 2476, -3267, 25, 19, .06, 180.2)]     # level ground: name, x, z, half axes, turned, height
CREEK = [(2895, -2075, 36.0, 12), (2930, -2020, 35.8, 8), (2965, -1955, 32.5, 7), (2985, -1880, 25.0, 7), (2992, -1800, 16.0, 7.5), (2985, -1720, 7.0, 8.5), (2975, -1640, .6, 11), (2970, -1560, -.2, 16)]

OLD = {}; CAN = {}; LEVEL = np.full(X.shape, -99.0)      # LEVEL: how high the water stands where there is a river
def old_land(k='h'):
    """The finished island where the tile lies over it, and what the sea floor does beyond its edge: it falls away gently until it is 46 m deep. Read-only."""
    if 'h' not in OLD:
        a, m = pack.read('assets/world/height.png'); h = a['h'] * (m['range'] / 65535) + m['min']; M = m['size']; ox, oz = round((X0 + 2560) / PX), round((-2560 - Z0) / PX); j, i = np.arange(NZ) - oz, np.arange(NX) + ox; J, I = np.clip(j, 0, M - 1), np.clip(i, 0, M - 1); e = h[np.ix_(J, I)]; off = np.hypot(np.maximum(-j, 0)[:, None], np.maximum(i - M + 1, 0)[None, :]) * PX; OLD['on'] = off == 0
        OLD['h'] = np.where(off > 0, -46 + (e + 46) * np.exp(-off / 170), e); c, _ = pack.read('assets/world/control.png'); f = lambda q, v: np.where(off == 0, q[np.ix_(J, I)], v); OLD['rd'] = f(c['rd'], 255).astype(float) / 10 - 2; OLD.update({q: f(c[q], v) for q, v in (('gh', 0), ('can', 0), ('ao', 255))})
        q, _ = pack.read('assets/world/splat.png'); J2, I2 = np.clip(np.arange(NZ // 2) - oz // 2, 0, M // 2 - 1), np.clip(np.arange(NX // 2) + ox // 2, 0, M // 2 - 1); on = OLD['on'][::2, ::2]; OLD['splat'] = {n: np.where(on, v[np.ix_(J2, I2)], 0) for n, v in q.items()}
        OLD['roads'], OLD['rmeta'] = pack.read('assets/world/roads.png'); OLD['plants'], OLD['pmeta'] = pack.read('assets/world/plants.png'); OLD['places'] = json.load(open('assets/world/places.json'))
    return OLD[k]
def old_road(name):
    q = next(q for q in old_land('rmeta')['roads'] if q['name'] == name); a = old_land('roads'); k = slice(q['off'], q['off'] + q['n']); v = a['xyz'].reshape(-1, 3)[k] / (100, 1000, 100); return {**q, 'p': v[:, [0, 2, 1]].copy(), 'bankv': a['bank'][k] / 10000, 'bridgev': a['bridge'][k].astype(bool)}

def inside(P):
    """Distance to a closed outline, positive inside it."""
    from PIL import Image, ImageDraw
    q = np.array([*P, P[0]], float); s = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; L = CubicSpline(s, q, bc_type='periodic')(np.arange(0, s[-1], 5.0)); d = cKDTree(L).query(np.column_stack([X.ravel(), Z.ravel()]))[0].reshape(X.shape); im = Image.new('1', (NX, NZ)); ImageDraw.Draw(im).polygon([((x - X0) / PX - .5, (z - Z0) / PX - .5) for x, z in L], fill=1); return np.where(np.array(im), d, -d)
def along(P):
    """Distance to a broken line whose points carry a value, and that value at the nearest place on it."""
    D = np.full(X.shape, 1e9); V = np.zeros(X.shape)
    for a, b in zip(P, P[1:]): dx, dz = b[0] - a[0], b[1] - a[1]; t = np.clip(((X - a[0]) * dx + (Z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1); d = np.hypot(X - a[0] - dx * t, Z - a[1] - dz * t); m = d < D; D = np.where(m, d, D); V = np.where(m, a[2] + (b[2] - a[2]) * t, V)
    return D, V

def land():
    """The ground before there are roads: h, and how far inland a place is."""
    n1, n2, n3 = r(620, 4, 1301), r(210, 4, 1303), r(64, 4, 1305); D = inside(SHORE) + r(760, 3, 1307) * 60 + r(230, 4, 1309) * 58 + r(70, 3, 1311) * 16 - (r(150, 4, 1310, gain=.55, ridged=True) - .45) * 46 * np.clip(sm(-2500, -3100, Z) + sm(3350, 3560, X), 0, 1); isle = np.max([q - np.hypot(X - x, Z - z) for x, z, q, _ in ISLETS], 0) + r(90, 3, 1312) * 22; D = np.maximum(D, isle); cliff = np.clip(sm(-2300, -3000, Z) + sm(1900, 1650, X) * .8 + sm(3250, 3480, X) * .5 + n1 * .6, 0, 1)
    h = 9 + 15 * sm(0, 260, D) + (n1 * 26 + n2 * 11) * sm(20, 320, D) + n3 * 2.5 * sm(10, 90, D); wx, wz = r(260, 3, 1313) * 60, r(260, 3, 1315) * 60; keep = X.copy(), Z.copy(); X[:], Z[:] = keep[0] + wx, keep[1] + wz
    d, v = along(RIDGE); h = smax(h, v - 6 * np.logaddexp(0, (d - 14) / 6) * .46 + n2 * 9, 34)
    for x, z, y, k in HILLS: h = smax(h, y - 8 * np.logaddexp(0, (np.hypot(X - x, Z - z) - 24) / 8) * k + n2 * 8, 26)
    X[:], Z[:] = keep; px, pz, ax, az, py = PLATEAU; k = sm(1.30, .86, np.hypot((X - px) / ax, (Z - pz) / az) + n1 * .30 + n2 * .34 + n3 * .07); h = h * (1 - k) + (py + n2 * 3.4 + n3 * 1.1 + 5 * sm(.6, 1.2, np.hypot((X - px) / ax, (Z - pz) / az))) * k
    h = smax(h, 113.4 - np.maximum(np.hypot(X - POOL[0], Z - POOL[1] + 54) - 46, 0) * .9 + n3 * .8, 3)      # the brook leaves the plateau from a broad shoulder
    # the canyon: steep all round the pool, wider and gentler the further the river has come
    R = spline(RIVER); L = spline(CREEK); d, i = near(R); s = spread(R, np.arange(len(R)) * 4.0); Ry = spread(R, R[:, 2]); h = smax(h, Ry + 2.5 + np.minimum(d, 190) * .05 - np.maximum(d - 190, 0) * .17 + n3 * 1.5, 14); t = np.gradient(R[:, :2], axis=0); west = (X - R[i, 0]) * t[i, 1] - (Z - R[i, 1]) * t[i, 0] < 0; south = sm(-2702, -2668, Z); w = np.where(west, np.interp(s, (0, 100, 150, 330, 520), (90, 92, 44, 36, 60)), np.interp(s, (0, 60, 160, 330, 520), (WALL + 6, WALL + 3, 34, 34, 60))); w = WALL * (1 - south) + w * south; up = np.interp(s, (0, 40, 110, 200, 330, 520), (24, 9, 2.6, .95, .46, .22)); up = 24 * (1 - south) + up * south; up2 = np.interp(s, (0, 110, 300, 520), (.7, .6, .4, .25))
    turn = np.degrees(np.arctan2(X - POOL[0], POOL[1] - Z)); w = w + (2.5 + 7 * sm(60, 42, np.abs(turn))) * (1 - south)      # behind the falls there is room for a path
    e = d + (n3 * 9 + r(28, 3, 1317) * 5) * sm(12, 34, d) * np.where(west, sm(10, 60, s), sm(20, 90, s)) * south; step = np.interp(s, (0, 110, 330), (64, 40, 24)); step = 64 * (1 - south) + step * south; v = Ry + .6 + np.maximum(e - w, 0) * up; v = np.where(v > Ry + step, Ry + step + (e - w - step / up) * up2, v)
    h = smin(h, v, np.interp(s, (0, 60, 200, 420), (.4, 3, 9, 16))); CAN.update(d=d, s=s, w=w, west=west, south=south)
    # Loon Lake in its bowl, and the creek that carries it to the sea
    lx, lz, ly, lr = LAKE; dl = np.hypot((X - lx) / 1.24, Z - lz) + r(300, 3, 1341) * 112 + n2 * 38 + n3 * 9; isle2 = 5.2 - np.maximum(np.hypot(X - lx - 34, Z - lz - 28) + n3 * 8 - 9, 0) * .42; q = sm(560, 215, dl); bowl = ly + np.where(dl < lr, np.maximum((dl - lr) * .15, -11 - n3 * 2), (dl - lr) * (.055 + .00042 * np.clip(dl - lr, 0, 400))); h = smin(h, bowl + 26 * sm(lr + 60, lr + 330, dl) + 60 * sm(lr + 300, lr + 640, dl), 14) * q + h * (1 - q); CAN['dl'] = dl - lr; low = ly + .7 - np.maximum(dl - lr - 60, 0) * .11; h = np.where(dl > lr, np.maximum(h, low), np.minimum(h, bowl)); CAN['isle'] = ly - 1.7 + isle2 + n3 * 1.6 + r(24, 2, 1346) * .8
    d, i = near(L); s2 = spread(L, np.arange(len(L)) * 4.0); h = smin(h, spread(L, L[:, 2]) + .5 + np.maximum(d - spread(L, L[:, 3]) - 9 + n3 * 5, 0) * np.interp(s2, (0, 90, 260, 520), (.2, .5, .42, .2)), 8)
    # weather: little streams on every slope, then crags where it is steep
    M = NZ; a = np.full((M, M), h.min()); a[:, :NX] = np.maximum(h, -.5) / PX; st = np.zeros((M, M)); st[:, :NX] = np.clip(.42 + n1 * .5, .1, .9) * sm(3, 14, h) * sm(20, 60, near(R)[0]) * sm(10, 60, CAN['dl']); droplets(a, 150000, 23, st); h = np.where(h > 1, a[:, :NX] * PX, h); g_ = np.hypot(*np.gradient(ndi.gaussian_filter(h, 1.6), PX)); steep = sm(.7, 1.5, g_)
    h += steep * ((r(58, 4, 1321, gain=.55, ridged=True) - .5) * 13 + (r(21, 3, 1323, gain=.5, ridged=True) - .5) * 5); t = (h + r(90, 2, 1325) * 14) / 9.5; h += steep * .5 * 9.5 * np.sin(2 * np.pi * t) / (2 * np.pi); h += (n3 * .8 + r(13, 2, 1327) * .16) * sm(3, 8, h)
    # the shore: beaches where it is gentle, cliffs in the north and west
    prof = np.where(D < 34, D * .055, 1.87 + (D - 34) * (.08 + .0016 * np.clip(D - 34, 0, 500))); h = np.where(D > 0, h * cliff + np.minimum(h, prof) * (1 - cliff), h); h = np.where(D > 0, np.maximum(h, np.minimum(D * .06, 1.6)), h); k = .05 + .10 * cliff; floor = -np.minimum(46, np.where(-D < 60, -D * k, 60 * k + (-D - 60) * .11)) + r(150, 3, 85) * np.clip(-D / 120, 0, 1) * 3; return np.where(D > 0, h, floor), D

def join(o, h, D):
    """Old and new land grow together without a ditch between them. Out of reach of the new shore the old one stays as it is."""
    k = 26 * sm(-90, 20, D) * sm(-6, 1, np.maximum(o, h)) + 1e-3; H = np.maximum(o, h) + np.maximum(k - np.abs(o - h), 0) ** 2 / (4 * k); H = o + (H - o) * sm(8, 120, np.minimum(X - X0, Z0 + NZ * PX - Z)); return np.where(np.abs(H - o) < .02, o, H)

def shade(h, path, lines=(), dots=(), box=None):
    """A picture of the ground in relief. box: only this part (x, z, width, height), four times as large."""
    from PIL import Image, ImageDraw
    bx, bz, k = X0, Z0, 1
    if box: bx, bz = box[:2]; i, j = int((bx - X0) / PX), int((bz - Z0) / PX); k = 4; h = ndi.zoom(h[j:j + int(box[3] / PX), i:i + int(box[2] / PX)], k, order=1)
    st = PX / k; gz, gx = np.gradient(h, st); lam = np.clip((gx * .55 + gz * .45 + .7) / np.sqrt(gx ** 2 + gz ** 2 + 1), 0, 1); sl = np.hypot(gx, gz); C = np.zeros(h.shape + (3,)); C[:] = (.36, .50, .24); mix = lambda m, c: C.__setitem__(slice(None), C * (1 - m[..., None]) + np.array(c) * m[..., None]); mix(sm(.6, 1.1, sl), (.50, .47, .43)); mix((h < 2.2).astype(float), (.85, .78, .60)); C *= (.22 + 1.0 * lam)[..., None]; con = np.abs((h / 10 + .5) % 1 - .5) < sl * st / 20 * .9; C[con & (h > .5)] *= .80; w = h < 0; C[w] = np.array((.10, .36, .48)) * (1 - np.clip(-h[w] / 46, 0, 1) * .65)[..., None]
    f = (lambda a: a) if not box else (lambda a: ndi.zoom(a[j:j + int(box[3] / PX), i:i + int(box[2] / PX)], k, order=1)); w = (f(LEVEL) > h) | (f(CAN['dl']) < 0) & (h < LAKE[2]) | (np.hypot(f(X) - POOL[0], f(Z) - POOL[1]) < POOL[3] + 6) & (h < POOL[2]); C[w] = (.16, .42, .50)
    im = Image.fromarray((np.clip(C, 0, 1) ** .85 * 255).astype(np.uint8)); d = ImageDraw.Draw(im); f = lambda x, z: ((x - bx) / st, (z - bz) / st)
    for P, c, wd in lines: d.line([f(p[0], p[1]) for p in P], fill=c, width=wd)
    for x, z, t in dots: a, b = f(x, z); d.ellipse((a - 3, b - 3, a + 3, b + 3), fill=(255, 40, 40)); d.text((a + 5, b - 5), t, fill=(255, 255, 255))
    im.save(path)

def oval(x, z, a, b, yaw): c, s = np.cos(yaw), np.sin(yaw); u, v = (X - x) * c + (Z - z) * s, -(X - x) * s + (Z - z) * c; return np.hypot(u / a, v / b)
def level(h):
    """The level ground: car parks, the camp, the yard of the cabin, the top of the hill."""
    for name, x, z, a, b, yaw, y in PADS: q = oval(x, z, a, b, yaw); k = sm(1.55 if name == 'camp' else 1.7, 1.0, q); top = (y + (.012 * (2492 - X) + .4 * r(60, 2, 1345) if name == 'camp' else 0)); h = h * (1 - k) + top * k
    return h
def water(h):
    """The beds of the river, the lake and the pool, a little below their water, and banks that hold it."""
    a = CAN['dl']; ly = LAKE[2]; out = a > 0
    for P in (SPRING, RIVER, CREEK):
        L = spline(P); d, i = near(L); w, y = L[i, 3], L[i, 2]; e = d - w; top = P is SPRING; free = (h > y - 6) if top else a > 2
        if not top: h = np.where(free & (e > 0) & (y > .4), smax(h, y + .55 - np.maximum(e - 9, 0) * .24, 1.0), h)      # nowhere is the land beside it lower than the water
        else: k = sm(-2790, -2814, Z) * sm(y - 9, y - 5, h) * (e > 0); h = h * (1 - k) + smax(h, y + .5 - np.maximum(e - 8, 0) * .13, 1.2) * k      # the heath rises a little towards its brook
        lim = np.where(e < 0, y - .35 - 1.7 * np.clip(1 - (d / w) ** 2, 0, 1), y + .1 + e * (.30 if P is RIVER else .22)); h = np.where((e < 14) & free, np.where(e < 0, lim, np.minimum(h, lim + 9 * sm(7, 14, e))), h)
    x, z, y, q = POOL; k = sm(.5, -2, CAN['d'] - CAN['w']) * (1 - CAN['south']); h = h * (1 - k) + np.clip(h, y + 1.3, y + 2.4) * k      # a level way all round the pool
    d = np.hypot(X - x, Z - z) + r(24, 2, 1331) * 2; h = np.where(d < q, np.minimum(h, y - .4 - 4.6 * np.clip(1 - (d / q) ** 2, 0, 1)), h)
    mouth = np.zeros(X.shape, bool)
    for P in (RIVER, CREEK): L = spline(P); d, i = near(L, 90); mouth |= d < L[np.minimum(i, len(L) - 1), 3] + 3
    shore = ly + np.where(out, .1 + a * .16 + np.maximum(a - 10, 0) ** 2 * .004, np.maximum(a * .11, -10.5 + 1.5 * r(80, 3, 1343))); h = np.where(out & (a < 60), np.minimum(h, shore + 30 * sm(30, 60, a)), np.where(out, h, shore)); h = np.where(out & (a < 60) & ~mouth, np.maximum(h, ly + .1 + np.minimum(a * .06, .6)), h); return np.where(out, h, np.maximum(h, CAN['isle']))

def rim(h):
    """The heath over the falls is soft: neither needles of rock nor pits, right up to the edge."""
    q = np.hypot(X - POOL[0], Z - POOL[1]); m = ((h > 104) & (q < 130)).astype(float); g = lambda a: ndi.gaussian_filter(a, 3.2); mean = g(h * m) / np.maximum(g(m), 1e-3); L = spline(SPRING); d, i = near(L); dry = sm(4, 9, d - L[i, 3]); k = sm(-2736, -2745, Z) * sm(112, 88, q) * m; return h - np.maximum(h - mean - .5, 0) * .92 * k + np.maximum(mean - .7 - h, 0) * .92 * k * dry

# ---- the roads. a, b: where they begin and end, (road, near this place), with the way they leave. via: what they pass. y: heights of a bridge, h: heights where the ground must not decide
ROADS = [
    dict(name='Pine Road', type='main', a=('coast', (1478, -1620), (1, -.35)), b=None, end=(2420, -1822), last=('Strait Road', (2362, -1836)), via=[(1580, -1720), (1660, -1850), (1770, -1985), (1880, -2110), (1905, -2260), (1880, -2430), (1800, -2570), (1735, -2740), (1790, -2900), (1930, -2965), (2090, -2935), (2230, -2905), (2380, -2925), (2500, -2885), (2600, -2862), (2720, -2880), (2850, -2860), (2990, -2830), (3130, -2800), (3290, -2740), (3420, -2620), (3440, -2480), (3380, -2340), (3330, -2200), (3310, -2060), (3240, -1935), (3110, -1868), (2985, -1862), (2880, -1840), (2760, -1810), (2620, -1790), (2500, -1802)]),
    dict(name='Strait Road', type='main', a=('Pine Road', (1880, -2090), (1, .2)), b=('coast', (2128, -1010), (0, -1)), via=[(1990, -2075), (2110, -2010), (2220, -1935), (2318, -1868), (2372, -1790), (2385, -1722), (2370, -1668), (2330, -1568), (2290, -1468), (2250, -1368), (2210, -1268), (2170, -1168), (2146, -1108), (2134, -1062)], y=[(2370, -1668, 16.0), (2340, -1593, 18.6), (2300, -1493, 20.8), (2270, -1418, 21.4), (2240, -1343, 20.8), (2200, -1243, 18.0), (2170, -1168, 14.6), (2146, -1108, 10.6)]),      # straight from shore to shore, for the hanging bridge
    dict(name='Lost Hat Trail', type='dirt', a=('Pine Road', (1850, -2500), (1, 0)), b=('Pine Road', (3420, -2420), (-1, 0)), via=[(1950, -2475), (2050, -2500), (2130, -2560), (2230, -2590), (2330, -2575), (2430, -2560), (2530, -2550), (2622, -2540), (2720, -2525), (2820, -2490), (2920, -2455), (3030, -2440), (3150, -2450), (3270, -2440)]),
    dict(name='Tower Trail', type='dirt', a=('Pine Road', (2395, -2920), (0, -1)), b=('Pine Road', (3425, -2600), (1, -.3)), h=[(2349, -3292, 164), (2400, -3294, 170.5), (2476, -3292, 179), (2560, -3290, 180.6), (2640, -3292, 181)], via=[(2405, -2965), (2440, -3012), (2500, -3048), (2546, -3070), (2528, -3108), (2450, -3132), (2385, -3118), (2319, -3100), (2252, -3085), (2185, -3072), (2119, -3070), (2064, -3078), (2046, -3106), (2072, -3138), (2116, -3165), (2176, -3200), (2231, -3241), (2285, -3276), (2349, -3292), (2400, -3294), (2476, -3292), (2560, -3290), (2640, -3292), (2702, -3295), (2770, -3298), (2833, -3275), (2893, -3240), (2953, -3205), (3016, -3175), (3075, -3146), (3130, -3126), (3178, -3088), (3192, -3028), (3200, -2985), (3232, -2955), (3287, -2950), (3345, -2938), (3382, -2896), (3380, -2846), (3395, -2796), (3428, -2745), (3462, -2692), (3472, -2645)]),
    dict(name='Falls Lane', type='dirt', a=('Lost Hat Trail', (2470, -2557), (0, -1)), b=None, end=(2478, -2655), via=[(2466, -2600), (2472, -2630)]),
    dict(name='Big Tree Trail', type='dirt', a=('Pine Road', (1905, -2260), (1, 0)), b=('Strait Road', (2205, -1945), (0, -1)), via=[(1985, -2262), (2060, -2300), (2130, -2280), (2170, -2200), (2150, -2110), (2196, -2030)]),
    dict(name='Camp Lane', type='dirt', a=('Pine Road', (2490, -1800), (0, -1)), b=('Big Tree Trail', (2150, -2110), (1, 0)), via=[(2500, -1880), (2480, -1970), (2448, -2055), (2440, -2135), (2392, -2188), (2310, -2180), (2240, -2130)]),
    dict(name='Cabin Lane', type='dirt', a=('Lost Hat Trail', (2900, -2462), (.2, 1)), b=('Lost Hat Trail', (3170, -2448), (0, 1)), via=[(2925, -2415), (2965, -2385), (3020, -2378), (3085, -2372), (3140, -2392)]),
]
def fair(p, step, lam, hold=3):
    """Takes out every little swerve that a driver would feel and nobody can see on the map."""
    from scipy import sparse; from scipy.sparse.linalg import splu
    n = len(p); w = np.ones(n); w[:hold] = w[-hold:] = 1e7; D = sparse.diags([1., -2., 1.], [0, 1, 2], shape=(n - 2, n)) / step ** 2; return splu((sparse.diags(w) + lam * (D.T @ D)).tocsc()).solve(w[:, None] * p)
def even(p, step=4.0): d = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; n = max(3, round(d[-1] / step)); f = CubicSpline(d, p); return f(np.linspace(0, d[-1], n + 1))
def graded(g, ds, gm):
    """The height nearest to the ground that is nowhere steeper than gm."""
    up = g.copy(); dn = g.copy()
    for i in range(1, len(g)): up[i] = min(up[i], up[i - 1] + gm * ds); dn[i] = max(dn[i], dn[i - 1] - gm * ds)
    for i in range(len(g) - 2, -1, -1): up[i] = min(up[i], up[i + 1] + gm * ds); dn[i] = max(dn[i], dn[i + 1] - gm * ds)
    return (up + dn) / 2
def lay(q, by, H, log=print):
    """One road: its line, its height over the ground as it is by now, its banking."""
    from roads import TYPES
    T = TYPES[q['type']]; m = q['type'] == 'main'; soft = ndi.gaussian_filter(H, 4); ends = []; att = []
    for e, k in ((q['a'], 0), (q['b'], 1)):
        if not e: ends.append(None); continue
        p = by[e[0]]['p']; n = len(p); i = int(np.argmin(np.hypot(p[:, 0] - e[1][0], p[:, 1] - e[1][1]))); a, b = p[(i - 1) % n], p[(i + 1) % n]; t = (b - a)[:2] / np.hypot(*(b - a)[:2]); v = np.array((t[1], -t[0])); v = v if v @ np.array(e[2]) > 0 else -v; ends.append((p[i, :2].copy(), v, p[i, 2])); att.append((k, e[0], i))
    L = [] if not ends[0] else [ends[0][0] + ends[0][1] * d for d in (0, 14, 28)]; L += [np.array(v, float) for v in q['via']]; L += [np.array(q['end'], float)] if not ends[1] else [ends[1][0] + ends[1][1] * d for d in (28, 14, 0)]
    L = np.array(L); s = np.r_[0, np.cumsum(np.hypot(*np.diff(L, axis=0).T))]; p = even(np.column_stack([np.interp(np.arange(0, s[-1], 2.0), s, L[:, k]) for k in (0, 1)])); p = even(fair(p, 4.0, 4e5 if m else 3e4, 5)); p = even(fair(p, 4.0, 3e4 if m else 5e3, 5)); return p, ends, att
def heights(q, p, ends, H):
    m = q['type'] == 'main'; n = len(p); g_ = at(ndi.gaussian_filter(H, 4), p[:, 0], p[:, 1]); st = np.arange(n) * 4.0
    if q.get('y') or q.get('h'): kn = sorted((st[int(np.argmin(np.hypot(p[:, 0] - x, p[:, 1] - z)))], y) for x, z, y in q.get('y') or q['h']); a, b = kn[0][0], kn[-1][0]; f = PchipInterpolator(*np.array(kn).T); m_ = (st >= a) & (st <= b); g_[m_] = f(st[m_])
    k = 8 if m else 6
    for e, w in zip(ends, (np.arange(n), n - 1 - np.arange(n))):
        if e: t = sm(k * 3, k, w); g_ = g_ * (1 - t) + e[2] * t
    y = graded(ndi.gaussian_filter1d(g_, 9 if m else 5, mode='nearest'), 4.0, .070 if m else .115); y = ndi.gaussian_filter1d(y, 6 if m else 4, mode='nearest')
    for e, w in zip(ends, (np.arange(n), n - 1 - np.arange(n))):
        if e: t = sm(k * 1.5, 2, w); y = y * (1 - t) + e[2] * t
    over = at(LEVEL, p[:, 0], p[:, 1]); need = np.where(over > -50, over + np.where(over > 90, 2.7, 4.2 if m else 3.7), -99)       # a bridge has to clear the water: whatever is missing becomes a long gentle rise
    for _ in range(6):
        c = int(np.argmax(need - y)); miss = need[c] - y[c]
        if miss < .02: break
        y = y + miss * np.exp(-((np.arange(n) - c) / (20 if m else 13)) ** 2)
    return y
def road(q, p, y, ends, att):
    from roads import TYPES
    T = TYPES[q['type']]; n = len(p); d = np.gradient(p, axis=0); a = np.unwrap(np.arctan2(d[:, 0], d[:, 1])); ks = ndi.gaussian_filter1d(np.gradient(a) / np.hypot(*d.T), 3); far = np.minimum(np.arange(n) if ends[0] else 99, n - 1 - np.arange(n) if ends[1] else 99); print(f"   {q['name']:<15} {4 * (n - 1):5d} m, tightest bend {1 / max(1e-6, np.abs(ndi.gaussian_filter1d(ks, 1)).max()):4.0f} m")
    return dict(name=q['name'], type=q['type'], title=q['name'], closed=False, hw=T['hw'], p=np.column_stack([p, y]), bank=T['bank'], bankv=np.clip(ks * 9, -1, 1) * T['bank'] * sm(1, 9, far), attach=[((0 if k == 0 else n - 1), nm, int(i)) for k, nm, i in att], tube=np.zeros(n, np.uint8), bridge=np.zeros(n, bool), given=bool(q.get('y')))
def settle(H, R, hold):
    """The land beside a road comes to meet it: gentle rises and hollows instead of dams and trenches. hold: where nothing may move (water, the old island, bridges)."""
    p = R['p']; e = p[:, 2] - at(ndi.gaussian_filter(H, 1.5), p[:, 0], p[:, 1]); e = np.where(R['bridge'], 0, e - np.clip(e, -1.6, .8)); e = ndi.gaussian_filter1d(e, 2.5); d, i = near(p, 210); m = d < 200; E = spread(p, e); return H + np.where(m, E * np.exp(-(np.maximum(np.where(m, d, 0) - 10, 0) / (34 + 2.2 * np.abs(E))) ** 2), 0) * hold
def plan(H, hold, wet, log=print):
    from grade import solve
    by = {'coast': old_road('coast')}; new = []; quiet = lambda *a: None
    def add(L):
        nonlocal H
        for q in L:
            p, ends, att = lay(q, by, H)
            R = road(q, p, heights(q, p, ends, H), ends, att); by[q['name']] = R; new.append(R)
    main = [q for q in ROADS if q['type'] == 'main']; add(main)
    P = by['Pine Road']; q = next(q for q in ROADS if q.get('last')); S = by[q['last'][0]]['p']; j = int(np.argmin(np.hypot(S[:, 0] - q['last'][1][0], S[:, 1] - q['last'][1][1]))); t = (S[j + 1] - S[j - 1])[:2]; t /= np.hypot(*t); v = np.array((t[1], -t[0])); v = v if v @ (P['p'][-20, :2] - S[j, :2]) > 0 else -v   # the end of the loop: square onto the road it meets
    k = 30; o = P['p'][:-k]; e = [S[j, :2] + v * d for d in (30, 15, 0)]; tail = even(np.vstack([o[-6:, :2], *[np.array([w]) for w in e]])); tail = fair(tail, 4.0, 6e4, 5); a = np.vstack([o[:-6, :2], tail]); a[-1] = S[j, :2]; ends = [(a[0], None, o[0, 2]), (S[j, :2], v, S[j, 2])]; R = road(q, a, heights(q, a, ends, H), ends, [(0, 'coast', P['attach'][0][2]), (1, q['last'][0], j)]); P.update(R)
    given = [{**by['coast'], 'type': 'given'}]; S = 7680.0; rv = np.full((3072, 3072), 99.0); a, b = round((Z0 + S / 2) / PX), round((X0 + S / 2) / PX); rv[a:a + NZ, b:b + NX] = np.where(wet > .5, 0, 99); solve(given + new, rv, S, PX, log=quiet)
    for R in new: carry(R, H, wet); H = settle(H, R, hold)
    n0 = len(new); add([q for q in ROADS if q['type'] != 'main']); solve(given + new, rv, S, PX, log=log)
    for R in new[n0:]: carry(R, H, wet); H = settle(H, R, hold)
    for R in new: carry(R, H, wet, True)
    return new, H
def carry(q, H, wet, say=False):
    """Where a road is carried by a bridge: over water, and over the strait."""
    p = q['p']; g_ = at(H, p[:, 0], p[:, 1]); gap = p[:, 2] - g_; br = (at(wet, p[:, 0], p[:, 1]) > .5) & (gap > .6) | (g_ < .4) | (q['given'] & (gap > 5)); br = ndi.binary_closing(np.pad(br, 12), iterations=4)[12:-12]; q['bridge'] = ndi.binary_dilation(br, iterations=2)
    if say: k, n = ndi.label(q['bridge']); print('  ', q['name'], 'bridges:', [f"{4 * int((k == j).sum())} m at {p[np.flatnonzero(k == j)[0]].round().astype(int).tolist()}" for j in range(1, n + 1)], 'off the ground by', round(float(np.abs(np.where(q['bridge'], 0, gap)).max()), 1))

def cut(H, new):
    """The roads go into the ground: level across their width, gentle banks beside them, nothing under a bridge touches its deck. rd: metres to the edge of the nearest new road."""
    from carve import raster
    M = NZ; S = M * PX; pad = lambda a, v=0.0: np.pad(a, ((0, 0), (0, M - NX)), constant_values=v); base = np.pad(H, ((0, 0), (0, M - NX)), mode='edge'); f = lambda v: np.full((M, M), v); lo, hi, rd, idx, YF, deck = f(-1e9), f(1e9), f(1e9), np.zeros((M, M), np.int16), f(1e9), f(1e9); shift = np.array([X0 + S / 2, Z0 + S / 2, 0]); near_, yin = f(1e9), f(np.nan)
    for k, q in enumerate(new):
        p = q['p'] - shift; near_[:] = 1e9; yin[:] = np.nan; m = q['type'] == 'main'; raster(p, q['hw'], q['bankv'], q['bridge'], np.full(len(p), -1e9), False, 5.0 if m else 3.8, 95.0 if m else 60.0, f(.62), f(.5), near_, yin, lo, hi, rd, idx, k, S, PX)
        s = ~np.isnan(yin); b = s & (yin > 5e5); YF = np.where(s & ~b, np.minimum(YF, yin - .2), YF); deck = np.where(b, np.minimum(deck, yin - 1e6 - 1.8), deck)
    h = np.minimum(np.maximum(base, np.where(lo > hi, hi, lo)), np.minimum(hi, deck)); h = np.where(YF < 1e8, np.minimum(YF, deck), h); e = (rd > 4) & (rd < 40) & (np.abs(h - base) > .05); h = np.where(e, ndi.gaussian_filter(h, .7), h)[:, :NX]; rd = rd[:, :NX]; o = old_land(); return np.where(old_land('rd') < 2.6, o, h), rd, idx[:, :NX]
def check(h, new):
    """No ground above a road, and none missing under it."""
    for q in new:
        p = q['p']; d = np.gradient(p[:, :2], axis=0); d /= np.linalg.norm(d, axis=1)[:, None]; hi = lo = 0
        for u in (-1, -.5, 0, .5, 1): u *= q['hw']; g_ = at(h, p[:, 0] + d[:, 1] * u, p[:, 1] - d[:, 0] * u) - (p[:, 2] - u * q['bankv']); hi = max(hi, float(g_[~q['bridge']].max())); lo = min(lo, float(g_[~q['bridge']].min()))
        gr = np.abs(np.gradient(p[:, 2])) / 4; print(f"   {q['name']:<15} ground over the road by {hi:5.2f} m, below it by {-lo:5.2f} m, steepest {gr.max() * 100:4.1f}%")

# ---- what grows and lies where, and its colour. The same recipes as in paint.py, for the tile
def paint(h, rd, new):
    from carve import horizon_ao
    o, on = old_land(), old_land('on'); sq = lambda a: np.pad(a, ((0, 0), (0, NZ - NX)), mode='edge'); dark = lambda a: horizon_ao(ndi.gaussian_filter(sq(a), 1).astype(np.float64), 5.0, PX, 12, 9)[:, :NX]; fresh = np.abs(h - o) > .02; mine = np.maximum(ndi.gaussian_filter(ndi.binary_dilation(fresh, iterations=5).astype(float), 2.5), ~on * 1.0)
    ao = np.where(on, np.clip(old_land('ao') / 255 + dark(h) - dark(o), 0, 1), dark(h)); gy, gx = np.gradient(h, PX); slope = np.hypot(gx, gy); sl = ndi.gaussian_filter(slope, 1.2); n1, n2, n3 = r(700, 4, 301), r(160, 4, 303), r(38, 3, 305); land_ = h > .25; conv = np.clip((ndi.gaussian_filter(h, 14) - h) / 6, -1, 1); dl = CAN['dl']; ly = LAKE[2]
    pads = {q[0]: oval(*q[1:6]) for q in PADS}; pad = np.max([sm(1.12, .92, v + n3 * .10) for k, v in pads.items() if k not in ('camp', 'cabin')] + [sm(1.12, .92, oval(*q) + n3 * .10) for q in GRAVEL], 0); walk = np.zeros(X.shape); run = np.full(X.shape, 99.0)
    for w, P in PATHS: d, _ = near(spline(P, 1.0), 40); walk = np.maximum(walk, sm(w * .5 + 1.4, w * .5 - .6, d + n3 * .3)); run = np.minimum(run, d - w / 2)
    wd = np.full(X.shape, 99.0)
    for P in (SPRING, RIVER, CREEK): L = spline(P); d, i = near(L, 120); wd = np.minimum(wd, np.where(d < 119, d - L[i, 3], 99))
    wd = np.minimum(wd, np.hypot(X - POOL[0], Z - POOL[1]) - POOL[3])
    beach = sm(3.4, 1.7, h + n3 * .7) * (h > -8); shore = np.maximum(sm(7.5, 2.5, dl + n3 * 2 - 6 * sm(1.3, .9, pads['camp'])) * (h < ly + 2.2), sm(4.5, 1.0, wd + n3 * 1.6) * (h > 1)); beach = np.maximum(beach, .85 * shore * sm(9, 6, wd - (dl < 40) * 99 * 0) * (dl < 12) * (dl > -40))
    # nearly everything is forest: clearings by the lake, on the heath above the falls, and here and there
    heath = sm(1.15, .75, np.hypot((X - PLATEAU[0]) / PLATEAU[2], (Z - PLATEAU[1]) / PLATEAU[3]) + n2 * .25) * (h > 100); glade = sm(.30, .46, r(330, 3, 1351) + .35 * n2); top_ = sm(150, 184, h + n2 * 22)
    forest = np.clip(sm(-.62, -.38, n1 * .5 + n2 * .55 + .1) * (1 - .85 * glade) * (1 - .55 * heath) * (1 - .75 * top_), 0, 1) * sm(1.35, .95, sl) * sm(4, 9, h) * land_ * sm(2, 9, wd) * sm(5, 15, dl) * (1 - pad); forest *= 1 - .62 * sm(1.25, .85, pads['camp']); forest *= 1 - .8 * sm(1.5, 1.0, pads['cabin']); rockw = sm(.62, 1.0, sl + n3 * .16) * land_
    C = np.zeros(X.shape + (3,)); col3 = lambda *a: np.array(a)
    def mix(m, c): C[:] = C * (1 - m[..., None]) + c * m[..., None]
    d = np.clip(.26 + n1 * .6 + n2 * .35 - conv * .30 + sm(0, .35, sl) * .10 + .22 * heath, 0, 1)[..., None]; C[:] = col3(.062, .104, .029) * (1 - d) + col3(.185, .165, .070) * d; C *= (1 + n3 * .22)[..., None]; mix(heath * sm(-.1, .35, n3 + n2 * .5) * .5, col3(.150, .100, .110)); mix(top_ * .6, col3(.135, .130, .075)); mix(forest * .86, col3(.056, .056, .027) * (1 + n3 * .35)[..., None]); mix(forest * sm(.0, .4, r(52, 3, 1353)) * .55, col3(.050, .085, .022))      # moss
    hollow = np.clip((ndi.gaussian_filter(h, 3) - h) / 3.2, -1, 1); fold = h * .11 + n2 * 2.4 + n1 * 4; bed = .5 + .32 * np.sin(fold) + .18 * np.sin(fold * 2.7 + 1.3 + n3 * 2); grey = col3(.168, .165, .155) * (1 + n2 * .3 + n3 * .3 + (bed - .5) * .8 - hollow * .4)[..., None]; mix(rockw, grey); mix(rockw * sm(.1, .5, r(44, 3, 1355)) * .5, col3(.075, .100, .040)); mix(beach, col3(.480, .400, .275) * (1 + n3 * .10)[..., None]); mix(beach * sm(1.0, .2, h) * (h < 5) * .55, col3(.250, .200, .135)); mix(shore * .8, col3(.205, .180, .140) * (1 + n3 * .25)[..., None]); under = np.maximum(sm(.5, -1.5, wd), sm(0, -4, dl)) * (h > 1); mix(under, col3(.115, .105, .070) * (1 + n3 * .3 + n2 * .3)[..., None]); mix(under * sm(-3, -16, dl) * (dl < 30), col3(.050, .062, .040))
    kind = np.array([1 if q['type'] == 'main' else 2 for q in new]); rt = kind[RIDX['i']]; near_ = np.where(rd < 60, rd, 99); verge = sm(3.6, .4, near_ + n3 * 1.6) * land_; mix(verge * .75, col3(.165, .130, .092)); mix(pad * .9, col3(.215, .172, .122) * (1 + n3 * .2)[..., None]); mix(walk * .85, col3(.185, .140, .092) * (1 + n3 * .2)[..., None]); mix((h < .2) * 1.0, col3(.33, .29, .20)); far = sm(.6, -.4, near_); C *= (.55 + .45 * ndi.gaussian_filter(ao, 1.0))[..., None]; m = far[..., None]; C[:] = C * (1 - m) + np.where((rt == 2)[..., None], col3(.20, .150, .100), col3(.075, .074, .072)) * m
    grass = np.clip(1 - rockw * 1.4 - beach * 1.6 - shore * 1.3 - forest * .42 - pad * 1.5 - walk * 1.5, 0, 1) * land_ * sm(.5, 2.4, near_ + n3 * .8) * (wd > .6) * (dl > 1); gh = grass * (.34 + .26 * np.clip(n2 + .4, 0, 1) + .16 * glade + .10 * heath * np.clip(n3, 0, 1)); mown = np.maximum(sm(1.15, .75, pads['camp']), sm(1.35, 1.0, pads['cabin'])); gh = gh * (1 - .62 * mown); dirt = np.clip(np.maximum(np.maximum(verge, pad), walk * .8), 0, 1)
    from PIL import Image
    lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); im = np.array(Image.open('assets/world/ground.webp').convert('RGB')) / 255.0; j, i = np.clip(np.arange(NZ) - round((-2560 - Z0) / PX), 0, 2047), np.clip(np.arange(NX) + round((X0 + 2560) / PX), 0, 2047); was = lin(im[np.ix_(j, i)]); m = mine[..., None]; C[:] = np.where(on[..., None], was * (1 - m) + C * m, C); half = lambda a: a.reshape(NZ // 2, 2, NX // 2, 2).mean((1, 3)); S = {k: half(a) for k, a in dict(forest=forest, dirt=dirt, sand=beach, desert=X * 0, salt=X * 0, snow=X * 0, red=X * 0, crop=X * 0).items()}; mh = half(mine)
    q8 = lambda a, n=32: (np.round(np.clip(a, 0, 1) * n) / n * 255).astype(np.uint8); keep = lambda new_, old_, k: np.where(k < .004, old_, new_).astype(np.uint8); wr = lambda a, b, k: np.clip(a * k + b / 255 * (1 - k), 0, 1)
    old = old_land('splat'); splat = {k: keep(q8(wr(v, old[k], mh)), old[k], mh) for k, v in S.items()}; ctl = {'gh': keep(q8(wr(gh, old_land('gh'), mine), 40), old_land('gh'), mine), 'can': keep(q8(wr(ndi.gaussian_filter(forest, 2), old_land('can'), mine)), old_land('can'), mine), 'ao': keep(q8(ndi.gaussian_filter(ao, .8), 48), old_land('ao'), np.maximum(mine, np.abs(ao - old_land('ao') / 255) > .03)), 'rd': np.minimum(np.where(on, np.round(old_land('rd') * 10 + 20), 255), np.clip(np.round(near_ * 10 + 20), 0, 255)).astype(np.uint8)}
    return C, splat, ctl, dict(forest=forest, sl=sl, wd=wd, dl=dl, pad=pad, run=run, heath=heath, glade=glade, top=top_, mine=mine, near=near_, rt=rt, n1=n1, n2=n2, n3=n3, camp=pads['camp'], rock=rockw, shore=shore, fresh=fresh)

RIDX = {}; SPECIES = ['spruce', 'pine', 'oak', 'maple', 'birch', 'palm', 'poplar', 'juniper', 'cactus', 'blossom', 'snag', 'bush', 'shrub', 'rockA', 'rockB', 'rockC', 'giant', 'fern']; GROVE = (2130, -2275, 215)      # the old giants: middle and radius
def plant(h, F):
    """Trees, ferns, bushes and rocks: x, z, species, size, turn."""
    rng = np.random.default_rng(1207); T = []; look = lambda A, x, z: A[np.clip(((z - Z0) / PX).astype(int), 0, NZ - 1), np.clip(((x - X0) / PX).astype(int), 0, NX - 1)]; f = F['forest']; new_ = F['mine'] > .5; ok = (h > 2) & new_ & (F['near'] > np.where(F['rt'] == 1, 7.5, 4.6)) & (F['wd'] > 2.2) & (F['dl'] > 4) & (F['pad'] < .3) & (F['run'] > 1.8) & (np.where(old_land('on'), old_land('rd'), 99) > 6); close = .46 + .54 * sm(210, 50, np.minimum(F['near'], F['run']))
    spots = [[], []]
    def scatter(n, dens, a, b, gap=0.0):
        """n tries at most; a to b: how far apart, closer where dens is high. gap: that much more room round the giants."""
        G = {}; out = []; c = a; tries = rng.random((n * 14, 3)); i, j = (tries[:, 0] * NX).astype(int), (tries[:, 1] * NZ).astype(int); d = dens[j, i]; k = np.flatnonzero((d > .004) & (tries[:, 2] < d * 1.4)); xs, zs, ds = tries[k, 0] * NX * PX + X0, tries[k, 1] * NZ * PX + Z0, d[k]
        big = cKDTree(np.array(giants)) if gap and giants else None
        if big is not None: q = big.query(np.column_stack([xs, zs]))[0] > gap; xs, zs, ds = xs[q], zs[q], ds[q]
        for x, z, e in zip(xs.tolist(), zs.tolist(), ds.tolist()):
            rr = a + (b - a) * (1 - e); u, v = int(x // c), int(z // c); w = int(rr // c) + 1; good = True
            for p in range(u - w, u + w + 1):
                for q in range(v - w, v + w + 1):
                    for X_, Z_ in G.get((p, q), ()):
                        if (X_ - x) ** 2 + (Z_ - z) ** 2 < rr * rr: good = False; break
                    if not good: break
                if not good: break
            if good:
                G.setdefault((u, v), []).append((x, z)); out.append((x, z))
                if len(out) >= n: break
        return np.array(out).reshape(-1, 2).T
    emit = lambda x, z, sp, s: T.append(np.column_stack([x, z, np.broadcast_to(sp, x.shape), s, rng.random(len(x))])); giants = []
    # the old giants in their grove, and a few that stand alone
    gd = sm(1.15, .75, np.hypot(X - GROVE[0], Z - GROVE[1]) / GROVE[2] + F['n2'] * .25); x, z = scatter(900, np.where(ok & (F['near'] > 5.2) & (F['sl'] < .6), np.maximum(gd * .95 * (.35 + .65 * sm(80, 20, F['near'])), f * .012), 0), 8.6, 19); emit(x, z, 16, rng.uniform(.74, 1.18, len(x))); giants[:] = list(zip(x.tolist(), z.tolist()))
    x, z = scatter(30000, np.where(ok, f * close * (1 - .62 * gd), 0), 5.2, 11.5, 5.2); hh = look(h, x, z); u = rng.random(len(x)); con = np.clip(sm(30, 120, hh) * .30 + .70 + look(F['n1'], x, z) * .55, .34, .97); lakeside = sm(90, 15, look(F['dl'], x, z)); con *= 1 - .38 * lakeside; bi = np.clip(.30 + look(F['n2'], x, z) * .7, .05, .8); sp = np.where(u < con, np.where(rng.random(len(x)) < .80 - .35 * look(F['heath'], x, z), 0, 1), np.where(rng.random(len(x)) < bi, 4, 3)); tall = np.where(sp < 2, rng.uniform(.95, 1.75, len(x)), rng.uniform(.80, 1.30, len(x))); emit(x, z, sp, tall * (1 - .35 * look(F['top'], x, z)))
    x, z = scatter(1500, np.where(ok, (1 - f) * (F['sl'] < .7) * (.10 + .10 * F['heath']) * close, 0), 9, 40, 6); u = rng.random(len(x)); emit(x, z, np.where(u < .45, 4, np.where(u < .72, 1, np.where(u < .88, 3, 10))), rng.uniform(.7, 1.3, len(x)))
    fd = np.where((h > 3) & new_ & (F['near'] > 1.6) & (F['wd'] > .8) & (F['dl'] > 3) & (F['pad'] < .2) & (F['run'] > .7) & (F['sl'] < 1.0) & (np.where(old_land('on'), old_land('rd'), 99) > 2.5), f * sm(-.35, .25, F['n3'] + F['n2'] * .4) * sm(90, 22, np.minimum(F['near'], F['run'])) + .5 * gd * sm(140, 40, F['near']) + .5 * sm(9, 3, F['wd']) * (h > 45), 0); x, z = scatter(15000, np.clip(fd, 0, 1), 1.9, 7.5, 1.6); emit(x, z, 17, rng.uniform(.65, 1.45, len(x)))
    x, z = scatter(6500, np.where((h > 3) & new_ & (F['near'] > 2.6) & (F['wd'] > 1.2) & (F['dl'] > 5) & (F['pad'] < .2) & (F['run'] > 1) & (F['sl'] < 1.0), np.clip(f * .30 + .16 * np.clip(F['n2'] + .3, 0, 1) + .2 * sm(12, 4, F['wd']), 0, 1) * sm(170, 30, np.minimum(F['near'], F['run'])), 0), 3.0, 11, 1.8); emit(x, z, np.where(rng.random(len(x)) < .7, 11, 12), rng.uniform(.6, 1.25, len(x)))
    x, z = scatter(3600, np.where((h > .8) & new_ & (F['near'] > 4) & (F['pad'] < .1) & (F['run'] > 1.2) & (F['sl'] < 1.25) & (F['camp'] > 1), np.clip(sm(.5, .9, F['sl']) * .30 + F['top'] * .16 + .05 * sm(3.4, 1.7, h) + .34 * sm(4, .5, F['wd']) * (F['wd'] > -3) * (h > 40) + .020, 0, 1) * close, 0), 3.4, 36); emit(x, z, 13 + rng.integers(0, 3, len(x)), rng.uniform(.5, 1, len(x)) ** 2 * 2.6 + .35)
    T = np.concatenate(T); T = T[np.lexsort((T[:, 0] // 160, T[:, 1] // 160))]; print('plants', len(T), {SPECIES[k]: int((T[:, 2] == k).sum()) for k in range(len(SPECIES)) if (T[:, 2] == k).any()}); return T
def cleared(rd, h):
    """Plants of the old island that stand where there is a road now, or water."""
    P = old_land('plants'); x, z = P['x'] / 65535 * 5120 - 2560, P['z'] / 65535 * 5120 - 2560; k = np.flatnonzero((x > X0 + 4) & (z < Z0 + NZ * PX - 4)); return k[at(np.where(rd < 60, rd, 60), x[k], z[k]) < np.where(P['s'][k] < 11, 7.0, 3.0)]

def write(H, C, splat, ctl, T, gone, new, srgb):
    from PIL import Image
    R = []; P = []; off = 0
    for q in new: p = q['p']; R.append(dict(name=q['name'], title=q['title'], type=q['type'], closed=False, hw=q['hw'], off=off, n=len(p), attach=q['attach'])); P.append(np.column_stack([p[:, 0], p[:, 2], p[:, 1], q['bankv'], q['bridge'], q['tube']])); off += len(p)
    P = np.concatenate(P); W = [('Hatbox Brook', spline(SPRING, 6.0)), ('Lost Hat River', spline(RIVER, 6.0)), ('Loon Creek', spline(CREEK, 6.0))]; o = np.cumsum([0] + [len(w) for _, w in W]); u16 = lambda v, a, n: np.round((v - a) / (n * PX) * 65535).astype(np.uint16); x, z, y, q = LAKE; e = np.argwhere(CAN['dl'] < 0) * PX + (Z0, X0); box = [e[:, 1].min(), e[:, 1].max(), e[:, 0].min(), e[:, 0].max()]
    lakes = [dict(name='Loon Lake', x=round((box[0] + box[1]) / 2, 1), z=round((box[2] + box[3]) / 2, 1), y=y, rx=round((box[1] - box[0]) * .64, 1), rz=round((box[3] - box[2]) * .64, 1)), dict(name='Lost Hat Falls', x=POOL[0], z=POOL[1], y=POOL[2], rx=POOL[3] + 4, rz=POOL[3] + 4)]; print('lake', lakes)
    a = {'h': (np.clip(np.round((H + 60) / 720 * 65535), 0, 65535).astype(np.uint16), 'plane'), 'xyz': (np.round(P[:, :3] * np.array([100, 1000, 100])).astype(np.int32), 3), 'bank': np.round(P[:, 3] * 10000).astype(np.int16), 'bridge': P[:, 4].astype(np.uint8), 'tube': P[:, 5].astype(np.uint8), 'river': (np.round(np.concatenate([w for _, w in W]) * 100).astype(np.int32), 4), 'px': u16(T[:, 0], X0, NX), 'pz': u16(T[:, 1], Z0, NZ), 'ps': T[:, 2].astype(np.uint8), 'pc': np.clip(T[:, 3] * 80, 1, 255).astype(np.uint8), 'pr': (T[:, 4] * 255).astype(np.uint8), 'gone': gone.astype(np.uint32)}
    print('north', pack.write('assets/world/north.png', a, dict(roads=R, rivers=[(W[i][0], int(o[i]), len(W[i][1])) for i in range(len(W))], lakes=lakes, species=SPECIES)), 'skin', pack.write('assets/world/north_skin.png', {k: (v, 'plane') for k, v in {**ctl, **splat}.items()})); Image.fromarray((np.clip(srgb(C), 0, 1) * 255 + .5).astype(np.uint8)).save('assets/world/north.webp', quality=90, method=6)

if __name__ == '__main__':
    t0 = time.time(); h, D = land(); h = rim(level(water(h))); o = old_land(); H = join(o, h, D); print('land', (h > 0).mean() * NX * NZ * PX * PX / 1e6, 'km2, highest', h.max(), 's', round(time.time() - t0, 1)); wet = np.zeros(X.shape); hold = sm(4, 40, D) * sm(2, 30, np.hypot(X - POOL[0], Z - POOL[1]) - POOL[3]) * sm(150, 200, CAN['s'] + np.maximum(CAN['d'] - CAN['w'] - 20, 0) * 3)
    for P in (SPRING, RIVER, CREEK): L = spline(P); d, i = near(L, 90); k = d < L[i, 3] + 4; wet[k] = 1; LEVEL[k] = L[i, 2][k]; hold *= sm(3, 26, d - L[np.minimum(i, len(L) - 1), 3])
    for _, x, z, a, b, yaw, y in PADS: hold *= sm(1.0, 1.7, oval(x, z, a, b, yaw))
    hold *= sm(4, 34, CAN['dl']); wet[H < .3] = 1; new, H = plan(H, hold, wet); H, rd, ridx = cut(H, new); RIDX['i'] = ridx; check(H, new); print('s', round(time.time() - t0, 1)); col = {'main': (250, 250, 250), 'dirt': (190, 110, 50)}; lines = [(old_road('coast')['p'], (250, 200, 0), 5), *[(q['p'], col[q['type']], 5 if q['type'] == 'main' else 3) for q in new], *[(q['p'][k:k + 2], (230, 30, 160), 6) for q in new for k in np.flatnonzero(q['bridge'])[:-1]]]; dots = [(POOL[0], POOL[1], 'falls'), (LAKE[0], LAKE[1], 'lake'), *[(q[1], q[2], q[0]) for q in PADS], (2150, -2200, 'big tree')]
    shade(H, f'{OUT}/look.png', lines, dots)
    if 'look' in sys.argv: shade(H, f'{OUT}/a.png', dots=dots, box=(2300, -2960, 700, 560)); shade(H, f'{OUT}/b.png', dots=dots, box=(2380, -2440, 760, 600)); np.save(f'{OUT}/H.npy', H)
    C, splat, ctl, F = paint(H, rd, new); T = plant(H, F); gone = cleared(rd, H); srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 1e-6, 1) ** (1 / 2.4) - .055); from PIL import Image; print('old plants in the way', len(gone), 's', round(time.time() - t0, 1))
    if 'look' not in sys.argv: write(H, C, splat, ctl, T, gone, new, srgb); print('s', round(time.time() - t0, 1)); sys.exit()
    gz, gx = np.gradient(H, PX); lit = np.clip((gx * .55 + gz * .45 + .7) / np.sqrt(gx ** 2 + gz ** 2 + 1), 0, 1); px = (np.clip(srgb(C * 2.2 * (.35 + .95 * lit)[..., None]), 0, 1) * 255).astype(np.uint8); w = H < 0; px[w] = (np.array((60, 140, 165)) * (1 - np.clip(-H[w] / 46, 0, 1) * .6)[:, None]).astype(np.uint8); w = (LEVEL > H) | (CAN['dl'] < 0) & (H < LAKE[2]); px[w] = (70, 130, 140); i, j = ((T[:, 0] - X0) / PX).astype(int), ((T[:, 1] - Z0) / PX).astype(int); t = np.isin(T[:, 2], (0, 1, 2, 3, 4, 16)); px[j[t], i[t]] = (px[j[t], i[t]] * .45).astype(np.uint8); Image.fromarray(px).save(f'{OUT}/paint.png'); np.savez(f'{OUT}/F.npz', **F, H=H)
