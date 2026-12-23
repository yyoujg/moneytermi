import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Course, Word } from '../types';
import CourseScreen from './CourseScreen';
import { weekStart } from '../lib/periodMissions';
import HomeScreen from './HomeScreen';
import LessonIntroScreen, { LESSON_INTRO_MS } from './LessonIntroScreen';
import { MISSION_XP } from '../constants';
import { showModal } from '../components/ui/AlertModal';
import { logClick } from '../lib/analytics';

const state = vi.hoisted(() => ({
  ctx: {} as Record<string, unknown>,
  rpc: vi.fn(),
  guestClient: vi.fn(),
  guestToken: null as string | null,
  doneNodes: new Set<string>(),
  openShop: vi.fn(),
  retryContent: vi.fn(),
  spendEnergy: vi.fn(),
  pickRecallWords: vi.fn(),
  storage: new Map<string, string>(),
  getItem: vi.fn(),
  setItem: vi.fn(),
}));

// TDS BottomSheet는 jsdom에서 닫힐 때 지원하지 않는 셀렉터를 써서, 열림/닫힘만 흉내 낸다
vi.mock('@toss/tds-mobile', async importOriginal => ({
  ...(await importOriginal<typeof import('@toss/tds-mobile')>()),
  BottomSheet: ({ open, header, children }: { open: boolean; header?: React.ReactNode; children?: React.ReactNode }) => open ? <div role="dialog">{header}{children}</div> : null,
}));
vi.mock('../context/AppContext', () => ({ useAppContext: () => state.ctx }));
vi.mock('../lib/pathProgress', () => ({ loadDoneNodes: vi.fn(() => Promise.resolve(state.doneNodes)) }));
vi.mock('../lib/storage', () => ({
  Storage: {
    getItem: (key: string) => state.getItem(key),
    setItem: (key: string, value: string) => state.setItem(key, value),
  },
}));
vi.mock('../lib/feedback', () => ({ feedbackNodeTap: vi.fn(), feedbackClaim: vi.fn(), feedbackError: vi.fn() }));
vi.mock('../lib/analytics', () => ({ logClick: vi.fn() }));
vi.mock('../components/ui/AlertModal', () => ({ showModal: vi.fn() }));
vi.mock('../hooks/useAuth', () => ({ useAuth: () => ({ user: { nickname: '테스트' }, guestToken: state.guestToken }) }));
vi.mock('../lib/supabase', () => ({ supabase: { rpc: (...args: unknown[]) => state.rpc(...args) }, getGuestClient: (token: string) => state.guestClient(token) }));
vi.mock('../components/celebration/PointCelebration', () => ({ PointCelebration: () => <div>미션 보상 축하</div> }));

Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { value: true, configurable: true });

// 레슨 시작 로딩(LessonIntroScreen)이 끝나 다음 화면으로 넘어갈 때까지 기다린다
const passLessonIntro = async () => {
  await act(async () => { await new Promise(resolve => setTimeout(resolve, LESSON_INTRO_MS + 50)); });
};

const word = (id: number): Word => ({
  id,
  word: `용어${id}`,
  meaning: '',
  detailedMeaning: '',
  newsExample: '',
  difficulty: 1,
});

const course = ({ id = 'c1', category = '경제', wordCount = 4, startId = 1 }: {
  id?: string;
  category?: string;
  wordCount?: number;
  startId?: number;
} = {}): Course => ({
  id,
  level: '기초',
  title: '경제 기초',
  description: '',
  category,
  words: Array.from({ length: wordCount }, (_, i) => word(startId + i)),
});

let cleanup = () => {};
afterEach(() => cleanup());

const baseContext = (overrides: Record<string, unknown> = {}) => {
  state.openShop = vi.fn();
  state.retryContent = vi.fn();
  state.spendEnergy = vi.fn(() => Promise.resolve(true));
  state.pickRecallWords = vi.fn(() => []);
  state.doneNodes = new Set<string>();
  state.ctx = {
    hydrated: true,
    xp: 0,
    attendanceDates: [],
    contentStatus: 'ready',
    retryContent: state.retryContent,
    knownIds: new Set<number>(),
    viewedIds: overrides.knownIds ?? new Set<number>(),
    dueQueue: [],
    energyMax: 25,
    courses: [course()],
    points: 1000,
    energy: 25,
    spendEnergy: state.spendEnergy,
    pickRecallWords: state.pickRecallWords,
    openShop: state.openShop,
    ...overrides,
  };
};

const Location = () => { const location = useLocation(); return <output data-location data-state={JSON.stringify(location.state)}>{location.pathname}</output>; };
const mount = async (entry = '/course?topic=0') => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={[entry]}>
        <Location />
        <Routes>
          <Route path="/course" element={<CourseScreen key="home" />} />
          <Route path="/course/topics" element={<CourseScreen key="catalog" />} />
          <Route path="/lesson-intro" element={<LessonIntroScreen />} />
          <Route path="/word-card" element={<div>단어 카드</div>} />
          <Route path="/quiz" element={<div>퀴즈 화면</div>} />
          <Route path="/review" element={<div>복습 화면</div>} />
        </Routes>
      </MemoryRouter>,
    );
  });
  cleanup = () => { act(() => root.unmount()); container.remove(); };
  const clickButtonContaining = async (text: string) => {
    const button = [...container.querySelectorAll('button:not(.course-step-marker)')].find(el => el.textContent?.includes(text));
    expect(button, `버튼: ${text}`).toBeDefined();
    await act(async () => {
      button!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
  };
  return { container, clickButtonContaining };
};

const flushScrollEffects = async () => {
  await act(async () => {
    await Promise.resolve();
    await new Promise(resolve => setTimeout(resolve, 0));
    await Promise.resolve();
    await new Promise(resolve => setTimeout(resolve, 0));
  });
};

beforeEach(() => {
  HTMLElement.prototype.scrollTo = vi.fn();
  HTMLElement.prototype.scrollIntoView = vi.fn();
  window.matchMedia = vi.fn(() => ({ matches: true } as unknown as MediaQueryList));
  state.storage.clear();
  state.getItem.mockImplementation(async (key: string) => state.storage.get(key) ?? null);
  state.setItem.mockImplementation(async (key: string, value: string) => {
    state.storage.set(key, value);
  });
  baseContext();
  state.guestToken = null;
  state.rpc.mockReset().mockResolvedValue({ data: { rank: 3, total: 13, points: 120 }, error: null });
  state.guestClient.mockReset().mockReturnValue({ rpc: state.rpc });
  vi.mocked(logClick).mockClear();
});

describe('주제 화면은 코스를 한 페이지에 모두', () => {
  it('같은 주제의 코스를 차례로 모두 보여준다', async () => {
    baseContext({ courses: [course({ id: 'c1', category: '경제' }), course({ id: 'c2', category: '경제', startId: 5 })] });
    const { container } = await mount('/course?topic=0');
    expect(container.querySelectorAll('[data-course-section]')).toHaveLength(2);
    expect(container.querySelector('.brand-study-hero')).toBeNull();
    // 코스 카드는 주제 이름·코스 이름과 주제 목록 버튼만(코스 번호·진행 막대 없음)
    expect(container.textContent).not.toContain('코스 1/2');
    expect(container.querySelector('.course-topic-summary [role="progressbar"]')).toBeNull();
  });
});

describe('코스 카드의 주제 목록 버튼', () => {
  it('코스 카드를 누르면 주제 고르기 화면으로 간다', async () => {
    baseContext({ courses: [course({ id: 'c1', category: '경제' }), course({ id: 'c2', category: '가계', startId: 5 })] });
    const { container } = await mount('/course?topic=0');
    const button = container.querySelector<HTMLButtonElement>('.course-topic-list-button')!;
    expect(button).toHaveAccessibleName(/다른 주제\s*고르기$/);
    await act(async () => button.click());
    expect(container.textContent).toContain('주제 고르기');
    expect(container.querySelector('[data-course-section]')).toBeNull();
  });
});

describe('필수 단계 순차 잠금', () => {
  // 16개 용어 = 레슨 4개: l0, l1, 중간 복습, l2, 퀴즈(c1-q4), l3, 마지막 퀴즈, 마지막 복습
  it('앞 퀴즈를 풀기 전에는 다음 레슨을 잠그고, 풀면 연다', async () => {
    const known = new Set(Array.from({ length: 12 }, (_, i) => i + 1));
    baseContext({ courses: [course({ wordCount: 16 })], knownIds: known });
    state.doneNodes = new Set();
    let { container } = await mount('/course?topic=0');
    expect(container.querySelector('[data-node-id="c1-q4"]')).not.toBeDisabled();
    expect(container.querySelector('[data-node-id="c1-l3"]')).toBeDisabled();
    // 복습은 선택이라 잠그지 않는다
    expect(container.querySelector('[data-node-id="c1-r2"]')).toBeNull();
    cleanup();
    baseContext({ courses: [course({ wordCount: 16 })], knownIds: known });
    state.doneNodes = new Set(['c1-q4']);
    ({ container } = await mount('/course?topic=0'));
    expect(container.querySelector('[data-node-id="c1-l3"]')).not.toBeDisabled();
  });

  it('주제는 자유롭게 고른다: 앞 주제를 덜 끝냈어도 다른 주제가 열린다', async () => {
    baseContext({ courses: [course({ id: 'c1', category: '경제 기초 개념' }), course({ id: 'c2', category: '가계', startId: 101 })], knownIds: new Set() });
    state.doneNodes = new Set();
    const { container } = await mount('/course/topics');
    const row = container.querySelector<HTMLButtonElement>('[data-topic-index="1"]')!;
    expect(row).not.toHaveAttribute('aria-disabled');
    await act(async () => row.click());
    expect(container.querySelector('[data-node-id="c2-l0"]')).not.toBeDisabled();
  });

  it('같은 분야의 다음 난이도도 다른 주제라 바로 열린다', async () => {
    const basic = course({ id: 'c1', wordCount: 4 });
    const mid = { ...course({ id: 'c2', wordCount: 4, startId: 101 }), level: '중급' };
    baseContext({ courses: [basic, mid], knownIds: new Set() });
    state.doneNodes = new Set();
    const { container } = await mount('/course?topic=1&course=c2');
    expect(container.querySelector('[data-node-id="c2-l0"]')).not.toBeDisabled();
  });

  it('같은 주제 안에서는 앞 코스를 끝낼 때까지 다음 코스를 잠근다', async () => {
    baseContext({ courses: [course({ id: 'c1' }), course({ id: 'c3', startId: 101 })], knownIds: new Set() });
    state.doneNodes = new Set();
    const { container } = await mount('/course?topic=0&course=c3');
    expect(container.querySelector('[data-node-id="c1-l0"]')).not.toBeDisabled();
    expect(container.querySelector('[data-node-id="c3-l0"]')).toBeDisabled();
  });
});

describe('CourseScreen energy gates', () => {
  it.each(['/course?topic=0'])('학습 전 에너지 잔량을 표시하고 충전 방법을 연다: %s', async entry => {
    baseContext({ energy: 7, energyMax: 25 });
    const { container } = await mount(entry);
    const button = container.querySelector<HTMLButtonElement>('[aria-label="학습 에너지 7/25, 충전 방법 보기"]')!;
    // 다른 학습 기록과 같은 모양(그림 + 숫자). '에너지'·'충전 방법'은 스크린리더 이름에만
    expect(button).toHaveTextContent('7/25');
    expect(button).toHaveClass('course-home-stat-button');
    await act(async () => button.click());
    expect(state.openShop).toHaveBeenCalledOnce();
    expect(state.spendEnergy).not.toHaveBeenCalled();
    expect(state.ctx.energy).toBe(7);
    expect(state.ctx.points).toBe(1000);
  });

  it('통계 줄에서 머니 스코어를 누르면 단계와 기준을 설명한다', async () => {
    baseContext({ courses: [course({ id: 'c1' })] });
    const ids = (state.ctx.courses as { words: { id: number }[] }[])[0].words.map(item => item.id);
    state.ctx.knownIds = new Set(ids);
    const { container } = await mount('/course?topic=0');
    const button = container.querySelector<HTMLButtonElement>('[aria-label="머니 스코어 30, 설명 보기"]')!;
    expect(button).toHaveTextContent(/^30$/);
    await act(async () => button.click());
    const sheet = container.querySelector('[role="dialog"]')!;
    expect(sheet).toHaveTextContent(/중급 2까지 30(?!점)/);
    expect(sheet.querySelectorAll('.money-score-bands > li')).toHaveLength(9);
    expect(sheet.querySelector('.money-score-bands [aria-current]')).toHaveTextContent('중급 1');
    expect(sheet).not.toHaveTextContent(/지금 여기|공인 시험/);
  });

  it('주제 고르기에서 용어를 검색하면 결과를 누를 때 그 단어 카드를 연다', async () => {
    const words = [word(1), word(12), word(3)];
    baseContext({ allWords: words });
    const { container } = await mount('/course/topics');
    const input = container.querySelector<HTMLInputElement>('input[type="search"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, ' 용어 1');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(container.querySelector('[role="tablist"]')).toBeNull();
    const results = [...container.querySelectorAll<HTMLButtonElement>('.course-word-result')];
    expect(results.map(r => r.querySelector('.course-word-result-title')?.textContent)).toEqual(['용어1', '용어12']);
    await act(async () => { results[1].click(); });
    const loc = container.querySelector('[data-location]')!;
    expect(loc).toHaveTextContent('/word-card');
    expect(JSON.parse(loc.getAttribute('data-state')!)).toMatchObject({ words: [{ id: 12 }], index: 0, backPath: '/course/topics' });
  });

  it('지금 배울 주제를 원래 순서와 상관없이 목록 맨 위에 둔다', async () => {
    baseContext({ courses: [course({ category: '경제 기초 개념' }), course({ id: 'c2', category: '가계·소비·부동산', startId: 5 })], knownIds: new Set([1, 2, 3, 4]) });
    state.doneNodes = new Set(['c1-q1', 'c1-r']);
    const { container } = await mount('/course/topics');
    const rows = [...container.querySelectorAll('[data-topic-index]')];
    expect(rows.map(row => row.getAttribute('data-topic-index'))).toEqual(['1', '0']);
    expect(rows[0]).toHaveAttribute('data-current', 'true');
  });

  it('주제 둘러보기 페이지는 난이도 탭과 주제 행을 보여준다', async () => {
    baseContext({ courses: [course({ category: '경제 기초 개념' }), course({ id: 'c2', category: '가계·소비·부동산', startId: 5 })] });
    const { container } = await mount('/course/topics');
    expect(container.querySelector('[data-location]')).toHaveTextContent('/course/topics');
    expect(container.querySelector('.course-home-hero')).toBeNull();
    expect(container.querySelector('.course-home-more')).toBeNull();
    expect(container.querySelectorAll('[role="tab"]')).toHaveLength(4);
    // 전체 탭 없이 지금 배우는 주제의 난이도가 먼저 열린다
    expect(container.querySelector('[role="tab"][aria-selected="true"]')).toHaveTextContent('입문');
    expect(document.activeElement).toBe(container.querySelector('#course-catalog-title'));
    expect(container.querySelectorAll('[data-topic-index]')).toHaveLength(2);
    expect(container.querySelector('.course-topic-index')).toBeNull();
    for (const button of container.querySelectorAll('[data-topic-index]')) {
      expect(button).toHaveAccessibleName(/^(입문|기본)\s*.+단계/);
    }
    // 지금 배울 주제에만 수달을 두고, 나머지 타일은 이름과 단계 수만 둔다
    expect(container.querySelectorAll('.topic-hero img')).toHaveLength(1);
    expect(container.querySelector('.topic-hero-progress')).toHaveTextContent('0/3단계 완료');
    expect(container.querySelector('.topic-tile img')).toBeNull();
    expect(container.querySelector('.topic-tile-meta')).toHaveTextContent('3단계');
    expect([...container.querySelectorAll('.topic-group > h3')].map(el => el.textContent)).toEqual(['경제의 기본']);
    expect(container.querySelector('#course-catalog-title')?.closest('.sr-only')).toBeNull();
    expect(container.querySelector('.topic-hero[data-current]')).toHaveAttribute('aria-current', 'step');
    expect(container.querySelector('[aria-label="홈으로 돌아가기"]')).toBeNull();
  });

  it.each(['중급', '잘못된 난이도'])('목록 페이지를 직접 열 때 URL의 난이도를 반영한다: %s', async level => {
    baseContext({ courses: [course(), { ...course({ id: 'c2', category: '금융', startId: 5 }), level: '중급' }] });
    const { container } = await mount(`/course/topics?level=${encodeURIComponent(level)}`);
    expect(container.querySelector('.course-home-hero')).toBeNull();
    expect(container.querySelector('[role="tab"][aria-selected="true"]')).toHaveTextContent(level === '중급' ? '기본' : '입문');
    expect(container.querySelectorAll('[data-topic-index]')).toHaveLength(1);
  });

  it('난이도 탭이 목록을 바꾸고 원래 주제 인덱스로 연다', async () => {
    const advanced = { ...course({ id: 'c2', category: '금융', startId: 5 }), level: '중급' } as Course;
    // 중급은 기초를 끝내야 열린다: 기초 레슨(용어 1~4)과 퀴즈(c1-q1)를 끝낸 상태
    baseContext({ courses: [course(), advanced], knownIds: new Set([1, 2, 3, 4]) });
    state.doneNodes = new Set(['c1-q1', 'c1-r']);
    const { container } = await mount('/course/topics');
    const filters = [...container.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
    expect(filters.map(button => button.textContent?.trim())).toEqual(['입문', '기본', '응용', '전문']);
    const intermediate = filters.find(button => button.textContent?.trim() === '기본');
    expect(intermediate).toBeDefined();
    await act(async () => intermediate!.click());
    expect(intermediate).toHaveAttribute('aria-selected', 'true');
    expect(container.querySelector('[role="tabpanel"]')).toHaveAttribute('aria-labelledby', intermediate!.id);
    expect(container.querySelectorAll('[data-topic-index]')).toHaveLength(1);
    expect(container.querySelector('[data-topic-index]')).toHaveAccessibleName(/^기본\s*.*금융/);
    await act(async () => filters.find(button => button.textContent?.trim() === '입문')!.click());
    expect(container.querySelectorAll('[data-topic-index]')).toHaveLength(1);
    await act(async () => intermediate!.click());
    const topic = [...container.querySelectorAll<HTMLButtonElement>('[data-topic-index]')].find(button => button.textContent?.includes('금융'));
    await act(async () => topic!.click());
    expect(container.textContent).toContain('용어5 외 3개');
    expect(container.textContent).not.toContain('용어1 외 3개');
  });

  it('키보드로 난이도를 이동하고 빈 난이도도 안내한다', async () => {
    baseContext({ courses: [course()] });
    const { container } = await mount('/course/topics');
    const tabs = [...container.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
    const press = async (index: number, key: string) => {
      await act(async () => tabs[index].dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })));
    };
    await press(0, 'ArrowRight');
    expect(document.activeElement).toBe(tabs[1]);
    expect(tabs[1]).toHaveAttribute('aria-selected', 'true');
    expect(tabs.filter(tab => tab.tabIndex === 0)).toEqual([tabs[1]]);
    await press(1, 'End');
    expect(document.activeElement).toBe(tabs[3]);
    expect(container.querySelector('[role="tabpanel"]')).toHaveTextContent('준비 중인 난이도');
    await press(3, 'ArrowRight');
    expect(document.activeElement).toBe(tabs[0]);
    await press(0, 'ArrowLeft');
    expect(document.activeElement).toBe(tabs[3]);
    await press(3, 'Home');
    expect(document.activeElement).toBe(tabs[0]);
    expect(container.querySelectorAll('[data-topic-index]')).toHaveLength(1);
  });

  it('확인한 용어가 늘어도 일반 성장 모달은 띄우지 않는다', async () => {
    state.storage.set('course_seen_growth_known_count_v1', '1');
    baseContext({ knownIds: new Set([1, 2]) });
    const { container } = await mount('/course');
    await flushScrollEffects();

    expect(container.textContent).not.toContain('눌러서 지금까지 쌓은 기록 보기');
    expect(container.querySelector('[role="dialog"]')).not.toBeInTheDocument();
  });

  it('주제 화면에서 현재 학습 노드로 스크롤한다', async () => {
    baseContext({ courses: [course({ wordCount: 12 })], knownIds: new Set([1, 2, 3, 4]) });
    await mount('/course?topic=0');
    await flushScrollEffects();

    const scrollIntoView = vi.mocked(HTMLElement.prototype.scrollIntoView);
    // 말풍선은 닫혀 있으니 지금 할 단계의 돌로 스크롤한다
    const target = scrollIntoView.mock.contexts.find(el => (el as HTMLElement).textContent?.includes('용어5 외 3개'));
    expect(target).toHaveAccessibleName(/용어5 외 3개/);
    expect(target).toHaveFocus();
  });

  it.each(['/course', '/course?resume=1'])('%s는 학습 기록을 복원하는 동안 빈 홈 대신 로딩 화면을 유지한다', async entry => {
    baseContext({ hydrated: false });
    const { container } = await mount(entry);
    expect(container.querySelector('[role="status"]')).toHaveTextContent('학습 내용 불러오는 중');
    expect(container.querySelector('.course-home-header')).toBeNull();
  });

  it('레슨 콘텐츠 로드 실패 화면에서 다시 시도를 호출한다', async () => {
    baseContext({ contentStatus: 'error', courses: [] });
    const { container, clickButtonContaining } = await mount('/course');

    expect(container.textContent).toContain('학습 내용 불러오기 실패');
    await clickButtonContaining('다시 시도');

    expect(state.retryContent).toHaveBeenCalledTimes(1);
  });

  it('에너지가 0이면 레슨을 열지 않고 에너지 상점을 연다', async () => {
    const spendEnergy = vi.fn(() => Promise.resolve(false));
    baseContext({ energy: 0, spendEnergy });
    const { container, clickButtonContaining } = await mount();

    await clickButtonContaining('용어1');

    expect(spendEnergy).not.toHaveBeenCalled();
    expect(state.openShop).toHaveBeenCalled();
    expect(container.textContent).not.toContain('단어 카드');
  });

  it('연속 탭은 이동을 한 번만 실행하고 시작할 때 에너지를 쓰지 않는다', async () => {
    const { container } = await mount();
    const button = [...container.querySelectorAll('button.course-node-card')].find(el => el.textContent?.includes('용어1'))!;

    await act(async () => {
      button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(state.spendEnergy).not.toHaveBeenCalled();
    expect(container.querySelector('[data-location]')).toHaveTextContent('/lesson-intro');
    await passLessonIntro();
    expect(container.textContent).toContain('단어 카드');
  });

  it('완료 레슨을 다시 열 때 에너지를 쓰지 않는다', async () => {
    baseContext({ knownIds: new Set([1, 2, 3, 4]) });
    const { container, clickButtonContaining } = await mount();

    // 끝낸 레슨은 체크를 눌러 펼친 뒤 다시 연다
    await act(async () => container.querySelector<HTMLButtonElement>('button.course-step-marker')!.click());
    await clickButtonContaining('용어1');

    expect(state.spendEnergy).not.toHaveBeenCalled();
    expect(container.textContent).toContain('단어 카드');
  });

  it('포인트가 없어도 지금 순서인 첫 레슨을 에너지로 시작한다', async () => {
    baseContext({ points: 0, courses: [course({ category: '경제' }), course({ id: 'c2', category: '금융', startId: 5 })] });
    const { container, clickButtonContaining } = await mount('/course?topic=0');
    await clickButtonContaining('용어1');
    await passLessonIntro();
    expect(container.textContent).toContain('단어 카드');
    expect(state.spendEnergy).not.toHaveBeenCalled();
  });

  it('복습에서 틀렸어도 열람 진도가 있으면 다음 레슨은 잠기지 않는다', async () => {
    baseContext({ courses: [course({ wordCount: 8 })], knownIds: new Set(), viewedIds: new Set([1, 2, 3, 4]) });
    const { container, clickButtonContaining } = await mount();
    expect(container.textContent).toContain('완료');
    await clickButtonContaining('용어5');
    await passLessonIntro();
    expect(container.textContent).toContain('단어 카드');
  });

  it('새 레슨은 앞서 배운 용어로 몸풀기 퀴즈를 거친 뒤 용어로 이어진다', async () => {
    state.pickRecallWords = vi.fn(() => [word(9), word(10)]);
    state.ctx = { ...state.ctx, pickRecallWords: state.pickRecallWords };
    const { container, clickButtonContaining } = await mount();

    await clickButtonContaining('용어1');

    expect(state.spendEnergy).not.toHaveBeenCalled();
    expect(state.pickRecallWords).toHaveBeenCalledWith({ excludeIds: [1, 2, 3, 4], count: 3 });
    // 처음 여는 레슨은 수달 로딩을 잠깐 보여준 뒤 인출 퀴즈로 보낸다
    expect(container.textContent).toContain('새 용어 4개 준비 중');
    await passLessonIntro();
    expect(container.textContent).toContain('퀴즈 화면');
  });

  it('유닛 총복습이 마지막 퀴즈 뒤 열리고 완료 후에만 다음 유닛을 연다', async () => {
    const setup = () => baseContext({ courses: [course(), course({ id: 'c2', startId: 101 })], knownIds: new Set([1, 2, 3, 4]) });
    setup();
    let view = await mount();
    expect(view.container.querySelector('[data-node-id="c1-r"]')).toBeDisabled();
    expect(view.container.querySelector('[data-node-id="c2-l0"]')).toBeDisabled();
    cleanup(); setup(); state.doneNodes = new Set(['c1-q1']); view = await mount();
    expect(view.container.querySelector('[data-node-id="c1-r"]')).not.toBeDisabled();
    expect(view.container.querySelector('[data-node-id="c2-l0"]')).toBeDisabled();
    cleanup(); setup(); state.doneNodes = new Set(['c1-q1', 'c1-r']); view = await mount();
    expect(view.container.querySelector('[data-node-id="c2-l0"]')).not.toBeDisabled();
  });

  it('총복습은 해당 유닛의 전체 용어를 같은 퀴즈로 보내고 에너지는 추가로 쓰지 않는다', async () => {
    const previous = course({ id: 'previous', wordCount: 4, startId: 101 });
    const unit = course({ id: 'unit', wordCount: 16, startId: 201 });
    baseContext({ courses: [previous, unit], knownIds: new Set([...previous.words, ...unit.words].map(word => word.id)) });
    state.doneNodes = new Set(['previous-q1', 'previous-r', 'unit-q4', 'unit-q6']);
    const { container, clickButtonContaining } = await mount('/course?topic=0&course=unit');
    await clickButtonContaining('16개 용어 정리');
    const destination = JSON.parse(container.querySelector('[data-location]')!.getAttribute('data-state')!);
    expect(destination.mode).toBe('course_review');
    expect(destination.nodeId).toBe('unit-r');
    expect(destination.quizQueue.map((word: Word) => word.id)).toEqual(unit.words.map(word => word.id));
    expect(state.spendEnergy).not.toHaveBeenCalled();
    expect(state.pickRecallWords).not.toHaveBeenCalled();
  });

  it('유닛 총복습도 주제의 완료 단계에 포함한다', async () => {
    baseContext({ knownIds: new Set([1, 2, 3, 4]) }); state.doneNodes = new Set(['c1-q1']);
    let view = await mount('/course/topics');
    expect(view.container.querySelector('.topic-hero-progress')).toHaveTextContent('2/3단계 완료');
    expect(view.container.querySelector('.topic-tile[data-complete]')).toBeNull();
    cleanup(); baseContext({ knownIds: new Set([1, 2, 3, 4]) }); state.doneNodes = new Set(['c1-q1', 'c1-r']);
    view = await mount('/course/topics');
    expect(view.container.querySelector('.topic-tile-meta')).toHaveTextContent('완료');
    expect(view.container.querySelector('.topic-tile[data-complete]')).not.toBeNull();
  });
});

describe('학습 주제의 역할 아이콘', () => {
  it('학습 노드 아래 점을 단어 수만큼 두고 완료한 단어만 채운다', async () => {
    baseContext({ courses: [course({ wordCount: 7 })], knownIds: new Set([1, 3]) });
    const { container } = await mount();
    const lessons = [...container.querySelectorAll('.course-step[data-step-kind="lesson"]')];
    expect(lessons).toHaveLength(2);
    expect(lessons[0].querySelectorAll('.course-word-dots i')).toHaveLength(4);
    expect([...lessons[0].querySelectorAll('.course-word-dots i[data-done="true"]')].map(segment => segment.getAttribute('data-word-id'))).toEqual(['1', '3']);
    expect(lessons[0].querySelector('.course-word-count')).toHaveTextContent('2/4단어 완료');
    expect(lessons[1].querySelectorAll('.course-word-dots i')).toHaveLength(3);
    expect(lessons[1].querySelector('.course-word-count')).toHaveTextContent('0/3단어 완료');
    expect(lessons[0].querySelector('.course-step-marker')).toHaveAccessibleName(/2\/4단어 완료/);
    expect(lessons[1].querySelector('.course-step-marker')).toHaveAttribute('aria-disabled', 'true');
    expect(container.querySelectorAll('.course-step[data-step-kind="quiz"] .course-word-dots')).toHaveLength(0);
    expect(container.querySelectorAll('.course-step[data-step-kind="review"] .course-word-dots')).toHaveLength(0);
  });

  it('현재 단계는 아이콘 상자나 배지 대신 짧은 상태 문구로 구분한다', async () => {
    const { container } = await mount();
    const current = container.querySelector('.course-node-current');
    expect(current).toBeInTheDocument();
    expect(current).not.toHaveClass('border-brand-200');
    expect(current?.querySelector('[data-learning-status]')).toHaveTextContent('시작 가능');
    expect(current?.querySelector('[data-learning-status]')).not.toHaveClass('rounded-full');
    expect(current?.textContent).not.toContain('지금 할 일');
    expect(current?.querySelector('.bg-brand-500')).toBeNull();
    expect(current?.querySelector('[data-learning-action]')).toHaveAttribute('aria-hidden', 'true');
  });

  it('살펴본 용어가 있는 레슨은 진행 중으로 표시하고 학습 동작을 유지한다', async () => {
    baseContext({ knownIds: new Set([1]) });
    const { container, clickButtonContaining } = await mount();
    expect(container.querySelector('.course-node-current [data-learning-status]')).toHaveTextContent('진행 중');
    await clickButtonContaining('용어1');
    await passLessonIntro();
    expect(container.textContent).toContain('단어 카드');
    expect(state.spendEnergy).not.toHaveBeenCalled();
  });

  it('학습·퀴즈·복습은 역할 글자(아이콘·배지 없이)로 구분하고 돌은 상태별 노드 그림', async () => {
    const { container } = await mount();
    const kinds = [...container.querySelectorAll('[data-learning-kind]')];
    expect(kinds.map(kind => kind.getAttribute('data-learning-kind'))).toEqual(['lesson', 'quiz', 'review']);
    expect(container.querySelector('[data-learning-icon]')).toBeNull();
    expect(container.querySelector('[data-review-badge]')).toBeNull();
    expect(container.querySelector('[data-learning-kind="review"]')).toHaveTextContent('유닛 총복습');
    const markers = [...container.querySelectorAll('.course-step-marker')];
    expect(markers.every(m => m.querySelector('img[data-node-icon]'))).toBe(true);
    // 둥실거리는 돌은 지금 할 단계 하나뿐이다
    expect(container.querySelectorAll('.course-node-focus')).toHaveLength(1);
  });

  it('화면이 열리며 자동으로 옮긴 초점은 테두리를 숨기고, 키보드를 쓰면 다시 보인다', async () => {
    await mount();
    await flushScrollEffects();
    const marker = document.activeElement!;
    expect(marker).toHaveClass('course-step-marker');
    expect(marker).toHaveAttribute('data-auto-focus');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift' }));
    expect(document.activeElement).toBe(marker);
    expect(marker).not.toHaveAttribute('data-auto-focus');
  });

  it('첫 화면(?resume=1)은 지금 할 단계가 있는 주제 화면으로 바뀐다', async () => {
    const { container } = await mount('/course?resume=1');
    expect(container.querySelector('.course-steps')).not.toBeNull();
    expect(container.querySelector('[data-course-section]')).not.toBeNull();
  });

  it('길에는 돌만 두고, 누르기 전엔 말풍선을 닫아 두며, 돌을 누르면 그 단계 말풍선을 연다', async () => {
    baseContext({ knownIds: new Set([1, 2, 3, 4]) });
    const { container } = await mount();
    const bubbleOf = (id: string) => container.querySelector(`[data-node-id="${id}"]`)!.closest('[data-step-bubble]')!;
    // 처음엔 지금 할 퀴즈(c1-q1) 말풍선도 닫혀 있다
    expect(bubbleOf('c1-l0')).toHaveAttribute('data-open', 'false');
    expect(bubbleOf('c1-q1')).toHaveAttribute('data-open', 'false');
    await flushScrollEffects();
    const check = container.querySelector<HTMLButtonElement>('button.course-step-marker')!;
    const scroll = vi.spyOn(bubbleOf('c1-l0'), 'scrollIntoView').mockClear();
    await act(async () => check.click());
    expect(scroll).toHaveBeenCalledWith({ block: 'nearest' });
    expect(check).toHaveAttribute('aria-expanded', 'true');
    expect(bubbleOf('c1-l0')).toHaveAttribute('data-open', 'true');
    expect(bubbleOf('c1-q1')).toHaveAttribute('data-open', 'false');
    expect(container.querySelector('[data-node-id="c1-l0"] [data-learning-status]')).toHaveClass('sr-only');
    await act(async () => check.click());
    expect(bubbleOf('c1-l0')).toHaveAttribute('data-open', 'false');
    expect(scroll).toHaveBeenCalledTimes(1);
  });


  it('잠긴 단계도 역할을 표시하며 잠금과 학습 동작은 유지한다', async () => {
    const { container } = await mount();
    const locked = [...container.querySelectorAll<HTMLButtonElement>('button[data-node-id]:disabled')];
    expect(locked).toHaveLength(2);
    expect(locked[0].querySelector('[data-learning-kind="quiz"]')).toBeInTheDocument();
    for (const button of locked) {
      expect(button.textContent).toContain('잠김');
      expect(button.querySelector('[data-icon="LockKeyhole"]')).toBeNull();
    }
    expect(container.querySelector('[data-icon="Clock3"]')).toBeNull();
    expect(state.spendEnergy).not.toHaveBeenCalled();
  });
});


describe('퀘스트의 미션 동작', () => {
  const mountHome = async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(<MemoryRouter initialEntries={['/']}><Routes><Route path="/" element={<HomeScreen />} /><Route path="/course" element={<div>학습 목록</div>} /><Route path="/review" element={<div>복습 화면</div>} /></Routes></MemoryRouter>);
    });
    cleanup = () => { act(() => root.unmount()); container.remove(); };
    return container;
  };

  it('주간 미션은 받기 버튼 없이 자동으로 받아 적립 중에서 완료로 바뀐다', async () => {
    state.guestToken = null;
    state.rpc.mockImplementation(async () => ({ data: { rank: 3, total: 10, points: 150 }, error: null }));
    const daily = { m: { id: 'm', title: '학습하기', current: 0, target: 1, reward: 5, isRewarded: false, sortOrder: 1 } };
    baseContext({ xp: 100, knownWords: [word(1)], unknownWords: [], attendanceDates: [], myEmoji: '🦦', claimReward: vi.fn(), missions: daily, periodClaimed: new Set() });
    let container = await mountHome();
    const xpRow = () => container.querySelector('[data-mission="w-xp"]')!;
    expect(xpRow().querySelector('.quest-reward-amount')).toHaveAttribute('aria-label', '보상 기준 20 XP');
    expect(xpRow()).toHaveTextContent('적립 중');
    expect([...xpRow().querySelectorAll('button')].find(el => el.textContent === '받기')).toBeUndefined();
    cleanup();
    baseContext({ xp: 120, knownWords: [word(1)], unknownWords: [], attendanceDates: [], myEmoji: '🦦', claimReward: vi.fn(), missions: daily, periodClaimed: new Set([`w-xp:${weekStart()}`]) });
    container = await mountHome();
    expect(xpRow()).toHaveTextContent('완료');
  });

  it('오늘의 미션만 모두 표시하고 보상과 진행 숫자를 유지한다', async () => {
    const claimReward = vi.fn(async () => ({ xpGained: MISSION_XP }));
    baseContext({
      xp: 0, knownWords: [word(1)], unknownWords: [], attendanceDates: [], myEmoji: '🦦', claimReward,
      missions: {
        attendance: { id: 'attendance', title: '오늘 출석하기', reward: 3, current: 1, target: 1, isRewarded: true, sortOrder: 0 },
        quiz: { id: 'quiz', title: '퀴즈 풀기', reward: 5, current: 3, target: 2, isRewarded: false, sortOrder: 1 },
        lesson: { id: 'lesson', title: '용어 학습하기', reward: 7, current: 1, target: 3, isRewarded: false, sortOrder: 2 },
      },
    });
    const container = await mountHome();
    const card = container.querySelector('.quest-daily-card');
    expect(card).toHaveAttribute('aria-labelledby', 'quest-daily-title');
    expect(card?.querySelector('h2')).toHaveTextContent('데일리 미션');
    expect(container.querySelectorAll('.quest-mission-list .quest-mission-row')).toHaveLength(3);
    // 주간·월간 미션은 별도 탭에 두고 수동 수령 버튼은 제공하지 않는다.
    expect(container.querySelector('#quest-panel-rewards')).not.toBeVisible();
    expect(container.querySelectorAll('.quest-reward-card[data-period="week"]')).toHaveLength(2);
    expect(container.querySelectorAll('.quest-reward-card[data-period="month"]')).toHaveLength(1);
    expect(container.querySelector('.quest-reward-card [data-state="ready"]')).toBeNull();
    expect(container.querySelector('.home-attendance, .home-mission-more, .home-review-entry')).toBeNull();
    const rows = [...container.querySelectorAll('.quest-mission-list .quest-mission-row')];
    // 받을 수 있는 미션 → 진행 중 → 완료 순서(직렬 위치 효과)
    expect(rows.map(row => row.querySelector('.quest-mission-title')?.textContent?.trim())).toEqual(['퀴즈 풀기', '용어 학습하기', '오늘 출석하기']);
    expect(rows.every(row => row.querySelectorAll('.quest-mission-meta [data-icon="Xp"]').length === 1)).toBe(true);
    expect(rows[0].querySelector('.quest-mission-meta [data-icon="Xp"]')).toHaveAttribute('src', '/icons/stat/icon-xp.svg');
    expect(rows[1].querySelector('.quest-mission-meta')).toHaveTextContent('1/3');
    expect(rows[1].querySelector('.quest-mission-meta')).toHaveTextContent('+' + MISSION_XP + ' XP');
    expect(rows[1]).not.toHaveTextContent('코인');
    // 행별 게이지 없이 상태 아이콘으로 완료 여부를 보여준다.
    expect(rows.every(row => row.querySelector('[role=progressbar]') === null)).toBe(true);
    expect(rows[0].querySelector('.quest-mission-icon')).toHaveAttribute('data-done', 'true');
    expect(rows[1].querySelector('.quest-mission-icon')).not.toHaveAttribute('data-done');
    expect(rows[2].querySelector('button')).toBeNull();
    expect(rows[2].querySelector('[data-state=claimed]')).toHaveTextContent('완료');
    // '데일리 미션' 제목은 목록 위 한 곳에만
    expect([...card!.querySelectorAll('h2')].filter(el => el.textContent?.trim() === '데일리 미션')).toHaveLength(1);
    await act(async () => rows[0].querySelector<HTMLButtonElement>('button')!.click());
    expect(claimReward).toHaveBeenCalledExactlyOnceWith('quiz');
    expect(container).toHaveTextContent('미션 보상 축하');
  });

  it('출석이나 복습이 있어도 퀘스트에는 미션만 표시한다', async () => {
    baseContext({ attendanceDates: ['2026-10-28'], dueQueue: [word(1)], missions: { m: { id: 'm', title: '학습하기', current: 0, target: 1, reward: 5, isRewarded: false, sortOrder: 1 } }, claimReward: vi.fn() });
    const container = await mountHome();
    expect(container.querySelectorAll('.quest-mission-list .quest-mission-row')).toHaveLength(1);
    expect(container).not.toHaveTextContent('출석 기록');
    expect(container).not.toHaveTextContent('다시 볼 용어');
    expect(container.querySelector('.home-mission-more')).toBeNull();
    expect(logClick).not.toHaveBeenCalledWith('review_prompt_view', expect.anything());
  });

  it('자동 적립 중인 미션 버튼은 잠그고 진행 상태를 표시한다', async () => {
    const claimReward=vi.fn();baseContext({xp:0,knownWords:[word(1)],unknownWords:[],attendanceDates:[],myEmoji:'🍊',claimReward,claimingMissionIds:new Set(['m3']),missions:{m3:{id:'m3',title:'퀴즈 정답',reward:30,current:3,target:3,isRewarded:false,sortOrder:1}}});
    const container=await mountHome();const button=container.querySelector<HTMLButtonElement>('[data-state="pending"]')!;
    expect(button).toBeDisabled();expect(button).toHaveTextContent('적립 중');act(()=>button.click());expect(claimReward).not.toHaveBeenCalled();
  });
  it('동시에 진행 중인 적립 응답을 실패나 중복 성공으로 안내하지 않는다', async () => {
    vi.mocked(showModal).mockClear();const claimReward=vi.fn().mockResolvedValue('pending');baseContext({xp:0,knownWords:[word(1)],unknownWords:[],attendanceDates:[],myEmoji:'🍊',claimReward,missions:{m3:{id:'m3',title:'퀴즈 정답',reward:30,current:3,target:3,isRewarded:false,sortOrder:1}}});
    const container=await mountHome();await act(async()=>{container.querySelector<HTMLButtonElement>('[data-state="ready"]')!.click();});
    expect(showModal).not.toHaveBeenCalled();expect(container).not.toHaveTextContent('미션 보상 축하');
  });

});


describe('홈 화면 없음', () => {
  it.each(['/course', '/course?resume=1'])('%s는 지금 할 단계가 있는 주제 화면으로 바뀌고 홈 요약은 없다', async entry => {
    baseContext({ dueQueue: [word(1)] });
    const { container } = await mount(entry);
    expect(container.querySelector('[data-course-section="c1"]')).toBeInTheDocument();
    expect(container.querySelector('.course-home-hero')).toBeNull();
    expect(container.querySelector('.course-home-rail')).toBeNull();
    expect(state.rpc).not.toHaveBeenCalled();
  });
});
