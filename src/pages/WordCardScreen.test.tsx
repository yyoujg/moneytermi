import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useLocation, type NavigateFunction } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Course, Word } from '../types';
import WordCardScreen from './WordCardScreen';
import { logClick } from '../lib/analytics';
import { feedbackLearned, feedbackLessonComplete } from '../lib/feedback';
import { buildCourseContent } from '../lib/courseContent';
import content from '../content/content.json';
import { maskTerm } from '../lib/quiz';
import { wordLessonVisuals } from '../lib/wordLesson';

const mocks = vi.hoisted(() => ({
  courses: [] as Course[], allWords: [] as Word[], knownWords: [] as Word[],
  setKnownWords: vi.fn(), spendEnergy: vi.fn(), claimPromotionReward: vi.fn(), claimPromotion: vi.fn(),
  useNews: vi.fn(), openExternalUrl: vi.fn(), viewedIds: new Set<number>([1]),
}));
vi.mock('../context/AppContext', () => ({ useAppContext: () => ({
  courses: mocks.courses, allWords: mocks.allWords, knownWords: mocks.knownWords, knownIds: new Set([1]), viewedIds: mocks.viewedIds, hydrated: true,
  setKnownWords: mocks.setKnownWords, spendEnergy: mocks.spendEnergy, claimPromotionReward: mocks.claimPromotionReward,
}) }));
vi.mock('../lib/promotion', () => ({ claimPromotion: mocks.claimPromotion }));
vi.mock('../lib/external', () => ({ openExternalUrl: mocks.openExternalUrl }));
vi.mock('../hooks/useNews', () => ({ useNews: (...args: unknown[]) => mocks.useNews(...args) }));
vi.mock('@toss/tds-mobile', () => ({ BottomSheet: ({ open, children }: { open: boolean; children: ReactNode }) => open ? <section>{children}</section> : null }));
vi.mock('../lib/dailyAlarmPrompt', () => ({ navigateAfterLearning: (navigate: NavigateFunction, path: string, state?: unknown) => navigate(path, { replace: true, state }) }));
vi.mock('../components/celebration/StreakCelebration', () => ({ StreakCelebration: () => null }));
vi.mock('../lib/feedback', () => ({ feedbackLearned: vi.fn(), feedbackLessonComplete: vi.fn() }));
vi.mock('../lib/analytics', () => ({ logClick: vi.fn() }));
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { value: true, configurable: true });

// 검사용 문서 환경은 브라우저의 모달 대화상자 메서드를 제공하지 않는다.
Object.defineProperties(HTMLDialogElement.prototype, {
  showModal: { configurable: true, value() { this.open = true; } },
  close: { configurable: true, value() { this.open = false; } },
});
Object.defineProperty(HTMLElement.prototype, 'scrollTo', { configurable: true, value: vi.fn() });
Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() });
let cleanup = () => {};
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ json: async () => [] }));
  mocks.claimPromotion.mockResolvedValue(0);
  mocks.courses = [];
  mocks.allWords = [];
  mocks.knownWords = [];
  mocks.useNews.mockReturnValue({ newsItems: [], newsStatus: 'success' });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });
const Destination = () => {
  const location = useLocation();
  return <div>{location.pathname} {JSON.stringify(location.state)}</div>;
};
const mount = (visuals: Word['visuals'], initialIndex = 1, node = true) => {
  const word: Word = { id: 1, word: '용어', meaning: '뜻', detailedMeaning: '', newsExample: '', hint: '', difficulty: 1, visuals };
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => root.render(<MemoryRouter initialEntries={[{ pathname: '/word-card', state: { words: [word], index: initialIndex, autoAdvance: true, courseId: 'c1', nodeId: node ? 'c1-l0' : undefined, backPath: '/course?topic=2' } }]}>
    <Routes>
      <Route path="/word-card" element={<WordCardScreen />} />
      <Route path="/lesson-check" element={<Destination />} />
      <Route path="/course" element={<Destination />} />
      <Route path="/quiz" element={<Destination />} />
    </Routes>
  </MemoryRouter>));
  cleanup = () => { act(() => root.unmount()); container.remove(); };
  return { container, click: (text: string) => {
    const button = [...container.querySelectorAll('button')].find(button => button.textContent === text)!;
    act(() => button.click());
  } };
};

describe('레슨 완료 후 다음 행동', () => {
  it('추가 문제를 강제하지 않고 코스로 돌아간다', () => {
    const { container, click } = mount([{ type: 'quiz', lessonCheck: true, q: '어떤 변화가 생길까요?', options: ['증가', '감소'], answer: 0, explanation: '조건이 같을 때 증가해요.' }]);
    expect(container.textContent).toContain('용어 1개, 이제 내 거야!');
    expect(container.textContent).not.toContain('이제 할 수 있어요');
    expect(container.querySelector('.learning-completion-screen [data-otter="complete"]')).not.toBeNull();
    expect(container.querySelector('.learning-completion-screen')).toHaveTextContent('첫 학습부터 끝까지 해냈어.');
    expect(container.querySelector('.learning-completion-screen h2')).toHaveTextContent('용어 1개, 이제 내 거야!');
    expect(logClick).toHaveBeenCalledWith('lesson_view_complete', { course_id: 'c1', node_id: 'c1-l0', total: 1 });
    expect([...container.querySelectorAll('.learning-completion-footer button')].map(button => button.textContent)).toEqual(['확인']);
    click('확인');
    expect(container.textContent).toContain('/course');
    // 코스 단계를 끝낼 때 에너지를 한 번만 쓴다
    expect(mocks.spendEnergy).toHaveBeenCalledExactlyOnceWith(1, 'lesson_complete');
    expect(container.textContent).toContain('openFocus');
  });

  it('홈과 같은 기준(살펴본 용어)으로 누적 수를 보여주고 이번 용어를 겹쳐 세지 않는다', () => {
    [1, 101, 102].forEach(id => mocks.viewedIds.add(id));
    try {
      expect(mount([]).container.querySelector('.learning-completion-screen')).toHaveTextContent('지금까지 3개나 살펴봤어');
    } finally { [101, 102].forEach(id => mocks.viewedIds.delete(id)); }
  });
});

const makeWord = (id: number, name: string, relatedWords: string[] = []): Word => ({
  id, word: name, meaning: `${name}의 뜻 (${id})`, detailedMeaning: `${name}의 상세 설명이야.`,
  newsExample: '', hint: '', difficulty: 1, relatedWords,
});

const mountLesson = (autoAdvance = true, example = '', studyWord = makeWord(2, '학습 용어', ['같은 코스', '다른 코스']), initialIndex = 0) => {
  const words = [makeWord(1, '첫 용어'), studyWord, makeWord(3, '같은 코스', ['다른 코스']), makeWord(4, '마지막 용어')];
  words[0].learningExample = example;
  words[1].visuals ??= [
    { type: 'table', title: '학습 용어와 비슷한 개념', columns: ['용어', '뜻'], rows: [['학습 용어', '지금 읽는 뜻'], ['같은 코스', '비슷한 용어의 뜻']] },
    { type: 'table', title: '계산 예시', columns: ['수량', '금액'], rows: [['1개', '100원']] },
  ];
  const otherWord = makeWord(20, '다른 코스', ['학습 용어']);
  mocks.allWords = [...words, otherWord];
  mocks.courses = [
    { id: 'c1', level: '1', title: '학습 코스', description: '', category: '', words },
    { id: 'c2', level: '2', title: '다른 코스', description: '', category: '', words: [...Array.from({ length: 17 }, (_, i) => makeWord(100 + i, `별도 용어${i}`)), otherWord] },
  ];
  const state = { words, index: initialIndex, autoAdvance, courseId: 'c1', courseTitle: '학습 코스', nodeId: 'c1-l0', backPath: '/course?topic=2', backState: { selected: 'c1' } };
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const Probe = () => <output data-location>{JSON.stringify(useLocation())}</output>;
  act(() => root.render(<MemoryRouter initialEntries={[{ pathname: '/word-card', state }]}>
    <Probe />
    <Routes>
      <Route path="/word-card" element={<WordCardScreen />} />
      <Route path="/quiz" element={<Destination />} />
      <Route path="/course" element={<Destination />} />
    </Routes>
  </MemoryRouter>));
  cleanup = () => { act(() => root.unmount()); container.remove(); };
  const normalize = (text: string) => text.replace(/\s+/g, ' ').trim();
  const find = (text: string, scope: ParentNode) => [...scope.querySelectorAll('button')].find(button => normalize(button.getAttribute('aria-label') ?? button.textContent ?? '') === normalize(text));
  const click = (text: string, scope: ParentNode = container) => {
    const button = find(text, scope);
    expect(button, `${text} 버튼`).toBeDefined();
    act(() => { button!.focus(); button!.click(); });
    return button!;
  };
  const advancePage = () => {
    const button = container.querySelector<HTMLButtonElement>('[data-word-next]')!;
    act(() => button.click());
    act(() => vi.advanceTimersByTime(700));
  };
  const reachCheck = () => {
    for (let i = 0; i < 3 && !container.querySelector('.word-quick-check'); i++) advancePage();
  };
  const completeWord = () => {
    if (!container.querySelector('[data-study-unit="feedback"]')) {
      reachCheck();
      const option = container.querySelector<HTMLButtonElement>('.word-check-options button:not(:disabled)');
      if (option) act(() => option.click());
      advancePage();
    }
    advancePage();
  };
  const next = completeWord;
  const resource = (id: string) => container.querySelector<HTMLElement>(`[data-resource-unit="${id}"]`)!;
  const suggestions = () => [...container.querySelectorAll<HTMLButtonElement>('.study-chat-suggestions > button')];
  const openReferences = () => {
    click('관련 용어');
  };
  const location = () => container.querySelector('[data-location]')!.textContent;
  return { container, words, otherWord, click, next, advancePage, reachCheck, completeWord, openReferences, location, resource, suggestions };
};

describe('단어별 페이지 학습', () => {
  it('한 단어 레슨은 중간 완료 화면 없이 레슨 완료로 바로 이어진다', () => {
    vi.useFakeTimers();
    const { container } = mount([], 0);
    act(() => container.querySelector<HTMLButtonElement>('[data-word-next]')!.click());
    act(() => vi.advanceTimersByTime(700));
    expect(container.querySelector('.word-complete-screen')).toBeNull();
    expect(container.querySelector('.learning-completion-screen')).toHaveTextContent('용어 1개, 이제 내 거야!');
    expect(container).not.toHaveTextContent('학습 마무리');
    expect(mocks.setKnownWords).toHaveBeenCalledOnce();
    expect(feedbackLearned).not.toHaveBeenCalled();
    expect(feedbackLessonComplete).toHaveBeenCalledOnce();
    expect(logClick).toHaveBeenCalledWith('lesson_view_complete', { course_id: 'c1', node_id: 'c1-l0', total: 1 });
  });

  it('노드에 속하지 않은 학습은 마지막 용어 뒤에도 결과 없이 복귀한다', () => {
    vi.useFakeTimers();
    const { container } = mount([], 0, false);
    act(() => container.querySelector<HTMLButtonElement>('[data-word-next]')!.click());
    act(() => vi.advanceTimersByTime(700));
    expect(container).toHaveTextContent('/course');
    expect(container.querySelector('.learning-completion-screen')).toBeNull();
    expect(mocks.setKnownWords).toHaveBeenCalledOnce();
  });

  it('뜻·예시·문제·해설을 각각 한 화면에서 보고 완료할 때만 기록한다', () => {
    vi.useFakeTimers();
    const view = mountLesson(true, '학습용 가정: 물건을 비교하는 예시야.');
    const screen = () => view.container.querySelector('.word-study-screen')!;
    const counter = () => view.container.querySelector('[data-study-page-count]');
    expect(counter()).toHaveTextContent('1/4');
    expect(screen().querySelector('[role="progressbar"]')).toHaveAttribute('aria-valuetext', '1/4 뜻');
    expect(screen().querySelector('.word-study-stepper')).toBeNull();
    expect(screen().querySelector('.study-chat-header button')).toBeNull();
    expect(screen().querySelector('.word-meaning-card')).toHaveTextContent('첫 용어의 뜻');
    expect(screen().querySelector('[data-study-unit="meaning"] img[data-otter]')).toBeNull();
    expect(screen().querySelector('.word-meaning-card')).not.toHaveAttribute('data-speech-bubble');
    expect(screen().querySelector('.word-meaning-example')).toBeNull();
    expect(screen().querySelector('details')).toBeNull();
    view.advancePage();
    expect(counter()).toHaveTextContent('2/4');
    expect(screen().querySelector('[role="progressbar"]')).toHaveAttribute('aria-valuetext', '2/4 생활 속 예시');
    expect(screen().querySelector('[data-study-history="meaning"]')).toHaveTextContent('첫 용어의 뜻');
    expect(screen().querySelector('.study-chat-answer')).toHaveTextContent('예시도 알려줘');
    expect(screen().querySelectorAll('[data-study-history]')).toHaveLength(1);
    expect(screen()).toHaveTextContent('물건을 비교하는 예시야.');
    expect(screen().querySelector('[data-study-unit="example"] img[data-otter]')).toBeNull();
    expect(screen().querySelector('.word-meaning-definition')).toBeNull();
    expect(screen().querySelectorAll('[data-study-unit]')).toHaveLength(1);
    view.advancePage();
    expect(counter()).toHaveTextContent('3/4');
    expect(screen().querySelector('img[data-otter]')).toBeNull();
    expect(screen().querySelector('.word-check-question')).toHaveTextContent(view.words[0].word);
    expect(screen().querySelector('[data-word-next]')).toBeDisabled();
    expect(mocks.setKnownWords).not.toHaveBeenCalled();
    const answer = maskTerm(view.words[0].meaning, view.words[0].word);
    view.click(answer);
    view.click('이전');
    act(() => vi.advanceTimersByTime(700));
    expect(counter()).toHaveTextContent('2/4');
    view.advancePage();
    expect(screen().querySelector('[aria-pressed="true"]')).toHaveAttribute('aria-label', answer);
    expect(screen().querySelector('.word-check-feedback')).toBeNull();
    view.advancePage();
    expect(counter()).toHaveTextContent('4/4');
    expect(screen().querySelector('[role="progressbar"]')).toHaveAttribute('aria-valuetext', '4/4 해설');
    expect(screen().querySelectorAll('[data-study-history]')).toHaveLength(3);
    expect(screen().querySelector('.word-check-feedback')).not.toHaveTextContent('정답. 내가 좀 알지!');
    expect(screen().querySelector('.word-check-status')).toHaveTextContent('정답');
    expect(screen().querySelector('[aria-label="내가 선택한 답"]')).toHaveTextContent(answer);
    expect(screen().querySelector('[data-study-unit="feedback"] img[data-otter]')).toBeNull();
    expect(screen().querySelector('.word-check-feedback')).not.toHaveAttribute('data-speech-bubble');
    expect(screen().querySelector('.word-check-options')).toBeNull();
    expect(mocks.setKnownWords).not.toHaveBeenCalled();
    view.click('이전');
    act(() => vi.advanceTimersByTime(700));
    expect(screen().querySelector('.word-check-options button')).toBeDisabled();
    view.advancePage();
    expect(screen().querySelector('.word-check-feedback')).not.toHaveTextContent('정답. 내가 좀 알지!');
    view.completeWord();
    expect(mocks.setKnownWords).toHaveBeenCalledTimes(1);
    const update = mocks.setKnownWords.mock.calls[0][0] as (previous: Word[]) => Word[];
    expect(update([])).toEqual([view.words[0]]);
    expect(update([view.words[0]])).toEqual([view.words[0]]);
    expect(view.container.querySelector('.word-complete-screen')).toBeNull();
    expect(view.container.querySelector('.learning-completion-screen')).toBeNull();
    expect(counter()).toHaveTextContent('1/4');
    expect(screen().querySelector('.word-meaning-example')).toBeNull();
    expect(screen().querySelector('[role="progressbar"]')).toHaveAttribute('aria-label', `${view.words[1].word} 페이지 진행률`);
    view.reachCheck();
    expect(screen().querySelector('[aria-pressed="true"]')).toBeNull();
    expect(screen().querySelector('.word-check-feedback')).toBeNull();
    expect(screen().querySelector('[data-word-next]')).toBeDisabled();
  });

  it('오답에도 정답과 해설을 보여준 뒤 완료할 수 있다', () => {
    vi.useFakeTimers();
    const word = makeWord(2, '학습 용어');
    word.visuals = [{ type: 'quiz', lessonCheck: true, q: '어떤 변화가 생길까?', options: ['증가', '감소'], answer: 0, explanation: '조건이 같을 때 증가해.' }];
    const view = mountLesson(true, '', word);
    view.next();
    vi.clearAllMocks();
    view.reachCheck();
    view.click('감소');
    view.advancePage();
    const feedback = view.container.querySelector('.word-check-feedback');
    expect(feedback?.querySelector('.word-check-status')).toHaveTextContent('오답');
    expect(feedback).not.toHaveTextContent('정답');
    expect(feedback).not.toHaveTextContent('맞는 답은');
    expect(feedback).toHaveTextContent('조건이 같을 때 증가해.');
    expect(view.container.querySelector('.word-feedback-scene img[data-otter]')).toBeNull();
    expect(mocks.setKnownWords).not.toHaveBeenCalled();
    view.completeWord();
    expect(mocks.setKnownWords).toHaveBeenCalledTimes(1);
  });

  it('해설에 답이 없으면 오답일 때만 맞는 답을 알려준다', () => {
    vi.useFakeTimers();
    const word = makeWord(2, '학습 용어');
    word.visuals = [{ type: 'quiz', lessonCheck: true, q: '부가가치는?', options: ['60만 원', '40만 원'], answer: 0, explanation: '산출액에서 중간투입액을 빼.' }];
    const view = mountLesson(true, '', word);
    view.next();
    view.reachCheck();
    view.click('40만 원');
    view.advancePage();
    expect(view.container.querySelector('.word-check-feedback')).toHaveTextContent(/맞는 답은 60만.원/);
  });

  it('중간 단어는 다음 단어로 이어지고 마지막 단어는 레슨 완료로 바로 이어진다', () => {
    vi.useFakeTimers();
    const view = mountLesson();
    view.next();
    view.next();
    view.next();
    view.completeWord();
    expect(mocks.setKnownWords).toHaveBeenCalledTimes(4);
    expect(view.container.querySelector('.word-complete-screen')).toBeNull();
    expect(view.container).not.toHaveTextContent('학습 마무리');
    expect(view.container).toHaveTextContent('용어 4개, 이제 내 거야!');
    expect([...view.container.querySelectorAll('[aria-label="이번에 해낸 용어"] li')].map(item => item.textContent)).toEqual(view.words.map(word => word.word));
    expect(feedbackLearned).toHaveBeenCalledTimes(3);
    expect(feedbackLessonComplete).toHaveBeenCalledOnce();
    expect(logClick).toHaveBeenCalledWith('lesson_view_complete', { course_id: 'c1', node_id: 'c1-l0', total: 4 });
    expect(vi.mocked(logClick).mock.calls.filter(([event]) => event === 'lesson_view_complete')).toHaveLength(1);
    view.click('확인');
    expect(view.location()).toContain('/course');
    expect(view.location()).toContain('openFocus');
  });

  it('중간 단어를 완료해도 다음 단어 진도를 미리 기록하지 않는다', () => {
    vi.useFakeTimers();
    const view = mountLesson();
    view.completeWord();
    expect(mocks.setKnownWords).toHaveBeenCalledTimes(1);
    expect(view.container.querySelector('.learning-completion-screen')).toBeNull();
    expect(view.container.querySelector('[data-study-unit]')).toHaveAttribute('data-study-unit', 'meaning');
    expect(logClick).not.toHaveBeenCalledWith('lesson_view_complete', expect.anything());
  });

  it('읽기 전용 마지막 단어는 학습 완료나 진도 기록으로 처리하지 않는다', () => {
    vi.useFakeTimers();
    const view = mountLesson(false, '', undefined, 3);
    view.completeWord();
    expect(view.container.querySelector('.word-complete-screen')).toBeNull();
    expect(view.location()).toContain('/course');
    expect(view.container.querySelector('.learning-completion-screen')).toBeNull();
    expect(mocks.setKnownWords).not.toHaveBeenCalled();
    expect(feedbackLessonComplete).not.toHaveBeenCalled();
    expect(logClick).not.toHaveBeenCalledWith('lesson_view_complete', expect.anything());
  });
});

describe('추가 자료와 관련 용어', () => {
  const allWords = buildCourseContent(content.words, [], []).allWords;
  it.each(allWords)('$word의 자료를 추가 선택 없이 내용 손실 없이 제공한다', word => {
    vi.useFakeTimers();
    const { primary, more } = wordLessonVisuals(word);
    const view = mountLesson(true, '', word, 1);
    const texts: string[] = [];
    const collect = (unit = view.container.querySelector('[data-study-unit]')!) => {
      expect(view.container.querySelectorAll('[data-study-unit]')).toHaveLength(1);
      expect(unit.querySelectorAll('.word-visual-section').length).toBeLessThanOrEqual(1);
      texts.push(unit.textContent ?? '');
    };
    collect();
    while (view.suggestions().length) act(() => view.suggestions()[0].click());
    expect(view.container.querySelectorAll('[data-resource-unit]').length).toBeLessThanOrEqual(3);
    view.container.querySelectorAll('[data-resource-unit]').forEach(unit => {
      texts.push(unit.querySelector('.study-chat-answer')!.textContent ?? '');
      unit.querySelectorAll('[data-resource-part]').forEach(part => collect(part));
    });
    expect(view.container.querySelector('[data-study-unit]')).toHaveAttribute('data-study-unit', 'meaning');
    const example = word.learningExample?.replace(/^\s*학습용 가정\s*:\s*/, '').trim();
    if (example) { view.advancePage(); collect(); }
    if (primary) { view.advancePage(); collect(); }
    const normalize = (text: string) => text.replace(/\s+/g, ' ').trim();
    const displayed = normalize(texts.join(' '));
    for (const visual of [primary, ...more]) {
      if (!visual) continue;
      expect(displayed).toContain(normalize(visual.title));
      if (visual.type === 'table') visual.rows.flat().filter(Boolean).forEach(cell => expect(displayed).toContain(normalize(cell)));
      if (visual.type === 'line') visual.series.forEach(series => expect(displayed).toContain(normalize(series.name)));
      if (visual.type === 'flow') visual.steps.forEach(step => expect(displayed).toContain(normalize(step)));
      if ('caption' in visual && visual.caption) expect(displayed).toContain(normalize(visual.caption));
    }
    (word.visuals ?? []).forEach(visual => {
      if (visual.type === 'text') visual.body.split(/\n+/).filter(Boolean).forEach(paragraph => expect(displayed).toContain(normalize(paragraph)));
    });
    if (example) expect(displayed).toContain(normalize(example));
    expect(mocks.setKnownWords).not.toHaveBeenCalled();
  });

  it('자료 버튼을 누르면 그 자료만 대화로 이어지고 학습 페이지와 기록을 유지한다', () => {
    vi.useFakeTimers();
    const view = mountLesson(true, '', undefined, 1);
    view.advancePage();
    const unit = () => view.container.querySelector('[data-study-unit]');
    const labels = () => view.suggestions().map(button => button.textContent);
    expect(unit()).toHaveAttribute('data-study-unit', 'concept');
    expect(unit()).toHaveTextContent('계산 예시');
    expect(unit()).not.toHaveTextContent('학습 용어의 뜻');
    const originalLocation = view.location();
    const initialLabels = labels();
    expect(initialLabels).toContain('자세히 보기');
    expect(initialLabels).toContain('관련 용어');
    expect(view.container.querySelector('[data-resource-unit]')).toBeNull();
    view.click('자세히 보기');
    expect(view.container.querySelectorAll('[data-resource-unit]')).toHaveLength(1);
    expect(view.resource('explanation').querySelector('.study-chat-answer')).toHaveTextContent('자세히 보기');
    expect(view.resource('explanation')).toHaveTextContent('상세 설명');
    expect(document.activeElement).toBe(view.resource('explanation'));
    expect(unit()!.compareDocumentPosition(view.resource('explanation')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(labels()).toEqual(initialLabels.filter(label => label !== '자세히 보기'));
    view.click('관련 용어');
    expect(view.resource('references')).toHaveTextContent('다른 코스');
    expect(view.resource('explanation').compareDocumentPosition(view.resource('references')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(unit()).toHaveAttribute('data-study-unit', 'concept');
    expect(view.location()).toBe(originalLocation);
    expect(mocks.setKnownWords).not.toHaveBeenCalled();
    expect(mocks.claimPromotionReward).not.toHaveBeenCalled();
    view.click('이전');
    act(() => vi.advanceTimersByTime(700));
    expect(view.resource('explanation')).toBeNull();
    expect(labels()).toEqual(initialLabels);
    view.advancePage();
    view.advancePage();
    expect(unit()).toHaveAttribute('data-study-unit', 'check');
    expect(view.resource('explanation')).toBeInTheDocument();
    expect(view.suggestions()).toHaveLength(0);
    view.completeWord();
    expect(unit()).toHaveAttribute('data-study-unit', 'meaning');
    expect(view.container.querySelector('[data-resource-unit]')).toBeNull();
  });

  it('관련 용어를 누르면 창 없이 그 자리에서 뜻만 펼치고 학습 위치와 기록을 유지한다', () => {
    vi.useFakeTimers();
    const view = mountLesson();
    view.next();
    view.openReferences();
    const originalLocation = view.location();
    vi.clearAllMocks();
    const term = [...view.resource('references').querySelectorAll('details')].find(el => el.querySelector('summary')?.textContent === '다른 코스')!;
    expect(term.open).toBe(false);
    act(() => term.querySelector('summary')!.click());
    expect(term.open).toBe(true);
    expect(term.querySelector('p')).toHaveTextContent(view.otherWord.meaning);
    expect(term).not.toHaveTextContent('상세 설명');
    expect(view.container.querySelector('dialog')).toBeNull();
    expect(view.location()).toBe(originalLocation);
    expect(mocks.setKnownWords).not.toHaveBeenCalled();
    view.next();
    expect(view.container.querySelector('.word-study-screen [role="progressbar"]')).toHaveAttribute('aria-label', `${view.words[2].word} 페이지 진행률`);
    expect(mocks.setKnownWords).toHaveBeenCalledTimes(1);
  });

  it('뉴스를 누르면 기사 링크를 연다', () => {
    mocks.useNews.mockImplementation(() => ({ newsStatus: 'success', newsItems: [{ title: '새 뉴스', description: '', link: 'https://example.com/news', pubDate: '2026-10-16' }] }));
    const view = mountLesson(false, '', { ...makeWord(2, '뉴스 용어') }, 1);
    view.click('뉴스');
    act(() => view.resource('references').querySelector('button')!.click());
    expect(mocks.openExternalUrl).toHaveBeenCalledWith('https://example.com/news');
  });

  it('자료가 많아도 버튼을 세 개로 묶고 묶음 안의 자료를 제목과 함께 모두 보여준다', () => {
    mocks.useNews.mockImplementation(() => ({ newsStatus: 'success', newsItems: [{ title: '묶음 뉴스', description: '', link: 'https://example.com/news', pubDate: '2026-10-16' }] }));
    const table = (title: string) => ({ type: 'table' as const, title, columns: ['용어', '뜻'], rows: [[title, `${title} 내용`]] });
    const word = { ...makeWord(2, '묶음 용어', ['같은 코스']), visuals: [
      { type: 'text' as const, title: '쉬운 풀이', body: '풀이 본문' }, { type: 'text' as const, title: '왜 중요할까?', body: '이유 본문' },
      table('첫 표'), table('둘째 표'), table('셋째 표'),
    ] };
    const view = mountLesson(false, '', word, 1);
    expect(view.suggestions().map(button => button.textContent)).toEqual(['쉽게 설명', '표와 그래프', '관련 용어와 뉴스']);
    ['쉽게 설명', '표와 그래프', '관련 용어와 뉴스'].forEach(label => view.click(label));
    const titles = (id: string) => [...view.resource(id).querySelectorAll('.study-chat-label')].map(title => title.textContent);
    expect(titles('explanation')).toEqual(['쉬운 풀이', '왜 중요할까?']);
    expect(titles('charts')).toEqual(['둘째 표', '셋째 표']);
    expect(titles('references')).toEqual(['관련 용어', '뉴스']);
    expect(view.resource('references')).toHaveTextContent('묶음 뉴스');
    expect(view.suggestions()).toHaveLength(0);
  });

  it('학습 대화에는 용어 출처를 표시하지 않는다', () => {
    const word = { ...makeWord(2, '출처 용어'), sources: ['bok800', 'tesat', 'sgsg'] };
    const view = mountLesson(false, '', word, 1);
    while (view.suggestions().length) act(() => view.suggestions()[0].click());
    expect(view.resource('explanation')).toBeInTheDocument();
    expect(view.container.textContent).not.toContain('출처:');
    expect(view.container.textContent).not.toContain('한국은행 경제금융용어 800선');
  });
});
