import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Word } from '../types';
import NumbersScreen from './NumbersScreen';
import { openExternalUrl } from '../lib/external';

const mocks = vi.hoisted(() => ({ allWords: [] as Word[] }));
vi.mock('../context/AppContext', () => ({ useAppContext: () => ({ allWords: mocks.allWords }) }));
vi.mock('../lib/analytics', () => ({ logClick: vi.fn() }));
vi.mock('../lib/external', () => ({ openExternalUrl: vi.fn() }));
vi.mock('../lib/ecos', () => ({
  fetchSeries: vi.fn(async (stat: string) => stat === '722Y001' ? [{ time: '202610', value: 2.75 }, { time: '202611', value: 2.5 }] : []),
}));

Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { value: true, configurable: true });

const word = (id: number, name: string, visuals: Word['visuals']): Word => ({ id, word: name, meaning: '', detailedMeaning: '', newsExample: '', difficulty: 1, visuals });
const Destination = () => <output data-destination>{JSON.stringify(useLocation().state)}</output>;

let cleanup = () => {};
afterEach(() => cleanup());

describe('경제 수치 페이지', () => {
  it('법으로 정한 값과 최신 통계를 보여 주고, 값이 없는 통계는 숨기며, 누르면 용어 카드와 근거 링크로 간다', async () => {
    mocks.allWords = [
      word(142, '기준금리', [{ type: 'ecos', title: '한국은행 기준금리 최근 5년', stat: '722Y001', item: '0101000', cycle: 'M', unit: '%' }]),
      word(26, '경상수지', [{ type: 'ecos', title: '경상수지 최근 5년 (월별)', stat: '301Y013', item: '000000', cycle: 'M', unit: '억 달러' }]),
      word(852, '부가가치세', [{ type: 'fact', title: '부가가치세율', value: '10%', source: { label: '부가가치세법 제30조', url: 'https://law.example/30' } }]),
    ];
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => root.render(
      <MemoryRouter initialEntries={['/numbers']}>
        <Routes>
          <Route path="/numbers" element={<NumbersScreen />} />
          <Route path="/word-card" element={<Destination />} />
        </Routes>
      </MemoryRouter>,
    ));
    cleanup = () => { act(() => root.unmount()); container.remove(); };

    expect(container.querySelector('[data-numbers-fact]')).toHaveTextContent('부가가치세율10%');
    const list = container.querySelector('.numbers-list')!;
    expect(list).toHaveTextContent('한국은행 기준금리2.5%2026.11 기준');
    expect(list).not.toHaveTextContent('경상수지');

    const source = [...container.querySelectorAll('button')].find(b => b.textContent?.includes('근거 보기'))!;
    act(() => source.click());
    expect(openExternalUrl).toHaveBeenCalledWith('https://law.example/30');

    act(() => (list.querySelector('button') as HTMLButtonElement).click());
    expect(container.querySelector('[data-destination]')).toHaveTextContent('"backPath":"/numbers"');
    expect(container.querySelector('[data-destination]')).toHaveTextContent('"id":142');
  });
});
