import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import ScrapScreen from './ScrapScreen';
import ScrapNewScreen from './ScrapNewScreen';
import { monthGrid } from '../lib/scraps';
import { toDateStr } from '../lib/date';

const state = vi.hoisted(() => ({
  month: vi.fn(),
  images: vi.fn(),
  insert: vi.fn(),
  shrink: vi.fn(),
}));
vi.mock('../lib/supabase', () => ({ supabase: {}, getGuestClient: () => ({}) }));
vi.mock('../hooks/useAuth', () => ({ useAuth: () => ({ profileId: 'p1', guestToken: 'g1' }) }));
vi.mock('../context/AppContext', () => ({
  useAppContext: () => ({ allWords: [
    { id: 7, word: '기준금리', meaning: '중앙은행이 정하는 금리' },
    { id: 8, word: '환율', meaning: '두 나라 돈의 교환 비율' },
  ] }),
}));
vi.mock('../lib/scraps', async importOriginal => ({
  ...(await importOriginal<typeof import('../lib/scraps')>()),
  fetchMonthScraps: state.month,
  fetchDayImages: state.images,
  insertScrap: state.insert,
  shrinkImage: state.shrink,
}));

Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { value: true, configurable: true });
const today = toDateStr();
const scrap = { id: 's1', scrap_date: today, what: '금리 동결', why: '물가 둔화', so_what: '대출 이자 유지', word_ids: [7], created_at: '' };

const lastLocation = { pathname: '', search: '', state: null as unknown };
const Spy = () => { Object.assign(lastLocation, useLocation()); return null; };
let cleanup = () => {};
afterEach(() => cleanup());
beforeEach(() => {
  state.month.mockReset().mockResolvedValue([scrap]);
  state.images.mockReset().mockResolvedValue({ s1: 'data:image/jpeg;base64,AAA' });
  state.insert.mockReset().mockResolvedValue(undefined);
  state.shrink.mockReset().mockResolvedValue('data:image/jpeg;base64,BBB');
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

describe('스크랩 달력', () => {
  it('스크랩한 날을 표시하고 그날 스크랩과 단어를 보여준다', async () => {
    const container = await mount('/scrap');
    const day = container.querySelector(`button[aria-label="${Number(today.slice(8))}일, 스크랩 있음"]`);
    expect(day).toHaveAttribute('aria-pressed', 'true');
    expect(container.textContent).toContain('금리 동결');
    expect(container.querySelector('img[alt="스크랩한 기사 캡처"]')).toHaveAttribute('src', 'data:image/jpeg;base64,AAA');

    await click([...container.querySelectorAll('.scrap-chip')].find(b => b.textContent === '기준금리'));
    expect(lastLocation.pathname).toBe('/word-card');
    expect(lastLocation.state).toMatchObject({ words: [{ id: 7 }], backPath: `/scrap?date=${today}` });
  });

  it('스크랩이 없으면 빈 상태를 보여준다', async () => {
    state.month.mockResolvedValue([]);
    const container = await mount('/scrap');
    expect(container.textContent).toContain('오늘은 아직 스크랩이 없어');
    expect(state.images).not.toHaveBeenCalled();
  });
});

describe('기사 스크랩하기', () => {
  it('사진, 세 칸, 단어를 채워야 저장되고 저장 뒤 오늘 달력으로 간다', async () => {
    const container = await mount('/scrap/new');
    const saveButton = () => [...container.querySelectorAll('button')].find(b => b.textContent === '스크랩 저장하기');
    expect(saveButton()).toBeDisabled();

    const file = new File(['x'], 'a.png', { type: 'image/png' });
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); await new Promise(r => setTimeout(r, 10)); });
    expect(state.shrink).toHaveBeenCalledWith(expect.stringMatching(/^data:image\/png;base64,/));
    expect(container.querySelector('img[alt="고른 기사 캡처"]')).toBeInTheDocument();

    const areas = container.querySelectorAll('textarea');
    await type(areas[0], '금리 동결');
    await type(areas[1], '물가 둔화');
    expect(saveButton()).toBeDisabled();
    await type(areas[2], '대출 이자 유지');

    await type(container.querySelector('input[type="search"]'), '환');
    await click([...container.querySelectorAll('.course-word-result')].find(b => b.textContent?.includes('환율')));
    expect(container.querySelector('button[aria-label="환율 빼기"]')).toBeInTheDocument();

    await click(saveButton());
    expect(state.insert).toHaveBeenCalledWith({}, {
      user_id: 'p1', scrap_date: today, image_data: 'data:image/jpeg;base64,BBB',
      what: '금리 동결', why: '물가 둔화', so_what: '대출 이자 유지', word_ids: [8],
    });
    expect(lastLocation.pathname + lastLocation.search).toBe(`/scrap?date=${today}`);
  });
});
