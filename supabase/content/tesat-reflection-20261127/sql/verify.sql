-- 기대값: words 1538, new_words 305, word_649_ok true, courses 114, tesat 11, links 1860, linked_words 1538, unlinked 0, dup_positions 0
SELECT
  (SELECT count(*) FROM public.words) AS words,
  (SELECT count(*) FROM public.words WHERE id BETWEEN 1234 AND 1538) AS new_words,
  (SELECT meaning LIKE '%한시적으로 낮추거나 높이는%' FROM public.words WHERE id = 649) AS word_649_ok,
  (SELECT count(*) FROM public.courses) AS courses,
  (SELECT count(*) FROM public.courses WHERE level = 'TESAT') AS tesat,
  (SELECT count(*) FROM public.course_words) AS links,
  (SELECT count(DISTINCT word_id) FROM public.course_words) AS linked_words,
  (SELECT count(*) FROM public.words w WHERE NOT EXISTS (SELECT 1 FROM public.course_words cw WHERE cw.word_id = w.id)) AS unlinked,
  (SELECT count(*) FROM (SELECT course_id, position FROM public.course_words GROUP BY 1, 2 HAVING count(*) > 1) d) AS dup_positions;
