import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import ScrapScreen from './ScrapScreen';
import ScrapNewScreen from './ScrapNewScreen';
import { findWordsInText, monthGrid, splitByWords } from '../lib/scraps';
import { toDateStr } from '../lib/date';

const state = vi.hoisted(() => ({
  dates: vi.fn(),
  count: vi.fn(),
  day: vi.fn(),
  save: vi.fn(),
  shrink: vi.fn(),
  setUnknownWords: vi.fn(),
  remove: vi.fn(),
}));
vi.mock('@toss/tds-mobile', () => ({
  BottomSheet: ({ open, header, children }: { open: boolean; header: ReactNode; children: ReactNode }) => open ? <section>{header}{children}</section> : null,
}));
vi.mock('../lib/supabase', () => ({ supabase: {}, getGuestClient: () => ({}) }));
vi.mock('../hooks/useAuth', () => ({ useAuth: () => ({ profileId: 'p1', guestToken: 'g1' }) }));
vi.mock('../context/AppContext', () => ({
  useAppContext: () => ({
    allWords: [
      { id: 7, word: '기준금리', meaning: '중앙은행이 정하는 금리' },
      { id: 8, word: '환율', meaning: '두 나라 돈의 교환 비율' },
    ],
    viewedIds: new Set([7]),
    setUnknownWords: state.setUnknownWords,
  }),
}));
vi.mock('../lib/scraps', async importOriginal => ({
  ...(await importOriginal<typeof import('../lib/scraps')>()),
  fetchScrapDates: state.dates,
  fetchScrapCount: state.count,
  fetchDayScrap: state.day,
  saveScrap: state.save,
  deleteScrap: state.remove,
  shrinkImage: state.shrink,
}));

Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { value: true, configurable: true });
const today = toDateStr();
const scrap = {
  id: 's1', scrap_date: today,
  images: ['data:image/jpeg;base64,AAA', 'data:image/jpeg;base64,CCC'], article_title: '', article_text: '',
  what: '금리 동결', why: '물가 둔화', so_what: '대출 이자 유지', word_ids: [7],
};

const lastLocation = { pathname: '', search: '', state: null as unknown };
const Spy = () => { Object.assign(lastLocation, useLocation()); return null; };
let cleanup = () => {};
afterEach(() => cleanup());
beforeEach(() => {
  state.dates.mockReset().mockResolvedValue([today]);
  state.count.mockReset().mockResolvedValue(4);
  state.day.mockReset().mockResolvedValue(scrap);
  state.save.mockReset().mockResolvedValue(undefined);
  state.shrink.mockReset().mockResolvedValue('data:image/jpeg;base64,BBB');
  state.setUnknownWords.mockReset();
  state.remove.mockReset().mockResolvedValue(undefined);
});
const mount = async (path: string) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/scrap" element={<ScrapScreen />} />
        <Route path="/scrap/new" element={<ScrapNewScreen />} />
        <Route path="*" element={null} />
      </Routes>
      <Spy />
    </MemoryRouter>,
  ));
  cleanup = () => { act(() => root.unmount()); container.remove(); };
  return container;
};
const buttonByText = (root: Element, text: string) => [...root.querySelectorAll('button')].find(b => b.textContent === text);
const click = async (el: Element | null | undefined) => { await act(async () => (el as HTMLElement).click()); };
const type = async (el: Element | null, value: string) => {
  const input = el as HTMLInputElement | HTMLTextAreaElement;
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value')!.set!;
  await act(async () => { setter.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })); });
};

describe('monthGrid', () => {
  it('첫 요일만큼 빈칸을 두고 그 달 날짜를 모두 넣는다', () => {
    const grid = monthGrid(2026, 11); // 2026-12-01은 화요일
    expect(grid.slice(0, 3)).toEqual([null, null, '2026-12-01']);
    expect(grid.at(-1)).toBe('2026-12-31');
    expect(monthGrid(2028, 1).filter(Boolean)).toHaveLength(29);
  });
});

describe('findWordsInText', () => {
  it('본문에 나온 용어를 찾고 더 긴 용어 안의 짧은 용어는 뺀다', () => {
    const words = [{ word: '금리' }, { word: '기준 금리' }, { word: '환율' }, { word: '채권' }, { word: '물' }];
    expect(findWordsInText(words, '한은이 기준금리를 동결했다. 환율이 올랐다').map(w => w.word)).toEqual(['기준 금리', '환율']);
    expect(findWordsInText(words, '')).toEqual([]);
    // 낱말 첫머리에서만: 발주가 속 주가는 잡지 않는다
    expect(findWordsInText([{ word: '주가' }], '반도체 발주가 둔화하면')).toEqual([]);
    // 긴 용어 안의 짧은 용어는 빼되, 따로 나오면 잡는다
    expect(findWordsInText([{ word: '주가' }, { word: '주가지수' }], '주가지수가 올랐다').map(w => w.word)).toEqual(['주가지수']);
    expect(findWordsInText([{ word: '주가' }, { word: '주가지수' }], '주가지수와 주가').map(w => w.word)).toEqual(['주가', '주가지수']);
    // 괄호 별칭과 문장부호 뒤
    expect(findWordsInText([{ word: '예대금리차(예대마진)' }, { word: 'HBM' }], '은행 예대마진이 커졌다. 고대역폭메모리(HBM) 발주')
      .map(w => w.word)).toEqual(['예대금리차(예대마진)', 'HBM']);
    expect(findWordsInText([{ word: '생성형 인공지능(AI)' }], '빅테크의 AI 투자')).toEqual([]);
  });
});

describe('splitByWords', () => {
  it('본문을 일반 글과 용어 조각으로 나누고 원문 띄어쓰기를 그대로 둔다', () => {
    const words = [{ word: '기준 금리' }, { word: '환율' }];
    const parts = splitByWords(words, '한은이 기준금리를 묶었다. 환율과 기준 금리');
    expect(parts.map(p => [p.text, p.word?.word ?? null])).toEqual([
      ['한은이 ', null], ['기준금리', '기준 금리'], ['를 묶었다. ', null], ['환율', '환율'], ['과 ', null], ['기준 금리', '기준 금리'],
    ]);
    expect(parts.map(p => p.text).join('')).toBe('한은이 기준금리를 묶었다. 환율과 기준 금리');
    expect(splitByWords([], '본문')).toEqual([{ text: '본문' }]);
  });
});

describe('스크랩 달력', () => {
  it('아카이브 개수, 스크랩한 날, 그날 스크랩과 단어를 보여준다', async () => {
    const container = await mount('/scrap');
    expect(container.querySelector('[role="progressbar"]')).toHaveAttribute('aria-valuenow', '4');
    expect(container.textContent).toContain('4/30');
    const day = container.querySelector(`button[aria-label="${Number(today.slice(8))}일, 스크랩 있음"]`);
    expect(day).toHaveAttribute('aria-pressed', 'true');
    expect(container.textContent).toContain('금리 동결');
    expect(container.querySelectorAll('.pinch-image img')).toHaveLength(2);
    // 하루 1개라 오늘 이미 했으면 새 스크랩 버튼을 막는다
    expect(container.querySelector('.scrap-archive-done')).toHaveTextContent('오늘 스크랩 완료');
    expect(container.textContent).not.toContain('오늘 기사 스크랩하기');

    await click(buttonByText(container, '기준금리'));
    expect(lastLocation.pathname).toBe('/word-card');
    expect(lastLocation.state).toMatchObject({ words: [{ id: 7 }], backPath: `/scrap?date=${today}` });
  });

  it('수정은 작성 화면을 수정 모드로 열고, 삭제는 확인한 뒤 지우고 다시 불러온다', async () => {
    const container = await mount('/scrap');
    await click(buttonByText(container, '수정'));
    expect(lastLocation.pathname + lastLocation.search).toBe(`/scrap/new?edit=${today}`);
    cleanup();

    const again = await mount('/scrap');
    await click(buttonByText(again, '삭제'));
    expect(again.textContent).toContain('이 스크랩을 삭제할까?');
    state.dates.mockResolvedValue([]);
    state.count.mockResolvedValue(3);
    await click(buttonByText(again, '삭제하기'));
    expect(state.remove).toHaveBeenCalledWith({}, 'p1', 's1');
    expect(again.textContent).not.toContain('이 스크랩을 삭제할까?');
    expect(again.textContent).toContain('오늘은 아직 스크랩이 없어');
    expect(again.textContent).toContain('3/30');
  });

  it('스크랩이 없으면 빈 상태를 보여준다', async () => {
    state.dates.mockResolvedValue([]);
    const container = await mount('/scrap');
    expect(container.textContent).toContain('오늘은 아직 스크랩이 없어');
    expect(state.day).not.toHaveBeenCalled();
    expect(buttonByText(container, '오늘 기사 스크랩하기')).toBeEnabled();
  });
});

describe('기사 스크랩하기', () => {
  it('사진과 세 줄을 채워야 저장되고 새 단어는 단어장에 넣는다', async () => {
    state.dates.mockResolvedValue([]);
    const container = await mount('/scrap/new');
    const saveButton = () => buttonByText(container, '스크랩 저장하기');
    expect(saveButton()).toBeDisabled();

    const files = [new File(['x'], 'a.png', { type: 'image/png' }), new File(['y'], 'b.png', { type: 'image/png' })];
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    Object.defineProperty(input, 'files', { value: files, configurable: true });
    await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); await new Promise(r => setTimeout(r, 10)); });
    expect(state.shrink).toHaveBeenCalledTimes(2);
    expect(container.querySelectorAll('.scrap-thumbs img')).toHaveLength(2);
    expect(container.querySelector('.scrap-count')).toHaveTextContent('2/3');
    expect(container.textContent).toContain('세 줄을 모두 채우면 저장할 수 있어');

    const areas = container.querySelectorAll('textarea');
    await type(areas[0], '금리 동결');
    await type(areas[1], '물가 둔화');
    await type(areas[2], '대출 이자 유지');
    // 세 줄을 보며 쓰도록 사진을 위에 붙여 둔다
    expect(container.querySelectorAll('.scrap-images-sticky img')).toHaveLength(2);

    const search = container.querySelector('input[type="search"]');
    await type(search, '환');
    await click([...container.querySelectorAll('.course-word-result')].find(b => b.textContent?.includes('환율')));
    await type(search, '기준금리');
    await click([...container.querySelectorAll('.course-word-result')].find(b => b.textContent?.includes('기준금리')));
    await type(search, '빅스텝');
    await click([...container.querySelectorAll('.course-word-result')].find(b => b.textContent?.includes('추가 요청')));
    expect(container.querySelector('button[aria-label="빅스텝 추가 요청 빼기"]')).toBeInTheDocument();

    await click(saveButton());

    expect(state.save).toHaveBeenCalledWith({}, {
      p_images: ['data:image/jpeg;base64,BBB', 'data:image/jpeg;base64,BBB'], p_article_title: '', p_article_text: '',
      p_what: '금리 동결', p_why: '물가 둔화', p_so_what: '대출 이자 유지',
      p_word_ids: [8, 7], p_requests: ['빅스텝'],
    });
    // 이미 학습 기록이 있는 기준금리(7)는 빼고 환율(8)만 새로 넣는다
    const updater = state.setUnknownWords.mock.calls[0][0] as (prev: { id: number }[]) => { id: number }[];
    expect(updater([]).map(w => w.id)).toEqual([8]);
    expect(lastLocation.pathname + lastLocation.search).toBe(`/scrap?date=${today}`);
  });

  it('사진 대신 기사 글을 붙여 넣어도 저장된다', async () => {
    state.dates.mockResolvedValue([]);
    const container = await mount('/scrap/new');
    await type(container.querySelector('.scrap-title-input'), '한은 기준금리 동결');
    await click(buttonByText(container, '본문'));
    expect(container.querySelector('.scrap-upload')).toBeNull();
    expect(container.textContent).toContain('기사 본문을 붙여 넣어 줘');
    await type(container.querySelector('textarea[aria-label="기사 본문"]'), '한은이 기준금리를 동결했다. 물가가 둔화했다');
    // 본문에 나온 용어를 찾아 띄우고 누르면 추가된다
    await click(container.querySelector('button[aria-label="기준금리 추가"]'));
    expect(container.querySelector('button[aria-label="기준금리 빼기"]')).toBeInTheDocument();
    expect(container.querySelector('button[aria-label="기준금리 추가"]')).toBeNull();
    const areas = container.querySelectorAll('.scrap-field textarea');
    await type(areas[0], '금리 동결');
    await type(areas[1], '물가 둔화');
    await type(areas[2], '대출 이자 유지');
    await click(buttonByText(container, '스크랩 저장하기'));
    expect(state.save).toHaveBeenCalledWith({}, expect.objectContaining({
      p_images: [], p_article_title: '한은 기준금리 동결', p_article_text: '한은이 기준금리를 동결했다. 물가가 둔화했다', p_what: '금리 동결', p_word_ids: [7],
    }));
  });

  it('글로 저장한 스크랩은 기사 글을 보여주고 추가한 단어에 밑줄 링크를 건다', async () => {
    state.day.mockResolvedValue({ ...scrap, images: [], article_title: '환율 급등에 기준금리 고민', article_text: '한은이 기준금리를 동결했다. 환율은 올랐다' });
    const container = await mount('/scrap');
    expect(container.querySelector('.scrap-article-view')).toHaveTextContent('한은이 기준금리를 동결했다. 환율은 올랐다');
    expect(container.querySelector('.pinch-image')).toBeNull();
    // 추가한 단어(기준금리)만 링크, 추가 안 한 환율은 그냥 글
    const links = container.querySelectorAll('.scrap-article-link');
    expect(container.querySelector('.scrap-article-title')).toHaveTextContent('환율 급등에 기준금리 고민');
    expect([...links].map(l => l.textContent)).toEqual(['기준금리', '기준금리']);
    await click(links[0]);
    expect(lastLocation.pathname).toBe('/word-card');
    expect(lastLocation.state).toMatchObject({ words: [{ id: 7 }], backPath: `/scrap?date=${today}` });
  });

  it('수정 모드는 그날 스크랩으로 칸을 채우고 같은 스크랩을 고쳐 저장한다', async () => {
    const container = await mount(`/scrap/new?edit=${today}`);
    expect(state.day).toHaveBeenCalledWith({}, 'p1', today);
    expect(container.textContent).toContain('스크랩 수정하기');
    expect(container.querySelectorAll('.scrap-thumbs img')).toHaveLength(2);
    expect(container.querySelector('button[aria-label="기준금리 빼기"]')).toBeInTheDocument();
    const areas = container.querySelectorAll('textarea');
    expect(areas[0]).toHaveValue('금리 동결');
    await type(areas[0], '금리 3회 연속 동결');
    await click(buttonByText(container, '수정 저장하기'));
    expect(state.save).toHaveBeenCalledWith({}, expect.objectContaining({ p_scrap_id: 's1', p_what: '금리 3회 연속 동결', p_word_ids: [7] }));
    expect(lastLocation.pathname + lastLocation.search).toBe(`/scrap?date=${today}`);
  });

  it('오늘 이미 스크랩했으면 작성 화면 대신 안내를 보여준다', async () => {
    const container = await mount('/scrap/new');
    expect(container.textContent).toContain('오늘 스크랩은 이미 끝났어');
    expect(container.querySelector('textarea')).toBeNull();
  });
});
