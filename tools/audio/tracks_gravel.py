"""Gravel Radio: drum and bass and breakbeat with dirt under its nails. All original."""
import numpy as np
from instruments import *  # noqa: F401,F403


def axe(n, notes, gain=9.0, tone=0.6, pick=0.5, seed=0, **k):
    """Lead guitar played as one line: sustained string tone, pick attack, vibrato that arrives late, valve amp."""
    k = {'glide': 0.028, 'vib': 0.32, 'vib_rate': 5.6, 'vib_delay': 0.16, 'a': 0.004, 'd': 0.5, 's': 0.82, 'r': 0.05, **k}
    f, e, age = voice_line(n, notes, **k)
    t = np.arange(n) / SR
    x = 0.6 * saw(f, n, 0.13) + 0.4 * pulse(f, n, 0.3 + 0.08 * np.sin(TAU * 0.4 * t + seed), 0.5)
    x = svf(x, np.clip(f * 4.5 + 2600 * np.exp(-age / 0.12), 300, 9000), 0.7, 'lp')
    x += pick * hp(noise(n, 90 + seed), 1800) * np.exp(-age / 0.004)
    y = amp(x * e * 0.35, gain, tone, True, 3.0)
    return y * np.clip(e * 3, 0, 1)


def kit(s, bars, kicks, snares, hats, grp='brk', swing_late=0.0, vel=1.0, seed=0):
    """A drummer rather than a grid: two-bar strings of kick, snare and hat hits with ghost notes, all in one room."""
    K = lambda v, i: kick(62, 175, 0.01, 0.035, 0.03, 0.07, 0.26, 0.7, 1.8) * 0.95
    SN = lambda v, i: snare(212, 0.65, 1.0, 0.095 if v > .6 else 0.055, 0.32, 0.85 if v > .6 else 0.3, 9500 if v > .6 else 5200, i % 4)
    H = lambda v, i: hat(0.032, 0.13, 8300, 0.6, i % 5)
    for i, b in enumerate(bars):
        s.drums(grp, K, [b], kicks[i % len(kicks)], 1.0 * vel, human=0.0025, log='kick')
        s.drums(grp, SN, [b], snares[i % len(snares)], 0.95 * vel, human=0.003, late=swing_late, log='snare')
        s.drums(grp, H, [b], hats[i % len(hats)], 0.42 * vel, 0.22, 0.003)


def dontcut():
    """'Don't Cut' by Loose Surface. 174 bpm, F minor, 100 bars.
    intro 0-8, build 8-16, riff 16-32, tune 32-48, breakdown 48-60, build 60-64, riff 64-80, tune 80-96, end 96-100."""
    s = Song(174, 100, swing=0.12, tail=3.0, seed=71)
    n, step = s.n, s.bar / 16
    riffs = list(range(16, 32)) + list(range(64, 80))
    tunes = list(range(32, 48)) + list(range(80, 96))
    drops = riffs + tunes
    # two bars to a chord in the tune, a darker four-bar turn under the riff
    long = [((53, 56, 60, 63, 67), 29), ((49, 56, 60, 63, 65), 37), ((51, 56, 60, 63, 67), 32), ((51, 55, 58, 65, 67), 39)]
    longb = long[:3] + [((52, 55, 58, 60, 67), 36)]
    dark = [((53, 56, 60, 65), 29), ((53, 56, 60, 65), 29), ((49, 53, 56, 65), 37), ((51, 55, 58, 63), 39)]

    def tchord(q):  # q: bar inside an eight-bar tune; the last bar turns to C7
        return longb[3] if q % 8 == 7 else long[(q % 8) // 2]

    # -- drums ---------------------------------------------------------------------------------------------------
    KC = lambda v, i: kick(55, 215, 0.009, 0.04, 0.045, 0.075, 0.3, 0.75, 2.4)
    SC = lambda v, i: snare(198, 0.8, 1.0, 0.12, 0.38, 0.9, 9000, i % 3) + 0.35 * mono(clap(i % 3, 1700, 0.07))[:n_of(0.38)]
    ks = ['x.........x.....', 'x.........x..4..', 'x.........x.....', 'x.....6...x.....']
    for i, b in enumerate(drops):
        last = b in (31, 47, 79, 95)
        s.drums('kick', KC, [b], ks[i % 4] if not last else 'x.........6.....', vary=0, log='kick')
        s.drums('snare', SC, [b], '....x.......x...' if not last else '....x.....7.x.7x', vary=.03, log='snare')
    kA = ['x..5......x.....', 'x.........x.6...', 'x..5......xx....', 'x.....6...x..5..']
    sA = ['....x..3.2..x..4', '.2..x..4.2..x.3.', '....x..3.3..x..5', '.3..x..4..3.x.46']
    hA = ['x.6.8.6.x.6.8.6.', 'x.6.8.65x.6.8.6.', 'x.6.8.6.x.6.8.6.', 'x.6.846.x.6.8464']
    kit(s, [b for b in drops], kA, sA, hA, vel=.9)
    s.drums('ride', lambda v, i: cymbal(0.3, 0.55, 620, 3, 0.35, 0.7), tunes + list(range(72, 80)), 'x...7...x...7...', 0.8, 0.3)
    s.drums('hats', lambda v, i: hat(0.016, 0.07, 10000, 0.45, i % 4), drops, '.4.5.4.5.4.5.4.5', 0.8, -0.25, 0.001)
    # intro: the break from another room, then closer; breakdown: half-time
    kit(s, range(2, 15), kA, sA, hA, 'far', vel=.9)
    for b in range(50, 60):
        s.drums('kick', KC, [b], 'x...............' if b % 2 == 0 else 'x.....5.........', vary=0, log='kick')
        if True:
            s.drums('snare', SC, [b], '........x.......', .9, log='snare')
            s.drums('hats', lambda v, i: hat(0.03, 0.12, 8800, 0.5, i % 4), [b], 'x...6...x...6.4.', .8, 0.2, 0.002)
    for b0, ln in ((8, 8), (60, 4)):
        for i in range(ln * 16 - 6):
            u = i / (ln * 16)
            gap = 8 if u < .25 else 4 if u < .5 else 2 if u < .8 else 1
            if i % gap == 0:
                s.put('roll', snare(190 + 110 * u, 0.5, 0.9, 0.06, 0.25, 0.8, 9000, i % 4), b0, i, .25 + .75 * u ** 1.3)
        s.put('fx', riser(s.bar * ln - step * 5, 300, 10000, b0, 0.7), b0, 0, 1.0)
    for b in (16, 24, 32, 40, 48, 64, 72, 80, 88, 96):
        s.put('crash', cymbal(1.0, 2.6, 380, b, 0.6), b, 0, 1, 0.25 * (-1) ** (b // 8))
        if b in (16, 32, 48, 64, 80):
            rev = cymbal(0.8, 1.8, 420, b + 2, 0.6)[::-1]
            add(s.stem('fx'), rev, b * s.bar * SR - len(rev), 0.6)
            s.put('fx', sweep_down(1.8, 9000, 300, b), b, 0, .7)
            s.put('boom', boom(43.65, 2.0, 0.5), b, 0, 1)

    # -- bass ------------------------------------------------------------------------------------------------------
    rA = [[(0, 2.5, 0, 420, 2.9), (3, 2.5, 0, 700, 5.8), (6, 3.4, 0, 1300, 5.8), (10, 1.6, 3, 900, 8.7), (12, 3.6, 0, 520, 11.6)],
          [(0, 5.4, 0, 600, 5.8), (6, 1.6, -2, 900, 2.9), (8, 3.4, 0, 1500, 8.7), (12, 1.7, 7, 800, 5.8), (14, 1.7, 6, 1100, 5.8)],
          [(0, 2.5, 0, 500, 2.9), (3, 2.5, 0, 800, 5.8), (6, 3.4, 0, 1700, 8.7), (10, 1.6, 4, 900, 5.8), (12, 3.6, 0, 600, 11.6)],
          [(0, 5.4, 0, 800, 11.6), (6, 1.6, 0, 1200, 5.8), (8, 3.4, 0, 1900, 5.8), (12, 1.7, -3, 900, 8.7), (14, 1.7, -11, 1300, 8.7)]]
    for i, b in enumerate(riffs):
        root = dark[i % 4][1]
        for j, (st, ln, iv, cut, rate) in enumerate(rA[i % 4]):
            m = root + iv
            alt = b >= 72 or (24 <= b < 32)
            s.put('reese', reese(m + 12, ln * step, cut * (1.25 if alt else 1), .7 if j % 2 else 1.1, rate, 3.4, 0.22 if alt else 0.3, 0, .02, j % 3, 0.3), b, st, 1.0)
            s.put('sub', fade(sine(float(hz(m)), n_of(ln * step)) * adsr(n_of(ln * step), ln * step - .02, .004, .1, .95, .02), .003, .012), b, st, 1.0)
    for i, b in enumerate(tunes):
        r = tchord(i % 8)[1]
        for st, ln, iv in ((0, 5.6, 0), (6, 3.6, 0), (10, 5.6, 0)) if i % 2 == 0 else ((0, 5.6, 0), (6, 3.6, 0), (10, 2.6, 0), (13, 2.6, 7 if r < 36 else -5)):
            s.put('reese', reese(r + 12 + iv, ln * step, 700, .5, 1.45, 2.6, 0.2, 0, .03, i % 3, 0.1), b, st, .8)
            s.put('sub', fade(sine(float(hz(r + iv)), n_of(ln * step)) * adsr(n_of(ln * step), ln * step - .02, .004, .1, .95, .02), .003, .012), b, st, 1.0)
    for i in range(12):
        r = tchord(i)[1] if i < 11 else 36
        s.put('sub', fade(sine(float(hz(r)), n_of(s.bar * .97)) * adsr(n_of(s.bar * .97), s.bar * .9, .02, .3, .85, .06), .01, .02), 48 + i, 0, .8)

    # last word: two bars of the riff's rhythm on one note, then let it ring
    for q, (b, st, ln) in enumerate(((96, 0, 5.5), (96, 6, 3.5), (96, 10, 5.5), (97, 0, 2.6), (97, 3, 2.6), (97, 6, 9), (98, 0, 22))):
        iv = (0, 0, 3, 0, 5, 3, 0)[q]
        s.put('sub', fade(sine(float(hz(29 + iv)), n_of(ln * step)) * adsr(n_of(ln * step), ln * step - .05, .004, .1, .9, .05), .003, .02), b, st, 1.0)
        s.put('reese', reese(41 + iv, ln * step, 1500 - 150 * q, .8, 5.8, 3.4, .28, 0, .05, q % 3, .3), b, st, 1.0)
        s.put('kick', KC(1, 0), b, st, 1)
        s.hits['kick'].append(s.t(b, st))
        s.put('snare', SC(1, q), b, st, .9)
        if q in (2, 5, 6):
            s.put('crash', cymbal(1.0, 2.6, 380, q, 0.6), b, st, .8, .2)
        for sd in (0, 1):
            for j, iw in enumerate((0, 7, 12)):
                s.put('chug' + 'LR'[sd], string(41 + iv + iw, step * ln, .9, 2.6, .35, .14, 0.0, .05, sd * 5 + j), b, st, .9, 0, sd * .008)

    # -- guitars: the riff, with an octave double and a chug underneath -----------------------------------------------
    riff = [(0, 2.8, 65, .95), (3, 2.8, 68, .9), (6, 1.9, 70, .95), (8, 1.4, 71, .9), (10, 1.8, 70, .85), (12, 1.8, 68, .85), (14, 1.9, 65, .9),
            (16, 5.4, 72, 1), (22, 1.9, 70, .85), (24, 3.5, 68, .9), (28, 1.8, 70, .85), (30, 1.8, 68, .85),
            (32, 2.8, 65, .95), (35, 2.8, 68, .9), (38, 1.9, 70, .95), (40, 1.4, 71, .9), (42, 1.8, 70, .85), (44, 1.8, 68, .85), (46, 1.9, 65, .9),
            (48, 2.8, 67, .95), (51, 2.8, 70, .9), (54, 3.8, 75, 1), (58, 1.9, 73, .9), (60, 2, 72, .9), (62, 1.8, 64, .95)]
    riff2 = riff[:19] + [(48, 2.8, 67, .95), (51, 2.8, 70, .9), (54, 3.8, 75, 1), (58, 1.9, 77, .95), (60, 3.6, 79, 1)]
    rl = [x for b in (16, 24, 64, 72) for q, h in ((0, riff), (4, riff2)) for x in s.notes(h, b + q, .96)]
    s.stems['riff'] = stereo(axe(n, rl, 10, 0.55, 0.6, 1, vib=0.18, vib_delay=0.2), -0.12)
    dbl = [(a + .006, d, m + 12, v) for a, d, m, v in rl if 23.9 * s.bar <= a < 32 * s.bar or a >= 71.9 * s.bar]
    s.stems['riff2'] = stereo(axe(n, dbl, 8, 0.8, 0.4, 2, vib=0.2, vib_delay=0.2), 0.3)
    for b in list(range(8, 16)) + list(range(60, 64)):
        for i in range(0, 16 if b != 63 else 10, 2):
            u = ((b - 8) * 16 + i) / 128 if b < 16 else .35 + ((b - 60) * 16 + i) / 100
            m = 41 if i % 8 != 6 else 44
            for sd, pn in ((0, -.7), (1, .7)):
                s.put('chug' + 'LR'[sd], string(m, step * 1.5, .8, 1.2, .4, .12, .8 - .5 * u, .02, sd * 3 + i % 4), b, i, .6 + .4 * u, 0, sd * .007)
                s.put('chug' + 'LR'[sd], string(m + 7, step * 1.5, .7, 1.2, .4, .12, .8 - .5 * u, .02, sd * 3 + i % 4 + 7), b, i, .5 + .4 * u, 0, sd * .007)
    for i, b in enumerate(tunes):
        r = tchord(i % 8)[1]
        g = r + 12 if r < 36 else r
        for st, ln in ((0, 5.8), (6, 3.8), (10, 5.8)):
            for sd in (0, 1):
                for q, iv in enumerate((0, 7, 12)):
                    s.put('chug' + 'LR'[sd], string(g + iv, step * ln, .85, 2.4, .35, .14, 0.05, .03, sd * 5 + q + st), b, st, .8 - .1 * q, 0, sd * .008)
    # -- the tune -----------------------------------------------------------------------------------------------------
    tune = [(0, 5.8, 72, .9), (6, 5.8, 77, .95), (12, 3.8, 79, .9), (16, 9.8, 80, 1), (26, 2.9, 79, .85), (29, 2.9, 77, .85),
            (32, 5.8, 77, .92), (38, 5.8, 73, .85), (44, 3.8, 75, .88), (48, 11.5, 77, .95), (60, 3.8, 75, .85),
            (64, 5.8, 75, .9), (70, 5.8, 80, .95), (76, 3.8, 82, .92), (80, 9.8, 84, 1), (90, 2.9, 82, .88), (93, 2.9, 80, .88),
            (96, 5.8, 79, .92), (102, 5.8, 82, .95), (108, 3.8, 79, .88), (112, 7.6, 76, .95), (120, 3.8, 79, .9), (124, 3.8, 82, .95)]
    mel = [x for b in (32, 40, 80, 88) for x in s.notes(tune, b, .98)] + [(s.t(98, 0), s.bar * 1.5, 77, 1)]
    s.stems['tune'] = stereo(axe(n, mel, 7, 0.7, 0.35, 3, glide=0.045, vib=0.36, r=0.09), -0.05)
    below = (68, 72, 75, 77, 75, 72, 73, 68, 72, 73, 72, 72, 75, 79, 80, 79, 75, 75, 79, 75, 72, 76, 79)
    har = [(a, d, m, v * .85) for b in (40, 80, 88) for (a, d, _, v), m in zip(s.notes(tune, b, .98), below)]
    s.stems['harm'] = stereo(axe(n, [(a + .008, d, m, v) for a, d, m, v in har], 7, 0.5, 0.3, 4, glide=0.045, vib=0.3, r=0.09), 0.5)
    # pads and glass: intro, breakdown, and glue behind the tune
    def bed(b0, bars, cut, rise, att, air, lvl):
        q = 0
        while q < bars:
            ln = 1 if q % 8 >= 6 else 2
            s.put('pad', pad(tchord(q)[0], s.bar * ln, cut + rise * q, att, 1.2 if ln == 2 else .6, 0.16, 0.4, 0.13, 5, (q // 2) % 3, 0.05, air), b0 + q, 0, lvl)
            q += ln
    bed(0, 16, 520, 65, 0.4, 0.2, 1)
    bed(48, 16, 900, 80, 0.3, 0.15, 1.1)
    for i, b in enumerate(tunes):
        if i % 2 == 0 or i % 8 == 7:
            s.put('pad', pad(tchord(i % 8)[0], s.bar * (1 if i % 8 >= 6 else 2), 1300, 0.03, 0.3, 0.17, 0.25, 0.2, 5, i % 3), b, 0, .85)
    for b in list(range(0, 16)) + list(range(48, 64)):
        c = tchord(b)[0]
        for i in range(0, 16, 1):
            if (i * 5 + b) % 8 in (3, 6):
                continue
            m = c[(i * 3 + (b % 2)) % 5] + (24 if i % 8 in (2, 5) else 12)
            s.put('glass', pluck(m, 0.1, .5 + .4 * (i % 4 == 0), 700 + 90 * min(b, 16), 3600, 0.06, 0.3, 'pulse', 0.05, 0.13, 0.05), b, i, .8, .7 * np.sin(i * 1.7 + b))
    for b0, sub_ in ((0, tune), (48, tune)):
        for st, ln, m, v in sub_:
            for q in (0, 12):
                s.put('keys', piano(m - q, ln * step * 1.1, round(v * (.75 if q else .9), 2), .8), b0, st, .8, .15 if q else -.15)

    # -- mix ------------------------------------------------------------------------------------------------------------
    k = [t for t in s.hits['kick']]
    sn = s.hits['snare']
    st, M = s.stems, {}
    hard, soft = duck(n, k, .82, .02, .07) * duck(n, sn, .45, .015, .06), duck(n, k, .4, .015, .07) * duck(n, sn, .35, .015, .06)
    M['kick'] = fit(st['kick'], -20.5)
    M['snare'] = fit(lp(eq(st['snare'], ('hp', 130, .7), ('pk', 205, 1.2, 3), ('pk', 4200, .8, 1.5)), 13500), -18.8)
    br = lp(eq(compress(drive(st['brk'] * 1.5, 1.4), -20, 4, .003, .06, makeup=3), ('hp', 110, .7), ('pk', 380, .9, -3), ('hs', 6500, .7, 0.5)), 14000)
    M['brk'] = fit(br + 0.25 * reverb(br, .35, .6, .002, .4, 51), -21.5)
    far = compress(drive(st['far'] * 1.5, 1.2), -20, 4, .003, .06, makeup=3)
    M['far'] = fit(svf(far + .5 * reverb(far, 1.4, .5, .01, 1.0, 52), s.curve([(0, 400), (2, 700), (8, 2600), (14, 9000), (16, 12000)]), .8, 'lp'), -22) * s.curve([(0, .4), (2, .7), (8, 1), (16, 1.2)])[:, None]
    M['hats'] = fit(lp(hp(st['hats'], 5500), 12500), -31.5)
    M['ride'] = fit(lp(hp(st['ride'], 3500), 13000), -31.5)
    M['crash'] = fit(hp(st['crash'], 900), -28)
    M['roll'] = fit(hp(st['roll'], 240), -21)
    M['fx'] = fit(hp(st['fx'], 220), -25)
    M['boom'] = fit(st['boom'], -21)
    M['bass'] = fit(lp(st['sub'], 160), -17.8) * hard[:, None]
    M['reese'] = fit(eq(widen(st['reese'], 1.3, 200), ('hp', 82, .7), ('pk', 135, .9, 3), ('pk', 700, .8, 1.5), ('lp', 7800, .7)), -18.4) * hard[:, None]
    gt = np.stack([amp(mono(st['chugL']), 7, .45), amp(mono(st['chugR']), 7.5, .5)], 1)
    M['chug'] = fit(eq(gt, ('hp', 130, .7), ('pk', 400, .9, -3)), -22.5) * soft[:, None]
    M['riff'] = fit(eq(st['riff'], ('hp', 200, .7), ('pk', 1700, .8, 2)), -18.5) * soft[:, None]
    M['riff2'] = fit(hp(st['riff2'], 380), -23.5) * soft[:, None]
    M['tune'] = fit(eq(st['tune'], ('hp', 260, .7), ('pk', 2100, .8, 1.5)), -18.4) * soft[:, None]
    M['harm'] = fit(hp(st['harm'], 280), -23) * soft[:, None]
    M['pad'] = fit(eq(widen(chorus_fx(st['pad']), 1.4), ('hp', 180, .7), ('pk', 400, .8, -2)), -24.5) * soft[:, None]
    M['glass'] = fit(hp(st['glass'], 500), -27)
    M['keys'] = fit(eq(st['keys'], ('hp', 200, .7), ('pk', 2600, .8, 2)), -22.5)
    ech = pingpong(M['tune'] * .28 + M['riff'] * .14 + M['riff2'] * .2 + M['glass'] * .5 + M['keys'] * .5, s.beat * .75, .42, 4200, 420)
    hall = reverb(M['tune'] * .28 + M['harm'] * .3 + M['riff'] * .10 + M['keys'] * .6 + M['glass'] * .5 + M['snare'] * .13 + M['crash'] * .4 + M['pad'] * .2 + ech * .35, 2.4, .5, .02, 1.3, 53)
    x = sum(M.values()) + (hall * .5 + ech * .75) * soft[:, None]
    x *= s.curve([(0, 1.05), (8, .95), (15.5, .95), (16, 1.0), (48, 1.0), (48.2, .85), (60, .9), (63.5, .9), (64, 1.04), (96, 1.06), (100, 1), (101.8, 0)])[:, None]
    for b in (15, 63):
        i, j = int(s.t(b, 11) * SR), int(s.t(b + 1, 0) * SR)
        x[i:j] *= (.08 + .92 * np.exp(-np.arange(j - i) / SR / .03))[:, None]
    # end: one last hit, everything else stops
    y = master(x, LOUD, PEAK, 1.8, .45, .6, width=1.1)
    return finish(y, s, k, 1.8), report(s, M, k, [('intro', 0, 8), ('build', 8, 16), ('riff', 16, 32), ('tune', 32, 48), ('breakdown', 48, 60), ('build 2', 60, 64), ('riff 2', 64, 80), ('tune 2', 80, 96), ('end', 96, 100)], mel)


def flatovercrest():
    """'Flat Over Crest' by Hex Wrench Choir. 168 bpm, E minor, 96 bars.
    intro 0-8, verse 8-24, chorus 24-40, bass break 40-48, half-time 48-56, climb 56-64, chorus 64-80, solo 80-92, end 92-96."""
    s = Song(168, 96, swing=0.10, tail=3.5, seed=83)
    n, step = s.n, s.bar / 16
    riff = [[(0, 2, 40, 'o'), (3, 1, 40, 'm'), (4, 1, 40, 'm'), (6, 2, 47, 'o'), (8, 1, 40, 'm'), (10, 2, 45, 'o'), (12, 1, 40, 'm'), (13, 1, 40, 'm'), (14, 2, 43, 'o')],
            [(0, 2, 42, 'o'), (3, 1, 40, 'm'), (4, 1, 40, 'm'), (6, 3.6, 40, 'o'), (10, 1, 40, 'm'), (11, 1, 40, 'm'), (12, 2, 38, 'o'), (14, 2, 39, 'o')]]
    chords = [40, 43, 45, 48, 40, 43, 50, 47]
    quality = {40: (0, 3, 7, 10), 43: (0, 4, 7, 11), 45: (0, 4, 7, 10), 48: (0, 4, 7, 11), 50: (0, 4, 7, 12), 47: (0, 4, 7, 10)}
    ch1, ch2 = list(range(24, 40)), list(range(64, 80))
    chs, solo_ = ch1 + ch2, list(range(80, 92))
    verse = list(range(8, 24))
    croot = lambda b: chords[(b - (24 if b < 40 else 64)) % 8]

    # -- guitars: one take hard left, another hard right ----------------------------------------------------------------
    def strum(b, st, ln, root, kind, v=1.0):
        for sd in (0, 1):
            if kind == 'm':
                notes, mute, brt = (root, root + 7), .72, .45
            else:
                notes, mute, brt = (root, root + 7, root + 12), 0.0, .33
            for q, m in enumerate(notes):
                s.put('gtr' + 'LR'[sd], string(m, step * ln * .96, round(v * (1 - .1 * q), 2), 2.6, brt, .11 + .03 * sd, mute, .025, sd * 7 + q + int(st) % 3), b, st, v, 0, sd * .009 + q * .002, .0015)

    for b in list(range(0, 4)) + list(range(4, 24)) + solo_:
        for st, ln, m, kd in riff[b % 2]:
            strum(b, st, ln, m, kd, 1.0 if kd == 'o' else .8)
    for b in chs:
        r = croot(b)
        for st, ln in ((0, 2.8), (3, 2.8), (6, 3.8), (10, 1.8), (12, 3.8)):
            strum(b, st, ln, r, 'o', .95 if st in (0, 6, 12) else .8)
    for b in range(44, 48):  # choked strings, scraped in rhythm
        for i, c in enumerate('x.55x.5.x.55x5x.'):
            if c != '.':
                strum(b, i, .5, 52, 'm', .4 if c == '5' else .7)
    climb = [40, 40, 42, 42, 43, 43, 45, 47]
    for b in range(56, 64):
        for i in range(0, 16 if b < 63 else 10, 2 if b < 60 else 1):
            strum(b, i, 1.0, climb[b - 56], 'm' if i % 8 else 'o', .55 + .05 * (b - 56) + (.1 if i % 4 == 0 else 0))
    ends = [(92, 0, 5), (92, 6, 1.5), (92, 10, 1.5), (92, 12, 3), (93, 0, 2), (93, 3, 2), (93, 6, 7), (94, 0, 1.5), (94, 2, 1.5), (94, 4, 1.5), (94, 6, 9)]
    for i, (b, st, ln) in enumerate(ends):
        strum(b, st, ln, (40, 43, 45, 47, 50, 48, 47, 43, 42, 38, 39)[i], 'o', 1)
    strum(95, 0, 26, 40, 'o', 1)

    # -- bass -----------------------------------------------------------------------------------------------------------
    def low(b, st, ln, m, v=1.0):
        m = m - 12 if m >= 40 else m
        s.put('bass', bass(m if m > 26 else m + 12, ln * step, round(v, 2), 420, 2600, .12, .2, .8, 2.2, .4, .02, .6), b, st, v, 0, .003, .002)
        s.put('grit', string(m if m > 26 else m + 12, ln * step, .9, 1.8, .3, .09, .1, .02, int(st) % 3), b, st, v, 0, .003, .002)
    for b in list(range(4, 24)) + list(range(40, 48)) + solo_:
        for st, ln, m, kd in riff[b % 2]:
            low(b, st, ln, m, 1.0 if kd == 'o' else .85)
    for b in chs:
        r = croot(b)
        for i in range(8):
            low(b, i * 2, 1.7, r + (12 if i in (3, 7) and b % 2 else 0), 1.0 if i % 4 == 0 else .82)
    for b in range(56, 64):
        for i in range(0, 16 if b < 63 else 10, 2):
            low(b, i, 1.6, climb[b - 56], .85)
    for i, (b, st, ln) in enumerate(ends):
        low(b, st, ln, (40, 43, 45, 47, 50, 48, 47, 43, 42, 38, 39)[i])
    low(95, 0, 20, 40)
    half = [(40, (52, 59, 62, 66, 67, 71)), (48, (48, 55, 59, 64, 67, 71)), (43, (43, 55, 59, 62, 66, 71)), (50, (42, 57, 62, 66, 69, 74))]
    for b in range(48, 56):
        s.put('bass', bass((half[(b - 48) % 4][0] - 12) if half[(b - 48) % 4][0] != 50 else 30, s.bar * .95, .8, 220, 300, .4, .1, .95, 1.3, .5, .05, .3), b, 0, .8)

    # -- drums ----------------------------------------------------------------------------------------------------------
    H8 = ['x.7.x.7.x.7.x.7.', 'x.7.x.75x.7.x.7.', 'x.7.x.7.x.75x.7.', 'x.7.x.7.x.7.x575']
    kit(s, [2, 3], ['................'], ['................'], H8, 'kit', .002)
    kit(s, list(range(4, 8)) + verse, ['x..x......x..x..', 'x..x..x...x.....', 'x..x......x..x..', 'x..x..x.6.x..6..'], ['....x..2.2..x..3', '....x..2.2..x.45', '....x.32.2..x..3', '....x..2.3..x.6x'], H8, 'kit', .002)
    kit(s, chs, ['x.x.......xx....', 'x.x...x...x...6.', 'x.x.......xx....', 'x.x...x.6.x.....'], ['....x..3....x..3', '....x..2.3..x..4', '....x..3....x..3', '....x..3.4.6x.xx'], ['x...x...x...x...'], 'kit', .002)
    s.drums('ride', lambda v, i: cymbal(.45, .8, 480, 6, .45, .5), chs, 'x.6.x.6.x.6.x.6.', .8, .3, .002)
    kit(s, range(40, 48), ['x..x......x..x..', 'x..x..x...x.....'], ['....x..3.3..x..4', '....x..3.4.3x.56'], H8, 'kit', .002)
    kit(s, range(52, 56), ['x.........5.....', 'x......5..x.....'], ['........x.......', '........x.....34'], ['x...7...x...7...'], 'kit', .002)
    kit(s, solo_, ['x..x..x.x.xx....', 'x.x...x...x..x..', 'x..x..x.x.xx....', '..x..x..x.x.....'], ['....x.3x.3..x.x5', '....x..x.4.xx..x', '....x.3x.3..x.x5', 'x..x..x..3.3x5xx'], ['x.8.x.8.x.8.x.8.', 'x.8.x.86x.8.x.8.'], 'kit', .001)
    for i, (b, st, ln) in enumerate(ends):
        s.put('kit', kick(62, 175, .01, .035, .03, .07, .26, .7, 1.8), b, st)
        s.put('kit', snare(212, .65, 1, .095, .32, .85, 9500, i % 4), b, st, .9)
        s.hits['kick'].append(s.t(b, st))
        if ln > 2:
            s.put('crash', cymbal(.9, 2.2, 400, 3 + i % 2, .6), b, st, .8, .3 * (-1) ** i)
    s.put('kit', kick(62, 175, .01, .035, .03, .07, .26, .7, 1.8), 95, 0)
    s.put('kit', snare(212, .65, 1, .11, .4, .85, 9500, 1), 95, 0)
    for b in range(56, 64):
        for i in range(0, 16 if b < 63 else 8, 4 if b < 58 else 2 if b < 61 else 1):
            s.put('toms', tom((98, 124, 152)[(i // 2 + b) % 3], .4, .12), b, i, .5 + .06 * (b - 56), (-.4, 0, .4)[(i // 2 + b) % 3])
        s.put('kit', kick(62, 175, .01, .035, .03, .07, .26, .7, 1.8), b, 0, .9)
        s.put('kit', kick(62, 175, .01, .035, .03, .07, .26, .7, 1.8), b, 8, .9)
        s.hits['kick'] += [s.t(b, 0), s.t(b, 8)]
    kit(s, range(56, 63), ['................'], ['................'], ['x.7.x.7.x.7.x.7.', 'x575x575x575x575'], 'kit', .002)
    for i in range(0, 58, 1):
        if i % (4 if i < 16 else 2 if i < 40 else 1) == 0:
            s.put('kit', snare(200 + i, .6, .9, .07, .28, .7, 8500, i % 4), 60, i, .22 + .55 * (i / 58) ** 1.4)
    for b in (23, 39, 79):
        for st, m in ((8, 170), (9, 170), (10, 140), (11, 140), (12, 112), (13, 112), (14, 92), (15, 92)):
            s.put('toms', tom(m, .4, .12), b, st, .85 if st % 2 == 0 else .6, (m - 130) / 90)
    for b in (4, 8, 16, 24, 28, 32, 36, 40, 52, 64, 68, 72, 76, 80, 84, 88, 95):
        s.put('crash', cymbal(1.0, 2.6, 380, b % 5, .6), b, 0, 1, .35 * (-1) ** (b // 4))
    for b in (24, 64, 80):
        rev = cymbal(.8, 1.7, 420, b + 2, .6)[::-1]
        add(s.stem('fx'), rev, b * s.bar * SR - len(rev), .7)
        s.put('fx', riser(s.bar * 2 - step * 2, 400, 9500, b, .6), b - 2, 0, .8 if b != 80 else .4)

    # -- lead guitars ------------------------------------------------------------------------------------------------------
    hook = [(0, 2.8, 76, .95), (3, 2.8, 79, .9), (6, 1.9, 81, .92), (8, 5.8, 83, 1), (14, 1.9, 81, .85),
            (16, 3.8, 79, .92), (20, 1.9, 78, .82), (22, 1.9, 79, .85), (24, 7.6, 74, .92),
            (32, 2.8, 76, .92), (35, 2.8, 78, .88), (38, 1.9, 79, .92), (40, 5.8, 81, .97), (46, 1.9, 79, .85),
            (48, 3.8, 79, .92), (52, 3.8, 76, .88), (56, 7.4, 74, .88),
            (64, 2.8, 76, .95), (67, 2.8, 79, .9), (70, 1.9, 81, .92), (72, 3.8, 83, 1), (76, 3.8, 86, 1),
            (80, 5.8, 86, 1), (86, 1.9, 83, .88), (88, 7.6, 79, .92),
            (96, 2.8, 78, .92), (99, 2.8, 81, .92), (102, 1.9, 83, .92), (104, 3.8, 81, .95), (108, 3.8, 78, .88),
            (112, 7.8, 75, .95), (120, 2.8, 78, .9), (123, 4.6, 83, .97)]
    below = (71, 76, 78, 79, 78, 74, 74, 74, 71, 73, 73, 76, 76, 76, 76, 72, 71, 71, 76, 78, 79, 83, 83, 79, 74, 74, 78, 78, 78, 74, 71, 75, 78)
    main = [x for b in (24, 32, 64, 72) for x in s.notes(hook, b, .97)]
    solo = [(0, 1.9, 88, 1), (2, 1.9, 86, .9), (4, 1.9, 83, .9), (6, 1.9, 86, .92), (8, 1.9, 83, .9), (10, 1.9, 81, .88), (12, 1.9, 79, .88), (14, 1.9, 81, .9),
            (16, 5.8, 83, 1), (22, 1.9, 81, .88), (24, 1.9, 79, .88), (26, 1.9, 78, .86), (28, 3.8, 76, .92),
            (32, 1.9, 79, .9), (34, 1.9, 81, .9), (36, 1.9, 83, .92), (38, 1.9, 86, .95), (40, 5.8, 88, 1), (46, 1.9, 90, .95),
            (48, 7.7, 91, 1), (56, 3.8, 90, .95), (60, 3.8, 86, .9)]
    solo += [(64 + i, .95, m, .9 + .1 * (i % 4 == 0)) for i, m in enumerate((88, 86, 83, 81, 86, 83, 81, 79, 83, 81, 79, 78, 81, 79, 78, 76))]
    solo += [(80, 3.8, 74, .9), (84, 3.8, 76, .92), (88, 7.6, 79, .97), (96, 2.8, 81, .95), (99, 2.8, 83, .95), (102, 1.9, 86, .95), (104, 3.8, 88, 1), (108, 3.8, 90, 1), (112, 5.8, 91, 1), (118, 1.9, 90, .95), (120, 7.6, 88, 1)]
    coda = [(0, 2.8, 76, .95), (3, 2.8, 79, .92), (6, 1.9, 81, .92), (8, 3.8, 83, 1), (12, 3.8, 86, 1), (16, 5.8, 86, 1), (22, 1.9, 83, .9), (24, 7.6, 79, .92),
            (32, 2.8, 78, .92), (35, 2.8, 81, .92), (38, 1.9, 83, .95), (40, 3.8, 86, 1), (44, 3.8, 90, 1), (48, 7.6, 87, 1), (56, 7.6, 90, 1)]
    calls = [(x[0] + 0, *x[1:]) for b in (12, 20) for x in s.notes([(40, 1.8, 76, .85), (42, 1.8, 79, .9), (44, 1.8, 78, .85), (46, 1.8, 74, .85), (48, 6, 76, .95), (56, 1.8, 71, .85), (58, 1.8, 74, .88), (60, 3.6, 78, .92)], b, .96)]
    last = [(s.t(95, 0), s.bar * 1.7, 88, 1)]
    allm = calls + main + s.notes(solo, 80, .98) + s.notes(coda, 88, .97) + last
    s.stems['lead'] = stereo(axe(n, allm, 8, .75, .45, 1, glide=.03, vib=.34, r=.07), -.22)
    har = [(a + .009, d, m, v * .9) for b in (32, 64, 72) for (a, d, _, v), m in zip(s.notes(hook, b, .97), below)] + [(a + .009, d, m, v * .9) for (a, d, _, v), m in zip(s.notes(coda, 88, .97), (71, 76, 78, 79, 83, 83, 79, 74, 74, 78, 79, 83, 86, 83, 87))] + [(s.t(95, 0) + .01, s.bar * 1.7, 83, .9)]
    s.stems['lead2'] = stereo(axe(n, har, 8, .6, .4, 2, glide=.03, vib=.3, vib_rate=5.2, r=.07), .5)

    # -- half-time: clean strings, held chords, the tune from far off ----------------------------------------------------------
    for b in range(48, 58):
        c = half[(b - 48) % 4][1]
        if b < 56:
            for i, q in enumerate((0, 2, 3, 4, 5, 4, 3, 2)):
                for sd, pn in ((0, -.45), (1, .45)):
                    s.put('clean', string(c[q] + (12 if c[q] < 50 else 0), step * 5, .75, 3.0, .28, .2, 0, .1, sd * 3, .2), b, i * 2, .9 if i % 4 == 0 else .7, pn, sd * .011, .002)
        s.put('pad', pad(c[1:5], s.bar, 700 + 120 * (b - 48), .3, .9, .15, .3, .1, 5, b % 3, .04, .1), b, 0)
    for b in chs:
        r = croot(b)
        s.put('pad', pad(tuple(r + 12 + q for q in quality[r]), s.bar, 1500, .02, .25, .16, .2, .1, 5, b % 2), b, 0, .8)
    far = [(0, 7.5, 76, .8), (8, 5.6, 79, .8), (14, 1.8, 78, .7), (16, 11, 76, .82), (28, 3.6, 74, .7), (32, 7.5, 74, .8), (40, 5.6, 71, .75), (46, 1.8, 74, .7), (48, 14, 78, .85),
           (64, 7.5, 76, .85), (72, 5.6, 83, .9), (78, 1.8, 81, .8), (80, 11, 79, .88), (92, 3.6, 78, .78), (96, 7.5, 79, .85), (104, 7.5, 74, .8), (112, 15, 78, .9)]
    s.stems['far'] = lead(n, s.notes(far, 48, .98), 'pulse', 900, 2000, .5, .15, 2, .08, 1.3, .5, glide=.07, vib=.28, a=.03, r=.2)

    # -- mix ---------------------------------------------------------------------------------------------------------------------
    k, sn = s.hits['kick'], s.hits['snare']
    st, M = s.stems, {}
    soft = duck(n, k, .35, .012, .06) * duck(n, [t for t in sn], .22, .01, .05)
    dr = compress(drive(st['kit'] * 1.5, 1.3), -19, 4, .004, .07, makeup=3)
    dr = eq(dr, ('hp', 38, .7), ('pk', 62, 1, 2), ('pk', 360, .9, -3.5), ('pk', 4800, .8, 2.5))
    M['kick'] = fit(dr + .30 * reverb(dr, .5, .65, .002, .5, 61, .6, 120), -16.6)
    M['toms'] = fit(st['toms'], -21)
    M['ride'] = fit(hp(st['ride'], 2800), -28)
    M['crash'] = fit(hp(st['crash'], 800), -25.5)
    M['fx'] = fit(hp(st['fx'], 220), -26)
    M['bass'] = fit(eq(lp(st['bass'], 900), ('hp', 36, .8), ('pk', 85, .9, 2), ('pk', 250, 1, -2)), -18.0) * duck(n, k, .55, .015, .06)[:, None]
    gr = amp(mono(st['grit']), 9, .4, True, 1.0)
    M['grit'] = fit(stereo(eq(gr, ('hp', 150, .7), ('pk', 900, .8, 3), ('lp', 3600, .7))), -23) * soft[:, None]
    gt = np.stack([amp(mono(st['gtrL']), 8, .5), amp(mono(st['gtrR']), 8.6, .6)], 1)
    gsc = s.curve([(0, .9), (3.9, .9), (4, 1), (23.9, 1), (24, .92), (40, .92), (64, .92), (80, .95), (96, 1)])
    band = s.curve([(0, 1), (3.75, 1), (4, 0), (96, 0)])[:, None]
    M['gtr'] = fit(eq(gt, ('hp', 105, .7), ('pk', 380, .9, -3), ('pk', 1600, .8, 1.5)) * (1 - band) + eq(gt, ('hp', 500, .7), ('lp', 2400, .7)) * band * 1.3, -18.2) * (soft * gsc)[:, None]
    M['lead'] = fit(eq(st['lead'], ('hp', 280, .7), ('pk', 2300, .8, 2)), -18.6) * soft[:, None]
    M['lead2'] = fit(eq(st['lead2'], ('hp', 300, .7)), -21.8) * soft[:, None]
    M['clean'] = fit(eq(chorus(compress(st['clean'], -22, 3, .004, .1), .8, 2, 8, .55), ('hp', 140, .7), ('pk', 3000, .8, 3)), -21)
    M['pad'] = fit(eq(widen(st['pad'], 1.5), ('hp', 200, .7), ('pk', 420, .8, -2)), -26)
    M['far'] = fit(st['far'], -22)
    ech = pingpong(M['lead'] * .26 + M['far'] * .5 + M['clean'] * .2, s.beat * .75, .4, 3800, 420)
    hall = reverb(M['lead'] * .24 + M['lead2'] * .26 + M['far'] * .7 + M['clean'] * .45 + M['toms'] * .35 + M['crash'] * .35 + ech * .35, 2.0, .5, .018, 1.2, 62)
    x = sum(M.values()) + (hall * .5 + ech * .75) * soft[:, None]
    x *= s.curve([(0, .9), (4, .88), (23.8, .88), (24, 1), (40, 1), (40.1, .9), (48, .85), (56, .82), (63.4, .95), (64, 1.04), (96, 1.06), (97.6, .8), (98.4, 0)])[:, None]
    i, j = int(s.t(63, 10.5) * SR), int(s.t(64, 0) * SR)
    x[i:j] *= (.1 + .9 * np.exp(-np.arange(j - i) / SR / .03))[:, None]
    y = master(x, LOUD, PEAK, 1.8, .5, .6, width=1.12)
    return finish(y, s, k, 2.4), report(s, M, k, [('intro', 0, 8), ('verse', 8, 24), ('chorus', 24, 40), ('bass brk', 40, 48), ('half', 48, 56), ('climb', 56, 64), ('chorus 2', 64, 80), ('solo', 80, 92), ('end', 92, 96)], main)
