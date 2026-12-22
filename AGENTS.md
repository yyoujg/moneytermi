# moneytermi - Project Rules

## Stack
- React + TypeScript + Vite
- Supabase (backend/DB)
- Toss Design System (TDS) components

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

## Scope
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
