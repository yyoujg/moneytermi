"""TESAT 반영 코스 구성(검토용, DB 미적용).

입력: current_courses.json(번들의 78개), ../maekyung-management-20261127/words.json(경영 7개 코스),
      b_moves.json(B안 이동), unit_*.json(새 용어, category/level 포함), input_*.json(새 용어의 원래 이름·일차),
      day_concepts.json(교재 1~12일차 개념 순서)
출력: courses_new.json, courses_diff.md

B안: 이동·새 용어가 닿는 주제(단계 x 분야)만 교재 순서로 다시 묶는다. 기존 코스 id를 앞에서부터 다시 쓰고 모자라면 새 id.
A안: 새 단계 'TESAT' 아래 일차마다 주제(분야 = 'N일차 제목') 하나, 코스 하나(tesat_dNN). 용어는 기존 코스와 겹쳐 연결한다.
"""
import json, pathlib, re, sys

HERE = pathlib.Path(__file__).parent
sys.path.insert(0, str(HERE))
LEVELS = ['기초', '중급', '고급', '심화']
TARGET, MAX = 18, 22
PROTECTED = {'경영일반·인사조직', '경영전략·마케팅', '재무제표·재무관리'}


def load(name):
    return json.loads((HERE / name).read_text())


current = load('current_courses.json')
mgmt = json.loads((HERE.parent / 'maekyung-management-20261127/words.json').read_text())
MGMT_CAT = {'t18': '경영일반·인사조직', 't19': '경영전략·마케팅', 't20': '재무제표·재무관리'}
for cid in sorted({w['course'] for w in mgmt}):
    lv = LEVELS[int(cid[1]) - 1]
    current.append({'id': cid, 'level': lv, 'category': MGMT_CAT[cid.split('_')[1]], 'words': [w['word'] for w in mgmt if w['course'] == cid]})

cat_no = {}
for c in current:
    cat_no.setdefault(c['category'], c['id'].split('_')[1])
next_cat = max(int(v[1:]) for v in cat_no.values()) + 1

# 새 용어(build_terms.py 결과). orig = 대조 단계의 원래 이름
new_terms = load('words.json')
from build_terms import ALIAS  # noqa: E402

days = load('day_concepts.json')
pos = {}
for d in days:
    for k, c in enumerate(d['concepts']):
        pos.setdefault(c['match'] or c['concept'], (d['day'], k))
orig_to_word = {t['orig']: [t['word']] for t in new_terms}
orig_to_word.update(ALIAS)
for k, v in list(pos.items()):
    for w in orig_to_word.get(k, []):
        pos.setdefault(w, v)

# 주제별 용어(현재) -> 이동·새 용어 반영
topic_words, topic_courses = {}, {}
for c in current:
    key = (c['level'], c['category'])
    topic_words.setdefault(key, []).extend(c['words'])
    topic_courses.setdefault(key, []).append(c['id'])
touched = set()
for m in load('b_moves.json'):
    src = tuple(m['from'].split('/', 1)); dst = tuple(m['to'].split('/', 1))
    topic_words[src].remove(m['word'])
    topic_words.setdefault(dst, []).append(m['word'])
    touched |= {src, dst}
# 새 용어만으로 생기는 작은 주제(8개 미만)는 같은 분야의 가장 가까운 기존 단계로 보낸다
small = {}
for t in new_terms:
    small.setdefault((t['level'], t['category']), []).append(t)
for key, ts in small.items():
    if key in topic_words or len(ts) >= 8:
        continue
    have = [lv for lv in LEVELS if (lv, key[1]) in topic_words]
    if have:
        near = min(have, key=lambda lv: abs(LEVELS.index(lv) - LEVELS.index(key[0])))
        for t in ts:
            t['level'] = near
# 경영 분야의 새 용어는 단계마다 1~4개라 중급 새 코스 하나로 모은다
for t in new_terms:
    if t['category'] in PROTECTED:
        t['level'] = '중급'
for t in new_terms:
    key = (t['level'], t['category'])
    topic_words.setdefault(key, []).append(t['word'])
    touched.add(key)

courses = []
for key, words in topic_words.items():
    ids = topic_courses.get(key, [])
    if key not in touched:
        orig = {c['id']: c['words'] for c in current}
        courses += [{'id': cid, 'level': key[0], 'category': key[1], 'words': orig[cid]} for cid in ids]
        continue
    if key[1] in PROTECTED:
        # 상황 문제가 이미 레슨 묶음에 걸려 있는 분야: 기존 코스는 그대로, 새 용어는 뒤에 새 코스로
        orig = {c['id']: c['words'] for c in current}
        kept = [w for cid in ids for w in orig[cid]]
        extra = [w for w in words if w not in kept]
        courses += [{'id': cid, 'level': key[0], 'category': key[1], 'words': orig[cid]} for cid in ids]
        if extra:
            prefix = f"l{LEVELS.index(key[0]) + 1}_{cat_no[key[1]]}"
            k = len(ids) + 1
            courses.append({'id': f'{prefix}_{k}', 'level': key[0], 'category': key[1], 'words': extra})
        continue
    original_index = {w: i for i, w in enumerate(words)}
    ordered = sorted(words, key=lambda w: (pos.get(w, (99, 0)), original_index[w]))
    n = len(ordered)
    groups = -(-n // MAX)  # 22개를 넘지 않게 고르게 나눈다
    base, rem = divmod(n, groups)
    if key[1] not in cat_no:
        cat_no[key[1]] = f't{next_cat:02d}'; next_cat += 1
    prefix = f"l{LEVELS.index(key[0]) + 1}_{cat_no[key[1]]}"
    used = set(ids)
    i = 0
    for g in range(groups):
        size = base + (1 if g < rem else 0)
        if g < len(ids):
            cid = ids[g]
        else:
            k = 1
            while f'{prefix}_{k}' in used:
                k += 1
            cid = f'{prefix}_{k}'; used.add(cid)
        courses.append({'id': cid, 'level': key[0], 'category': key[1], 'words': ordered[i:i + size]})
        i += size
    for cid in ids[groups:]:
        courses.append({'id': cid, 'level': key[0], 'category': key[1], 'words': [], 'removed': True})

# 정렬: 단계 -> 분야 번호 -> 코스 번호
def sort_key(c):
    m = re.match(r'l(\d)_t(\d+)_(\d+)', c['id'])
    return (int(m[1]), int(m[2]), int(m[3])) if m else (9, 0, 0)

courses.sort(key=sort_key)
counts = {}
for c in courses:
    counts[(c['level'], c['category'])] = counts.get((c['level'], c['category']), 0) + 1
seen_topic = {}
for c in courses:
    k = (c['level'], c['category']); seen_topic[k] = seen_topic.get(k, 0) + 1
    c['title'] = c['category'] if counts[k] == 1 else f"{c['category']} {seen_topic[k]}"

# A안: TESAT 일차 코스
for d in days:
    words = [c['match'] for c in d['concepts'] if c['match']]
    words += [w for c in d['concepts'] if not c['match'] for w in orig_to_word.get(c['concept'], [])]
    words = sorted(dict.fromkeys(words), key=lambda w: pos.get(w, (99, 0)))
    courses.append({'id': f"tesat_d{d['day']:02d}", 'level': 'TESAT', 'category': f"{d['day']}일차 {d['title']}", 'title': d['title'], 'words': words})

live = [c for c in courses if not c.get('removed')]
for i, c in enumerate(live, 1):
    c['sort_order'] = i
(HERE / 'courses_new.json').write_text(json.dumps(courses, ensure_ascii=False, indent=1) + '\n')

before = {c['id']: c['words'] for c in current}
lines = ['# 코스 구성 변경(자동 생성)', '', '| 코스 | 단계/분야 | 전 | 후 | 바뀐 점 |', '|---|---|---|---|---|']
for c in courses:
    b = before.get(c['id'])
    if c.get('removed'):
        lines.append(f"| {c['id']} | {c['level']}/{c['category']} | {len(b)} | 0 | 삭제(용어는 같은 주제 다른 코스로) |")
    elif b is None:
        lines.append(f"| {c['id']} | {c['level']}/{c['category']} | - | {len(c['words'])} | 새 코스 |")
    elif b != c['words']:
        added = len(set(c['words']) - set(b)); gone = len(set(b) - set(c['words']))
        lines.append(f"| {c['id']} | {c['level']}/{c['category']} | {len(b)} | {len(c['words'])} | +{added} / -{gone} |")
(HERE / 'courses_diff.md').write_text('\n'.join(lines) + '\n')
all_words = [w for c in live if c['level'] != 'TESAT' for w in c['words']]
assert len(all_words) == len(set(all_words)), '같은 용어가 일반 코스 두 곳에'
print(f"일반 코스 {sum(1 for c in live if c['level'] != 'TESAT')}개, 용어 {len(all_words)}개 / TESAT 코스 {sum(1 for c in live if c['level'] == 'TESAT')}개 / 바뀐 행 {len(lines) - 4}")
