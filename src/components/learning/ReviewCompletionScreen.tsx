import { useEffect, useRef } from 'react';
import { StreakCelebration } from '../StreakCelebration';
import { ActionButton } from '../ui/ActionButton';
import { RotateCcw } from '../ui/ControlIcons';
import { CharacterDialogue, SpeechBubble } from '../ui/SpeechBubble';

// 복습 결과는 전달받은 실제 값을 표시한다. 보상 계산·재출제는 이 화면에서 하지 않는다.
export const ReviewCompletionScreen = ({ initialTotal, firstCorrect, note, onAction }: {
  initialTotal: number;
  firstCorrect: number;
  note: string;
  onAction: () => void;
}) => {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => { headingRef.current?.focus({ preventScroll: true }); }, []);

  return (
    <div className="review-complete-screen app-soft-screen" data-result-theme="review">
      <main className="review-complete-content">
        <CharacterDialogue pose="complete" layout="stacked" className="review-complete-hero">
          <SpeechBubble tail="bottom">
          <p className="review-complete-overline">오늘의 복습</p>
          <h1 ref={headingRef} tabIndex={-1}>복습도 접수. 기억력 좀 봐.</h1>
          </SpeechBubble>
        </CharacterDialogue>

        <section className="review-complete-summary" aria-label={`첫 시도 ${initialTotal}문제 중 ${firstCorrect}개 정답`}>
          <div className="review-complete-summary-heading">
            <span className="review-complete-summary-icon" aria-hidden="true"><RotateCcw size={20} /></span>
            <h2>이번 복습 기록</h2>
          </div>
          <dl className="review-complete-stats">
            <div className="review-complete-stat-main"><dt>첫 시도 정답</dt><dd data-review-correct><strong>{firstCorrect}</strong><span>개</span></dd></div>
            <div className="review-complete-stat-total"><dt>다시 본 문제</dt><dd data-review-total><strong>{initialTotal}</strong><span>문제</span></dd></div>
          </dl>
          <div className="review-complete-note"><p>{note}</p></div>
        </section>

        <div className="review-complete-extras"><StreakCelebration /></div>
      </main>
      <footer className="review-complete-footer"><ActionButton fullWidth onClick={onAction}>학습 홈으로</ActionButton></footer>
    </div>
  );
};
