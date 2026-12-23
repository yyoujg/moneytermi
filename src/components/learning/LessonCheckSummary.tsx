import { useEffect, useRef } from 'react';
import { ArrowRight } from '../ui/ControlIcons';
import { ActionButton } from '../ui/ActionButton';
import { EnergyAdPrompt } from './EnergyAdPrompt';

export type LessonCheckRoundResult = { correct: number; total: number };
const accuracyFor = ({ correct, total }: LessonCheckRoundResult) => total > 0 ? Math.round(correct / total * 100) : 0;

export const LessonCheckSummary = ({ results, onBack }: {
  results: LessonCheckRoundResult[];
  onBack: () => void;
}) => {
  const firstResult = results[0];
  const currentResult = results[results.length - 1];
  const retryRound = results.length - 1;
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => { headingRef.current?.focus({ preventScroll: true }); }, []);
  if (!firstResult || !currentResult) return null;
  const { correct, total } = currentResult;
  const accuracy = accuracyFor(currentResult);
  const currentLabel = retryRound > 0 ? '다시 풀기' : '첫 풀이';
  const title = accuracy === 100 ? '전부 정답' : '상황 문제 완료';
  return (
    <div data-lesson-check-complete className="lesson-check-screen lesson-complete-screen app-soft-screen">
      <main className="lesson-complete-content">
        <p className="lesson-complete-overline">학습 결과</p>
        <div className="lesson-complete-hero">
          <h1 ref={headingRef} tabIndex={-1}>{title}</h1>
        </div>

        {/* 점수는 큰 숫자 하나로만 보여주고, 다시 풀었을 때 첫 풀이는 한 줄로 남긴다 */}
        <section data-lesson-check-summary className="lesson-complete-summary" aria-label={`${currentLabel} 결과`}>
          <div className="lesson-complete-summary-heading">
            <h2>{currentLabel}</h2>
            {retryRound > 0 && <span data-lesson-check-first-result>첫 풀이 {firstResult.correct}/{firstResult.total}</span>}
          </div>
          <p className="lesson-complete-score"><strong>{correct}</strong><span>/ {total}</span></p>
          <div role="progressbar" aria-label={`${currentLabel} 정답률`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={accuracy} className="lesson-complete-score-track">
            <span style={{ width: `${accuracy}%` }} />
          </div>
        </section>
      </main>

      <footer className="lesson-result-footer">
        <ActionButton fullWidth onClick={onBack}>코스에서 이어 하기<ArrowRight size={20} aria-hidden="true" /></ActionButton>
        <EnergyAdPrompt from="lesson_check" />
      </footer>
    </div>
  );
};
