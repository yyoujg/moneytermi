-- 적용 확인(읽기 전용)
SELECT id, word, news_example FROM public.words WHERE id IN (33, 42, 51, 55, 71, 76, 80, 148, 327, 333, 381, 459, 461, 465, 519, 658, 676, 683, 709, 720, 762, 938, 1023, 1047, 1168) ORDER BY id;
