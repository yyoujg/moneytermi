create table public.dialogue_study_progress (
 user_id uuid not null references public.profiles(id) on delete cascade,
 course_id text not null references public.courses(id) on delete cascade,
 word_id integer not null references public.words(id) on delete cascade,
 completed_at timestamptz not null default now(),
 primary key (user_id, course_id, word_id)
);
alter table public.dialogue_study_progress enable row level security;
revoke all on public.dialogue_study_progress from public, anon, authenticated;
grant select, insert on public.dialogue_study_progress to anon, authenticated;
create policy dialogue_progress_read on public.dialogue_study_progress for select to anon, authenticated using (user_id = (select public.current_profile_id()));
create policy dialogue_progress_insert on public.dialogue_study_progress for insert to anon, authenticated with check (user_id = (select public.current_profile_id()) and exists (select 1 from public.course_words cw join public.courses c on c.id = cw.course_id where cw.course_id = dialogue_study_progress.course_id and cw.word_id = dialogue_study_progress.word_id and c.level = 'TESAT'));
