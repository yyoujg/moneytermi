"""B안: 교재 하루치 개념이 흩어진 것을 모으는 이동 목록을 계산한다. 결과는 b_moves.json(검토용, DB 미적용)."""
import json, collections
ORDER = ['기초', '중급', '고급', '심화']
HOME = {1: '경제 기초 개념', 2: '경제 기초 개념', 3: '경제 기초 개념', 4: '경제 기초 개념', 5: '경제 기초 개념', 6: '경제 기초 개념',
        8: '경기·성장·국민소득', 9: '경기·성장·국민소득', 10: '외환·환율', 11: '금리·통화정책·중앙은행', 12: '물가·인플레이션'}
ALLOWED = {1: {'경제 기초 개념'}, 2: {'경제 기초 개념'}, 3: {'경제 기초 개념'}, 4: {'경제 기초 개념', '재정·조세·사회보장', '고용·노동·분배'},
           5: {'경제 기초 개념', '재정·조세·사회보장'}, 6: {'경제 기초 개념', '고용·노동·분배', '재정·조세·사회보장', '가계·소비·부동산'},
           8: {'경기·성장·국민소득', '물가·인플레이션'}, 9: {'경기·성장·국민소득', '물가·인플레이션'},
           11: {'금리·통화정책·중앙은행', '재정·조세·사회보장', '은행·금융제도', '지급결제·화폐', '핀테크·디지털·신산업'},
           12: {'물가·인플레이션', '고용·노동·분배', '경기·성장·국민소득', '국제수지·무역·통상', '가계·소비·부동산'}}
# 10일차(환율)는 시사 용어가 여러 분야에 걸쳐 있어 분야는 그대로 두고 단계만 맞춘다
ALL_CATEGORIES_DAYS = {10}
# 분류가 명백히 틀린 것은 직접 정한다
OVERRIDE = {'리카도 대등정리': '중급/재정·조세·사회보장'}
# 여러 날에 나오는 개념은 대표 일차에서만 옮긴다
SKIP = {(2, '완전경쟁시장')}
days = json.load(open('day_concepts.json'))
moves, seen = [], set()
for d in days:
    n = d['day']
    found = [c for c in d['concepts'] if c['match'] and c['level'] in ORDER]
    levels = collections.Counter(c['level'] for c in found if n in ALL_CATEGORIES_DAYS or c['category'] in ALLOWED[n])
    target = min((lv for lv in ('기초', '중급') if levels[lv]), key=lambda lv: -levels[lv], default='중급')
    for c in found:
        if c['match'] in seen:
            continue
        if (n, c['match']) in SKIP:
            continue
        cat_ok = n in ALL_CATEGORIES_DAYS or c['category'] in ALLOWED[n]
        level_ok = ORDER.index(c['level']) <= ORDER.index(target)
        if cat_ok and level_ok:
            continue
        seen.add(c['match'])
        moves.append({'word': c['match'], 'day': n, 'from_course': c['course'], 'from': f"{c['level']}/{c['category']}",
                      'to': OVERRIDE.get(c['match'], f"{target}/{c['category'] if cat_ok else HOME[n]}"), 'why': '분류 오류' if c['match'] in OVERRIDE else '단계 낮춤' if cat_ok else '분야 옮김'})
json.dump(moves, open('b_moves.json', 'w'), ensure_ascii=False, indent=1)
print(len(moves), collections.Counter(m['why'] for m in moves))
for n in sorted({m['day'] for m in moves}):
    ms = [m for m in moves if m['day'] == n]
    print(n, len(ms), '; '.join(f"{m['word']}({m['from']}->{m['to']})" for m in ms))
