create or replace function public.get_tesat_course_word_index(p_course_id text)
returns jsonb language sql stable security invoker set search_path = ''
as $$ select jsonb_build_object('course',jsonb_build_object('id',c.id,'title',c.title,'category',c.category),'words',coalesce((select jsonb_agg(jsonb_build_object('id',w.id,'word',w.word,'position',cw.position) order by cw.position,w.id) from public.course_words cw join public.words w on w.id=cw.word_id where cw.course_id=c.id),'[]'::jsonb)) from public.courses c where c.level='TESAT' and c.id=p_course_id $$;
create or replace function public.get_tesat_word_detail(p_course_id text,p_word_id integer)
returns jsonb language sql stable security invoker set search_path = ''
as $$ select to_jsonb(w) from public.words w where w.id=p_word_id and exists(select 1 from public.course_words cw join public.courses c on c.id=cw.course_id where cw.word_id=w.id and cw.course_id=p_course_id and c.level='TESAT') $$;
revoke execute on function public.get_tesat_course_word_index(text) from public;
revoke execute on function public.get_tesat_word_detail(text,integer) from public;
grant execute on function public.get_tesat_course_word_index(text) to anon, authenticated;
grant execute on function public.get_tesat_word_detail(text,integer) to anon, authenticated;
