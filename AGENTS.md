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
