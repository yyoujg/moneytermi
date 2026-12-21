from pathlib import Path
from tempfile import TemporaryDirectory
import base64
import json
import subprocess
import xml.etree.ElementTree as ET

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[4]
NS = '{http://www.w3.org/2000/svg}'
poses = json.loads((HERE / 'manifest.json').read_text())['poses']
assert len({pose['pose'] for pose in poses}) == 13
output = ROOT / 'public/otter/poses'
output.mkdir(parents=True, exist_ok=True)
images = {}

with TemporaryDirectory(prefix='moneytermi-page-poses-') as cache:
    for pose in poses:
        source = HERE / pose['source']
        png = source.read_bytes()
        assert png[:8] == b'\x89PNG\r\n\x1a\n' and png[25] == 6, source
        target = Path(cache) / (pose['pose'] + '.webp')
        subprocess.run(['cwebp', '-quiet', '-q', '88', '-alpha_q', '100', '-resize', '0', '600', str(source), '-o', str(target)], check=True)
        webp = target.read_bytes()
        assert webp[:4] == b'RIFF' and webp[8:12] == b'WEBP'
        data = 'data:image/webp;base64,' + base64.b64encode(webp).decode()
        images[pose['pose']] = data
        svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><title>Moneytermi {pose["pose"]}</title><image width="120" height="120" href="{data}"/></svg>\n'
        (output / f'otter-{pose["pose"]}.svg').write_text(svg)

for name, pose in [('loading/otter-study.svg', 'home'), ('splash/splash.svg', 'welcome')]:
    path = ROOT / 'public' / name
    content = path.read_text()
    embedded = list(ET.fromstring(content).iter(NS + 'image'))
    assert len(embedded) == (2 if name.startswith('splash') else 1)
    previous = embedded[-1].attrib['href']
    path.write_text(content.replace(previous, images[pose], 1))

print(f'Encoded {len(images)} transparent poses; updated loading and splash artwork.')
print(f'Runtime pose assets: {sum(p.stat().st_size for p in output.glob("*.svg")) // 1024} KB')
