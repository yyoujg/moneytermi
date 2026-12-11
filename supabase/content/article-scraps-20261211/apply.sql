-- 경제신문 스크랩(2026-12-11)
-- 하루 1개(KST). 기사 제목 + 캡처 1~3장 또는 기사 본문 + WHAT/WHY/SO WHAT + 모르는 단어
-- 이미지는 클라이언트가 폭 1080px JPEG로 줄인 data URL을 행에 넣는다.
-- 게스트는 x-guest-token 헤더로 식별해서 Storage 버킷의 본인 전용 규칙(auth.uid)을 쓸 수 없다.
-- 저장, 수정은 save_user_scrap RPC 하나로만 한다(스크랩, 단어, 추가 요청을 한 트랜잭션에). 삭제는 본인 행 DELETE.
BEGIN;

CREATE TABLE public.user_scraps (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  scrap_date   DATE        NOT NULL,
  images       TEXT[]      NOT NULL DEFAULT '{}' CHECK (cardinality(images) <= 3 AND length(array_to_string(images, '')) <= 3000000),
  article_title TEXT       NOT NULL DEFAULT '' CHECK (length(article_title) <= 200),
  article_text TEXT        NOT NULL DEFAULT '' CHECK (length(article_text) <= 20000),
  what         TEXT        NOT NULL CHECK (length(what) BETWEEN 1 AND 1000),
  why          TEXT        NOT NULL CHECK (length(why) BETWEEN 1 AND 1000),
  so_what      TEXT        NOT NULL CHECK (length(so_what) BETWEEN 1 AND 1000),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, scrap_date),
  CHECK (cardinality(images) > 0 OR btrim(article_text) <> '')
);

CREATE TABLE public.user_scrap_words (
  scrap_id UUID    NOT NULL REFERENCES public.user_scraps(id) ON DELETE CASCADE,
  word_id  INTEGER NOT NULL REFERENCES public.words(id) ON DELETE CASCADE,
  PRIMARY KEY (scrap_id, word_id)
);

CREATE TABLE public.word_requests (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  term       TEXT        NOT NULL CHECK (length(term) BETWEEN 1 AND 40),
  scrap_id   UUID        REFERENCES public.user_scraps(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.user_scraps      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_scrap_words ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.word_requests    ENABLE ROW LEVEL SECURITY;

CREATE POLICY "user_scraps_own_select" ON public.user_scraps
  FOR SELECT USING (
    user_id IN (
      SELECT id FROM public.profiles
      WHERE auth_id = auth.uid()
         OR guest_token = (current_setting('request.headers', true)::json->>'x-guest-token')::uuid
    )
  );

CREATE POLICY "user_scrap_words_own_select" ON public.user_scrap_words
  FOR SELECT USING (
    scrap_id IN (
      SELECT s.id FROM public.user_scraps s JOIN public.profiles p ON p.id = s.user_id
      WHERE p.auth_id = auth.uid()
         OR p.guest_token = (current_setting('request.headers', true)::json->>'x-guest-token')::uuid
    )
  );

CREATE POLICY "user_scraps_own_delete" ON public.user_scraps
  FOR DELETE USING (
    user_id IN (
      SELECT id FROM public.profiles
      WHERE auth_id = auth.uid()
         OR guest_token = (current_setting('request.headers', true)::json->>'x-guest-token')::uuid
    )
  );

-- 쓰기는 RPC만. 읽기와 본인 스크랩 삭제만 연다(word_requests는 운영자가 SQL 편집기로 본다)
-- 삭제하면 user_scrap_words는 같이 지워지고 word_requests.scrap_id는 NULL이 된다
GRANT SELECT ON public.user_scraps, public.user_scrap_words TO anon, authenticated;
GRANT DELETE ON public.user_scraps TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.save_user_scrap(
  p_images       TEXT[],
  p_article_title TEXT,
  p_article_text TEXT,
  p_what         TEXT,
  p_why          TEXT,
  p_so_what      TEXT,
  p_word_ids     INTEGER[],
  p_requests     TEXT[],
  p_scrap_id     UUID DEFAULT NULL  -- 있으면 그 스크랩을 수정(날짜는 그대로, 단어는 통째로 바꿈)
) RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_user  UUID;
  v_scrap UUID;
BEGIN
  SELECT id INTO v_user FROM public.profiles
  WHERE auth_id = auth.uid()
     OR guest_token = (current_setting('request.headers', true)::json->>'x-guest-token')::uuid
  LIMIT 1;
  IF v_user IS NULL THEN RAISE EXCEPTION 'profile not found'; END IF;
  IF cardinality(coalesce(p_word_ids, '{}')) > 30 OR cardinality(coalesce(p_requests, '{}')) > 10 THEN
    RAISE EXCEPTION 'too many words';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(coalesce(p_images, '{}')) i WHERE i NOT LIKE 'data:image/jpeg;base64,%') THEN
    RAISE EXCEPTION 'invalid image';
  END IF;

  IF p_scrap_id IS NULL THEN
    INSERT INTO public.user_scraps (user_id, scrap_date, images, article_title, article_text, what, why, so_what)
    VALUES (v_user, (now() AT TIME ZONE 'Asia/Seoul')::date, coalesce(p_images, '{}'),
            btrim(coalesce(p_article_title, '')), btrim(coalesce(p_article_text, '')),
            btrim(p_what), btrim(p_why), btrim(p_so_what))
    RETURNING id INTO v_scrap;
  ELSE
    UPDATE public.user_scraps
    SET images = coalesce(p_images, '{}'), article_title = btrim(coalesce(p_article_title, '')), article_text = btrim(coalesce(p_article_text, '')), what = btrim(p_what), why = btrim(p_why), so_what = btrim(p_so_what)
    WHERE id = p_scrap_id AND user_id = v_user
    RETURNING id INTO v_scrap;
    IF v_scrap IS NULL THEN RAISE EXCEPTION 'scrap not found'; END IF;
    DELETE FROM public.user_scrap_words WHERE scrap_id = v_scrap;
  END IF;

  INSERT INTO public.user_scrap_words (scrap_id, word_id)
  SELECT DISTINCT v_scrap, w FROM unnest(coalesce(p_word_ids, '{}')) w;

  INSERT INTO public.word_requests (user_id, term, scrap_id)
  SELECT DISTINCT v_user, btrim(t), v_scrap FROM unnest(coalesce(p_requests, '{}')) t WHERE btrim(t) <> '';

  RETURN v_scrap;
END $$;

REVOKE EXECUTE ON FUNCTION public.save_user_scrap(TEXT[], TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER[], TEXT[], UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_user_scrap(TEXT[], TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER[], TEXT[], UUID) TO anon, authenticated;

COMMIT;
