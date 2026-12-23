-- 적용 확인(읽기 전용): 문장 끝이 「다.」로 남은 자세한 뜻
SELECT id, word, detailed_meaning FROM public.words WHERE detailed_meaning ~ '다\.(\s|$)' ORDER BY id;
