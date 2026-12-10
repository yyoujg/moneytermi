import { useEffect, useRef } from 'react';
import { ArrowRight } from '../ui/ControlIcons';
import { ActionButton } from '../ui/ActionButton';
import { CharacterDialogue, SpeechBubble } from '../ui/SpeechBubble';

export const LessonCheckSummary = ({ correct, total, onBack }: {
  correct: number;
  total: number;
  onBack: () => void;
}) => {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => { headingRef.current?.focus({ preventScroll: true }); }, []);
  const accuracy = total > 0 ? Math.round(correct / total * 100) : 0;
  const currentLabel = '첫 풀이';
  const title = accuracy === 100 ? '전부 정답. 내가 좀 하지!' : '상황 문제도 내가 접수!';
  return (
    <div data-lesson-check-complete className="lesson-check-screen lesson-complete-screen app-soft-screen" data-result-theme="lesson">
      <main className="lesson-complete-content">
        <p className="lesson-complete-overline">학습 결과</p>
        <CharacterDialogue pose="complete" layout="stacked" className="lesson-complete-hero">
          <SpeechBubble tail="bottom"><h1 ref={headingRef} tabIndex={-1}>{title}</h1></SpeechBubble>
        </CharacterDialogue>

        <section data-lesson-check-summary className="lesson-complete-summary" aria-label={`${currentLabel} 결과`}>
          <div className="lesson-complete-summary-heading">
            <h2>{currentLabel}</h2>
          </div>
          <p className="lesson-complete-score"><strong>{correct}</strong><span>/ {total}</span></p>
          <div role="progressbar" aria-label={`${currentLabel} 정답률`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={accuracy} className="lesson-complete-score-track">
            <span style={{ width: `${accuracy}%` }} />
          </div>
          <p className="lesson-complete-note">{correct === total ? '모든 문제를 한 번에 맞혔어.' : '틀린 문제도 모두 다시 맞혔어.'}</p>
        </section>
      </main>

      <footer className="lesson-result-footer">
        <ActionButton fullWidth onClick={onBack}>코스에서 이어 하기<ArrowRight size={20} aria-hidden="true" /></ActionButton>
      </footer>
    </div>
  );
};
