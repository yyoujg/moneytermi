import { useEffect, useRef } from 'react';
import type { QuizItem } from '../../lib/quiz';
import { keepShortUnitsTogether } from '../../lib/formatText';
import { CharacterDialogue, SpeechBubble } from '../ui/SpeechBubble';

export const WordQuickCheck = ({ question, meaning, selected, revealed, feedbackOnly = false, onSelect }: {
  question: QuizItem;
  meaning: string;
  selected: number | null;
  revealed: boolean;
  feedbackOnly?: boolean;
  onSelect: (index: number) => void;
}) => {
  const feedbackRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!feedbackOnly) return;
    feedbackRef.current?.focus({ preventScroll: true });
  }, [feedbackOnly]);
  const answer = question.options.find(option => option.isCorrect)!;
  const correct = selected !== null && question.options[selected].isCorrect;
  if (feedbackOnly) return <section className="word-feedback-scene" aria-label="정답과 해설">
      <CharacterDialogue pose={correct ? 'correct' : 'retry'} layout="stacked" className="word-character-row word-character-stack">
        <SpeechBubble tail="bottom" tone={correct ? 'orange' : 'cream'} className="word-check-feedback word-check-feedback-page word-character-bubble">
          <h1 ref={feedbackRef} tabIndex={-1} className="type-page-title">{correct ? '정답. 내가 좀 알지!' : '잠깐만, 핵심 다시 보자.'}</h1>
          {!correct && <p className="type-reading"><strong className="type-emphasis">정답</strong> · {answer.label}</p>}
          <p className="type-reading">{keepShortUnitsTogether(question.explanation ?? meaning)}</p>
        </SpeechBubble>
      </CharacterDialogue>
    </section>;
  return <section className="word-quick-check" aria-label="단어 확인 문제">
    <CharacterDialogue pose="quiz">
      <SpeechBubble className="word-check-question word-character-bubble">
      <h1 className="type-section-title">{question.type === 'word_to_meaning' ? `${question.promptMain}의 뜻은?` : keepShortUnitsTogether(question.promptMain)}</h1>
      <p className="type-supporting">{revealed ? '다음 해설까지 보면 더 당당해지지.' : '알맞은 답 하나, 자신 있게 골라봐.'}</p>
      </SpeechBubble>
    </CharacterDialogue>
    <div className="word-check-options" role="group" aria-label="답 고르기">
      {question.options.map((option, index) => <button
        key={index}
        type="button"
        aria-label={option.label}
        aria-pressed={selected === index}
        disabled={revealed}
        data-result={revealed ? option.isCorrect ? 'correct' : selected === index ? 'wrong' : undefined : undefined}
        onClick={() => onSelect(index)}
      >
        <span className="word-check-number" aria-hidden="true">{index + 1}</span>
        <span className="word-check-option-label">{keepShortUnitsTogether(option.label)}</span>
        {(selected === index || (revealed && option.isCorrect)) && <span className="word-check-result-label">{revealed ? option.isCorrect ? '정답' : '내 선택' : '선택'}</span>}
      </button>)}
    </div>

  </section>;
};
