"""Stage 2: river and road network. Slope-aware path search with turning cost, spline smoothing, graded profiles."""
import numpy as np, heapq, json, sys
from numba import njit
from scipy import ndimage as ndi, sparse
from scipy.sparse.linalg import spsolve
from terrain import OUT, W, CITY_Y, grid, fbm, sm, city_y

DIRS = np.array([(1,0),(2,1),(1,1),(1,2),(0,1),(-1,2),(-1,1),(-2,1),(-1,0),(-2,-1),(-1,-1),(-1,-2),(0,-1),(1,-2),(1,-1),(2,-1)], np.int64)
N = 512; CELL = W / N

@njit
def astar(h, extra, sx, sz, gx, gz, d0, spread, g0, gmax, wg, wcross, turn1, turn2, maxturn, DIRS, cell, rad=1, steep=14.0):
    N = h.shape[0]; n = N * N * 16
    dist = np.full(n, 1e18); came = np.full(n, -1, np.int64); heap = [(0.0, 0.0, 0)]; heap.pop()
    for d in range(16):
        if d0 >= 0:
            dd = abs(d - d0); dd = min(dd, 16 - dd)
            if dd > spread: continue
        k = (sz * N + sx) * 16 + d; dist[k] = 0; heapq.heappush(heap, (np.hypot(gx - sx, gz - sz) * cell, 0.0, k))
    while heap:
        f, g, k = heapq.heappop(heap)
        if g > dist[k] + 1e-9: continue
        c, d = k // 16, k % 16; z, x = c // N, c % N
        if (x - gx) ** 2 + (z - gz) ** 2 <= rad * rad:
            out = []
            while k >= 0: out.append(k); k = came[k]
            return out
        for t in range(-maxturn, maxturn + 1):
            nd = (d + t) % 16; nx = x + DIRS[nd, 0]; nz = z + DIRS[nd, 1]
            if nx < 2 or nz < 2 or nx >= N - 2 or nz >= N - 2: continue
            L = np.hypot(DIRS[nd, 0], DIRS[nd, 1]) * cell; gr = abs(h[nz, nx] - h[z, x]) / L
            ux, uz = DIRS[nd, 0] * cell / L, DIRS[nd, 1] * cell / L
            cx = (h[nz, nx + 1] - h[nz, nx - 1]) / (2 * cell); cz = (h[nz + 1, nx] - h[nz - 1, nx]) / (2 * cell)
            cross = abs(-cx * uz + cz * ux)
            cst = 1 + wg * (gr / g0) ** 2 + wcross * cross * cross + extra[nz, nx]
            if gr > gmax: cst += steep * (gr - gmax) / gmax
            cst = L * cst + (0.0 if t == 0 else turn1 if abs(t) == 1 else turn2)
            nk = (nz * N + nx) * 16 + nd; ng = g + cst
            if ng < dist[nk]:
                dist[nk] = ng; came[nk] = k; heapq.heappush(heap, (ng + np.hypot(gx - nx, gz - nz) * cell, ng, nk))
    return [-1]

TYPES = {  # half width, smoothing sigma, profile stiffness, g0, gmax, wg, wcross, turn1, turn2, maxturn, bank max, grade limit
    'highway': dict(hw=12.5, sig=46, stiff=2.2e7, a=(0.035, 0.06, 1.2, 2.5, 26, 0, 1), bank=0.055, gm=0.07),
    'main':    dict(hw=8.6, sig=27, stiff=3.2e6, a=(0.05, 0.085, 1.2, 2.0, 9, 40, 1), bank=0.06, gm=0.095),
    'pass':    dict(hw=7.4, sig=17, stiff=9e5, a=(0.06, 0.082, 1.2, 1.6, 4, 9, 2), bank=0.05, gm=0.105, up=0.16),
    'dirt':    dict(hw=6.6, sig=15, stiff=1.6e5, a=(0.08, 0.14, 0.9, 1.4, 4, 14, 2), bank=0.03, gm=0.15),
    'street':  dict(hw=9.6, sig=0, stiff=0, a=None, bank=0),
    'circuit': dict(hw=8.8, sig=0, stiff=4e6, a=None, bank=0.05, gm=0.06),
    'runway':  dict(hw=17.0, sig=0, stiff=1e6, a=None, bank=0),
}

def cellof(p): return int((p[0] + W / 2) / CELL), int((p[1] + W / 2) / CELL)
def dirof(v):
    a = np.arctan2(v[1], v[0]); return int(np.argmin([abs(np.angle(np.exp(1j * (a - np.arctan2(d[1], d[0]))))) for d in DIRS]))

def gsmooth(p, sigma, closed=False):
    """Gaussian smoothing along an evenly spaced polyline; open ends stay pinned."""
    if sigma <= 0: return p
    step = np.linalg.norm(np.diff(p, axis=0), axis=1).mean(); s = sigma / step
    if closed: return np.stack([ndi.gaussian_filter1d(p[:, k], s, mode='wrap') for k in range(p.shape[1])], 1)
    n = min(len(p) - 1, int(4 * s) + 1)
    q = np.concatenate([2 * p[0] - p[n:0:-1], p, 2 * p[-1] - p[-2:-n - 2:-1]])
    return np.stack([ndi.gaussian_filter1d(q[:, k], s) for k in range(p.shape[1])], 1)[n:-n]

def resample(p, step, closed=False):
    if closed: p = np.concatenate([p, p[:1]])
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p[:, :2], axis=0), axis=1))])
    n = max(2, int(round(d[-1] / step))); t = np.linspace(0, d[-1], n + 1)
    q = np.stack([np.interp(t, d, p[:, k]) for k in range(p.shape[1])], 1)
    return q[:-1] if closed else q

def sample(h, x, z):
    M = h.shape[0]; return ndi.map_coordinates(h, [(np.asarray(z) + W / 2) / W * M - 0.5, (np.asarray(x) + W / 2) / W * M - 0.5], order=1, mode='nearest')

def limit_grade(t, w, gm, step, closed, pins, up=0.5):
    """Closest-ish profile whose slope never exceeds gm: midpoint of the two Lipschitz envelopes."""
    t = t.copy(); n = len(t)
    for i, y in pins: t[i] = y
    def env(v, sg):
        v = v * sg
        for _ in range(2 if closed else 1):
            for i in range(1 - closed, n): v[i] = min(v[i], v[i - 1] + gm * step)
            for i in range(n - 1 - (not closed), -1, -1): v[i] = min(v[i], v[(i + 1) % n] + gm * step)
        return v * sg
    lo, hi = env(t.copy(), 1), env(t.copy(), -1); r = (1 - up) * lo + up * hi
    for i, y in pins:   # pull toward pinned heights without breaking the limit
        d = np.abs(np.arange(n) - i); d = np.minimum(d, n - d) if closed else d
        r = np.clip(r, y - gm * step * d, y + gm * step * d)
    return r

def profile(t, w, stiff, pins, closed, step):
    """Least squares road height: stay near the target, resist curvature, honour pinned heights."""
    n = len(t); I = sparse.identity(n, format='csr')
    r = np.arange(n) if closed else np.arange(1, n - 1)
    D = sparse.csr_matrix((np.concatenate([np.ones(len(r)), -2 * np.ones(len(r)), np.ones(len(r))]), (np.tile(np.arange(len(r)), 3), np.concatenate([(r - 1) % n, r, (r + 1) % n]))), shape=(len(r), n)) / step ** 2
    ww = w.copy(); tt = t.copy()
    for i, y in pins: ww[i] = 1e6; tt[i] = y
    A = sparse.diags(ww) + stiff * (D.T @ D); return spsolve(A.tocsc(), ww * tt)

class Net:
    def __init__(s, h1024):
        s.H = h1024; s.h = ndi.zoom(ndi.gaussian_filter(h1024, 2.2), 0.5, order=1, grid_mode=True, mode='nearest')
        s.hm = ndi.zoom(ndi.gaussian_filter(h1024, 6.5), 0.5, order=1, grid_mode=True, mode='nearest'); s.X, s.Z = grid(N); s.roads = []; s.node = {}; s.near = np.zeros((N, N)); s.junc = []; s.hard = np.zeros((N, N)); s.block = np.zeros((N, N))
    def extra(s, ends, water=10.0):
        e = s.block.copy(); e += np.where(s.h < 2.0, water, 0) + np.where((s.h >= 2.0) & (s.h < 4), 0.8, 0)
        nr = s.near.copy()
        for p in ends: nr *= sm(35, 95, np.hypot(s.X - p[0], s.Z - p[1]))
        hard = s.hard.copy()
        for p in ends: hard = hard * sm(26, 48, np.hypot(s.X - p[0], s.Z - p[1]))
        return e + nr + hard
    def path(s, pts, typ, start_dir=None, spread=2, water=10.0, loose=9):
        a = TYPES[typ]['a']; e = s.extra([pts[0], pts[-1]], water); allp = [np.array(pts[0], float)]; d0 = dirof(start_dir) if start_dir is not None else -1
        cur = cellof(pts[0])
        for j, q in enumerate(pts[1:]):
            last = j == len(pts) - 2
            k = astar(s.hm if typ == 'pass' else s.h, e, *cur, *cellof(q), d0, spread, a[0], a[1], a[2], a[3], float(a[4]), float(a[5]), a[6], DIRS, CELL, 1 if last else loose, 60.0 if typ == 'pass' else 14.0)
            if k[0] < 0: raise RuntimeError(f'no path to {q}')
            k = k[::-1]; allp += [np.array(((c // 16 % N + 0.5) * CELL - W / 2, (c // 16 // N + 0.5) * CELL - W / 2)) for c in (k[1:-1] if last else k[1:])]
            d0 = k[-1] % 16; spread = 1; c = k[-1] // 16; cur = (c % N, c // N)
        allp.append(np.array(pts[-1], float)); return np.array(allp)
    def mark(s, p, r=34, cost=5.0):
        d = np.full((N, N), True)
        for x, z in p[::2, :2]: 
            i, j = cellof((x, z)); d[max(0, j - 1):j + 2, max(0, i - 1):i + 2] = False
        s.hard = np.maximum(s.hard, 90.0 * (ndi.distance_transform_edt(d) * CELL < 13))
        s.near = np.maximum(s.near, cost * np.clip(1 - ndi.distance_transform_edt(d) * CELL / r, 0, 1))
    def add(s, name, typ, p, closed=False, attach=(None, None), step=4.0, yfun=None, title=None, smooth=None, ymin=None):
        T = TYPES[typ]; sig = T['sig'] if smooth is None else smooth
        p = resample(np.asarray(p, float), 8.0, closed); p = gsmooth(p, sig, closed); p = resample(p, step, closed)
        t = sample(s.H, p[:, 0], p[:, 1]).astype(float); t = np.maximum(t, 2.6)
        w = np.ones(len(p)); pins = []
        if yfun is not None: t, w = yfun(p, t, w)
        if ymin is not None: t = np.maximum(t, ymin(p))
        jl = []
        for end, at in zip((0, len(p) - 1), attach):
            if at is None: continue
            r = next(q for q in s.roads if q['name'] == at[0]); i = at[1]; pins.append((end, r['p'][i, 2])); jl.append((end, r['name'], i))
        # crossing an existing road: meet it level, or pass well underneath when it is on a viaduct
        from scipy.spatial import cKDTree
        for e in s.roads:
            if e['type'] in ('street', 'runway'): continue
            d, j = cKDTree(e['p'][:, :2]).query(p); near = d < 5.0; ends = [q for q, *_ in jl if any(n == e['name'] for _, n, _ in jl)]
            for q in ends: near &= np.abs(np.arange(len(p)) - q) > 12
            lab, n_ = ndi.label(near)
            for c in range(1, n_ + 1):
                k = np.flatnonzero(lab == c); i = int(k[d[k].argmin()]); y = float(e['p'][j[i], 2])
                if t[i] < y - 6.5: k = np.arange(max(0, i - 6), min(len(p), i + 7)); t[k] = np.minimum(t[k], y - 6.0); print('   underpass', name, 'below', e['name'], round(y - t[i], 1))
                else: pins += [(q, float(e['p'][j[i], 2])) for q in (i - 1, i, i + 1) if 0 <= q < len(p)]; print('   level crossing', name, 'x', e['name'])
        if 'gm' in T:
            hard = [(i, t[i]) for i in np.flatnonzero(w > 200)[::6]] + pins
            up = T.get('up', 0.42)
            for k in range(3): t = limit_grade(profile(limit_grade(t, w, T['gm'] * 0.92, step, closed, hard, up), w, T['stiff'], hard, closed, step), w, T['gm'], step, closed, hard, up)
            y = profile(t, w, T['stiff'] * 0.02, hard, closed, step)
            # bridges over the river must clear the water: pin the crossing and solve again
            if ymin is not None:
                ym = ymin(p); lab, n_ = ndi.label(y < ym - 0.05)
                if n_:
                    for c in range(1, n_ + 1): k = np.flatnonzero(lab == c); hard = hard + [(int(q), float(ym[k].max()) + 0.4) for q in k]
                    t0_ = np.maximum(t, ym); w0_ = w.copy()
                    for k in range(3): t0_ = limit_grade(profile(limit_grade(t0_, w0_, T['gm'] * 1.15, step, closed, hard, up), w0_, T['stiff'] * .5, hard, closed, step), w0_, T['gm'] * 1.25, step, closed, hard, up)
                    y = profile(t0_, w0_, T['stiff'] * 0.02, hard, closed, step); print('   raised', name, 'over the river')
        else: y = t
        road = dict(name=name, type=typ, title=title or name, closed=closed, hw=T['hw'], p=np.column_stack([p, y]), attach=jl, bank=T['bank'])
        s.roads.append(road); s.mark(p); return road
    def nearest(s, name, pt):
        r = next(q for q in s.roads if q['name'] == name); d = np.hypot(r['p'][:, 0] - pt[0], r['p'][:, 1] - pt[1]); i = int(d.argmin())
        i = min(max(i, 6), len(r['p']) - 7) if not r['closed'] else i
        a, b = r['p'][(i - 1) % len(d)], r['p'][(i + 1) % len(d)]; tan = (b - a)[:2]; return (name, i), r['p'][i, :2].copy(), tan / np.linalg.norm(tan)
    def link(s, name, typ, a, via, b, **kw):
        """Road from road a (near a point) through waypoints to road b (near a point); leaves at roughly a right angle."""
        ends = []; dirs = []
        for (rn, pt), nxt in ((a, (via + [b[1] if b else None])[0]), (b, ([a[1]] + via)[-1])) if b else ((a, via[0]),):
            at, pos, tan = s.nearest(rn, pt); nrm = np.array([-tan[1], tan[0]]); v = np.array(nxt, float) - pos
            if nrm @ v < 0: nrm = -nrm
            ends.append((at, pos)); dirs.append(nrm)
        lead = lambda pos, n: [pos + n * 22]
        p0 = lead(ends[0][1], dirs[0])[0]
        if b:
            p1 = lead(ends[1][1], dirs[1])[0]; mid = s.path([p0] + via + [p1], typ, dirs[0])
            full = np.concatenate([[ends[0][1]], mid, [ends[1][1]]]); return s.add(name, typ, full, attach=(ends[0][0], ends[1][0]), **kw)
        mid = s.path([p0] + via, typ, dirs[0]); return s.add(name, typ, np.concatenate([[ends[0][1]], mid]), attach=(ends[0][0], None), **kw)

def build():
    H = np.load(f'{OUT}/h1024.npy'); net = Net(H); X, Z = net.X, net.Z
    LAKE = (760, -640)
    # keep-out areas
    net.block += 9 * (np.hypot((X - LAKE[0]) / 1.3, Z - LAKE[1]) < 262)
    net.block += 6 * ((np.abs(X + 1250) < 415) & (np.abs(Z - 1080) < 235))           # airfield
    net.block += 7 * (np.hypot((X + 690) / 480, (Z - 1560) / 255) < 1)                 # circuit
    net.block += 7 * ((np.abs(X - 330) < 500) & (np.abs(Z - 1650) < 235))              # city core

    # River Fenn: lake outlet to Lantern Bay
    a = (0.02, 0.05, 0.6, 0.4, 0.5, 2.0, 2); e = np.clip((net.h - 6) / 60, 0, 3) * 0.8 + 0.8 * (1 + fbm(X, Z, 170, 2, 5)) + net.block * 2 * (np.hypot(X - LAKE[0], Z - LAKE[1]) > 330)
    pts = [(690, -390), (520, 120), (700, 800), (985, 1420), (1010, 1800)]; riv = [np.array(pts[0], float)]; d0 = -1
    cur = cellof(pts[0])
    for q in pts[1:]:
        k = astar(net.h, e, *cur, *cellof(q), d0, 1, *a[:3], a[3], a[4], a[5], a[6], DIRS, CELL, 1 if q == pts[-1] else 10)[::-1]; d0 = k[-1] % 16; c = k[-1] // 16; cur = (c % N, c // N)
        riv += [np.array(((c // 16 % N + 0.5) * CELL - W / 2, (c // 16 // N + 0.5) * CELL - W / 2)) for c in k[1:]]
    riv = resample(gsmooth(resample(np.array(riv), 8), 15), 6)
    ty = sample(H, riv[:, 0], riv[:, 1]) - 1.6; s0 = np.linspace(0, 1, len(ty)); wl = np.minimum.accumulate(np.minimum(ty, 77.6)); wl = np.maximum(ndi.gaussian_filter1d(wl, 9, mode='nearest'), 0.0)
    wl = np.minimum.accumulate(wl); wl = np.where(s0 > 0.93, wl * np.clip((1 - s0) / 0.07, 0, 1), wl)
    river = np.column_stack([riv, wl, 6.5 + 3.5 * s0 + 1.2 * np.sin(np.arange(len(ty)) * 0.13)])
    np.save(f'{OUT}/river.npy', river); rk = river
    def river_clear(p):
        from scipy.spatial import cKDTree
        d, i = cKDTree(rk[:, :2]).query(p[:, :2]); return np.where(d < rk[i, 3] + 9, rk[i, 2] + 3.4, -99)
    net.block += 0.0
    rmask = np.zeros((N, N), bool)
    for x, z in riv[::1]: i, j = cellof((x, z)); rmask[j, i] = True
    net.block += 3.0 * np.clip(1 - ndi.distance_transform_edt(~rmask) * CELL / 28, 0, 1)

    # Coast highway, one closed loop through the city boulevard
    hw = [(930, 1560), (1165, 1350), (1690, 940), (2230, 560), (2130, 0), (1880, -500), (1900, -960), (1430, -1240), (640, -1800), (0, -2040), (-830, -1700),
          (-1230, -1430), (-1850, -1270), (-2170, -760), (-2120, -300), (-1930, 260), (-1755, 1230), (-1330, 1660), (-820, 1930), (-430, 1830), (-200, 1560)]
    p = net.path(hw, 'highway', (1, 0), 0); bx = np.arange(-190, 930, 10.0); blvd = np.column_stack([bx, np.full(len(bx), 1560.0)])
    p = np.concatenate([p, blvd]); p = resample(p, 8, True); q = gsmooth(p, 46, True)
    ci = sm(-225, -165, q[:, 0]) * sm(985, 912, q[:, 0]) * (np.abs(q[:, 1] - 1560) < 90); q[:, 1] = q[:, 1] * (1 - ci) + 1560 * ci
    inc = lambda x, z: (x > -230) & (x < 930) & (np.abs(z - 1560) < 60)
    def yh(p, t, w):
        m = inc(p[:, 0], p[:, 1]); return np.where(m, CITY_Y, np.maximum(t, 5.0)), np.where(m, 400.0, 1.0)
    net.add('coast', 'highway', q, True, yfun=yh, smooth=0, ymin=river_clear, title='Coast Highway')

    # Port Lantern grid. All streets lie at the city level, crossings are handled by the builder.
    flat = lambda p, t, w: (np.full(len(p), CITY_Y), w)
    for nm, z in (('Chandler St', 1450), ('Quay St', 1670), ('Harbour Walk', 1790)):
        net.add(nm, 'street', [(-60, z), (720, z)], yfun=flat, step=5)
    for i, x in enumerate((-60, 90, 210, 330, 450, 570, 720)):
        net.add(f'{["Rope","Tallow","Beacon","Lantern","Compass","Anchor","Ferry"][i]} Ave', 'street', [(x, 1450), (x, 1790)], yfun=flat, step=5)

    L = net.link
    L('Fenn Road', 'main', ('Chandler St', (330, 1450)), [(180, 900)], None, title='Fenn Road') if False else None
    p = net.path([(330, 1428), (190, 900), (-110, 330)], 'main', (0, -1), 0); p = np.concatenate([[(330, 1450)], p])
    net.add('Fenn Road', 'main', p, yfun=lambda p, t, w: (np.where(p[:, 1] > 1400, CITY_Y, t), np.where(p[:, 1] > 1400, 300.0, w)), ymin=river_clear)
    F = ('Fenn Road', (-110, 330))
    e = net.roads[-1]['p'][-1, :2]
    # Fennimore crossroads: Mesa Road runs on west, Wood Road runs on east
    p = net.path([tuple(e), (-820, 60), (-1480, -160)], 'main', (-1, -0.3), 2); at, pos, tan = net.nearest('coast', (-2150, -350)); n_ = np.array([tan[1], -tan[0]]); n_ = n_ if n_[0] > 0 else -n_
    p2 = net.path([tuple(p[-1]), tuple(pos + n_ * 22)], 'main', p[-1] - p[-3], 1)
    net.add('Mesa Road', 'main', np.concatenate([p, p2[1:], [pos]]), attach=(('Fenn Road', len(net.roads[-1]['p']) - 1), at), ymin=river_clear)
    L('Wood Road', 'main', ('Fenn Road', (-60, 420)), [(620, 210), (1230, 20)], ('coast', (2110, 60)), ymin=river_clear)
    L('Lake Road', 'main', ('Mesa Road', (-230, 250)), [(330, -330), (470, -900)], ('coast', (560, -1830)), ymin=river_clear) if False else None
    L('Orrin Pass', 'pass', ('Mesa Road', (-260, 250)), [(330, -420), (400, -860), (160, -1330)], ('coast', (240, -1960)), ymin=river_clear, title='Orrin Pass')
    L('Summit Road', 'pass', ('Orrin Pass', (170, -1240)), [(-95, -1345)], None, title='Summit Road')
    L('Pan Road', 'main', ('Mesa Road', (-420, 200)), [(-760, 760)], ('coast', (-1680, 1420)), title='Pan Road')
    L('Lakeshore Drive', 'main', ('Orrin Pass', (380, -830)), [(760, -960), (1130, -930)], ('coast', (1380, -1260)), title='Lakeshore Drive')
    L('Whisper Way', 'main', ('Wood Road', (1130, 40)), [(1230, 560)], ('coast', (1300, 1240)), title='Whisper Way', ymin=river_clear)
    L('Foothill Road', 'main', ('Mesa Road', (-800, 60)), [(-930, -680)], ('coast', (-1160, -1480)), title='Foothill Road')
    # dirt
    L('Fern Trail', 'dirt', ('Wood Road', (1620, 0)), [(1700, 380)], ('Whisper Way', (1250, 680)), title='Fern Trail')
    L('Owl Trail', 'dirt', ('Lakeshore Drive', (1170, -600)), [(1350, -720), (1560, -560)], ('Lakeshore Drive', (1790, -366)), title='Owl Trail')
    L('Shepherd Trail', 'dirt', ('Orrin Pass', (300, -480)), [(-120, -760), (-560, -720)], ('Foothill Road', (-930, -640)), title='Shepherd Trail')
    L('Ochre Trail', 'dirt', ('Mesa Road', (-1500, -170)), [(-1660, -640), (-1560, -1080)], ('coast', (-1560, -1420)), title='Ochre Trail')
    L('Coyote Trail', 'dirt', ('Mesa Road', (-975, -95)), [(-1230, 420)], ('Pan Road', (-1010, 1060)), title='Coyote Trail')
    L('Hedge Lane', 'dirt', ('Fenn Road', (150, 830)), [(-330, 690)], ('Pan Road', (-640, 640)), title='Hedge Lane')
    L('Miller Lane', 'dirt', ('Fenn Road', (210, 990)), [(620, 930)], ('Whisper Way', (1270, 780)), title='Miller Lane', ymin=river_clear)
    L('Copper Trail', 'dirt', ('coast', (-1990, 120)), [(-1700, 330), (-1400, 520)], ('Coyote Trail', (-1190, 520)), title='Copper Trail')

    # Longspan Bridge to Gull Key plus a ring road
    at, pos, tan = net.nearest('coast', (1215, 1310)); land = np.array((1722.0, 1786.0)); n_ = np.array([-tan[1], tan[0]]); n_ = n_ if n_ @ (land - pos) > 0 else -n_
    a0 = pos + n_ * 60; a1 = a0 + (land - a0) * 0.10; ln = [pos + n_ * t for t in np.arange(0, 60, 8)] + [a0 + (land - a0) * t for t in np.linspace(0, 1, 70)] + [land + (1, 0.55) * np.array([t, t]) for t in (14, 30, 50)]
    tot = np.linalg.norm(land - pos)
    def yb(p, t, w):
        d = np.hypot(p[:, 0] - pos[0], p[:, 1] - pos[1]) / tot; b = 9 + 17 * np.sin(np.clip(d, 0, 1) * np.pi) ** 0.8; o = sample(net.H, p[:, 0], p[:, 1]) < 5
        return np.where(o | (d < 1), np.maximum(t, b), np.maximum(t, 7)), np.where(o, 6.0, 1.0)
    net.add('Longspan Bridge', 'highway', np.array(ln), attach=(at, None), yfun=yb, smooth=26, title='Longspan Bridge')
    e = net.roads[-1]['p'][-1, :2]; c = np.array((1968, 1932)); th0 = np.arctan2(*(e - c)[::-1]); th = th0 + np.linspace(0, 2 * np.pi, 80)[:-1]
    ring = np.column_stack([c[0] + np.cos(th) * (205 + 14 * np.sin(3 * th)), c[1] + np.sin(th) * (178 + 10 * np.cos(2 * th))]); ring += (e - ring[0]) * np.exp(-np.minimum(np.arange(79), 79 - np.arange(79))[:, None] / 6.0)
    net.add('Gull Key Loop', 'main', ring, True, smooth=16, yfun=lambda p, t, w: (np.maximum(t, 5), w))
    # bridge road joins the ring: match heights by pinning the bridge's end
    rb = next(r for r in net.roads if r['name'] == 'Longspan Bridge'); rg = net.roads[-1]; i = int(np.hypot(*(rg['p'][:, :2] - rb['p'][-1, :2]).T).argmin())
    n = len(rb['p']); f = sm(n - 22, n - 1, np.arange(n)); rb['p'][:, 2] = rb['p'][:, 2] * (1 - f) + rg['p'][i, 2] * f; rb['attach'].append((n - 1, 'Gull Key Loop', i)); rb['p'][-1, :2] = rg['p'][i, :2]

    # Purpose-built circuit: Saltmarsh Ring
    cp = np.array([(-1120, 1640), (-1060, 1470), (-930, 1390), (-790, 1420), (-720, 1520), (-610, 1540), (-560, 1440), (-450, 1370), (-330, 1420), (-290, 1540), (-350, 1650), (-470, 1690), (-540, 1625), (-640, 1650), (-760, 1740), (-930, 1765), (-1060, 1745)], float)
    cp = (cp - (-700, 1570)) * (0.93, 0.86) + (-705, 1545)
    from scipy.interpolate import splprep, splev
    tck, _ = splprep(np.vstack([cp, cp[:1]]).T, s=0, per=1); net.add('Saltmarsh Ring', 'circuit', np.array(splev(np.linspace(0, 1, 500)[:-1], tck)).T, True, title='Saltmarsh Ring')
    # Airfield runway
    net.add('Runway 09', 'runway', [(-1840, 1085), (-1040, 1085)] if False else [(-1625, 1090), (-885, 1090)], yfun=lambda p, t, w: (np.full(len(p), 7.0), w), title='Pan Airfield')
    grow(net)
    return net

def grow(net):
    """The hill districts: three more streets behind the old grid, the avenues carried on up to them, and Fenn Road leaving from the top.
    Runs last, so that no other road on the island changes its course."""
    yf = lambda p, t, w: (city_y(p[:, 1]), w); R = net.roads; old = {q['name']: k for k, q in enumerate(R)}
    for q in [q for q in R if q['type'] == 'street' and q['name'].endswith('Ave')]:
        k = old[q['name']]; x = float(q['p'][0, 0]); net.add(q['name'], 'street', [(x, 1120), (x, 1790)], yfun=yf, step=5); R[k] = R.pop()
    R[old['Chandler St']]['p'][:, 2] = city_y(1450); at = old['Harbour Walk'] + 1
    for nm, z in (('Hilltop Row', 1120), ('Orchard St', 1230), ('Weaver St', 1340)): net.add(nm, 'street', [(-60, z), (720, z)], yfun=yf, step=5); R.insert(at, R.pop())
    f = next(q for q in R if q['name'] == 'Fenn Road'); p = f['p']; J = int(np.argmin(np.hypot(p[:, 0] - 234.6, p[:, 1] - 1003))); q = np.concatenate([[(210, z) for z in np.arange(1120, 1086, -4)], [(210.4, 1080.), (211.6, 1072.), (213.8, 1064.)], p[J:J + 30, :2]])
    d = resample(q, 4.0, False); d = gsmooth(d, 14, False); d[:4] = [(210, 1120 - 4 * i) for i in range(4)]; d = resample(d, 4.0, False); m = int(np.argmin(np.hypot(*(d - p[J + 12, :2]).T))); head = d[:m]; g = np.linspace(0, 1, m); y = city_y(head[:, 1]); s = sm(1096, 1000, head[:, 1])
    f['p'] = np.vstack([np.column_stack([head, y * (1 - s) + p[J + 12, 2] * s]), p[J + 12:]]); cut = J + 12 - m
    for r in R: r['attach'] = [(a, b, c - cut) if b == 'Fenn Road' else (a, b, c) for a, b, c in r['attach']]
    f['attach'] = []; print('   Fenn Road starts on the hill now,', cut, 'points shorter')

def finish(net):
    """Curvature and banking, then a compact JSON for the game."""
    out = []
    for r in net.roads:
        p = r['p']; n = len(p); c = r['closed']
        d = (np.roll(p, -1, 0) - np.roll(p, 1, 0)) if c else np.gradient(p, axis=0); a = np.unwrap(np.arctan2(d[:, 0], d[:, 1])); L = np.hypot(d[:, 0], d[:, 1])
        da = np.angle(np.exp(1j * (np.roll(a, -1) - np.roll(a, 1)))) if c else np.gradient(a) * 2
        k = da / np.maximum(L * (1 if c else 2), 1e-6)
        ks = ndi.gaussian_filter1d(k, 4, mode='wrap' if c else 'nearest'); bank = np.clip(ks * 9, -1, 1) * r['bank']
        if not c:
            e = np.minimum(np.arange(n), n - 1 - np.arange(n)); bank *= sm(1, 9, e)
        if r['name'] == 'coast': bank *= 1 - ((p[:, 0] > -260) & (p[:, 0] < 930) & (np.abs(p[:, 1] - 1560) < 60))
        r['bankv'] = bank; r['curv'] = k
        ln = np.linalg.norm(np.diff(p, axis=0), axis=1).sum()
        g = np.abs(np.gradient(p[:, 2])) / np.maximum(np.hypot(*np.gradient(p[:, :2], axis=0).T), 1e-6)
        print(f"{r['name']:<16}{r['type']:<8} {ln:7.0f} m  maxgrade {g.max()*100:5.1f}%  minR {1/max(np.abs(ks).max(),1e-6):7.1f}  y {p[:,2].min():6.1f}..{p[:,2].max():6.1f}")
    print('total km', sum(np.linalg.norm(np.diff(r['p'], axis=0), axis=1).sum() for r in net.roads) / 1000)

if __name__ == '__main__':
    import pickle, time
    t = time.time(); net = build(); finish(net)
    pickle.dump(net.roads, open(f'{OUT}/roads.pkl', 'wb')); print('time', time.time() - t)
    from terrain import shade; from PIL import Image, ImageDraw
    shade(net.H, 1400, f'{OUT}/roads.png'); im = Image.open(f'{OUT}/roads.png'); d = ImageDraw.Draw(im); f = lambda p: [((x + W / 2) / W * 1400, (z + W / 2) / W * 1400) for x, z in p]
    d.line(f(np.load(f'{OUT}/river.npy')[:, :2]), fill=(70, 150, 200), width=4)
    col = dict(highway=(255, 210, 0), main=(255, 255, 255), dirt=(150, 90, 40), street=(210, 210, 210), circuit=(230, 40, 60), runway=(120, 120, 130)); col['pass'] = (255, 140, 200)
    for r in net.roads: q = r['p'][:, :2]; q = np.vstack([q, q[:1]]) if r['closed'] else q; d.line(f(q), fill=col[r['type']], width=5 if r['type'] == 'highway' else 3)
    im.save(f'{OUT}/roads.png')
