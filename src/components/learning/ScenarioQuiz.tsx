import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight } from '../ui/ControlIcons';
import { ActionButton } from '../ui/ActionButton';
import { keepShortUnitsTogether } from '../../lib/formatText';
import { feedbackCorrect, feedbackWrong } from '../../lib/feedback';
import { answerText, digitsOnly, feedbackText, isBlankCorrect, isNumberBlank, isNumericCorrect, sentenceParts, type Scenario } from '../../lib/scenario';

type Phase = 'answer' | 'retry' | 'done';
const ANSWER_LABEL = { choice: '답 고르기', blank: '빈칸 채우기', numeric: '숫자로 답하기' } as const;

// 상황 하나로 이어지는 레슨 문제. 틀리면 실마리를 보고 한 번 더, 또 틀리면 정답과 이유를 보여준다
export const ScenarioQuiz = ({ scenario, onAnswer, onDone }: {
  scenario: Scenario;
  onAnswer: (word: string, correct: boolean, attempt: number) => void;
  onDone: (firstTryCorrect: number, total: number) => void;
}) => {
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>('answer');
  const [correct, setCorrect] = useState(false);
  const [inputs, setInputs] = useState<string[]>([]);
  const [chosen, setChosen] = useState<number | null>(null);
  const firstTryRef = useRef(0);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const step = scenario.steps[index];
  const total = scenario.steps.length;
  const last = index === total - 1;
  // 새 문제로 넘어갈 때만 질문으로 포커스를 옮긴다. 오답 뒤에는 입력칸에 그대로 둬서 고쳐 쓰고 바로 다시 낼 수 있게 한다
  useEffect(() => { headingRef.current?.focus({ preventScroll: true }); }, [index]);
  useEffect(() => { if (phase === 'done') nextRef.current?.focus({ preventScroll: true }); }, [phase]);

  const grade = (isCorrect: boolean) => {
    const attempt = phase === 'answer' ? 1 : 2;
    onAnswer(step.word, isCorrect, attempt);
    if (isCorrect) feedbackCorrect(); else feedbackWrong();
    if (isCorrect && attempt === 1) firstTryRef.current += 1;
    setCorrect(isCorrect);
    setPhase(isCorrect || attempt === 2 ? 'done' : 'retry');
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (step.type === 'numeric') grade(isNumericCorrect(step.answer ?? 0, inputs[0] ?? ''));
    else if (step.type === 'blank') grade((step.blanks ?? []).every((blank, i) => isBlankCorrect(blank, inputs[i] ?? '')));
  };

  const next = () => {
    if (last) { onDone(firstTryRef.current, total); return; }
    setIndex(i => i + 1);
    setPhase('answer');
    setInputs([]);
    setChosen(null);
  };

  const canSubmit = step.type === 'numeric'
    ? Boolean(inputs[0]?.trim())
    : (step.blanks ?? []).every((_, i) => inputs[i]?.trim());
  const setInput = (i: number, value: string) => setInputs(prev => { const copy = [...prev]; copy[i] = value; return copy; });
  const locked = phase === 'done';
  const numberBlank = (i: number) => Boolean(step.blanks?.[i] && isNumberBlank(step.blanks[i]));

  return (
    <div className="lesson-check-screen lesson-question-screen app-soft-screen" data-scenario-quiz>
      <header className="lesson-feedback-header">
        <div className="lesson-feedback-header-row"><span>상황 문제</span><span>{index + 1}/{total}</span></div>
        <div role="progressbar" aria-label="상황 문제 진행률" aria-valuemin={0} aria-valuemax={total} aria-valuenow={index + (locked ? 1 : 0)} className="lesson-feedback-progress">
          <span style={{ width: `${(index + (locked ? 1 : 0)) / total * 100}%` }} />
        </div>
      </header>

      <main className="lesson-question-content">
        <section className="lesson-feedback-situation" aria-labelledby="scenario-question">
          <p className="lesson-feedback-label">이번 상황</p>
          <p className="scenario-setting">{keepShortUnitsTogether(scenario.setting)}</p>
          <h1 id="scenario-question" ref={headingRef} tabIndex={-1} className="lesson-feedback-question scenario-question">{keepShortUnitsTogether(step.q)}</h1>
        </section>

        <section className="scenario-answer" data-answer-type={step.type} aria-labelledby="scenario-answer-label">
        <p id="scenario-answer-label" className="lesson-feedback-label">{ANSWER_LABEL[step.type]}</p>
        {step.type === 'choice' && (
          <div className="lesson-question-options" role="group" aria-labelledby="scenario-answer-label">
            {(step.options ?? []).map((option, i) => {
              const result = locked && i === step.answer ? 'correct' : chosen === i && !(locked && correct) ? 'wrong' : undefined;
              return (
                <button
                  key={option}
                  type="button"
                  data-own-sfx
                  data-scenario-result={result}
                  aria-pressed={chosen === i}
                  disabled={locked || (phase === 'retry' && chosen === i)}
                  onClick={() => { setChosen(i); grade(i === step.answer); }}
                  className="lesson-question-option"
                >
                  <span aria-hidden="true" className="lesson-question-option-number">{i + 1}</span>
                  <span className="min-w-0 flex-1">{keepShortUnitsTogether(option)}</span>
                </button>
              );
            })}
          </div>
        )}

        {step.type !== 'choice' && (
          <form id="scenario-answer" onSubmit={submit}>
            {step.type === 'blank' ? (
              <p className="scenario-sentence">
                {sentenceParts(step.sentence ?? '').map((part, i) => i % 2 === 0
                  ? <span key={i}>{part}</span>
                  : <input
                      key={i}
                      aria-label={`빈칸 ${part}`}
                      placeholder={(step.blanks?.length ?? 0) > 1 ? `답 ${part}` : '답'}
                      value={inputs[Number(part) - 1] ?? ''}
                      onChange={event => setInput(Number(part) - 1, numberBlank(Number(part) - 1) ? digitsOnly(event.target.value) : event.target.value)}
                      inputMode={numberBlank(Number(part) - 1) ? 'decimal' : undefined}
                      disabled={locked}
                      autoComplete="off"
                      className="scenario-input"
                    />)}
              </p>
            ) : (
              <label className="scenario-number">
                <input
                  aria-label={`답${step.unit ? `(${step.unit})` : ''}`}
                  value={inputs[0] ?? ''}
                  onChange={event => setInput(0, digitsOnly(event.target.value))}
                  disabled={locked}
                  inputMode="decimal"
                  placeholder="숫자"
                  autoComplete="off"
                  className="scenario-input"
                />
                {step.unit && <span>{step.unit}</span>}
              </label>
            )}
          </form>
        )}

        {phase === 'retry' && (
          <p role="status" className="scenario-hint">아깝다! {keepShortUnitsTogether(step.hint)}</p>
        )}
        </section>

        {locked && (
          <section role="status" className="lesson-feedback-reason" data-scenario-feedback={correct ? 'correct' : 'wrong'}>
            {!correct && <h3>정답: {keepShortUnitsTogether(answerText(step))}</h3>}
            <p>{keepShortUnitsTogether(feedbackText(step, correct))}</p>
          </section>
        )}
      </main>

      <footer className="lesson-result-footer">
        {locked
          ? <ActionButton ref={nextRef} fullWidth onClick={next}>{last ? '결과 보기' : '다음 문제'}<ArrowRight size={20} aria-hidden="true" /></ActionButton>
          : step.type !== 'choice' && <ActionButton fullWidth type="submit" form="scenario-answer" disabled={!canSubmit}>확인</ActionButton>}
      </footer>
    </div>
  );
};
