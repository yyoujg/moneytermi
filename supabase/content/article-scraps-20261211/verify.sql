-- 1) 테이블과 RLS
SELECT relname, relrowsecurity FROM pg_class
WHERE oid IN ('public.user_scraps'::regclass, 'public.user_scrap_words'::regclass, 'public.word_requests'::regclass);
SELECT tablename, policyname, cmd FROM pg_policies WHERE tablename IN ('user_scraps', 'user_scrap_words', 'word_requests');
-- 2) anon 권한: user_scraps SELECT, DELETE / user_scrap_words SELECT 만 나와야 한다
SELECT table_name, privilege_type FROM information_schema.role_table_grants
WHERE grantee = 'anon' AND table_name IN ('user_scraps', 'user_scrap_words', 'word_requests') ORDER BY 1, 2;
-- 3) RPC: SECURITY DEFINER, search_path 고정, anon 실행 가능
SELECT proname, prosecdef, proconfig, has_function_privilege('anon', oid, 'EXECUTE') AS anon_exec
FROM pg_proc WHERE proname = 'save_user_scrap';
-- 4) 헤더 없는 anon은 0행, RPC는 profile not found
BEGIN;
SET LOCAL ROLE anon;
SELECT count(*) AS visible_without_token FROM public.user_scraps;
ROLLBACK;
