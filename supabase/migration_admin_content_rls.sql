-- ============================================================
-- 머니터미 콘텐츠 어드민 권한 마이그레이션
-- Supabase 대시보드 → SQL Editor → 전체 붙여넣기 → Run
--
-- 대상: public.words, public.courses, public.course_words
-- 원칙:
--   - 읽기(SELECT)는 기존 public_read 정책 그대로 공개
--   - 쓰기(INSERT/UPDATE/DELETE)는 관리자 이메일의 Supabase Auth JWT만 허용
--   - 관리자 이메일을 바꾸려면 아래 is_content_admin()의 IN 목록을 수정한다.
--     (VITE_ADMIN_EMAILS는 화면 로그인 확인용이며, DB 보안은 이 SQL이 담당한다.)
-- ============================================================

begin;

-- Supabase Auth JWT의 email 클레임이 관리자 목록에 있는지 확인한다.
create or replace function public.is_content_admin()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(lower(auth.jwt() ->> 'email'), '') in ('andn1026@gmail.com');
$$;

revoke all on function public.is_content_admin() from public;
grant execute on function public.is_content_admin() to authenticated;

alter table public.words enable row level security;
alter table public.courses enable row level security;
alter table public.course_words enable row level security;

-- authenticated 롤에 콘텐츠 테이블 접근 권한을 부여한다.
-- 실제 쓰기는 아래 RLS 정책과 is_content_admin()이 제한한다.
grant select, insert, update, delete on table public.words to authenticated;
grant select, insert, update, delete on table public.courses to authenticated;
grant select, insert, update, delete on table public.course_words to authenticated;

-- ── words ──────────────────────────────────────────────
drop policy if exists "admin_content_words_insert" on public.words;
create policy "admin_content_words_insert" on public.words
  for insert to authenticated
  with check (public.is_content_admin());

drop policy if exists "admin_content_words_update" on public.words;
create policy "admin_content_words_update" on public.words
  for update to authenticated
  using (public.is_content_admin())
  with check (public.is_content_admin());

drop policy if exists "admin_content_words_delete" on public.words;
create policy "admin_content_words_delete" on public.words
  for delete to authenticated
  using (public.is_content_admin());

-- ── courses ────────────────────────────────────────────
drop policy if exists "admin_content_courses_insert" on public.courses;
create policy "admin_content_courses_insert" on public.courses
  for insert to authenticated
  with check (public.is_content_admin());

drop policy if exists "admin_content_courses_update" on public.courses;
create policy "admin_content_courses_update" on public.courses
  for update to authenticated
  using (public.is_content_admin())
  with check (public.is_content_admin());

drop policy if exists "admin_content_courses_delete" on public.courses;
create policy "admin_content_courses_delete" on public.courses
  for delete to authenticated
  using (public.is_content_admin());

-- ── course_words ───────────────────────────────────────
drop policy if exists "admin_content_course_words_insert" on public.course_words;
create policy "admin_content_course_words_insert" on public.course_words
  for insert to authenticated
  with check (public.is_content_admin());

drop policy if exists "admin_content_course_words_update" on public.course_words;
create policy "admin_content_course_words_update" on public.course_words
  for update to authenticated
  using (public.is_content_admin())
  with check (public.is_content_admin());

drop policy if exists "admin_content_course_words_delete" on public.course_words;
create policy "admin_content_course_words_delete" on public.course_words
  for delete to authenticated
  using (public.is_content_admin());

commit;
