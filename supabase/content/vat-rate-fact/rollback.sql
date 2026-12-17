UPDATE words SET visuals = COALESCE((
  SELECT jsonb_agg(v) FROM jsonb_array_elements(visuals) v WHERE v->>'type' <> 'fact'
), '[]'::jsonb)
WHERE id = 852 AND visuals @> '[{"type":"fact"}]';
