-- 1) 테이블, RLS, 정책이 있는지
SELECT relname, relrowsecurity FROM pg_class WHERE oid = 'public.news_scraps'::regclass;
SELECT policyname, cmd FROM pg_policies WHERE tablename = 'news_scraps';
-- 2) anon 권한: SELECT, INSERT, DELETE 만 나와야 한다
SELECT privilege_type FROM information_schema.role_table_grants
WHERE table_name = 'news_scraps' AND grantee = 'anon' ORDER BY 1;
-- 3) 헤더 없이 anon으로 읽으면 0행이어야 한다
BEGIN;
SET LOCAL ROLE anon;
SELECT count(*) AS visible_without_token FROM public.news_scraps;
ROLLBACK;
