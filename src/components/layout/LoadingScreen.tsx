// 로딩 화면: OG 입체 수달이 책을 읽는 그림과 SVG 안 CSS 모션. 화면 전환(지연 로딩) 대기에 쓴다.
// 300ms 안에 끝나는 로딩은 보여주지 않는다(깜빡임 방지). 문구는 화면에 쓰지 않고 스크린 리더에만 2.4초마다 바꿔 알린다. 앱 첫 진입은 스플래시(SplashScreen)
import { useEffect, useState } from 'react';
import './StartScreen.css';

const MESSAGES = ['학습을 준비하고 있어.', '경제 용어를 불러오고 있어.', '곧 시작할게.'];

export const LoadingScreen = ({ message, delayMs = 300 }: { message?: string; delayMs?: number }) => {
  const [visible, setVisible] = useState(delayMs === 0);
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    if (delayMs === 0) return;
    const t = setTimeout(() => setVisible(true), delayMs);
    return () => clearTimeout(t);
  }, [delayMs]);

  useEffect(() => {
    if (message || !visible) return;
    const t = setInterval(() => setIdx(i => (i + 1) % MESSAGES.length), 2400);
    return () => clearInterval(t);
  }, [message, visible]);

  if (!visible) return null;
  return (
    <div className="loading-screen start-scene" role="status" aria-live="polite">
      <div className="loading-stage start-character-stage" aria-hidden="true">
        <span className="start-orbit start-orbit-star" />
        <span className="start-orbit start-orbit-coin" />
        <img className="loading-otter" src="/loading/otter-study.svg" alt="" />
        <span className="loading-shadow" />
      </div>
      <p className="sr-only">{message ?? MESSAGES[idx]}</p>
      <div className="loading-dots" aria-hidden="true"><i /><i /><i /></div>
    </div>
  );
};
