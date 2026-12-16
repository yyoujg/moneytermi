import { useState, useMemo, useEffect, useRef } from 'react';
import { Check, X } from '../components/ui/OtterIcons';
import { useNavigate, useLocation } from 'react-router-dom';
import type { Word } from '../types';
import { useAppContext } from '../context/AppContext';
import { useAuth } from '../hooks/useAuth';
import { useSettings } from '../hooks/useSettings';
import { markNodeDone } from '../lib/pathProgress';
import { feedbackCorrect, feedbackWrong, feedbackQuizComplete } from '../lib/feedback';
import { logClick } from '../lib/analytics';
import { AchievementShareButton } from '../components/AchievementShareButton';
import { ActionButton } from '../components/ui/ActionButton';
import { CharacterDialogue, SpeechBubble } from '../components/ui/SpeechBubble';
import { XpIcon } from '../components/StatIcons';
import { buildQuizItem, pickQuizType, type QuizOption, type QuizItem } from '../lib/quiz';
import { shouldScheduleRetry } from '../lib/review';
import { takeShuffled } from '../lib/random';
import { LearningCompletionScreen } from '../components/learning/LearningCompletionScreen';
import { EnergyAdPrompt } from '../components/learning/EnergyAdPrompt';
import { ENERGY_ACTION_COST, ENERGY_STREAK_TARGET } from '../constants';
import { navigateAfterLearning } from '../lib/dailyAlarmPrompt';
import { LearningEmptyState } from '../components/learning/LearningEmptyState';
import { QuizProgressHeader } from '../components/learning/QuizProgressHeader';
import { praiseForAnswer } from '../lib/praise';
import { keepShortUnitsTogether } from '../lib/formatText';
import { QuizAnswerFeedback } from '../components/learning/QuizAnswerFeedback';
import { createQuizRequestId, type QuizAnswerResult } from '../lib/quizSubmission';
import { m } from 'motion/react';

// 토스 공유 시트로 보내는 텍스트. 줄마다 끊어 읽히게 한다
const quizShareMessage = (modeLabel: string, total: number, accuracy: number, maxCombo: number, words: Word[]) => {
  const learned = words.slice(0, 3).map(word => word.word).join(' · ');
  return [
    `머니터미 ${modeLabel} ${total}문제 · 정답률 ${accuracy}%${maxCombo >= 3 ? ` ${maxCombo}연속 정답까지` : ''}`,
    learned && `오늘 본 용어: ${learned}`,
    '내 실력은 기록으로 말하지. 너도 한 판?',
  ].filter(Boolean).join('\n');
};

const QuizScreen = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { xp, allWords, knownWords, courses, submitQuizAnswer, recordReview, refreshWallet, spendEnergy, earnEnergy } = useAppContext();
  const { user } = useAuth();

  // 단어 id → 코스 카테고리 (오답 보기를 같은 주제로 뽑기 위함)
  const categoryOf = useMemo(() => {
    const map = new Map<number, string>();
    for (const c of courses) for (const w of c.words) map.set(w.id, c.category);
    return (id: number) => map.get(id);
  }, [courses]);

  const navState = location.state as {
    quizQueue?: Word[];
    backPath?: string;
    nodeId?: string;
    lessonId?: string;
    courseId?: string;
    reviewMode?: boolean;
    mode?: 'lesson_recall' | 'lesson_warmup' | 'course_review' | 'course_quiz';
    nextRoute?: { pathname: string; state?: unknown; label?: string };
  } | null;
  const passedQueue: Word[] = navState?.quizQueue ?? [];
  const mode = navState?.mode ?? 'quiz';
  const backPath = navState?.backPath ?? '/home';
  const completesNode = Boolean(navState?.nodeId) && !navState?.nextRoute && mode !== 'lesson_warmup' && mode !== 'lesson_recall';
  const sessionLabel = mode === 'course_review' ? '유닛 총복습' : '퀴즈';
  // state 없이 진입하면 아는 단어 10개를 한 번만 섞는다. 렌더마다 섞으면 문제가 바뀐다.
  const [randomQueue, setRandomQueue] = useState<Word[]>([]);
  useEffect(() => {
    if (passedQueue.length > 0 || knownWords.length === 0) return;
    setRandomQueue(current => current.length > 0 ? current : takeShuffled(knownWords, 10));
  }, [passedQueue.length, knownWords]);
  const baseQueue: Word[] = passedQueue.length > 0 ? passedQueue : randomQueue;
  // 오답은 정답으로 풀 때까지 같은 퀴즈의 맨 뒤에 붙인다.
  const [retryQueue, setRetryQueue] = useState<{ word: Word; quizItem: QuizItem }[]>([]);
  const quizQueue: Word[] = [...baseQueue, ...retryQueue.map(item => item.word)];

  const [currentQuizIndex, setCurrentQuizIndex] = useState(0);
  // 티어는 XP 기준이다. 부스트로 배수가 붙을 수 있어 클라에서 계산하지 않고 시작 시점 값을 기억한다.
  const xpAtStart = useRef(xp);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [answerPending, setAnswerPending] = useState(false);
  const [submissionMessage, setSubmissionMessage] = useState<string | null>(null);
  const answerLock = useRef(false);
  const attemptRef = useRef<{ requestId: string; wordId: number; answer: string; receipt: QuizAnswerResult | null } | null>(null);
  const [gradingConflict, setGradingConflict] = useState(false);
  const mountedRef = useRef(true);
  useEffect(() => { mountedRef.current = true; return () => { mountedRef.current = false; }; }, []);
  const questionHeadingRef = useRef<HTMLHeadingElement>(null);
  const questionContentRef = useRef<HTMLDivElement>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [firstCorrect, setFirstCorrect] = useState(0);
  const [shake, setShake] = useState(false);
  const streakRef = useRef(0);   // 이 세션의 연속 정답 수. ENERGY_STREAK_TARGET마다 에너지 +1
  const { soundOn, vibrationOn } = useSettings();
  const reviewRecordedIds = useRef<Set<number>>(new Set());
  const completedRef = useRef(false);
  const startedRef = useRef(false);
  useEffect(() => {
    if (startedRef.current || baseQueue.length === 0) return;
    startedRef.current = true;
    logClick('quiz_start', { mode, total: baseQueue.length, node_id: navState?.nodeId ?? navState?.lessonId, course_id: navState?.courseId });
  }, [baseQueue.length, mode, navState?.nodeId, navState?.lessonId, navState?.courseId]);

  const currentWord = quizQueue[currentQuizIndex];
  const retryItem = retryQueue[currentQuizIndex - baseQueue.length]?.quizItem;
  const quizItem = useMemo(() => {
    if (!currentWord) return null;
    return retryItem ?? buildQuizItem(pickQuizType(currentWord), currentWord, knownWords, allWords, categoryOf);
  // 저장 중에는 문제를 고정하고 다음 문제에서 최신 용어 목록을 반영한다.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentWord?.id, currentQuizIndex, retryItem]);

  // 퀴즈 완료 시 앱 리뷰 요청 (플랫폼이 노출 제어)
  const finished = quizQueue.length > 0 && currentQuizIndex >= quizQueue.length;
  useEffect(() => {
    if (!finished || completedRef.current) return;
    completedRef.current = true;
    // 등급은 주간 순위로 오르므로(서버 정산) 퀴즈 중에는 승급이 없다. 정답률에 따라서만 피드백한다
    feedbackQuizComplete(correctCount === quizQueue.length);
    logClick('quiz_complete', { mode, total: baseQueue.length, correct: firstCorrect, attempts: quizQueue.length, node_id: navState?.nodeId ?? navState?.lessonId, course_id: navState?.courseId });
    if (completesNode && navState?.nodeId) markNodeDone(navState.nodeId, user?.id);   // 패스의 퀴즈·복습 노드를 완료 표시
    void refreshWallet();   // m4(퀴즈 N문제)·50XP 보너스는 서버가 올린다 — 세션 끝에 한 번 읽는다
    if (!completesNode) {
      if (navState?.nextRoute) navigate(navState.nextRoute.pathname, { replace: true, state: navState.nextRoute.state });
      else navigate(backPath, { replace: true, state: { openFocus: true } });
    }
  }, [correctCount, firstCorrect, finished, navState?.nodeId, navState?.lessonId, navState?.courseId, navState?.nextRoute, mode, baseQueue.length, quizQueue.length, refreshWallet, xp, navigate, backPath, user?.id, completesNode]);

  useEffect(() => {
    if (finished) return;
    answerLock.current = false;
    if (questionContentRef.current) questionContentRef.current.scrollTop = 0;
    questionHeadingRef.current?.focus({ preventScroll: true });
  }, [currentWord?.id, currentQuizIndex, finished]);

  useEffect(() => {
    if (status !== 'idle' || answerPending || !submissionMessage) return;
    questionContentRef.current?.querySelector<HTMLButtonElement>('.quiz-option[aria-pressed="true"]')?.scrollIntoView?.({ block: 'nearest' });
  }, [status, answerPending, submissionMessage]);

  // 풀 문제가 없을 때(아는 단어 0개로 딥링크 진입 등). 완료 화면으로 보내면 "0문제 완료 🎉"가 뜬다.
  if (quizQueue.length === 0) {
    return (
      <LearningEmptyState
        title="퀴즈 전엔 용어부터 접수하지"
        character="quiz"
        description="용어 하나 배우면 퀴즈도 열려. 아는 척할 준비 좀 해볼까?"
        actionLabel="용어 배우러 가기"
        onAction={() => navigate('/course', { replace: true })}
      />
    );
  }

  // 완료 화면
  if (currentQuizIndex >= quizQueue.length) {
    if (!completesNode) return null;
    const accuracy = baseQueue.length > 0 ? Math.round((firstCorrect / baseQueue.length) * 100) : 0;
    const completionTitle = mode === 'course_review' ? '유닛 총복습 완료!' : '퀴즈 한 판, 내가 접수!';

    return (
      <LearningCompletionScreen
        title={completionTitle}
        subtitle={`${baseQueue.length}문제 중 ${firstCorrect}문제를 한 번에 맞혔어!`}
        actionLabel={navState?.nextRoute?.label ?? (backPath.startsWith('/course') ? '주제로 돌아가기' : '퀘스트로')}
        onAction={() => {
          // 결과 화면을 넘어갈 때 1을 쓴다. 레슨 앞 워밍업은 결과 화면 없이 레슨으로 넘어가 여기 오지 않는다
          void spendEnergy(ENERGY_ACTION_COST, 'quiz_complete');
          if (navState?.nextRoute) void navigateAfterLearning(navigate, navState.nextRoute.pathname, navState.nextRoute.state);
          else void navigateAfterLearning(navigate, backPath, { openFocus: true });
        }}
        secondaryAction={<AchievementShareButton card={{
          kind: 'quiz', title: completionTitle, value: `${accuracy}%`, unit: '첫 도전 정답률',
          description: `${sessionLabel} ${baseQueue.length}문제 중 ${firstCorrect}문제 정답`,
          stats: [{ label: '획득 XP', value: `+${Math.max(0, xp - xpAtStart.current)}` }, { label: '최대 연속 정답', value: `${maxCombo}회` }],
        }} linkMessage={quizShareMessage(sessionLabel, baseQueue.length, accuracy, maxCombo, baseQueue)} />}
      >
        {/* 끝 화면은 한 문장(위)과 보상 한 줄만. 정답률·연속 기록은 문장과 겹쳐 뺐다 */}
        <section className="quiz-result-stats anim-fade-up" role="group" aria-label="퀴즈 결과 요약" style={{ '--i': 2 } as React.CSSProperties}>
          <p className="quiz-result-xp"><XpIcon size={20} className="quiz-result-icon" /><span>획득 XP</span><m.strong initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 12, delay: 0.2 }}>+{Math.max(0, xp - xpAtStart.current)}</m.strong></p>
        </section>
        <AchievementShareButton className="w-full anim-fade-up" card={{
          kind: 'quiz', title: completionTitle, value: `${accuracy}%`, unit: '첫 도전 정답률',
          description: `${sessionLabel} ${baseQueue.length}문제 중 ${firstCorrect}문제 정답`,
          stats: [{ label: '획득 XP', value: `+${Math.max(0, xp - xpAtStart.current)}` }, { label: '최대 연속 정답', value: `${maxCombo}회` }],
        }} linkMessage={quizShareMessage(sessionLabel, baseQueue.length, accuracy, maxCombo, baseQueue)} />
        <EnergyAdPrompt from="quiz_complete" />
      </LearningCompletionScreen>
    );
  }

  // 서버에서 정답으로 확인한 횟수를 기준으로 표시하며 재출제로 분모가 늘어나지 않는다.
  const progressPercent = Math.min(100, (correctCount / baseQueue.length) * 100);
  const retrying = currentQuizIndex >= baseQueue.length;

  const handleSelect = async (option: QuizOption) => {
    if (status !== 'idle' || answerLock.current) return;
    answerLock.current = true;
    setAnswerPending(true);
    setSubmissionMessage(null);
    try {
      const attempt = attemptRef.current ?? {
        requestId: createQuizRequestId(), wordId: currentWord.id, answer: option.answer, receipt: null,
      };
      attemptRef.current = attempt;
      setSelected(attempt.answer);
      const res = attempt.receipt ?? await submitQuizAnswer(attempt.wordId, attempt.answer, 'mc', false, currentQuizIndex === 0, attempt.requestId);
      if (!mountedRef.current) return;
      if (!res) {
        setSubmissionMessage('답안 전송을 확인하지 못했어. 같은 답안으로 다시 저장해 줘.');
        return;
      }
      attempt.receipt = res;
      if (!reviewRecordedIds.current.has(attempt.wordId)) {
        const saved = await recordReview(attempt.wordId, res.correct, false);
        if (!mountedRef.current) return;
        if (!saved) {
          setSubmissionMessage('학습 기록 저장을 확인하지 못했어. 같은 답안으로 다시 저장해 줘.');
          return;
        }
        reviewRecordedIds.current.add(attempt.wordId);
      }
      const firstAttempt = currentQuizIndex < baseQueue.length;
      logClick('quiz_answer', { mode, word_id: attempt.wordId, correct: res.correct, first_attempt: firstAttempt, node_id: navState?.nodeId ?? navState?.lessonId, course_id: navState?.courseId });
      if (firstAttempt && res.correct) setFirstCorrect(value => value + 1);
      setCombo(res.combo);
      setMaxCombo(value => Math.max(value, res.combo));
      const conflict = res.correct !== option.isCorrect;
      setGradingConflict(conflict);
      if (conflict) setSubmissionMessage('문제 정보와 서버 채점이 달라 정답 표시를 생략했어. 최신 학습 내용으로 다시 확인해 줘.');
      setStatus(res.correct ? 'correct' : 'wrong');
      if (res.correct) {
        feedbackCorrect(soundOn, vibrationOn, res.combo);
        setCorrectCount(value => value + 1);
        streakRef.current += 1;
        if (streakRef.current % ENERGY_STREAK_TARGET === 0) earnEnergy(1, 'quiz_streak');
      } else {
        feedbackWrong();
        streakRef.current = 0;
        setShake(true);
        setTimeout(() => { if (mountedRef.current) setShake(false); }, 500);
        if (shouldScheduleRetry(quizQueue, currentQuizIndex, attempt.wordId)) setRetryQueue(queue => [...queue, { word: currentWord, quizItem: quizItem! }]);
      }
    } catch {
      if (mountedRef.current) setSubmissionMessage('답안 전송을 확인하지 못했어. 같은 답안으로 다시 저장해 줘.');
    } finally {
      answerLock.current = false;
      if (mountedRef.current) setAnswerPending(false);
    }
  };

  const goNextQuestion = () => {
    if (answerLock.current || answerPending || status === 'idle') return;
    answerLock.current = true;
    attemptRef.current = null;
    setGradingConflict(false);
    setCurrentQuizIndex(i => i + 1);
    setSelected(null);
    setStatus('idle');
    setSubmissionMessage(null);
  };
  const confirmAnswer = () => {
    const option = quizItem?.options.find(candidate => candidate.answer === selected);
    if (option) void handleSelect(option);
  };
  const streakMessage = combo >= 3 ? `${combo}연속!` : null;
  const answeredCorrectly = status === 'correct';
  const correctOption = quizItem?.options.find(option => option.isCorrect);
  const answerLabel = gradingConflict ? '' : quizItem?.type === 'word_to_meaning' ? currentWord.meaning : correctOption?.label ?? currentWord.word;
  const showGrading = status !== 'idle' && !gradingConflict;
  const otterPose = !showGrading ? 'quiz' : answeredCorrectly ? 'correct' : 'retry';

  return (
    <div className="quiz-screen practice-screen app-soft-screen flex flex-col h-full">
      <QuizProgressHeader
        label={retrying ? '다시 풀기' : sessionLabel}
        right={<span className="quiz-progress-count">{retrying ? `남은 ${quizQueue.length - currentQuizIndex}문제` : <><strong>{currentQuizIndex + 1}</strong> / {baseQueue.length}</>}</span>}
        progress={progressPercent}
        streakText={streakMessage}
        durationClass="duration-500"
      />

      {/* 콘텐츠 — 뜻 보기 4개가 길면 작은 화면에서 넘치므로 이 영역만 스크롤 */}
      <div ref={questionContentRef} className="quiz-question-content flex-1 min-h-0 overflow-y-auto flex flex-col px-5 pt-3 pb-5 gap-8 [&::-webkit-scrollbar]:hidden">
        {/* 문제는 카드 밖 왼쪽 아래 수달이 말하는 말풍선 */}
        <CharacterDialogue pose={otterPose}>
        {/* 수달 표정은 채점 결과를 따라간다: 문제 설명 → 정답이면 응원, 오답이면 시무룩 */}
        <SpeechBubble key={currentQuizIndex} className={`quiz-question-card practice-question quiz-bubble anim-slide-in flex flex-col items-start gap-2
          ${status === 'correct' ? 'anim-answer-wash' : ''}
          ${shake ? 'anim-soft-nudge' : ''}
        `}>
          <span className="practice-question-label">{quizItem?.promptLabel}</span>

          <h2 ref={questionHeadingRef} tabIndex={-1} className="quiz-prompt-main w-full text-xl font-semibold text-[var(--color-ink)] leading-normal break-keep">
            {keepShortUnitsTogether(quizItem?.promptMain ?? '')}
          </h2>

          {quizItem?.promptSub && (
            <div className="w-full border-t border-[var(--color-line)] pt-3">
              <p className="text-sm text-[var(--color-ink-2)] leading-relaxed break-keep">{keepShortUnitsTogether(quizItem.promptSub)}</p>
            </div>
          )}
        </SpeechBubble>
        </CharacterDialogue>

        <p className="quiz-selection-guide">{status === 'idle' ? answerPending ? '답안 저장을 확인하고 있어.' : submissionMessage ? '선택한 답안 그대로 다시 저장할 수 있어.' : '' : gradingConflict ? '서버 채점 결과로 기록했어. 문제 정보를 다시 확인해 줘.' : ''}</p>
        {/* 객관식 선택지는 채점 뒤에도 숨기지 않는다. */}
        <div className="quiz-options grid grid-cols-1" role="group" aria-label="답 고르기">
          {(quizItem?.options ?? []).map((opt, i) => {
            const isSelected = selected === opt.answer;
            const isCorrectOption = opt.isCorrect;
            let optionStyle = 'bg-[var(--color-card)] border-[var(--color-line)] text-[var(--color-ink)] active:opacity-80';
            if (!showGrading && isSelected) optionStyle = 'bg-[var(--color-accent-soft)] border-[var(--color-brand-line)] text-[var(--color-ink)]';
            if (showGrading) {
              // 채점 뒤: 정답은 연한 초록, 내가 고른 오답은 연한 빨강(이해 확인 피드백과 같은 색)
              optionStyle = isCorrectOption ? 'bg-[var(--accent-green-soft)] border-[var(--accent-green-ink)] text-[var(--accent-green-ink)]'
                : isSelected ? 'bg-[var(--color-danger-soft)] border-[var(--color-danger-line)] text-[var(--color-danger-foreground)]'
                : 'bg-[var(--color-card)] border-[var(--color-line)] text-[var(--color-ink-3)]';
            }
            const tag = !showGrading ? (isSelected && status !== 'idle' ? '내 답' : null) : isCorrectOption ? '정답' : isSelected ? '내 답' : null;
            const markerClass = !showGrading
              ? isSelected ? 'quiz-option-radio' : 'border-2 border-[var(--color-line-strong)] bg-[var(--color-card)]'
              : isCorrectOption
                ? 'text-[var(--accent-green-ink)]'
                : isSelected
                  ? 'text-[var(--color-danger-foreground)]'
                  : 'border border-[var(--color-line)] bg-[var(--color-surface)] text-[var(--color-ink-4)]';

            return (
              <m.button
                key={`${i}-${opt.answer}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ opacity: { delay: (i + 1) * 0.03, duration: 0.24 }, y: { delay: (i + 1) * 0.03, duration: 0.24 } }}
                onClick={() => { if (status === 'idle' && !answerPending && !submissionMessage) setSelected(opt.answer); }}
                aria-pressed={isSelected}
                data-option-state={showGrading ? isCorrectOption ? 'correct' : isSelected ? 'wrong' : undefined : isSelected ? 'selected' : undefined}
                disabled={status !== 'idle' || answerPending || submissionMessage !== null}
                className={`quiz-option flex items-center gap-3 min-h-[64px] py-4 px-4 border-2 text-left break-keep transition-colors duration-150 ${optionStyle}`}
                style={{ borderRadius: 'var(--space-4)' }}
              >
                <span className={`quiz-option-marker w-7 h-7 shrink-0 flex items-center justify-center text-xs font-semibold ${markerClass}`} aria-hidden="true">
                  {showGrading && isCorrectOption ? <Check size={16} strokeWidth={3} /> : showGrading && isSelected ? <X size={16} strokeWidth={3} /> : null}
                </span>
                <span className="quiz-option-label min-w-0 flex-1">{keepShortUnitsTogether(opt.label)}</span>
                {tag && (
                  <span className={`shrink-0 text-xs font-bold ${showGrading && isCorrectOption ? 'text-[var(--accent-green-ink)]' : showGrading && isSelected ? 'text-[var(--color-danger-foreground)]' : 'text-[var(--color-brand-text)]'}`}>
                    {tag}
                  </span>
                )}
              </m.button>
            );
          })}
        </div>

      </div>

      {status === 'idle' ? (
        <footer className="quiz-confirm-footer">
          {submissionMessage && <p className="quiz-answer-network mb-3!" role="alert">{submissionMessage}</p>}
          <ActionButton fullWidth onClick={confirmAnswer} disabled={selected === null || answerPending} aria-busy={answerPending}>{answerPending ? '답안 확인 중...' : submissionMessage ? '다시 저장하기' : '정답 확인'}</ActionButton>
        </footer>
      ) : (
        <QuizAnswerFeedback key={currentQuizIndex}
          correct={answeredCorrectly} title={gradingConflict ? '서버 채점 결과를 반영했어' : answeredCorrectly ? praiseForAnswer(combo) : '이번 판은 몸풀기. 해설 보고 다시 보여주자.'}
          answerLabel={answerLabel} word={currentWord.word} meaning={gradingConflict ? '' : currentWord.meaning}
          explanation={gradingConflict ? undefined : quizItem?.explanation} example={gradingConflict ? undefined : currentWord.learningExample}
          pending={answerPending} submissionMessage={submissionMessage}
          combo={combo}
          nextLabel={currentQuizIndex === quizQueue.length - 1 ? completesNode ? '결과 보기' : navState?.nextRoute?.label ?? '계속하기' : '다음 문제'} onNext={goNextQuestion}
        />
      )}
    </div>
  );
};

export default QuizScreen;
