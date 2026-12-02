-- 00_backup 이후 상태로 되돌린다. 새 용어(1234~1538)를 배운 기록(word_progress)도 함께 지운다.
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
SELECT (SELECT count(*) FROM public.words) AS words, (SELECT count(*) FROM public.courses) AS courses, (SELECT count(*) FROM public.course_words) AS links;
