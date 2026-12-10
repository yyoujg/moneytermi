"""경영(scenarios_unit*.json)과 TESAT(scenarios_tesat_*.json) 연속 문제를 합쳐 앱 번들 src/content/scenarios.json을 만든다.
키 = 코스 노드 id(`${course.id}-l${i}`). 레슨 용어 묶음이 courses_new.json의 chunkWords 결과와 같은지 확인한다."""
import json, pathlib

HERE = pathlib.Path(__file__).parent
ROOT = HERE.parents[2]


def chunk(xs, target=4):  # src/lib/path.ts chunkWords와 같은 규칙
    n = len(xs); g = max(1, round(n / target)); base, rem = divmod(n, g); out, i = [], 0
    for k in range(g):
        s = base + (1 if k < rem else 0); out.append(xs[i:i + s]); i += s
    return out


lessons = {f"{c['id']}-l{i}": g for c in json.loads((HERE / 'courses_new.json').read_text()) if not c.get('removed') for i, g in enumerate(chunk(c['words']))}
sets = []
for p in sorted((HERE.parent / 'maekyung-management-20261127').glob('scenarios_unit*.json')) + sorted(HERE.glob('scenarios_tesat_*.json')):
    sets += json.loads(p.read_text())
out, errors = {}, []
for s in sets:
    words = sorted(st['word'] for st in s['steps'])
    if s['lesson'] not in lessons: errors.append(f"{s['lesson']}: 없는 레슨")
    elif words != sorted(lessons[s['lesson']]): errors.append(f"{s['lesson']}: 레슨 용어와 다름")
    if s['lesson'] in out: errors.append(f"{s['lesson']}: 중복")
    out[s['lesson']] = {'setting': s['setting'], 'steps': s['steps']}
if errors:
    raise SystemExit('\n'.join(errors))
(ROOT / 'src/content/scenarios.json').write_text(json.dumps(out, ensure_ascii=False, indent=1) + '\n')
print(f'ok: 레슨 {len(out)}개')
