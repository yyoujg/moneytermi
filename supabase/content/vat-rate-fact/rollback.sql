-- apply.sql로 넣은 fact 항목만 지운다. 남는 항목이 없으면 visuals를 NULL로 되돌린다
UPDATE words SET visuals = (
  SELECT CASE WHEN count(*) = 0 THEN NULL ELSE jsonb_agg(v) END FROM jsonb_array_elements(visuals) v
  WHERE v->>'type' <> 'fact'
)
WHERE id = 852 AND visuals @> '[{"type":"fact"}]';
