-- apply.sql 되돌리기
BEGIN;
UPDATE public.words SET hint = 'ㅎㄱㅈㄷㅇㅊㄱ' WHERE id = 653 AND hint = 'ㅎㄱㅈㄷㅇㅊㄱㄱㄷㅁ';
UPDATE public.words SET hint = 'N' WHERE id = 706 AND hint = 'Nㄱㅅ';
SELECT count(*) AS restored FROM public.words WHERE (id, hint) IN ((653, 'ㅎㄱㅈㄷㅇㅊㄱ'), (706, 'N'));
COMMIT;
