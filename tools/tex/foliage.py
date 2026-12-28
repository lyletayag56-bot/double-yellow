"""Leaf, needle, grass and bark atlas: 4x4 cells of 512 px, drawn at 3x and reduced. Colours are linear-ish albedo in sRGB."""
import os as _root_; _root_.chdir(_root_.path.join(_root_.path.dirname(_root_.path.abspath(__file__)), '..', '..'))  # paths below are from the project folder
import numpy as np, math, random
from PIL import Image, ImageDraw, ImageFilter
C = 512; S = 3; B = C * S; DEST = 'assets/tex/foliage.webp'
def cell(): im = Image.new('RGBA', (B, B), (0, 0, 0, 0)); return im, ImageDraw.Draw(im)
def tint(c, k, j=0): return tuple(int(max(0, min(255, v * k + random.uniform(-j, j)))) for v in c) + (255,)
def leaf(d, x, y, a, L, w, col, kind='oval', fold=.82):
    """One leaf: two shaded halves plus a midrib."""
    ca, sa = math.cos(a), math.sin(a); P = lambda u, v: (x + (u * ca - v * sa), y + (u * sa + v * ca)); n = 12
    def half(s):
        pts = [P(0, 0)]
        for i in range(1, n):
            t = i / n
            if kind == 'oval': r = math.sin(math.pi * t ** .8) * w
            elif kind == 'lobe': r = math.sin(math.pi * t ** .75) * w * (1 + .34 * math.sin(t * 19))
            elif kind == 'maple': r = math.sin(math.pi * t ** .62) * w * (1 + .55 * math.cos(t * 13 + .6)) * (1.15 - .35 * t)
            else: r = math.sin(math.pi * t) * w * .9
            pts.append(P(t * L, s * max(.4, r)))
        return pts + [P(L, 0)]
    k = random.uniform(.88, 1.1); d.polygon(half(1), fill=tint(col, k)); d.polygon(half(-1), fill=tint(col, k * fold)); d.line([P(0, 0), P(L * .92, 0)], fill=tint(col, k * 1.22), width=max(1, int(w * .09)))
def cluster(cols, n, L, w, kind, twigs=9, R=.44, stem=(70, 52, 34), droop=0):
    im, d = cell(); c = B / 2; ends = []
    for i in range(twigs):
        a = i / twigs * 6.283 + random.uniform(-.25, .25); x, y = c, c; r = B * R * random.uniform(.6, 1)
        for k in range(9): x += math.cos(a) * r / 9; y += math.sin(a) * r / 9 + droop * k; a += random.uniform(-.16, .16); ends.append((x, y, a, (k + 1) / 9)); d.line([(x - math.cos(a) * r / 9, y - math.sin(a) * r / 9), (x, y)], fill=stem + (255,), width=int(S * (3.4 - k * .3)))
    for layer in range(3):
        sh = (.52, .78, 1.0)[layer]
        for _ in range(n // 3):
            x, y, a, t = random.choice(ends); x += random.gauss(0, B * .035); y += random.gauss(0, B * .035)
            if math.hypot(x - c, y - c) > B * .46: continue
            col = random.choice(cols); leaf(d, x, y, a + random.uniform(-1.2, 1.2), L * S * random.uniform(.7, 1.2), w * S * random.uniform(.8, 1.15), tint(col, sh)[:3], kind)
    return im
def spruce():
    """A flat bough: side twigs with clear gaps so the silhouette stays ragged when small."""
    im, d = cell(); cols = [(50, 76, 44), (60, 90, 50), (42, 66, 40), (74, 102, 56)]
    def twig(x, y, a, L, sh, w):
        n = int(L / (S * 1.7)); bend = random.uniform(-.25, .25)
        for i in range(n):
            t = i / n; q = a + bend * t; x += math.cos(q) * L / n; y += math.sin(q) * L / n
            for s_ in (1, -1):
                b = q + s_ * random.uniform(.5, .95); l = S * random.uniform(8, 12.5) * (1 - .45 * t); d.line([(x, y), (x + math.cos(b) * l, y + math.sin(b) * l)], fill=tint(random.choice(cols), sh * random.uniform(.75, 1.2)), width=S)
    x0, y0 = B * .5, B * .99; H = B * .95; d.line([(x0, y0), (x0, y0 - H)], fill=(78, 58, 40, 255), width=S * 3); twig(x0, y0 - H * .55, -math.pi / 2, H * .45, 1.0, 1)
    m = 15
    for i in range(m):
        t = (i + .3) / m; y = y0 - H * t * .96; L = B * (.44 * (1 - t) ** .75 + .035) * random.uniform(.82, 1.12)
        for s_ in (1, -1):
            a = -math.pi / 2 + s_ * random.uniform(.78, 1.05); ex, ey = x0, y; k = 6; d.line([(x0, y), (x0 + math.cos(a) * L, y + math.sin(a) * L)], fill=(74, 54, 38, 255), width=S * 2); twig(x0, y, a, L, random.uniform(.75, 1.05), 1)
            for j in range(1, k):
                u = j / k
                for z in (1, -1): twig(x0 + math.cos(a) * L * u, y + math.sin(a) * L * u, a + z * random.uniform(.55, .85), L * .30 * (1.15 - u), random.uniform(.65, 1.0), 1)
    return im
def pine():
    im, d = cell(); c = B / 2; cols = [(70, 96, 48), (84, 112, 58), (56, 80, 42), (98, 120, 62)]; tips = []
    for i in range(9):
        a = random.uniform(0, 6.283); r = B * random.uniform(.05, .27); x, y = c + math.cos(a) * r, c + math.sin(a) * r; d.line([(c, c), (x, y)], fill=(86, 62, 42, 255), width=S * 3); tips.append((x, y, a))
    for sh in (.55, .8, 1.05):
        for x, y, a in tips:
            for _ in range(150): b = a + random.gauss(0, .95); l = B * random.uniform(.10, .19); q = random.uniform(-.2, .2); mx, my = x + math.cos(b) * l * .5, y + math.sin(b) * l * .5; d.line([(x + random.gauss(0, 6), y + random.gauss(0, 6)), (mx, my), (mx + math.cos(b + q) * l * .5, my + math.sin(b + q) * l * .5)], fill=tint(random.choice(cols), sh * random.uniform(.8, 1.15)), width=S)
    return im
def palm():
    im, d = cell(); cols = [(98, 124, 52), (82, 108, 44), (120, 140, 66)]; n = 74
    for i in range(n):
        t = i / n; y = B * (.985 - .95 * t); x = B * .5
        for s in (1, -1): a = -math.pi / 2 + s * (1.15 - .72 * t); L = B * .47 * math.sin(math.pi * (t * .86 + .12)) ** .7; e = (x + math.cos(a) * L, y + math.sin(a) * L + L * .10); m = ((x + e[0]) / 2, (y + e[1]) / 2 - L * .05); w = S * 4.4; col = random.choice(cols); d.polygon([(x, y - w), m, e, (m[0], m[1] + w * 1.7), (x, y + w)], fill=tint(col, random.uniform(.8, 1.12))); d.line([(x, y), m, e], fill=tint(col, 1.25), width=S)
    d.line([(B * .5, B), (B * .5, B * .04)], fill=(150, 140, 84, 255), width=S * 5); return im
def grass(cols, n, hmin, hmax, w, bend, head=None, flowers=None):
    im, d = cell()
    for layer in range(3):
        sh = (.55, .80, 1.05)[layer]
        for _ in range(n // 3):
            x = B * random.uniform(.06, .94); H = B * random.uniform(hmin, hmax); b = random.gauss(0, bend); W = w * S * random.uniform(.7, 1.2); L, R, k = [], [], 10; col = random.choice(cols)
            for i in range(k + 1): t = i / k; px = x + b * B * t * t; py = B - H * t; q = W * (1 - t) ** .7 + .5; L.append((px - q, py)); R.append((px + q, py))
            for i in range(k): d.polygon([L[i], R[i], R[i + 1], L[i + 1]], fill=tint(col, sh * (.55 + .6 * i / k)))
            if head:
                hx, hy = L[-1]; a = math.atan2(-(H * .1), b * B * .2)
                for q in range(9):
                    for s in (1, -1): u = q * S * 5.2; leaf(d, hx + math.cos(a) * u, hy + math.sin(a) * u, a + s * .5, S * 11, S * 2.9, tint(head, sh * random.uniform(.85, 1.15))[:3], 'x')
                    d.line([(hx + math.cos(a) * q * S * 5.2, hy + math.sin(a) * q * S * 5.2), (hx + math.cos(a) * q * S * 5.2 + math.cos(a - .3) * S * 26, hy + math.sin(a) * q * S * 5.2 - S * 20)], fill=tint(head, sh * 1.1), width=S // 2 + 1)
            if flowers and random.random() < .30 and layer:
                hx, hy = L[-1]; f = random.choice(flowers)
                for q in range(8): leaf(d, hx, hy, q / 8 * 6.283, S * 13, S * 5, tint(f, random.uniform(.85, 1.1))[:3])
                d.ellipse([hx - S * 4, hy - S * 4, hx + S * 4, hy + S * 4], fill=(228, 178, 40, 255))
    return im
def bark(kind):
    from ground import pnoise; import ground
    N = 1024; a = np.arange(N) / N; w = pnoise(N, 3, 4, 7 + kind)
    if kind == 0: r = np.abs(np.sin((a[None, :] * 11 + w * 1.6 + .30 * pnoise(N, 8, 4, 9)) * np.pi)) ** .6; cr = np.clip(pnoise(N, 14, 4, 5, .5, True) * .5 + .5, 0, 1); v = r * .7 + cr * .3; c = np.array([92, 74, 58]) * (.30 + .95 * v)[..., None] * (1 + .25 * pnoise(N, 5, 5, 3))[..., None]
    else: l = np.clip(pnoise(N, 5, 5, 21) * .5 + .5, 0, 1); st = (np.abs(np.sin((a[:, None] * 23 + w * 1.1) * np.pi)) ** 14) * (pnoise(N, 7, 3, 31) > .02); c = np.array([214, 208, 196]) * (.80 + .22 * l)[..., None] * (1 - .82 * st)[..., None]; k = pnoise(N, 4, 4, 41) > .42; c[k] *= .25
    return Image.fromarray(np.dstack([np.clip(c, 0, 255), np.full((N, N), 255)]).astype(np.uint8)).resize((B, B))
def finish(im):
    """Reduce, then bleed colour outward so mipmaps do not pick up dark halos."""
    a = np.asarray(im, float) / 255; p = a[..., :3] * a[..., 3:]; r = lambda q: q.reshape(C, S, C, S, -1).mean((1, 3)); al = r(a[..., 3:]); col = r(p) / np.maximum(al, 1e-4); m = al[..., 0] > .15; col[~m] = 0; w = m.astype(float)[..., None]; acc = col * w; tot = w.copy()
    from scipy import ndimage as ndi
    out = col.copy(); 
    for s in (2, 5, 12, 40): bw = ndi.gaussian_filter(w[..., 0], s); bc = np.stack([ndi.gaussian_filter(acc[..., k], s) for k in range(3)], 2) / np.maximum(bw, 1e-5)[..., None]; miss = (~m) & (bw > 1e-3); out[miss] = bc[miss]; m = m | miss
    return np.dstack([out, al[..., 0]])
if __name__ == '__main__':
    import sys; sys.path.insert(0, 'tools/tex'); random.seed(5)
    G = [(84, 112, 44), (98, 126, 52), (70, 98, 40), (112, 134, 60)]
    cells = [spruce(), pine(), cluster([(88, 112, 46), (104, 126, 54), (74, 98, 40), (120, 136, 64)], 900, 24, 8, 'lobe', 13), cluster([(104, 128, 52), (120, 142, 60), (88, 112, 46), (134, 150, 70)], 820, 25, 10, 'maple', 13),
             cluster([(122, 142, 60), (138, 156, 72), (104, 126, 52), (150, 160, 84)], 900, 16, 7, 'oval', 15, .46, (96, 80, 66), 5), palm(), cluster([(66, 94, 42), (80, 108, 50), (54, 80, 36)], 1300, 14, 5, 'oval', 16), cluster([(94, 108, 66), (108, 120, 76), (80, 94, 56)], 1300, 11, 3, 'oval', 16, .44, (90, 70, 52)),
             cluster([(238, 190, 206), (246, 212, 222), (226, 164, 186), (250, 226, 232)], 1200, 11, 6, 'oval', 15, .46, (74, 54, 48)), cluster([(82, 108, 44), (94, 120, 52), (68, 92, 38), (110, 128, 60)], 1050, 17, 6.5, 'oval', 15, .46), grass(G, 210, .30, .74, 4.0, .16), grass([(118, 128, 56), (134, 138, 68), (98, 116, 48), (152, 146, 84)], 170, .45, .95, 3.0, .24),
             grass([(170, 140, 66), (184, 152, 76), (156, 128, 58)], 96, .60, .80, 2.8, .07, head=(206, 168, 84)), grass(G, 120, .30, .80, 3.4, .16, flowers=[(236, 232, 226), (232, 196, 60), (150, 110, 200), (214, 70, 60)]), bark(0), bark(1)]
    A = np.zeros((C * 4, C * 4, 4)); 
    for i, im in enumerate(cells): A[i // 4 * C:(i // 4 + 1) * C, i % 4 * C:(i % 4 + 1) * C] = finish(im)
    Image.fromarray((np.clip(A, 0, 1) * 255 + .5).astype(np.uint8)).save(DEST, quality=88, method=5, exact=True)
    bg = Image.new('RGBA', (C * 4, C * 4), (92, 104, 120, 255)); bg.alpha_composite(Image.open(DEST).convert('RGBA')); bg.convert('RGB').resize((1000, 1000)).save('.cache/fol.jpg')
