import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight } from '../components/ui/OtterIcons';
import { ChoiceButton } from '../components/ui/ChoiceButton';
import { WELCOME_KEY } from '../constants';
import { logClick } from '../lib/analytics';
import { Storage } from '../lib/storage';

// 소개 문구 대신 첫 화면에서 바로 한 문제를 풀어 본다. 기록·XP와 무관한 체험용 문제다
const WELCOME_QUIZ = {
  question: '월급명세서에서 세금과 4대 보험료를 빼고 실제로 통장에 들어오는 돈을 뭐라고 할까?',
  options: ['연봉', '실수령액', '통상임금'],
  answer: '실수령액',
  explain: '연봉은 세금을 빼기 전 1년 치 금액이야. 실제로 받는 돈은 실수령액이라고 해.',
};

const WelcomeScreen = () => {
  const navigate = useNavigate();
  const [picked, setPicked] = useState<string | null>(null);
  const start = async () => {
    await Storage.setItem(WELCOME_KEY, '1').catch(() => {});
    logClick('welcome_start', { answered: picked ? 1 : 0, correct: picked === WELCOME_QUIZ.answer ? 1 : 0 });
    navigate('/course', { replace: true });
  };
  const correct = picked === WELCOME_QUIZ.answer;

  return (
    <div className="welcome-screen start-scene app-soft-screen flex h-full flex-col">
      <div className="welcome-content flex grow shrink-0 flex-col justify-center px-5 py-8">
        <div className="welcome-question-row flex shrink-0 flex-col gap-3">
          <p className="type-supporting">간단한 문제로 시작해 볼까?</p>
          <h1 className="text-xl font-bold leading-snug text-[var(--color-ink)] break-keep">{WELCOME_QUIZ.question}</h1>
        </div>

        <div className="quiz-options mt-6 flex flex-col">
          {WELCOME_QUIZ.options.map(opt => {
            const graded = picked !== null;
            const isAnswer = opt === WELCOME_QUIZ.answer;
            const state = !graded ? 'default' : isAnswer ? 'correct' : opt === picked ? 'wrong' : 'muted';
            return (
              <ChoiceButton key={opt} state={state} disabled={graded} aria-pressed={opt === picked} onClick={() => setPicked(opt)}>
                {opt}
              </ChoiceButton>
            );
          })}
        </div>

        {picked && (
          <p role="status" className="mt-5 text-sm leading-relaxed text-[var(--color-ink-2)] break-keep">
            <strong className="text-[var(--color-ink)]">{correct ? '정답이야! ' : '아쉬워. '}</strong>{WELCOME_QUIZ.explain}
          </p>
        )}
      </div>

      <div className="welcome-actions shrink-0 px-5 pb-[max(32px,env(safe-area-inset-bottom))] pt-4 text-center">
        {/* 답하기 전에는 문제가 주행동이라 건너뛰기는 글자 버튼으로 약하게 둔다 */}
        {picked ? (
          <button type="button" onClick={start}
            className="flex w-full items-center justify-center gap-2 rounded-button bg-brand-500 py-4 text-base font-bold active:opacity-90">
            첫 용어 학습하기<ArrowRight size={20} />
          </button>
        ) : (
          <button type="button" onClick={start} className="min-h-[44px] w-full text-sm font-semibold text-[var(--color-ink-3)] active:opacity-60">
            건너뛰고 시작하기
          </button>
        )}
        <p className="mt-3! text-xs text-[var(--color-ink-4)]">가입 없이 바로 학습할 수 있어.</p>
      </div>
    </div>
  );
};

export default WelcomeScreen;
