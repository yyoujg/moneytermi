-- 기대: 4행, tutor_count 1, steps는 617=5, 491=4, 722=5, 45=5
SELECT id, word,
  (SELECT count(*) FROM jsonb_array_elements(visuals) v WHERE v->>'type' = 'tutor') AS tutor_count,
  (SELECT jsonb_array_length(v->'steps') FROM jsonb_array_elements(visuals) v WHERE v->>'type' = 'tutor') AS steps
FROM words WHERE id IN (617, 491, 722, 45) ORDER BY id;
