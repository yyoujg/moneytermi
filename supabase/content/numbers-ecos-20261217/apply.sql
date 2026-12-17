-- 경제 수치 페이지용 ECOS 그래프: 미국 기준금리(383), BSI(135), CSI(309)
-- 같은 통계표의 ecos 항목이 있으면 바꾼다. 적용 후 재배포해야 앱에 반영된다
BEGIN;

UPDATE words SET visuals = COALESCE((
  SELECT jsonb_agg(v) FROM jsonb_array_elements(COALESCE(visuals, '[]'::jsonb)) v
  WHERE NOT (v->>'type' = 'ecos' AND v->>'stat' = '902Y006')
), '[]'::jsonb) || jsonb_build_array($json${
  "type": "ecos",
  "title": "미국 기준금리 최근 5년",
  "caption": "미국은 기준금리를 3.50~3.75%처럼 범위로 정해요. 이 값은 그 범위의 가운데 값이에요.",
  "stat": "902Y006",
  "item": "US",
  "cycle": "M",
  "unit": "%"
}$json$::jsonb)
WHERE id = 383 AND word = '연방준비제도(FRS)';

UPDATE words SET visuals = COALESCE((
  SELECT jsonb_agg(v) FROM jsonb_array_elements(COALESCE(visuals, '[]'::jsonb)) v
  WHERE NOT (v->>'type' = 'ecos' AND v->>'stat' = '512Y013')
), '[]'::jsonb) || jsonb_build_array($json${
  "type": "ecos",
  "title": "기업경기실사지수(BSI) 최근 5년",
  "caption": "100보다 낮으면 경기가 나쁘다고 본 기업이 더 많다는 뜻이에요. 전망은 다음 달을 내다본 값이에요.",
  "stat": "512Y013",
  "item": "99988/AA",
  "cycle": "M",
  "unit": "p",
  "series": [
    {
      "name": "기업경기실사지수(BSI) 실적",
      "stat": "512Y013",
      "item": "99988/AA"
    },
    {
      "name": "기업경기실사지수(BSI) 전망",
      "stat": "512Y014",
      "item": "99988/BA"
    }
  ]
}$json$::jsonb)
WHERE id = 135 AND word = '기업경기실사지수(BSI)';

UPDATE words SET visuals = COALESCE((
  SELECT jsonb_agg(v) FROM jsonb_array_elements(COALESCE(visuals, '[]'::jsonb)) v
  WHERE NOT (v->>'type' = 'ecos' AND v->>'stat' = '511Y002')
), '[]'::jsonb) || jsonb_build_array($json${
  "type": "ecos",
  "title": "소비자동향지수(CSI) 최근 5년",
  "caption": "100보다 낮으면 경기가 나쁘다고 본 소비자가 더 많다는 뜻이에요.",
  "stat": "511Y002",
  "item": "FMAB/99988",
  "cycle": "M",
  "unit": "p",
  "series": [
    {
      "name": "현재경기판단 CSI",
      "stat": "511Y002",
      "item": "FMAB/99988"
    },
    {
      "name": "향후경기전망 CSI",
      "stat": "511Y002",
      "item": "FMBB/99988"
    }
  ]
}$json$::jsonb)
WHERE id = 309 AND word = '소비자동향지수(CSI)';

COMMIT;
