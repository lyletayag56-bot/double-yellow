"""Synthesis, effects and mixing toolkit behind the Double Yellow soundtrack.

Everything is generated: no samples, no recordings. Signals are float64 arrays, mono (n,) or stereo (n, 2), at 44.1 kHz.
Heavy per-sample loops are compiled with numba. Compositions live in tracks_*.py, rendering and mastering in render.py.
"""
import numpy as np
import numba as nb
from scipy import signal
from scipy.ndimage import minimum_filter1d, uniform_filter1d

SR = 44100
TAU = 2 * np.pi
jit = nb.njit(fastmath=True, cache=True)


# ---- helpers ------------------------------------------------------------------------------------------------
def n_of(sec):
    return max(1, int(round(sec * SR)))


def db(x):
    return 10 ** (x / 20)


def hz(m):
    """MIDI note number to frequency."""
    return 440.0 * 2 ** ((np.asarray(m, dtype=float) - 69) / 12)


NAMES = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def nn(s):
    """'F#3' to a MIDI number (C4 = 60)."""
    if isinstance(s, (int, float, np.integer, np.floating)):
        return s
    p, i = NAMES[s[0]], 1
    while i < len(s) and s[i] in '#b':
        p += 1 if s[i] == '#' else -1
        i += 1
    return p + 12 * (int(s[i:]) + 1)


def stereo(x, pan=0.0):
    """Equal-power pan of a mono signal."""
    if x.ndim == 2:
        a = (pan + 1) * np.pi / 4
        return x * np.array([np.cos(a), np.sin(a)]) * np.sqrt(2)
    a = (pan + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)], 1) * np.sqrt(2) * 0.7071


def mono(x):
    return x if x.ndim == 1 else x.mean(1)


def fade(x, a=0.002, b=0.01):
    x = x.copy()
    i, j = min(len(x), n_of(a)), min(len(x), n_of(b))
    w, v = 0.5 - 0.5 * np.cos(np.pi * np.arange(i) / i), 0.5 + 0.5 * np.cos(np.pi * np.arange(j) / j)
    if x.ndim == 2:
        w, v = w[:, None], v[:, None]
    x[:i] *= w
    x[len(x) - j:] *= v
    return x


def add(dst, src, at, gain=1.0):
    """Mix src into dst starting at sample `at`, clipping to the ends."""
    at = int(round(at))
    a, b = max(0, at), min(len(dst), at + len(src))
    if b > a:
        s = src[a - at:b - at]
        if dst.ndim == 2 and s.ndim == 1:
            s = s[:, None]
        dst[a:b] += gain * s


# ---- oscillators --------------------------------------------------------------------------------------------
@jit
def _blep(t, dt):
    if t < dt:
        t /= dt
        return t + t - t * t - 1.0
    if t > 1.0 - dt:
        t = (t - 1.0) / dt
        return t * t + t + t + 1.0
    return 0.0


@jit
def _saw(f, ph, sr):
    y = np.empty(len(f))
    for i in range(len(f)):
        dt = f[i] / sr
        ph += dt
        ph -= np.floor(ph)
        y[i] = 2.0 * ph - 1.0 - _blep(ph, dt)
    return y


@jit
def _pulse(f, pw, ph, sr):
    y = np.empty(len(f))
    for i in range(len(f)):
        dt = f[i] / sr
        ph += dt
        ph -= np.floor(ph)
        q = ph - pw[i]
        q -= np.floor(q)
        y[i] = (1.0 if ph < pw[i] else -1.0) + _blep(ph, dt) - _blep(q, dt) - (2 * pw[i] - 1)
    return y


def _arr(v, n):
    return v if isinstance(v, np.ndarray) and v.ndim else np.full(n, float(v))


def halve(x):
    return signal.resample_poly(x, 1, 2, axis=0)


def saw(f, n, ph=0.0):
    f = _arr(f, n)
    return halve(_saw(np.repeat(f, 2), ph, SR * 2))[:n]


def pulse(f, n, pw=0.5, ph=0.0):
    return halve(_pulse(np.repeat(_arr(f, n), 2), np.repeat(_arr(pw, n), 2), ph, SR * 2))[:n]


def sine(f, n, ph=0.0):
    return np.sin(TAU * (np.cumsum(_arr(f, n)) / SR + ph))


def tri(f, n, ph=0.0):
    p = (np.cumsum(_arr(f, n)) / SR + ph) % 1.0
    return 4 * np.abs(p - 0.5) - 1


def noise(n, seed=0):
    return np.random.default_rng(seed).standard_normal(n)


def supersaw(f, n, voices=7, detune=0.18, mix=0.75, width=0.9, seed=0):
    """Stack of detuned saws spread across the stereo field. detune is the outer voice offset in semitones."""
    r = np.random.default_rng(seed)
    f = _arr(f, n)
    out = np.zeros((n, 2))
    for v in range(voices):
        u = 0 if voices == 1 else 2 * v / (voices - 1) - 1
        centre = abs(u) < 1e-9
        d = np.sign(u) * abs(u) ** 1.4 * detune
        x = saw(f * 2 ** (d / 12), n, r.random())
        out += stereo(x, u * width * (1 if v % 2 else -1)) * (1.0 if centre else mix)
    return out / np.sqrt(1 + (voices - 1) * mix * mix)


# ---- envelopes ----------------------------------------------------------------------------------------------
def adsr(n, gate, a=0.005, d=0.1, s=0.7, r=0.1, curve=4.0):
    """Exponential-ish ADSR. gate in seconds; the result has n samples."""
    t = np.arange(n) / SR
    k = lambda u: (1 - np.exp(-curve * np.clip(u, 0, 1))) / (1 - np.exp(-curve))
    up = k(t / max(a, 1e-4)) if a > 0 else np.ones(n)
    dec = 1 - (1 - s) * k((t - a) / max(d, 1e-4))
    e = np.where(t < a, up, dec)
    g = min(n - 1, int(gate * SR))
    e_rel = e[g] * (1 - k((t - gate) / max(r, 1e-4)))
    return np.where(t < gate, e, e_rel)


def expd(n, tau, att=0.0005):
    t = np.arange(n) / SR
    return np.exp(-t / tau) * np.minimum(1, t / att)


def line(pts, n):
    """Piecewise curve from [(sec, value), ...]."""
    t = np.arange(n) / SR
    return np.interp(t, [p[0] for p in pts], [p[1] for p in pts])


# ---- filters ------------------------------------------------------------------------------------------------
@jit
def _svf(x, fc, q, mode, sr):
    a = b = 0.0
    y = np.empty(len(x))
    for i in range(len(x)):
        g = np.tan(np.pi * min(max(fc[i], 10.0), sr * 0.47) / sr)
        k = 1.0 / q[i]
        a1 = 1.0 / (1.0 + g * (g + k))
        v3 = x[i] - b
        v1 = a1 * (a + g * v3)
        v2 = b + g * v1
        a = 2 * v1 - a
        b = 2 * v2 - b
        y[i] = v2 if mode == 0 else (v1 * k if mode == 1 else (x[i] - k * v1 - v2 if mode == 2 else x[i] - k * v1))
    return y


MODES = {'lp': 0, 'bp': 1, 'hp': 2, 'notch': 3}


def svf(x, fc, q=0.707, mode='lp'):
    """Two-pole filter whose cutoff and resonance may be arrays."""
    n = len(x)
    fc, q = _arr(fc, n), _arr(q, n)
    if x.ndim == 2:
        return np.stack([_svf(x[:, c], fc, q, MODES[mode], SR) for c in (0, 1)], 1)
    return _svf(x, fc, q, MODES[mode], SR)


@jit
def _ladder(x, fc, res, drive, sr):
    s1 = s2 = s3 = s4 = 0.0
    y = np.empty(len(x))
    for i in range(len(x)):
        g = np.tan(np.pi * min(max(fc[i], 15.0), sr * 0.45) / sr)
        G = g / (1 + g)
        k = 4.0 * res[i]
        S = G * G * G * s1 + G * G * s2 + G * s3 + s4
        S = S / (1 + g)
        u = (x[i] * drive - k * S) / (1 + k * G * G * G * G)
        u = np.tanh(u)
        v = (u - s1) * G
        y1 = v + s1
        s1 = y1 + v
        v = (y1 - s2) * G
        y2 = v + s2
        s2 = y2 + v
        v = (y2 - s3) * G
        y3 = v + s3
        s3 = y3 + v
        v = (y3 - s4) * G
        y4 = v + s4
        s4 = y4 + v
        y[i] = y4 * (1 + 0.5 * k)
    return y / drive ** 0.5


def ladder(x, fc, res=0.2, drive=1.0):
    """Four-pole low-pass with resonance (0..0.95) and a saturating input, run at twice the rate."""
    def one(c):
        n = len(c)
        up = signal.resample_poly(c, 2, 1)
        return halve(_ladder(up, np.repeat(_arr(fc, n), 2), np.repeat(_arr(res, n), 2), drive, SR * 2))[:n]
    return one(x) if x.ndim == 1 else np.stack([one(x[:, 0]), one(x[:, 1])], 1)


def _rbj(kind, f, q, g):
    w, A = TAU * min(f, SR * 0.49) / SR, 10 ** (g / 40)
    c, s = np.cos(w), np.sin(w)
    al = s / (2 * q)
    if kind == 'lp':
        b, a = [(1 - c) / 2, 1 - c, (1 - c) / 2], [1 + al, -2 * c, 1 - al]
    elif kind == 'hp':
        b, a = [(1 + c) / 2, -(1 + c), (1 + c) / 2], [1 + al, -2 * c, 1 - al]
    elif kind == 'bp':
        b, a = [al, 0, -al], [1 + al, -2 * c, 1 - al]
    elif kind == 'pk':
        b, a = [1 + al * A, -2 * c, 1 - al * A], [1 + al / A, -2 * c, 1 - al / A]
    else:
        k, r = (1 if kind == 'ls' else -1), 2 * np.sqrt(A) * al
        b = [A * ((A + 1) - k * (A - 1) * c + r), k * 2 * A * ((A - 1) - k * (A + 1) * c), A * ((A + 1) - k * (A - 1) * c - r)]
        a = [(A + 1) + k * (A - 1) * c + r, k * -2 * ((A - 1) + k * (A + 1) * c), (A + 1) + k * (A - 1) * c - r]
    return np.array(b + a) / a[0]


def eq(x, *bands):
    """Static EQ. Each band is (kind, freq, q, gain dB); kinds: lp hp bp pk ls hs."""
    sos = np.array([_rbj(b[0], b[1], b[2] if len(b) > 2 else 0.707, b[3] if len(b) > 3 else 0) for b in bands])
    return signal.sosfilt(sos, x, axis=0)


def hp(x, f, order=2):
    return signal.sosfilt(signal.butter(order, f, 'hp', fs=SR, output='sos'), x, axis=0)


def lp(x, f, order=2):
    return signal.sosfilt(signal.butter(order, min(f, SR * 0.49), 'lp', fs=SR, output='sos'), x, axis=0)


# ---- colour -------------------------------------------------------------------------------------------------
def drive(x, amount=2.0, bias=0.0, os=4):
    """Soft clipping at 4x rate. Output is scaled so quiet signals keep their level."""
    up = signal.resample_poly(x, os, 1, axis=0) if os > 1 else x
    y = (np.tanh(up * amount + bias) - np.tanh(bias)) / (amount * (1 - np.tanh(bias) ** 2))
    return (signal.resample_poly(y, 1, os, axis=0) if os > 1 else y)[:len(x)]


def tape(x, amount=0.6):
    """Bus warmth: highs saturate first, lows thicken, a touch of head bump."""
    e = eq(x, ('hs', 3500, 0.6, 3.5))
    y = drive(e, 0.35 + amount, 0.05, 2)
    return eq(y, ('hs', 3500, 0.6, -3.5), ('pk', 75, 0.8, 0.8 * amount))


def crush(x, bits=8, hold=4):
    y = np.repeat(x[::hold], hold, axis=0)[:len(x)]
    q = 2 ** (bits - 1)
    return np.round(y * q) / q


@jit
def _readmod(x, d):
    """Read x with a moving delay of d[i] samples, cubic interpolation."""
    n = len(x)
    y = np.zeros(n)
    for i in range(n):
        p = i - d[i]
        j = int(np.floor(p))
        f = p - j
        if j < 1 or j + 2 >= n:
            continue
        a, b, c, e = x[j - 1], x[j], x[j + 1], x[j + 2]
        y[i] = b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - e + f * (3 * (b - c) + e - a)))
    return y


def moddelay(x, d):
    return _readmod(x, d) if x.ndim == 1 else np.stack([_readmod(x[:, 0], d), _readmod(x[:, 1], d)], 1)


def chorus(x, rate=0.6, depth=2.2, base=9.0, mix=0.5, seed=0):
    """Two-voice stereo chorus; depth and base in ms."""
    if x.ndim == 1:
        x = np.stack([x, x], 1)
    n, t, y = len(x), np.arange(len(x)) / SR, np.zeros_like(x)
    for c in (0, 1):
        for k, (r, p) in enumerate(((rate, 0.0), (rate * 1.37, 0.31))):
            d = (base * (1 + 0.35 * k) + depth * np.sin(TAU * (r * t + p + 0.25 * c + seed * 0.17))) * SR / 1000
            y[:, c] += 0.6 * _readmod(x[:, c], d)
    return x * (1 - 0.45 * mix) + y * mix


def wobble(x, wow=0.0016, flutter=0.00025, seed=0):
    """Tape or turntable pitch drift. wow/flutter are fractions of speed."""
    n = len(x)
    r = np.random.default_rng(seed)
    t = np.arange(n) / SR
    w = wow * np.sin(TAU * 0.55 * t + r.random() * 6) + wow * 0.6 * np.sin(TAU * 0.23 * t + r.random() * 6) + flutter * np.sin(TAU * 6.3 * t) + flutter * 0.7 * np.sin(TAU * 9.7 * t + 1)
    d = np.cumsum(w)
    return moddelay(x, d - d.min() + 4)


# ---- space --------------------------------------------------------------------------------------------------
_IR = {}


def room_ir(rt=1.8, bright=0.5, pre=0.015, size=1.0, seed=1, early=0.35):
    """Stereo impulse response: scattered early taps, then a tail whose highs die faster than its lows."""
    key = (rt, bright, pre, size, seed, early)
    if key in _IR:
        return _IR[key]
    r = np.random.default_rng(seed)
    n, t = n_of(rt * 1.25 + pre), None
    t = np.arange(n) / SR
    out = np.zeros((n, 2))
    centres = [90, 180, 360, 720, 1440, 2880, 5760, 11500]
    for i, fc in enumerate(centres):
        k = rt * [0.95, 1.05, 1.08, 1.0, 0.9, 0.5 + 0.35 * bright, 0.28 + 0.4 * bright, 0.14 + 0.3 * bright][i]
        lv = [0.55, 0.8, 1, 1, 0.95, 0.6 + 0.4 * bright, 0.35 + 0.55 * bright, 0.12 + 0.55 * bright][i]
        nz = r.standard_normal((n, 2))
        sos = signal.butter(2, [fc / 1.41, min(fc * 1.41, 21000)], 'bp', fs=SR, output='sos')
        out += lv * signal.sosfilt(sos, nz, axis=0) * np.exp(-6.91 * t / k)[:, None]
    out *= (1 - np.exp(-t / (0.012 * size)))[:, None]
    p = n_of(pre)
    ir = np.zeros((n + p, 2))
    ir[p:] = out / np.sqrt((out ** 2).sum(0).mean())
    for _ in range(14):
        a, i = r.random(), int((0.004 + 0.05 * size * r.random() ** 1.3) * SR)
        ir[i, r.integers(2)] += early * (0.5 + 0.5 * r.random()) * np.exp(-i / SR / 0.03) * r.choice([-1, 1]) * (0.5 + a * 0.5)
    _IR[key] = ir
    return ir


def reverb(x, rt=1.8, bright=0.5, pre=0.015, size=1.0, seed=1, early=0.35, low=180, high=11000):
    """Wet signal only, same length as the input."""
    if x.ndim == 1:
        x = np.stack([x, x], 1)
    ir = room_ir(rt, bright, pre, size, seed, early)
    x = lp(hp(x, low), high, 1)
    return np.stack([signal.fftconvolve(x[:, c], ir[:, c])[:len(x)] for c in (0, 1)], 1)


@jit
def _pong(l, r, dl, dr, fb, a, b):
    n = len(l)
    yl, yr = np.zeros(n), np.zeros(n)
    s1 = s2 = h1 = h2 = 0.0
    for i in range(n):
        xl = yr[i - dr] if i >= dr else 0.0
        xr = yl[i - dl] if i >= dl else 0.0
        s1 += a * (xl - s1)
        s2 += a * (xr - s2)
        h1 += b * (s1 - h1)
        h2 += b * (s2 - h2)
        yl[i] = l[i] + fb * (s1 - h1)
        yr[i] = r[i] + fb * (s2 - h2)
    return yl, yr


def pingpong(x, time, fb=0.45, high=4500, low=250, spread=1.0):
    """Echo that bounces between the sides. Wet only; time in seconds."""
    if x.ndim == 1:
        x = np.stack([x, x], 1)
    m, d = x.mean(1), n_of(time)
    a, b = 1 - np.exp(-TAU * high / SR), 1 - np.exp(-TAU * low / SR)
    pad = np.concatenate([np.zeros(d), m])[:len(m)]
    l, r = _pong(pad, np.zeros(len(m)), d, d, fb, a, b)
    y = np.stack([l, r], 1)
    if spread < 1:
        c = y.mean(1, keepdims=True)
        y = c + (y - c) * spread
    return y


# ---- dynamics -----------------------------------------------------------------------------------------------
@jit
def _follow(x, a, r):
    y = np.empty(len(x))
    e = 0.0
    for i in range(len(x)):
        v = x[i]
        e += (a if v > e else r) * (v - e)
        y[i] = e
    return y


def compress(x, thr=-18, ratio=3, att=0.01, rel=0.12, knee=6, makeup=0.0, key=None, mix=1.0):
    """Feed-forward compressor, stereo linked. key: other signal to listen to."""
    k = x if key is None else key
    lev = np.sqrt((k ** 2).mean(1)) if k.ndim == 2 else np.abs(k)
    env = _follow(lev, 1 - np.exp(-1 / (att * SR)), 1 - np.exp(-1 / (rel * SR)))
    d = 20 * np.log10(env + 1e-9) - thr
    over = np.where(d < -knee / 2, 0, np.where(d > knee / 2, d, (d + knee / 2) ** 2 / (2 * knee)))
    g = db(-over * (1 - 1 / ratio) + makeup)
    g = g[:, None] if x.ndim == 2 else g
    return x * (g * mix + (1 - mix))


def duck(n, times, depth=0.8, hold=0.02, rel=0.16, att=0.004):
    """Volume curve that dips at each time (seconds): the pump of a side-chained bus."""
    g = np.ones(n)
    a, h, m = n_of(att), n_of(hold), n_of(rel * 3)
    shape = np.concatenate([np.linspace(1, 1 - depth, a), np.full(h, 1 - depth), 1 - depth * np.exp(-np.arange(m) / (rel * SR)) * np.linspace(1, 0, m) ** 0.35])
    for t in times:
        i = int(t * SR) - a
        lo, hi = max(0, i), min(n, i + len(shape))
        if hi > lo:
            g[lo:hi] = np.minimum(g[lo:hi], shape[lo - i:hi - i])
    return g


def widen(x, amount=1.0, mono_below=130):
    """Scale the side signal; keep the bottom end in the middle."""
    m, s = x.mean(1), (x[:, 0] - x[:, 1]) / 2
    if mono_below:
        s = hp(s, mono_below)
    s = s * amount
    return np.stack([m + s, m - s], 1)


# ---- loudness and mastering ---------------------------------------------------------------------------------
_K = np.array([[1.53084116, -2.65097999, 1.16907559, 1.0, -1.66364666, 0.71259556], [1.0, -2.0, 1.0, 1.0, -1.98916967, 0.98919985]])


def kweight(x):
    return signal.sosfilt(_K, x, axis=0)


def blocks(x, win=0.4, hop=0.1):
    y = kweight(x if x.ndim == 2 else np.stack([x, x], 1) * 0.7071)
    p = (y ** 2).sum(1)
    c = np.concatenate([[0], np.cumsum(p)])
    w, h = n_of(win), n_of(hop)
    i = np.arange(0, max(1, len(p) - w), h)
    return -0.691 + 10 * np.log10((c[i + w] - c[i]) / w + 1e-12)


def lufs(x):
    """Integrated loudness, ITU-R BS.1770 gating."""
    b = blocks(x)
    b = b[b > -70]
    if not len(b):
        return -120.0
    e = 10 ** (b / 10)
    b2 = b[b > 10 * np.log10(e.mean()) - 10]
    return float(10 * np.log10((10 ** (b2 / 10)).mean()))


def fit(x, target):
    """Scale a stem so its own gated loudness hits the target. Mixing by numbers starts here."""
    return x * db(target - lufs(x))


def octaves(x):
    """Energy per octave band in dB, 31.5 Hz to 16 kHz."""
    f, p = signal.welch(mono(x), SR, nperseg=16384)
    c = 31.25 * 2.0 ** np.arange(10)
    return c, np.array([10 * np.log10(p[(f >= q / 2 ** .5) & (f < q * 2 ** .5)].sum() * (f[1] - f[0]) + 1e-14) for q in c])


# Long-term balance of well-made records: level lows, then about 2 dB less per octave, falling faster above 8 kHz.
TARGET = np.array([-9.0, -0.5, 0.0, -2.2, -4.4, -6.4, -8.4, -10.8, -14.5, -22.0])


def balance(x, tilt=0.0):
    """Octave bands of a mix relative to the target curve, normalised in the middle."""
    _, o = octaves(x)
    d = o - (TARGET + tilt * (np.arange(10) - 4.5))
    return d - d[1:9].mean()


def match(x, strength=0.6, limit=4.0, tilt=0.0):
    """Gentle linear-phase EQ towards the target balance."""
    c, _ = octaves(x)
    g = np.clip(-balance(x, tilt) * strength, -limit, limit)
    g[0], g[-1] = min(g[0], 1), np.clip(g[-1], -3, 2.5)
    f = np.concatenate([[0], c, [SR / 2]])
    v = np.concatenate([[g[0]], g, [g[-1]]])
    grid = np.linspace(0, SR / 2, 2049)
    curve = np.interp(np.log2(grid + 12), np.log2(f + 12), v)
    h = signal.firwin2(4097, grid, db(curve), fs=SR)
    y = signal.fftconvolve(x, h[:, None] if x.ndim == 2 else h, axes=0)
    return y[2048:2048 + len(x)]


def true_peak(x):
    return float(np.abs(signal.resample_poly(x, 4, 1, axis=0)).max())


def limiter(x, ceiling=-1.5, look=0.004, rel=0.09):
    """Look-ahead limiter working on a 4x oversampled peak estimate."""
    c = db(ceiling)
    up = np.abs(signal.resample_poly(x, 4, 1, axis=0)).max(1)
    pk = up[:len(x) * 4].reshape(-1, 4).max(1)
    need = np.minimum(1.0, c / (pk + 1e-9))
    w = n_of(look) | 1
    g = minimum_filter1d(need, 2 * w + 1)
    inv = _follow(1 - g, 1.0, 1 - np.exp(-1 / (rel * SR)))
    g = np.minimum(uniform_filter1d(1 - inv, w), 1.0)
    return x * g[:, None]


# LAME scales its input down by about half a decibel at these bit rates, so the masters aim that much higher.
LOUD, PEAK = -13.55, -1.65


def master(x, target=-14.0, ceiling=-1.6, glue=2.0, warmth=0.35, strength=0.6, tilt=0.0, width=1.0, low_cut=28):
    """Tonal balance, glue compression, tape, loudness, limiting. Returns the finished stereo mix."""
    x = hp(x, low_cut)
    x = widen(x, width)
    x = x * db(-18 - lufs(x))
    x = match(x, strength, tilt=tilt)
    if glue:
        lo, hi = lp(x, 160, 2), None
        hi = x - lo
        lo = compress(lo, -24, 2.2, 0.02, 0.16, makeup=0)
        x = lo + hi
        x = compress(x, -21, glue, 0.025, 0.18, knee=8)
    if warmth:
        x = tape(x * db(-18 - lufs(x)) * 1.6, warmth) / 1.6
    for _ in range(4):
        x0 = x * db(target - lufs(x))
        y = limiter(x0, ceiling)
        x = x0 * db(target - lufs(y))
        if abs(target - lufs(y)) < 0.08:
            break
    return limiter(x, ceiling)
