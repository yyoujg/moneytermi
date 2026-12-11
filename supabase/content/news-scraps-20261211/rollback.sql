-- news_scraps 테이블 삭제(저장된 스크랩도 같이 지워진다)
BEGIN;
DROP TABLE IF EXISTS public.news_scraps;
COMMIT;
