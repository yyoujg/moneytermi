# shadcn/ui 개편 계획

색 토큰(`src/styles/tokens.css`)의 값과 이름은 그대로 두고, 화면을 만드는 부품만 shadcn/ui 방식으로 바꾼다.

## 왜 하나

- `src/index.css`가 1,516줄이고 같은 선택자에 여러 세대의 규칙이 겹쳐 있다. 고칠 때마다 마지막 규칙을 찾아야 하고 `!important`가 늘어난다.
- 같은 모양이 화면마다 따로 만들어져 있다. 회색 트랙 탭(주제 고르기, 퀘스트), 진행 막대(퀴즈, 퀘스트, 주간), 진행 고리(주제, 퀘스트), 라디오형 보기(퀴즈)가 그렇다.
- shadcn은 부품 코드를 레포에 복사해 오는 방식이라 라이브러리 버전에 묶이지 않고, Tailwind 유틸과 CSS 변수로만 모양을 정한다. 화면별 CSS를 지우면서 부품 하나로 모을 수 있다.

## 먼저 정할 제약

| 제약 | 내용 | 결정 |
| --- | --- | --- |
| React 버전 | 최신 shadcn 부품은 React 19 기준이라 `forwardRef`가 빠져 있다. `@toss/tds-mobile`, `@toss/tds-mobile-ait`의 peer는 React 18까지다 | React 18 유지. ref가 필요한 부품(Button, Input, RadioGroupItem 등)은 가져올 때 `forwardRef`를 다시 씌운다 |
| TDS | `TDSMobileAITProvider`, `BottomSheet`(6곳), `Switch`, `TextButton`을 쓴다 | 바텀시트와 Provider는 TDS 유지. 토스 네이티브 느낌과 뒤로가기 처리를 TDS가 맡는다. 앱인토스가 비게임 앱에 TDS를 요구하는지는 콘솔 가이드에서 먼저 확인 |
| 닫기 버튼 | shadcn `Dialog`, `Sheet`는 오른쪽 위 X 버튼을 기본으로 넣는다. 자체 X/뒤로 버튼은 검수 반려 사유 | 가져올 때 X 버튼을 지운다. Dialog 계열은 마지막 단계로 미룬다 |
| 테마 | shadcn 기본 설정에 `.dark`가 있다 | 라이트만. `.dark` 블록과 `dark:` 변형은 넣지 않는다 |
| 아이콘 | shadcn 부품은 `lucide-react`를 import한다. 지금은 `@phosphor-icons/react`를 `OtterIcons.tsx`(46개)로 감싸 쓴다 | lucide로 바꾼다. `OtterIcons.tsx`의 이름이 이미 lucide 이름(`ChevronRight`, `BookOpen`, `LibraryBig` 등)이라 이 파일 안쪽만 바꾸고 호출부 18곳은 그대로 둔다 |
| 모서리 | shadcn은 `--radius` 하나에서 sm~4xl을 계산한다. 우리는 모든 상자가 `--shape-card` 하나 | `--radius-*`를 전부 `--shape-card`로 고정한다(계산식 안 씀) |
| 글꼴 | 전역 `body, body * { font-family: ... !important }` 규칙 | 그대로. 부품에 글꼴 클래스를 넣지 않는다 |
| iOS | `<button>` 안 내용이 가운데로 줄어드는 문제 | 버튼형 부품 안쪽 래퍼에 `w-full`을 기본으로 둔다 |

## 색 토큰 연결 (값은 안 바꾼다)

shadcn 부품이 쓰는 변수 이름을 기존 역할 토큰에 연결만 한다. 새 파일 `src/styles/shadcn-theme.css`에 두고 `index.css`에서 `tokens.css` 다음에 import한다.

| shadcn 변수 | 연결할 토큰 |
| --- | --- |
| `background` / `foreground` | `--color-canvas` / `--color-ink` |
| `card` / `card-foreground` | `--color-card` / `--color-ink` |
| `popover` / `popover-foreground` | `--color-card` / `--color-ink` |
| `primary` / `primary-foreground` | `--color-brand-action` / `--color-on-brand` |
| `secondary` / `secondary-foreground` | `--color-surface` / `--color-ink` |
| `muted` / `muted-foreground` | `--color-surface` / `--color-ink-3` |
| `accent` / `accent-foreground` | `--color-accent-soft` / `--color-ink` |
| `destructive` | `--color-danger-action` |
| `border` / `input` / `ring` | `--color-line` / `--color-line-strong` / `--color-brand-line` |
| `radius` | `--shape-card` |

주의
- 이름이 겹친다. shadcn 설정은 `@theme inline`에 `--color-card: var(--card)`를 만드는데 우리 역할 토큰도 `--color-card`다. 겹치는 이름(`card` 등)은 `@theme inline`에 다시 쓰지 않는다. 이미 같은 값이라 `bg-card` 유틸이 그대로 동작한다.
- 겹치지 않는 이름만 `@theme inline { --color-primary: var(--color-brand-action); ... }`처럼 추가한다.
- `src/styles/tokens.test.ts`는 역할 토큰이 팔레트만 참조하는지 본다. 연결 파일은 역할 토큰을 참조하므로 테스트 대상에서 빼거나 "연결 파일은 역할 토큰만 참조한다" 규칙을 새로 넣는다. hex를 쓰지 않는 규칙은 그대로 적용한다.

## 단계

각 단계는 PR 하나. 화면을 옮길 때 그 화면의 `index.css` 규칙을 같은 PR에서 지운다. 테스트가 쓰는 클래스(`.quiz-option`, `.quest-mission-row`, `[data-state]` 등)는 부품에 그대로 붙여 테스트를 깨지 않는다.

### 0. 확인 (코드 변경 없음)
- 앱인토스 비게임 앱의 TDS 사용 요구 여부 확인
- shadcn CLI가 React 18 프로젝트에서 내놓는 부품 코드 확인(`forwardRef` 유무)
- Radix와 Base UI 중 하나 선택. 기본값인 Radix를 권장

### 1. 기반
- `tsconfig.app.json`에 `baseUrl`, `paths: { "@/*": ["./src/*"] }`, `vite.config.ts`와 `vitest` 설정에 같은 alias
- `npx shadcn@latest init` 후 `components.json` 정리: style `new-york`, `cssVariables: true`, `tailwind.css: src/index.css`, `aliases.ui: @/components/ui`
- `clsx`, `tailwind-merge` 추가, `src/lib/utils.ts`에 `cn()`
- `src/styles/shadcn-theme.css` 추가(위 표)
- 화면 변화 없음. tsc, lint, 테스트 통과만 확인

### 1-1. 아이콘을 lucide로 (완료)
- `lucide-react` 추가, `OtterIcons.tsx`의 `createIcon`을 lucide 아이콘을 받도록 바꾼다. 이름과 기본 크기(일반 24, 조작 20)는 유지
- 모양 차이: phosphor `duotone`(옅은 채움+선), `bold`(굵은 선)가 lucide에는 없다. 일반 아이콘은 선 굵기 1.75, 조작 표시는 2.5로 맞춰 위계를 남긴다. 지금 버리고 있는 `strokeWidth` props를 다시 살린다
- 짝이 애매한 것: `Wallet`, `Coins`, `Television`(→`Tv`), `SealCheck`(→`BadgeCheck`), `CaretDoubleUp`(→`ChevronsUp`), `Vibrate`, `MusicNotes`(→`Music`)는 화면에서 하나씩 본다
- `AchievementShareButton.tsx`가 phosphor를 직접 import한다. 이것도 `OtterIcons`로 옮긴 뒤 `@phosphor-icons/react`를 삭제
- 그림 아이콘(`public/icons/stat/*.svg`, 수달, 배지)은 아이콘이 아니라 그림이라 그대로
- `StatIcons.test.tsx`의 아이콘 개수(46), `data-icon` 이름 기대는 유지되는지 확인

### 2. 기본 부품 (src/components/ui)
| shadcn 부품 | 대체 대상 |
| --- | --- |
| `Button` | `ActionButton` 안쪽 구현. 바깥 API(`fullWidth`, `variant`)는 유지 |
| `Card` | `Card.tsx` |
| `Progress` | `QuizProgressHeader` 막대, 퀘스트 `ProgressBar` |
| `Tabs` (pill 변형 하나) | 퀘스트 데일리/주간·월간, 주제 고르기 난이도 탭 |
| `RadioGroup` | 퀴즈 보기(채점 상태는 `data-option-state`로 유지) |
| `Input` | 용어 검색, 닉네임 입력(입력 글자 16px 유지) |
| `Badge` | 지금 배울 주제, 정답/내 답 표시 |
| `Separator`, `Skeleton` | 구분선, 로딩 자리 |
| `Sonner` | 이미 `sonner` 사용 중. shadcn 래퍼로 모양만 통일 |

shadcn에 없는 우리만의 모양(진행 고리, 출석 도장 칸)은 같은 규칙(`cn`, `data-slot`, 토큰 클래스)으로 `ui/ProgressRing.tsx`, `ui/DayStamps.tsx`를 만든다.

### 3. 화면 옮기기 (작은 화면부터)
1. 퀴즈 `QuizScreen` + `PracticeScreen.css`
2. 퀘스트 `HomeScreen` + `HomeScreen.css`
3. 주제 고르기/코스 `CourseScreen`
4. 마이페이지, 배지
5. 리그
6. 단어 카드, 복습, 이해 확인

### 4. 시트와 모달 (마지막)
- `AlertModal`을 shadcn `AlertDialog`로(닫기 X 없이)
- TDS `BottomSheet`는 유지하고 안쪽 내용만 새 부품으로

### 5. 정리
- 남은 `index.css` 규칙 정리
- `DESIGN.md`를 부품 기준으로 다시 쓰기
- 쓰지 않는 이미지(`public/ui/clay/quest-tabs.webp` 등) 삭제

## 단계마다 확인
- `npx tsc -b`, `npx eslint src`, `VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= npx vitest run --exclude '.claude/**' --maxWorkers=2`
- 390px, 320px 브라우저 확인과 토스 앱(iOS WebView) 실기 확인
- 화면이 바뀌는 단계는 출시노트(`docs/releases/RELEASE_NOTES.md`)를 같은 PR에 쓴다

## 하지 않는 것
- 색 토큰 값과 이름 변경
- 다크 테마
- React 19 업그레이드(TDS peer가 18까지)
