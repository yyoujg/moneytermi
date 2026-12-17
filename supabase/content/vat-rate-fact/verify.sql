-- 기대: 1행, value 10%
SELECT id, word, v->>'value' AS value, v->'source'->>'url' AS url
FROM words, jsonb_array_elements(visuals) v
WHERE id = 852 AND v->>'type' = 'fact';
