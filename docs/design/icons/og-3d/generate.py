from pathlib import Path
from tempfile import TemporaryDirectory
import base64
import json
import re
import subprocess
import xml.etree.ElementTree as ET
from badges.generate import generate_badges

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
NS = '{http://www.w3.org/2000/svg}'
sources = {icon['name']: HERE / icon['source'] for icon in json.loads((HERE / 'manifest.json').read_text())['icons']}
assert len(sources) == 24
for path in sources.values():
    png = path.read_bytes()
    assert png[:8] == b'\x89PNG\r\n\x1a\n' and png[25] == 6, path

FILTERS = {
    'muted': '<filter id="muted" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values=".117 .393 .040 0 .25 .117 .393 .040 0 .31 .117 .393 .040 0 .40 0 0 0 1 0"/></filter>',
    'cream': '<filter id="cream" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values=".032 .107 .011 0 .85 .032 .107 .011 0 .82 .032 .107 .011 0 .74 0 0 0 1 0"/></filter>',
}
encoded = {}
outputs = []


def image(name, x=0, y=0, size=96, height=320):
    key = (name, height)
    if key not in encoded:
        target = Path(cache) / f'{name}-{height}.webp'
        subprocess.run(['cwebp', '-quiet', '-q', '88', '-alpha_q', '100', '-resize', '0', str(height), str(sources[name]), '-o', str(target)], check=True)
        data = target.read_bytes()
        assert data[:4] == b'RIFF' and data[8:12] == b'WEBP'
        encoded[key] = 'data:image/webp;base64,' + base64.b64encode(data).decode()
    return f'<image x="{x}" y="{y}" width="{size}" height="{size}" href="{encoded[key]}"/>'


def write(name, title, body, tone=None):
    defs = f'<defs>{FILTERS[tone]}</defs>' if tone else ''
    content = f'<g filter="url(#{tone})">{body}</g>' if tone else body
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><title>{title}</title>{defs}{content}</svg>\n'
    path = ROOT / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(svg)
    outputs.append(path)


with TemporaryDirectory(prefix='moneytermi-icons-3d-') as cache:
    for name, source in {'home': 'home', 'quest': 'clipboard', 'league': 'trophy', 'my': 'profile'}.items():
        for inactive in (False, True):
            write(f'public/icons/nav/{name}{"-inactive" if inactive else ""}.svg', name, image(source), 'muted' if inactive else None)

    for name, source in {'terms': 'book', 'streak': 'flame', 'xp': 'star', 'score': 'chart', 'energy': 'energy', 'energy-ad': 'video', 'edit': 'edit'}.items():
        write(f'public/icons/stat/icon-{name}.svg', name, image(source, height=480 if name == 'streak' else 320))  # 연속 학습 축하 화면 160px

    point = image('coin') + image('star', 28, 27, 40)
    write('public/icons/stat/icon-point.svg', 'points', point)
    write('public/icons/stat/icon-point-inactive.svg', 'points', point, 'muted')

    for state, source in [('current', 'book'), ('review', 'review'), ('locked', 'lock')]:
        body = image(source)
        write(f'public/path/node-{state}.svg', state, body, 'muted' if state == 'locked' else None)
    write('public/path/node-done.svg', 'completed', image('check'))

    stages = {'01-empty': 'wallet', '02-ledger': 'ledger', '03-saver': 'coin', '04-savings': 'piggy', '05-routine': 'phone', '06-news': 'news', '07-investor': 'chart', '08-holder': 'plant', '09-rich': 'safe', '10-master': 'crown'}
    for name, source in stages.items():
        for locked in (False, True):
            height = 320 if locked else 600  # 리그 축하 화면 200px
            body = image(source, height=height)
            if name == '03-saver':
                body = image('coin', 4, 4, 68, height) + image('coin', 29, 28, 64, height)
            write(f'public/league/icons/league-icon-{name}{"-locked" if locked else ""}.svg', name, body, 'muted' if locked else None)

    outputs.extend(generate_badges())

    write('public/icons/week/week-done-star.svg', 'attendance completed', image('star'), 'cream')

assert len(outputs) == 99
for path in outputs:
    text = path.read_text()
    root = ET.fromstring(text)
    images = list(root.iter(NS + 'image'))
    assert images and all(node.attrib['href'].startswith('data:image/webp;base64,') for node in images), path
    ids = {node.attrib['id'] for node in root.iter() if 'id' in node.attrib}
    assert set(re.findall(r'url\(#([^)]*)\)', text)) <= ids, path
    assert not re.search(r'<(?:script|foreignObject|text)\b', text), path
print(f'Generated {len(outputs)} self-contained 3D icon variants, including 57 badge variants with distinct milestone objects.')
print(f'Runtime icons: {sum(path.stat().st_size for path in outputs) // 1024} KB')
