-- apply.sql 되돌리기: hint 열을 다시 만들고 백업 표의 값을 채운다.
-- apply 뒤에 새로 만든 단어는 백업이 없어 빈 값('')이 된다.
begin;

alter table public.words add column hint text not null default '';
update public.words w
set hint = b.hint
from public.words_hint_backup_20261216 b
where b.id = w.id;
alter table public.words alter column hint drop default;

commit;

-- 값이 돌아온 것을 확인한 뒤 백업 표를 지운다.
-- drop table public.words_hint_backup_20261216;
