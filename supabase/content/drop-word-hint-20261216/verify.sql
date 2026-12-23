-- apply.sql 적용 결과 확인. 세 줄 모두 기대값이어야 한다.

-- 1. words에 hint 열이 없다: true
select count(*) = 0 as hint_column_gone
from information_schema.columns
where table_schema = 'public' and table_name = 'words' and column_name = 'hint';

-- 2. 백업 행 수가 words 행 수와 같고, 초성 값이 들어 있다(적용 시점 기준 1,538행, 초성 1,501행)
select
  (select count(*) from public.words_hint_backup_20261216) as backup_rows,
  (select count(*) from public.words) as word_rows,
  (select count(*) from public.words_hint_backup_20261216 where hint ~ '[ㄱ-ㅎ]') as chosung_rows;

-- 3. 백업 표는 RLS가 켜져 있다: true
select relrowsecurity as backup_rls_on
from pg_class
where oid = 'public.words_hint_backup_20261216'::regclass;
