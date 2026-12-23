import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Word, WordVisual } from '../types';
import StepLearningScreen from './StepLearningScreen';
import { logClick } from '../lib/analytics';
import { feedbackCorrect, feedbackLearned, feedbackLessonComplete, feedbackWrong } from '../lib/feedback';

const mocks = vi.hoisted(() => ({
  knownWords: [] as Word[],
  knownIds: new Set<number>(),
  allWords: [] as Word[],
  setKnownWords: vi.fn(),
  claimPromotionReward: vi.fn(),
  claimPromotion: vi.fn(),
}));
vi.mock('../context/AppContext', () => ({ useAppContext: () => ({
  knownWords: mocks.knownWords,
  knownIds: mocks.knownIds,
  allWords: mocks.allWords,
  setKnownWords: mocks.setKnownWords,
  claimPromotionReward: mocks.claimPromotionReward,
}) }));
vi.mock('../lib/promotion', () => ({ claimPromotion: (...args: unknown[]) => mocks.claimPromotion(...args) }));
vi.mock('../lib/feedback', () => ({
  feedbackCorrect: vi.fn(), feedbackWrong: vi.fn(), feedbackLearned: vi.fn(), feedbackLessonComplete: vi.fn(),
}));
vi.mock('../lib/analytics', () => ({ logClick: vi.fn() }));
vi.mock('../lib/dailyAlarmPrompt', () => ({ navigateAfterLearning: (navigate: (path: string, options: object) => void, path: string, state: unknown) => navigate(path, { replace: true, state }) }));
vi.mock('../components/celebration/StreakCelebration', () => ({ StreakCelebration: () => null }));

Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { value: true, configurable: true });
Object.defineProperty(HTMLElement.prototype, 'scrollTo', { configurable: true, value: vi.fn() });

const check = (question: string, options: string[], answer: number, explanation: string): WordVisual[] => [
  { type: 'quiz', lessonCheck: true, q: question, options, answer, explanation },
];

const makeWord = (id: number, name: string, visuals?: WordVisual[]): Word => ({
  id,
  word: name,
  meaning: `핵심 뜻 ${id}`,
  detailedMeaning: `핵심 뜻 ${id}이야. 더 쉬운 설명 ${id}.`,
  learningExample: `학습용 가정: ${name}으로 계산하는 예시야.`,
  newsExample: '',
  difficulty: 1,
  visuals,
});

let cleanup = () => {};
beforeEach(() => {
  vi.clearAllMocks();
  mocks.knownWords = [];
  mocks.knownIds = new Set();
  mocks.allWords = [];
  mocks.setKnownWords = vi.fn((update: Word[] | ((previous: Word[]) => Word[])) => {
    mocks.knownWords = typeof update === 'function' ? update(mocks.knownWords) : update;
  });
  mocks.claimPromotion.mockResolvedValue(0);
  mocks.claimPromotionReward.mockResolvedValue(null);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const Destination = () => {
  const location = useLocation();
  return <div data-destination>{location.pathname}{location.search} {JSON.stringify(location.state)}</div>;
};
const Probe = () => <output data-location>{JSON.stringify(useLocation())}</output>;

const mount = (state?: unknown) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const entry = state === undefined ? { pathname: '/step-learning' } : { pathname: '/step-learning', state };
  act(() => root.render(
    <MemoryRouter initialEntries={[entry]}>
      <Probe />
      <Routes>
        <Route path="/step-learning" element={<StepLearningScreen />} />
        <Route path="/course" element={<Destination />} />
        <Route path="/lesson-check" element={<Destination />} />
        <Route path="/quiz" element={<Destination />} />
      </Routes>
    </MemoryRouter>,
  ));
  cleanup = () => { act(() => root.unmount()); container.remove(); };

  const normalize = (text: string) => text.replace(/\s+/g, ' ').trim();
  const findButton = (label: string) => [...container.querySelectorAll('button')]
    .find(button => normalize(button.querySelector('.step-check-option-label')?.textContent ?? button.getAttribute('aria-label') ?? button.textContent ?? '') === normalize(label));
  const click = (label: string) => {
    const button = findButton(label);
    expect(button, `버튼: ${label}`).toBeDefined();
    act(() => button!.click());
    return button!;
  };
  return { container, click, findButton };
};

// 튜터 설명을 모두 이해됐어요로 넘기고 이해 확인 문제로 간다
const startCheck = (view: ReturnType<typeof mount>) => {
  while (view.findButton('이해됐어요')) view.click('이해됐어요');
  view.click('이해 확인 문제 풀기');
};

const lessonState = (words: Word[], extra: Record<string, unknown> = {}) => ({
  words, index: 0, backPath: '/course?topic=2', backState: { selected: 'c1' }, courseId: 'c1', nodeId: 'c1-l0', ...extra,
});

describe('스텝형 학습: 설명 → 즉시 확인 → 총정리', () => {
  it('스텝 1 설명을 한 화면에 보여주고 확인 문제·정답 피드백 뒤 다음 스텝으로 넘어가며 마지막에 총정리를 보여준다', () => {
    const w1 = makeWord(1, '학습 용어1', check('첫 번째 확인 문제?', ['맞다', '아니다'], 0, '첫 번째 해설이야.'));
    const w2 = makeWord(2, '학습 용어2', check('두 번째 확인 문제?', ['증가', '감소'], 1, '두 번째 해설이야.'));
    mocks.allWords = [w1, w2, makeWord(3, '보기 용어3'), makeWord(4, '보기 용어4')];
    const view = mount(lessonState([w1, w2]));

    expect(view.container.querySelector('[data-step-count]')).toHaveTextContent('스텝 1 / 2');
    expect(view.container.querySelector('[role="progressbar"]')).toHaveAttribute('aria-valuetext', '1/2 설명');
    expect(logClick).toHaveBeenCalledWith('step_learning_start', { course_id: 'c1', node_id: 'c1-l0', total: 2 });

    const explain = view.container.querySelector('.step-explain')!;
    expect(explain.querySelector('h1')).toHaveTextContent('학습 용어1');
    expect(explain.querySelector('[data-step-section="meaning"]')).toHaveTextContent('핵심 뜻 1');
    expect(explain.querySelector('[data-step-section="tutor"]')).toHaveTextContent('설명 1 / 1');
    expect(explain.querySelector('[data-step-section="tutor"]')).toHaveTextContent('더 쉬운 설명 1.');
    expect(view.findButton('이해 확인 문제 풀기')).toBeUndefined();

    view.click('모르겠어요');
    expect(explain.querySelector('[data-step-easier]')).toHaveTextContent('학습 용어1으로 계산하는 예시야.');
    expect(explain.querySelector('[data-step-easier]')).not.toHaveTextContent('학습용 가정:');
    expect(logClick).toHaveBeenCalledWith('tutor_step_confused', { course_id: 'c1', node_id: 'c1-l0', word_id: 1, step: 0 });
    view.click('이제 알겠어요');
    const recap = view.container.querySelector('[data-step-section="recap"]')!;
    expect(recap).toHaveTextContent('핵심 뜻 1');
    expect(recap.querySelector('ul')).toHaveTextContent('더 쉬운 설명 1.');

    startCheck(view);
    expect(view.container.querySelector('[data-step-count]')).toHaveTextContent('스텝 1 / 2');
    expect(view.container.querySelector('[role="progressbar"]')).toHaveAttribute('aria-valuetext', '1/2 이해 확인');
    expect(view.container.querySelector('.step-check h1')).toHaveTextContent('첫 번째 확인 문제?');
    expect(view.container.querySelector('[data-step-feedback]')).toBeNull();

    view.click('맞다');
    expect(feedbackCorrect).toHaveBeenCalledTimes(1);
    expect(feedbackWrong).not.toHaveBeenCalled();
    expect(logClick).toHaveBeenCalledWith('lesson_check_answer', { course_id: 'c1', node_id: 'c1-l0', word_id: 1, correct: true, attempt: 1 });
    const feedback = view.container.querySelector('[data-step-feedback="correct"]')!;
    expect(feedback).toHaveTextContent('정답. 제법인데?');
    expect(feedback).toHaveTextContent('첫 번째 해설이야.');
    expect(view.findButton('증가')).toBeUndefined();
    expect(mocks.setKnownWords).not.toHaveBeenCalled();

    view.click('다음 단계로');
    expect(mocks.setKnownWords).toHaveBeenCalledTimes(1);
    expect((mocks.setKnownWords.mock.calls[0][0] as (previous: Word[]) => Word[])([])).toEqual([w1]);
    expect((mocks.setKnownWords.mock.calls[0][0] as (previous: Word[]) => Word[])([w1])).toEqual([w1]);
    expect(feedbackLearned).toHaveBeenCalledTimes(1);
    expect(logClick).toHaveBeenCalledWith('activation_first_card');
    expect(mocks.claimPromotion).toHaveBeenCalledTimes(1);

    expect(view.container.querySelector('[data-step-count]')).toHaveTextContent('스텝 2 / 2');
    expect(view.container.querySelector('[role="progressbar"]')).toHaveAttribute('aria-valuetext', '2/2 설명');
    expect(view.container.querySelector('.step-explain h1')).toHaveTextContent('학습 용어2');

    startCheck(view);
    expect(view.container.querySelector('.step-check h1')).toHaveTextContent('두 번째 확인 문제?');
    view.click('감소');
    expect(view.container.querySelector('[data-step-feedback="correct"]')).toHaveTextContent('두 번째 해설이야.');
    view.click('오늘 배운 내용 정리하기');

    expect(mocks.setKnownWords).toHaveBeenCalledTimes(2);
    expect(view.container).toHaveTextContent('오늘 배운 내용 총정리');
    expect(view.container.querySelector('[data-step-summary]')).toBeInTheDocument();
    const summary = view.container.querySelector('[data-step-summary]')!;
    expect(summary.querySelectorAll('li')).toHaveLength(2);
    expect(summary.children[0]).toHaveTextContent('학습 용어1');
    expect(summary.children[0]).toHaveTextContent('핵심 뜻 1');
    expect(summary.children[1]).toHaveTextContent('학습 용어2');
    expect(summary.children[1]).toHaveTextContent('핵심 뜻 2');
    expect(feedbackLessonComplete).toHaveBeenCalledTimes(1);
    expect(logClick).toHaveBeenCalledWith('lesson_view_complete', { course_id: 'c1', node_id: 'c1-l0', total: 2 });
    expect(logClick).toHaveBeenCalledWith('lesson_check_complete', { course_id: 'c1', node_id: 'c1-l0', total: 2, correct: 2, attempt: 1 });
    expect(view.container).toHaveTextContent('2개 용어');

    view.click('코스로 돌아가기');
    const destination = view.container.querySelector('[data-destination]')!.textContent!;
    expect(destination).toContain('/course?topic=2');
    expect(destination).toContain('openFocus');
    expect(destination).toContain('selected');
  });

  it('오답도 정답과 해설을 보여주고 재도전하거나 해설 확인 뒤 바로 다음 단계로 갈 수 있다', () => {
    const w1 = makeWord(1, '학습 용어1', check('첫 번째 확인 문제?', ['맞다', '아니다'], 0, '첫 번째 해설이야.'));
    const w2 = makeWord(2, '학습 용어2', check('두 번째 확인 문제?', ['증가', '감소'], 0, '두 번째 해설이야.'));
    mocks.allWords = [w1, w2, makeWord(3, '보기 용어3'), makeWord(4, '보기 용어4')];
    const view = mount(lessonState([w1, w2]));

    startCheck(view);
    view.click('아니다');
    expect(feedbackWrong).toHaveBeenCalledTimes(1);
    expect(feedbackCorrect).not.toHaveBeenCalled();
    expect(logClick).toHaveBeenCalledWith('lesson_check_answer', { course_id: 'c1', node_id: 'c1-l0', word_id: 1, correct: false, attempt: 1 });
    const feedback = view.container.querySelector('[data-step-feedback="wrong"]')!;
    expect(feedback).toHaveTextContent('오답. 자신감은 정답이었는데.');
    expect(feedback).toHaveTextContent('정답 · 맞다');
    expect(feedback).toHaveTextContent('첫 번째 해설이야.');
    expect(view.container.querySelector('.step-check-options [data-result="wrong"]')).toHaveAccessibleName(/^[12]\s*아니다\s*내 선택$/);
    expect(view.container.querySelector('.step-check-options [data-result="correct"]')).toHaveAccessibleName(/^[12]\s*맞다\s*정답$/);
    expect(view.container.querySelectorAll('.step-check-options button:disabled')).toHaveLength(2);
    expect(view.findButton('한 번 더 풀기')).toBeDefined();
    expect(view.findButton('다음 단계로')).toBeDefined();
    expect(mocks.setKnownWords).not.toHaveBeenCalled();

    view.click('한 번 더 풀기');
    expect(view.container.querySelector('[data-step-feedback]')).toBeNull();
    expect(view.container.querySelector('.step-check-question')).toHaveFocus();
    expect(view.container.querySelectorAll('.step-check-options button:disabled')).toHaveLength(0);
    expect(view.container.querySelector('.step-check-options button[aria-pressed="true"]')).toBeNull();

    view.click('맞다');
    expect(feedbackCorrect).toHaveBeenCalledTimes(1);
    expect(logClick).toHaveBeenCalledWith('lesson_check_answer', { course_id: 'c1', node_id: 'c1-l0', word_id: 1, correct: true, attempt: 2 });
    expect(view.container.querySelector('[data-step-feedback="correct"]')).toBeInTheDocument();

    view.click('다음 단계로');
    expect(view.container.querySelector('[data-step-count]')).toHaveTextContent('스텝 2 / 2');
    startCheck(view);
    view.click('증가');
    view.click('오늘 배운 내용 정리하기');

    // 첫 시도에 맞힌 단어만 정답 집계에 들어간다(1번 단어는 오답 뒤 재도전 성공).
    expect(logClick).toHaveBeenCalledWith('lesson_check_complete', { course_id: 'c1', node_id: 'c1-l0', total: 2, correct: 1, attempt: 1 });
  });

  it('오답 해설을 본 뒤 재도전하지 않고 다음 단계로 넘어가도 학습 기록을 남긴다', () => {
    const w1 = makeWord(1, '학습 용어1', check('첫 번째 확인 문제?', ['맞다', '아니다'], 0, '첫 번째 해설이야.'));
    const w2 = makeWord(2, '학습 용어2', check('두 번째 확인 문제?', ['증가', '감소'], 0, '두 번째 해설이야.'));
    mocks.allWords = [w1, w2, makeWord(3, '보기 용어3'), makeWord(4, '보기 용어4')];
    const view = mount(lessonState([w1, w2]));

    startCheck(view);
    view.click('아니다');
    view.click('다음 단계로');
    expect(mocks.setKnownWords).toHaveBeenCalledTimes(1);
    expect(view.container.querySelector('[data-step-count]')).toHaveTextContent('스텝 2 / 2');
    expect(view.container.querySelector('.step-explain h1')).toHaveTextContent('학습 용어2');
  });

  it('확인 문제가 없는 단어도 뜻 고르기 문제로 확인 단계를 진행한다', () => {
    const w1 = makeWord(1, '학습 용어1');
    const w2 = makeWord(2, '학습 용어2');
    mocks.allWords = [w1, w2, makeWord(3, '보기 용어3'), makeWord(4, '보기 용어4')];
    const view = mount(lessonState([w1]));

    expect(view.container.querySelector('.step-explain')).toHaveTextContent('핵심 뜻 1');
    startCheck(view);
    expect(view.container.querySelector('.step-check h1')).toHaveTextContent('학습 용어1의 뜻은?');
    expect(view.container.querySelectorAll('.step-check-options button')).toHaveLength(4);
    view.click('핵심 뜻 1');
    expect(view.container.querySelector('[data-step-feedback="correct"]')).toHaveTextContent('핵심 뜻 1');
    expect(view.container.querySelector('.step-check-feedback')).toHaveTextContent('정답. 제법인데?');
    view.click('오늘 배운 내용 정리하기');
    expect(view.container).toHaveTextContent('오늘 배운 내용 총정리');
  });

  it('문제 풀기 전 설명으로 돌아갈 수 있고 확인 단계는 연타해도 한 번만 완료한다', () => {
    const w1 = makeWord(1, '학습 용어1', check('첫 번째 확인 문제?', ['맞다', '아니다'], 0, '첫 번째 해설이야.'));
    const w2 = makeWord(2, '학습 용어2', check('두 번째 확인 문제?', ['증가', '감소'], 0, '두 번째 해설이야.'));
    mocks.allWords = [w1, w2, makeWord(3, '보기 용어3'), makeWord(4, '보기 용어4')];
    const view = mount(lessonState([w1, w2]));

    startCheck(view);
    view.click('← 설명 다시 보기');
    expect(view.container.querySelector('.step-explain')).toBeInTheDocument();
    expect(view.container.querySelector('[role="progressbar"]')).toHaveAttribute('aria-valuetext', '1/2 설명');

    startCheck(view);
    view.click('맞다');
    const next = view.findButton('다음 단계로')!;
    act(() => { next.click(); next.click(); });
    expect(mocks.setKnownWords).toHaveBeenCalledTimes(1);
    expect(view.container.querySelector('[data-step-count]')).toHaveTextContent('스텝 2 / 2');
  });

  it('이미 배운 단어는 건너뛰고 남은 단어만 스텝과 총정리에 넣는다', () => {
    const w1 = makeWord(1, '학습 용어1', check('첫 번째 확인 문제?', ['맞다', '아니다'], 0, '첫 번째 해설이야.'));
    const w2 = makeWord(2, '학습 용어2', check('두 번째 확인 문제?', ['증가', '감소'], 0, '두 번째 해설이야.'));
    const w3 = makeWord(3, '학습 용어3', check('세 번째 확인 문제?', ['왼쪽', '오른쪽'], 0, '세 번째 해설이야.'));
    mocks.allWords = [w1, w2, w3, makeWord(4, '보기 용어4')];
    const view = mount(lessonState([w1, w2, w3], { index: 1 }));

    expect(view.container.querySelector('[data-step-count]')).toHaveTextContent('스텝 1 / 2');
    expect(view.container.querySelector('.step-explain h1')).toHaveTextContent('학습 용어2');
    startCheck(view);
    view.click('증가');
    view.click('다음 단계로');
    expect(view.container.querySelector('[data-step-count]')).toHaveTextContent('스텝 2 / 2');
    expect(view.container.querySelector('.step-explain h1')).toHaveTextContent('학습 용어3');
    startCheck(view);
    view.click('왼쪽');
    view.click('오늘 배운 내용 정리하기');
    const summary = view.container.querySelector('[data-step-summary]')!;
    expect(summary.querySelectorAll('li')).toHaveLength(2);
    expect(summary).toHaveTextContent('학습 용어2');
    expect(summary).toHaveTextContent('학습 용어3');
    expect(summary).not.toHaveTextContent('학습 용어1');
  });

  it('총정리에서 추가 연습은 이해 확인 문제가 있으면 기존 이해 확인으로, 없으면 용어 퀴즈로 연결한다', () => {
    const withCheck = makeWord(1, '학습 용어1', check('첫 번째 확인 문제?', ['맞다', '아니다'], 0, '첫 번째 해설이야.'));
    mocks.allWords = [withCheck, makeWord(2, '보기 용어2'), makeWord(3, '보기 용어3'), makeWord(4, '보기 용어4')];
    let view = mount(lessonState([withCheck]));
    startCheck(view);
    view.click('맞다');
    view.click('오늘 배운 내용 정리하기');
    view.click('더 연습하기');
    const lessonCheckDestination = view.container.querySelector('[data-destination]')!.textContent!;
    expect(lessonCheckDestination).toContain('/lesson-check');
    expect(lessonCheckDestination).toContain('c1-l0');
    expect(lessonCheckDestination).toContain('/course?topic=2');
    cleanup();

    const noCheck = makeWord(1, '학습 용어1');
    mocks.knownIds = new Set([1]);
    mocks.allWords = [noCheck, makeWord(2, '보기 용어2'), makeWord(3, '보기 용어3'), makeWord(4, '보기 용어4')];
    view = mount(lessonState([noCheck]));
    startCheck(view);
    view.click('핵심 뜻 1');
    view.click('오늘 배운 내용 정리하기');
    view.click('더 연습하기');
    const quizDestination = view.container.querySelector('[data-destination]')!.textContent!;
    expect(quizDestination).toContain('/quiz');
    expect(quizDestination).toContain('lesson_recall');
    expect(quizDestination).toContain('"reviewMode":true');
  });

  it('학습 상태 없이 열면 코스 화면으로 보낸다', () => {
    const view = mount();
    expect(view.container.querySelector('[data-destination]')).toHaveTextContent('/course');
  });

  it('손으로 쓴 튜터 단계는 용어 풀이, 표, 확인 질문을 보여 주고 확인 질문을 고른 뒤에만 넘어간다', () => {
    const w1 = makeWord(1, '학습 용어1', [{ type: 'tutor', flow: 'A -> B -> C', steps: [
      { text: '첫 단계예요.', terms: [['어려운 말', '쉬운 풀이예요.']] },
      { text: '비교해 봐요.', table: { columns: ['구분', '값'], rows: [['가', '1']] }, check: { q: '어느 쪽일까요?', options: ['가', '나'], answer: 0, explanation: '가가 맞아요.' } },
    ] }]);
    mocks.allWords = [w1, makeWord(3, '보기 용어3'), makeWord(4, '보기 용어4')];
    const view = mount(lessonState([w1]));

    expect(view.findButton('모르겠어요')).toBeUndefined();
    const term = view.click('어려운 말');
    expect(term).toHaveAttribute('aria-expanded', 'true');
    expect(term).toHaveTextContent('쉬운 풀이예요.');
    view.click('이해됐어요');

    expect(view.container.querySelector('.step-tutor-table')).toHaveTextContent('구분');
    expect(view.findButton('이해됐어요')).toBeUndefined();
    view.click('나');
    expect(view.container.querySelector('[data-tutor-feedback="wrong"]')).toHaveTextContent('가가 맞아요.');
    view.click('이해됐어요');

    expect(view.container.querySelector('[data-step-section="recap"]')).toHaveTextContent('A -> B -> C');
    view.click('이해 확인 문제 풀기');
    expect(view.container.querySelector('.step-check')).toBeInTheDocument();
  });
});
