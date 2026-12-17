-- 기대: 3행 (135 512Y013, 309 511Y002, 383 902Y006)
SELECT id, word, v->>'stat' AS stat, v->>'item' AS item
FROM words, jsonb_array_elements(visuals) v
WHERE id IN (135, 309, 383) AND v->>'type' = 'ecos'
ORDER BY id;
