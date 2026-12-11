# 경제신문 스크랩 스펙

앱은 완성된 캡처를 첨부하고, 단어와 3줄을 기록하는 곳이다. 드로잉 도구는 없다.

## 흐름

| 단계 | 어디서 | 내용 |
|---|---|---|
| 1 지면 고르기, 캡처 | 앱 밖(프레스리더) | 1면 / 1면 연계 기사 캡처 |
| 2 박스, 형광펜 | 앱 밖(사진 편집 등) | WHAT / WHY / SO WHAT 박스, 노란 밑줄 |
| 3 기사 넣기 | 앱 | `사진` / `글` 중 하나. 사진은 표시가 끝난 이미지 1~3장, 글은 기사 제목과 본문 붙여 넣기 |
| 4 단어 | 앱 | 글로 넣으면 본문에 나온 앱 용어를 자동으로 찾아 띄움(눌러서 추가, 모두 추가). 용어 검색 -> 스크랩에 추가, 저장 때 처음 보는 단어는 단어장(모르는 단어)과 SRS(내일 복습)에 넣음 / DB에 없으면 추가 요청 |
| 5 3줄 정리 | 앱 | WHAT / WHY / SO WHAT 입력칸 3개. 위에 기사(사진은 핀치 줌, 글은 스크롤)를 붙여 두고(sticky) 보면서 작성 |
| 6 저장 | 앱 | 기사(사진 또는 글)와 3줄이 있으면 저장. 아카이브 N/30 |

- 진입: 하단 탭(퀘스트 자리) `/scrap`, 작성 `/scrap/new`
- `/scrap`: 아카이브 N/30, 달력(스크랩한 날 점), 날짜를 누르면 그날 스크랩(이미지 또는 기사 글, 3줄, 단어 칩 -> `/word-card`)
- 기사 제목은 사진, 본문 방식 모두 따로 적는다(선택, 200자). 보기 화면 맨 위에 제목
- 기사 글로 저장한 스크랩은 모르는 단어로 넣은 용어가 본문에 나올 때마다 밑줄 링크(누르면 `/word-card`)
- 수정: 그날 스크랩의 `수정` -> `/scrap/new?edit=YYYY-MM-DD`(칸을 채워 열고 같은 스크랩을 고침, 날짜는 그대로)
- 삭제: `삭제` -> 확인 시트 -> 본인 행 DELETE. 단어장에 넣은 단어는 남음. 오늘 것을 지우면 오늘 다시 쓸 수 있음
- 하루 1개(KST). 오늘 이미 했으면 작성 버튼을 막고 작성 화면도 안내만 보여줌

## 데이터 (`supabase/content/article-scraps-20261211/`)

| 테이블 | 컬럼 |
|---|---|
| `user_scraps` | user_id, scrap_date(KST, UNIQUE(user_id, scrap_date)), images[](0~3), article_text(2만 자 이하), what, why, so_what. CHECK(사진 1장 이상 또는 글) |
| `user_scrap_words` | scrap_id, word_id |
| `word_requests` | user_id, term, scrap_id |

- 이미지: Storage 버킷 대신 `user_scraps.images`에 JPEG data URL로 저장. 게스트는 `x-guest-token` 헤더로 식별해서 Storage의 본인 전용 규칙(auth.uid)을 쓸 수 없기 때문
  - 클라이언트가 폭 1080px, 높이 3240px 안으로 줄이고 장당 95만 자 안에 들 때까지 JPEG 품질을 낮춤. 3장 합계 300만 자 CHECK
  - 달력은 `scrap_date`만 읽고, 이미지는 날짜를 눌렀을 때 그날 것만 읽음
- 쓰기: `save_user_scrap` RPC 하나(SECURITY DEFINER, 스크랩, 단어, 추가 요청을 한 트랜잭션에, scrap_date는 서버가 KST로 정함). `p_scrap_id`를 주면 수정(단어는 통째로 바꿈)
- 권한: anon은 `user_scraps` SELECT, DELETE(본인 행), `user_scrap_words` SELECT. 삭제하면 단어 연결은 같이 지워지고 `word_requests.scrap_id`는 NULL
- 단어장/SRS: 저장 성공 뒤 클라이언트가 `setUnknownWords`로 넣고 AppContext가 `word_progress` 저장과 SRS 시드를 맡음
- 앨범: 토스 앱에서는 `Device.getPhotos({ maxCount, maxWidth: 1080, base64: true })`, 브라우저에서는 `<input type="file" multiple>`. `apps-in-toss.config.ts`에 `photos: read` 권한

## 남은 일

- SQL을 운영에 적용한 뒤에 클라이언트를 머지
- 토스 앱 실기기에서 사진첩 선택, 권한 거부 흐름 확인
