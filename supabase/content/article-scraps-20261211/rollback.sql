-- 경제신문 스크랩 되돌리기(저장된 스크랩, 단어, 추가 요청도 같이 지워진다)
BEGIN;
DROP FUNCTION IF EXISTS public.save_user_scrap(TEXT, DATE, TEXT, TEXT[], TEXT, TEXT, TEXT, INTEGER[], TEXT[]);
DROP TABLE IF EXISTS public.word_requests;
DROP TABLE IF EXISTS public.user_scrap_words;
DROP TABLE IF EXISTS public.user_scraps;
COMMIT;
