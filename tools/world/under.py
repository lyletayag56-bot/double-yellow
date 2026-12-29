"""Stage 3b: what was added to the finished island: three tunnels, the roads that lead to them and the roads of the airport.
paint.py calls this after everything else has been placed, so no tree, house or road that was there before moves; whatever stands in the way of the
new roads is taken out again. What a tunnel looks like inside is not decided here: src/world/tunnels.js.
Run on its own it prints the profile of every new road: python3 tools/world/under.py"""
import numpy as np, pickle
from scipy import ndimage as ndi
from scipy.interpolate import PchipInterpolator
from terrain import OUT, W, fbm, sm
from roads import TYPES
M = 2048; PX = W / M
CAP = 8.4      # the roof of a portal lies this far above the road
BACK = 2.6     # the cutting ends this far behind the front of a portal, so that the front stands clear of the hill
STEEP = 2.3    # how steep the rock stands beside a portal

# via: (x, z, radius of the bend there). y: heights at places along the road, given by the nearest point (x, z, y); (None) for the ends: they lie where the other road lies.
# mouths: where it goes underground and where it comes out again. dry: the stretch where the tube lies on the sea bed.
PLAN = [
    dict(name='Orrin Tunnel', type='main', a=('Orrin Pass', (-205, -420)), b=('coast', (-556, -1984)), side=((-1, 0), (.356, .934)),
         via=[(-262, -420, 40), (-306, -520, 60), (-298, -760, 300), (-416, -1080, 300), (-478, -1420, 420), (-476, -1640, 300), (-540, -1880, 160)],
         y=[(-262, -440, 36.4), (-303, -585, 39.0), (-310, -800, 45.0), (-440, -1240, 53.0), (-476, -1600, 46.0), (-540, -1890, 37.6), (-545, -1945, 35.6)], mouths=((-303, -587), (-545, -1940))),
    dict(name='Gull Key Tunnel', type='main', a=('coast', (946, 1564)), b=('Gull Key Loop', (1868, 1771)), side=((-.05, 1), (.24, .97)),
         via=[(944, 1668, 62), (1060, 1716, 120), (1240, 1742, 240), (1380, 1733, 300), (1572, 1733, 90), (1690, 1880, 90), (1780, 1913, 110), (1878, 1885, 61)],
         y=[(944, 1600, 4.2), (980, 1690, -1.6), (1150, 1730, -13.2), (1300, 1738, -16.4), (1430, 1733, -16.6), (1560, 1735, -15.2), (1660, 1843, -9.0), (1757, 1905, .4), (1845, 1888, 6.0), (1877, 1842, 7.9), (1875, 1806, 8.8)], mouths=((944, 1595), (1877, 1841)), sea=((1335, 1735), (1592, 1756))),
    dict(name='Copper Mine', type='dirt', a=('Copper Trail', (-1868, 180)), b=('Coyote Trail', (-976, 104)), side=((.7, -.7), (-1, 0)),
         via=[(-1846, 158, 26), (-1700, 158, 90), (-1600, 96, 90), (-1390, 96, 90), (-1290, 140, 90), (-1200, 101, 90)],
         y=[(-1846, 158, 26.4), (-1812, 158, 26.4), (-1660, 134, 20.0), (-1500, 96, 15.0), (-1400, 98, 15.6), (-1240, 118, 22.4), (-1146, 101, 25.0), (-1080, 101, 25.4)], mouths=((-1812, 158), (-1147, 101))),
    dict(name='Airport Road', type='main', a=('Pan Road', (-1402, 1325)), b=('Pan Road', (-1098, 1322)), side=((0, -1), (0, -1)), via=[(-1402, 1262, 30), (-1098, 1262, 30)], y=[(-1402, 1290, 7.1), (-1250, 1262, 7.05), (-1098, 1290, 7.2)], mouths=None),
    dict(name='Airstrip Lane', type='dirt', a=('Gull Key Loop', (1757, 1984)), b=('Gull Key Loop', (2174, 1976)), side=((1, 0), (-1, 0)), via=[(1812, 1992, 90), (2076, 1992, 120)],
         y=[(1790, 1990, 15.6), (1830, 1992, 20.2), (1870, 1992, 22.3), (1960, 1992, 22.6), (2006, 1992, 22.3), (2050, 1992, 18.9), (2090, 1990, 14.3), (2130, 1984, 10.0)], mouths=None),
]
at = lambda f, x, z: ndi.map_coordinates(f, [(np.asarray(z, float) + W / 2) / PX - .5, (np.asarray(x, float) + W / 2) / PX - .5], order=1, mode='nearest')
def length(p): return np.r_[0, np.cumsum(np.hypot(*np.diff(p[:, :2], axis=0).T))]
def resample(p, step): d = length(p); n = max(3, round(d[-1] / step)); t = np.linspace(0, d[-1], n + 1); return np.stack([np.interp(t, d, p[:, k]) for k in range(p.shape[1])], 1)

def rounded(P):
    """A chain of straights with round corners, a point every metre."""
    out = [np.array(P[0][:2], float)]
    for (ax, az, *_), (bx, bz, r), (cx, cz, *_) in zip(P, P[1:], P[2:]):
        b = np.array((bx, bz), float); u = np.array((ax, az), float) - b; v = np.array((cx, cz), float) - b; lu, lv = np.hypot(*u), np.hypot(*v); u /= lu; v /= lv; half = np.arccos(np.clip(u @ v, -1, 1)) / 2
        if half > np.pi / 2 - .01: out.append(b); continue
        t = min(r / np.tan(half), lu * .49, lv * .49); r = t * np.tan(half); m = (u + v) / np.hypot(*(u + v)); c = b + m * r / np.sin(half); p, q = b + u * t, b + v * t; a0, a1 = np.arctan2(*(p - c)[::-1]), np.arctan2(*(q - c)[::-1]); da = np.angle(np.exp(1j * (a1 - a0))); n = max(3, int(abs(da) * r))
        out += [c + r * np.array((np.cos(a0 + da * k / n), np.sin(a0 + da * k / n))) for k in range(n + 1)]
    out.append(np.array(P[-1][:2], float)); return resample(np.array(out), 1.0)

def plan(old, h, log=print):
    """The new roads: stations every 4 m like all others, plus r['tube'] (1 underground, 2 on the sea bed)."""
    from grade import solve
    by = {r['name']: r for r in old}; new = []
    for q in PLAN:
        ends = []
        for (name, (x, z)), (sx, sz) in zip((q['a'], q['b']), q['side']):
            p = by[name]['p']; i = int(np.argmin(np.hypot(p[:, 0] - x, p[:, 1] - z))); n = len(p); a, b = p[(i - 1) % n], p[(i + 1) % n]; t = (b - a)[:2] / np.hypot(*(b - a)[:2]); nv = np.array((t[1], -t[0])); nv = nv if nv @ (sx, sz) > 0 else -nv; ends.append((name, i, p[i, :2].copy(), nv, p[i, 2]))
        A, B = ends; c = rounded([(*A[2], 0), (*(A[2] + A[3] * 21), 16), *q['via'], (*(B[2] + B[3] * 21), 16), (*B[2], 0)]); k = 9 if q['type'] == 'main' else 6; pad = 4 * k; e = np.concatenate([2 * c[0] - c[pad:0:-1], c, 2 * c[-1] - c[-2:-pad - 2:-1]]); c = np.stack([ndi.gaussian_filter1d(e[:, j], k) for j in (0, 1)], 1)[pad:-pad]
        p = resample(c, 4.0); p[0], p[-1] = A[2], B[2]; s = length(p); near = lambda x, z: s[int(np.argmin(np.hypot(p[:, 0] - x, p[:, 1] - z)))]
        kn = sorted([(0, A[4]), (18, A[4]), *[(near(x, z), y) for x, z, y in q['y']], (s[-1] - 18, B[4]), (s[-1], B[4])]); y = PchipInterpolator(*np.array(kn).T)(s); g = 14; pd = np.concatenate([2 * y[0] - y[g:0:-1], y, 2 * y[-1] - y[-2:-g - 2:-1]]); y = ndi.gaussian_filter1d(pd, 5)[g:-g]
        tube = np.zeros(len(p), np.uint8)
        if q['mouths']: i0, i1 = [int(np.argmin(np.hypot(p[:, 0] - x, p[:, 1] - z))) for x, z in q['mouths']]; tube[i0:i1 + 1] = 1
        if q.get('sea'): j0, j1 = [int(np.argmin(np.hypot(p[:, 0] - x, p[:, 1] - z))) for x, z in q['sea']]; tube[j0:j1 + 1] = 2
        new.append(dict(name=q['name'], type=q['type'], title=q['name'], closed=False, hw=TYPES[q['type']]['hw'], p=np.column_stack([p, y]), attach=[(0, A[0], A[1]), (len(p) - 1, B[0], B[1])], bank=TYPES[q['type']]['bank'], tube=tube, bridge=np.zeros(len(p), bool)))
    for r in new:  # banked in the bends like every other road
        d = np.gradient(r['p'][:, :2], axis=0); a = np.unwrap(np.arctan2(d[:, 0], d[:, 1])); ks = ndi.gaussian_filter1d(np.gradient(a) / np.hypot(*d.T), 3); n = len(d); r['bankv'] = np.clip(ks * 9, -1, 1) * r['bank'] * sm(1, 9, np.minimum(np.arange(n), n - 1 - np.arange(n)))
    # level with the roads they join, and no crest that lifts a car. The old roads stay exactly as they are: to the solver they are simply given.
    fixed = [{**r, 'type': 'given'} for r in old if any(r['name'] in (q['a'][0], q['b'][0]) for q in PLAN)]; solve(fixed + new, np.full((8, 8), 99.0), W, W / 8, log=log)
    return new

def mouths(r):
    """(station, x, z, y, direction into the hill) of both ends of a tunnel."""
    k = np.flatnonzero(r['tube']); out = []
    for i, s in ((k[0], 1), (k[-1], -1)): p = r['p']; d = (p[i + 1, :2] - p[i - 1, :2]) * s; out.append((i, *p[i], d / np.hypot(*d)))
    return out

def carve(h, new, old_rd, log=print):
    """The ground for the open stretches. Returns the new ground, the distance to the nearest new road above ground and which one that is."""
    from carve import raster
    lo = np.full((M, M), -1e9); hi = np.full((M, M), 1e9); near = np.full((M, M), 1e9); rd = np.full((M, M), 1e9); idx = np.zeros((M, M), np.int16); yin = np.full((M, M), np.nan); flat = np.full((M, M), 1e9); g = (np.arange(M) + .5) * PX - W / 2; X, Z = np.meshgrid(g, g); base = h.copy()
    for k, r in enumerate(new):
        runs = [(0, len(r['p']) - 1, None)]
        if r['tube'].any(): a, b = mouths(r); runs = [(0, a[0], a), (b[0], len(r['p']) - 1, b)]
        for i0, i1, m in runs:
            p = r['p'][i0:i1 + 1].copy(); bank = r['bankv'][i0:i1 + 1].copy(); l, u, q, y = (np.full((M, M), v) for v in (-1e9, 1e9, 1e9, np.nan)); n = np.full((M, M), 1e9); cut = np.full((M, M), .62)
            if m: # a little further than the front, straight on, so that the ground there is as low as the road
                j, x, z, y_, d = m; D = np.hypot(X - x, Z - z); cut = .62 + (STEEP - .62) * sm(75, 30, D); e = np.array([[x + d[0] * t, z + d[1] * t, y_] for t in (4, 8)]); p = np.vstack([p, e] if i0 == 0 else [e[::-1], p]); bank = np.r_[bank, 0, 0] if i0 == 0 else np.r_[0, 0, bank]
            raster(p, r['hw'], bank, np.zeros(len(p), bool), np.full(len(p), -1e9), False, 3.8, 60.0, cut, np.full((M, M), .5), n, y, l, u, q, idx, k, W, PX)
            if m: behind = (X - x) * d[0] + (Z - z) * d[1] > BACK; l[behind], u[behind], y[behind] = -1e9, 1e9, np.nan; q[(X - x) * d[0] + (Z - z) * d[1] > 0] = 1e9
            lo = np.maximum(lo, l); hi = np.minimum(hi, u); flat = np.where(np.isnan(y), flat, np.minimum(flat, y - .2)); idx = np.where(q < rd, k, idx); rd = np.minimum(rd, q)
        if (r['tube'] == 2).any(): # the bed of the sea around the glass: a wide shallow valley with a cliff at either end, where the tunnel comes out of the rock
            from scipy.spatial import cKDTree
            k2 = np.flatnonzero(r['tube'] == 2); s = r['p'][k2]; box = (slice(int((s[:, 1].min() - 130 + W / 2) / PX), int((s[:, 1].max() + 130 + W / 2) / PX)), slice(int((s[:, 0].min() - 130 + W / 2) / PX), int((s[:, 0].max() + 130 + W / 2) / PX))); x, z, was = X[box], Z[box], base[box]
            D, j = cKDTree(s[:, :2]).query(np.column_stack([x.ravel(), z.ravel()])); D, y0 = D.reshape(x.shape), s[j, 2].reshape(x.shape); n1, n2, n3 = (fbm(x, z, w_, 3, sd) for w_, sd in ((38, 811), (15, 812), (60, 813)))
            v = np.where(D < 13, np.minimum(was, y0 - 1.1 - .3 * np.maximum(n1, 0)), np.minimum(was, y0 - 1.1 + np.maximum(D - 13, 0) * .13 + sm(12, 30, D) * (n1 * 5.5 + n2 * 2.2))); keep_ = np.zeros(x.shape)
            for e, sgn in ((k2[0], -1), (k2[-1], 1)): p = r['p']; d = (p[e + 1, :2] - p[e - 1, :2]) * sgn; d /= np.hypot(*d); a = (x - p[e, 0]) * d[0] + (z - p[e, 1]) * d[1]; u = np.abs((x - p[e, 0]) * d[1] - (z - p[e, 1]) * d[0]); keep_ = np.maximum(keep_, np.clip((a - 1.2 - np.maximum(u - 12, 0) * .55 * (1 + n3)) / 3.5, 0, 1) * sm(130, 90, u))
            base[box] = np.where(D < 128, v + (was - v) * keep_, was)
        if r['tube'].any(): # nowhere less than this much ground above a tunnel
            from scipy.spatial import cKDTree
            j = np.flatnonzero(r['tube'] == 1)[4:-4]; s = r['p'][j]; need = s[:, 2] + 8.0; thin = at(base, s[:, 0], s[:, 1]) < need + .5; s, need = s[thin], need[thin]
            if len(s):
                zi, xi = np.nonzero((X > s[:, 0].min() - 60) & (X < s[:, 0].max() + 60) & (Z > s[:, 1].min() - 60) & (Z < s[:, 1].max() + 60)); x, z = X[zi, xi], Z[zi, xi]
                D, j = cKDTree(s[:, :2]).query(np.column_stack([x, z])); want = np.where(D < 58, need[j] - np.maximum(D - 11, 0) * .16, -99); up = (want > base[zi, xi]) & (old_rd[zi, xi] > 5); p = r['p']; k2 = np.flatnonzero(r['tube'] == 2)
                for e, sgn in ((k2[0], -1), (k2[-1], 1)) if len(k2) else (): # not in front of the cliffs
                    d = (p[e + 1, :2] - p[e - 1, :2]) * sgn; d /= np.hypot(*d); a = (x - p[e, 0]) * d[0] + (z - p[e, 1]) * d[1]; up &= ~((a < 3.0) & (a > -60) & (np.hypot(x - p[e, 0], z - p[e, 1]) < 62))
                base[zi, xi] = np.where(up, want, base[zi, xi]); log(f'   {r["name"]}: ground raised by up to {np.max(np.where(up, want - h[zi, xi], 0)):.1f} m to cover it')
    base = apron(strip(base, X, Z), X, Z)
    keep = old_rd < 4.4; out = np.minimum(np.maximum(base, np.where(lo > hi, hi, lo)), hi); out = np.where(flat < 1e8, flat, out); out = np.where(keep, h, out)  # what an older road stands on is not touched
    soft = ndi.gaussian_filter(out, .7); edge = (rd > 4.0) & (rd < 40) & (np.abs(out - h) > .05) & (old_rd > 6); out = np.where(edge, soft, out)
    for r in new:  # the smoothing must not fill the foot of a portal again
        if r['tube'].any():
            for j, x, z, y_, d in mouths(r): a = (X - x) * d[0] + (Z - z) * d[1]; u = np.abs((X - x) * d[1] - (Z - z) * d[0]); c = (a > -14) & (a <= BACK) & (u < r['hw'] + 3.8); out[c] = np.minimum(out[c], y_ - .2); b = (a > BACK) & (a < 14) & (u < r['hw'] + 6) & (rd > 0); out[b] = np.maximum(out[b], base[b])
    log('   ground moved for the new roads:', int((np.abs(out - h) > .1).sum()), 'texels'); return out, rd, idx

# the airstrip on Gull Key: its middle line, height and half width. src/world/airport.js draws it.
STRIP = dict(x0=1794.0, x1=2084.0, z=1950.0, y=22.5, w=13.0)
def strip(h, X, Z):
    """The hill on Gull Key loses its rounded top and becomes a table with a level band across it."""
    q = STRIP; k = sm(260, 170, np.hypot(X - 1940, (Z - 1950) * 1.1)); h = np.where((h > q['y']) & (k > 0), h + (q['y'] + .10 * (h - q['y']) - h) * k, h)
    d = np.hypot(np.maximum(np.maximum(q['x0'] - 8 - X, X - q['x1'] - 8), 0), np.maximum(np.abs(Z - q['z']) - q['w'] - 4, 0)); return np.where(d < 40, np.clip(h, q['y'] - .45 * d, q['y'] + .20 * d), h)

# the airport: its pavement lies at Y, the ground under it a little lower. The same rectangles are in src/world/airport.js.
Y = 7.0; PAVED = [(-1620, -892, 1107, 1158), (-1580, -950, 1158, 1214), (-1376, -1164, 1214, 1254), (-1386, -1154, 1270, 1312)]
def apron(h, X, Z):
    a = np.full(h.shape, 1e9)
    for x0, x1, z0, z1 in PAVED: a = np.minimum(a, np.hypot(np.maximum(np.maximum(x0 - X, X - x1), 0), np.maximum(np.maximum(z0 - Z, Z - z1), 0)))
    return np.where(a < 60, np.clip(h, Y - .14 * sm(4, 0, a) - np.maximum(a - 6, 0) * .10, Y - .14 * sm(4, 0, a) + np.maximum(a - 6, 0) * .12), h)

def apply(G, log=print):
    """Everything paint.py is about to write, with the new roads in it. G: its variables."""
    from carve import horizon_ao
    h, rd, C, T, roads, n3 = (G[k] for k in ('h', 'rd', 'C', 'T', 'roads', 'n3')); new = plan(roads, h.astype(float), log); h2, nd, ix = carve(h.astype(float), new, rd, log); report(new, h, h2, log); g = (np.arange(M) + .5) * PX - W / 2; X, Z = np.meshgrid(g, g)
    kind = np.array([dict(main=1, dirt=2)[r['type']] for r in new])[ix]; moved = np.abs(h2 - h); touched = ndi.distance_transform_edt(moved < .05) * PX < 220
    ao = horizon_ao(ndi.gaussian_filter(h2, 1), 5.0, PX, 12, 9); G['ao'] = np.where(touched, ao, G['ao'])
    # colours: bare rock on what was cut steeply, a dusty verge, the road itself
    gy, gx = np.gradient(h2, PX); sl = ndi.gaussian_filter(np.hypot(gx, gy), 1.2); rock = sm(.62, 1.0, sl + n3 * .16) * sm(.3, 1.5, moved) * (h2 > .3); dm = G['dm']; r_ = (G['grey'] * (1 - dm) + G['redr'] * dm) * (.55 + .45 * ndi.gaussian_filter(ao, 1.0))[..., None]; C[:] = C * (1 - rock[..., None]) + r_ * rock[..., None]
    reef = sm(-4, -8, h2) * sm(230, 130, np.hypot((X - 1465) * .8, Z - 1735)) * sm(.02, .3, fbm(X, Z, 24, 3, 821) + .05); C[:] = C * (1 - .55 * reef[..., None]) + np.array((.10, .115, .075)) * .55 * reef[..., None]
    v = sm(3.6, .4, nd + n3 * 1.6) * (h2 > .25); G['verge'] = np.maximum(G['verge'], v); v = v * .75; C[:] = C * (1 - v[..., None]) + np.array((.165, .130, .092)) * v[..., None]; m = sm(.6, -.4, nd)[..., None]; C[:] = C * (1 - m) + np.where((kind == 2)[..., None], (.20, .150, .100), (.075, .074, .072)) * m
    lawn = sm(6, 1, np.maximum(np.maximum(STRIP['x0'] - X, X - STRIP['x1']), np.abs(Z - STRIP['z']) - STRIP['w'])); mow = np.where(np.floor((X - STRIP['x0']) / 14.5).astype(int) % 2 == 0, 1.12, .88)[..., None] * np.array((.092, .138, .042)); C[:] = C * (1 - lawn[..., None]) + mow * lawn[..., None]
    G['gh'] = G['gh'] * sm(.5, 2.4, nd + n3 * .8) * (1 - rock) * (1 - lawn); G['rd'] = np.minimum(rd, nd)
    # what stood where the roads run now
    i, j = np.clip((T[:, 0] + W / 2) / PX, 0, M - 1).astype(int), np.clip((T[:, 1] + W / 2) / PX, 0, M - 1).astype(int); tall = (T[:, 2] < 11) | (T[:, 2] == 13); off = (nd[j, i] < np.where(tall, np.array([10., 8., 4.8])[kind[j, i]], 2.6)) | (moved[j, i] > np.where(tall, .9, 2.0)) | (lawn[j, i] > .02) | ((np.abs(T[:, 1] - STRIP['z']) < 34) & (np.abs(T[:, 0] - 1939) < 215) & tall)
    for r in new:
        if r['tube'].any():
            for _, x, z, y, d in mouths(r): a = (T[:, 0] - x) * d[0] + (T[:, 1] - z) * d[1]; u = np.abs((T[:, 0] - x) * d[1] - (T[:, 1] - z) * d[0]); off |= (a > -30) & (a < 11) & (u < r['hw'] + 6.5)
    G['T'] = T[~off]; log('   plants taken out:', int(off.sum()))
    def free(b):
        x, z, c = b[1], b[3], max(b[5], b[6]) / 2 + 2; k, l = int((x + W / 2) / PX), int((z + W / 2) / PX); return b[0] not in ('hangar', 'tower') and nd[l, k] > c and not (abs(z - STRIP['z']) < 26 and abs(x - 1939) < 250) and moved[l, k] < 1.2
    gone = [b for b in G['B'] if not free(b)]; G['B'] = [b for b in G['B'] if free(b)]; log('   buildings taken out:', [(b[0], b[1], b[3]) for b in gone])
    G['h'] = h2.astype(np.float32); G['roads'] = roads + new

def report(new, h, h2, log=print):
    for r in new:
        p = r['p']; s = length(p); g = at(h, p[:, 0], p[:, 1]); gr = np.abs(np.gradient(p[:, 2]) / 4); d = np.gradient(p[:, :2], axis=0); a = np.unwrap(np.arctan2(d[:, 0], d[:, 1])); k = np.abs(ndi.gaussian_filter1d(np.gradient(a) / np.hypot(*d.T), 1.5)); t = r['tube']
        log(f"{r['name']}: {s[-1]:.0f} m, {int((t > 0).sum()) * 4} m of it underground, steepest {gr.max() * 100:.1f} %, tightest bend {1 / k.max():.0f} m, y {p[:, 2].min():.1f}..{p[:, 2].max():.1f}")
        if t.any():
            c = (g - p[:, 2])[t == 1]; log('   least ground above the road, away from the mouths:', round(float(np.sort((g - p[:, 2])[(t == 1) & (np.minimum(np.arange(len(t)) - np.flatnonzero(t)[0], np.flatnonzero(t)[-1] - np.arange(len(t))) > 3)])[0]), 1), 'm')
            for i, x, z, y, u in mouths(r): log(f'   mouth at station {i} ({x:.1f}, {z:.1f}) y {y:.2f}: ground 5, 10 and 20 m in:', [round(float(at(h2, [x + u[0] * q], [z + u[1] * q])[0]) - y, 1) for q in (5, 10, 20)], 'above the road; in front', [round(float(at(h2, [x - u[0] * q], [z - u[1] * q])[0]) - y, 1) for q in (4, 12, 30)])
        log('   s / road / ground: ' + ' '.join(f'{s[i]:.0f}/{p[i, 2]:.1f}/{g[i]:.0f}' for i in range(0, len(p), max(1, len(p) // 28))))

if __name__ == '__main__':
    old = pickle.load(open(f'{OUT}/roads2.pkl', 'rb')); h = np.load(f'{OUT}/h2048.npy').astype(float); rd = np.load(f'{OUT}/rd.npy'); new = plan(old, h); h2, nd, ix = carve(h, new, rd); report(new, h, h2); np.save(f'{OUT}/under_h.npy', h2); np.save(f'{OUT}/under_rd.npy', nd); pickle.dump(new, open(f'{OUT}/under.pkl', 'wb'))
