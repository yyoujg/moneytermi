create or replace function public.get_tesat_course_catalog()
returns table(id text,title text,category text,word_count integer)
language sql stable security invoker set search_path = ''
as $$ select c.id,c.title,c.category,count(cw.word_id)::integer from public.courses c left join public.course_words cw on cw.course_id=c.id where c.level='TESAT' group by c.id,c.title,c.category,c.sort_order order by c.sort_order,c.id $$;
create or replace function public.get_tesat_course_content(p_course_id text)
returns jsonb language sql stable security invoker set search_path = ''
as $$ select jsonb_build_object('course',to_jsonb(c),'links',coalesce((select jsonb_agg(jsonb_build_object('course_id',cw.course_id,'word_id',cw.word_id,'position',cw.position) order by cw.position,cw.word_id) from public.course_words cw where cw.course_id=c.id),'[]'::jsonb),'words',coalesce((select jsonb_agg(to_jsonb(w) order by w.id) from public.words w where exists(select 1 from public.course_words cw where cw.course_id=c.id and cw.word_id=w.id)),'[]'::jsonb)) from public.courses c where c.level='TESAT' and c.id=p_course_id $$;
revoke execute on function public.get_tesat_course_catalog() from public;
revoke execute on function public.get_tesat_course_content(text) from public;
grant execute on function public.get_tesat_course_catalog() to anon, authenticated;
grant execute on function public.get_tesat_course_content(text) to anon, authenticated;
