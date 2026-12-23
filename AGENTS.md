# moneytermi - Project Rules

## Stack
- React + TypeScript + Vite
- Supabase (backend/DB)
- Toss Design System (TDS) components

## Folder Structure
- `src/`: React app source, pages, components, context, hooks and domain utilities
  - `src/components/`: grouped by feature, no files directly under it
    - `celebration/`: celebration screens and achievement sharing
    - `home/`: home screen parts
    - `layout/`: top bar, tab bar, energy sheet, splash and loading
    - `league/`: league ranks and promotion
    - `learning/`: word cards, quizzes, study chat
    - `mypage/`: profile, badges, settings
    - `ui/`: shared building blocks
- `public/`: runtime images and audio used by the app
- `scripts/`: build-time content sync automation
- `docs/`: current design/release docs and design source assets
  - `docs/design/`: design rules and source assets
  - `docs/releases/`: release notes
- `supabase/`: database and content operations
  - `supabase/migrations/`: legacy/manual schema migrations
  - `supabase/content/<change>/`: change-specific apply/rollback/verify data
  - `supabase/content/legacy/`: older flat content SQL and JSON archives
  - `supabase/functions/`: Edge Functions
  - `supabase/tests/`: database tests
  - `supabase/words_bok/`: content generation scripts and seed files
- `screenshots/`: only referenced verification artifacts

Current design rules live in `DESIGN.md`. Current project guidance lives in `CLAUDE.md`.

## Code Rules
- Simplest working solution. No over-engineering.
- No abstractions for single-use operations.
- No speculative features or "you might also want..."
- Read the file before modifying it. Never edit blind.
- No docstrings or type annotations on code not being changed.
- No error handling for scenarios that cannot happen.
- Three similar lines is better than a premature abstraction.

## Review / Debug Rules
- State the bug. Show the fix. Stop.
- No suggestions beyond the scope of the request.
- Never speculate about a bug without reading the relevant code first.
- If cause is unclear: say so. Do not guess.

## Main Color
- 메인 컬러는 `#F9740E`로 고정한다.
- 메인 컬러 배경 위 글씨는 `#FFFFFF`로 고정한다. 메인 버튼과 진행 표식에도 같은 조합을 유지한다.
- 메인 버튼, 진행색, 브랜드 장식색의 색값과 역할 연결을 임의로 바꾸지 않는다.
- 대비와 가독성 조정으로 메인 컬러를 어둡게 하거나 그 위 흰 글씨를 다른 색으로 바꾸지 않는다. 다른 표면과 글자색에서 조정한다.
- 사용자가 새로운 메인 색상이나 그 위 글자색을 명시한 경우에만 이 규칙과 색상 고정 테스트를 함께 변경한다.

## Scope
- 중간 복습과 레슨 전 몸풀기는 분리하지 않는다. 각 코스(유닛) 마지막에 해당 유닛 전체 용어의 총복습 노드 1개를 둔다. 퀴즈와 총복습의 오답은 마지막 문제와 재출제 문제를 포함해 같은 퀴즈 맨 뒤에 붙이고, 정답으로 모두 마친 뒤에만 완료한다.
- 결과 화면은 노드를 최종 완료했을 때만 표시한다. 문제 수를 기준으로 삼지 않고, 중간 용어 학습과 몸풀기 및 추가 연습과 독립 복습에서는 생략한다.
- Do not touch code outside the exact request.
- Do not refactor, rename, or reformat surrounding code.

## 머니터미 변경·검증 규칙

- 요청에 적힌 동작과 변경할 파일부터 확인한다. 기존 함수와 같은 이름의 테스트를 함께 읽는다. 화면·호출부·공통 설정은 요청에 포함될 때만 바꾼다.
- 날짜·리그·미션의 경계는 기기 시간대가 아닌 한국 시간이다. `src/lib/date.ts`, `league.ts`, `periodMissions.ts`의 기존 계산을 먼저 확인한다. 주 시작값은 파일에 따라 날짜 문자열 또는 밀리초다. 단위와 반환형을 맞춘다.
- 에너지·재화는 기존 정규화와 중복 차감 방지 규칙을 재사용한다. `null`, 실제 0, 미등록을 구분한다. 조회·표시를 위해 저장이나 보상 요청을 추가하지 않는다. 서버 계약을 확인할 수 없으면 추측하지 않는다.
- 학습 목록은 기본 순서, 개수 제한을 적용하는 시점, 같은 ID의 처리 기준을 확인한다. 입력 배열·집합·객체를 직접 변경하지 않는다. 기존 함수의 기본값과 호출 방식은 유지한다.
- 동작 변경에는 같은 모듈의 `.test.ts` 또는 `.test.tsx`에 정상 사례와 결과가 갈리는 경계 사례를 추가한다. 예: 경계 직전과 정각, 같은 값과 다른 값, 중복이 제한보다 앞서는 경우. 시간은 고정해 전달한다. 단순히 구현을 그대로 계산해 기대값으로 쓰지 않는다.
- 먼저 `npm test -- src/lib/대상.test.ts`처럼 해당 파일을 실행한다. 타입 변경은 `npx tsc -p tsconfig.app.json --noEmit`, 변경한 타입스크립트 파일은 `npx eslint 파일경로`로 검사한다. 코스·학습 화면의 키보드나 표시 변경은 `npm run test:a11y`로 확인한다. 실행하지 못한 항목은 이유를 적는다.
- 관련 없는 실패를 숨기려고 검사나 기대값을 완화하지 않는다. 결과는 변경 파일, 실행 명령·통과 수, 미검증 범위 순으로 짧게 남긴다. 실험 수치는 운영 효과와 구분한다. 실제 계정·고객 정보·비밀값은 예제나 로그에 남기지 않는다.
- 기본값이 있는 매개변수가 결과를 바꾸면, 기본값과 다른 값을 넣어 전달 누락을 잡는 테스트도 작성한다. 예를 들어 에너지 상한이 4일 때 잔량 4는 가득 찬 상태다. 상한을 무시하면 실패해야 한다.
