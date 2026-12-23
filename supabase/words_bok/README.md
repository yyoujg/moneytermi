# 단어·코스 수동 적용 자료

`supabase/words_bok/`에는 현재 운영 DB에 적용한 단어·코스 SQL과 이를 만든 생성기 원본이 있다.

## 현재 적용 파일

| 파일 | 역할 |
|---|---|
| `19_words_tesat_1.sql` ~ `19_words_tesat_4.sql` | 테셋 블로그 기반 단어 213개를 id 1001~1213으로 upsert |
| `17_courses_1.sql` ~ `17_courses_4.sql` | 기존 코스와 연결을 삭제한 뒤 78개 코스와 1,213개 연결을 다시 생성 |

`17_courses_1.sql`은 코스 삭제·코스 생성·첫 연결 묶음을 포함한다. `17_courses_2.sql`~`4.sql`은 나머지 연결 묶음이다.

## 적용 순서

1. `../migrations/migration_rename_taylor_rule.sql`
2. `19_words_tesat_1.sql` ~ `19_words_tesat_4.sql`
3. `17_courses_1.sql` ~ `17_courses_4.sql`
4. `../migrations/migration_lesson_tesat_micro_1.sql` ~ `_2`
5. `../migrations/migration_lesson_tesat_macro_1.sql` ~ `_2`
6. `../migrations/migration_news_examples_1.sql` ~ `_13.sql`

`19_words_tesat_*`가 먼저 들어와야 새 단어 id를 코스 연결에서 참조할 수 있다. `17_courses_*`는 `course_words`와 `courses`를 삭제하고 다시 넣으므로, 단어와 코스 연결을 함께 적용할 때만 실행한다.

```sql
SELECT count(*) FROM public.words WHERE id >= 1001; -- 213
SELECT count(*) FROM public.courses;                 -- 78
SELECT count(*) FROM public.course_words;            -- 1213
SELECT count(*) FROM public.words WHERE news_example <> ''; -- 1213
NOTIFY pgrst, 'reload schema';
```

`17_courses_*`는 `word_progress`를 삭제하거나 수정하지 않는다. 단어 id가 같으면 기존 학습 진도를 보존한다.

## 생성기 원본

| 파일 | 역할 |
|---|---|
| `tesat_words.py` | id 1001~1213의 단어·뜻·시각자료·sources 원본 |
| `new_words.py` | `tesat_words.py`를 읽어 `19_words_tesat_*.sql`과 `18_words_new.sql`을 생성 |
| `categories.py` | 단어 분류·레벨을 읽어 `17_courses_*.sql`을 생성 |
| `meanings.py` | 800선 단어 뜻과 슬래시 분리 원본 |
| `refine.py` | 800선 단어 정제 SQL 생성기 |
| `parse800.py` | 한국은행 경제금융용어 PDF 본문 재추출기 |
| `join_table.json` | PDF 줄 이음 확률 데이터 |

`new_words.py`와 `categories.py`는 과거 기준 SQL(`02~10_words_*`, `14~16_*`, `18_words_new.sql`)을 함께 읽는 구조다. 그 기준 파일은 현재 폴더에 없으므로, 현재 적용 파일을 다시 만들 때는 해당 기준 SQL을 먼저 복구해야 한다. 현재 폴더의 `19_words_tesat_*`와 `17_courses_*`는 이미 생성된 적용 결과다.

`new_words.py`는 `19_words_tesat_*.sql`을 삭제한 뒤 다시 만든다. 생성 전에 기존 파일을 백업하거나 변경하지 않은 작업트리에서 실행한다.

## 과거 파일

`12_course_titles.sql`은 옛 `bok_*` 코스 제목 보정 파일이다. 현재 `17_courses_*`가 코스와 연결을 다시 만들므로 현재 적용 순서에는 포함하지 않는다.

과거 800선 교체의 `00_backup.sql`, `01_delete.sql`, `02~10_words_*`, `14~16_*`는 현재 폴더에 없다. 이 파일들은 과거 적용 기록과 되돌리기 근거로만 사용하며, 현재 적용 순서에 넣지 않는다.
