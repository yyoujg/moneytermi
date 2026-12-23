-- 적용 확인(읽기 전용)
SELECT id, word, meaning, detailed_meaning FROM public.words WHERE id IN (1, 130, 145, 217, 263, 283, 306, 311, 333, 354, 390, 499, 683, 685, 815, 862, 898, 1028, 1131) ORDER BY id;
