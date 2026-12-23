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
