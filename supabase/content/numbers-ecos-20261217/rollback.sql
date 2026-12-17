-- apply.sql로 넣은 ecos 항목만 지운다. 남는 항목이 없으면 visuals를 NULL로 되돌린다
UPDATE words SET visuals = (
  SELECT CASE WHEN count(*) = 0 THEN NULL ELSE jsonb_agg(v) END FROM jsonb_array_elements(visuals) v
  WHERE NOT (v->>'type' = 'ecos' AND v->>'stat' = '902Y006')
)
WHERE id = 383 AND visuals @> '[{"stat":"902Y006"}]';

UPDATE words SET visuals = (
  SELECT CASE WHEN count(*) = 0 THEN NULL ELSE jsonb_agg(v) END FROM jsonb_array_elements(visuals) v
  WHERE NOT (v->>'type' = 'ecos' AND v->>'stat' = '512Y013')
)
WHERE id = 135 AND visuals @> '[{"stat":"512Y013"}]';

UPDATE words SET visuals = (
  SELECT CASE WHEN count(*) = 0 THEN NULL ELSE jsonb_agg(v) END FROM jsonb_array_elements(visuals) v
  WHERE NOT (v->>'type' = 'ecos' AND v->>'stat' = '511Y002')
)
WHERE id = 309 AND visuals @> '[{"stat":"511Y002"}]';
