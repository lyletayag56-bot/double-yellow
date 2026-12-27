"""Drums, keys, strings, basses and leads used by the soundtrack, plus the small sequencer that places them."""
import numpy as np
from synth import *  # noqa: F401,F403
from synth import _arr, jit  # noqa: F401

_CACHE = {}


def cached(fn):
    """Remember rendered hits: the same note with the same settings is only synthesised once."""
    def wrap(*a, **k):
        key = (fn.__name__, a, tuple(sorted(k.items())))
        if key not in _CACHE:
            _CACHE[key] = fn(*a, **k)
        return _CACHE[key]
    return wrap


# ---- drums --------------------------------------------------------------------------------------------------
@cached
def kick(end=49, start=210, t1=0.014, t2=0.055, hold=0.05, tau=0.11, dur=0.42, click=0.5, drv=2.0, seed=0):
    n = n_of(dur)
    t = np.arange(n) / SR
    f = end + (start - end) * (0.78 * np.exp(-t / t1) + 0.22 * np.exp(-t / t2))
    env = np.where(t < hold, 1, np.exp(-(t - hold) / tau)) * np.minimum(1, t / 0.0008)
    x = np.sin(TAU * np.cumsum(f) / SR) * env
    x = drive(x, drv, 0.06)
    c = hp(noise(n, seed), 2200) * np.exp(-t / 0.0022) * 0.5 + np.sin(TAU * 1700 * t) * np.exp(-t / 0.003) * 0.7
    return fade(x / np.abs(x).max() + click * c, 0.0003, 0.03)


@cached
def clap(seed=0, tone=1500, tail=0.11, dur=0.4, spread=0.011):
    n = n_of(dur)
    t = np.arange(n) / SR
    out = np.zeros((n, 2))
    r = np.random.default_rng(seed)
    for c in (0, 1):
        nz = noise(n, seed * 7 + c + 1)
        e = np.zeros(n)
        for k in range(4):
            t0 = k * spread + r.random() * 0.0025
            e += np.where(t >= t0, np.exp(-(t - t0) / (0.0045 if k < 3 else tail)), 0) * (0.75 + 0.08 * k)
        x = svf(nz, tone, 0.9, 'bp') * 1.6 + 0.4 * svf(nz, tone * 2.6, 0.8, 'bp')
        out[:, c] = hp(x, 500) * e
    return fade(drive(out * 1.3, 1.2), 0.0002, 0.05) / 1.6


def _metal(n, seed, f0=1.0):
    r = np.random.default_rng(seed)
    x = np.zeros(n)
    for f in (205.3, 304.4, 369.6, 522.7, 540.0, 800.0):
        x += pulse(f * 1.98 * f0 * (1 + 0.004 * r.standard_normal()), n, 0.5, r.random())
    return x / 6


@cached
def hat(tau=0.028, dur=0.12, tone=8600, body=0.55, seed=0):
    n = n_of(dur)
    t = np.arange(n) / SR
    x = body * 1.6 * svf(_metal(n, seed), tone, 1.2, 'bp') + (1 - body) * 0.5 * hp(noise(n, seed + 3), 6500)
    e = np.exp(-t / tau) * np.minimum(1, t / 0.0006)
    return fade(hp(x, 5500, 3) * e, 0.0002, 0.01)


@cached
def cymbal(tau=0.9, dur=2.4, low=320, seed=0, noise_mix=0.5, ping=0.0):
    """Crash or ride: a cloud of unrelated partials over sizzling noise."""
    n = n_of(dur)
    t = np.arange(n) / SR
    r = np.random.default_rng(seed)
    out = np.zeros((n, 2))
    fs = low * (14000 / low) ** (r.random(70) ** 0.8)
    for f in fs:
        d = tau * (900 / (f + 500)) ** 0.35 * (0.6 + 0.8 * r.random())
        out += stereo(np.sin(TAU * f * t + 6 * r.random()) * np.exp(-t / d), r.random() * 1.6 - 0.8) * (0.4 + r.random()) * (f / 3000) ** 0.25
    nz = np.stack([hp(noise(n, seed + 5), 3800), hp(noise(n, seed + 6), 3800)], 1) * (np.exp(-t / (tau * 0.7)) * 1.4)[:, None]
    x = out / 9 * (1 - noise_mix) + nz * noise_mix * 0.5
    if ping:
        x += ping * (np.sin(TAU * 3150 * t) * np.exp(-t / 0.09) + 0.6 * np.sin(TAU * 4870 * t) * np.exp(-t / 0.06))[:, None] * 0.4
    return fade(x * np.minimum(1, t / 0.0008)[:, None], 0.0002, 0.25)


@cached
def snare(f=186, tone=0.55, wires=0.9, tau=0.11, dur=0.4, snap=0.6, bright=7800, seed=0, bend=0.55):
    n = n_of(dur)
    t = np.arange(n) / SR
    ph = TAU * np.cumsum(f * (1 + bend * np.exp(-t / 0.009))) / SR
    x = tone * (np.sin(ph) * np.exp(-t / 0.075) + 0.6 * np.sin(ph * 1.78 + 1) * np.exp(-t / 0.05) + 0.25 * np.sin(ph * 2.73) * np.exp(-t / 0.03))
    w = svf(noise(n, seed + 1), 1900, 0.6, 'hp')
    w = lp(w, bright) * (0.7 * np.exp(-t / tau) + 0.3 * np.exp(-t / (tau * 0.35)))
    s = hp(noise(n, seed + 2), 3000) * np.exp(-t / 0.0035)
    y = drive((x + 0.55 * wires * w + snap * 0.6 * s) * 1.2, 1.5)
    return fade(y * np.minimum(1, t / 0.0004), 0.0001, 0.04)


@cached
def shaker(tau=0.035, dur=0.11, tone=6800, seed=0):
    n = n_of(dur)
    t = np.arange(n) / SR
    e = np.minimum(1, t / 0.012) * np.exp(-np.maximum(0, t - 0.012) / tau)
    return fade(svf(noise(n, seed), tone, 1.0, 'bp') * e, 0.001, 0.02)


@cached
def tamb(dur=0.22, seed=0):
    n = n_of(dur)
    t = np.arange(n) / SR
    r = np.random.default_rng(seed)
    x = sum(np.sin(TAU * f * t + 6 * r.random()) * np.exp(-t / (0.03 + 0.04 * r.random())) for f in 5200 + 6500 * r.random(16)) / 9
    return fade(x + 0.35 * hp(noise(n, seed), 7000) * np.exp(-t / 0.03), 0.0008, 0.03)


@cached
def rim(f=1720, dur=0.09, seed=0):
    n = n_of(dur)
    t = np.arange(n) / SR
    return fade(np.sin(TAU * f * t) * np.exp(-t / 0.009) + 0.6 * np.sin(TAU * f * 0.37 * t) * np.exp(-t / 0.016) + 0.25 * hp(noise(n, seed), 2500) * np.exp(-t / 0.002), 0.0002, 0.02)


@cached
def conga(f=210, slap=0.2, dur=0.4, seed=0):
    n = n_of(dur)
    t = np.arange(n) / SR
    ph = TAU * np.cumsum(f * (1 + 0.22 * np.exp(-t / 0.018))) / SR
    return fade(np.sin(ph) * np.exp(-t / 0.095) + 0.3 * np.sin(ph * 1.51) * np.exp(-t / 0.04) + slap * svf(noise(n, seed), 1900, 1.2, 'bp') * np.exp(-t / 0.012), 0.0004, 0.05)


@cached
def tom(f=110, dur=0.6, tau=0.17, seed=0):
    n = n_of(dur)
    t = np.arange(n) / SR
    ph = TAU * np.cumsum(f * (1 + 0.55 * np.exp(-t / 0.03))) / SR
    return fade(drive(np.sin(ph) * np.exp(-t / tau) + 0.12 * lp(noise(n, seed), 3500) * np.exp(-t / 0.03), 1.6), 0.0004, 0.08)


@cached
def brush(dur=0.24, tone=3600, seed=0, tap=0.5):
    """Wire brush: a soft tap and a sweep that swells and dies."""
    n = n_of(dur)
    t = np.arange(n) / SR
    x = svf(noise(n, seed), tone, 0.6, 'bp') * np.minimum(1, t / 0.02) * np.exp(-t / (dur * 0.3))
    return fade(x * 0.9 + tap * (svf(noise(n, seed + 1), 1500, 0.8, 'bp') * np.exp(-t / 0.02) + 0.5 * np.sin(TAU * 196 * t) * np.exp(-t / 0.035)), 0.001, 0.05)


def riser(dur, lo=400, hi=9000, seed=0, tone=0.0):
    n = n_of(dur)
    u = np.arange(n) / n
    x = np.stack([noise(n, seed), noise(n, seed + 1)], 1)
    x = svf(x, lo * (hi / lo) ** u, 1.6, 'bp') * (u ** 1.8)[:, None]
    if tone:
        x += tone * stereo(saw(180 * 2 ** (u * 2.0), n) * u ** 2.2 * 0.25)
    return fade(x, 0.05, 0.004)


def sweep_down(dur=1.6, hi=7000, lo=250, seed=0):
    n = n_of(dur)
    u = np.arange(n) / n
    x = np.stack([noise(n, seed), noise(n, seed + 1)], 1)
    return fade(svf(x, hi * (lo / hi) ** u, 0.9, 'lp') * ((1 - u) ** 2.4)[:, None] * 0.8, 0.002, 0.1)


@cached
def boom(f=43, dur=2.2, tau=0.6):
    n = n_of(dur)
    t = np.arange(n) / SR
    return fade(drive(np.sin(TAU * np.cumsum(f * (1 + 1.4 * np.exp(-t / 0.05))) / SR) * np.exp(-t / tau), 1.4), 0.001, 0.4)


# ---- keys and mallets ---------------------------------------------------------------------------------------
@cached
def epiano(note, dur, vel=0.8, bell=0.5, bark=0.6, rel=0.16, tone=1.0):
    """Tine electric piano: a tine and a tone bar, bent by a pickup that barks when you dig in."""
    f = float(hz(note))
    n = n_of(dur + rel * 3)
    t = np.arange(n) / SR
    ph = TAU * f * t
    ln = 1.9 * (261.6 / f) ** 0.45
    a = np.exp(-t / ln) * 0.7 + 0.3 * np.exp(-t / (ln * 0.25))
    x = np.sin(ph + (0.25 + 0.95 * vel * bark) * np.exp(-t / (0.7 * ln)) * np.sin(ph + 0.3)) * a
    x += 0.35 * np.sin(2 * ph + 0.4) * np.exp(-t / (ln * 0.4)) * vel
    x += bell * vel * 0.30 * np.sin(ph * 1.0 + 0.9 * np.exp(-t / 0.11) * np.sin(ph * 14.02 if f < 700 else ph * 7.01)) * np.exp(-t / 0.32)
    x = (np.tanh(x * (0.7 + 0.9 * vel * bark) + 0.22) - np.tanh(0.22))
    x = lp(x, min(9000, (1700 + 3800 * vel) * tone + f), 1)
    e = np.where(t < dur, 1, np.exp(-(t - dur) / rel)) * np.minimum(1, t / 0.0022)
    return fade(x * e * (0.35 + 0.65 * vel), 0.0005, 0.03)


@cached
def piano(note, dur, vel=0.8, bright=1.0, rel=0.12, seed=0):
    """Bright studio piano, partial by partial, with slightly stretched tuning and two strings a hair apart."""
    f = float(hz(note))
    n = n_of(dur + rel * 4)
    t = np.arange(n) / SR
    r = np.random.default_rng(int(note) * 13 + seed)
    B, x = 0.00035 * (f / 261) ** 1.1, np.zeros((n, 2))
    for k in range(1, 26):
        fk = f * k * np.sqrt(1 + B * k * k)
        if fk > 13500:
            break
        a = abs(np.sin(np.pi * k * 0.118)) / k ** (1.05 + 0.5 * (1 - bright * (0.55 + 0.45 * vel))) * np.exp(-max(0, fk - 2800) / (5200 * bright))
        d = 2.6 * (261 / f) ** 0.5 / (1 + 0.42 * k)
        e = 0.72 * np.exp(-t / d) + 0.28 * np.exp(-t / (d * 3.2))
        p = r.random(4) * 6.28
        x[:, 0] += a * e * (np.sin(TAU * fk * 0.99965 * t + p[0]) + 0.6 * np.sin(TAU * fk * 1.0005 * t + p[1]))
        x[:, 1] += a * e * (np.sin(TAU * fk * 1.00035 * t + p[2]) + 0.6 * np.sin(TAU * fk * 0.9995 * t + p[3]))
    x += (svf(noise(n, seed + 9), 1100 + f, 0.8, 'bp') * np.exp(-t / 0.012) * 0.5)[:, None]
    e = np.where(t < dur, 1, np.exp(-(t - dur) / rel)) * np.minimum(1, t / 0.0012)
    return fade(x * (e * (0.3 + 0.7 * vel))[:, None] * 0.6, 0.0003, 0.03)


@cached
def vibes(note, dur, vel=0.8, trem=5.2, decay=1.6, hard=0.5):
    f = float(hz(note))
    n = n_of(min(dur + 0.6, 4.5))
    t = np.arange(n) / SR
    x = np.sin(TAU * f * t) * np.exp(-t / decay) + 0.22 * hard * np.sin(TAU * f * 3.98 * t) * np.exp(-t / (decay * 0.22)) + 0.07 * hard * np.sin(TAU * f * 9.9 * t) * np.exp(-t / 0.05)
    x *= 1 - 0.28 * (0.5 - 0.5 * np.cos(TAU * trem * t))
    e = np.where(t < dur, 1, np.exp(-(t - dur) / 0.18)) * np.minimum(1, t / 0.0015)
    return fade(x * e * vel, 0.0005, 0.05)


@cached
def kalimba(note, dur=1.2, vel=0.8, seed=0):
    f = float(hz(note))
    n = n_of(dur)
    t = np.arange(n) / SR
    x = np.sin(TAU * f * t) * np.exp(-t / 0.42) + 0.16 * np.sin(TAU * f * 5.4 * t) * np.exp(-t / 0.06) + 0.1 * np.sin(TAU * f * 2 * t) * np.exp(-t / 0.2)
    x += 0.25 * svf(noise(n, seed + int(note)), 900, 1.0, 'bp') * np.exp(-t / 0.008)
    return fade(x * vel, 0.0006, 0.08)


# ---- strings ------------------------------------------------------------------------------------------------
@jit
def _ks(exc, period, damp, bright, n):
    N = int(period)
    fr = period - N
    if fr < 0.1:
        N -= 1
        fr += 1.0
    c = (1.0 - fr) / (1.0 + fr)
    buf = np.zeros(N)
    y = np.zeros(n)
    lpz = apx = apy = 0.0
    j = 0
    for i in range(n):
        v = buf[j]
        lpz = v * (1 - bright) + lpz * bright
        w = lpz * damp
        ap = c * w + apx - c * apy
        apx, apy = w, ap
        s = ap + (exc[i] if i < len(exc) else 0.0)
        buf[j] = s
        y[i] = s
        j += 1
        if j >= N:
            j = 0
    return y


@cached
def string(note, dur, vel=0.8, sustain=3.0, bright=0.35, pick=0.13, mute=0.0, rel=0.06, seed=0, soft=0.0):
    """Plucked string (extended Karplus-Strong). sustain: seconds to fall 60 dB. mute: palm on the bridge."""
    f = float(hz(note))
    n = n_of(dur + rel * 4)
    per = SR / f - 0.5 - bright / (1 - bright) * 0.5
    r = np.random.default_rng(seed * 101 + int(note * 4))
    m = int(SR / f)
    ex = r.standard_normal(m)
    ex = lp(np.concatenate([ex, np.zeros(200)]), (1800 + 7500 * vel) * (1 - 0.75 * soft), 1)
    d = max(1, int(m * pick))
    ex[d:] -= 0.92 * ex[:-d].copy()
    sus = sustain * (1 - mute) + 0.16 * mute
    y = _ks(ex, per, 10 ** (-3 * SR / f / (sus * SR)), min(0.93, bright + 0.35 * mute), n)
    t = np.arange(n) / SR
    y = hp(y, f * 0.6, 1) * np.where(t < dur, 1, np.exp(-(t - dur) / rel))
    return fade(y / (np.abs(y).max() + 1e-9) * (0.3 + 0.7 * vel), 0.0004, 0.02)


def amp(x, gain=14.0, tone=0.5, cab=True, mid=2.0):
    """Valve amp and speaker: tighten, clip twice, then a 4x12 that drops everything above 5 kHz."""
    x = hp(x, 95, 1)
    x = eq(x, ('pk', 820, 0.7, 4.5))
    y = drive(x * gain, 1.0, 0.18)
    y = hp(y, 45, 1)
    y = drive(y * 2.2, 1.0, -0.08)
    if cab:
        y = eq(y, ('hp', 82, 0.8), ('pk', 130, 1.1, 2.5), ('pk', 430, 1.0, -3.5), ('pk', 1500, 0.8, mid), ('pk', 2900 + 900 * tone, 1.2, 3.5 + 3 * tone), ('lp', 5200 + 1500 * tone, 0.75), ('lp', 6800, 0.6))
    return y


# ---- basses and synths --------------------------------------------------------------------------------------
@cached
def bass(note, dur, vel=0.9, cut=260, env=1500, dec=0.16, res=0.25, sub=0.7, drv=1.4, pw=0.42, rel=0.03, mixsaw=0.6, glide=0.0):
    """House bass: saw and pulse through a ladder, sine underneath."""
    f = float(hz(note))
    n = n_of(dur + rel * 4)
    t = np.arange(n) / SR
    fr = f * 2 ** (glide / 12 * np.exp(-t / 0.03)) if glide else f
    x = mixsaw * saw(fr, n, 0.1) + (1 - mixsaw) * pulse(fr, n, pw, 0.4)
    x = ladder(x, cut + env * vel * np.exp(-t / dec), res, drv)
    x = x * 0.8 + sub * sine(fr, n) * 0.9
    e = adsr(n, dur, 0.003, 0.2, 0.78, rel)
    return fade(x * e * (0.4 + 0.6 * vel), 0.0008, 0.008)


@cached
def reese(note, dur, cut=520, move=0.6, rate=0.7, drv=3.0, detune=0.28, sub=0.0, rel=0.03, seed=0, res=0.15):
    """Drum and bass growl: detuned saws beating through a moving filter, then driven hard."""
    f = float(hz(note))
    n = n_of(dur + rel * 4)
    t = np.arange(n) / SR
    out = np.zeros((n, 2))
    for c in (0, 1):
        x = sum(saw(f * 2 ** (d / 12), n, 0.13 * i + 0.3 * c + 0.07 * seed) for i, d in enumerate((-detune, -detune * 0.35, detune * 0.4, detune))) / 3
        fc = cut * 2 ** (move * np.sin(TAU * (rate * t + 0.12 * c + 0.21 * seed)))
        x = ladder(x, fc, res, 1.5)
        x = drive(x * drv, 1.0, 0.1)
        out[:, c] = svf(x, fc * 5 + 900, 0.8, 'lp')
    if sub:
        out += (sub * sine(f, n))[:, None]
    e = adsr(n, dur, 0.004, 0.1, 0.95, rel)
    return fade(out * e[:, None] * 0.6, 0.001, 0.01)


@cached
def pluck(note, dur, vel=0.8, cut=500, env=5200, dec=0.12, res=0.3, wave='saw', detune=0.09, amp_dec=0.35, rel=0.08, seed=0, width=0.7):
    """Short filtered synth pluck, two detuned oscillators, stereo."""
    f = float(hz(note))
    n = n_of(min(dur + rel * 4, amp_dec * 7))
    t = np.arange(n) / SR
    osc = (lambda fr, p: saw(fr, n, p)) if wave == 'saw' else (lambda fr, p: pulse(fr, n, 0.32, p))
    a, b, c = osc(f, 0.1 + 0.13 * seed), osc(f * 2 ** (detune / 12), 0.55), osc(f * 2 ** (-detune / 12), 0.8)
    x = np.stack([a * 0.6 + b * width, a * 0.6 + c * width], 1)
    fc = cut + env * vel ** 1.3 * np.exp(-t / dec)
    x = ladder(x, fc, res, 1.2)
    e = np.exp(-t / amp_dec) * np.where(t < dur, 1, np.exp(-(t - dur) / rel)) * np.minimum(1, t / 0.0015)
    return fade(x * (e * (0.4 + 0.6 * vel))[:, None], 0.0005, 0.02)


@cached
def stab(notes, dur, vel=0.9, cut=700, env=6000, dec=0.22, res=0.12, detune=0.16, voices=5, rel=0.12, sus=0.6, att=0.003, seed=0, width=0.9):
    """Supersaw chord through one filter."""
    n = n_of(dur + rel * 4)
    t = np.arange(n) / SR
    x = np.zeros((n, 2))
    for i, m in enumerate(notes):
        x += supersaw(float(hz(m)), n, voices, detune, 0.8, width, seed * 31 + i)
    x = ladder(x / np.sqrt(len(notes)), cut + env * vel * np.exp(-t / dec), res, 1.0)
    e = adsr(n, dur, att, 0.25, sus, rel)
    return fade(x * (e * (0.35 + 0.65 * vel))[:, None], 0.0008, 0.02)


@cached
def pad(notes, dur, cut=900, att=0.6, rel=1.2, detune=0.14, move=0.35, rate=0.09, voices=5, seed=0, res=0.05, air=0.0):
    """Slow chord bed with a drifting filter."""
    n = n_of(dur + rel * 2.2)
    t = np.arange(n) / SR
    x = np.zeros((n, 2))
    for i, m in enumerate(notes):
        x += supersaw(float(hz(m)), n, voices, detune, 0.85, 1.0, seed * 17 + i)
    x = ladder(x / np.sqrt(len(notes)), cut * 2 ** (move * np.sin(TAU * (rate * t + 0.2 * seed))), res, 0.8)
    if air:
        x += air * np.stack([svf(noise(n, seed), 3800, 0.8, 'bp'), svf(noise(n, seed + 1), 3800, 0.8, 'bp')], 1) * 0.2
    e = adsr(n, dur, att, 0.5, 0.9, rel, 2.5)
    return fade(x * e[:, None], 0.002, 0.05)


def voice_line(n, notes, glide=0.05, vib=0.18, vib_rate=5.4, vib_delay=0.22, a=0.012, d=0.25, s=0.78, r=0.09, legato=0.03):
    """Turn [(start sec, length sec, midi, velocity)] into one monophonic pitch, loudness and time-since-attack curve."""
    f, e, age = np.full(n, 220.0), np.zeros(n), np.full(n, 9.0)
    prev, last_end = None, -9.0
    for st, ln, m, v in notes:
        i0, i1 = int(st * SR), min(n, int((st + ln + r * 4) * SR))
        if i0 >= n:
            break
        k = np.arange(i1 - i0) / SR
        tied = prev is not None and st - last_end < legato
        tgt = float(m)
        cur = tgt + ((prev - tgt) * np.exp(-k / glide) if tied and glide else 0)
        cur = cur + vib * np.sin(TAU * vib_rate * k) * np.clip((k - vib_delay) / 0.25, 0, 1)
        f[i0:i1] = 440 * 2 ** ((cur - 69) / 12)
        f[i1:] = f[i1 - 1]
        env = adsr(i1 - i0, ln, 0.004 if tied else a, d, s, r) * v
        if tied:
            env = np.maximum(env, e[i0] * np.exp(-k / 0.02)) if i0 < n else env
        e[i0:i1] = np.maximum(env, e[i0:i1] * np.exp(-k / 0.012))
        e[i1:] = 0
        age[i0:i1] = k
        prev, last_end = tgt, st + ln
    return f, e, age


def lead(n, notes, kind='saw', cut=1500, env=3500, dec=0.3, res=0.2, voices=3, detune=0.1, drv=1.2, width=0.5, **k):
    """Singing lead played as one line, with portamento between tied notes."""
    f, e, age = voice_line(n, notes, **k)
    if kind == 'saw':
        x = supersaw(f, n, voices, detune, 0.8, width, 3)
    elif kind == 'pulse':
        t = np.arange(n) / SR
        a = pulse(f, n, 0.36 + 0.1 * np.sin(TAU * 0.31 * t), 0.1)
        b = pulse(f * 2 ** (detune / 12), n, 0.44 + 0.08 * np.sin(TAU * 0.23 * t + 1), 0.6)
        x = np.stack([a + width * b, a * width + b], 1) * 0.6
    else:
        x = stereo(sine(f, n) + 0.22 * sine(f * 2, n) + 0.08 * sine(f * 3, n))
    x = ladder(x, cut + env * np.exp(-age / dec) * np.clip(e * 1.2, 0, 1), res, drv)
    return x * e[:, None]


def breath_lead(n, notes, air=0.12, **k):
    """Soft wind-like voice: mostly fundamental, a little reed, breath that follows the phrase."""
    f, e, age = voice_line(n, notes, **k)
    ph = TAU * np.cumsum(f) / SR
    x = np.sin(ph) + (0.18 + 0.25 * e) * np.sin(2 * ph + 0.3) + 0.16 * e * np.sin(3 * ph) + 0.05 * e * np.sin(4 * ph + 1)
    b = svf(noise(n, 77), np.clip(f * 2.2, 300, 5000), 2.0, 'bp')
    chiff = np.exp(-age / 0.03)
    x = drive(x * 0.6, 1.1) + b * (air + 0.35 * air * chiff)
    return stereo(lp(x, 5200, 1) * e)


@cached
def shout(f=196, dur=0.32, vowel='ey', seed=0, voices=6):
    """A small crowd calling one syllable: buzzing throats through moving vowel resonances."""
    n = n_of(dur)
    t = np.arange(n) / SR
    r = np.random.default_rng(seed)
    a, b = {'ey': ((560, 1850, 2600), (380, 2150, 2800)), 'oh': ((520, 920, 2500), (420, 780, 2400)), 'ah': ((760, 1180, 2600), (700, 1100, 2550))}[vowel]
    out = np.zeros((n, 2))
    u = np.clip(t / dur, 0, 1)
    for v in range(voices):
        fr = f * 2 ** ((r.normal(0, 0.35) + (12 if v % 3 == 2 else 0) + 1.2 * np.exp(-t / 0.03) - 2.5 * u ** 2) / 12) * (1 + 0.006 * np.sin(TAU * (5 + r.random()) * t))
        x = saw(fr, n, r.random()) + 0.12 * r.standard_normal(n)
        k = 0.92 + 0.16 * r.random()
        y = sum(g * svf(x, (p + (q - p) * u) * k, 7.0, 'bp') for p, q, g in zip(a, b, (1, 0.75, 0.4)))
        out += stereo(y * np.minimum(1, t / (0.012 + 0.01 * r.random())), r.random() * 1.6 - 0.8)
    return fade(out * (np.exp(-np.maximum(0, t - dur * 0.55) / (dur * 0.16)))[:, None] / voices * 2, 0.002, 0.03)


# ---- sequencing ---------------------------------------------------------------------------------------------
class Song:
    """Bars and steps to samples, a dictionary of stems, and drum patterns written as strings."""

    def __init__(self, bpm, bars, swing=0.0, tail=2.0, steps=16, seed=1):
        self.bpm, self.bars, self.swing, self.steps = bpm, bars, swing, steps
        self.beat = 60.0 / bpm
        self.bar = self.beat * 4
        self.length = self.bar * bars
        self.n = n_of(self.length + tail)
        self.stems = {}
        self.rng = np.random.default_rng(seed)
        self.hits = {}

    def t(self, bar, step=0.0):
        """Seconds at a bar and sixteenth step (fractions allowed). Off-sixteenths lean back by the swing amount."""
        s = self.bar / self.steps
        i = int(np.floor(step))
        sw = self.swing * s if (i % 2 == 1) else 0.0
        return bar * self.bar + step * s + sw

    def stem(self, name):
        if name not in self.stems:
            self.stems[name] = np.zeros((self.n, 2))
        return self.stems[name]

    def put(self, name, x, bar, step=0.0, gain=1.0, pan=0.0, late=0.0, human=0.0):
        t = self.t(bar, step) + late + (self.rng.normal(0, human) if human else 0)
        if x.ndim == 1 or pan:
            x = stereo(x, pan)
        add(self.stem(name), x, t * SR, gain)
        return t

    def drums(self, name, fn, bars, pattern, gain=1.0, pan=0.0, human=0.0, late=0.0, vary=0.08, log=None):
        """pattern: one character per step; '.' rest, 'x' full, 1-9 softer. fn(velocity, index) returns a hit."""
        pattern = pattern.replace(' ', '').replace('|', '')
        for b in bars:
            for i, ch in enumerate(pattern):
                if ch == '.':
                    continue
                v = 1.0 if ch in 'xX' else int(ch) / 10
                bar, step = b + i // self.steps, i % self.steps
                if bar >= self.bars:
                    continue
                t = self.put(name, fn(v, i), bar, step, gain * v * (1 + vary * self.rng.uniform(-1, 1)), pan, late, human)
                if log:
                    self.hits.setdefault(log, []).append(t)

    def notes(self, seq, bar, legato=1.0):
        """[(step, length in steps, note, velocity)] to seconds for voice_line."""
        s = self.bar / self.steps
        return [(self.t(bar, st), ln * s * legato, nn(m), v) for st, ln, m, v in seq]

    def curve(self, pts):
        """Automation from [(bar, value)] to one value per sample."""
        x = np.arange(self.n) / SR / self.bar
        return np.interp(x, [p[0] for p in pts], [p[1] for p in pts])

    def gate(self, spans, fade_s=0.01):
        """1 inside the listed (from bar, to bar) spans, else 0, with short ramps."""
        g = np.zeros(self.n)
        for a, b in spans:
            g[int(a * self.bar * SR):int(b * self.bar * SR)] = 1
        w = n_of(fade_s)
        return np.convolve(g, np.ones(w) / w, 'same')


def chorus_fx(x):
    return chorus(x, 0.5, 1.8, 8.0, 0.35)


def finish(x, s, k=None, tail=1.6):
    """Trim to the end of the song plus a short tail, with a clean fade."""
    m = min(len(x), n_of(s.length + tail))
    return fade(x[:m], 0.004, 0.5)


def report(s, M, k, sections, tune=()):
    """What render.py stores for the analysis script: section times, kick times, and kick/bass stems."""
    low = lambda q: lp(mono(M[q]), 150)[::8].astype(np.float32) if q in M else np.zeros(1, np.float32)
    return {'bpm': s.bpm, 'tune': [[float(a), float(d), float(m)] for a, d, m, _ in tune], 'sections': [(a, b * s.bar, c * s.bar) for a, b, c in sections], 'levels': {q: round(lufs(v), 1) for q, v in M.items()},
            'kicks': np.array(k if k is not None else []), 'kick_low': low('kick'), 'bass_low': low('bass')}
