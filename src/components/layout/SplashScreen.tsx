// 앱 첫 진입: 바탕색 위에 글자 로고 하나만 둔다
export const SplashScreen = () => (
  <div className="splash-screen" role="status" aria-live="polite" aria-label="머니터미 불러오는 중">
    <img src="/splash/splash.svg" alt="" aria-hidden="true" width={207} height={62} />
  </div>
);
