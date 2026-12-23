-- 힌트 검토(2026-11-19, 1,233개): 단어 뒷부분 초성이 빠진 2개를 고친다. 영어는 첫 글자만, 괄호 안은 빼는 기존 규칙을 따른다.
BEGIN;
UPDATE public.words SET hint = 'ㅎㄱㅈㄷㅇㅊㄱㄱㄷㅁ' WHERE id = 653 AND word = '현금자동인출기(CD)공동망' AND hint = 'ㅎㄱㅈㄷㅇㅊㄱ';
UPDATE public.words SET hint = 'Nㄱㅅ' WHERE id = 706 AND word = 'NFC(Near Field Communication) 기술' AND hint = 'N';
-- 확인: 2가 나와야 한다
SELECT count(*) AS changed FROM public.words WHERE (id, hint) IN ((653, 'ㅎㄱㅈㄷㅇㅊㄱㄱㄷㅁ'), (706, 'Nㄱㅅ'));
COMMIT;
