import { useEffect, useRef } from 'react';
import type { QuizItem } from '../../lib/quiz';
import { keepShortUnitsTogether } from '../../lib/formatText';
import { ChoiceButton } from '../ui/ChoiceButton';

export const WordQuickCheck = ({ question, meaning, selected, revealed, feedbackOnly = false, onSelect }: {
  question: QuizItem;
  meaning: string;
  selected: number | null;
  revealed: boolean;
  feedbackOnly?: boolean;
  onSelect: (index: number) => void;
}) => {
  const feedbackRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!feedbackOnly) return;
    feedbackRef.current?.focus({ preventScroll: true });
  }, [feedbackOnly]);
  const answer = question.options.find(option => option.isCorrect)!;
  const correct = selected !== null && question.options[selected].isCorrect;
  if (feedbackOnly) return <section className="word-feedback-scene" aria-label="정답과 해설">
        <div ref={feedbackRef} tabIndex={-1} className="word-check-feedback word-check-feedback-page">
          <p className="word-check-status" data-result={correct ? 'correct' : 'wrong'}>{correct ? '정답' : '오답'}</p>
          {!correct && <p className="type-reading"><strong className="type-emphasis">정답</strong> · {answer.label}</p>}
          <p className="type-reading">{keepShortUnitsTogether(question.explanation ?? meaning)}</p>
        </div>
    </section>;
  return <section className="word-quick-check" aria-label="단어 확인 문제">
    <div className="word-check-question">
      <p className="type-reading">{question.type === 'word_to_meaning' ? `${question.promptMain}의 뜻은?` : keepShortUnitsTogether(question.promptMain)}</p>
      {revealed && <p className="type-supporting">다음 해설까지 보면 더 당당해지지.</p>}
    </div>
    <div className="word-check-options" role="group" aria-label="답 고르기">
      {question.options.map((option, index) => <ChoiceButton
        key={index}
        type="button"
        aria-label={option.label}
        aria-pressed={selected === index}
        disabled={revealed}
        state={revealed ? option.isCorrect ? 'correct' : selected === index ? 'wrong' : 'muted' : selected === index ? 'selected' : 'default'}
        onClick={() => onSelect(index)}
      >
        <span className="word-check-number" aria-hidden="true">{index + 1}</span>
        <span className="word-check-option-label">{keepShortUnitsTogether(option.label)}</span>
        {(selected === index || (revealed && option.isCorrect)) && <span className="word-check-result-label">{revealed ? option.isCorrect ? '정답' : '내 선택' : '선택'}</span>}
      </ChoiceButton>)}
    </div>

  </section>;
};
