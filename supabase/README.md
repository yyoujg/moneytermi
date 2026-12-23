# Supabase 폴더 구조

| 폴더 | 용도 |
|---|---|
| `migrations/` | 스키마와 레거시 수동 마이그레이션 SQL |
| `content/` | 콘텐츠 변경별 apply/rollback/verify SQL과 데이터 |
| `functions/` | Edge Functions |
| `tests/` | PostgreSQL 및 멱등성 테스트 |
| `words_bok/` | 단어·코스 생성과 수동 적용 자료 |

`migrations/`의 SQL은 CI에서 실행하지 않는다. Supabase SQL Editor에서 수동 적용하며, 현재 운영 상태와 문서의 적용 기록을 함께 확인한다.
