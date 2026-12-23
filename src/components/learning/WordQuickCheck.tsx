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
  const explanation = question.explanation ?? meaning;
  // 오답 아래에 '정답' 칸을 또 두면 채점이 엇갈려 보인다. 해설에 답이 이미 있으면 해설만 보여준다
  const plain = (text: string) => text.replace(/[\s.]/g, '');
  const needsAnswer = !correct && !plain(explanation).includes(plain(answer.label));
  if (feedbackOnly) return <section className="word-feedback-scene" aria-label="정답과 해설">
        <div ref={feedbackRef} tabIndex={-1} className="word-check-feedback word-check-feedback-page">
          <p className="word-check-status" data-result={correct ? 'correct' : 'wrong'}>{correct ? '정답' : '오답'}</p>
          {needsAnswer && <p className="type-reading">맞는 답은 <strong className="type-emphasis">{keepShortUnitsTogether(answer.label)}</strong></p>}
          <p className="type-reading">{keepShortUnitsTogether(explanation)}</p>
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
        {keepShortUnitsTogether(option.label)}
      </ChoiceButton>)}
    </div>

  </section>;
};
