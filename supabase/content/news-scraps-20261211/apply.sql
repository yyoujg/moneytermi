-- 경제신문 스크랩(2026-12-11): 기사 캡처 1장 + WHAT/WHY/SO WHAT + 모르는 단어
-- 이미지는 클라이언트에서 긴 변 1080px JPEG로 줄인 data URL을 그대로 행에 넣는다.
-- Storage 버킷은 x-guest-token 헤더 RLS를 쓸 수 없어 테이블 컬럼으로 둔다.
-- 달력 조회는 image_data를 빼고 읽고, 날짜를 눌렀을 때만 그날 이미지를 읽는다.
BEGIN;

CREATE TABLE public.news_scraps (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  scrap_date  DATE        NOT NULL,
  image_data  TEXT        NOT NULL CHECK (image_data LIKE 'data:image/jpeg;base64,%' AND length(image_data) <= 1000000),
  what        TEXT        NOT NULL DEFAULT '' CHECK (length(what) <= 1000),
  why         TEXT        NOT NULL DEFAULT '' CHECK (length(why) <= 1000),
  so_what     TEXT        NOT NULL DEFAULT '' CHECK (length(so_what) <= 1000),
  word_ids    INTEGER[]   NOT NULL DEFAULT '{}' CHECK (cardinality(word_ids) <= 30),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_news_scraps_user_date ON public.news_scraps(user_id, scrap_date);

ALTER TABLE public.news_scraps ENABLE ROW LEVEL SECURITY;

CREATE POLICY "news_scraps_own" ON public.news_scraps
  FOR ALL USING (
    user_id IN (
      SELECT id FROM public.profiles
      WHERE auth_id = auth.uid()
         OR guest_token = (current_setting('request.headers', true)::json->>'x-guest-token')::uuid
    )
  );

GRANT SELECT, INSERT, DELETE ON public.news_scraps TO anon, authenticated;

COMMIT;
