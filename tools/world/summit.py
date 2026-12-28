"""The road to the top of Mount Orrin: four rock spurs for it to run around, the route itself, and the level terrace on the summit.
Summit Road carries on from where it used to stop. The route is found by letting a rough sketch slide across the slope until a road
of one steady grade lies on the ground."""
import numpy as np
from scipy import ndimage as ndi, sparse
from scipy.sparse.linalg import splu
from terrain import W, fbm, sm

FROM = 14          # Summit Road is taken up this many stations (4 m each) before its old end
GRADE = 0.116
HEIGHT = 602.92    # of the terrace
EASE = (375, 1.07) # rounding off the climb before the terrace costs a metre of height; it is won back over this many stations
SOFT = (18, 10)    # how much the ground is smoothed while the route settles, at the start and at the end (m)
# the terrace on the summit: a level floor that follows the crest, given by the middle line and half its width; it stands on its own walls
TOP = dict(y=602.6, line=[(-448.0, -1303.0, 16.0), (-420.0, -1306.0, 20.0), (-385.0, -1312.0, 20.0), (-358.0, -1321.0, 17.0)], dome=(-331.0, -1333.0, 14.0, 603.8))
SPURS = (((-760, -1306, 446), (-925, -1302, 436)), ((-385, -1316, 604), (-592, -1298, 611)), ((-262, -1690, 380), (-252, -1795, 310)), ((-228, -1510, 572), (-248, -1580, 562)))
SKETCH = [(-82, -1350), (-55, -1430), (-38, -1520), (-52, -1610), (-110, -1690), (-165, -1740), (-200, -1810), (-250, -1838), (-295, -1800), (-330, -1730), (-395, -1660), (-400, -1550), (-430, -1500), (-540, -1455), (-620, -1390), (-680, -1350), (-760, -1365),
          (-880, -1350), (-950, -1320), (-955, -1285), (-900, -1268), (-790, -1270), (-720, -1290), (-600, -1255), (-500, -1205), (-400, -1210), (-300, -1230), (-230, -1310), (-190, -1400), (-180, -1520), (-215, -1590), (-260, -1595), (-268, -1500), (-300, -1420),
          (-400, -1360), (-582, -1332), (-607, -1300), (-572, -1270), (-530, -1276), (-490, -1298), (-460, -1306), (-436, -1308)]

def spurs(h, X, Z, slope=1.25, cliff=2.1, wide=46.0, k=8.0, rnd=14.0):
    """Mount Orrin gets four spurs, two to the west and two to the north: an even fall on both sides and around the end, and cliffs below."""
    wx, wz, wy = (fbm(X, Z, 95, 3, q, 0.5) for q in (221, 222, 223))
    for (ax, az, ay), (bx, bz, by) in SPURS:
        dx, dz = bx - ax, bz - az; near = lambda x, z: np.clip(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1); t = near(X, Z); e = np.exp(-(((X - ax - dx * t) ** 2 + (Z - az - dz * t) ** 2) / 26 ** 2)); x, z = X + wx * e * 42, Z + wz * e * 42  # a crest is never a straight line
        t = near(x, z); d = np.hypot(x - ax - dx * t, z - az - dz * t); c = ay + (by - ay) * t - slope * (np.sqrt(d * d + rnd * rnd) - rnd) - (cliff - slope) * 9 * np.logaddexp(0, (d - wide) / 9) + wy * e * 28
        h = h + k * np.logaddexp(0, np.clip((c - h) / k, -40, 40))
    return h

def crown(h, X, Z, y=599.0):
    """The very top is a rounded crest, so that nothing stands in the way of the view. Its west end, where the road turns, stays a little higher; the ridge to the east breaks off in teeth."""
    y = y + 7 * sm(-500, -575, X) - 26 * sm(-318, -235, X) + 9 * sm(-318, -300, X) * fbm(X, Z, 34, 2, 236); return np.where(h > y, y + 14 * np.tanh((h - y) * .35 / 14), h)

def faces(h, X, Z, rd, roads):
    """Rock, not cake: ribs, gullies and ledges on every steep side of the high mountains, but not right next to a road or the terrace, and none that would rise into the view from the road."""
    x0, z0, r0, _ = TOP['dome']; far = np.minimum(rd, np.minimum(terrace(X, Z), np.hypot(X - x0, Z - z0) - r0) + 1); g = np.hypot(*np.gradient(ndi.gaussian_filter(h, 2.2), W / len(h))); steep = sm(.75, 1.25, g) * sm(90, 170, h)
    was = h; h = h + steep * (sm(9, 75, far) * (fbm(X, Z, 185, 4, 237, .5, True) - .5) * 105 + sm(4.5, 26, far) * (fbm(X, Z, 64, 4, 231, .55, True) - .52) * 30 + sm(4.5, 11, far) * (fbm(X, Z, 24, 3, 233, .5, True) - .5) * 7)
    t = (h + fbm(X, Z, 170, 2, 232) * 34 + fbm(X, Z, 30, 2, 234) * 5) / 21; band = .35 + .5 * sm(-.25, .25, fbm(X, Z, 230, 2, 235))
    h = h + steep * sm(5, 20, far) * band * 21 * np.sin(2 * np.pi * t) / (2 * np.pi)
    from scipy.spatial import cKDTree
    r = next(q for q in roads if q['name'] == 'Summit Road'); p = r['p'][r['climb']:]; zi, xi = np.nonzero((X > -1150) & (X < 60) & (Z > -2000) & (Z < -1080)); d, i = cKDTree(p[:, :2]).query(np.column_stack([X[zi, xi], Z[zi, xi]]), distance_upper_bound=120); k = d < 120; zi, xi, d, i = zi[k], xi[k], d[k], i[k]
    o, n, y = was[zi, xi], h[zi, xi], p[i, 2]; h[zi, xi] = np.where(o < y - .5, np.minimum(n, np.maximum(o, y - 1.5 - .12 * np.maximum(d - 9, 0))), n)
    # and none in front of the lookout: from the terrace to the south, east and west the ground stays well below the floor
    y = TOP['y']; far = np.minimum(terrace(X, Z), np.hypot(X - x0, Z - z0) - r0); (ax, az, _), (bx, bz, _) = TOP['line'][0], TOP['line'][-1]; l = np.hypot(bx - ax, bz - az); out = ((Z - (az + bz) / 2) * (bx - ax) - (X - (ax + bx) / 2) * (bz - az)) / l
    lim = y - 1.6 - .22 * np.maximum(far - 2, 0) + 3.2 * (fbm(X, Z, 21, 3, 238) - .5); over = np.where((far > 1.2) & (far < 190) & (rd > 9), h - lim, -9); return h - sm(-13, -2, out) * np.where(over > 0, over - 1.4 * np.tanh(over / 1.4), 0)

def terrace(X, Z):
    """Signed distance to the edge of the terrace, negative inside."""
    D = np.full(np.shape(X), 1e9)
    for (ax, az, ra), (bx, bz, rb) in zip(TOP['line'], TOP['line'][1:]): dx, dz = bx - ax, bz - az; t = np.clip(((X - ax) * dx + (Z - az) * dz) / (dx * dx + dz * dz), 0, 1); D = np.minimum(D, np.hypot(X - ax - dx * t, Z - az - dz * t) - (ra + (rb - ra) * t))
    return D

def _resample(p, step):
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(p[:, :2], axis=0).T))]; n = max(4, round(d[-1] / step)); t = np.linspace(0, d[-1], n + 1); return np.stack([np.interp(t, d, p[:, k]) for k in range(p.shape[1])], 1)
def _curv(p): d = np.gradient(p[:, :2], axis=0); a = np.unwrap(np.arctan2(d[:, 0], d[:, 1])); return np.gradient(a) / np.hypot(*d.T)
def _heights(p, y0, grade, g0, ease=50, end=45, level=34, hw=7.4):
    """A steady grade, easing in from the grade before it, flatter around the tight ends (as grade.py wants it), level at the top."""
    ds = np.r_[0, np.hypot(*np.diff(p[:, :2], axis=0).T)]; s = np.cumsum(ds); f = ndi.maximum_filter1d(np.abs(ndi.gaussian_filter1d(_curv(p), 1.2)), 5) * hw; w = ndi.gaussian_filter1d(1 - np.clip((f - .17) / .06, 0, 1) * (1 - np.minimum(1, .108 * (1 - f) / grade)), 2)
    a, b = np.clip(s / ease, 0, 1), np.clip((s[-1] - level - s) / end, 0, 1); a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); return y0 + np.cumsum((g0 * (1 - a) + grade * w * a) * b * ds)

def route(h, PX, head, y0, g0, lam=2.5e4, step=8, iters=600, pin=2, rate=.35, log=print):
    """head: three points of the road so far. Returns stations (x, z, y) every 4 m, starting at head[0]."""
    top = h[:900]; at = lambda f, p: ndi.map_coordinates(f, [(p[:, 1] + W / 2) / PX - .5, (p[:, 0] + W / 2) / PX - .5], order=1, mode='nearest'); grade = GRADE
    for turn in range(7):   # the grade that ends exactly on the terrace
        p = _resample(np.array([*head, *SKETCH], float), step)
        for it in range(iters):
            q = min(1, it / (iters * .7))
            if it % 50 == 0: f = ndi.gaussian_filter(top, (SOFT[0] * (1 - q) + SOFT[1] * q) / PX); fz, fx = np.gradient(f, PX)
            y = _heights(p, y0, grade, g0); gx, gz = at(fx, p), at(fz, p); m = np.maximum(np.hypot(gx, gz), .18); mv = np.clip(np.clip(y - at(f, p), -60, 60) / m * rate, -5, 5); d = np.gradient(p, axis=0); d /= np.hypot(*d.T)[:, None]
            v = np.stack([gx / m * mv, gz / m * mv], 1); v -= np.sum(v * d, 1)[:, None] * d; t = p + v; n = len(p); t[:pin + 1] = p[:pin + 1]; t[-pin - 1:] = p[-pin - 1:]; w = np.ones(n); w[:pin + 1] = w[-pin - 1:] = 1e7
            D = sparse.diags([1., -2., 1.], [0, 1, 2], shape=(n - 2, n)) / step ** 2; p = splu((sparse.diags(w) + lam * (D.T @ D)).tocsc()).solve(w[:, None] * t); r = _resample(p, step); r[:pin + 1] = p[:pin + 1]; r[-pin - 1:] = p[-pin - 1:]; p = r
        y = _heights(p, y0, grade, g0); miss = TOP['y'] - y[-1]
        if log: L = np.hypot(*np.diff(p, axis=0).T).sum(); e = y - at(top, p); log(f'   to the top: {L:.0f} m at {grade * 100:.2f} %, ends {-miss:+.1f} m from the terrace, off the ground by {np.abs(e).mean():.1f} m on average, tightest {1 / np.abs(ndi.gaussian_filter1d(_curv(p), 1.2)).max():.0f} m')
        if abs(miss) < 1.5: break
        grade += miss / 3400 * .9
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; q = np.column_stack([p, y + miss * np.clip(s / s[-1], 0, 1)]); n = round(s[-1] / 4)
    from scipy.interpolate import CubicSpline
    c = CubicSpline(s, q)(np.linspace(0, s[-1], 8 * n + 1)); return _resample(c, 4.0)   # a round line through the points, not a chain of straight ones

def extend(roads, h, PX, log=print):
    """Summit Road no longer stops at the snow line: cut off its last bit and carry on to the top. Metres along the old part stay the same."""
    r = next(q for q in roads if q['name'] == 'Summit Road'); p = r['p']; i = len(p) - FROM; g0 = (p[i, 2] - p[i - 8, 2]) / 32; q = route(h, PX, [tuple(p[i - 4, :2]), tuple(p[i - 2, :2]), tuple(p[i, :2])], p[i - 4, 2], g0, log=log)
    q[-EASE[0]:, 2] += np.linspace(0, EASE[1], EASE[0]); r['p'] = np.vstack([p[:i - 4], q]); r['climb'] = i; log(f'   Summit Road is {len(r["p"]) * 4 / 1000:.2f} km long now')

def level(roads):
    """The road is level from a few metres before the terrace, so the climb eases off well ahead of it and nothing lifts a car over the edge."""
    p = next(q for q in roads if q['name'] == 'Summit Road')['p']; return {'Summit Road': ((terrace(p[:, 0], p[:, 1]) < 4) & (np.arange(len(p)) > len(p) - 60), HEIGHT)}

def settle(h, X, Z, roads, PX, log=print):
    """The ground next to the new road: no rib or gully much higher or deeper than the road, and a level place for the terrace and the observatory."""
    from scipy.spatial import cKDTree
    r = next(q for q in roads if q['name'] == 'Summit Road'); p = r['p'][r['climb']:]; soft = ndi.gaussian_filter(h[:900], 2); g = ndi.map_coordinates(soft, [(p[:, 1] + W / 2) / PX - .5, (p[:, 0] + W / 2) / PX - .5], order=1); m = p[:, 2] - g
    lab, n = ndi.label(m > 7); r['gully'] = np.zeros(len(r['p']), bool)      # the deepest ravines get a bridge, the shallow ones are filled
    e = m - np.clip(m, -13, 7)
    for k in range(1, n + 1):
        i = np.flatnonzero(lab == k)
        if m[i].max() > 45: e[i] = 0; r['gully'][r['climb'] + i] = True; log(f'   a bridge over a ravine {m[i].max():.0f} m deep, {len(i) * 4} m long, at {(r["climb"] + i[0]) * 4} m')
    e = ndi.gaussian_filter1d(e, 3)
    zi, xi = np.nonzero((X > -1150) & (X < 60) & (Z > -2000) & (Z < -1080)); d, i = cKDTree(p[:, :2]).query(np.column_stack([X[zi, xi], Z[zi, xi]]), distance_upper_bound=110); k = d < 110; zi, xi, d, i = zi[k], xi[k], d[k], i[k]; h[zi, xi] += e[i] * np.exp(-(d / 42) ** 2)
    y = TOP['y'] = HEIGHT; x0, z0, r0, _ = TOP['dome']; TOP['dome'] = (x0, z0, r0, y + 1.2); D = terrace(X, Z); O = np.hypot(X - x0, Z - z0) - r0; E = np.minimum(D, O); a = E < 60; q = np.maximum(E[a], 0)
    h[a] = np.clip(h[a], y - 5.5 - q * 1.7, y - 1.1 + np.maximum(q - 5, 0) * .5); h[E < 1.2] = y - .4; r['top'] = TOP
    q = level(roads)['Summit Road'][0][r['climb']:]; log(f'   {q.sum()} stations on the terrace, off by {np.abs(p[q, 2] - y).max() * 1000:.0f} mm before levelling'); p[q, 2] = y; r['bankv'][r['climb']:][q] = 0
    return h

def slopes(h, scut):
    """High on the mountain the rock stands steeper beside a road, or cuttings would run up to the crest and banks down to the sea."""
    t = np.clip((h - 120) / 110, 0, 1); t = t * t * (3 - 2 * t); return scut + (2.3 - scut) * t, 0.5 + 2.1 * t
