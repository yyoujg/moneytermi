-- 재실행 금지: 이미 있으면 CREATE TABLE이 실패한다(덮어쓰지 않음).
CREATE TABLE public.courses_backup_20261201 AS SELECT * FROM public.courses;
CREATE TABLE public.course_words_backup_20261201 AS SELECT * FROM public.course_words;
CREATE TABLE public.words_backup_20261201 AS SELECT * FROM public.words WHERE id = 649;
ALTER TABLE public.courses_backup_20261201 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_words_backup_20261201 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.words_backup_20261201 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.courses_backup_20261201, public.course_words_backup_20261201, public.words_backup_20261201 FROM anon, authenticated;
SELECT (SELECT count(*) FROM public.courses_backup_20261201) AS courses, (SELECT count(*) FROM public.course_words_backup_20261201) AS course_words, (SELECT count(*) FROM public.words_backup_20261201) AS word_649;
