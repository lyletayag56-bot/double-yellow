"""Stage 3c: the way up the mountain next to Mount Orrin. Mount Maeve gets a longer crest, a level square on top of it, and Maeve Road, which leaves Orrin Pass
and climbs in two and a half long loops until it comes over the top, heading straight for Mount Orrin.
paint.py calls this last, after under.py, so nothing else on the island moves. What stands up there is not decided here: src/world/maeve.js.
Run on its own it prints the profile of the road: python3 tools/world/maeve.py"""
import numpy as np, pickle
from scipy import ndimage as ndi, sparse
from scipy.sparse.linalg import splu
from terrain import OUT, W, fbm, sm
from roads import TYPES
from summit import _resample, _curv, _heights
M = 2048; PX = W / M
NAME = 'Maeve Road'; GRADE = .113
BOX = (-60, 1160, -1860, -740)        # everything here happens inside this rectangle: x from, to, z from, to
# the mountain is given a crest: x, z, height, how far it is level to the sides. Around it the ground falls this steeply, farther out than so many metres more steeply still
CREST = [(446, -1294, 459, 21), (556, -1294, 459, 24), (650, -1282, 447, 47)]; FALL = (1.24, 1.9, 235)
FROM = ('Orrin Pass', (94, -1046), (1, 0))      # where the road leaves, and to which side
# the cable car from summit to summit: the fronts of its two stations and how high its rope runs there, how far it hangs through. src/world/cable.js has the same numbers
ROPE = ((-318, -1300, 607.5), (423, -1294, 462.6), 38)
TOP = dict(y=458.0, line=[(452.0, -1294.0, 21.0), (500.0, -1294.0, 22.0), (552.0, -1294.0, 18.0)])   # the square on the summit: middle line and half its width. It points at Mount Orrin
# by hand: how it sets out, and how it comes round at the top. What lies in between finds its own way
FIRST = [(150, -1040), (210, -1026), (280, -1009), (350, -1000), (420, -998)]
SKETCH = [(520, -1002), (620, -1012), (740, -1056), (830, -1140), (872, -1260), (850, -1390), (760, -1486), (640, -1520), (500, -1508), (390, -1470), (318, -1392), (292, -1292), (318, -1210), (400, -1160),
          (510, -1158), (620, -1172), (715, -1210), (762, -1300), (722, -1392), (620, -1420), (500, -1402), (412, -1366), (372, -1292), (398, -1234), (460, -1216), (540, -1220), (600, -1229)]
LAST = [(641, -1238), (667, -1246), (687, -1263), (693, -1285), (685, -1306), (667, -1318), (645, -1320), (621, -1312), (597, -1302), (574, -1295.5), (552, -1294)]

at = lambda f, x, z: ndi.map_coordinates(f, [(np.asarray(z, float) + W / 2) / PX - .5, (np.asarray(x, float) + W / 2) / PX - .5], order=1, mode='nearest')
def window(): return slice(int((BOX[2] + W / 2) / PX), int((BOX[3] + W / 2) / PX)), slice(int((BOX[0] + W / 2) / PX), int((BOX[1] + W / 2) / PX))
def grid(): g = (np.arange(M) + .5) * PX - W / 2; return np.meshgrid(g, g)
def length(p): return np.r_[0, np.cumsum(np.hypot(*np.diff(p[:, :2], axis=0).T))]

def crest(x, z):
    """How far it is from the level top of the ridge, and how high the ridge is there."""
    D = np.full(np.shape(x), 1e9); H = np.zeros(np.shape(x))
    for (ax, az, ay, ar), (bx, bz, by, br) in zip(CREST, CREST[1:]): dx, dz = bx - ax, bz - az; t = np.clip(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1); d = np.hypot(x - ax - dx * t, z - az - dz * t) - (ar + (br - ar) * t); m = d < D; D = np.where(m, d, D); H = np.where(m, ay + (by - ay) * t, H)
    return D, H

def body(h, X, Z, rd):
    """The mountain is filled up until it has that crest, with spurs and hollows all the way down. Nothing changes next to the roads that were there before."""
    s0, s1, wide = FALL; d, H = crest(X, Z); far = sm(30, 130, d); wx, wz, wy = (fbm(X, Z, 210, 3, q, .5) for q in (901, 902, 903)); d, H = crest(X + wx * 52 * far, Z + wz * 52 * far); d = d + far * wy * 46
    d = 6 * np.logaddexp(0, d / 6); c = H - s0 * d - (s1 - s0) * 14 * np.logaddexp(0, (d - wide) / 14); k = 26.0; up = np.maximum(h, c) + np.maximum(k - np.abs(c - h), 0) ** 2 / (4 * k); cap = np.where(d < 160, c + 3 + np.maximum(d - 6, 0) * .9, 1e9); up = np.minimum(up, cap); return h + (up - h) * sm(18, 60, rd)

def route(h, head, y0, step=8, lam=2.5e4, iters=420, rate=.35, soft=(20, 11), log=print):
    """A rough sketch slides across the slope until a road of one steady grade lies on the ground, as on Mount Orrin. head: the first points, on the road it leaves."""
    grade = GRADE; y1 = TOP['y']; A = _resample(rounded([*head, *FIRST]), step); B = _resample(rounded(LAST), step); na, nb = len(A) - 1, len(B) - 1; mid = SKETCH
    for turn in range(9):
        p = _resample(np.array([*A, *mid, *B], float), step); p[:na + 1] = A; p[-nb - 1:] = B
        for it in range(iters):
            q = min(1, it / (iters * .7))
            if it % 50 == 0: f = ndi.gaussian_filter(h, (soft[0] * (1 - q) + soft[1] * q) / PX); fz, fx = np.gradient(f, PX)
            y = _heights(p, y0, grade, 0.0, ease=130, level=40); gx, gz = at(fx, p[:, 0], p[:, 1]), at(fz, p[:, 0], p[:, 1]); m = np.maximum(np.hypot(gx, gz), .22); mv = np.clip(np.clip(y - at(f, p[:, 0], p[:, 1]), -60, 60) / m * rate, -4, 4); d = np.gradient(p, axis=0); d /= np.hypot(*d.T)[:, None]
            v = np.stack([gx / m * mv, gz / m * mv], 1); v -= np.sum(v * d, 1)[:, None] * d; t = p + v; n = len(p); w = np.ones(n); w[:na] = w[-nb:] = 1e6; t[:na] = p[:na]; t[-nb:] = p[-nb:]
            D = sparse.diags([1., -2., 1.], [0, 1, 2], shape=(n - 2, n)) / step ** 2; p = splu((sparse.diags(w) + lam * (D.T @ D)).tocsc()).solve(w[:, None] * t); r = _resample(p[na - 1:-nb + 1], step); p = np.vstack([p[:na - 1], r, p[-nb + 1:]])
        y = _heights(p, y0, grade, 0.0, ease=130, level=40); miss = y1 - y[-1]; L = length(p)[-1]; e = y - at(h, p[:, 0], p[:, 1]); log(f'   to the top: {L:.0f} m at {grade * 100:.2f} %, ends {-miss:+.1f} m from the square, off the ground by {np.abs(e).mean():.1f} m on average, tightest {1 / np.abs(ndi.gaussian_filter1d(_curv(p), 1.2)).max():.0f} m')
        if abs(miss) < 1.5: break
        grade += miss / L * .9; mid = [tuple(v) for v in p[na + 1:-nb - 1][::6]]
    p = fair(p, step); y = _heights(p, y0, grade, 0.0, ease=130, level=40); miss = y1 - y[-1]; s = length(p); q = np.column_stack([p, y + miss * np.clip(s / s[-1], 0, 1)]); n = round(s[-1] / 4)
    from scipy.interpolate import CubicSpline
    return _resample(CubicSpline(s, q)(np.linspace(0, s[-1], 8 * n + 1)), 4.0)

def fair(p, step, lam=2.2e5, hold=3):
    """Takes out every little swerve that a driver would feel and nobody can see on the map."""
    n = len(p); w = np.ones(n); w[:hold] = w[-hold:] = 1e7; D = sparse.diags([1., -2., 1.], [0, 1, 2], shape=(n - 2, n)) / step ** 2; return _resample(splu((sparse.diags(w) + lam * (D.T @ D)).tocsc()).solve(w[:, None] * p), step)

def rounded(P):
    """A smooth line through a few points."""
    from scipy.interpolate import CubicSpline
    P = np.array(P, float); s = length(P); return CubicSpline(s, P)(np.linspace(0, s[-1], max(8, int(s[-1])))) 

def start(old):
    """Station 0 on the road it leaves, square to it. Returns the first points and the height there."""
    r = next(q for q in old if q['name'] == FROM[0]); p = r['p']; i = int(np.argmin(np.hypot(p[:, 0] - FROM[1][0], p[:, 1] - FROM[1][1]))); t = (p[i + 1] - p[i - 1])[:2]; t /= np.hypot(*t); n = np.array((t[1], -t[0])); n = n if n @ FROM[2] > 0 else -n
    return i, [tuple(p[i, :2] + n * d) for d in (0, 12, 24)], float(p[i, 2])

def plan(old, h, log=print):
    """The road as the game knows it, joined to Orrin Pass without a step and level on the square."""
    from grade import solve
    X, Z = grid(); w = window(); b = h.astype(float).copy(); i, head, y0 = start(old); q = route(b[:], head, y0, log=log); n = len(q); d = np.gradient(q[:, :2], axis=0); a = np.unwrap(np.arctan2(d[:, 0], d[:, 1])); ks = ndi.gaussian_filter1d(np.gradient(a) / np.hypot(*d.T), 3); T = TYPES['pass']
    r = dict(name=NAME, type='pass', title=NAME, closed=False, hw=T['hw'], p=q, attach=[(0, FROM[0], i)], bank=T['bank'], tube=np.zeros(n, np.uint8), bridge=np.zeros(n, bool)); r['bankv'] = np.clip(ks * 9, -1, 1) * T['bank'] * sm(1, 9, np.minimum(np.arange(n), n - 1 - np.arange(n)))
    fixed = [{**k, 'type': 'given'} for k in old if k['name'] == FROM[0]]; flat = (terrace(q[:, 0], q[:, 1]) < 4) & (np.arange(n) > n - 60); solve(fixed + [r], np.full((8, 8), 99.0), W, W / 8, log=log, level={NAME: (flat, TOP['y'])}); r['p'][flat, 2] = TOP['y']; r['bankv'][flat] = 0; r['top'] = TOP; return r

def terrace(X, Z):
    """Distance to the edge of the square, negative on it."""
    D = np.full(np.shape(X), 1e9)
    for (ax, az, ra), (bx, bz, rb) in zip(TOP['line'], TOP['line'][1:]): dx, dz = bx - ax, bz - az; t = np.clip(((X - ax) * dx + (Z - az) * dz) / (dx * dx + dz * dz), 0, 1); D = np.minimum(D, np.hypot(X - ax - dx * t, Z - az - dz * t) - (ra + (rb - ra) * t))
    return D

def settle(b, w, X, Z, r, old_rd):
    """The ground beside the road is never much higher or deeper than the road itself, and there is a level place for the square."""
    from scipy.spatial import cKDTree
    p = r['p']; m = p[:, 2] - at(ndi.gaussian_filter(b, 2), p[:, 0], p[:, 1]); h = b[w]; e = ndi.gaussian_filter1d(m - np.clip(m, -9, 5), 3); k = np.flatnonzero(old_rd.ravel() > 12); x, z = X.ravel()[k], Z.ravel()[k]; d, i = cKDTree(p[:, :2]).query(np.column_stack([x, z]), distance_upper_bound=90); q = d < 90; k, d, i = k[q], d[q], i[q]; f = h.ravel(); f[k] += e[i] * np.exp(-(d / 34) ** 2) * sm(12, 40, old_rd.ravel()[k]); h = f.reshape(h.shape); return top(h, X, Z)

def top(h, X, Z):
    y = TOP['y']; D = terrace(X, Z); a = D < 60; q = np.maximum(D[a], 0); h[a] = np.where(q > 0, np.minimum(h[a], y - 1.2 - .10 * np.maximum(q - 2, 0) + 3 * sm(26, 60, q)), h[a]); h[D < 1.2] = y - .4; return h

def carve(h, X, Z, r, old_rd, log=print):
    """Cuttings and banks. Returns the ground and the distance to the edge of the new road."""
    from carve import raster
    from scipy.spatial import cKDTree
    n = len(r['p']); F = lambda v: np.full((M, M), float(v)); lo, hi, near, rd, yin = F(-1e9), F(1e9), F(1e9), F(1e9), F(np.nan); w = window(); hi_ = np.zeros((M, M)); hi_[w] = sm(86, 126, r['p'][cKDTree(r['p'][:, :2]).query(np.column_stack([X[w].ravel(), Z[w].ravel()]))[1], 2]).reshape(X[w].shape); cut, fill = .75 + 1.75 * hi_, .62 + 1.85 * hi_; raster(r['p'], r['hw'], r['bankv'], r['bridge'], np.full(n, -1e9), False, 4.4, 95.0, cut, fill, near, yin, lo, hi, rd, np.zeros((M, M), np.int16), 0, W, PX)
    s = ~np.isnan(yin); out = np.minimum(np.maximum(h, np.where(lo > hi, hi, lo)), hi); out = np.where(s, yin - .2, out); out = np.where(old_rd < 4.4, h, out); soft = ndi.gaussian_filter(out, .8); out = np.where((rd > 4.6) & (rd < 40) & (np.abs(out - h) > .05) & (old_rd > 6), soft, out)
    p = r['p']; d = np.gradient(p[:, :2], axis=0); d /= np.hypot(*d.T)[:, None]; bad = np.zeros(n, bool)
    for u in (-.9, 0, .9): u = u * r['hw']; bad |= p[:, 2] - u * r['bankv'] - at(out, p[:, 0] + d[:, 1] * u, p[:, 1] - d[:, 0] * u) > 1.3
    log('   stations without ground under them:', int(bad.sum())); return out, rd

def rock(h, X, Z, rd, old_rd, r, new):
    """Ribs, gullies and ledges on everything steep, but not right beside a road or the square, and none that would hang over the road or stand in the view."""
    from scipy.spatial import cKDTree
    D = terrace(X, Z); far = np.minimum(np.minimum(rd, old_rd - 6), D + 1); g = np.hypot(*np.gradient(ndi.gaussian_filter(h, 2.2), PX)); steep = sm(.62, 1.15, g) * sm(96, 165, h) * sm(.12, .65, ndi.gaussian_filter(new.astype(float), 6)); was = h
    h = h + steep * (sm(8, 60, far) * (fbm(X, Z, 165, 4, 921, .5, True) - .5) * 84 + sm(4.8, 26, far) * (fbm(X, Z, 58, 4, 922, .55, True) - .52) * 30 + sm(4.8, 12, far) * (fbm(X, Z, 23, 3, 923, .5, True) - .5) * 7); t = (h + fbm(X, Z, 170, 2, 924) * 34 + fbm(X, Z, 30, 2, 925) * 5) / 19; h = h + steep * sm(5, 20, far) * .62 * 19 * np.sin(2 * np.pi * t) / (2 * np.pi)
    p = r['p']; d, i = cKDTree(p[:, :2]).query(np.column_stack([X.ravel(), Z.ravel()])); d, y = d.reshape(h.shape), p[i, 2].reshape(h.shape); h = np.where(was < y - .5, h - sm(130, 60, d) * np.maximum(h - np.maximum(was, y - 1.5 - .14 * np.maximum(d - 9, 0)), 0), h)
    lim = TOP['y'] - 1.6 - .20 * np.maximum(D - 2, 0) + 3.0 * (fbm(X, Z, 21, 3, 926) - .5); over = np.where((D > 1.2) & (D < 150) & (rd > 8), h - lim, -9); h = h - np.where(over > 0, over - 1.2 * np.tanh(over / 1.2), 0)
    t, b, y = under(X, Z); m = (t < .985) & (np.abs(b) < 26) & (rd > 6); return np.where(m, np.minimum(h, y - 13 + 1.1 * np.maximum(np.abs(b) - 9, 0)), h)   # room for the cabins of the cable car

def inside(X, Z, m): return sm(0, m, np.minimum(np.minimum(X - BOX[0], BOX[1] - X), np.minimum(Z - BOX[2], BOX[3] - Z)))

def shape(h, roads, rd, log=print):
    """Ground, road and the distance to it."""
    X, Z = grid(); w = window(); h = h.astype(float); b = h.copy(); b[w] = body(h[w], X[w], Z[w], rd[w]); raised = b[w] - h[w] > .3; r = plan(roads, b, log); b[w] = settle(b, w, X[w], Z[w], r, rd[w]); c, nd = carve(b, X, Z, r, rd, log); c[w] = rock(c[w], X[w], Z[w], nd[w], rd[w], r, raised); c[w] = np.where(terrace(X[w], Z[w]) < 1.2, TOP['y'] - .4, c[w]); return r, c, nd

def colours(G, h, nd, w, X, Z, moved):
    """The mountain by the rules of paint.py: grass at the foot, pasture and thin woods, bare rock in beds, snow on what lies flat enough up high. Returns the rock."""
    n1, n2, n3, rd = (G[k][w] for k in ('n1', 'n2', 'n3', 'rd')); h = h[w]; nd = nd[w]; gy, gx = np.gradient(h, PX); sl = ndi.gaussian_filter(np.hypot(gx, gy), 1.2); conv = np.clip((ndi.gaussian_filter(h, 14) - h) / 6, -1, 1); c3 = lambda *a: np.array(a); r = lambda *a, **k: fbm(X, Z, *a, **k)
    m = sm(.04, .6, ndi.gaussian_filter(moved[w], 3)); snow = sm(-22, 34, h - 232 + n2 * 46 + n3 * 14 + 40 * (gy > 0) * sm(.1, .5, sl) - conv * 14) * (1 - sm(1.05, 1.7, sl))
    wood = np.clip(sm(.16, .5, n1 * .7 + n2 * .8 + .34), 0, 1) * sm(300, 205, h + n2 * 40) * sm(1.15, .8, sl) * (1 - snow * .6) * sm(5, 14, np.minimum(nd, rd))
    d = np.clip(.34 + n1 * .75 + n2 * .35 - conv * .30 + sm(0, .35, sl) * .12, 0, 1)[..., None]; C = (c3(.068, .108, .030) * (1 - d) + c3(.185, .165, .070) * d) * (1 + n3 * .22)[..., None]; mix = lambda q, c: C.__setitem__(slice(None), C * (1 - q[..., None]) + c * q[..., None])
    mix(sm(150, 260, h + n2 * 30) * .7, c3(.135, .130, .075)); mix(wood * .86, c3(.060, .056, .028) * (1 + n3 * .3)[..., None]); rock = sm(.62, 1.0, sl + n3 * .16); grey = c3(.175, .168, .155) * (1 + n2 * .35 + n3 * .3)[..., None]
    high = sm(110, 210, h); fold = h * .062 + n2 * 3.1 + n1 * 5; bed = .5 + .32 * np.sin(fold) + .18 * np.sin(fold * 2.7 + 1.3 + n3 * 2); hollow = np.clip((ndi.gaussian_filter(h, 3) - h) / 3.2, -1, 1); stain = sm(.12, .5, r(210, 3, 331) + n3 * .2)
    grey *= (1 + high * ((bed - .5) * .75 - hollow * .42 + r(17, 2, 333) * .35))[..., None]; grey = grey * (1 - (high * stain)[..., None]) + grey * c3(1.32, 1.02, .74) * (high * stain)[..., None]
    mix(rock, grey); mix(sm(.20, .55, sl) * (1 - wood) * sm(110, 200, h) * .45, grey); mix(snow, c3(.80, .83, .87) * (1 + n3 * .03)[..., None]); verge = sm(3.6, .4, nd + n3 * 1.6); mix(verge * .75, c3(.165, .130, .092)); C *= (.55 + .45 * ndi.gaussian_filter(G['ao'][w], 1.0))[..., None]; mix(sm(.6, -.4, nd), c3(.075, .074, .072))
    near = np.maximum(m, sm(4.2, 3.0, nd))[..., None]; keep = G['C'][w] * (1 - near); G['C'][w] = keep + C * near; near = near[..., 0]; put = lambda k, v: G[k].__setitem__(w, (G[k][w] * (1 - near) + v * near).astype(G[k].dtype)); put('snow', snow); put('forest', wood); G['verge'][w] = np.maximum(G['verge'][w], verge)
    grass = np.clip(1 - rock * 1.4 - snow * 1.2 - wood * .45, 0, 1); put('gh', grass * (.34 + .26 * np.clip(n2 + .4, 0, 1))); G['gh'][w] *= sm(.5, 2.4, nd + n3 * .8); return rock, sl, wood, snow

def plants(G, h, nd, w, X, Z, moved, rock, sl, wood, snow, log=print):
    """What stood where the ground has changed is gone; spruces and pines come up to three hundred metres, bushes and boulders between them and above."""
    T = G['T']; i, j = np.clip((T[:, 0] + W / 2) / PX, 0, M - 1).astype(int), np.clip((T[:, 1] + W / 2) / PX, 0, M - 1).astype(int); tall = (T[:, 2] < 11) | (T[:, 2] == 13); off = (nd[j, i] < np.where(tall, 10, 2.6)) | (moved[j, i] > np.where(tall, .9, 2.0)); T = T[~off]; rng = np.random.default_rng(458); new = []; near = np.minimum(nd[w], G['rd'][w]); free = (moved[w] > .9) & (terrace(X, Z) > 7) & ~aisle(X, Z)
    def sow(n, dens, rmin, rmax, pick, size):
        """Points no closer to each other than rmin, or rmax where few should stand."""
        from scipy.spatial import cKDTree
        a, b = rng.random(n * 9) * (X.shape[1] - 1), rng.random(n * 9) * (X.shape[0] - 1); q = dens[b.astype(int), a.astype(int)]; k = rng.random(len(q)) < q; a, b, q = a[k], b[k], q[k]; x, z = X[0, 0] + a * PX, Z[0, 0] + b * PX; rr = rmin + (rmax - rmin) * (1 - np.clip(q, 0, 1)); keep = np.ones(len(x), bool); t = cKDTree(np.column_stack([x, z]))
        for k, L in enumerate(t.query_ball_point(np.column_stack([x, z]), rr)):
            if keep[k]:
                for l in L:
                    if l > k: keep[l] = False
        x, z = x[keep][:n], z[keep][:n]; u = rng.random(len(x)); hh = at(h, x, z); new.append(np.column_stack([x, z, pick(u, hh), size(rng.random(len(x)), hh), rng.random(len(x))]))
    sow(2600, np.where(free & (near > 10) & (sl < 1.15) & (h[w] < 318), wood * .9, 0), 4.8, 10, lambda u, y: np.where(u < .70, 0, np.where(u < .92, 1, 4)), lambda u, y: (.72 + u * .5) * np.interp(y, (230, 315), (1, .55))); sow(900, np.where(free & (near > 3) & (sl < 1.0) & (h[w] < 330), .10 + wood * .4, 0) * (1 - snow), 3, 12, lambda u, y: np.full(len(u), 11), lambda u, y: .5 + u * .6)
    sow(420, np.where(free & (near > 5.5) & (sl < 1.1), .05 + sm(.5, .9, sl) * .25 + sm(140, 240, h[w]) * .10, 0), 6, 40, lambda u, y: 13 + (u * 3).astype(int), lambda u, y: u ** 2 * 2.2 + .4)
    n = sum(len(q) for q in new); T = np.concatenate([T, *new]); G['T'] = T[np.lexsort(((T[:, 0] // 160), (T[:, 1] // 160)))]; log('   plants: taken out', int(off.sum()), 'new', n, [len(q) for q in new])

def aisle(X, Z):
    """Kept clear: the line between the two summits, where the cable car runs just above the ground at its ends."""
    a, b, _ = under(X, Z); return (a > 0) & (a < 1.03) & (np.abs(b) < 11)

def under(X, Z):
    """How far along the rope a place lies, from 0 to 1, how far beside it, and how high the rope runs there."""
    (x0, z0, y0), (x1, z1, y1), sag = ROPE; dx, dz = x1 - x0, z1 - z0; l = np.hypot(dx, dz); t = ((X - x0) * dx + (Z - z0) * dz) / l / l; q = np.clip(t, 0, 1); return t, ((X - x0) * dz - (Z - z0) * dx) / l, y0 + (y1 - y0) * q - 4 * sag * q * (1 - q)

def apply(G, log=print):
    """Everything paint.py is about to write, with the second summit in it. G: its variables."""
    from carve import horizon_ao
    h, rd, roads = G['h'].astype(float), G['rd'], G['roads']; X, Z = grid(); w = window(); r, h2, nd = shape(h, roads, rd, log); report(r, h, h2, log); moved = np.abs(h2 - h)
    ao = horizon_ao(ndi.gaussian_filter(h2, 1), 5.0, PX, 12, 9)[w]; t = sm(230, 120, ndi.distance_transform_edt(moved[w] < .05) * PX) * inside(X[w], Z[w], 40); G['ao'][w] = G['ao'][w] * (1 - t) + ao * t
    a = colours(G, h2, nd, w, X[w], Z[w], moved); plants(G, h2, nd, w, X[w], Z[w], moved, *a, log); i = [b for b in G['B'] if nd[int((b[3] + W / 2) / PX), int((b[1] + W / 2) / PX)] < max(b[5], b[6]) / 2 + 2 or moved[int((b[3] + W / 2) / PX), int((b[1] + W / 2) / PX)] > 1.2]; log('   buildings taken out:', [(b[0], b[1], b[3]) for b in i]); G['B'] = [b for b in G['B'] if b not in i]
    G['rd'] = np.minimum(rd, nd); G['h'] = h2.astype(np.float32); G['roads'] = roads + [r]; G['MAEVE'] = dict(y=TOP['y'], line=[list(v) for v in TOP['line']])

def report(r, h, h2, log=print):
    p = r['p']; s = length(p); g0, g1 = at(h, p[:, 0], p[:, 1]), at(h2, p[:, 0], p[:, 1]); gr = np.gradient(p[:, 2]) / np.gradient(s); k = np.abs(ndi.gaussian_filter1d(_curv(p), 1.5)); log(f"{r['name']}: {s[-1]:.0f} m, steepest {np.abs(gr).max() * 100:.1f} %, tightest bend {1 / k.max():.0f} m, y {p[:, 2].min():.1f}..{p[:, 2].max():.1f}, ground moved by up to {np.abs(h2 - h).max():.0f} m")
    log('   s / height / grade in %: ' + ' '.join(f'{s[i]:.0f}/{p[i, 2]:.0f}/{gr[i] * 100:.0f}' for i in range(0, len(p), 32)))

if __name__ == '__main__':
    h, rd = np.load(f'{OUT}/h2048.npy'), np.load(f'{OUT}/rd.npy'); r, c, nd = shape(h, pickle.load(open(f'{OUT}/roads2.pkl', 'rb')), rd); report(r, h, c)
