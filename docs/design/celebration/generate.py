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
        run('ffmpeg', '-v', 'error', '-y', '-i', str(movie), str(frames / '%03d.png'))
        run('img2webp', '-loop', '0', '-lossy', '-q', '82', '-m', '4', '-d', '125',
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
