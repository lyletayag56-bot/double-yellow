"""Lantern FM 98.6: bright house and synth-pop. All notes, sounds and arrangements are original."""
import numpy as np
from instruments import *  # noqa: F401,F403


def longspan():
    """'Longspan' by Pier Eleven. 122 bpm, E major, 72 bars.
    intro 0-8, verse 8-16, build 16-20, drop 20-36, breakdown 36-44, build 44-48, second drop 48-64, outro 64-72."""
    s = Song(122, 72, swing=0.06, tail=2.5, seed=11)
    n, ALL = s.n, range(72)
    drops = list(range(20, 36)) + list(range(48, 64))

    # -- harmony ----------------------------------------------------------------------------------------------
    A, B, Gs, Cs, E = (61, 64, 68, 71), (63, 66, 71, 73), (63, 66, 68, 71), (61, 64, 68, 75), (59, 64, 68, 71)
    chorus = [(A, 33), (B, 35), (Gs, 32), (Cs, 37), (A, 33), (B, 35), (E, 40), (E, 40)]
    verse = [((61, 64, 68, 71), 37), ((59, 63, 66, 71), 39), ((59, 64, 68, 71), 40), ((57, 61, 64, 71), 33)]
    chord = lambda b: verse[b % 4] if (b < 20) else chorus[(b - 20) % 8] if b < 36 else chorus[(b - 36) % 8] if b < 48 else chorus[(b - 48) % 8] if b < 64 else verse[b % 4]

    # -- drums ------------------------------------------------------------------------------------------------
    K = lambda v, i: kick(48, 205, 0.012, 0.05, 0.055, 0.1, 0.4, 0.45, 2.0)
    kick_bars = [b for b in ALL if not (b < 4 or b in (19, 47) or 36 <= b < 44 or b >= 71)]
    s.drums('kick', K, kick_bars, 'x...x...x...x...', vary=0.0, log='kick')
    s.drums('kick', K, [71], 'x...............', vary=0.0, log='kick')
    s.drums('clap', lambda v, i: clap(i % 3, 1450, 0.12) + 0.45 * stereo(snare(192, 0.5, 0.7, 0.09, 0.4, 0.5)), [b for b in kick_bars if b >= 8], '....x.......x...')
    s.drums('hats', lambda v, i: hat(0.024, 0.1, 9000, 0.5, i % 4), [b for b in ALL if b >= 2 and not (36 <= b < 44) and b < 70], '4.2.4.3.4.2.4.35', 0.8, 0.18, 0.0012)
    s.drums('hats', lambda v, i: hat(0.13, 0.3, 8200, 0.45, 7 + i % 2), [b for b in kick_bars if b >= 4 and b < 68], '..x...x...x...x.', 0.95, -0.12)
    s.drums('perc', lambda v, i: shaker(0.03, 0.1, 6200, i % 5), [b for b in ALL if 8 <= b < 36 or 46 <= b < 68], '2538253825382539', 0.8, -0.35, 0.002)
    s.drums('perc', lambda v, i: tamb(0.2, i % 3), drops, '....7.......7..4', 0.6, 0.4)
    s.drums('perc', lambda v, i: conga(232 if i % 16 in (3, 10) else 174, 0.25, 0.35, i % 2), [b for b in ALL if 4 <= b < 16 or 24 <= b < 36 or 52 <= b < 68], '...6..4...7..5..', 0.55, 0.45, 0.002)
    s.drums('ride', lambda v, i: cymbal(0.35, 0.7, 520, 3, 0.35, 0.8), range(48, 64), '..x...x...x...x.', 0.5, 0.25)
    for b in (20, 28, 36, 48, 56, 64):
        s.put('crash', cymbal(1.1, 3.0, 340, b, 0.55), b, 0, 0.9, 0.2 if b % 16 else -0.2)
    # fills: a tumbling pair of toms and a snare flourish at phrase ends
    for b in (15, 27, 35, 55, 63):
        for st, m, v in ((10, 190, .7), (11, 190, .5), (12, 150, .9), (13.5, 128, .7), (14, 128, .9), (15, 100, .8)):
            s.put('perc', tom(m, 0.4, 0.12), b, st, v * 0.8, (m - 145) / 120)
    # builds: snare roll that doubles up twice
    for b0 in (16, 44):
        for b in range(4):
            step = [4, 2, 2, 1][b]
            for st in np.arange(0, 16 if b < 3 else 12, step):
                u = (b * 16 + st) / 64
                s.put('roll', snare(180 + 90 * u, 0.45, 0.8, 0.07, 0.3, 0.7, 9000, int(st) % 4), b0 + b, st, 0.25 + 0.75 * u)
        s.put('fx', riser(s.bar * 4 - s.beat, 350, 9500, b0, 0.5), b0, 0, 0.9)
        s.put('fx', cymbal(1.2, 1.9, 400, b0 + 1)[::-1], b0 + 4, 0, 0.0)
    for b in (8, 20, 36, 48, 64):
        rev = cymbal(0.9, 2.0, 380, b + 9, 0.6)[::-1]
        add(s.stem('fx'), rev, (b * s.bar) * SR - len(rev), 0.55)
        s.put('fx', sweep_down(2.4, 8000, 300, b), b, 0, 0.6)
    for b in (20, 36, 48):
        s.put('boom', boom(41.2, 2.4, 0.55), b, 0, 0.8)

    # -- bass: answers the kick, jumps the octave --------------------------------------------------------------
    for b in ALL:
        if b < 8 or 18 <= b < 20 or 36 <= b < 48 or b >= 70:
            continue
        r = chord(b)[1]
        main = b in drops
        r = r - 12 if r >= 40 and main else r
        pat = [(2, 1.4, 0, 1), (5, .9, 0, .8), (6, 1.4, 12, .9), (10, 1.4, 0, 1), (13, .9, 0, .8), (14, 1.5, 12, .95)] if main else [(2, 1.6, 0, 1), (6, 1.6, 0, .9), (10, 1.6, 0, 1), (14, 1.6, 12, .8)]
        if b % 4 == 3 and main:
            nxt = chord(b + 1)[1] if b + 1 < 72 else r
            nxt = nxt - 12 if nxt >= 40 else nxt
            pat = pat[:4] + [(12, .9, 7, .8), (13, .9, 10 if chord(b)[1] == 37 else 7, .85), (14, .9, 12, .9), (15, .9, nxt - r - 1 if nxt > r else nxt - r + 2, .8)]
        for st, ln, iv, v in pat:
            s.put('bass', bass(r + iv, ln * s.bar / 16, v, 240, 1700 if main else 900, 0.13, 0.22, 0.75, 1.6), b, st, v)

    # -- chord stabs: 3-3-4 pulse, the filter opens over the song ----------------------------------------------
    hitp = [(0, 2.2, 1), (3, 2.0, .85), (6, 2.6, .95), (10, 1.4, .8), (12, 2.4, .9)]
    for b in ALL:
        if b >= 70 or 36 <= b < 44:
            continue
        c = chord(b)[0]
        main = b in drops
        cut = 420 + 60 * b if b < 16 else 700 + 900 * ((b - 16) / 4) if b < 20 else 900 if main else 600 + 700 * (b - 44) / 4 if b < 48 else 900 - 80 * (b - 64)
        for st, ln, v in (hitp if (main or b >= 4) else hitp[:3]):
            s.put('stab', stab(tuple(c) + ((c[0] + 12,) if main else ()), ln * s.bar / 16, v, float(cut), 5200 if main else 1500 + 120 * b if b < 20 else 2600, 0.2, 0.1, 0.17, 5, 0.1, 0.55, seed=b % 2), b, st, v)
        if main and b % 2:
            s.put('stab', stab(tuple(c), 1.2 * s.bar / 16, .7, 900.0, 4200, 0.14, 0.1, 0.17, 5, 0.1, 0.5), b, 15, .7)

    # -- arpeggio: quick glassy plucks, runs up and folds back --------------------------------------------------
    for b in ALL:
        if not (b < 20 or 40 <= b < 48 or 56 <= b < 68) or 8 <= b < 12:
            continue
        c = list(chord(b)[0])
        up = [c[0] + 12, c[1] + 12, c[2] + 12, c[3] + 12, c[1] + 24, c[3] + 12, c[2] + 12, c[1] + 12]
        for i in range(16):
            if i % 16 in (7, 13):
                continue
            v = .55 + .35 * (i % 4 == 0) + .1 * (i % 3 == 0)
            s.put('arp', pluck(up[(i * 3 + b) % 8 if b % 2 else i % 8], 0.11, round(v, 2), 700, 4200 + (1500 if b >= 40 else 0), 0.07, 0.25, 'pulse', 0.06, 0.16, 0.05), b, i, v, 0.55 * (1 if i % 2 else -1))

    # -- the hook ----------------------------------------------------------------------------------------------
    hook = [(0, 3, 80, .9), (3, 3, 83, .95), (6, 2, 85, 1), (8, 4, 83, .95), (12, 2, 80, .8), (14, 2, 78, .8),
            (16, 6, 78, .95), (22, 2, 76, .75), (24, 2, 78, .8), (26, 5, 75, .9),
            (32, 3, 78, .9), (35, 3, 80, .9), (38, 2, 83, 1), (40, 4, 80, .95), (44, 2, 78, .8), (46, 2, 75, .8),
            (48, 6, 76, .95), (54, 2, 75, .75), (56, 2, 76, .8), (58, 5, 80, .95),
            (64, 3, 80, .9), (67, 3, 83, .95), (70, 2, 85, 1), (72, 4, 83, .95), (76, 2, 80, .8), (78, 2, 78, .8),
            (80, 3, 78, .9), (83, 3, 80, .9), (86, 2, 83, .95), (88, 4, 85, 1), (92, 4, 83, .95),
            (96, 6, 88, 1), (102, 2, 87, .85), (104, 2, 83, .85), (106, 5, 80, .9),
            (112, 3, 80, .85), (115, 3, 78, .85), (118, 9, 76, .95)]
    alt = hook[:19] + [(58, 3, 83, .95), (61, 3, 85, .9)] + hook[20:31] + [(96, 3, 88, 1), (99, 3, 90, 1), (102, 6, 92, 1), (108, 2, 90, .8), (110, 2, 88, .8), (112, 3, 87, .9), (115, 3, 83, .85), (118, 9, 88, .95)]
    line_ = []
    for b, h in ((20, hook), (28, hook), (48, hook), (56, alt)):
        line_ += s.notes(h, b, 0.93)
    ld = lead(n, line_, 'saw', 1700, 4200, 0.35, 0.12, 5, 0.13, 1.1, 0.7, glide=0.035, vib=0.16, s=0.8, r=0.1)
    low = lead(n, [(a, d, m - 12, v) for a, d, m, v in line_], 'pulse', 1100, 2600, 0.3, 0.12, 2, 0.08, 1.2, 0.4, glide=0.03, vib=0.1, s=0.75, r=0.08)
    s.stems['lead'] = ld + 0.5 * low
    # breakdown: the same tune, small and close, over held chords
    for st, ln, m, v in hook:
        s.put('bells', vibes(m, ln * s.bar / 16 * 1.4, v * 0.8, 4.6, 1.3, 0.7), 36, st, v, 0.15 * np.sin(m))
    for i in range(8):
        c, r = chorus[i]
        s.put('pad', pad(tuple(c) + (r + 12,), s.bar * 0.98, 700 + 130 * i, 0.25, 0.7, 0.13, 0.25, 0.1, 5, 1, 0.04, 0.12), 36 + i, 0)
        for st, ln, v in ((0, 6, .8), (6, 5, .55), (11, 5, .6)):
            for k, m in enumerate(c):
                s.put('keys', piano(m, ln * s.bar / 16, round(v * (.8 + .1 * k), 2), 0.9), 36 + i, st, v, (k - 1.5) * 0.22, 0.006 * k)
        s.put('keys', piano(r, s.bar * 0.95, .7, 0.8), 36 + i, 0, .9)
    for i in range(4):
        c, r = chorus[i]
        s.put('pad', pad(tuple(c) + (r + 12,), s.bar * 0.98, 1100 + 500 * i, 0.1, 0.5, 0.15, 0.2, 0.1, 5, 2), 44 + i, 0, 1.1)
    # drop pads glue the stabs; piano joins the second drop with its own off-beat figure
    for b in drops:
        c, r = chord(b)
        s.put('pad', pad(tuple(c), s.bar * 0.99, 1500, 0.02, 0.25, 0.16, 0.2, 0.13, 5, b % 2), b, 0, 0.8)
        if b >= 48:
            for st, ln, v in ((2, 1.4, .8), (4, 1.2, .7), (7, 2, .95), (10, 1.2, .8), (13, 2.4, .9)):
                for k, m in enumerate((c[0], c[1], c[2], c[3], c[0] + 12)):
                    s.put('keys', piano(m, ln * s.bar / 16, round(v * .95, 2), 1.15), b, st, v * 0.8, (k - 2) * 0.2)
    for b in list(range(8)) + list(range(16, 20)) + list(range(64, 71)):
        s.put('pad', pad(chord(b)[0], s.bar * 0.99, 800, 0.05, 0.4, 0.15, 0.25, 0.1, 5, b % 2, 0.05, 0.25), b, 0, 0.9)
    for b0 in (16, 44):
        for b in range(4):
            for q in ((14,) if b < 2 else (6, 14) if b == 2 else (2, 6, 10)):
                s.put('shout', shout(208, 0.3, 'ey', b), b0 + b, q, 0.7 + 0.1 * b)
    for b in (23, 27, 31, 51, 55, 59):
        s.put('shout', shout(208, 0.34, 'oh' if b % 8 == 7 else 'ey', b % 3), b, 14, 0.9)
    # intro and verse counter-line, a short pulse call that leaves room
    call = [(0, 2, 76, .8), (3, 2, 75, .75), (6, 5, 71, .9), (22, 2, 71, .7), (24, 2, 73, .8), (27, 4, 75, .9), (32, 2, 76, .85), (35, 2, 78, .8), (38, 5, 80, .95), (54, 2, 78, .75), (56, 2, 76, .8), (59, 4, 73, .85)]
    calls = [x for b in (8, 12, 64) for x in s.notes(call, b, 0.9)]
    s.stems['call'] = lead(n, calls, 'pulse', 900, 2400, 0.25, 0.2, 2, 0.07, 1.2, 0.6, glide=0.02, vib=0.12, r=0.12)
    for i, m in enumerate((64, 71, 76, 80, 83, 88)):
        s.put('bells', vibes(m, 3.5, 0.7, 4.2, 2.2, 0.6), 71, i * 0.35, 0.8, (i - 2.5) * 0.25)
    s.put('pad', pad((52, 59, 64, 68, 71), 1.2, 1400, 0.01, 1.6, 0.14, 0.1, 0.1, 5, 0), 71, 0, 0.9)

    # -- mix --------------------------------------------------------------------------------------------------
    k = s.hits['kick']
    pump, soft = duck(n, k, 0.78, 0.03, 0.15), duck(n, k, 0.45, 0.02, 0.12)
    st = s.stems
    M = {}
    M['kick'] = fit(st['kick'], -17.6)
    M['clap'] = fit(eq(st['clap'], ('hp', 180, .7), ('pk', 1200, .9, 1.5)), -22.5)
    M['hats'] = fit(lp(hp(st['hats'], 5000), 13500), -29)
    M['perc'] = fit(lp(hp(st['perc'], 160), 14000), -28)
    M['ride'] = fit(hp(st['ride'], 3000), -33)
    M['crash'] = fit(hp(st['crash'], 900), -29)
    M['roll'] = fit(hp(st['roll'], 220), -22)
    M['fx'] = fit(hp(st['fx'], 200), -27)
    M['boom'] = fit(st['boom'], -21)
    M['shout'] = fit(eq(st['shout'], ('hp', 300, .7)), -25)
    M['bass'] = fit(eq(st['bass'], ('hp', 32, .8), ('pk', 100, 1, 1), ('pk', 320, 1, -2.5)), -16.8) * pump[:, None]
    M['stab'] = fit(eq(widen(chorus_fx(st['stab']), 1.35), ('hp', 190, .7), ('pk', 380, .9, -2.5), ('hs', 6000, .7, 1.5)), -19.6) * pump[:, None]
    M['pad'] = fit(eq(widen(st['pad'], 1.4), ('hp', 170, .7), ('pk', 420, .8, -2)), -25.5) * pump[:, None]
    M['keys'] = fit(eq(compress(st['keys'], -20, 3, .004, .12), ('hp', 150, .7), ('pk', 350, .9, -2), ('pk', 2600, .8, 2)), -21.8) * soft[:, None]
    M['arp'] = fit(eq(st['arp'], ('hp', 420, .7)), -26) * soft[:, None]
    M['bells'] = fit(st['bells'], -23.5)
    M['lead'] = fit(eq(st['lead'], ('hp', 260, .7), ('pk', 2400, .8, 2), ('hs', 8000, .7, 1)), -18.6) * soft[:, None]
    M['call'] = fit(eq(st['call'], ('hp', 240, .7)), -22.5) * soft[:, None]
    # spaces
    ech = pingpong(M['lead'] * 0.32 + M['call'] * 0.42 + M['arp'] * 0.4 + M['bells'] * 0.45, s.beat * 0.75, 0.42, 5200, 380)
    hall = reverb(M['lead'] * 0.30 + M['call'] * 0.35 + M['stab'] * 0.16 + M['bells'] * 0.75 + M['keys'] * 0.38 + M['arp'] * 0.3 + M['crash'] * 0.4 + M['shout'] * 0.7 + ech * 0.4, 2.6, 0.55, 0.022, 1.3, 4)
    room = reverb(M['clap'] * 0.42 + M['perc'] * 0.35 + M['hats'] * 0.12 + M['roll'] * 0.35, 0.7, 0.7, 0.006, 0.6, 5)
    wet = (hall * 0.5 + ech * 0.8) * duck(n, k, 0.5, 0.03, 0.17)[:, None] + room * 0.5
    x = sum(M.values()) + wet
    # filtered intro and outro
    f = s.curve([(0, 900), (4, 3000), (7.5, 19000), (8, 20000), (66, 20000), (71, 2600), (72, 1800)])
    x = svf(x, f, 0.75, 'lp') * s.curve([(0, .95), (4, .85), (8, .74), (15.9, .78), (16, .74), (19.7, .8), (20, 1.0), (36, 1.0), (36.1, .95), (44, .8), (47.7, .84), (48, 1.05), (63.9, 1.05), (64.1, .9), (72, .85), (73.2, 0)])[:, None]
    # one beat of air before each drop
    for b in (19, 47):
        i, j = int(s.t(b, 12.4) * SR), int(s.t(b + 1, 0) * SR)
        x[i:j] *= (0.12 + 0.88 * np.exp(-np.arange(j - i) / SR / 0.03))[:, None]
    y = master(x, LOUD, PEAK, 1.7, 0.3, 0.6, width=1.15)
    return finish(y, s, k, 1.2), report(s, M, k, [('intro', 0, 8), ('verse', 8, 16), ('build', 16, 20), ('drop 1', 20, 36), ('break', 36, 44), ('build 2', 44, 48), ('drop 2', 48, 64), ('outro', 64, 72)], line_)


def greenwave():
    """'Green Wave' by Saffron Relay. 118 bpm, B minor to D major, last chorus up a tone. 70 bars.
    intro 0-4, verse 4-12, lift 12-16, chorus 16-32, verse 32-40, bridge 40-48, lift 48-52, chorus 52-68, end 68-70."""
    s = Song(118, 70, swing=0.10, tail=2.5, seed=23)
    n, step = s.n, s.bar / 16
    Bm, E9, G, Fs, F7 = (57, 62, 66, 69), (56, 62, 66, 71), (59, 62, 66, 69), (59, 61, 64, 66), (58, 61, 64, 66)
    verse = [(Bm, 35), (Bm, 35), (E9, 28), (E9, 28), (G, 31), (G, 31), (Fs, 30), (F7, 30)]
    lift = [((59, 62, 64, 67), 40), ((61, 64, 66, 69), 42), ((62, 66, 69, 71), 43), ((62, 64, 67, 69), 33)]
    chor = [((62, 66, 69, 74), 38), ((61, 64, 69, 73), 37), ((59, 62, 66, 69), 35), ((62, 64, 67, 71), 31), ((62, 66, 69, 74), 42), ((62, 67, 71, 74), 43), ((62, 64, 69, 74), 45), ((61, 64, 66, 70), 46)]
    brid = [((62, 67, 71, 74), 31), ((61, 64, 69, 73), 33), ((61, 64, 66, 69), 30), ((59, 62, 66, 69), 35), ((62, 67, 71, 74), 31), ((61, 64, 69, 73), 33), ((59, 62, 66, 69), 35), ((61, 64, 69, 73), 33)]
    up = lambda c, k: (tuple(m + k for m in c[0]), c[1] + k)

    def chord(b):
        if b < 4:
            return verse[0] if b < 2 else verse[4] if b == 2 else verse[7]
        if b < 12:
            return verse[b - 4]
        if b < 16:
            return lift[b - 12]
        if b < 32:
            return chor[(b - 16) % 8]
        if b < 40:
            return verse[b - 32]
        if b < 48:
            return brid[b - 40]
        if b < 52:
            return up(lift[b - 48], 0) if b < 51 else ((64, 66, 69, 71), 35)
        return up(chor[(b - 52) % 8], 2) if b < 68 else ((64, 68, 71, 76), 40)
    chs = list(range(16, 32)) + list(range(52, 68))
    ver = list(range(4, 12)) + list(range(32, 40))

    # -- drums: four on the floor, a snare with its reverb cut short, sixteenth hats ---------------------------
    K = lambda v, i: kick(52, 190, 0.012, 0.045, 0.045, 0.085, 0.34, 0.55, 1.9)
    SN = lambda v, i: snare(204, 0.6, 0.95, 0.13, 0.45, 0.6, 8600, i % 3)
    foot = [b for b in range(70) if b >= 2 and not 40 <= b < 48 and b not in (15, 51, 69)]
    s.drums('kick', K, foot, 'x...x...x...x...', vary=0, log='kick')
    s.drums('kick', K, [b for b in foot if b % 4 == 3], '..........6.....', vary=0, log='kick')
    s.drums('kick', K, range(40, 48), 'x.........x.....', vary=0, log='kick')
    s.drums('kick', K, (15, 51), 'x.....x.........', vary=0, log='kick')
    s.drums('kick', K, (69,), 'x...............', vary=0, log='kick')
    s.drums('snare', SN, [b for b in foot if b >= 4], '....x.......x...')
    s.drums('snare', SN, range(40, 48), '........x.......')
    s.drums('clap', lambda v, i: clap(i % 3, 1250, 0.09), chs, '....x.......x...')
    s.drums('hats', lambda v, i: hat(0.02, 0.09, 9300, 0.5, i % 4), [b for b in range(70) if b < 68 and not 40 <= b < 44], '5232523252325233', 0.85, 0.2, 0.0012)
    s.drums('hats', lambda v, i: hat(0.11, 0.26, 8600, 0.4, 8), [b for b in foot if b >= 4 and b < 68], '..x...x...x...x.', 0.85, -0.1)
    s.drums('perc', lambda v, i: rim(1450, 0.09, i % 2), ver, '...5..5....5..4.', 0.6, -0.4, 0.002)
    s.drums('perc', lambda v, i: tamb(0.18, i % 3), chs, '..5...5...5...5.', 0.7, 0.42)
    s.drums('perc', lambda v, i: conga(262 if i % 8 == 3 else 196, 0.3, 0.3, i % 2), range(32, 40), '..5..73...5..74.', 0.55, 0.38, 0.002)
    for b in (3, 11, 31, 39, 67):
        for st, m in ((8, 176), (9, 176), (10, 148), (11, 148), (12, 122), (13, 122), (14, 96), (15, 96)):
            if b in (11, 39) and st < 12:
                continue
            s.put('toms', tom(m, 0.45, 0.13), b, st, .95 if st % 2 == 0 else .6, (m - 136) / 90)
    for b in (15, 51):
        for st in range(8, 16):
            s.put('snare', SN(1, st), b, st, 0.3 + 0.085 * (st - 8))
    for b in (4, 16, 24, 32, 40, 52, 60, 68):
        s.put('crash', cymbal(1.0, 2.8, 360, b, 0.55), b, 0, 0.9, 0.25 * (-1) ** (b // 4))
    for b in (16, 40, 52):
        rev = cymbal(0.9, 1.9, 420, b + 3, 0.6)[::-1]
        add(s.stem('fx'), rev, b * s.bar * SR - len(rev), 0.6)
        s.put('fx', riser(s.bar * 2 - 0.02, 500, 9000, b, 0.0), b - 2, 0, 0.5)
        s.put('fx', sweep_down(2.0, 7000, 300, b), b, 0, 0.5)

    # -- bass: a talkative riff in the verse, straight octaves in the chorus -----------------------------------
    r1 = {0: (0, 0, 12, 10, 3, 5, 7, 10), 2: (0, 0, 12, 10, 4, 5, 7, 10), 4: (0, 0, 12, 11, 4, 7, 9, 11), 6: (0, 0, 12, 10, 5, 7, 10, 5)}
    r2 = {1: (0, 0, 12, 7, 5, 3, 2, -2), 3: (0, 0, 12, 7, 5, 4, 2, 3), 5: (0, 0, 12, 9, 7, 4, 2, -1), 7: (0, 0, 12, 10, 7, 4, 0, 4)}
    t1, t2 = ((0, 1.8), (3, .8), (4, 1.4), (6, .9), (10, 1.6), (12, .9), (13, 1.4), (15, .9)), ((0, 1.8), (3, .8), (4, 1.4), (7, 1.6), (10, .9), (11, .9), (12, 1.6), (14, 1.8))
    acc = (1, .7, .95, .7, .9, .75, .9, .75)
    slap = lambda m, ln, v: bass(m, ln * step, v, 330, 2700, 0.09, 0.32, 0.55, 1.9, 0.36, 0.025, 0.5)
    for b in [2, 3] + ver:
        k = (b - (4 if b < 32 else 32)) % 8 if b >= 4 else (0 if b == 2 else 7)
        iv, tm = (r1[k], t1) if k % 2 == 0 else (r2[k], t2)
        for (st, ln), q, v in zip(tm, iv, acc):
            s.put('bass', slap(verse[k][1] + q, ln, v), b, st, v)
    for b in list(range(12, 16)) + list(range(48, 52)) + chs + [68]:
        r = chord(b)[1]
        r = r - 12 if r > 43 else r
        for i in range(8 if b not in (15, 51, 68) else 4 if b != 68 else 1):
            o = 12 if i % 2 else 0
            if b in chs and b % 2 and i == 7:
                nr = chord(b + 1)[1] if b < 67 else 40
                nr = nr - 12 if nr > 43 else nr
                o = nr - r + (-2 if nr > r else 2)
            s.put('bass', slap(r + o, 1.5 if b != 68 else 8, .95 if i % 2 == 0 else .85), b, i * 2, .95 if i % 2 == 0 else .8)
    for b in range(40, 48):
        r = chord(b)[1]
        for st, ln, q in ((0, 8, 0), (10, 2.5, 0), (13, 2.5, 7 if b % 2 else 12)):
            s.put('bass', bass(r + q, ln * step, .85, 260, 700, 0.3, 0.15, 0.9, 1.4), b, st, .9)

    # -- guitar: clipped sixteenths, two strings at a time ------------------------------------------------------
    strum = 'x..5.x4..x.5x.4.'
    for b in ver + list(range(12, 16)) + list(range(48, 51)) + chs:
        c = [m + 12 for m in chord(b)[0]]
        pat = strum if b in ver else 'x.6.x.6.x.6.x.68'
        for i, ch in enumerate(pat):
            if ch == '.':
                continue
            v = 1.0 if ch == 'x' else int(ch) / 10
            for q, m in enumerate(c[1:4] if i % 8 < 4 else c[0:3]):
                s.put('gtr', string(m, step * (1.1 if ch == 'x' else 0.6), round(.55 + .45 * v, 2), 1.4, 0.3, 0.16, 0.62 if ch == 'x' else 0.9, 0.02, q), b, i, v, 0.45, q * 0.004)

    # -- chords ------------------------------------------------------------------------------------------------
    for b in chs + list(range(12, 16)) + list(range(48, 52)):
        c = chord(b)[0]
        ups = b in chs
        for i in range(8 if b not in (15, 51) else 4):
            v = (1, .6, .7, .95, .6, .7, .95, .65)[i]
            cut = 900 if ups else 500 + 350 * ((b - 12) % 36 + i / 8)
            s.put('stab', stab(c, 1.55 * step, v, float(round(cut)), 4600 if ups else 2600, 0.13, 0.12, 0.14, 5, 0.06, 0.6, seed=b % 2), b, i * 2, v)
        s.put('pad', pad(c, s.bar * 0.99, 1500 if ups else 1000, 0.04, 0.3, 0.15, 0.2, 0.12, 5, b % 3), b, 0, 0.9)
    for b in range(4):
        s.put('pad', pad(chord(b)[0], s.bar * 0.99, 700 + 350 * b, 0.05, 0.3, 0.15, 0.2, 0.12, 5, 1, 0.1, 0.2), b, 0, 1.0)
        for i in range(16):
            c = chord(b)[0]
            s.put('arp', pluck(c[(i * 3) % 4] + 12 * (1 + (i % 8 >= 4)), 0.1, .7 if i % 4 else .9, 500 + 300 * b, 3000 + 600 * b, 0.08, 0.3, 'pulse', 0.06, 0.16, 0.05), b, i, 0.8, 0.5 * (-1) ** i)
    for b in range(40, 48):
        s.put('pad', pad(chord(b)[0] + (chord(b)[1] + 24,), s.bar * 0.99, 1000 + 90 * (b - 40), 0.15, 0.6, 0.16, 0.3, 0.1, 5, b % 2, 0.05, 0.12), b, 0, 1.15)
        for st, ln, v in ((0, 5, .8), (6, 4, .6), (12, 3, .55)):
            for q, m in enumerate(chord(b)[0]):
                s.put('keys', epiano(m, ln * step, v, 0.6, 0.5), b, st, 0.8, (q - 1.5) * 0.25, q * 0.007)
    for b in ver:
        if b >= 32:  # second verse answers with brassy pushes
            for st, ln, v in ((2, 1.2, .8), (5, 2.4, 1)) if b % 2 == 0 else ((2, 1.2, .8), (5, 1.2, .8), (8, 3, 1)):
                s.put('stab', stab(chord(b)[0], ln * step, v, 700.0, 4200, 0.16, 0.12, 0.1, 5, 0.06, 0.6), b, st, v * 0.8)
        for st, ln, v in ((0, 3, .7), (7, 4, .6)):
            for q, m in enumerate(chord(b)[0]):
                s.put('keys', epiano(m, ln * step, v, 0.55, 0.6), b, st, 0.8, (q - 1.5) * 0.25, q * 0.006)
    for b in chs:
        c = chord(b)[0]
        for i in range(16):
            if i % 4 == 3 and b % 2:
                continue
            m = (c[0] + 12, c[2] + 12, c[3] + 12, c[1] + 24)[(i * 3 + b) % 4]
            s.put('arp', pluck(m, 0.1, .65 + .25 * (i % 4 == 0), 800, 4600, 0.07, 0.25, 'pulse', 0.06, 0.14, 0.05), b, i, .8, 0.6 * (-1) ** i)

    # -- tunes -------------------------------------------------------------------------------------------------
    hook = [(0, 2, 78, .95), (2, 2, 78, .8), (4, 3, 81, 1), (7, 3, 78, .9), (10, 2, 76, .8), (12, 4, 74, .85),
            (16, 6, 76, .95), (22, 2, 74, .75), (24, 2, 73, .8), (26, 5, 69, .85),
            (32, 2, 74, .95), (34, 2, 74, .8), (36, 3, 78, 1), (39, 3, 74, .9), (42, 2, 73, .8), (44, 4, 71, .85),
            (48, 6, 74, .9), (54, 2, 71, .75), (56, 2, 74, .85), (58, 5, 76, .95),
            (64, 2, 78, .95), (66, 2, 78, .8), (68, 3, 81, 1), (71, 3, 83, 1), (74, 2, 81, .9), (76, 4, 78, .9),
            (80, 6, 79, .95), (86, 2, 78, .8), (88, 2, 76, .85), (90, 5, 74, .9),
            (96, 3, 76, .85), (99, 3, 78, .9), (102, 2, 79, .95), (104, 4, 78, .9), (108, 4, 76, .85),
            (112, 3, 76, .85), (115, 10, 73, .9)]
    below = (74, 74, 78, 74, 73, 69, 73, 71, 69, 64, 71, 71, 74, 71, 69, 66, 71, 67, 71, 71, 74, 74, 78, 78, 78, 74, 74, 74, 71, 71, 69, 74, 74, 74, 69, 66, 70)
    solo = [(0, 4, 74, .8), (4, 4, 76, .85), (8, 6, 78, .9), (14, 2, 79, .85), (16, 8, 81, 1), (24, 3, 79, .85), (27, 3, 78, .85), (30, 2, 76, .8),
            (32, 6, 76, .9), (38, 2, 73, .75), (40, 7, 69, .85), (48, 3, 71, .8), (51, 3, 73, .85), (54, 2, 74, .85), (56, 3, 78, .95), (59, 3, 76, .85), (62, 2, 74, .85),
            (64, 6, 79, .95), (70, 2, 78, .8), (72, 4, 76, .85), (76, 4, 74, .85), (80, 3, 76, .85), (83, 3, 78, .9), (86, 2, 79, .9), (88, 6, 81, 1), (94, 2, 83, .95),
            (96, 10, 86, 1), (106, 2, 85, .85), (108, 2, 83, .85), (110, 2, 81, .85), (112, 4, 81, .9), (116, 4, 78, .85), (120, 7, 76, .85)]
    rise = [(0, 6, 71, .8), (8, 6, 74, .85), (16, 6, 73, .8), (24, 6, 76, .9), (32, 6, 74, .85), (40, 6, 78, .95), (48, 7, 79, 1), (56, 3, 78, .9)]
    rise2 = rise[:6] + [(48, 7, 81, 1), (56, 3, 78, .9)]
    riff = [(2, 1, 78, .8), (4, 2, 76, .85), (7, 1, 74, .8), (10, 4, 71, .9), (18, 1, 78, .8), (20, 2, 76, .85), (23, 1, 74, .8), (26, 2, 76, .85), (29, 3, 74, .85)]
    riffE = [(2, 1, 78, .8), (4, 2, 76, .85), (7, 1, 74, .8), (10, 4, 68, .9), (18, 1, 78, .8), (20, 2, 80, .85), (23, 1, 78, .8), (26, 5, 76, .9)]
    main = [x for b in (16, 24) for x in s.notes(hook, b, .92)] + [(a, d, m + 2, v) for b in (52, 60) for a, d, m, v in s.notes(hook, b, .92)] + [(s.t(68, 0), s.bar * 1.2, 88, 1)]
    harm = [(a, d, m, v * .8) for (a, d, _, v), m in zip(s.notes(hook, 24, .92), below)] + [(a, d, m + 2, v * .8) for b in (52, 60) for (a, d, _, v), m in zip(s.notes(hook, b, .92), below)] + [(s.t(68, 0), s.bar * 1.2, 83, .8)]
    s.stems['lead'] = lead(n, main, 'pulse', 1500, 4200, 0.3, 0.15, 2, 0.11, 1.2, 0.55, glide=0.04, vib=0.2, s=0.82, r=0.09)
    s.stems['harm'] = lead(n, harm, 'saw', 1300, 3000, 0.3, 0.1, 3, 0.12, 1.1, 0.8, glide=0.04, vib=0.14, s=0.8, r=0.09)
    s.stems['solo'] = lead(n, s.notes(solo, 40, .95), 'pulse', 1100, 3200, 0.4, 0.25, 2, 0.1, 1.6, 0.4, glide=0.06, vib=0.26, s=0.85, r=0.14)
    s.stems['call'] = lead(n, s.notes(rise, 12, .95) + s.notes(rise2, 48, .95), 'saw', 1000, 2200, 0.3, 0.1, 3, 0.1, 1.1, 0.7, glide=0.05, vib=0.12, r=0.12)
    for b in (4, 8, 32, 36):
        for st, ln, m, v in (riff if b % 8 == (4 if b < 32 else 0) else riffE[:0] + [(a, d, (71 if m == 71 else m) if a < 16 else m, v) for a, d, m, v in riff]):
            s.put('pluck', pluck(m, ln * step, v, 900, 4200, 0.12, 0.35, 'pulse', 0.05, 0.3, 0.06), b, st, v, -0.2)
    for b in (6, 34):
        for st, ln, m, v in riffE:
            s.put('pluck', pluck(m, ln * step, v, 900, 4200, 0.12, 0.35, 'pulse', 0.05, 0.3, 0.06), b, st, v, 0.2)

    # -- mix ---------------------------------------------------------------------------------------------------
    k = s.hits['kick']
    pump, soft = duck(n, k, 0.6, 0.025, 0.12), duck(n, k, 0.3, 0.02, 0.1)
    st, M = s.stems, {}
    M['kick'] = fit(st['kick'], -18.4)
    M['snare'] = fit(eq(st['snare'], ('hp', 120, .7), ('pk', 210, 1, 1.5)), -21.2)
    M['clap'] = fit(hp(st['clap'], 400), -26.5)
    M['toms'] = fit(st['toms'], -21.5)
    M['hats'] = fit(lp(hp(st['hats'], 5000), 13500), -29)
    M['perc'] = fit(lp(hp(st['perc'], 180), 14000), -29.5)
    M['crash'] = fit(hp(st['crash'], 900), -29)
    M['fx'] = fit(hp(st['fx'], 250), -29)
    M['bass'] = fit(eq(st['bass'], ('hp', 34, .8), ('pk', 90, .8, 1.5), ('pk', 300, 1, -2), ('pk', 900, .8, 2)), -16.2) * pump[:, None]
    M['gtr'] = fit(chorus(eq(amp(st['gtr'], 1.4, 0.8), ('hp', 330, .7), ('pk', 2600, .8, 3)), 0.7, 1.6, 7, 0.4, 2), -25)
    M['stab'] = fit(eq(widen(chorus_fx(st['stab']), 1.3), ('hp', 200, .7), ('pk', 400, .9, -2)), -21.8) * pump[:, None]
    M['pad'] = fit(eq(widen(st['pad'], 1.4), ('hp', 190, .7), ('pk', 450, .8, -2)), -24.5) * pump[:, None]
    M['keys'] = fit(eq(chorus(st['keys'], 0.8, 1.6, 8, 0.4), ('hp', 160, .7), ('pk', 1800, .8, 2)), -24)
    M['arp'] = fit(eq(st['arp'], ('hp', 450, .7)), -26.8) * soft[:, None]
    M['pluck'] = fit(st['pluck'], -23.5)
    M['lead'] = fit(eq(chorus(st['lead'], 0.55, 1.5, 8, 0.35), ('hp', 260, .7), ('pk', 2200, .8, 2)), -18.8) * soft[:, None]
    M['harm'] = fit(eq(widen(st['harm'], 1.5), ('hp', 300, .7)), -23.5) * soft[:, None]
    M['solo'] = fit(eq(chorus(st['solo'], 0.5, 1.4, 8, 0.3), ('hp', 240, .7)), -20)
    M['call'] = fit(eq(st['call'], ('hp', 240, .7)), -21.5) * soft[:, None]
    gate = np.zeros(n)  # the snare's room is slammed shut after an eighth note
    for bar in [b for b in foot if b >= 4] + list(range(40, 48)):
        for q in ((4, 12) if bar not in range(40, 48) else (8,)):
            a = int(s.t(bar, q) * SR)
            m = int((step * (3.0 if bar not in range(40, 48) else 5.0)) * SR)
            gate[a:a + m] = 1
    gate = np.convolve(gate, np.hanning(600) / np.hanning(600).sum(), 'same')
    big = reverb(M['snare'] + 0.5 * M['toms'] + 0.6 * M['clap'], 2.2, 0.75, 0.004, 1.0, 8) * (0.12 + 0.88 * gate)[:, None]
    ech = pingpong(M['lead'] * 0.3 + M['solo'] * 0.4 + M['call'] * 0.35 + M['pluck'] * 0.45 + M['arp'] * 0.3, s.beat * 0.75, 0.4, 4800, 380)
    hall = reverb(M['lead'] * 0.26 + M['harm'] * 0.3 + M['solo'] * 0.42 + M['call'] * 0.35 + M['stab'] * 0.12 + M['keys'] * 0.35 + M['pluck'] * 0.3 + M['arp'] * 0.25 + M['crash'] * 0.4 + M['gtr'] * 0.2 + ech * 0.35, 2.1, 0.55, 0.02, 1.2, 6)
    x = sum(M.values()) + big * 0.36 + (hall * 0.5 + ech * 0.8) * duck(n, k, 0.35, 0.02, 0.14)[:, None]
    x *= s.curve([(0, .8), (4, .82), (12, .82), (15.9, .9), (16, 1.0), (32, 1.0), (32.1, .84), (40, .84), (48, .84), (51.9, .92), (52, 1.05), (70, 1.05), (71.2, 0)])[:, None]
    for b in (15, 51):
        i, j = int(s.t(b, 14) * SR), int(s.t(b + 1, 0) * SR)
        x[i:j] *= (0.2 + 0.8 * np.exp(-np.arange(j - i) / SR / 0.025))[:, None]
    y = master(x, LOUD, PEAK, 1.7, 0.3, 0.6, width=1.15)
    return finish(y, s, k, 1.2), report(s, M, k, [('intro', 0, 4), ('verse', 4, 12), ('lift', 12, 16), ('chorus', 16, 32), ('verse 2', 32, 40), ('bridge', 40, 48), ('lift 2', 48, 52), ('chorus 2', 52, 68), ('end', 68, 70)], main)
