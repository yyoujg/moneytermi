# 학습 콘텐츠 운영
- 기존 Supabase 프로젝트의 콘텐츠 테이블만 조회한다. 사용자 기록·채점·XP·보상 RPC는 변경하지 않는다.
- words: 용어, 설명, 예문, 힌트, visuals(맞춤 객관식 포함).
- courses / course_words: 코스 및 용어 배치. learning_content: scenario(레슨 상황 퀴즈), course_title(표시 이름), welcome(첫 체험 퀴즈).
- 초기 SQL: supabase/content/runtime-learning-content-20261214.sql. 새 테이블은 anon/authenticated SELECT만 허용한다.
- Supabase Table Editor에서 행을 수정한 후 앱을 다시 열면 다음 GET에 반영된다. 진행 중인 퀴즈는 세션 스냅샷을 유지한다.
- 용어 ID나 정답 용어 자체를 변경하면 기존 진도 및 서버 채점에 영향을 줄 수 있으므로 신규 ID를 부여하거나 운영 검증 후 수정한다.
- 최초 런타임 전환 앱 버전은 1회 배포가 필요하다. 이후 데이터 변경은 배포 불필요.
- content.json/scenarios.json은 기존 테스트 fixture로 유지. npm run content는 필요할 때만 테스트 fixture 동기화에 사용한다.
- 기존 번들 방식보다 최초 앱 진입 시 네트워크 사용량이 증가한다. 운영 지표를 확인하고 필요하면 콘텐츠 버전 기반 캐시를 추가한다.
