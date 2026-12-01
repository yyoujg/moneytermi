"""unit_*.json(5묶음)을 합쳐 검증하고 id·초성 힌트를 붙여 words.json을 만든다.

실행: python3 -I supabase/content/tesat-reflection-20261127/build_terms.py
id는 경영 용어(1234~1345) 다음 1346부터.
"""
import json, pathlib, re, sys

HERE = pathlib.Path(__file__).parent
sys.path.insert(0, str(HERE.parent / 'maekyung-management-20261127'))
from build_words import FORBIDDEN, check_blank, hint  # noqa: E402  같은 검사 규칙을 쓴다

FIRST_ID = 1346
BUNDLES = ('t1', 't2', 's1', 's2', 'b1')
# 뺄 것: 특정 회사 기능·기업 묶음 별명, 확인 못 한 신설 제도, 다른 묶음과 같은 개념
DROP = {'FSD', '매그니피센트7', 'RIA', '콩코드 효과', '국세와 지방세'}
# 뺀 용어가 맡던 교재 개념은 남은 용어로 잇는다
ALIAS = {'국세와 지방세': ['국세', '지방세'], '콩코드 효과': ['매몰비용의 오류(콩코드 효과)']}
FIELDS = ['word', 'meaning', 'detailed_meaning', 'news_example', 'learning_example', 'related_words', 'difficulty', 'sources', 'visuals', 'category', 'level']
YO = re.compile(r'(요|니다)[.?!]')


def main() -> int:
    existing = set((HERE / 'existing_word_names.txt').read_text().split('\n')) - {''}
    categories = set((HERE / 'existing_categories.txt').read_text().split('\n')) | {'경영일반·인사조직', '경영전략·마케팅', '재무제표·재무관리'}
    rows = []
    for key in BUNDLES:
        ins = json.loads((HERE / f'input_{key}.json').read_text())
        outs = json.loads((HERE / f'unit_{key}.json').read_text())
        if len(ins) != len(outs):
            print(f'{key}: 입력 {len(ins)} / 출력 {len(outs)}'); return 1
        for i, o in zip(ins, outs):
            if o['word'] in DROP or i['term'] in DROP:
                continue
            rows.append({**{k: o[k] for k in FIELDS}, 'orig': i['term'], 'days': i['days'], 'source': i['source']})
    names = {r['word'] for r in rows}
    errors = []
    for r in rows:
        r['related_words'] = [w for w in r['related_words'] if w not in DROP]
        n = r['word']
        if n in existing: errors.append(f'{n}: 기존 용어와 중복')
        if r['category'] not in categories: errors.append(f"{n}: 분야 {r['category']}")
        if r['level'] not in ('기초', '중급', '고급', '심화'): errors.append(f"{n}: 단계 {r['level']}")
        errors += [f'{n}: 없는 관련 용어 {w}' for w in r['related_words'] if w not in existing and w not in names]
        if FORBIDDEN.search(json.dumps(r, ensure_ascii=False)): errors.append(f'{n}: 금지 문장부호')
        types = [v['type'] for v in r['visuals']]
        if types.count('quiz') != 1 or types.count('blank') != 1: errors.append(f'{n}: 문제 구성 {types}')
        for v in r['visuals']:
            if v['type'] == 'quiz' and (len(v['options']) != 4 or v['answer'] not in range(4)): errors.append(f'{n}: 4지선다')
            if v['type'] == 'blank': errors += [f'{n}: {e}' for e in check_blank(v)]
            if v['type'] == 'numeric' and not isinstance(v.get('answer'), (int, float)): errors.append(f'{n}: 숫자형 답')
            for k in ('q', 'explanation', 'feedback', 'sentence'):
                if k in v and YO.search(v[k]): errors.append(f'{n}: 해요체 {k}')
        if YO.search(r['detailed_meaning']): errors.append(f'{n}: 해요체 자세한 뜻')
        if not r['news_example'].rstrip().endswith('다.'): errors.append(f'{n}: 뉴스 예시 끝')
        if not r['learning_example'].startswith('학습용 가정'): errors.append(f'{n}: 학습 예시 접두어')
    if len(names) != len(rows): errors.append('새 용어끼리 이름 중복')
    if errors:
        print('\n'.join(errors)); return 1
    for i, r in enumerate(rows):
        r['id'] = FIRST_ID + i
        r['hint'] = hint(r['word'])
    (HERE / 'words.json').write_text(json.dumps(rows, ensure_ascii=False, indent=1) + '\n')
    count = lambda t: sum(v['type'] == t for r in rows for v in r['visuals'])
    print(f'ok: 용어 {len(rows)}개, id {FIRST_ID}~{FIRST_ID + len(rows) - 1}, quiz {count("quiz")}, blank {count("blank")}, numeric {count("numeric")}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
