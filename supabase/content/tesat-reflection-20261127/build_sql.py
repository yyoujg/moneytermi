# 운영 DB 적용 SQL을 만든다. 입력: words.json(TESAT), ../maekyung-management-20261127/words.json,
# existing_word_fixes.json, courses_new.json, 운영 DB 스냅숏(content.json, 이름 -> id 대응용).
# 사용: python3 -I build_sql.py <content.json>
import json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'sql')
COLS = ['id', 'word', 'meaning', 'detailed_meaning', 'news_example', 'hint', 'related_words',
        'visuals', 'sources', 'learning_example', 'difficulty']
CHUNK = 40

def load(p): return json.load(open(p, encoding='utf-8'))
def lit(s): return "'" + s.replace("'", "''") + "'"

db = load(sys.argv[1])
mk = load(os.path.join(HERE, '..', 'maekyung-management-20261127', 'words.json'))
ts = load(os.path.join(HERE, 'words.json'))
fix = load(os.path.join(HERE, 'existing_word_fixes.json'))
allcourses = load(os.path.join(HERE, 'courses_new.json'))
removed = [c['id'] for c in allcourses if c.get('removed')]
courses = [c for c in allcourses if not c.get('removed')]
assert all(not c['words'] for c in allcourses if c.get('removed'))

new = sorted(mk + ts, key=lambda w: w['id'])
assert [w['id'] for w in new] == list(range(1234, 1539)), 'id 1234~1538 연속이어야 함'
assert max(w['id'] for w in db['words']) == 1233, '운영 DB 최대 id가 1233이 아님'
ids = {w['word']: w['id'] for w in db['words']}
for w in new:
    assert w['word'] not in ids, f"이미 있는 이름: {w['word']}"
    ids[w['word']] = w['id']

os.makedirs(OUT, exist_ok=True)
for f in os.listdir(OUT): os.remove(os.path.join(OUT, f))
def write(name, body):
    open(os.path.join(OUT, name), 'w', encoding='utf-8').write(body.rstrip() + '\n')

write('00_backup.sql', '''-- 재실행 금지: 이미 있으면 CREATE TABLE이 실패한다(덮어쓰지 않음).
CREATE TABLE public.courses_backup_20261201 AS SELECT * FROM public.courses;
CREATE TABLE public.course_words_backup_20261201 AS SELECT * FROM public.course_words;
CREATE TABLE public.words_backup_20261201 AS SELECT * FROM public.words WHERE id = 649;
ALTER TABLE public.courses_backup_20261201 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_words_backup_20261201 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.words_backup_20261201 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.courses_backup_20261201, public.course_words_backup_20261201, public.words_backup_20261201 FROM anon, authenticated;
SELECT (SELECT count(*) FROM public.courses_backup_20261201) AS courses, (SELECT count(*) FROM public.course_words_backup_20261201) AS course_words, (SELECT count(*) FROM public.words_backup_20261201) AS word_649;''')

cols = ', '.join(COLS)
for i in range(0, len(new), CHUNK):
    part = [{k: w.get(k) for k in COLS} for w in new[i:i + CHUNK]]
    js = json.dumps(part, ensure_ascii=False, separators=(',', ':'))
    assert '$j$' not in js
    n = i // CHUNK + 1
    write(f'01_words_{n}.sql', f'''-- 새 용어 id {part[0]['id']}~{part[-1]['id']} ({len(part)}개). 이미 있으면 건너뛴다.
INSERT INTO public.words ({cols}) SELECT {cols} FROM jsonb_populate_recordset(null::public.words, $j${js}$j$::jsonb) ON CONFLICT (id) DO NOTHING RETURNING id;''')

f = fix[0]
write('02_word_649.sql', f'''-- 할당관세제도 카드를 관세할당(TRQ)과 구별되는 국내 제도 설명으로 바꾼다. 이름이 다르면 아무것도 바꾸지 않는다.
UPDATE public.words SET meaning = {lit(f['meaning'])}, detailed_meaning = {lit(f['detailed_meaning'])}, news_example = {lit(f['news_example'])}, learning_example = {lit(f['learning_example'])} WHERE id = 649 AND word = '할당관세제도' RETURNING id, word;''')

rows = ', '.join(f"({lit(c['id'])}, {lit(c['level'])}, {lit(c['title'])}, {lit(str(len(c['words'])) + '개 용어')}, {lit(c['category'])}, {int(c['sort_order'])})" for c in courses)
rm = ', '.join(lit(x) for x in removed)
write('03_courses.sql', f'''-- 코스 {len(courses)}개(일반 {sum(c['level'] != 'TESAT' for c in courses)} + TESAT {sum(c['level'] == 'TESAT' for c in courses)}). 없으면 추가, 있으면 단계·이름·분야·순서를 바꾼다. 지우는 코스는 04에서 연결을 다시 쓴 뒤 지운다.
INSERT INTO public.courses (id, level, title, description, category, sort_order) VALUES {rows} ON CONFLICT (id) DO UPDATE SET level = EXCLUDED.level, title = EXCLUDED.title, description = EXCLUDED.description, category = EXCLUDED.category, sort_order = EXCLUDED.sort_order;
SELECT count(*) AS courses, count(*) FILTER (WHERE level = 'TESAT') AS tesat FROM public.courses;''')

links = [(c['id'], ids[w], p) for c in courses for p, w in enumerate(c['words'], 1)]
vals = ', '.join(f"({lit(a)}, {b}, {p})" for a, b, p in links)
write('04_course_words.sql', f'''-- 코스-용어 연결을 통째로 다시 쓰고({len(links)}행) 빈 코스 {', '.join(removed)}를 지운다. 한 트랜잭션이라 중간에 실패하면 그대로 남는다.
BEGIN;
DELETE FROM public.course_words;
INSERT INTO public.course_words (course_id, word_id, position) VALUES {vals};
DELETE FROM public.courses WHERE id IN ({rm});
COMMIT;
SELECT count(*) AS links, count(DISTINCT word_id) AS words FROM public.course_words;''')

write('verify.sql', f'''-- 기대값: words 1538, new_words 305, word_649_ok true, courses {len(courses)}, tesat 11, links {len(links)}, linked_words 1538, unlinked 0, dup_positions 0
SELECT
  (SELECT count(*) FROM public.words) AS words,
  (SELECT count(*) FROM public.words WHERE id BETWEEN 1234 AND 1538) AS new_words,
  (SELECT meaning LIKE '%한시적으로 낮추거나 높이는%' FROM public.words WHERE id = 649) AS word_649_ok,
  (SELECT count(*) FROM public.courses) AS courses,
  (SELECT count(*) FROM public.courses WHERE level = 'TESAT') AS tesat,
  (SELECT count(*) FROM public.course_words) AS links,
  (SELECT count(DISTINCT word_id) FROM public.course_words) AS linked_words,
  (SELECT count(*) FROM public.words w WHERE NOT EXISTS (SELECT 1 FROM public.course_words cw WHERE cw.word_id = w.id)) AS unlinked,
  (SELECT count(*) FROM (SELECT course_id, position FROM public.course_words GROUP BY 1, 2 HAVING count(*) > 1) d) AS dup_positions;''')

write('rollback.sql', '''-- 00_backup 이후 상태로 되돌린다. 새 용어(1234~1538)를 배운 기록(word_progress)도 함께 지운다.
-- 다른 테이블이 새 용어 id를 참조하면 DELETE가 실패한다. 그때는 그 테이블 행을 먼저 확인할 것.
BEGIN;
DELETE FROM public.course_words;
DELETE FROM public.courses WHERE id NOT IN (SELECT id FROM public.courses_backup_20261201);
INSERT INTO public.courses SELECT * FROM public.courses_backup_20261201 b WHERE NOT EXISTS (SELECT 1 FROM public.courses c WHERE c.id = b.id);
UPDATE public.courses c SET level = b.level, title = b.title, description = b.description, category = b.category, sort_order = b.sort_order FROM public.courses_backup_20261201 b WHERE c.id = b.id;
INSERT INTO public.course_words SELECT * FROM public.course_words_backup_20261201;
UPDATE public.words w SET meaning = b.meaning, detailed_meaning = b.detailed_meaning, news_example = b.news_example, learning_example = b.learning_example FROM public.words_backup_20261201 b WHERE w.id = b.id;
DELETE FROM public.word_progress WHERE word_id BETWEEN 1234 AND 1538;
DELETE FROM public.words WHERE id BETWEEN 1234 AND 1538;
COMMIT;
SELECT (SELECT count(*) FROM public.words) AS words, (SELECT count(*) FROM public.courses) AS courses, (SELECT count(*) FROM public.course_words) AS links;''')

print('sql:', sorted(os.listdir(OUT)), 'links', len(links))
