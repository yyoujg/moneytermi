-- 적용 확인(읽기 전용)
SELECT id, word, related_words FROM public.words WHERE id IN (8, 38, 41, 53, 63, 93, 184, 307, 313, 358, 366, 382, 417, 441, 480, 509, 524, 572, 609, 644, 664, 665, 736, 900, 990, 1015, 1135, 1170) ORDER BY id;
