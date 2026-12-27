"""Low Tide 88.1 and the garage bed: slow, warm, a little worn at the edges. All original."""
import numpy as np
from instruments import *  # noqa: F401,F403


def crackle(n, seed=5, density=9.0, hiss=0.0025):
    """Worn vinyl: ticks, the odd pop, a soft bed of dust and rumble."""
    r = np.random.default_rng(seed)
    out = np.stack([noise(n, seed + 1), noise(n, seed + 2)], 1) * hiss
    out = lp(hp(out, 400), 7000, 1)
    for _ in range(int(density * n / SR)):
        i, a = r.integers(0, n - 400), 0.02 * r.random() ** 3 + 0.002
        if r.random() < 0.03:
            a *= 6
        m = r.integers(8, 60)
        out[i:i + m] += (a * r.standard_normal(m) * np.exp(-np.arange(m) / (m * 0.25)))[:, None] * np.array([0.6 + 0.4 * r.random(), 0.6 + 0.4 * r.random()])
    rum = lp(noise(n, seed + 3), 45) * 0.01
    return out + rum[:, None] + (np.sin(TAU * 0.555 * np.arange(n) / SR) ** 8 * lp(noise(n, seed + 4), 900) * 0.0015)[:, None]


def dawn(n, seed=9, rate=0.5):
    """A few small birds across water, far enough away to blur."""
    r = np.random.default_rng(seed)
    out = np.zeros((n, 2))
    for _ in range(int(rate * n / SR)):
        t0, base, kind, pan, g = r.random() * n / SR, 2600 + 1900 * r.random(), r.integers(3), r.random() * 1.8 - 0.9, 0.25 + 0.75 * r.random()
        for k in range(r.integers(2, 6)):
            d = 0.05 + 0.09 * r.random()
            m = n_of(d)
            u = np.arange(m) / m
            f = base * (1 + (0.35 * u if kind == 0 else -0.3 * u if kind == 1 else 0.12 * np.sin(TAU * 3 * u))) * (1 - 0.03 * k)
            add(out, stereo(np.sin(TAU * np.cumsum(f) / SR) * np.sin(np.pi * u) ** 1.3 * g, pan), (t0 + k * (0.1 + 0.05 * kind)) * SR)
    return out * 0.2 + reverb(out, 2.6, 0.5, 0.03, 1.5, 12) * 0.5


@cached
def upright(note, dur, vel=0.8, seed=0):
    """Fingered double bass: a dark string, a woody thump, and weight underneath."""
    f = float(hz(note))
    n = n_of(dur + 0.25)
    t = np.arange(n) / SR
    s1 = lp(string(note, dur, vel, 2.2, 0.55, 0.22, 0.12, 0.05, seed, 0.9), 900, 2)[:n]
    s1 = np.concatenate([s1, np.zeros(n - len(s1))]) if len(s1) < n else s1
    x = 0.6 * s1 + 0.75 * np.sin(TAU * f * t + 0.12 * np.sin(TAU * f * t)) * np.exp(-t / 1.1) + 0.16 * np.sin(TAU * 2 * f * t) * np.exp(-t / 0.4)
    x += 0.16 * vel * svf(noise(n, seed), 420, 1.2, 'bp') * np.exp(-t / 0.018)
    e = np.where(t < dur, 1, np.exp(-(t - dur) / 0.05)) * np.minimum(1, t / 0.005)
    return fade(drive(x * e * (0.45 + 0.55 * vel), 1.3), 0.001, 0.02)


def dusty(x, top=7200, bits=11):
    """Drum bus of an old sampler: fewer bits, no air, hot input."""
    x = drive(x * 1.6, 1.0, 0.08)
    return lp(crush(np.clip(x, -1, 1), bits, 1), top, 3)


def kettle():
    """'Kettle Lake, 6 a.m.' by Mothwing. 82 bpm, E flat, 48 bars.
    intro 0-4, first verse 4-12, tune 12-20, second strain 20-28, break 28-32, tune 32-40, last lap 40-48."""
    s = Song(82, 48, swing=0.27, tail=5.0, seed=31)
    n, step = s.n, s.bar / 16
    Ab, G7, Cm, BbEb = ((55, 60, 63, 70), 44), ((53, 59, 63, 70), 43), ((51, 58, 62, 67), 36), (((49, 56, 60, 65), 34), ((49, 55, 60, 65), 39))
    Gm = ((53, 58, 62, 69), 43)
    A = [Ab, G7, Cm, BbEb, Ab, Gm, Cm, BbEb]
    B = [((56, 60, 63, 67), 41), ((56, 60, 62, 67), 34), ((55, 58, 62, 65), 39), ((51, 58, 62, 67), 36), ((56, 60, 63, 67), 41), ((53, 56, 60, 67), 37), ((55, 60, 63, 70), 44), (((53, 59, 63, 70), 43), ((53, 59, 63, 68), 43))]

    def chord(b):
        if 20 <= b < 28:
            return B[b - 20]
        if b == 47:
            return Ab
        return A[(b - 32) % 8] if b >= 32 else A[(b - 4) % 8] if b >= 4 else A[b]
    halves = lambda b: chord(b) if isinstance(chord(b)[0][0], tuple) else (chord(b), chord(b))
    roomy = [b for b in range(48) if not (b < 4 or 28 <= b < 32 or b >= 46)]

    # -- drums, late and uneven on purpose ---------------------------------------------------------------------
    KK = lambda v, i: lp(kick(54, 130, 0.016, 0.05, 0.04, 0.1, 0.36, 0.18, 1.8), 2600)
    SS = lambda v, i: snare(178, 0.55, 0.85, 0.095, 0.34, 0.35, 5200, i % 3)
    for i, b in enumerate(roomy):
        p = ('x......6..x.....', 'x......5..x..4..', 'x..5...6..x.....', 'x......6.4x...5.')[i % 4]
        s.drums('kick', KK, [b], p, human=0.004, late=0.004, log='kick')
        s.drums('snare', SS, [b], '....x.......x...' if i % 8 != 7 else '....x.......x.45', human=0.004, late=0.017)
        s.drums('snare', lambda v, i: brush(0.16, 2900, i % 4, 0.3), [b], ('.......2.2.....2', '......2..2......')[i % 2], 0.8, human=0.006, late=0.01)
        s.drums('hats', lambda v, i: hat(0.03, 0.12, 7600, 0.55, i % 5), [b], ('5.3.6.3.5.3.6.42', '5.3.6.325.3.6.3.')[i % 2], 0.9, 0.16, 0.005, 0.003, 0.2)
        if b >= 32:
            s.drums('hats', lambda v, i: shaker(0.045, 0.13, 5200, i % 5), [b], '3.5.3.5.3.5.3.53', 0.9, -0.3, 0.006, 0.004, 0.2)
    s.drums('kick', KK, (3, 31), '..........7..5..', human=0.004, log='kick')
    s.drums('snare', SS, (3, 31), '............6.7x', human=0.004, late=0.012)
    for b in (4, 12, 20, 32, 40):
        s.put('hats', lp(cymbal(0.7, 2.2, 420, b, 0.45), 6500), b, 0, 0.35, 0.2)

    # -- electric piano ---------------------------------------------------------------------------------------
    for b in range(47):
        h = halves(b)
        rh = [(0, 6.5, .72, 0), (7, 1.2, .42, 0), (8, 3.5, .62, 1), (12, 3.6, .5, 1)] if b % 2 == 0 else [(0, 5.2, .7, 0), (6, 1.5, .5, 0), (8, 5, .64, 1), (14, 1.8, .42, 1)]
        if b < 4 or 28 <= b < 32:
            rh = [(0, 7.6, .7, 0), (8, 7.4, .58, 1)]
        for st, ln, v, w in rh:
            for q, m in enumerate(h[w][0]):
                s.put('keys', epiano(m, ln * step, round(v * (0.86 + 0.07 * q), 2), 0.45, 0.55, 0.22, 0.85), b, st, 1, (q - 1.5) * 0.18, 0.011 * q + 0.004)
    for q, m in enumerate((44, 51, 55, 60, 63, 67, 70, 74)):
        s.put('keys', epiano(m, 5.0, 0.6, 0.5, 0.4, 0.8, 0.85), 47, 0, 1, (q - 3.5) * 0.12, 0.045 * q)

    # -- bass --------------------------------------------------------------------------------------------------
    for b in roomy:
        h = halves(b)
        r0, r1 = h[0][1], h[1][1]
        nxt = halves(b + 1)[0][1] if b + 1 < 47 else r1
        lead_in = nxt + (1 if nxt < r1 else -1)
        seq = [(0, 5.5, r0, .9), (7, .9, r0, .55), (8, 3.6, r1, .8), (12, 1.8, r1 + 7 if r1 < 40 else r1 - 5, .6), (14, 1.8, lead_in, .7)] if b % 2 else [(0, 4.4, r0, .9), (5, 1.6, r0 + 12 if r0 < 38 else r0 - 5, .5), (8, 4.6, r1, .82), (14, 1.8, lead_in, .66)]
        for st, ln, m, v in seq:
            s.put('bass', upright(m, ln * step, v), b, st, 1.0, 0.0, 0.006, 0.003)

    # -- tunes -------------------------------------------------------------------------------------------------
    tune = [(2, 1.8, 67, .7), (4, 1.9, 70, .75), (6, 5.4, 72, .85), (12, 3, 70, .7),
            (16, 5.8, 75, .9), (22, 1.9, 70, .7), (24, 6, 67, .75),
            (34, 1.9, 67, .7), (36, 1.9, 70, .75), (38, 3.7, 74, .88), (42, 1.9, 72, .75), (44, 3.4, 70, .75),
            (48, 3.8, 72, .82), (52, 3.6, 68, .72), (56, 1.9, 67, .7), (58, 5.6, 65, .75),
            (66, 1.8, 67, .7), (68, 1.9, 70, .75), (70, 2.9, 72, .82), (73, 2.8, 75, .86), (76, 3.6, 77, .92),
            (80, 6.8, 74, .9), (88, 2.6, 70, .72), (91, 4.4, 69, .7),
            (96, 2.8, 79, .95), (99, 2.8, 77, .9), (102, 1.9, 75, .82), (104, 3.7, 74, .82), (108, 3.6, 70, .76),
            (112, 3.8, 72, .8), (116, 1.9, 68, .7), (118, 1.9, 72, .75), (120, 6.6, 70, .8)]
    strain = [(0, 2.9, 72, .78), (3, 2.9, 75, .84), (6, 7.4, 79, .95), (14, 1.9, 77, .8), (16, 6.8, 74, .85), (24, 1.9, 72, .72), (26, 1.9, 74, .76), (28, 3.6, 67, .7),
              (32, 2.9, 70, .76), (35, 2.9, 74, .82), (38, 7.4, 77, .92), (46, 1.9, 75, .8), (48, 6.8, 74, .84), (56, 2.8, 72, .75), (59, 4.2, 70, .74),
              (64, 2.9, 65, .74), (67, 2.9, 72, .8), (70, 5.4, 75, .86), (76, 3.6, 79, .92), (80, 5.6, 77, .9), (86, 1.9, 75, .78), (88, 6.6, 72, .82),
              (96, 3.8, 70, .76), (100, 3.8, 72, .8), (104, 7.6, 75, .88), (112, 7.4, 75, .82), (120, 6.6, 71, .8)]
    first = s.notes(tune, 12, .96)
    second = s.notes(strain, 20, .96)
    third = s.notes(tune, 32, .96)
    late = [(a + .012, d, m, v) for a, d, m, v in first + second + third]
    s.stems['reed'] = breath_lead(n, late, 0.10, glide=0.05, vib=0.2, vib_rate=4.9, vib_delay=0.3, a=0.045, d=0.4, s=0.82, r=0.14, legato=0.05)
    # small bells: hints in the verse, answers under the last tune
    ans = [(1, 11, 79, .5), (1, 13, 75, .45), (1, 15, 74, .4), (3, 10, 72, .5), (3, 12, 68, .4), (3, 14, 67, .45), (5, 11, 77, .5), (5, 13, 74, .45), (7, 11, 75, .5), (7, 13, 72, .45), (7, 15, 70, .4)]
    for b0 in (4, 32, 40):
        for db_, st, m, v in ans:
            s.put('bells', vibes(m, 1.6, v, 4.4, 1.2, 0.5), b0 + db_, st, 1, 0.45 if st % 2 else -0.2, 0.01, 0.004)
    for i, (st, m) in enumerate(((0, 75), (3, 79), (6, 82), (16, 77), (19, 75), (22, 70), (32, 74), (35, 79), (38, 82), (48, 80), (51, 75), (54, 72), (60, 70))):
        s.put('bells', vibes(m, 2.4, 0.55, 4.4, 1.6, 0.4), 28, st, 1, 0.5 * np.sin(i * 1.7), 0.01)
    for b in range(20, 28):
        s.put('pad', pad(halves(b)[1][0], s.bar, 620, 0.5, 0.9, 0.12, 0.25, 0.1, 5, b % 2), b, 0)
    for b in range(32, 40):
        h = halves(b)
        for w in (0, 1):
            s.put('pad', pad(h[w][0], s.bar / 2, 560, 0.25, 0.6, 0.12, 0.2, 0.1, 5, b % 2), b, 8 * w, 0.8)

    # -- mix ---------------------------------------------------------------------------------------------------
    k = s.hits['kick']
    soft = duck(n, k, 0.28, 0.03, 0.18)
    st, M = s.stems, {}
    drums = dusty(fit(st['kick'], -19.5) + fit(eq(st['snare'], ('hp', 130, .7)), -21.5) + fit(hp(st['hats'], 3500), -30), 7600)
    dr = reverb(drums, 0.45, 0.4, 0.004, 0.5, 21)
    M['kick'] = compress(drums + dr * 0.10, -22, 3, 0.012, 0.11, makeup=1.5)
    M['bass'] = fit(eq(st['bass'], ('hp', 34, .8), ('pk', 95, .9, 1.5), ('pk', 260, 1, -2.5), ('pk', 800, .8, 2)), -18.0) * duck(n, k, 0.45, 0.03, 0.12)[:, None]
    trem = 1 + 0.16 * np.sin(TAU * 4.1 * np.arange(n) / SR)
    keys = st['keys'] * np.stack([trem, 2 - trem], 1)
    keys = eq(chorus(keys, 0.7, 1.8, 9, 0.45), ('hp', 115, .7), ('pk', 330, .9, -3.5), ('pk', 2100, .7, 4.5))
    M['keys'] = fit(widen(tape(keys * 1.4, 0.8), 1.5), -18.4) * soft[:, None]
    M['reed'] = fit(eq(st['reed'], ('hp', 220, .7), ('pk', 560, .8, -2), ('pk', 1900, .8, 3)), -20.2)
    M['bells'] = fit(st['bells'], -25)
    M['pad'] = fit(eq(widen(st['pad'], 1.4), ('hp', 170, .7), ('pk', 420, .8, -2)), -26) * soft[:, None]
    ech = pingpong(M['reed'] * 0.30 + M['bells'] * 0.5, s.beat * 0.75, 0.38, 2800, 350)
    hall = reverb(M['reed'] * 0.42 + M['bells'] * 0.8 + M['keys'] * 0.22 + M['pad'] * 0.3 + ech * 0.3, 2.3, 0.35, 0.03, 1.2, 22)
    music = M['keys'] + M['reed'] + M['bells'] + M['pad'] + M['bass'] + M['kick'] + hall * 0.55 + ech * 0.7
    lpf = s.curve([(0, 1500), (3.4, 2600), (4, 15000), (27.8, 15000), (28.3, 1900), (31, 3200), (32, 15000), (46, 15000), (48, 5000), (51, 3000)])
    music = svf(music, lpf, 0.7, 'lp')
    music = wobble(music, 0.0011, 0.00016, 3)
    M['birds'] = fit(dawn(n, 9, 0.8), -35) * s.curve([(0, 1), (4, .9), (6, .12), (27, .12), (28, .9), (32, .5), (33, .1), (45, .1), (47, 1), (49, 1)])[:, None]
    M['vinyl'] = crackle(n, 5, 10) * s.curve([(0, 1.5), (4, 1), (28, 1.4), (32, 1), (46, 1.2), (49, 1.4)])[:, None]
    x = music + M['birds'] + M['vinyl'] * 0.9
    x *= s.curve([(0, .92), (4, .9), (12, 1), (20, 1.02), (28, .95), (32, 1.04), (40, 1.0), (46, .9), (48, .85), (49.2, 0)])[:, None]
    y = master(x, LOUD, PEAK, 1.9, 0.55, 0.55, tilt=-0.35, width=1.12)
    return finish(y, s, k, 2.6), report(s, M, k, [('intro', 0, 4), ('verse', 4, 12), ('tune', 12, 20), ('strain', 20, 28), ('break', 28, 32), ('tune 2', 32, 40), ('last', 40, 48)], late)


def steel(n, notes, **k):
    """Lap-steel voice: a string-bright tone that slides between notes and sings through a small amp."""
    f, e, age = voice_line(n, notes, **k)
    x = 0.55 * saw(f, n, 0.1) + 0.45 * pulse(f * 1.0012, n, 0.38, 0.3)
    x = ladder(x, 620 + 1700 * np.exp(-age / 0.5) * np.clip(e, 0, 1) + 500 * e, 0.12, 1.2) * e
    x = drive(eq(x, ('hp', 170, .7), ('pk', 1100, .8, 3)) * 2.2, 1.0, 0.12)
    return stereo(eq(x, ('pk', 2400, .9, 3), ('lp', 5200, .7)))


def salt():
    """'Salt on the Dash' by The Slow Ferries. 94 bpm, D with a borrowed minor fourth, 54 bars.
    intro 0-4, guitar 4-12, tune 12-20, second strain 20-28, break 28-32, tune 32-40, strain 40-48, away 48-54."""
    s = Song(94, 54, swing=0.14, tail=5.0, seed=47)
    n, step = s.n, s.bar / 16
    D, Am, G, Gm = ((50, 57, 61, 64, 66, 69), 38), ((45, 55, 60, 62, 64, 67), 33), ((43, 54, 59, 62, 66, 69), 31), ((43, 55, 58, 62, 64, 67), 31)
    B = [((47, 57, 62, 66, 69, 74), 35), ((42, 57, 61, 64, 69, 73), 30), ((43, 54, 59, 62, 66, 71), 31), ((45, 55, 62, 64, 67, 74), 33),
         ((47, 57, 62, 66, 69, 74), 35), ((40, 56, 62, 66, 71, 74), 28), ((43, 54, 59, 62, 66, 71), 31), ((45, 55, 61, 64, 67, 73), 33)]
    chord = lambda b: B[(b - 20) % 20] if 20 <= b < 28 or 40 <= b < 48 else D if b == 53 else (D, Am, G, Gm)[b % 4]

    # -- nylon guitar, fingerpicked --------------------------------------------------------------------------
    picks = [[(0, 0, .85), (2, 2, .6), (4, 3, .7), (6, 4, .75), (7, 3, .45), (8, 5, .8), (10, 3, .55), (11, 2, .45), (12, 4, .7), (14, 3, .5)],
             [(0, 0, .85), (2, 2, .55), (3, 3, .5), (4, 4, .75), (6, 5, .8), (8, 1, .7), (10, 4, .6), (12, 3, .7), (13, 2, .45), (14, 4, .55), (15, 3, .4)]]
    for b in range(53):
        c = chord(b)[0]
        for st, i, v in picks[b % 2]:
            if 28 <= b < 32 and st % 4:
                continue
            m = c[i]
            for side, (sd, pn) in enumerate(((0, -0.38), (3, 0.38))):  # two takes, one each side
                s.put('gtr', string(m, step * (7 if i < 2 else 4.5), round(v * (.95 if side else 1), 2), 3.2, 0.42, 0.18, 0.0, 0.12, sd, 0.55), b, st, .9, pn, 0.004 + side * 0.009, 0.004)
    for q, m in enumerate((38, 45, 50, 57, 61, 64, 66, 69)):
        s.put('gtr', string(m, 5.0, 0.75, 4.5, 0.42, 0.18, 0, 0.6, 1, 0.55), 53, 0, .9, (q - 3.5) * 0.12, 0.05 * q)

    # -- drums and hand percussion -----------------------------------------------------------------------------
    full = [b for b in range(6, 50) if not 28 <= b < 32]
    KK = lambda v, i: lp(kick(50, 120, 0.014, 0.05, 0.05, 0.12, 0.4, 0.15, 1.6), 2400)
    for i, b in enumerate(full):
        s.drums('kick', KK, [b], ('x.........6.....', 'x......5..x.....')[i % 2], human=0.003, log='kick')
        s.drums('snare', lambda v, i: brush(0.26, 3100, i % 4, 0.75), [b], '....x.......x...', human=0.004, late=0.012)
        s.drums('snare', lambda v, i: brush(0.2, 4200, i % 4, 0.0), [b], ('..3.....3.4...3.', '..3...3...4...34')[i % 2], 0.8, human=0.006, late=0.006)
        if b >= 12:
            s.drums('perc', lambda v, i: conga({3: 246, 6: 246, 10: 184, 11: 184, 14: 246}.get(i % 16, 184), 0.22, 0.4, i % 3), [b], ('...5..4...64..5.', '...5..4...6..45.')[i % 2], 0.9, 0.4, 0.005, 0.004, 0.18)
        if b in range(20, 28) or b >= 36:
            s.drums('ride', lambda v, i: cymbal(0.5, 0.9, 600, 4, 0.3, 0.55), [b], '6...4.5.6...4.5.', 0.7, 0.3, 0.004)
    s.drums('hats', lambda v, i: shaker(0.05, 0.14, 5400, i % 5), [b for b in range(4, 52) if not 29 <= b < 32], '4252525342525253', 0.9, -0.32, 0.005, 0.002, 0.18)
    for b in (12, 20, 32, 40):
        s.put('crash', lp(cymbal(1.0, 2.8, 380, b, 0.45), 9000), b, 0, 0.5, -0.2)
        rev = lp(cymbal(0.9, 2.2, 400, b + 1, 0.5), 8000)[::-1]
        add(s.stem('crash'), rev, b * s.bar * SR - len(rev), 0.35)

    # -- bass: long notes with a push into the next bar ---------------------------------------------------------
    for b in [b for b in range(4, 50) if not 28 <= b < 32]:
        r, nr = chord(b)[1], chord(b + 1)[1]
        ap = nr + (2 if nr < r else -2) if abs(nr - r) > 2 else nr
        for st, ln, m, v in ((0, 6.5, r, .95), (7, 1.6, r + 12, .55), (10, 3.6, r + (7 if r < 34 else -5), .72), (14, 1.8, ap, .7)):
            s.put('bass', bass(m if m >= 28 else m + 12, ln * step, v, 190, 420, 0.22, 0.1, 0.95, 1.3, 0.5, 0.05, 0.3), b, st, 1.0, 0, 0.004, 0.003)

    # -- beds --------------------------------------------------------------------------------------------------
    for b in range(54):
        c = chord(b)[0]
        lvl = .55 if b < 4 else .8 if b < 20 else 1.0
        s.put('pad', pad(c[1:5], s.bar * (1.0 if b < 53 else 1.4), 540 + (260 if 20 <= b < 28 or b >= 32 else 0), 0.5, 1.1, 0.13, 0.3, 0.08, 5, b % 3, 0.04, 0.08), b, 0, lvl)
    for b in list(range(20, 28)) + list(range(40, 48)):
        for st, ln, v in ((2, 3, .6), (6, 4, .7), (12, 3.4, .55)):
            for q, m in enumerate(chord(b)[0][2:6]):
                s.put('keys', epiano(m + (12 if m < 58 else 0), ln * step, v, 0.5, 0.5, 0.2, 0.9), b, st, 1, (q - 1.5) * 0.25, 0.01 * q)

    # -- tunes --------------------------------------------------------------------------------------------------
    tune = [(0, 10, 78, .9), (10, 3, 76, .75), (13, 3, 73, .75), (16, 10, 76, .85), (26, 3, 74, .7), (29, 3, 72, .75),
            (32, 6, 71, .8), (38, 4, 74, .8), (42, 6, 78, .9), (48, 8, 76, .85), (56, 7, 74, .8),
            (64, 6, 81, .95), (70, 4, 78, .85), (74, 3, 76, .8), (77, 3, 78, .85), (80, 8, 79, .9), (88, 3, 76, .8), (91, 5, 72, .8),
            (96, 4, 71, .8), (100, 4, 74, .82), (104, 8, 78, .92), (112, 4, 76, .85), (116, 4, 74, .8), (120, 7, 70, .85)]
    strain = [(0, 3, 74, .8), (3, 3, 78, .85), (6, 9, 81, .95), (16, 6, 80, .85), (22, 2, 78, .75), (24, 7, 76, .8),
              (32, 3, 74, .8), (35, 3, 76, .82), (38, 9, 78, .9), (48, 6, 76, .85), (54, 2, 74, .75), (56, 7, 74, .8),
              (64, 3, 74, .8), (67, 3, 78, .85), (70, 9, 83, 1), (80, 6, 80, .9), (86, 2, 78, .8), (88, 7, 76, .85),
              (96, 4, 74, .82), (100, 4, 78, .88), (104, 7, 81, .95), (112, 5, 79, .85), (117, 3, 76, .8), (120, 7, 73, .85)]
    strain = [(a, d, 81 if m == 80 and a < 60 else m, v) for a, d, m, v in strain]
    line_ = [x for b, h in ((12, tune), (20, strain), (32, tune), (40, strain)) for x in s.notes(h, b, .99)]
    s.stems['steel'] = steel(n, [(a + .01, d, m, v) for a, d, m, v in line_], glide=0.07, vib=0.3, vib_rate=5.0, vib_delay=0.28, a=0.03, d=0.6, s=0.8, r=0.16, legato=0.08)
    low_a = (73, 73, 69, 72, 71, 69, 66, 71, 74, 70, 67, 78, 73, 69, 73, 76, 72, 67, 66, 71, 74, 70, 67, 67)
    low_b = (71, 74, 78, 76, 73, 73, 71, 71, 74, 69, 67, 69, 71, 74, 78, 76, 74, 71, 71, 74, 78, 76, 73, 69)
    s.stems['steel2'] = steel(n, [(a + .02, d, m, v * .8) for b, h, lo in ((32, tune, low_a), (40, strain, low_b)) for (a, d, _, v), m in zip(s.notes(h, b, .99), lo)], glide=0.09, vib=0.25, vib_rate=4.7, vib_delay=0.3, a=0.05, d=0.6, s=0.8, r=0.16, legato=0.08)
    # harmonics in the break and at the end
    for b0 in (0, 28, 48):
        for i, (st, m) in enumerate(((0, 86), (6, 81), (12, 78), (18, 76), (24, 79), (30, 72), (34, 74), (40, 78), (46, 81), (50, 79), (56, 74), (60, 70))):
            if b0 == 0 and st < 16:
                continue
            s.put('bells', kalimba(m, 1.6, .6, 3), b0, st, 1, 0.55 * np.sin(i * 2.1), 0.0, 0.005)

    # -- mix ----------------------------------------------------------------------------------------------------
    k = s.hits['kick']
    st, M = s.stems, {}
    M['kick'] = fit(st['kick'], -20)
    M['snare'] = fit(compress(eq(st['snare'], ('hp', 160, .7), ('pk', 3200, .8, 2)), -20, 3, 0.004, 0.09), -23.5)
    M['perc'] = fit(eq(st['perc'], ('hp', 130, .7)), -26)
    M['hats'] = fit(hp(st['hats'], 3000), -30.5)
    M['ride'] = fit(hp(st['ride'], 2500), -34)
    M['crash'] = fit(hp(st['crash'], 700), -31)
    M['bass'] = fit(eq(st['bass'], ('hp', 34, .8), ('pk', 50, .8, -2), ('pk', 125, .8, 4), ('pk', 280, 1, -1.5)), -17.8) * duck(n, k, 0.45, 0.03, 0.14)[:, None]
    M['gtr'] = fit(eq(compress(st['gtr'], -22, 2.5, 0.006, 0.14), ('hp', 95, .7), ('pk', 230, .9, -2.5), ('pk', 2800, .7, 3.5), ('hs', 7000, .7, 2)), -19.6)
    M['pad'] = fit(eq(widen(st['pad'], 1.5), ('hp', 160, .7), ('pk', 380, .8, -2.5)), -24.5) * duck(n, k, 0.25, 0.03, 0.2)[:, None]
    M['keys'] = fit(eq(chorus(st['keys'], 0.6, 1.8, 9, 0.5), ('hp', 180, .7), ('pk', 1800, .8, 2)), -25)
    M['steel'] = fit(st['steel'], -19.8)
    M['steel2'] = fit(stereo(mono(st['steel2']), 0.45), -25.5)
    M['bells'] = fit(st['bells'], -26)
    ech = pingpong(M['steel'] * 0.34 + M['bells'] * 0.5 + M['gtr'] * 0.08, s.beat * 1.5, 0.42, 3200, 320)
    hall = reverb(M['steel'] * 0.5 + M['steel2'] * 0.6 + M['bells'] * 0.8 + M['gtr'] * 0.24 + M['keys'] * 0.4 + M['snare'] * 0.22 + M['perc'] * 0.25 + M['crash'] * 0.4 + ech * 0.3, 2.9, 0.45, 0.035, 1.4, 31)
    music = sum(M.values()) + hall * 0.5 + ech * 0.6
    music = wobble(music, 0.0004, 0.00005, 8)
    # shingle beach under the intro, break and exit
    t = np.arange(n) / SR
    wave = np.clip(np.sin(TAU * t / 6.1 - 1.2), 0, 1) ** 1.5 + 0.7 * np.clip(np.sin(TAU * t / 8.7 + 0.6), 0, 1) ** 2
    sea = np.stack([lp(hp(noise(n, 61), 250), 2600, 1), lp(hp(noise(n, 62), 250), 2600, 1)], 1) * (0.25 + wave)[:, None]
    M['sea'] = fit(sea, -33) * s.curve([(0, 1.3), (4, .9), (7, .15), (27, .15), (28.5, 1.2), (32, .5), (33.5, .1), (47, .1), (49, 1), (54, 1.4)])[:, None]
    x = (music + M['sea']) * s.curve([(0, .8), (4, .9), (12, 1), (28, 1), (29, .92), (32, 1.02), (48, 1.06), (50, .92), (54, .85), (56.0, 0)])[:, None]
    y = master(x, LOUD, PEAK, 1.9, 0.4, 0.55, tilt=-0.15, width=1.12)
    return finish(y, s, k, 3.0), report(s, M, k, [('intro', 0, 4), ('guitar', 4, 12), ('tune', 12, 20), ('strain', 20, 28), ('break', 28, 32), ('tune 2', 32, 40), ('strain 2', 40, 48), ('away', 48, 54)], line_)


def garage():
    """'Drip Tray' by Bay Four. 80 bpm, F with a raised fourth, 24 bars that join up with themselves.
    The file holds one second of the end, the loop, and one second of the beginning again."""
    s = Song(80, 24, swing=0.2, tail=6.0, seed=59)
    n, step = s.n, s.bar / 16
    C = [((57, 60, 64, 67), 41), ((55, 59, 62, 67), 40), ((53, 57, 60, 64), 38), ((52, 55, 59, 62), 36), ((53, 57, 62, 65), 34), ((52, 55, 60, 67), 33), ((53, 58, 62, 65), 31), ((52, 58, 62, 69), 36)]
    ch = lambda b: C[b % 8]
    for b in range(24):
        c, r = ch(b)
        for st, ln, v in ((0, 9, .55), (10, 5, .42)) if b % 2 == 0 else ((0, 7, .52), (8, 7, .42)):
            for q, m in enumerate(c):
                s.put('keys', epiano(m, ln * step, round(v * (.88 + .06 * q), 2), 0.35, 0.35, 0.35, 0.75), b, st, 1, (q - 1.5) * 0.24, 0.018 * q, 0.003)
        s.put('pad', pad(c, s.bar, 480, 0.8, 1.4, 0.12, 0.25, 0.08, 5, b % 3, 0.03, 0.05), b, 0, 1 if 8 <= b < 16 else .7)
        for st, ln, m, v in ((0, 7, r, .8), (8, 5, r + (7 if r < 38 else -5), .5), (14, 1.8, ch(b + 1)[1] + (1 if ch(b + 1)[1] < r else -1), .42)):
            s.put('bass', upright(m, ln * step, v), b, st, 1, 0, 0.004, 0.003)
        s.drums('kick', lambda v, i: lp(kick(52, 110, 0.014, 0.05, 0.04, 0.1, 0.36, 0.08, 1.4), 1500), [b], ('x.........5.....', 'x......4..x.....')[b % 2], human=0.003, log='kick')
        s.drums('snare', lambda v, i: brush(0.3, 2700, i % 4, 0.45), [b], '....x.......x...', human=0.004, late=0.012)
        s.drums('snare', lambda v, i: brush(0.26, 3600, i % 4, 0.0), [b], '3.4.3.4.3.4.3.43', 0.7, human=0.006)
        # workshop: a ratchet two bays over, a spanner set down in key
        if b % 8 == 5:
            for i in range(7):
                s.put('shop', rim(2350 + 40 * (i % 2), 0.05, i % 2), b, 9 + i * 0.62, .5, 0.6)
        if b % 8 == 3:
            s.put('shop', vibes(88, 1.8, .5, 0.0, 0.5, 1.0), b, 6, .6, -0.6)
            s.put('shop', vibes(95, 1.4, .3, 0.0, 0.3, 1.0), b, 6.5, .5, -0.6)
    mel = [(2, 72), (4, 76), (6, 79), (12, 76), (18, 74), (22, 71), (34, 69), (36, 72), (38, 76), (44, 74), (50, 72), (54, 67), (66, 69), (68, 72), (70, 77), (76, 76), (82, 72), (86, 67), (98, 70), (100, 74), (102, 77), (108, 74), (114, 74), (118, 72), (122, 69)]
    for b0, v, oct_ in ((0, .0, 0), (8, .75, 0), (16, .5, 12)):
        for i, (st, m) in enumerate(mel):
            if not v or (oct_ and i % 3 == 1):
                continue
            s.put('bells', kalimba(m + oct_, 1.7, round(v * (.8 + .2 * (i % 3 == 0)), 2), 1), b0, st, 1, 0.4 * np.sin(i * 1.9), 0.006, 0.005)
    k = s.hits['kick']
    st, M = s.stems, {}
    M['kick'] = fit(st['kick'], -25)
    M['snare'] = fit(hp(st['snare'], 300), -29)
    M['bass'] = fit(eq(st['bass'], ('hp', 32, .8), ('pk', 260, 1, -2)), -20.5) * duck(n, k, 0.3, 0.03, 0.12)[:, None]
    M['keys'] = fit(tape(eq(chorus(st['keys'], 0.5, 1.8, 10, 0.5), ('hp', 110, .7), ('pk', 320, .9, -2.5), ('pk', 1900, .7, 3)), 0.5), -19.5)
    M['pad'] = fit(eq(widen(st['pad'], 1.5), ('hp', 160, .7)), -26)
    M['bells'] = fit(st['bells'], -24)
    M['shop'] = fit(st['shop'], -36)
    ech = pingpong(M['bells'] * 0.45 + M['shop'] * 0.8, s.beat * 0.75, 0.4, 2600, 350)
    hall = reverb(M['bells'] * 0.7 + M['keys'] * 0.28 + M['snare'] * 0.35 + M['shop'] * 1.4 + ech * 0.4, 2.6, 0.35, 0.03, 1.3, 41)
    x = sum(M.values()) + hall * 0.5 + ech * 0.6
    # fold the ring-out back over the first bars, then master three passes in a row and keep the middle one
    L = int(round(s.length * SR))
    loop = x[:L].copy()
    loop[:len(x) - L] += x[L:]
    y = master(np.concatenate([loop] * 3), -17, -2.0, 1.6, 0.35, 0.55, tilt=-0.35)
    one = SR
    y = y[L - one:2 * L + one]
    return y, {**report(s, M, k, [('a', 0, 8), ('b', 8, 16), ('c', 16, 24)]), 'loop': [one / SR, L / SR]}
