-- 새 용어(1234~1538) 빈칸 문제의 끝 지시문 "(아래 문장의) 빈칸을 채워 줘."를 뺀다(2026-12-01). 원본 JSON과 같은 규칙.
-- 되돌리기: 00_backup 이전 상태가 아니라 01_words_*.sql을 다시 넣는 방식만 가능(지시문이 들어간 원본).
UPDATE public.words
SET visuals = regexp_replace(visuals::text, '\s*(아래 문장의 )?빈칸을 채워 줘\.', '', 'g')::jsonb
WHERE id BETWEEN 1234 AND 1538 AND visuals::text LIKE '%빈칸을 채워 줘%';
SELECT (SELECT count(*) FROM public.words WHERE visuals::text LIKE '%빈칸을 채워 줘%') AS remaining;
