import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { Word } from '../types';
import { buildCustomQuizItem, lessonChecks } from '../lib/quiz';
import { feedbackCorrect, feedbackWrong } from '../lib/feedback';
import { logClick } from '../lib/analytics';
import { LessonCheckFeedback } from '../components/learning/LessonCheckFeedback';
import { LessonCheckSummary } from '../components/learning/LessonCheckSummary';
import { LearningEmptyState } from '../components/learning/LearningEmptyState';
import { keepShortUnitsTogether } from '../lib/formatText';

const LessonCheckScreen = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state as { words?: Word[]; backPath?: string; courseId?: string; nodeId?: string } | null;
  const backPath = state?.backPath ?? '/course';
  const [questions, setQuestions] = useState(() => lessonChecks(state?.words ?? []).map(({ word, quiz }) => ({ ...buildCustomQuizItem(quiz), wordId: word.id })));
  const [initialTotal] = useState(questions.length);
  const [firstCorrect, setFirstCorrect] = useState(0);
  const answerLock = useRef(false);
  const startedRef = useRef(false);
  const advancedQuestionRef = useRef<number | null>(null);
  useEffect(() => {
    if (startedRef.current || questions.length === 0) return;
    startedRef.current = true;
    logClick('lesson_check_start', { course_id: state?.courseId, node_id: state?.nodeId, total: questions.length });
  }, [questions.length, state?.courseId, state?.nodeId]);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const question = questions[index];
  const attempt = questions.slice(0, index).filter(item => item.wordId === question?.wordId).length + 1;
  const completesNode = Boolean(state?.nodeId);

  if (questions.length === 0) {
    const hasLesson = Boolean(state?.words?.length);
    return (
      <LearningEmptyState
        title={hasLesson ? '이번 레슨? 용어부터 접수!' : '용어 하나쯤, 가볍게 접수하자'}
        description={hasLesson ? '다음 학습도 내 차례지.' : '용어 하나 배우면 상황 문제도 열려. 실력 좀 보여줄까?'}
        actionLabel={hasLesson ? '다음 학습 선택하기' : '학습 시작하기'}
        onAction={() => navigate(backPath, { replace: true })}
        character="lesson"
      />
    );
  }

  if (!question) {
    return (
      <LessonCheckSummary
        correct={firstCorrect}
        total={initialTotal}
        onBack={() => navigate(backPath, { replace: true, state: { openFocus: true } })}
      />
    );
  }

  const goNext = () => {
    const questionKey = index;
    if (advancedQuestionRef.current === questionKey) return;
    advancedQuestionRef.current = questionKey;
    if (index === questions.length - 1) {
      logClick('lesson_check_complete', { course_id: state?.courseId, node_id: state?.nodeId, total: initialTotal, correct: firstCorrect, attempts: questions.length, attempt });
      if (!completesNode) {
        navigate(backPath, { replace: true, state: { openFocus: true } });
        return;
      }
    }
    answerLock.current = false;
    setIndex(index + 1);
    setSelected(null);
  };

  if (selected !== null) {
    return <LessonCheckFeedback question={question} selected={selected} number={index + 1} total={questions.length} nextLabel={!completesNode && index === questions.length - 1 ? '계속하기' : undefined} onNext={goNext} />;
  }

  return (
    <div className="lesson-check-screen lesson-question-screen app-soft-screen">
      <header className="lesson-feedback-header">
        <div className="lesson-feedback-header-row"><span>이해 확인</span><span>{index + 1}/{questions.length}</span></div>
        <div role="progressbar" aria-label="이해 확인 진행률" aria-valuemin={0} aria-valuemax={questions.length} aria-valuenow={index} className="lesson-feedback-progress">
          <span style={{ width: `${index / questions.length * 100}%` }} />
        </div>
      </header>
      <main className="lesson-question-content">
        <div className="lesson-question-intro">
          <h1>{index < initialTotal ? '이 상황, 내가 좀 아는데?' : '틀린 문제 다시 풀기'}</h1>
          <img src="/otter/poses/otter-quiz.svg" alt="" aria-hidden="true" height={64} data-otter="quiz" />
        </div>
        <section className="lesson-feedback-situation" aria-labelledby="lesson-question-prompt">
          <p className="lesson-feedback-label">이번 상황</p>
          <h2 id="lesson-question-prompt" className="lesson-feedback-question">{keepShortUnitsTogether(question.promptMain)}</h2>
        </section>
        <div className="lesson-question-options" role="group" aria-label="답 고르기">
          {question.options.map((option, optionIndex) => (
            <button
              key={optionIndex}
              type="button"
              data-own-sfx
              aria-label={option.label}
              onClick={() => {
                if (answerLock.current) return;
                answerLock.current = true;
                setSelected(optionIndex);
                logClick('lesson_check_answer', { course_id: state?.courseId, node_id: state?.nodeId, word_id: question.wordId, correct: option.isCorrect, attempt });
                if (option.isCorrect) {
                  feedbackCorrect();
                  if (index < initialTotal) setFirstCorrect(value => value + 1);
                } else {
                  feedbackWrong();
                  if (!questions.slice(index + 1).some(item => item.wordId === question.wordId)) setQuestions(previous => [...previous, question]);
                }
              }}
              className="lesson-question-option"
            >
              <span aria-hidden="true" className="lesson-question-option-number">{optionIndex + 1}</span>
              <span data-lesson-check-label className="min-w-0 flex-1">{keepShortUnitsTogether(option.label)}</span>
            </button>
          ))}
        </div>
      </main>
    </div>
  );
};

export default LessonCheckScreen;
