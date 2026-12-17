-- 부가가치세(852)에 세율 fact 항목을 넣는다. 경제 수치 페이지의 법으로 정한 값에 보인다
-- 세율이 바뀌면 value와 caption만 고쳐 다시 실행하고 재배포한다
UPDATE words SET visuals = COALESCE((
  SELECT jsonb_agg(v) FROM jsonb_array_elements(COALESCE(visuals, '[]'::jsonb)) v WHERE v->>'type' <> 'fact'
), '[]'::jsonb) || jsonb_build_array($json$
{
  "type": "fact",
  "title": "부가가치세율",
  "value": "10%",
  "caption": "대부분의 물건과 서비스 값에 붙어요. 1977년 부가가치세가 생긴 뒤로 그대로예요.",
  "source": { "label": "부가가치세법 제30조", "url": "https://www.law.go.kr/법령/부가가치세법/제30조" }
}
$json$::jsonb)
WHERE id = 852 AND word = '부가가치세';
