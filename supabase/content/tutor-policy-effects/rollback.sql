-- apply.sql로 넣은 tutor 항목만 지운다
UPDATE words SET visuals = COALESCE((
  SELECT jsonb_agg(v) FROM jsonb_array_elements(visuals) v WHERE v->>'type' <> 'tutor'
), '[]'::jsonb)
WHERE id IN (617, 491, 722, 45) AND visuals @> '[{"type":"tutor"}]';
