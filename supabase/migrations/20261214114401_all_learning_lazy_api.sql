create or replace function public.get_learning_course_catalog()
returns table(id text,title text,category text,level text,word_count integer)
language sql stable security invoker set search_path = ''
as $$ select c.id,c.title,c.category,c.level,count(cw.word_id)::integer from public.courses c left join public.course_words cw on cw.course_id=c.id group by c.id,c.title,c.category,c.level,c.sort_order order by c.sort_order,c.id $$;
create or replace function public.get_learning_course_word_index(p_course_id text)
returns jsonb language sql stable security invoker set search_path = ''
as $$ select jsonb_build_object('course',jsonb_build_object('id',c.id,'title',c.title,'category',c.category,'level',c.level),'words',coalesce((select jsonb_agg(jsonb_build_object('id',w.id,'word',w.word,'position',cw.position) order by cw.position,w.id) from public.course_words cw join public.words w on w.id=cw.word_id where cw.course_id=c.id),'[]'::jsonb)) from public.courses c where c.id=p_course_id $$;
create or replace function public.get_learning_word_detail(p_word_id integer)
returns jsonb language sql stable security invoker set search_path = ''
as $$ select to_jsonb(w) from public.words w where w.id=p_word_id $$;
revoke execute on function public.get_learning_course_catalog() from public;
revoke execute on function public.get_learning_course_word_index(text) from public;
revoke execute on function public.get_learning_word_detail(integer) from public;
grant execute on function public.get_learning_course_catalog() to anon, authenticated;
grant execute on function public.get_learning_course_word_index(text) to anon, authenticated;
grant execute on function public.get_learning_word_detail(integer) to anon, authenticated;
