import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import type { Word } from '../types';
import { useAppContext } from '../context/AppContext';
import { buildWordLessonCheck } from '../lib/wordLesson';
import { lessonChecks, type QuizItem } from '../lib/quiz';
import { selectLessonQuizWords } from '../lib/lessonQuiz';
import { tutorSteps } from '../lib/tutorSteps';
import { keepShortUnitsTogether } from '../lib/formatText';
import { feedbackCorrect, feedbackLearned, feedbackLessonComplete, feedbackWrong } from '../lib/feedback';
import { claimPromotion } from '../lib/promotion';
import { logClick } from '../lib/analytics';
import { StudyText } from '../components/learning/StudyText';
import { DailyAlarmPromptCard } from '../components/DailyAlarmPromptCard';
import { StreakCelebration } from '../components/StreakCelebration';
import { ActionButton } from '../components/ui/ActionButton';
import { ArrowRight } from '../components/ui/OtterIcons';
import './StepLearningScreen.css';

type StepLearningState = {
  words?: Word[];
  index?: number;
  backPath?: string;
  backState?: unknown;
  courseTitle?: string;
  courseId?: string;
  nodeId?: string;
};

type StepPhase = 'explain' | 'check';

const StepLearningScreen = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state as StepLearningState | null;
  const words = useMemo(() => state?.words ?? [], [state?.words]);
  const backPath = state?.backPath ?? '/course';
  const { knownWords, knownIds, allWords, setKnownWords, claimPromotionReward } = useAppContext();

  const startIndex = words.length > 0 ? Math.min(Math.max(state?.index ?? 0, 0), words.length - 1) : 0;
  const sessionWords = useMemo(() => words.slice(startIndex), [words, startIndex]);
  const total = sessionWords.length;

  const [stepIndex, setStepIndex] = useState(0);
  const [phase, setPhase] = useState<StepPhase>('explain');
  const [selected, setSelected] = useState<number | null>(null);
  const [attempt, setAttempt] = useState(1);
  const [firstTryCorrect, setFirstTryCorrect] = useState(0);
  const [finished, setFinished] = useState(false);
  const [tutorIndex, setTutorIndex] = useState(0);
  const [easierShown, setEasierShown] = useState(false);
  const [confused, setConfused] = useState<number[]>([]);
  const [openTerm, setOpenTerm] = useState<string | null>(null);
  const [tutorPick, setTutorPick] = useState<number | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const recapRef = useRef<HTMLHeadingElement>(null);
  const feedbackRef = useRef<HTMLHeadingElement>(null);
  const answerLockRef = useRef(false);
  const advanceLockRef = useRef(false);
  const startedRef = useRef(false);
  const completedRef = useRef(false);

  const word = sessionWords[stepIndex];
  const question = useMemo<QuizItem | null>(() => word
    ? buildWordLessonCheck(word, knownWords, [...sessionWords, ...allWords])
    : null, [word, knownWords, sessionWords, allWords]);
  const tutor = useMemo(() => word ? tutorSteps(word) : { steps: [] }, [word]);

  useEffect(() => {
    if (startedRef.current || total === 0) return;
    startedRef.current = true;
    logClick('step_learning_start', { course_id: state?.courseId, node_id: state?.nodeId, total });
  }, [total, state?.courseId, state?.nodeId]);

  useEffect(() => {
    advanceLockRef.current = false;
  }, [stepIndex, phase, finished]);

  useEffect(() => {
    scrollRef.current?.scrollTo?.({ top: 0 });
  }, [stepIndex, phase, tutorIndex, attempt]);

  useEffect(() => {
    if (finished) return;
    headingRef.current?.focus({ preventScroll: true });
  }, [stepIndex, phase, finished, attempt]);

  useEffect(() => {
    if (tutorIndex > 0) recapRef.current?.focus();
  }, [tutorIndex]);

  useEffect(() => {
    if (selected !== null) feedbackRef.current?.focus({ preventScroll: true });
  }, [selected]);

  useEffect(() => {
    if (!finished || completedRef.current) return;
    completedRef.current = true;
    feedbackLessonComplete();
    logClick('lesson_view_complete', { course_id: state?.courseId, node_id: state?.nodeId, total: words.length });
  }, [finished, state?.courseId, state?.nodeId, words.length]);

  const practiceWords = useMemo(() => selectLessonQuizWords(words, knownIds), [words, knownIds]);

  if (words.length === 0) return <Navigate to={backPath} replace />;

  const goBack = () => {
    navigate(backPath, { replace: true, state: { ...(state?.backState as object | undefined), openFocus: true } });
  };

  if (finished) {
    return (
      <div className="learning-completion-screen app-soft-screen flex h-full flex-col">
        <div className="flex-1 min-h-0 overflow-y-auto [&::-webkit-scrollbar]:hidden flex flex-col items-center justify-center-safe px-8 py-6 gap-5">
          <section className="learning-completion-card relative w-full max-w-sm flex flex-col items-center gap-5 px-5 py-8" aria-labelledby="step-summary-title">
            <img className="learning-completion-character" src="/otter/v5/otter-cheer.svg" data-otter="cheer" alt="" aria-hidden="true" width={128} height={128} />
            <div className="text-center anim-fade-up" style={{ '--i': 1 } as CSSProperties}>
              <h2 id="step-summary-title" className="type-result-title mb-1!">오늘 배운 내용 총정리</h2>
              <p className="type-supporting break-keep">{sessionWords.length}개 용어, 핵심만 한눈에 다시 보자.</p>
            </div>
            <ul className="step-summary-list" aria-label="오늘 배운 용어" data-step-summary>
              {sessionWords.map(item => (
                <li key={item.id} className="step-summary-item">
                  <strong className="step-summary-word">{item.word}</strong>
                  <p className="step-summary-meaning">{keepShortUnitsTogether(item.meaning)}</p>
                </li>
              ))}
            </ul>
            <div className="w-full">
              <DailyAlarmPromptCard />
              <StreakCelebration />
            </div>
          </section>
        </div>
        <div className="px-5 pb-12 flex flex-col gap-2">
          <ActionButton fullWidth onClick={goBack}>코스로 돌아가기</ActionButton>
          <ActionButton
            tone="soft"
            fullWidth
            onClick={() => lessonChecks(words).length > 0
              ? navigate('/lesson-check', { replace: true, state: { words, backPath, courseId: state?.courseId, nodeId: state?.nodeId } })
              : navigate('/quiz', { replace: true, state: { quizQueue: practiceWords, backPath, reviewMode: true, mode: 'lesson_recall', courseId: state?.courseId, lessonId: state?.nodeId } })}
          >
            더 연습하기
          </ActionButton>
        </div>
      </div>
    );
  }

  if (!word || !question) return <Navigate to={backPath} replace />;

  const stepNumber = stepIndex + 1;
  const lastStep = stepNumber === total;
  const progressValue = stepIndex + (phase === 'check' ? 0.5 : 0);
  const correct = selected !== null && question.options[selected]?.isCorrect === true;
  const answerOption = question.options.find(option => option.isCorrect);
  const tutorStep = tutor.steps[tutorIndex];
  const tutorDone = !tutorStep;

  const understood = () => {
    setTutorIndex(index => index + 1);
    setEasierShown(false);
    setOpenTerm(null);
    setTutorPick(null);
  };

  const notUnderstood = () => {
    setEasierShown(true);
    setConfused(list => list.includes(tutorIndex) ? list : [...list, tutorIndex]);
    logClick('tutor_step_confused', { course_id: state?.courseId, node_id: state?.nodeId, word_id: word.id, step: tutorIndex });
  };

  const startCheck = () => {
    answerLockRef.current = false;
    setSelected(null);
    setAttempt(1);
    setPhase('check');
  };

  const backToExplain = () => {
    if (selected !== null) return;
    answerLockRef.current = false;
    setPhase('explain');
  };

  const handleSelect = (optionIndex: number) => {
    if (selected !== null || answerLockRef.current) return;
    answerLockRef.current = true;
    const option = question.options[optionIndex];
    if (!option) return;
    setSelected(optionIndex);
    logClick('lesson_check_answer', {
      course_id: state?.courseId, node_id: state?.nodeId, word_id: word.id, correct: option.isCorrect, attempt,
    });
    if (option.isCorrect) {
      feedbackCorrect();
      if (attempt === 1) setFirstTryCorrect(count => count + 1);
    } else {
      feedbackWrong();
    }
  };

  const retryCheck = () => {
    answerLockRef.current = false;
    setSelected(null);
    setAttempt(value => value + 1);
  };

  const goNextStep = () => {
    if (selected === null || advanceLockRef.current) return;
    advanceLockRef.current = true;
    const answeredCorrect = question.options[selected]?.isCorrect === true;

    if (knownWords.length === 0) {
      logClick('activation_first_card');
      claimPromotion().then(amount => { if (amount) claimPromotionReward(amount); }).catch(() => {});
    }
    setKnownWords(prev => prev.some(item => item.id === word.id) ? prev : [...prev, word]);
    feedbackLearned();
    logClick('step_word_complete', {
      course_id: state?.courseId, node_id: state?.nodeId, word_id: word.id, correct: answeredCorrect, attempt,
    });

    if (lastStep) {
      logClick('lesson_check_complete', {
        course_id: state?.courseId, node_id: state?.nodeId, total, correct: firstTryCorrect, attempt: 1,
      });
      setFinished(true);
      return;
    }

    answerLockRef.current = false;
    setStepIndex(index => index + 1);
    setPhase('explain');
    setTutorIndex(0);
    setEasierShown(false);
    setConfused([]);
    setOpenTerm(null);
    setTutorPick(null);
    setSelected(null);
    setAttempt(1);
  };

  return (
    <div className="step-learning-screen app-soft-screen flex h-full flex-col overflow-hidden">
      <header className="step-learning-header">
        <div className="step-learning-header-row">
          <span data-step-count>스텝 {stepNumber} / {total}</span>
          <span>{phase === 'explain' ? '설명' : '이해 확인'}</span>
        </div>
        <div
          role="progressbar"
          aria-label="스텝 학습 진행률"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={progressValue}
          aria-valuetext={`${stepNumber}/${total} ${phase === 'explain' ? '설명' : '이해 확인'}`}
          className="step-learning-progress"
        >
          <span style={{ width: `${(progressValue / total) * 100}%` }} />
        </div>
      </header>

      <main ref={scrollRef} tabIndex={selected === null ? undefined : 0} className="step-learning-content">
        {phase === 'explain' ? (
          <article className="step-explain" aria-label="용어 설명">
            <div className="step-explain-hero">
              <img src="/otter/v5/otter-explain.svg" alt="" aria-hidden="true" width={96} height={96} data-otter="explain" />
              <div className="min-w-0">
                <p className="step-explain-eyebrow">스텝 {stepNumber} · 오늘의 용어</p>
                <h1 ref={headingRef} tabIndex={-1} className="step-explain-word">{word.word}</h1>
              </div>
            </div>

            <section className="step-explain-section" data-step-section="meaning">
              <h2>핵심 뜻</h2>
              <p><StudyText text={keepShortUnitsTogether(word.meaning)} word={word.word} /></p>
            </section>

            {tutorStep && (
              <section className="step-explain-section step-tutor" data-step-section="tutor" aria-live="polite">
                <h2>설명 {tutorIndex + 1} / {tutor.steps.length}</h2>
                <p><StudyText text={keepShortUnitsTogether(tutorStep.text)} word={word.word} /></p>
                {tutorStep.terms && tutorStep.terms.length > 0 && (
                  <div className="step-tutor-terms">
                    {tutorStep.terms.map(([term, meaning]) => (
                      <button key={term} type="button" aria-expanded={openTerm === term} onClick={() => setOpenTerm(openTerm === term ? null : term)}>
                        {term}{openTerm === term && <span className="step-tutor-term-meaning">{meaning}</span>}
                      </button>
                    ))}
                  </div>
                )}
                {tutorStep.table && (
                  <table className="step-tutor-table">
                    <thead><tr>{tutorStep.table.columns.map(column => <th key={column} scope="col">{column}</th>)}</tr></thead>
                    <tbody>{tutorStep.table.rows.map((row, rowIndex) => (
                      <tr key={rowIndex}>{row.map((cell, cellIndex) => cellIndex === 0 ? <th key={cellIndex} scope="row">{cell}</th> : <td key={cellIndex}>{cell}</td>)}</tr>
                    ))}</tbody>
                  </table>
                )}
                {tutorStep.check && (
                  <div className="step-tutor-check" data-tutor-check>
                    <p className="step-tutor-check-question">{tutorStep.check.q}</p>
                    <div className="step-tutor-check-options" role="group" aria-label="확인 질문 답 고르기">
                      {tutorStep.check.options.map((option, optionIndex) => (
                        <button
                          key={optionIndex}
                          type="button"
                          disabled={tutorPick !== null}
                          aria-pressed={tutorPick === optionIndex}
                          data-result={tutorPick === null ? undefined : optionIndex === tutorStep.check!.answer ? 'correct' : tutorPick === optionIndex ? 'wrong' : undefined}
                          onClick={() => setTutorPick(optionIndex)}
                        >
                          {option}
                        </button>
                      ))}
                    </div>
                    {tutorPick !== null && (
                      <p className="step-tutor-check-explanation" data-tutor-feedback={tutorPick === tutorStep.check.answer ? 'correct' : 'wrong'}>
                        <strong>{tutorPick === tutorStep.check.answer ? '맞아요.' : '여기서 많이 헷갈려요.'}</strong> {tutorStep.check.explanation}
                      </p>
                    )}
                  </div>
                )}
                {easierShown && tutorStep.easier && (
                  <p className="step-tutor-easier" data-step-easier>
                    <span className="step-explain-example-intro">더 쉽게 말하면 </span>
                    <StudyText text={keepShortUnitsTogether(tutorStep.easier)} word={word.word} />
                  </p>
                )}
              </section>
            )}

            {tutorDone && tutor.steps.length > 0 && (
              <section className="step-explain-section step-tutor-recap" data-step-section="recap">
                <h2 ref={recapRef} tabIndex={-1}>한 줄로 정리하면</h2>
                <p className="step-tutor-flow">{tutor.flow ?? word.meaning}</p>
                {confused.length > 0 && (
                  <ul className="step-tutor-confused" aria-label="막혔던 부분 다시 보기">
                    {confused.map(index => (
                      <li key={index}>
                        <p>{tutor.steps[index].text}</p>
                        {tutor.steps[index].easier && <p className="step-tutor-confused-easier">{tutor.steps[index].easier}</p>}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
          </article>
        ) : (
          <section className="step-check" aria-label="이해 확인 문제">
            {selected === null && (
              <button type="button" className="step-check-back" onClick={backToExplain}>← 설명 다시 보기</button>
            )}
            <div>
              <p className="step-check-eyebrow">스텝 {stepNumber} · 이해 확인</p>
              <h1 ref={headingRef} tabIndex={-1} className="step-check-question">
                {question.type === 'word_to_meaning' ? `${question.promptMain}의 뜻은?` : keepShortUnitsTogether(question.promptMain)}
              </h1>
              <p className="step-check-guide">{selected === null ? '알맞은 답을 하나 골라줘.' : '해설을 확인하고 다음 단계로 넘어가자.'}</p>
            </div>

            <div className="step-check-options" role="group" aria-label="답 고르기">
              {question.options.map((option, optionIndex) => {
                const revealed = selected !== null;
                const isSelected = selected === optionIndex;
                return (
                  <button
                    key={optionIndex}
                    type="button"
                    aria-pressed={isSelected}
                    disabled={revealed}
                    data-result={revealed ? option.isCorrect ? 'correct' : isSelected ? 'wrong' : undefined : undefined}
                    onClick={() => handleSelect(optionIndex)}
                  >
                    <span className="step-check-number">{optionIndex + 1} </span>
                    <span className="step-check-option-label">{keepShortUnitsTogether(option.label)}</span>
                    {revealed && option.isCorrect && <span className="step-check-result-label"> 정답</span>}
                    {revealed && isSelected && !option.isCorrect && <span className="step-check-result-label"> 내 선택</span>}
                  </button>
                );
              })}
            </div>

            {selected !== null && (
              <section
                className="step-check-feedback"
                role="status"
                aria-live="polite"
                aria-label="정답과 해설"
                data-step-feedback={correct ? 'correct' : 'wrong'}
              >
                <h2 ref={feedbackRef} tabIndex={-1}>{correct ? '정답. 제법인데?' : '오답. 자신감은 정답이었는데.'}</h2>
                {!correct && <p className="step-check-answer"><strong>정답</strong> · {keepShortUnitsTogether(answerOption?.label ?? '')}</p>}
                <p className="step-check-explanation">{keepShortUnitsTogether(question.explanation ?? word.meaning)}</p>
              </section>
            )}
          </section>
        )}
      </main>

      <footer className="step-learning-footer">
        {phase === 'explain' && tutorStep && (tutorStep.check && tutorPick === null ? null : easierShown ? (
          <ActionButton fullWidth onClick={understood}>이제 알겠어요</ActionButton>
        ) : (
          <>
            {tutorStep.easier && <ActionButton tone="soft" fullWidth onClick={notUnderstood}>모르겠어요</ActionButton>}
            <ActionButton fullWidth onClick={understood}>이해됐어요</ActionButton>
          </>
        ))}
        {phase === 'explain' && tutorDone && (
          <ActionButton fullWidth onClick={startCheck}>
            이해 확인 문제 풀기<ArrowRight size={20} aria-hidden="true" />
          </ActionButton>
        )}
        {phase === 'check' && selected !== null && (
          <>
            {!correct && <ActionButton tone="soft" fullWidth onClick={retryCheck}>한 번 더 풀기</ActionButton>}
            <ActionButton fullWidth onClick={goNextStep}>
              {lastStep ? '오늘 배운 내용 정리하기' : '다음 단계로'}<ArrowRight size={20} aria-hidden="true" />
            </ActionButton>
          </>
        )}
      </footer>
    </div>
  );
};

export default StepLearningScreen;
