# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Moneytermi is an Apps in Toss mini-app (Toss WebView) for learning economics terms through a card -> quiz -> spaced-review loop. User-facing text is Korean.

## Commands

```bash
npm run dev            # Vite dev server (localhost:5173)
npm test               # vitest run (jsdom, setup in src/test/setup.ts)
npx vitest run src/pages/CourseScreen.test.tsx          # one file
npx vitest run src/pages/CourseScreen.test.tsx -t "name" # one test
npm run lint           # eslint .
npx tsc -b             # type check (CI uses this)
npm run build          # npm run content && vite build && ait build
npm run content        # regenerate src/content/content.json from Supabase
```

- `npm run content` (and therefore `npm run build`) reads `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` via `process.loadEnvFile()`; it needs Node 20.12+ and a `.env`.
- The full vitest suite can take several minutes and has been OOM-killed locally; `--maxWorkers=2` helps.
- When local `.claude/worktrees/` exists, exclude it from Vitest with `--exclude '.claude/**'`.

## Repository Layout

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

## Deploy

- Pushing to `main` deploys automatically (`.github/workflows/deploy.yml`): `npm test` -> `npm run lint` -> `npx tsc -b` -> `npm run build` -> `ait deploy`. A push to main is a production release; get explicit approval first.
- The CI test step runs **without** Supabase env vars. `src/lib/supabase.ts` throws at import when they are missing, so any test that imports a screen which (transitively) imports `../lib/supabase` must `vi.mock('../lib/supabase', ...)`. Passing locally with a `.env` does not prove CI will pass; reproduce with `VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= npx vitest run`.
- Release notes live in `docs/releases/RELEASE_NOTES.md` (top section per release + a "토스 콘솔 출시노트" block pasted into the Toss console for review). Write them in the same PR as the release; fill deploymentId after deploy.
- Toss review constraints that have caused rejections: no custom back/close buttons (the Toss nav bar owns them), light theme only.

## Architecture

- **State**: no state library. `src/context/AppContext.tsx` owns learning content, word progress (SRS), missions, energy, wallet/XP and quiz submission; `src/hooks/useAuth.tsx` (AuthProvider) owns identity. Both are consumed through hooks across all screens.
- **Identity**: guest profiles keyed by a local `guest_token` sent as `x-guest-token` (`getGuestClient` in `src/lib/supabase.ts`), recovered across reinstalls via the Toss anonymous key and the `resolve_profile_by_toss_key` RPC. Without the Toss bridge (browser dev) it falls back to plain guest creation.
- **Server-authoritative economy**: XP, combos, missions, check-in, league settlement and rewards are computed by Postgres RPCs (`submit_quiz_answer_once`, `claim_mission_reward`, `claim_period_mission`, `checkin`, `settle_league`, ...). The client never writes points directly; anon only has limited `profiles` updates.
- **Learning content is bundled, not fetched**: `scripts/sync-content.mjs` dumps `words`/`course_words`/`courses` into `src/content/content.json` at build time (egress savings); `AppContext` loads it with a dynamic `import()` so it ships as a separate chunk. Editing content in the DB only reaches users after a redeploy.
- **DB changes are manual**: `supabase/content/<change>/{apply,rollback,verify}.sql` folders (and older `supabase/migrations/migration_*.sql`) are applied by hand in the Supabase SQL editor; CI does not run them. When client code depends on a new RPC/table, its SQL must already be applied in production before merging.
- **Edge Functions** (`supabase/functions/naver-news`, `ecos-series`, `daily-term-push`, `toss-register-push`) proxy external APIs or handle push registration so keys stay server-side; they are deployed separately from the app.
- **Routing/landing**: `src/App.tsx` defines routes and resolves the initial route from the Toss scheme URI (`resolveLandingTarget` + `src/lib/landing.ts`).

## Styling

- Tailwind 4 + TDS (`@toss/tds-mobile`) + a large `src/index.css`. Design rules are in `DESIGN.md`.
- `src/styles/tokens.css` has two layers: a raw palette (`--brown-*`, `--gray-*`, ...) and role tokens (`--color-*`, `--shape-*`, `--box-pad-*`) that may only reference the palette. `src/styles/tokens.test.ts` enforces this (no hex in role tokens or in `index.css`, contrast checks, exact radius values) - update it when changing token values.
- One radius for every box: `--shape-card` (other shape tokens alias it); inner padding `--box-pad-y`/`--box-pad-x`.
- `index.css` contains several generations of rules for the same selectors; later rules win. Before editing a selector, grep all of its occurrences and change the effective (last/most specific) one.
- A global `body, body * { font-family: ... !important }` rule exists; font overrides need higher specificity plus `!important`. TDS components carry their own emotion styles, so overrides at the end of `index.css` often need `!important`.
- iOS Safari (the Toss WebView) lays out differently from Chrome, e.g. content inside `<button>` shrinks and centers unless given `width: 100%`. Chrome checks alone do not cover it.

## Project Rules

### Code Rules
- Simplest working solution. No over-engineering.
- No abstractions for single-use operations.
- No speculative features or "you might also want..."
- Read the file before modifying it. Never edit blind.
- No docstrings or type annotations on code not being changed.
- No error handling for scenarios that cannot happen.
- Three similar lines is better than a premature abstraction.

### Review / Debug Rules
- State the bug. Show the fix. Stop.
- No suggestions beyond the scope of the request.
- Never speculate about a bug without reading the relevant code first.
- If cause is unclear: say so. Do not guess.

### Scope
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
