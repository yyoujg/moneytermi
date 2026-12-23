from pathlib import Path
from tempfile import TemporaryDirectory
import base64
import hashlib
import json
import subprocess
import xml.etree.ElementTree as ET

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[4]
MUTED = '<filter id="muted" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values=".117 .393 .040 0 .25 .117 .393 .040 0 .31 .117 .393 .040 0 .40 0 0 0 1 0"/></filter>'


def generate_badges():
    badges = json.loads((HERE / 'manifest.json').read_text())['badges']
    assert len(badges) == len({b['id'] for b in badges}) == 19
    sources = [(HERE / b['source']).resolve() for b in badges]
    assert len({hashlib.sha256(path.read_bytes()).digest() for path in sources}) == 19
    outputs = []
    with TemporaryDirectory(prefix='moneytermi-badges-') as cache:
        encoded = {}
        for badge, source in zip(badges, sources):
            png = source.read_bytes()
            assert png[:8] == b'\x89PNG\r\n\x1a\n' and png[25] == 6, source
            for variant in ('', '-small', '-locked'):
                height = {'-small': 160, '-locked': 320}.get(variant, 480)  # 배지 축하 화면 160px
                key = (badge['id'], height)
                if key not in encoded:
                    target = Path(cache) / f"{badge['id']}-{height}.webp"
                    subprocess.run(['cwebp', '-quiet', '-q', '88', '-alpha_q', '100', '-resize', '0', str(height), str(source), '-o', str(target)], check=True)
                    encoded[key] = base64.b64encode(target.read_bytes()).decode()
                image = f'<image width="96" height="96" href="data:image/webp;base64,{encoded[key]}"/>'
                body = f'<defs>{MUTED}</defs><g filter="url(#muted)">{image}</g>' if variant == '-locked' else image
                svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><title>{badge["file"]}</title>{body}</svg>\n'
                root = ET.fromstring(svg)
                assert len(list(root.iter('{http://www.w3.org/2000/svg}image'))) == 1
                path = ROOT / 'public/badges/v3' / f"badge-{badge['file']}{variant}.svg"
                path.write_text(svg)
                outputs.append(path)
    assert len(outputs) == 57
    return outputs


if __name__ == '__main__':
    outputs = generate_badges()
    print(f'Generated {len(outputs)} badge variants from 19 distinct objects.')
