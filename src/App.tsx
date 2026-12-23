import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AlertModal } from './components/ui/AlertModal';
import { Component, type ReactNode, type ErrorInfo } from 'react';
import * as Sentry from '@sentry/react';
import { closeView, graniteEvent, getSchemeUri } from '@apps-in-toss/web-framework';
import { AppProvider, useAppContext } from './context/AppContext';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { WELCOME_KEY, isDefaultNickname } from './constants';
import { NicknameSheet } from './components/mypage/NicknameSheet';
import { parseLandingPath, parseReferrer } from './lib/landing';
import { logScreen, logClick } from './lib/analytics';
import { resolveBackEventAction } from './lib/backEvent';
import NavBar from './components/layout/NavBar';
import { TopBar } from './components/layout/TopBar';
import { BadgeCelebration } from './components/mypage/BadgeCelebration';
import { LeaguePromotionCelebration } from './components/league/LeaguePromotionCelebration';
import { LeagueRankCelebration } from './components/league/LeagueRankCelebration';
import { PointCelebration } from './components/celebration/PointCelebration';
import { SplashScreen } from './components/layout/SplashScreen';
import { LoadingScreen as StudyLoading } from './components/layout/LoadingScreen';
import { useTapHaptics } from './hooks/useTapHaptics';
import { Storage } from './lib/storage';
// 처음 오는 사람의 첫 화면이라 따로 받지 않고 첫 묶음에 둔다
import WelcomeScreen from './pages/WelcomeScreen';
import { LazyMotion, MotionConfig, domMax, m, useReducedMotion } from 'motion/react';

const HomeScreen = React.lazy(() => import('./pages/HomeScreen'));
const CourseScreen = React.lazy(() => import('./pages/CourseScreen'));
const ReviewScreen = React.lazy(() => import('./pages/ReviewScreen'));
const QuizScreen = React.lazy(() => import('./pages/QuizScreen'));
const LessonCheckScreen = React.lazy(() => import('./pages/LessonCheckScreen'));
const LessonIntroScreen = React.lazy(() => import('./pages/LessonIntroScreen'));
const StepLearningScreen = React.lazy(() => import('./pages/StepLearningScreen'));
const WordCardScreen = React.lazy(() => import('./pages/WordCardScreen'));
const LeagueScreen = React.lazy(() => import('./pages/LeagueScreen'));
const LeagueRulesScreen = React.lazy(() => import('./pages/LeagueRulesScreen'));
const BadgesScreen = React.lazy(() => import('./pages/BadgesScreen'));
const MyPageScreen = React.lazy(() => import('./pages/MyPageScreen'));
const DailyAlarmPromptScreen = React.lazy(() => import('./pages/DailyAlarmPromptScreen'));
const AdminScreen = React.lazy(() => import('./pages/AdminScreen'));

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ErrorBoundary]', error, info.componentStack);
    Sentry.captureException(error, { tags: { source: 'react_boundary' } });
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex flex-col items-center justify-center h-full gap-4 px-6 text-center">
          <p className="text-lg font-bold text-[var(--color-ink)]">앱에 문제가 생겼어</p>
          <p className="text-sm text-[var(--color-ink-3)]">앱을 다시 시작해 줘.</p>
          <button
            onClick={() => closeView()}
            className="mt-2 px-5 py-2 rounded-button bg-brand-500 text-sm font-bold text-white active:opacity-80"
          >
            다시 시작
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

// 앱 첫 진입(데이터 준비)은 스플래시, 화면 전환 대기는 달리 로딩 화면
const LoadingScreen = SplashScreen;

// 첫 화면 코드를 받는 동안에도 스플래시를 이어 보여줘 로딩 화면이 두 번 뜨지 않게 한다
let firstScreenShown = false;
const MarkFirstScreen = ({ pathname }: { pathname: string }) => {
  React.useEffect(() => { if (pathname !== '/') firstScreenShown = true; }, [pathname]);
  return null;
};

let resolvedLanding: string | null = null;
let resolvedLandingIsDirect = false;
function resolveLandingTarget(): string {
  if (resolvedLanding) return resolvedLanding;
  let schemeUri = '';
  try {
    schemeUri = getSchemeUri();
  } catch {
    schemeUri = '';
  }
  const target = parseLandingPath(schemeUri);
  resolvedLandingIsDirect = target !== null;
  logClick('entry', { referrer: parseReferrer(schemeUri), target: target ?? '' });
  resolvedLanding = target ?? '/course';
  return resolvedLanding;
}

const LandingRoute = () => {
  const target = resolveLandingTarget();
  const { knownWords, xp } = useAppContext();
  const [seenWelcome, setSeenWelcome] = React.useState<boolean | null>(null);

  React.useEffect(() => {
    if (target !== '/course' || resolvedLandingIsDirect) return;
    if (knownWords.length > 0 || xp > 0) {
      setSeenWelcome(true);
      return;
    }
    let active = true;
    Storage.getItem(WELCOME_KEY)
      .then(value => { if (active) setSeenWelcome(value === '1'); })
      .catch(() => { if (active) setSeenWelcome(true); });
    return () => { active = false; };
  }, [target, knownWords.length, xp]);

  if (target !== '/course' || resolvedLandingIsDirect) return <Navigate to={target} replace />;
  if (seenWelcome === null) return <LoadingScreen />;
  // 첫 화면은 지금 학습 중인 주제 화면(CourseScreen이 ?resume=1을 진행 중 주제·코스로 바꾼다)
  return <Navigate to={seenWelcome ? '/course?resume=1' : '/welcome'} replace />;
};

const BackEventHandler = () => {
  const navigate = useNavigate();

  React.useEffect(() => {
    let unsubscription: (() => void) | undefined;
    try {
      unsubscription = graniteEvent.addEventListener('backEvent', {
        onEvent: () => {
          const action = resolveBackEventAction(typeof window !== 'undefined' ? window.history.state?.idx : 0);
          if (action === 'back') {
            navigate(-1);
            return;
          }

          try { closeView(); } catch { /* AIT 브리지 없는 브라우저 환경 */ }
        },
      });
    } catch {
      // AIT 브리지가 없는 브라우저 dev 환경: 백 이벤트 등록 생략
    }

    return () => unsubscription?.();
  }, [navigate]);

  return null;
};

const ScreenLogger = () => {
  const location = useLocation();
  React.useEffect(() => {
    logScreen('screen_view', { path: location.pathname });
  }, [location.pathname]);
  return null;
};

// 기본 닉네임이면 앱을 쓰기 전에 직접 정하게 한다.
const NicknameGate = () => {
  const { pathname } = useLocation();
  const { user, updateNickname } = useAuth();
  if (pathname === '/' || pathname === '/welcome' || !user || !isDefaultNickname(user.nickname)) return null;
  return (
    <NicknameSheet
      open
      required
      currentNickname={user.nickname}
      onClose={() => {}}
      onSave={updateNickname}
    />
  );
};

const Layout = () => {
  const location = useLocation();
  const { pathname } = location;
  const { ready, missionRewards, dismissMissionReward } = useAppContext();
  // 문제를 풀거나 읽는 중엔 미션 축하로 흐름을 끊지 않는다. 학습 화면을 나가면 대기열을 보여준다
  const learning = ['/quiz', '/word-card', '/review', '/lesson-check', '/lesson-intro', '/step-learning', '/daily-alarm'].some(p => pathname.startsWith(p));
  // 학습 화면은 오른쪽에서 들어오고, 학습을 끝내고 탭으로 돌아올 땐 왼쪽에서 들어온다. 탭끼리는 페이드만
  const [nav, setNav] = React.useState({ pathname, learning, slide: 0 });
  if (nav.pathname !== pathname) setNav({ pathname, learning, slide: learning ? 1 : nav.learning ? -1 : 0 });
  const { slide } = nav;
  const reduceMotion = useReducedMotion();

  if (!ready) return <LoadingScreen />;

  return (
    <div className="flex-1 w-full h-full flex flex-col relative">
      <NicknameGate />
      <BadgeCelebration />
      <LeaguePromotionCelebration />
      <LeagueRankCelebration />
      <TopBar />
      <React.Suspense fallback={firstScreenShown ? <StudyLoading /> : <LoadingScreen />}>
      <MarkFirstScreen pathname={pathname} />
      {/* 경로가 바뀌면 래퍼가 다시 마운트되며 등장. 끝나면 transform: none이라 안쪽 fixed 오버레이가 갇히지 않는다 */}
      <m.div
        key={pathname}
        className="flex-1 min-h-0 flex flex-col"
        initial={reduceMotion ? false : { opacity: 0, x: slide * 32 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: slide ? 0.26 : 0.16, ease: [0.22, 1, 0.36, 1] }}
      >
      <Routes>
        <Route path="/" element={<LandingRoute />} />
        <Route path="/welcome" element={<WelcomeScreen />} />
        <Route path="/daily-alarm" element={<DailyAlarmPromptScreen />} />
        <Route path="/home" element={<HomeScreen />} />
        <Route path="/course" element={<CourseScreen />} />
        <Route path="/course/topics" element={<CourseScreen />} />
        <Route path="/league" element={<LeagueScreen />} />
        <Route path="/review" element={<ReviewScreen />} />
        <Route path="/my" element={<MyPageScreen />} />
        <Route path="/my/badges" element={<BadgesScreen />} />
        {/* 관련 용어 클릭처럼 같은 라우트로 다시 navigate해도 새로 마운트 — 이전 index/단계가 새 단어 목록에 남지 않게 */}
        <Route path="/word-card" element={<WordCardScreen key={location.key} />} />
        <Route path="/league/rules" element={<LeagueRulesScreen />} />
        <Route path="/quiz" element={<QuizScreen />} />
        <Route path="/lesson-check" element={<LessonCheckScreen />} />
        <Route path="/lesson-intro" element={<LessonIntroScreen />} />
        <Route path="/step-learning" element={<StepLearningScreen />} />
      </Routes>
      </m.div>
      </React.Suspense>
      <NavBar />
      {!learning && missionRewards[0] && (
        <PointCelebration key={missionRewards.length} reward={missionRewards[0]} onClose={dismissMissionReward} />
      )}
    </div>
  );
};

const AdminLoading = () => (
  <div className="flex h-[100dvh] items-center justify-center text-sm text-[var(--color-ink-3)]">
    관리자 화면을 불러오는 중…
  </div>
);

// 토스 미니앱 화면. /admin에서는 AppProvider·AuthProvider·진동 훅을 마운트하지 않는다.
const AppExperience = () => {
  useTapHaptics();   // 모든 버튼 누름에 짧은 진동
  return (
    <AuthProvider>
    <AppProvider>
      {/* 끌기(단어 카드 그림)·순서 이동(미션)까지 쓰니 domAnimation이 아닌 domMax */}
      <LazyMotion features={domMax} strict>
      <MotionConfig reducedMotion="user">
        <BackEventHandler />
        <ScreenLogger />
        <AlertModal />
        {/* 상단 인셋은 더하지 않는다 — 토스 웹뷰는 네이티브 내비게이션 바 아래에서 시작해 상태바와 겹치지 않는다.
            하단 인셋은 NavBar가 직접 처리한다. */}
        <div data-app-shell className="w-full max-w-md mx-auto bg-[var(--color-canvas)] h-[100dvh] overflow-hidden relative font-sans text-[var(--color-ink)] flex flex-col">
          <ErrorBoundary>
            <Layout />
          </ErrorBoundary>
        </div>
      </MotionConfig>
      </LazyMotion>
    </AppProvider>
    </AuthProvider>
  );
};

const RootRoutes = () => {
  const { pathname } = useLocation();
  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    return (
      <React.Suspense fallback={<AdminLoading />}>
        <AdminScreen />
      </React.Suspense>
    );
  }
  return <AppExperience />;
};

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <RootRoutes />
      </BrowserRouter>
    </ErrorBoundary>
  );
}
