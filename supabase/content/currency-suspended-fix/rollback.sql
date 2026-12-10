-- apply.sql 되돌리기
BEGIN;
UPDATE public.words SET meaning = '법으로 쓸 수 없게 되어 한국은행에서 바꾸기만 할 수 있는 옛 화폐', learning_example = '예전 화폐를 가게에서는 더 쓸 수 없지만 정해진 절차로 교환할 수 있어.', news_example = '법적으로 더 이상 쓸 수 없게 된 유통정지화폐는 한국은행에서 교환만 가능하다.' WHERE id = 734 AND word = '유통정지화폐' AND meaning = '법적 효력을 잃어 돈으로 쓸 수도, 한국은행에서 바꿀 수도 없는 옛 화폐' AND learning_example = '할아버지 서랍에서 나온 1960년 백환권은 1962년 긴급통화조치로 유통이 정지된 돈이라 가게에서도 못 쓰고 한국은행에서도 바꿔 주지 않아. 상태가 좋으면 수집가에게 팔 수는 있어.' AND news_example = '법적 효력을 잃은 유통정지화폐는 한국은행에서도 교환해 주지 않아 수집용으로만 거래된다.';
SELECT count(*) AS restored FROM public.words WHERE id = 734 AND meaning = '법으로 쓸 수 없게 되어 한국은행에서 바꾸기만 할 수 있는 옛 화폐' AND learning_example = '예전 화폐를 가게에서는 더 쓸 수 없지만 정해진 절차로 교환할 수 있어.' AND news_example = '법적으로 더 이상 쓸 수 없게 된 유통정지화폐는 한국은행에서 교환만 가능하다.';
COMMIT;
