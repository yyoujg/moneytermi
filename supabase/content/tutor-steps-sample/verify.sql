-- 두 단어에 tutor가 하나씩, 단계 4개씩 들어갔는지 확인한다 (기대: 2행, tutor_count 1, steps 4)
SELECT id, word,
  (SELECT count(*) FROM jsonb_array_elements(visuals) v WHERE v->>'type' = 'tutor') AS tutor_count,
  (SELECT jsonb_array_length(v->'steps') FROM jsonb_array_elements(visuals) v WHERE v->>'type' = 'tutor') AS steps,
  jsonb_array_length(visuals) AS visuals_count
FROM words WHERE id IN (45, 722) ORDER BY id;
