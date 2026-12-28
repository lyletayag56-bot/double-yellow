"""Prepare the songs on the island's radio stations.

    python3 tools/audio/songs.py [names...] [--from DIR]

Reads tools/audio/songs.json. Originals are taken from DIR, or downloaded into it (default: a temp folder). Every song loses
the silence round it, comes out equally loud and becomes an MP3 in assets/music. Then src/audio/songs.js and
assets/music/CREDITS.md are written from the list. Needs ffmpeg and numpy.

To add a song: one entry in songs.json, then run this. Only take music whose licence allows use in a game and changes
(CC0 or CC BY), and keep the page it came from: the credits link to it.
"""
import argparse, json, math, os, re, subprocess, tempfile, urllib.request
from multiprocessing import Pool

import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'assets', 'music')
LUFS, PEAK, RATE = -14.0, 0.84, 44100
LICENCES = {
    'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/',
    'CC BY 3.0': 'https://creativecommons.org/licenses/by/3.0/',
    'CC0 1.0': 'https://creativecommons.org/publicdomain/zero/1.0/',
}


def loudness(path):
    log = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', path, '-map', '0:a:0', '-af', 'ebur128', '-f', 'null', '-'], capture_output=True, text=True).stderr
    return float(re.search(r'I:\s+(-?[\d.]+)', log[log.rindex('Summary:'):])[1])


def trimmed(path):
    """The song without silence at either end, and without anything that follows a long gap just before the end."""
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-map', '0:a:0', '-ac', '2', '-ar', str(RATE), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32).reshape(-1, 2)
    heard = np.where(np.abs(x).max(1) > 10 ** (-52 / 20))[0]
    w = RATE // 10
    loud = np.array([(x[i:i + w] ** 2).mean() > .006 ** 2 for i in range(0, len(x) - w, w)])
    on = np.where(loud)[0]
    late = [i for i, gap in zip(on, np.diff(on)) if gap > 30 and i * w > len(x) - 30 * RATE]
    last = (late[0] + 1) * w if late else heard[-1]
    x = x[max(0, heard[0] - int(.03 * RATE)):min(len(x), last + int(.25 * RATE))].copy()
    if np.sqrt((x[-int(.40 * RATE):-int(.25 * RATE)] ** 2).mean()) > .03:  # cut off while still loud: fade it out
        n = int(1.6 * RATE)
        x[-n:] *= np.clip(np.cos(np.linspace(0, math.pi / 2, n, dtype=np.float32)), 0, 1)[:, None] ** 1.5
    n = int(.012 * RATE)
    x[:n] *= np.linspace(0, 1, n, dtype=np.float32)[:, None]
    return x


def prepare(job):
    song, folder = job
    src, out = os.path.join(folder, song['file'] + '.mp3'), os.path.join(OUT, song['file'] + '.mp3')
    if not os.path.exists(src):
        with urllib.request.urlopen(song['source']) as r, open(src, 'wb') as f:
            f.write(r.read())
    x, gain = trimmed(src), LUFS - loudness(src)
    for _ in range(3):
        subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(RATE), '-ac', '2', '-i', '-', '-af',
                        f'volume={gain}dB,aresample={RATE * 4},alimiter=limit={PEAK}:attack=4:release=60:level=disabled,aresample={RATE}',
                        '-c:a', 'libmp3lame', '-q:a', '5', '-metadata', f'title={song["title"]}', '-metadata', f'artist={song["artist"]}',
                        '-metadata', f'copyright={song["licence"]}', '-metadata', f'comment={song["page"]}', out], input=x.tobytes(), check=True)
        got = loudness(out)
        if abs(got - LUFS) < .25:
            break
        gain += LUFS - got
    print(f'{song["file"]:22} {len(x) / RATE:6.1f} s {os.path.getsize(out) / 1e6:5.2f} MB {got:6.1f} LUFS')


def seconds(song):
    return round(float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', os.path.join(OUT, song['file'] + '.mp3')], capture_output=True, text=True).stdout), 1)


def write(songs):
    js = lambda v: json.dumps(v, ensure_ascii=False)
    stations = list(dict.fromkeys(s['station'] for s in songs))
    with open(os.path.join(ROOT, 'src', 'audio', 'songs.js'), 'w') as f:
        f.write('// The songs, by station. Written by tools/audio/songs.py from tools/audio/songs.json: change them there.\n')
        f.write(f'export const LICENCES = {js(LICENCES)};\nexport const SONGS = {{\n')
        for st in stations:
            f.write(f'  {st}: [\n')
            for s in songs:
                if s['station'] == st:
                    f.write(f'    {{ title: {js(s["title"])}, artist: {js(s["artist"])}, file: "assets/music/{s["file"]}.mp3", seconds: {seconds(s)}, licence: {js(s["licence"])}, page: {js(s["page"])}' + (f', credit: {js(s["credit"])}' if s.get('credit') else '') + ' },\n')
            f.write('  ],\n')
        f.write('};\n')
    with open(os.path.join(OUT, 'CREDITS.md'), 'w') as f:
        f.write('# Music credits\n\nEvery song on the island\'s radio stations was made by independent artists who let everybody use their work, games included.\n'
                'All of it comes from the [Free Music Archive](https://freemusicarchive.org/). Thank you!\n\n| Song | Artist | Licence |\n|---|---|---|\n')
        for s in songs:
            f.write(f'| [{s["title"]}]({s["page"]}) | {s.get("credit") or s["artist"]} | [{s["licence"]}]({LICENCES[s["licence"]]}) |\n')
        f.write('\nChanges made to every song: silence at the start and the end cut off, loudness evened out, converted to a smaller MP3.\n'
                'The artists have no connection with this game and do not endorse it.\n\nThis page is written by `tools/audio/songs.py`.\n')


if __name__ == '__main__':
    a = argparse.ArgumentParser()
    a.add_argument('names', nargs='*')
    a.add_argument('--from', dest='folder')
    a = a.parse_args()
    songs = json.load(open(os.path.join(ROOT, 'tools', 'audio', 'songs.json')))
    folder = a.folder or os.path.join(tempfile.gettempdir(), 'double-yellow-songs')
    os.makedirs(folder, exist_ok=True)
    with Pool(4) as pool:
        pool.map(prepare, [(s, folder) for s in songs if not a.names or s['file'] in a.names], chunksize=1)
    write(songs)
