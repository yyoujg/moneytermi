// 375x812 스플래시 그림(입체 수달 + 워드마크, 바탕 투명). 화면 비율이 달라도 잘리지 않게 contain, 바탕은 --color-splash-bg
export const SplashScreen = () => (
  <div className="splash-screen start-scene" role="status" aria-live="polite" aria-label="머니터미를 불러오는 중">
    <img className="splash-art" src="/splash/splash.svg" alt="" aria-hidden="true" />
    <span className="start-orbit start-orbit-star" aria-hidden="true" />
    <span className="start-orbit start-orbit-coin" aria-hidden="true" />
    <span className="splash-spinner" aria-hidden="true" />
  </div>
);
import './StartScreen.css';
