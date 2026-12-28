"""Stage 3: carve river and roads into the 2048 heightmap (2.5 m texels), detect bridges, bake ambient occlusion."""
import numpy as np, pickle, time
from numba import njit, prange
from scipy import ndimage as ndi
from terrain import OUT, W, CITY_Y, grid, fbm, sm, city_y, city_slope, in_city
from roads import finish, TYPES
import summit
M = 2048; PX = W / M

@njit
def raster(p, hw, bank, bridge, abut, closed, inner, R, scut, sfill, NEAR, YIN, LO, HI, RD, IDX, rid, W, PX):
    """For one road: nearest distance and surface height inside, slope envelopes outside. abut: ground wanted under the ends of a bridge."""
    n = p.shape[0]; M = NEAR.shape[0]
    for i in range(n if closed else n - 1):
        j = (i + 1) % n; ax, az, ay = p[i]; bx, bz, by = p[j]; dx, dz = bx - ax, bz - az; L2 = dx * dx + dz * dz
        if L2 < 1e-9: continue
        L = np.sqrt(L2); lx, lz = dz / L, -dx / L; br = bridge[i] or bridge[j]
        x0 = max(0, int((min(ax, bx) - R + W / 2) / PX)); x1 = min(M - 1, int((max(ax, bx) + R + W / 2) / PX) + 1)
        z0 = max(0, int((min(az, bz) - R + W / 2) / PX)); z1 = min(M - 1, int((max(az, bz) + R + W / 2) / PX) + 1)
        for zi in range(z0, z1 + 1):
            z = (zi + 0.5) * PX - W / 2
            for xi in range(x0, x1 + 1):
                x = (xi + 0.5) * PX - W / 2
                t = ((x - ax) * dx + (z - az) * dz) / L2; t = min(1.0, max(0.0, t)); qx, qz = ax + dx * t, az + dz * t
                d = np.sqrt((x - qx) ** 2 + (z - qz) ** 2)
                if d > R: continue
                u = (x - qx) * lx + (z - qz) * lz; b = bank[i] * (1 - t) + bank[j] * t; y = ay * (1 - t) + by * t
                yb = y - max(-hw - 2.0, min(hw + 2.0, u)) * b
                if d - hw < RD[zi, xi]: RD[zi, xi] = d - hw; IDX[zi, xi] = rid
                if d < NEAR[zi, xi]:
                    NEAR[zi, xi] = d
                    if d <= hw + inner: YIN[zi, xi] = yb if not br else 1e6 + yb
                e = d - hw - inner
                if br: LO[zi, xi] = max(LO[zi, xi], min(abut[i], abut[j]) - max(e, 0.0) * sfill[zi, xi])
                if e > 0:
                    if br:
                        if e < 7: HI[zi, xi] = min(HI[zi, xi], yb - 1.7)
                    else: LO[zi, xi] = max(LO[zi, xi], yb - 0.25 - e * sfill[zi, xi]); HI[zi, xi] = min(HI[zi, xi], yb - 0.15 + e * scut[zi, xi])

@njit(parallel=True, fastmath=True)
def horizon_ao(h, step_m, PX, dirs, nst):
    M = h.shape[0]; o = np.empty((M, M), np.float32)
    for z in prange(M):
        for x in range(M):
            s = 0.0
            for k in range(dirs):
                a = 6.2831853 * k / dirs; dx, dz = np.cos(a), np.sin(a); m = 0.0; r = step_m
                for q in range(nst):
                    xx = int(x + dx * r / PX); zz = int(z + dz * r / PX)
                    if xx < 0 or zz < 0 or xx >= M or zz >= M: break
                    t = (h[zz, xx] - h[z, x]) / r
                    if t > m: m = t
                    r *= 1.55
                s += 1.0 - m / np.sqrt(1.0 + m * m)
            o[z, x] = s / dirs
    return o

def main():
    t0 = time.time(); H = np.load(f'{OUT}/h1024.npy'); X, Z = grid(M)
    h = ndi.zoom(H, 2, order=3, mode='nearest', grid_mode=True); mesa = ndi.zoom(np.load(f'{OUT}/mesa1024.npy'), 2, order=1, grid_mode=True, mode='nearest')
    pan = ndi.zoom(np.load(f'{OUT}/pan1024.npy'), 2, order=1, grid_mode=True, mode='nearest'); city = ndi.zoom(np.load(f'{OUT}/city1024.npy'), 2, order=1, grid_mode=True, mode='nearest')
    h = np.where((X > 118) & (X < 902) & (Z <= 1850) & (Z > 1700), CITY_Y, h); h = np.where((X > 118) & (X < 902) & (Z > 1850) & (Z < 2050), np.minimum(h, -7), h)
    # the hill districts: the ground follows the streets, and runs back into the old hillside around them
    cx = np.maximum(np.maximum(-140 - X, X - np.interp(Z, [1370, 1428], [778, 890])), 0); cz = np.maximum(1108 - Z, 0); out = np.hypot(cx, cz)
    grow = sm(165, 14, (out + fbm(X, Z, 200, 3, 87) * 36 * np.clip(out / 40, 0, 1)) * (1 + 4 * sm(1430, 1550, Z))) * sm(1560, 1535, Z)
    h = h * (1 - grow) + city_y(Z) * grow; city = np.maximum(city, grow)
    h = summit.spurs(h, X, Z)
    rough = sm(0.15, 0.7, np.hypot(*np.gradient(ndi.gaussian_filter(h, 3), PX))); calm = 1 - np.clip(pan + city, 0, 1)
    h += (fbm(X, Z, 46, 3, 201) * (0.55 + 2.6 * rough) + fbm(X, Z, 13, 2, 203) * (0.10 + 0.7 * rough)) * calm * (h > 0.6)

    # crags on the high massif: ridged detail that follows steepness
    hi = sm(95, 260, h) * (1 - mesa) * sm(0.25, 0.75, rough); cr = fbm(X, Z, 118, 5, 211, 0.55, True); h += hi * ((cr - 0.45) * 34 + fbm(X, Z, 30, 3, 213, 0.5, True) * 4 - 2); h = summit.crown(h, X, Z)
    # river channel
    R = np.load(f'{OUT}/river.npy'); yin = np.full((M, M), np.nan); lo = np.full((M, M), -1e9); hi = np.full((M, M), 1e9); rd = np.full((M, M), 1e9); idx = np.zeros((M, M), np.int16)
    from scipy.spatial import cKDTree
    zi, xi = np.nonzero((X > 300) & (X < 1500) & (Z > -520) & (Z < 1900)); d, i = cKDTree(R[:, :2]).query(np.column_stack([X[zi, xi], Z[zi, xi]]), distance_upper_bound=90, workers=4)
    ok = d < 90; zi, xi, d, i = zi[ok], xi[ok], d[ok], i[ok]; rw, wl = R[i, 3], R[i, 2]
    bed = wl - 0.3 - 1.9 * np.clip(1 - (d / rw) ** 2, 0, 1); lim = np.where(d < rw, bed, wl + 0.15 + (d - rw) * 0.30); low = np.where((d > rw) & (d < rw + 26), np.minimum(wl + 0.12 + (d - rw) * 0.05, wl + 0.6), -99)
    v = h[zi, xi]; v = np.where(d < rw, np.minimum(v, bed), np.minimum(v, lim)); h[zi, xi] = np.where((d > rw) & (wl > 0.3), np.maximum(v, low), v)
    rivd = np.full((M, M), 99.0); rivd[zi, xi] = d - rw

    roads = pickle.load(open(f'{OUT}/roads.pkl', 'rb')); summit.extend(roads, h, PX)
    # current widths, and hairpins opened up so the inside edge keeps a sensible radius
    for r in roads:
        r['hw'] = TYPES[r['type']]['hw']
        if r['type'] in ('street', 'runway'): continue
        p, c, need = r['p'], r['closed'], r['hw'] + (7.0 if r['type'] == 'highway' else 4.0); n0 = len(p); fixed = np.zeros(n0, bool)
        if not c: fixed[:4] = fixed[-4:] = True
        for it in range(60):
            q = np.vstack([p[-10:], p, p[:10]]) if c else p; d = np.gradient(q[:, :2], axis=0); a = np.unwrap(np.arctan2(d[:, 0], d[:, 1])); k = np.abs(ndi.gaussian_filter1d(np.gradient(a) / np.hypot(*d.T), 1.5)); k = k[10:-10] if c else k; k = np.where(fixed, 0, k)
            m = k > 1 / need
            if not m.any(): break
            w = np.clip(ndi.gaussian_filter1d(m.astype(float), 3, mode='wrap' if c else 'constant') * 2, 0, 1); w[fixed] = 0
            lap = (np.roll(p, 1, 0) + np.roll(p, -1, 0)) / 2 - p; lap[[0, -1]] *= c; p[:, :2] += lap[:, :2] * w[:, None] * .8; p[:, 2] += lap[:, 2] * w * .8
        if it: print('opened bends on', r['name'], 'after', it, 'passes')
    class N: pass
    n = N(); n.roads = roads
    import io, contextlib
    with contextlib.redirect_stdout(io.StringIO()): finish(n)
    for q in roads: # streets across the slope lean with it, so that every crossing is one plane
        if q['type'] == 'street': q['bankv'] = city_slope(q['p'][:, 1]) * np.sign(q['p'][-1, 0] - q['p'][0, 0])
    # one smooth surface for the whole network: level junctions, no crest that lifts a car
    from grade import solve
    solve(roads, rivd, W, PX, level=summit.level(roads)); h = summit.settle(h, X, Z, roads, PX)
    # Carve. A road always keeps the ground it stands on: only another road passing right underneath may take it away, and then
    # that stretch becomes a bridge. (Cuttings of a lower road used to dig the hill out from under a higher one.)
    from itertools import groupby
    scut = 0.62 + 1.1 * mesa + 0.35 * sm(90, 260, h); near = np.full((M, M), 1e9); base = h.copy(); sfill = np.full((M, M), 0.5); steep = summit.slopes(h, scut)
    at = lambda f, x, z, **k: ndi.map_coordinates(f, [(z + W / 2) / PX - 0.5, (x + W / 2) / PX - 0.5], order=1, **k)
    for turn in range(10):
        lo[:] = -1e9; hi[:] = 1e9; rd[:] = 1e9; idx[:] = 0; YF = np.full((M, M), 1e9); deck = np.full((M, M), 1e9)
        for k, r in enumerate(roads):
            p = r['p']; g = at(base, p[:, 0], p[:, 1]); nr = at(rivd, p[:, 0], p[:, 1], mode='nearest')
            gap = p[:, 2] - g; br = (gap > 5.5) | ((nr < 7) & (gap > 1.0)) | (g < -0.4); br = ndi.binary_closing(np.pad(br, 12), iterations=5)[12:-12]; br = ndi.binary_dilation(ndi.binary_opening(br, iterations=1), iterations=1) | r.get('over', False); ab = np.full(len(p), -1e9)
            if 'climb' in r: # on the way up the mountain only the ravines are bridged; the ground rises to meet both ends of the span
                c = r['climb'] - 3; br[c:] = ndi.binary_dilation(r['gully'], iterations=1)[c:]; k_ = ndi.distance_transform_edt(br); ab[c:] = np.where(br, p[:, 2] - 1.9 - np.maximum(k_ - 1, 0) * 4 * .8, -1e9)[c:]
            r['bridge'] = br; near[:] = 1e9; yin[:] = np.nan
            raster(p, r['hw'], r['bankv'], br, ab, r['closed'], 5.0 if r['type'] in ('highway', 'main') else 3.8, 95.0 if r['type'] in ('highway', 'main', 'pass') else 60.0, *(steep if r['name'] == 'Summit Road' else (scut, sfill)), near, yin, lo, hi, rd, idx, k, W, PX)
            s = ~np.isnan(yin); isb = s & (yin > 5e5); YF = np.where(s & ~isb, np.minimum(YF, yin - 0.2), YF); deck = np.where(isb, np.minimum(deck, yin - 1e6 - 1.8), deck)
        h = np.minimum(np.maximum(base, np.where(lo > hi, hi, lo)), np.minimum(hi, deck)); h = np.where(YF < 1e8, np.minimum(YF, deck), h)
        more = 0
        for r in roads:
            p, c = r['p'], r['closed']; d = (np.roll(p, -1, 0) - np.roll(p, 1, 0)) if c else np.gradient(p, axis=0); d = d[:, :2] / np.linalg.norm(d[:, :2], axis=1)[:, None]; bad = np.zeros(len(p), bool)
            for u in (-.8, -.4, 0, .4, .8): u = u * r['hw']; bad |= p[:, 2] - u * r['bankv'] - at(h, p[:, 0] + d[:, 1] * u, p[:, 1] - d[:, 0] * u) > 1.3
            bad &= ~r['bridge']
            if r['type'] in ('street', 'runway'): continue
            if 'climb' in r: bad[r['climb'] - 3:] &= ~ndi.binary_dilation(r['bridge'], iterations=3)[r['climb'] - 3:]
            if bad.any(): more += int(bad.sum()); q = ndi.binary_closing(np.pad(bad, 12), iterations=4)[12:-12]; r['over'] = r.get('over', np.zeros(len(p), bool)) | ndi.binary_dilation(q, iterations=2)
        print('carve pass', turn + 1, 'stations without ground:', more)
        if not more: break
        if turn == 9: # a metre or two short at the end of a span: carry the deck across
            for r in roads:
                if 'over' in r: r['bridge'] = r['bridge'] | r['over']
    for r in roads:
        if r['bridge'].any(): print(r['name'], 'bridge spans (m):', [len(list(b)) * 4 for a, b in groupby(r['bridge']) if a])
    blend = ndi.gaussian_filter(h, 0.7); edge = (rd > 4.0) & (rd < 40) & (np.abs(h - base) > 0.05); h = np.where(edge, blend, h)
    h = summit.faces(h, X, Z, rd, roads)
    core = in_city(X, Z, -2.0) | ((X > 118) & (X < 902) & (Z > 1700) & (Z <= 1850)); h = np.where(core & ((X > 118) | (Z < 1822)), city_y(Z) - np.where(Z > 1535, .12, .5), h)
    ao = horizon_ao(ndi.gaussian_filter(h, 1), 5.0, PX, 12, 9)
    np.save(f'{OUT}/h2048.npy', h.astype(np.float32)); np.save(f'{OUT}/rd.npy', rd.astype(np.float32)); np.save(f'{OUT}/ridx.npy', idx); np.save(f'{OUT}/ao.npy', ao); np.save(f'{OUT}/rivd.npy', rivd.astype(np.float32))
    np.save(f'{OUT}/mesa.npy', mesa.astype(np.float32)); np.save(f'{OUT}/pan.npy', pan.astype(np.float32)); np.save(f'{OUT}/city.npy', city.astype(np.float32))
    pickle.dump(roads, open(f'{OUT}/roads2.pkl', 'wb'))
    # sanity: terrain must sit below every road surface
    bad = 0; tot = 0
    for r in roads:
        p = r['p']; d = np.gradient(p[:, :2], axis=0); d /= np.linalg.norm(d, axis=1)[:, None]
        for u in (-r['hw'], -r['hw'] / 2, 0, r['hw'] / 2, r['hw']):
            x, z = p[:, 0] + d[:, 1] * u, p[:, 1] - d[:, 0] * u; g = ndi.map_coordinates(h, [(z + W / 2) / PX - 0.5, (x + W / 2) / PX - 0.5], order=1); y = p[:, 2] - u * r['bankv']; bad += (g > y - 0.02).sum(); tot += len(p)
    print('terrain above road samples:', bad, 'of', tot, '| ao', ao.min(), ao.max(), '| s', round(time.time() - t0, 1))
if __name__ == '__main__': main()
