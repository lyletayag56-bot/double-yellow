"""Render, master and encode the soundtrack.

    python3 tools/audio/render.py [names...] [--out DIR] [--rate 112] [--no-mp3 | --encode-only]

WAVs go to --out (default: a temp folder), mp3s to assets/music. With no names every track is rendered, one process each.
"""
import argparse
import importlib
import json
import os
import subprocess
import sys
import tempfile
import time

os.environ.setdefault('NUMBA_NUM_THREADS', '1')
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import numpy as np  # noqa: E402
from scipy.io import wavfile  # noqa: E402

TRACKS = {  # name: (module, function, mp3 kbit/s)
    'lantern_longspan': ('tracks_lantern', 'longspan', 112),
    'lantern_greenwave': ('tracks_lantern', 'greenwave', 112),
    'lowtide_kettle': ('tracks_lowtide', 'kettle', 112),
    'lowtide_salt': ('tracks_lowtide', 'salt', 112),
    'gravel_dontcut': ('tracks_gravel', 'dontcut', 112),
    'gravel_flatovercrest': ('tracks_gravel', 'flatovercrest', 112),
    'garage': ('tracks_lowtide', 'garage', 112),
}
MUSIC = os.path.join(HERE, '..', '..', 'assets', 'music')


def encode(wav, mp3, rate):
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-c:a', 'libmp3lame', '-b:a', f'{rate}k', '-joint_stereo', '1', '-compression_level', '0', '-ar', '44100', '-map_metadata', '-1', '-id3v2_version', '0', '-write_id3v1', '0', mp3], check=True)


def render(name, out, rate, mp3=True):
    from synth import SR, lufs, true_peak
    mod, fn, kbps = TRACKS[name]
    t0 = time.time()
    res = getattr(importlib.import_module(mod), fn)()
    x, info = res if isinstance(res, tuple) else (res, {})
    wav = os.path.join(out, name + '.wav')
    r = np.random.default_rng(0)
    d = (r.random(x.shape) - r.random(x.shape)) / 32768
    wavfile.write(wav, SR, np.clip(np.round((x + d) * 32767), -32768, 32767).astype(np.int16))
    np.savez_compressed(os.path.join(out, name + '_info.npz'), info=json.dumps({k: v for k, v in info.items() if not isinstance(v, np.ndarray)}), **{k: v for k, v in info.items() if isinstance(v, np.ndarray)})
    print(f'{name}: {len(x) / SR:.2f} s, {lufs(x):.2f} LUFS, true peak {20 * np.log10(true_peak(x)):.2f} dBTP, {time.time() - t0:.0f} s', flush=True)
    if mp3:
        os.makedirs(MUSIC, exist_ok=True)
        encode(wav, os.path.join(MUSIC, name + '.mp3'), rate or kbps)


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('names', nargs='*')
    ap.add_argument('--out', default=os.path.join(tempfile.gettempdir(), 'dy-music'))
    ap.add_argument('--rate', type=int, default=0)
    ap.add_argument('--no-mp3', action='store_true')
    ap.add_argument('--encode-only', action='store_true', help='encode WAVs already in --out')
    ap.add_argument('--jobs', type=int, default=2, help='the busiest track needs about 6 GB while mixing')
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    names = a.names or list(TRACKS)
    if a.encode_only:
        os.makedirs(MUSIC, exist_ok=True)
        for q in names:
            encode(os.path.join(a.out, q + '.wav'), os.path.join(MUSIC, q + '.mp3'), a.rate or TRACKS[q][2])
    elif len(names) == 1:
        render(names[0], a.out, a.rate, not a.no_mp3)
    else:
        procs, todo = [], list(names)
        while procs or todo:
            while todo and len(procs) < a.jobs:
                procs.append(subprocess.Popen([sys.executable, __file__, todo.pop(0), '--out', a.out, '--rate', str(a.rate)] + (['--no-mp3'] if a.no_mp3 else [])))
            procs = [p for p in procs if p.poll() is None]
            time.sleep(0.3)
