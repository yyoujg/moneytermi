import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StreakCelebration } from './StreakCelebration';
import { toDateStr } from '../../lib/date';

const state = vi.hoisted(() => ({ attendanceDates: [] as string[] }));
vi.mock('../../context/AppContext', () => ({ useAppContext: () => ({ hydrated: true, attendanceDates: state.attendanceDates }) }));
vi.mock('../../lib/storage', () => ({ Storage: { getItem: async () => null, setItem: async () => {} } }));
vi.mock('../../lib/modalTurn', () => ({ useModalTurn: () => true }));
vi.mock('../../lib/analytics', () => ({ logClick: vi.fn() }));
vi.mock('../../lib/feedback', () => ({ feedbackCelebrate: vi.fn(), feedbackStreak: vi.fn(), startCelebrationBgm: () => () => {} }));
vi.mock('./AchievementShareButton', () => ({ AchievementShareButton: () => null }));
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { value: true, configurable: true });
let cleanup = () => {};
afterEach(() => cleanup());

describe('원래의 출석 축하 그림', () => {
  it.each([1, 7])('%i일 출석도 수달을 추가하지 않고 불꽃과 달력을 유지한다', async days => {
    state.attendanceDates = Array.from({ length: days }, (_, index) => {
      const date = new Date();
      date.setDate(date.getDate() - index);
      return toDateStr(date);
    });
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => root.render(<StreakCelebration />));
    cleanup = () => { act(() => root.unmount()); container.remove(); };
    expect(container.querySelector('.celebration-art img')).toHaveAttribute('src', '/icons/stat/icon-streak.svg');
    expect(container.querySelector('.celebration-art img')).toHaveAttribute('width', days === 7 ? '176' : '160');
    expect(container.querySelector('img[src^="/otter/"], picture')).toBeNull();
    expect(container.querySelectorAll('[aria-label="이번 주 출석"] > div')).toHaveLength(7);
    expect(container).toHaveTextContent(days === 1 ? '1일 차, 시작이 좋은데!' : `${days}일 연속, 멈출 수가 없네!`);
    act(() => container.querySelector('button')!.click());
    expect(container.querySelector('[role="dialog"]')).toBeNull();
  });
});
