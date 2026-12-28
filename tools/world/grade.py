"""Road heights, solved for the whole island at once so nothing on a road can throw a car into the air.
Every road keeps close to its planned height, but (1) wherever two roads share ground their surfaces lie in one plane,
and (2) no lane may curve over a crest or through a dip tighter than its type allows.
level: {road name: (which of its stations lie flat, how high)}, for a road that runs out onto a square."""
import numpy as np
from scipy import sparse
from scipy.sparse.linalg import splu
from scipy.spatial import cKDTree
from terrain import city_y, in_city
KMAX = {'highway': .00062, 'main': .00095, 'pass': .0013, 'dirt': .0022, 'circuit': .0007}  # 1/m; a car leaves the ground when speed^2 * curvature passes 9.81
SHOULDER = 2.2

def solve(roads, rivd, W, PX, iters=60, log=print, level={}):
    free = [r for r in roads if r['type'] in KMAX]; off = {}; n = 0
    for r in free: off[r['name']] = n; n += len(r['p'])
    N = 2 * n; y0 = np.concatenate([r['p'][:, 2] for r in free]); b0 = np.concatenate([r['bankv'] for r in free]); P = np.concatenate([r['p'][:, :2] for r in free])
    inside = in_city(P[:, 0], P[:, 1], 4.0); y0 = np.where(inside, city_y(P[:, 1]), y0); b0 = np.where(inside, 0, b0)
    R, C, V, T, Q = [], [], [], [], []; m = 0
    def row(cs, vs, t, w): nonlocal m; R.extend([m] * len(cs)); C.extend(cs); V.extend(vs); T.append(t); Q.append(w); m += 1
    for i in range(n): row([i], [1], y0[i], 3e6 if inside[i] else 1.0)
    for i in range(n): row([n + i], [8.0], b0[i] * 8.0, 3e6 if inside[i] else 3.0)
    # curvature along both edges and the middle of every road, using the true length of each lane
    kr, kl = [], []
    for r in free:
        p = r['p']; k = len(p); o = off[r['name']]; c = r['closed']; idx = range(k) if c else range(1, k - 1); d = (np.roll(p, -1, 0) - np.roll(p, 1, 0)) if c else np.gradient(p, axis=0); d = d[:, :2] / np.linalg.norm(d[:, :2], axis=1)[:, None]; L = np.column_stack([d[:, 1], -d[:, 0]])
        for u in (-r['hw'], 0.0, r['hw']):
            e = p[:, :2] + L * u
            for i in idx:
                a, b = (i - 1) % k, (i + 1) % k; h1, h2 = np.dot(e[i] - e[a], d[i]), np.dot(e[b] - e[i], d[i])
                if min(h1, h2) < 1.7: continue  # inside edge of a hairpin: the middle line governs
                s = 2 / (h1 + h2); A, B = s / h1, s / h2
                kr.append(m); kl.append(KMAX[r['type']]); row([o + a, o + i, o + b, n + o + a, n + o + i, n + o + b], [A, -A - B, B, -u * A, u * (A + B), -u * B], 0, 6e3)
    for r in free:  # hairpins lie nearly flat, or their inside edge would be a wall
        p = r['p']; k = len(p); o = off[r['name']]; c = r['closed']; d = (np.roll(p, -1, 0) - np.roll(p, 1, 0)) if c else np.gradient(p, axis=0); a = np.unwrap(np.arctan2(d[:, 0], d[:, 1])); q = np.concatenate([a[-6:] - (a[-1] - a[0]), a, a[:6] + (a[-1] - a[0])]) if c else np.pad(a, 6, mode='edge'); from scipy import ndimage as ndi; kk = np.abs(ndi.gaussian_filter1d(np.gradient(q), 1.2))[6:-6] / 4; kk = ndi.maximum_filter1d(kk, 5); f = kk * r['hw']
        for i in np.flatnonzero(f > .22):
            b, e = (i - 1) % k, (i + 1) % k
            if not c and (i == 0 or i == k - 1): continue
            L_ = np.hypot(*(p[e, :2] - p[b, :2])); kr.append(m); kl.append(max(.022, .115 * (1 - min(.97, f[i])))); row([o + b, o + e], [-1 / L_, 1 / L_], 0, 5.0)
    kr, kl = np.array(kr), np.array(kl); base = np.array(Q)[kr]; nj = 0; over = []
    for q in roads:  # shared ground
        fixed = q['type'] not in KMAX; B = q['p']; k = len(B); seg = np.arange(k if q['closed'] else k - 1); nx = (seg + 1) % k; tree = cKDTree(B[:, :2])
        for r in free:
            if r is q: continue
            p = r['p']; d = np.gradient(p[:, :2], axis=0); d /= np.linalg.norm(d, axis=1)[:, None]; o = off[r['name']]
            near = np.flatnonzero(tree.query(p[:, :2])[0] < q['hw'] + r['hw'] + 6)
            for i in near:
                for f in (-1, -.5, 0, .5, 1):
                    u = f * (r['hw'] + .8); pt = np.array([p[i, 0] + d[i, 1] * u, p[i, 1] - d[i, 0] * u]); j0 = tree.query(pt)[1]; best = None
                    for s in {(j0 - 1) % k, j0}:
                        if s >= len(seg): continue
                        a, b = B[s, :2], B[nx[s], :2]; e = b - a; L2 = e @ e; t = min(1, max(0, (pt - a) @ e / L2)); g = pt - a - e * t; D = np.hypot(*g)
                        if best is None or D < best[0]: best = (D, s, nx[s], t, (g[0] * e[1] - g[1] * e[0]) / np.sqrt(L2))
                    if best is None or best[0] > q['hw'] + SHOULDER + .5: continue
                    _, s, e, t, v = best; yb = B[s, 2] * (1 - t) + B[e, 2] * t
                    if abs(yb - p[i, 2]) > 3.5:
                        if f == 0 and not fixed: over.append((o + i, off[q['name']] + s, 1 if p[i, 2] > yb else -1))
                        continue
                    nj += 1
                    if fixed: row([o + i, n + o + i], [1, -u], yb - v * (q['bankv'][s] * (1 - t) + q['bankv'][e] * t), 4e5)
                    else: g = off[q['name']]; row([o + i, n + o + i, g + s, g + e, n + g + s, n + g + e], [1, -u, -(1 - t), -t, v * (1 - t), v * t], 0, 4e5)
    for r in free:
        flat, y_ = level.get(r['name'], ([], 0))
        for i in np.flatnonzero(flat) + off[r['name']]: row([i], [1.0], y_, 4e5); row([n + i], [1.0], 0, 4e5)
    # water below: never sink toward the river or the sea
    nr = rivd[np.clip(((P[:, 1] + W / 2) / PX).astype(int), 0, rivd.shape[0] - 1), np.clip(((P[:, 0] + W / 2) / PX).astype(int), 0, rivd.shape[1] - 1)]; floor = np.where(nr < 14, y0 - .25, np.minimum(y0, 2.6)); fl = m; 
    for i in range(n): row([i], [1], floor[i], 0.0)
    ov = m
    for a, b, s in over: row([a, b], [s, -s], 5.6, 0.0)
    A = sparse.csr_matrix((V, (R, C)), shape=(m, N)); T = np.array(T); w = np.array(Q, float); x = np.concatenate([y0, b0]); w0 = w.copy(); AT = A.T.tocsr()
    for it in range(iters):
        x = splu((AT @ sparse.diags(w) @ A + sparse.identity(N) * 1e-9).tocsc()).solve(AT @ (w * T)); k = np.abs(A[kr] @ x) / kl; g = np.clip(k * 1.08, .5, 6) ** 1.5
        w[kr] = np.clip(w[kr] * g, base, base * 5e9); y = x[:n]; w[fl:fl + n] = np.where(y < floor - .02, np.minimum(np.maximum(w[fl:fl + n], 5) * 3, 2e3), w[fl:fl + n])
        if over: gap = A[ov:] @ x; w[ov:] = np.where(gap < 5.6, np.maximum(w[ov:], 5) * 2, w[ov:]); w[ov:] = np.minimum(w[ov:], 1e4)
        bad = np.array([], int)
        if k.max() < 1.03: break
    top = np.argsort(-k)[:400]; own = np.array(C)[[0]]; seen = {}
    for t_ in top:
        c = A[kr[t_]].indices.min(); nm = next(q['name'] for q in reversed(free) if off[q['name']] <= c); seen.setdefault((nm, (c - off[nm]) // 12), round(float(k[t_]), 2))
    log('   tightest', list(seen.items())[:14])
    y, b = x[:n], x[n:]; jr = np.array([i for i in range(kr[-1] + 1, fl)]); mis = np.abs(A[jr] @ x - T[jr])
    log(f'road heights: {it + 1} passes, {nj} shared points, worst mismatch {mis.max()*100:.1f} cm, curvature {k.max():.2f} of limit (99.9%: {np.quantile(k, .999):.2f}), moved mean {np.abs(y - y0).mean():.2f} m, max {np.abs(y - y0).max():.1f} m')
    for r in free:
        o = off[r['name']]; k_ = len(r['p']); dy = y[o:o + k_] - r['p'][:, 2]; g = np.abs(np.gradient(y[o:o + k_])) / 4; log(f"   {r['name']:<16} moved {np.abs(dy).max():5.1f} m  steepest {g.max()*100:4.1f}%  bank {np.abs(b[o:o+k_]).max():.3f}"); r['p'][:, 2] = y[o:o + k_]; r['bankv'] = b[o:o + k_].copy()
