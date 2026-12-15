create or replace function public.get_learning_navigation_index()
returns jsonb language sql stable security invoker set search_path = ''
as $$ select jsonb_build_object(
'courses',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'level',c.level,'title',c.title,'description',c.description,'category',c.category) order by c.sort_order,c.id) from public.courses c),'[]'::jsonb),
'courseWords',coalesce((select jsonb_agg(jsonb_build_array(cw.course_id,cw.word_id,cw.position) order by cw.course_id,cw.position,cw.word_id) from public.course_words cw),'[]'::jsonb),
'words',coalesce((select jsonb_agg(jsonb_build_array(w.id,w.word,w.difficulty,exists(select 1 from jsonb_array_elements(case when jsonb_typeof(w.visuals)='array' then w.visuals else '[]'::jsonb end) v where v->>'type'='quiz' and v->>'lessonCheck'='true' and length(btrim(coalesce(v->>'explanation','')))>0)) order by w.id) from public.words w),'[]'::jsonb)) $$;
revoke execute on function public.get_learning_navigation_index() from public;
grant execute on function public.get_learning_navigation_index() to anon, authenticated;
