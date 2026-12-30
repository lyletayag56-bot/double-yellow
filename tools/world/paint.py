"""Stage 4: biome weights, large-scale ground colour, fields, buildings, vegetation, and export."""
import os as _root_; _root_.chdir(_root_.path.join(_root_.path.dirname(_root_.path.abspath(__file__)), '..', '..'))  # paths below are from the project folder
import numpy as np, pickle, json, sys, time
from numba import njit
from scipy import ndimage as ndi
from PIL import Image
from terrain import OUT, W, CITY_Y, grid, fbm, sm, gauss, coast, _hash, in_city
sys.path.insert(0, 'tools/lib'); import pack
M = 2048; PX = W / M; DEST = 'assets/world'
t0 = time.time(); rng = np.random.default_rng(77)
L = lambda n: np.load(f'{OUT}/{n}.npy')
h, rd, ridx, ao, rivd, mesa, pan, city = (L(n) for n in ('h2048', 'rd', 'ridx', 'ao', 'rivd', 'mesa', 'pan', 'city')); roads = pickle.load(open(f'{OUT}/roads2.pkl', 'rb'))
X, Z = grid(M); r = lambda *a, **k: fbm(X, Z, *a, **k)
gy, gx = np.gradient(h, PX); slope = np.hypot(gx, gy); sl = ndi.gaussian_filter(slope, 1.2)
n1, n2, n3 = r(700, 4, 301), r(160, 4, 303), r(38, 3, 305); D, key = coast(X, Z); land = h > 0.25
conv = np.clip((ndi.gaussian_filter(h, 14) - h) / 6, -1, 1)                       # valleys positive
rtype = np.array([dict(highway=0, main=1, dirt=2, street=3, circuit=4, runway=5)[k if k != 'pass' else 'main'] for k in [q['type'] for q in roads]])[ridx]

# ---- weights
snow = sm(-22, 34, h - 232 + n2 * 46 + n3 * 14 + 40 * (gy > 0) * sm(0.1, 0.5, sl) - conv * 14) * (1 - sm(1.05, 1.7, sl))
desert = np.clip(sm(0.10, 0.55, ndi.gaussian_filter(mesa, 9) + n2 * 0.10), 0, 1)
salt = pan * (1 - desert * 0.5) * sm(0.35, 0.75, pan + n2 * 0.18)
beach = sm(3.4, 1.7, h + n3 * 0.7) * (1 - desert * 0.4) * (h > -8) * (city < 0.5)
wood_c = gauss(X, Z, 1330, -330, 820, 1080, 0.1); alp = gauss(X, Z, -60, -1330, 1250, 760)
forest = np.clip(sm(0.30, 0.52, wood_c + 0.30 * n1 + 0.22 * n2) + sm(0.33, 0.55, alp + 0.32 * n1 + 0.24 * n2) * sm(300, 205, h + n2 * 40) + sm(0.24, 0.34, n1 * 0.7 + n2 * 0.55) * 0.9, 0, 1)
forest *= sm(335, 265, h + n2 * 50) * (1 - desert) * (1 - salt) * (1 - snow * 0.6) * sm(1.15, 0.8, sl) * sm(4, 9, h) * (1 - city) * land
circ = sm(1.25, 0.95, np.hypot((X + 705) / 500, (Z - 1545) / 250)); forest *= 1 - circ

# farmland patchwork around Fennimore
farm = gauss(X, Z, -120, 480, 900, 620); ang = 0.35; wx, wz = X + n1 * 130, Z + r(700, 3, 311) * 130
u = wx * np.cos(ang) + wz * np.sin(ang); v = -wx * np.sin(ang) + wz * np.cos(ang); row = np.floor(v / 118).astype(np.int64)
H = np.vectorize(lambda a, b, s: _hash(int(a), int(b), s) / 4294967296.0, otypes=[float]); rows = np.arange(row.min(), row.max() + 1); cw = np.array([105 + 95 * H(q, 3, 5) for q in rows]); co = np.array([400 * H(q, 9, 5) for q in rows])
cwid = cw[row - row.min()]; cu = (u + co[row - row.min()]) / cwid; col = np.floor(cu).astype(np.int64); fv = (v / 118 - row) * 118; fu = (cu - col) * cwid
fedge = np.minimum(np.minimum(fu, cwid - fu), np.minimum(fv, 118 - fv)); fid = (_hash(col, row, 91) / 4294967296.0)
infarm = (farm + 0.12 * n2 > 0.40) & (sl < 0.20) & (forest < 0.35) & (city < 0.05) & (pan < 0.05) & (circ < 0.05) & (rivd > 14) & (h > 5)
infarm = ndi.binary_opening(infarm, iterations=3); fw = ndi.gaussian_filter(infarm.astype(float), 1.0); hedge = infarm & (fedge < 3.4)
crop = np.digitize(fid, [0.30, 0.56, 0.68, 0.84, 0.90])      # 0 pasture 1 wheat 2 rape 3 ploughed 4 lavender 5 greens

# ---- colour, linear light
C = np.zeros((M, M, 3)); col3 = lambda *a: np.array(a)
def mix(m, c): C[:] = C * (1 - m[..., None]) + c * m[..., None]
lush, dry = col3(.068, .108, .030), col3(.185, .165, .070); d = np.clip(0.34 + n1 * 0.75 + n2 * 0.35 - conv * 0.30 + sm(0, 0.35, sl) * 0.12, 0, 1)[..., None]
C[:] = lush * (1 - d) + dry * d; C *= (1 + n3 * 0.22)[..., None]
mix(sm(150, 260, h + n2 * 30) * 0.7, col3(.135, .130, .075))
cc = np.array([(.085, .135, .040), (.360, .265, .095), (.420, .360, .030), (.120, .082, .055), (.170, .115, .235), (.060, .115, .035)])[crop] * (1 + n3 * 0.12 + 0.05 * np.sin(fv * 1.6))[..., None]
C[:] = C * (1 - fw[..., None]) + cc * fw[..., None]; mix(hedge * 0.8, col3(.040, .060, .020))
mix(forest * 0.86, col3(.060, .056, .028) * (1 + n3 * 0.3)[..., None]); mix(desert, (col3(.36, .200, .105) * (1 + n2 * 0.28)[..., None] + col3(.02, .015, .01) * n3[..., None]))
rockw = sm(0.62, 1.0, sl + n3 * 0.16) * land; strat = 0.5 + 0.5 * np.sin(h * 0.42 + n2 * 2.2); redr = col3(.37, .165, .085) * (0.70 + 0.55 * strat)[..., None] + col3(.10, .08, .05) * (strat > 0.86)[..., None]
grey = col3(.175, .168, .155) * (1 + n2 * 0.35 + n3 * 0.3)[..., None]
# high rock: light and dark beds lying on top of each other, gullies dark and wet, ribs bleached, a warm stain here and there
high = sm(110, 210, h) * (1 - sm(.25, .6, mesa)); fold = h * .062 + n2 * 3.1 + n1 * 5; bed = .5 + .32 * np.sin(fold) + .18 * np.sin(fold * 2.7 + 1.3 + n3 * 2); hollow = np.clip((ndi.gaussian_filter(h, 3) - h) / 3.2, -1, 1); stain = sm(.12, .5, r(210, 3, 331) + n3 * .2)
grey *= (1 + high * ((bed - .5) * .75 - hollow * .42 + r(17, 2, 333) * .35))[..., None]; grey = grey * (1 - (high * stain)[..., None]) + grey * col3(1.32, 1.02, .74) * (high * stain)[..., None]
dm = sm(0.25, 0.6, mesa)[..., None]; mix(rockw, grey * (1 - dm) + redr * dm)
mix(sm(0.20, 0.55, sl) * (1 - forest) * (1 - desert) * sm(110, 200, h) * 0.45, grey)
mix(beach, col3(.480, .400, .275) * (1 + n3 * 0.10)[..., None]); mix(beach * sm(1.0, 0.2, h) * 0.55, col3(.250, .200, .135)); mix(salt, col3(.660, .640, .590) * (1 + n2 * 0.08)[..., None]); mix(snow, col3(.80, .83, .87) * (1 + n3 * 0.03)[..., None])
verge = sm(3.6, 0.4, rd + n3 * 1.6) * (rtype < 3) * land; mix(verge * 0.75, col3(.165, .130, .092)); mix(sm(8, 1, rivd + n3 * 2) * (rivd > -20) * (rivd < 50) * 0.7, col3(.150, .125, .085)); mix((((X > -152) & (X < 905) & (Z > 1426) & (Z < 1852)) * 0.85), col3(.15, .148, .142))
mix((h < 0.2).astype(float), col3(.33, .29, .20)); far = sm(0.6, -0.4, rd) * (rtype != 3)
C *= (0.55 + 0.45 * ndi.gaussian_filter(ao, 1.0))[..., None]; Cf = C.copy(); m = far[..., None]; rc = np.where((rtype == 2)[..., None], col3(.20, .150, .100), col3(.075, .074, .072)); C[:] = C * (1 - m) + rc * m
srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 1e-6, 1) ** (1 / 2.4) - .055); 

grassd = np.clip(1 - rockw * 1.4 - beach * 1.6 - salt * 1.5 - snow * 1.2 - desert * 0.86 - forest * 0.45, 0, 1) * land * sm(0.5, 2.4, rd + n3 * 0.8) * (city < 0.4) * (rivd > 1.2) * np.where(hedge, 0, 1) * np.where(infarm & (crop == 3), 0.05, 1)
gh = grassd * np.where(infarm & (crop == 1), 1.0, np.where(infarm & (crop == 2), 0.92, np.where(infarm & (crop == 4), 0.62, 0.34 + 0.26 * np.clip(n2 + 0.4, 0, 1)))) * (1 - 0.72 * circ)

# ---- buildings: villages along the lanes, farms, harbour, landmarks
B = []; occ = []
def free(x, z, rad, road=0.0):
    i, j = int((x + W / 2) / PX), int((z + W / 2) / PX)
    if not (0 < i < M - 1 and 0 < j < M - 1): return False
    return rd[j, i] > road and rivd[j, i] > rad and h[j, i] > 2.5 and all((x - a) ** 2 + (z - b) ** 2 > (rad + c) ** 2 for a, b, c in occ)
def put(kind, x, z, yaw, w, d, ht, rad=None, seed=None, y=None):
    i, j = int((x + W / 2) / PX), int((z + W / 2) / PX); k = int(max(w, d) / 2 / PX) + 1; y = float(np.median(h[j - k:j + k + 1, i - k:i + k + 1])) if y is None else y
    B.append([kind, round(x, 2), round(y, 2), round(z, 2), round(yaw, 3), round(w, 1), round(d, 1), round(ht, 1), int(seed if seed is not None else rng.integers(1e6))]); occ.append((x, z, rad or np.hypot(w, d) / 2 + 1.5))
def along(name, s0, s1, gap, off, prob, kinds):
    q = next(k for k in roads if k['name'] == name); p = q['p']; dd = np.gradient(p[:, :2], axis=0); dd /= np.linalg.norm(dd, axis=1)[:, None]; i = s0
    while i < min(s1, len(p) - 2):
        for side in (1, -1):
            if rng.random() < prob:
                k, w, dp, ht = kinds[rng.integers(len(kinds))]; w *= rng.uniform(.9, 1.15); o = q['hw'] + off + dp / 2 + rng.uniform(0, 5); x = p[i, 0] + side * dd[i, 1] * o; z = p[i, 1] - side * dd[i, 0] * o
                jx, jz = int((x + W / 2) / PX), int((z + W / 2) / PX)
                if 0 < jx < M and 0 < jz < M and sl[jz, jx] < 0.30 and not q['bridge'][i] and free(x, z, np.hypot(w, dp) / 2 + 1, dp / 2 + 3): put(k, x, z, float(np.arctan2(-side * dd[i, 1], side * dd[i, 0])), w, dp, ht)
        i += int(gap / 4 * rng.uniform(.8, 1.4))
house = [('house', 11, 8.5, 5.6), ('house', 13, 9, 5.8), ('cottage', 9.5, 7.5, 3.4), ('house', 10, 9, 5.6)]
along('Fenn Road', 133, 239, 24, 7, .86, house); along('Mesa Road', 4, 110, 26, 7, .80, house); along('Wood Road', 6, 60, 28, 8, .70, house); along('Orrin Pass', 6, 55, 30, 8, .6, house)
along('Coast', 0, 0, 1, 1, 0, house) if False else None
along('Gull Key Loop', 0, 300, 44, 9, .55, [('cottage', 9, 8, 3.4), ('house', 11, 8, 5.4)]); along('Lakeshore Drive', 20, 210, 70, 12, .5, [('cabin', 9, 8, 3.6)]); along('Pan Road', 60, 400, 120, 14, .4, [('cottage', 9, 8, 3.4)]); along('coast', 0, 4000, 90, 16, .30, [('house', 12, 9, 5.6), ('cottage', 10, 8, 3.4), ('villa', 16, 11, 6.4)])
for _ in range(900):
    x, z = rng.uniform(-1050, 800), rng.uniform(-60, 1250); i, j = int((x + W / 2) / PX), int((z + W / 2) / PX)
    if infarm[j, i] and 14 < rd[j, i] < 60 and sl[j, i] < .12 and free(x, z, 30, 14) and sum(b[0] == 'barn' for b in B) < 15:
        a = rng.uniform(0, 6.28); put('barn', x, z, a, 13, 22, 6.2); put('silo', x + np.cos(a) * 14, z - np.sin(a) * 14, 0, 6, 6, 13); put('house', x - np.sin(a) * 26, z - np.cos(a) * 26, a + 1.57, 12, 9, 5.6)
for k, x in enumerate(np.arange(-1560, -1150, 62)): put('hangar', x, 1180, np.pi, 46, 34, 11, y=7.0)
put('tower', -1120, 1165, np.pi, 8, 8, 21, y=7.0); put('lighthouse', *next((x, z) for x, z in ((2330, -835), (2290, -835), (2250, -830), (2200, -830)) if h[int((z + W / 2) / PX), int((x + W / 2) / PX)] > 4), 0, 9, 9, 30)
TOP = next(q for q in roads if q['name'] == 'Summit Road')['top']; put('observatory', TOP['dome'][0], TOP['dome'][1], 0, 17, 17, 12, y=TOP['dome'][3]); occ += [(x + (u - x) * t, z + (v - z) * t, a + 3) for (x, z, a), (u, v, b) in zip(TOP['line'], TOP['line'][1:]) for t in (0, .33, .67, 1)]
cr = next(q for q in roads if q['name'] == 'Saltmarsh Ring')['p']; i = int(np.argmin(cr[:, 1] * -1)); td = cr[(i + 3) % len(cr), :2] - cr[i - 3, :2]; td /= np.linalg.norm(td); nv = np.array([td[1], -td[0]]); nv = nv if nv[1] > 0 else -nv; START = int(i)
for k in range(-2, 3): c = cr[i, :2] + td * k * 34 + nv * 25; put('grandstand', c[0], c[1], float(np.arctan2(-nv[0], -nv[1])), 32, 13, 10)
c = cr[i, :2] - nv * 26; put('pits', c[0], c[1], float(np.arctan2(nv[0], nv[1])), 92, 12, 6.5)
turb = 0
for _ in range(6000):
    x, z = rng.uniform(-2150, -900), rng.uniform(-1500, -700); i, j = int((x + W / 2) / PX), int((z + W / 2) / PX)
    if turb < 11 and h[j, i] > 32 and rd[j, i] > 35 and sl[j, i] < .3 and mesa[j, i] < .3 and all(np.hypot(x - b[1], z - b[3]) > 150 for b in B if b[0] == 'turbine'): put('turbine', x, z, 0.6, 4, 4, 62); turb += 1
print('buildings', len(B), {k: sum(b[0] == k for b in B) for k in {b[0] for b in B}})

# ---- vegetation
occm = np.zeros((M, M), bool)
for x, z, c in occ:
    i, j = (x + W / 2) / PX, (z + W / 2) / PX; q = c / PX + 1.2; a, b = max(0, int(j - q)), max(0, int(i - q)); occm[a:int(j + q) + 1, b:int(i + q) + 1] = True
clear = np.array([10.0, 8.0, 4.8, 5.0, 24.0, 30.0])[rtype]; ok = land & (rd > clear) & ~occm & (rivd > 2.5) & (city < .985) & ~in_city(X, Z, 6.0) & (h > 2.0)
# thinner away from roads, where nobody drives
near = 0.40 + 0.60 * sm(230, 60, rd)
@njit
def scatter(n, dens, rmin, rmax, seed, W, PX):
    """Dart throwing with spacing that tightens where density is high."""
    np.random.seed(seed); M = dens.shape[0]; cs = rmin; G = int(W / cs) + 2; g = np.full((G, G), -1, np.int32); ox = np.empty(n, np.float32); oz = np.empty(n, np.float32); c = 0
    for _ in range(n * 26):
        if c >= n: break
        x = np.random.random() * W; z = np.random.random() * W; d = dens[int(z / PX), int(x / PX)]
        if d <= 0.004 or np.random.random() > d * 1.4: continue
        rr = rmin + (rmax - rmin) * (1 - d); gx, gz = int(x / cs), int(z / cs); k = int(rr / cs) + 1; good = True
        for j in range(max(0, gz - k), min(G, gz + k + 1)):
            for i in range(max(0, gx - k), min(G, gx + k + 1)):
                q = g[j, i]
                if q >= 0 and (ox[q] - x) ** 2 + (oz[q] - z) ** 2 < rr * rr: good = False
        if good: g[gz, gx] = c; ox[c] = x; oz[c] = z; c += 1
    return ox[:c], oz[:c]
SP = ['spruce', 'pine', 'oak', 'maple', 'birch', 'palm', 'poplar', 'juniper', 'cactus', 'blossom', 'snag', 'bush', 'shrub', 'rockA', 'rockB', 'rockC']; T = []
def emit(x, z, sp, s): T.append(np.column_stack([x - W / 2, z - W / 2, np.broadcast_to(sp, x.shape), s, rng.random(len(x))]))
at = lambda A, x, z: A[(z / PX).astype(int), (x / PX).astype(int)]
x, z = scatter(70000, np.where(ok, forest * near, 0), 4.6, 9.5, 1, W, PX); hh = at(h, x, z); u = rng.random(len(x)); con = np.clip(sm(60, 190, hh) * .75 + .32 + at(n1, x, z) * .8, .08, .97); bi = np.clip(.16 + at(n2, x, z) * .5, 0, .5)
sp = np.where(u < con, np.where(rng.random(len(x)) < .62, 0, 1), np.where(rng.random(len(x)) < bi, 4, np.where(rng.random(len(x)) < .55, 2, 3))); emit(x, z, sp, rng.uniform(.72, 1.28, len(x)))
opn = np.where(ok & ~infarm, (1 - forest) * (1 - desert) * (1 - salt) * (1 - snow) * (sl < .7) * (h < 250) * (.05 + .16 * np.clip(n2 + .15, 0, 1)) * near * (1 - circ), 0); x, z = scatter(9000, opn, 8, 60, 2, W, PX); u = rng.random(len(x)); emit(x, z, np.where(u < .42, 2, np.where(u < .70, 3, np.where(u < .86, 4, 1))), rng.uniform(.8, 1.35, len(x)))
x, z = scatter(9000, np.where(ok & hedge, .16, 0), 9, 26, 3, W, PX); emit(x, z, np.where(rng.random(len(x)) < .55, 2, 6), rng.uniform(.7, 1.1, len(x)))
x, z = scatter(26000, np.where(hedge & (rd > 3) & ~occm, .95, 0), 2.1, 3.0, 4, W, PX); emit(x, z, 11, rng.uniform(.8, 1.3, len(x)))
x, z = scatter(9000, np.where(ok & (h < 9) & (Z > 900), sm(2.2, 3.2, h) * sm(9, 5, h) * (1 - city) * .5 * near, 0), 8, 26, 5, W, PX); emit(x, z, 5, rng.uniform(.75, 1.25, len(x)))
x, z = scatter(11000, np.where(ok & (rd > 3) & (sl < .8), desert * .30 * near, 0), 5, 30, 6, W, PX); u = rng.random(len(x)); emit(x, z, np.where(u < .30, 7, np.where(u < .50, 8, np.where(u < .56, 10, 12))), rng.uniform(.7, 1.3, len(x)))
x, z = scatter(17000, np.where((rd > 2.4) & (sl < 1.0) & (h < 340) & land & ~occm & (rivd > 1), np.clip(forest * .55 + .10 * np.clip(n2 + .3, 0, 1) * (1 - desert) * ~infarm, 0, 1) * (1 - salt) * (1 - snow) * sm(150, 30, rd) * (city < .5) * (1 - circ), 0), 2.6, 9, 7, W, PX); emit(x, z, 11, rng.uniform(.6, 1.25, len(x)))
rk = np.where((rd > 5) & (sl < 1.1) & land & ~occm & (rtype != 4), np.clip(sm(.5, .9, sl) * .28 + desert * .10 + sm(120, 220, h) * .16 + beach * .05 + .012, 0, 1) * (1 - salt) * (city < .3) * near, 0); x, z = scatter(8000, rk, 5, 40, 8, W, PX); emit(x, z, 13 + rng.integers(0, 3, len(x)), rng.uniform(.5, 1, len(x)) ** 2 * 2.6 + .35)
# avenue of blossom trees on Fenn Road, poplars on Pan Road, palms on the harbour side of the coast road
def avenue(name, a, b, stp, sp, off, sc=(.9, 1.1)):
    q = next(k for k in roads if k['name'] == name); p = q['p']; dd = np.gradient(p[:, :2], axis=0); dd /= np.linalg.norm(dd, axis=1)[:, None]; ii = np.arange(a, min(b, len(p) - 1), stp); ii = ii[~q['bridge'][ii]]
    for s in (1, -1):
        x = p[ii, 0] + s * dd[ii, 1] * (q['hw'] + off) + W / 2; z = p[ii, 1] - s * dd[ii, 0] * (q['hw'] + off) + W / 2; k = (at(rd, x, z) > off - 1.2) & ~at(occm, x, z) & (at(h, x, z) > 2); emit(x[k], z[k], sp, rng.uniform(*sc, k.sum()))
avenue('Fenn Road', 12, 213, 5, 9, 6.0); avenue('Pan Road', 12, 180, 5, 6, 6.5); avenue('Gull Key Loop', 0, 306, 7, 5, 6.5)
T = np.concatenate(T); o = np.lexsort(((T[:, 0] // 160), (T[:, 1] // 160))); T = T[o]; print('plants', len(T), {SP[k]: int((T[:, 2] == k).sum()) for k in range(len(SP))})
# ---- the tunnels, their roads and the airport come last, and after them the second summit: nothing above moves because of them
import under; under.apply(globals()); import maeve; maeve.apply(globals()); Image.fromarray((np.clip(srgb(C), 0, 1) * 255 + 0.5).astype(np.uint8)).save(f'{DEST}/ground.webp', quality=90, method=6)
pack.write(f'{DEST}/plants.png', {'x': np.round((T[:, 0] + W / 2) / W * 65535).astype(np.uint16), 'z': np.round((T[:, 1] + W / 2) / W * 65535).astype(np.uint16), 's': T[:, 2].astype(np.uint8), 'c': np.clip(T[:, 3] * 80, 1, 255).astype(np.uint8), 'r': (T[:, 4] * 255).astype(np.uint8)}, {'species': SP})

# ---- export maps
q8 = lambda a, n=32: (np.round(np.clip(a, 0, 1) * n) / n * 255).astype(np.uint8); hq = np.clip(np.round((h + 60) / 720 * 65535), 0, 65535).astype(np.uint16)
print('height', pack.write(f'{DEST}/height.png', {'h': (hq, 'plane')}, {'size': M, 'world': W, 'min': -60, 'range': 720}))
canopy = ndi.gaussian_filter(forest, 2); print('control', pack.write(f'{DEST}/control.png', {'rd': (np.clip(np.round(rd * 10 + 20), 0, 255).astype(np.uint8), 'plane'), 'gh': (q8(gh, 40), 'plane'), 'can': (q8(canopy), 'plane'), 'ao': (q8(ndi.gaussian_filter(ao, .8), 48), 'plane')}, {'size': M}))
half = lambda a: a.reshape(1024, 2, 1024, 2).mean((1, 3)); dirt = np.clip(verge + (infarm & (crop == 3)) * 1.0, 0, 1)
print('splat', pack.write(f'{DEST}/splat.png', {k: (q8(half(a)), 'plane') for k, a in dict(forest=forest, dirt=dirt, sand=beach, desert=desert, salt=salt, snow=snow, red=sm(.25, .6, mesa), crop=fw).items()}, {'size': 1024}))
R = []; pts = []; off = 0
for q in roads:
    p = q['p']; R.append(dict(name=q['name'], title=q['title'], type=q['type'], closed=bool(q['closed']), hw=q['hw'], off=off, n=len(p), attach=[[int(a), b, int(c)] for a, b, c in q['attach']])); pts.append(np.column_stack([p[:, 0], p[:, 2], p[:, 1], q['bankv'], q['bridge'], q.get('tube', np.zeros(len(p)))])); off += len(p)
P = np.concatenate(pts); riv = L('river'); print('roads', pack.write(f'{DEST}/roads.png', {'xyz': (np.round(P[:, :3] * np.array([100, 1000, 100])).astype(np.int32), 3), 'bank': np.round(P[:, 3] * 10000).astype(np.int16), 'bridge': P[:, 4].astype(np.uint8), 'tube': P[:, 5].astype(np.uint8), 'river': (np.round(riv * 100).astype(np.int32), 4)}, {'roads': R}))
json.dump({'buildings': B, 'lake': {'x': 760, 'z': -640, 'y': 78.0, 'r': 330}, 'city': {'y': CITY_Y, 'x0': -130, 'x1': 790, 'xs': [-60, 90, 210, 330, 450, 570, 720], 'zs': [1120, 1230, 1340, 1450, 1560, 1670, 1790], 'quayZ': 1850, 'quayX': [120, 900]}, 'circuitStart': START, 'summit': {'y': round(TOP['y'], 3), 'line': TOP['line'], 'dome': [round(v, 3) for v in TOP['dome']]}, 'maeve': MAEVE}, open(f'{DEST}/places.json', 'w'), separators=(',', ':'), default=lambda o: o.item())
im = Image.fromarray((np.clip(srgb(C * 2.2 * (0.35 + 0.95 * np.clip((gx * .55 + gy * .45 + .7) / np.sqrt(slope ** 2 + 1), 0, 1))[..., None]), 0, 1) * 255).astype(np.uint8)); px = np.array(im); w = h < 0; px[w] = (np.array((60, 140, 165)) * (1 - np.clip(-h[w] / 46, 0, 1) * .6)[:, None]).astype(np.uint8); i = ((T[:, 0] + W / 2) / PX).astype(int); j = ((T[:, 1] + W / 2) / PX).astype(int); tc = np.where((T[:, 2] < 13) & (T[:, 2] != 12), 1, 0).astype(bool); px[j[tc], i[tc]] = (px[j[tc], i[tc]] * .45).astype(np.uint8)
Image.fromarray(px).resize((1000, 1000), Image.LANCZOS).save(f'{OUT}/paint.png'); print('s', round(time.time() - t0, 1))
