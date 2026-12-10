-- 적용 확인(읽기 전용)
SELECT id, word, learning_example FROM public.words WHERE id IN (155, 237, 372, 597, 733, 754, 757, 785, 842, 1098, 1233) ORDER BY id;
