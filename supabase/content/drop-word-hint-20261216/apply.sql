-- words.hint(초성 힌트) 열을 지운다.
-- 순서: fix/remove-chosung-hint가 main에 배포된 뒤 적용한다. 그 전에 지우면 배포 중인 어드민의 단어 저장이 실패한다.
-- 되돌릴 수 있게 지우기 전 값을 백업 표로 옮긴다. 백업 표는 RLS를 켜고 정책을 두지 않아 anon, authenticated가 읽지 못한다.
-- 이 열을 쓰는 뷰나 함수가 있으면 drop column이 실패하고 transaction 전체가 취소된다(cascade 안 씀).
begin;

create table public.words_hint_backup_20261216 as
  select id, hint from public.words;
alter table public.words_hint_backup_20261216 enable row level security;
revoke all on public.words_hint_backup_20261216 from anon, authenticated;

alter table public.words drop column hint;

commit;
