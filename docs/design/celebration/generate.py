import array
import json
import math
from pathlib import Path
import subprocess
import tempfile
import wave

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / 'public/celebration'
OUT.mkdir(parents=True, exist_ok=True)
PREVIEWS = ROOT / 'docs/design/celebration/previews'
PREVIEWS.mkdir(parents=True, exist_ok=True)


def run(*args):
    subprocess.run(args, check=True, stdout=subprocess.DEVNULL)


def verify(path, codec, duration):
    info = json.loads(subprocess.check_output([
        'ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', str(path),
    ]))
    assert info['streams'][0]['codec_name'] == codec, path
    assert abs(float(info['format']['duration']) - duration) < 0.15, path


def pixels(path):
    width, height = map(int, subprocess.check_output([
        'ffprobe', '-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', str(path),
    ], text=True).strip().split(','))
    data = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', str(path), '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'])
    return width, height, data


def alpha_box(path):
    width, height, data = pixels(path)
    alpha = data[3::4]
    rows = [y for y in range(height) if max(alpha[y * width:(y + 1) * width]) > 127]
    columns = [x for x in range(width) if max(alpha[x::width]) > 127]
    return columns[0], rows[0], columns[-1] + 1, rows[-1] + 1


def extract(sheet, bounds, pad=4):
    # Keep the largest connected character plus its antialiased edge; drop neighboring cells.
    width, height, data = sheet
    x0, y0, x1, y1 = max(0, bounds[0] - pad), max(0, bounds[1] - pad), min(width, bounds[2] + pad), min(height, bounds[3] + pad)
    w, h = x1 - x0, y1 - y0
    crop = bytearray(b''.join(data[((y0 + y) * width + x0) * 4:((y0 + y) * width + x1) * 4] for y in range(h)))
    solid = [crop[i * 4 + 3] > 127 for i in range(w * h)]
    seen, body = set(), []
    for start in range(w * h):
        if not solid[start] or start in seen:
            continue
        seen.add(start)
        group = [start]
        for i in group:
            x = i % w
            for n in (i - w, i + w, i - 1 if x else -1, i + 1 if x < w - 1 else -1):
                if 0 <= n < w * h and solid[n] and n not in seen:
                    seen.add(n)
                    group.append(n)
        if len(group) > len(body):
            body = group
    keep = set()
    for i in body:
        x, y = i % w, i // w
        for dy in range(-3, 4):
            for dx in range(-3, 4):
                if 0 <= x + dx < w and 0 <= y + dy < h:
                    keep.add((y + dy) * w + x + dx)
    for i in range(w * h):
        if i not in keep:
            crop[i * 4:i * 4 + 4] = b'\0\0\0\0'
    # Spread body color outward so scaling and lossy compression do not mix black into the edge.
    # Pixels inside the character keep their original color.
    known = set(body)
    for _ in range(8):
        ring = {}
        for i in known:
            x = i % w
            for n in (i - w, i + w, i - 1 if x else -1, i + 1 if x < w - 1 else -1):
                if 0 <= n < w * h and n not in known:
                    ring.setdefault(n, []).append(i)
        for n, near in ring.items():
            for channel in range(3):
                crop[n * 4 + channel] = sum(crop[i * 4 + channel] for i in near) // len(near)
        known |= ring.keys()
    xs, ys = [i % w for i in body], [i // w for i in body]
    return w, h, bytes(crop), (min(xs), min(ys), max(xs) + 1, max(ys) + 1)


# Runtime frames come straight from the generated sheet. The 512px normalized frames only fix the position.
CANVAS = (640, 720)
FRAME = 2.5 * 252 / 512
manifest = json.loads((ROOT / 'docs/design/celebration/action-frames/manifest.json').read_text())

with tempfile.TemporaryDirectory() as temp:
    temp = Path(temp)
    for pose in ['reward', 'league']:
        source = ROOT / f'docs/design/celebration/action-frames/{pose}'
        assert len(list(source.glob('*.png'))) == 16
        target = PREVIEWS / f'otter-{pose}.gif'
        movie = temp / f'{pose}.mov'
        frames = temp / pose
        frames.mkdir()
        run('ffmpeg', '-v', 'error', '-y', '-framerate', '8', '-i', str(source / '%02d.png'),
            '-vf', 'scale=252:252:flags=lanczos,format=rgba,pad=256:288:2:18:color=black@0,format=argb',
            '-an', '-c:v', 'qtrle', str(movie))
        run('ffmpeg', '-v', 'error', '-y', '-i', str(movie), '-filter_complex',
            '[0:v]split[a][b];[a]palettegen=reserve_transparent=1:stats_mode=diff[p];'
            '[b][p]paletteuse=dither=bayer:bayer_scale=3:alpha_threshold=128',
            '-loop', '0', str(target))
        verify(target, 'gif', 2)
        sheet = pixels(ROOT / f'docs/design/celebration/action-frames/{pose}-sheet.png')
        for index, bounds in enumerate(manifest[pose]['sourceBounds'], 1):
            w, h, crop, body = extract(sheet, bounds)
            left, top, right, bottom = alpha_box(source / f'{index:02d}.png')
            scale = (bottom - top) / (body[3] - body[1]) * FRAME
            x = round(5 + (left + right) / 2 * FRAME - (body[0] + body[2]) / 2 * scale)
            y = round(45 + bottom * FRAME - body[3] * scale)
            raw = temp / 'crop.rgba'
            raw.write_bytes(crop)
            run('ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', f'{w}x{h}', '-i', str(raw),
                '-vf', f'scale={round(w * scale)}:{round(h * scale)}:flags=lanczos,'
                f'pad={CANVAS[0]}:{CANVAS[1]}:{x}:{y}:color=black@0,format=rgba',
                '-frames:v', '1', str(frames / f'{index:03d}.png'))
        run('img2webp', '-loop', '0', '-lossy', '-q', '78', '-m', '4', '-d', '125',
            *[str(frame) for frame in sorted(frames.glob('*.png'))], '-o', str(OUT / f'otter-{pose}.webp'))
        assert len(list(frames.glob('*.png'))) == 16
        assert (OUT / f'otter-{pose}.webp').stat().st_size < 800_000
        info = subprocess.check_output(['webpmux', '-info', str(OUT / f'otter-{pose}.webp')], text=True)
        assert 'animation transparency' in info and 'Loop Count : 0' in info
        assert sum(int(line.split()[6]) for line in info.splitlines() if line.split() and line.split()[0].rstrip(':').isdigit()) == 2000

    rate = 22050
    seconds = 8
    samples = [0.0] * (rate * seconds)

    def note(midi, at, duration, volume, bass=False):
        frequency = 440 * 2 ** ((midi - 69) / 12)
        start = round(at * rate)
        for index in range(min(round(duration * rate), len(samples) - start)):
            t = index / rate
            envelope = min(1, t / 0.012) * math.exp(-t / (0.22 if bass else 0.17))
            envelope *= min(1, (duration - t) / 0.05)
            phase = 2 * math.pi * frequency * t
            tone = math.sin(phase) + (0.12 if bass else 0.3) * math.sin(2 * phase) * math.exp(-t * 6)
            samples[start + index] += tone * envelope * volume

    melody = [
        [72, 76, 79, 76, 81, 79, 76, 79],
        [74, 77, 81, 77, 79, 77, 74, 77],
        [72, 76, 79, 84, 83, 81, 79, 76],
        [74, 79, 83, 79, 77, 74, 71, 67],
    ]
    chords = [(48, 60, 64, 67), (53, 60, 65, 69), (45, 60, 64, 69), (43, 59, 62, 67)]
    for bar, notes in enumerate(melody):
        for beat, midi in enumerate(notes):
            note(midi, bar * 2 + beat * 0.25, 0.38, 0.25 if beat % 2 == 0 else 0.19)
        bass, *chord = chords[bar]
        for beat in range(4):
            note(bass + (12 if beat % 2 else 0), bar * 2 + beat * 0.5, 0.42, 0.22, True)
            for midi in chord:
                note(midi, bar * 2 + beat * 0.5 + 0.25, 0.22, 0.055)

    peak = max(abs(value) for value in samples)
    assert 0.1 < peak < 2
    pcm = array.array('h', (round(value / peak * 18000 * min(1, i / (rate * 0.02), (len(samples) - 1 - i) / (rate * 0.02))) for i, value in enumerate(samples)))
    track = temp / 'celebration.wav'
    with wave.open(str(track), 'wb') as stream:
        stream.setnchannels(1)
        stream.setsampwidth(2)
        stream.setframerate(rate)
        stream.writeframes(pcm.tobytes())
    run('ffmpeg', '-v', 'error', '-y', '-i', str(track), '-c:a', 'libmp3lame', '-b:a', '96k',
        '-ar', '44100', str(OUT / 'celebration-bgm.mp3'))
    verify(OUT / 'celebration-bgm.mp3', 'mp3', 8)

print('Created two transparent 16-pose, 2-second WebP/GIF loops and the original 8-second music loop.')
