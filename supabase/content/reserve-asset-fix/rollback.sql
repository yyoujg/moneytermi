-- apply.sql 되돌리기
BEGIN;
UPDATE public.words SET learning_example = '은행이 예금 지급에 대비해 중앙은행 예치금 외에 국채 같은 준비자산도 보유해.', news_example = '지급준비자산제도에 따라 은행들은 지급준비금 외에 국채 등 일정한 준비자산을 추가로 보유해야 한다.' WHERE id = 549 AND word = '지급준비자산제도' AND learning_example = '금융통화위원회가 필요하다고 판단해 요구하면, 은행은 한국은행에 맡긴 지급준비금과 별도로 국채나 통화안정증권 같은 준비자산을 더 보유해야 해.' AND news_example = '한국은행법은 금융통화위원회가 필요하면 은행에 지급준비금과 별도로 국채 등 지급준비자산을 보유하도록 요구할 수 있게 정하고 있다.';
SELECT count(*) AS restored FROM public.words WHERE id = 549 AND learning_example = '은행이 예금 지급에 대비해 중앙은행 예치금 외에 국채 같은 준비자산도 보유해.' AND news_example = '지급준비자산제도에 따라 은행들은 지급준비금 외에 국채 등 일정한 준비자산을 추가로 보유해야 한다.';
COMMIT;
