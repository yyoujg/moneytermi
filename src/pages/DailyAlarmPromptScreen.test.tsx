import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DailyAlarmPromptScreen from './DailyAlarmPromptScreen';
import { DAILY_ALARM_SEEN_KEY, navigateAfterLearning } from '../lib/dailyAlarmPrompt';
import { logClick } from '../lib/analytics';

const requestAgreement = vi.hoisted(() => vi.fn());
vi.mock('../hooks/useNotificationAgreement', () => ({ useNotificationAgreement: () => ({ requestAgreement }) }));
vi.mock('../lib/analytics', () => ({ logClick: vi.fn() }));
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { value: true, configurable: true });
let cleanup = () => {};
beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); requestAgreement.mockResolvedValue('agreed'); });
afterEach(() => { cleanup(); });

const Destination = () => {
  const location = useLocation();
  return <output data-state={JSON.stringify(location.state)}>{location.pathname}{location.search}</output>;
};

const mount = async (state: { nextPath: string; nextState?: unknown } | null = { nextPath: '/course?topic=2', nextState: { openFocus: true } }) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(<MemoryRouter initialEntries={[{ pathname: '/daily-alarm', state }]}><Routes><Route path="/daily-alarm" element={<DailyAlarmPromptScreen />} /><Route path="*" element={<Destination />} /></Routes></MemoryRouter>));
  cleanup = () => { act(() => root.unmount()); container.remove(); };
  const click = async (label: string) => {
    const button = [...container.querySelectorAll('button')].find(el => el.textContent === label)!;
    await act(async () => button.click());
  };
  return { container, click };
};

describe('학습 완료 후 별도 알림 안내', () => {
  it('처음 안내할 때 원래 목적지와 상태를 별도 페이지로 전달한다', async () => {
    const navigate = vi.fn();
    const nextState = { words: [{ id: 1 }], index: 2, autoAdvance: true };
    await navigateAfterLearning(navigate, '/word-card', nextState);
    expect(navigate).toHaveBeenCalledWith('/daily-alarm', { replace: true, state: { nextPath: '/word-card', nextState } });
    expect(localStorage.getItem(DAILY_ALARM_SEEN_KEY)).toBeNull();
  });

  it.each([DAILY_ALARM_SEEN_KEY, 'setting_notification_agreement'])('%s 기록이 있으면 안내 없이 원래 목적지로 간다', async key => {
    localStorage.setItem(key, key === DAILY_ALARM_SEEN_KEY ? '1' : 'agreed');
    const navigate = vi.fn();
    await navigateAfterLearning(navigate, '/course?topic=2', { openFocus: true });
    expect(navigate).toHaveBeenCalledWith('/course?topic=2', { replace: true, state: { openFocus: true } });
  });

  it('독립 페이지에서 한 번 노출을 기록하고 제목에 초점을 둔다', async () => {
    const { container } = await mount();
    expect(container.querySelector('h1')).toHaveTextContent('꾸준함? 내일도 보여줄까?');
    expect(container).toHaveTextContent('매일 오전 9시');
    expect(container.querySelector('.app-card')).toBeNull();
    expect(document.activeElement).toBe(container.querySelector('h1'));
    expect(localStorage.getItem(DAILY_ALARM_SEEN_KEY)).toBe('1');
    expect(logClick).toHaveBeenCalledWith('notification_prompt_view');
    expect(container.querySelector('[data-tone="primary"]')).toHaveTextContent('알림 받기');
  });

  it('나중에는 기존 목적지와 다음 학습 상태를 그대로 복원한다', async () => {
    const { container, click } = await mount();
    await click('나중에');
    expect(container.querySelector('output')).toHaveTextContent('/course?topic=2');
    expect(container.querySelector('output')).toHaveAttribute('data-state', JSON.stringify({ openFocus: true }));
    expect(logClick).toHaveBeenCalledWith('notification_prompt_later');
  });

  it.each(['agreed', 'rejected'])('알림 동의 결과 %s 후 원래 목적지로 이어 간다', async outcome => {
    requestAgreement.mockResolvedValue(outcome);
    const { container, click } = await mount();
    await click('알림 받기');
    expect(requestAgreement).toHaveBeenCalledWith('prompt_card');
    expect(container.querySelector('output')).toHaveTextContent('/course?topic=2');
  });

  it('동의 오류는 현재 페이지에서 재시도하거나 나중에 진행할 수 있다', async () => {
    requestAgreement.mockResolvedValue('error');
    const { container, click } = await mount();
    await click('알림 받기');
    expect(container.querySelector('[role="alert"]')).toHaveTextContent('알림 설정을 완료하지 못했어');
    expect(container.querySelector('output')).toBeNull();
    requestAgreement.mockResolvedValue('agreed');
    await click('알림 받기');
    expect(requestAgreement).toHaveBeenCalledTimes(2);
    expect(container.querySelector('output')).toHaveTextContent('/course?topic=2');
  });

  it('동의 시트를 닫아 결과가 오지 않아도 나중에 버튼으로 나갈 수 있다', async () => {
    requestAgreement.mockReturnValue(new Promise(() => {}));
    const { container, click } = await mount();
    await click('알림 받기');
    await click('나중에');
    expect(container.querySelector('output')).toHaveTextContent('/course?topic=2');
  });

  it.each([DAILY_ALARM_SEEN_KEY, 'setting_notification_agreement'])('직접 열어도 %s 기록이 있으면 다시 안내하지 않는다', async key => {
    localStorage.setItem(key, key === DAILY_ALARM_SEEN_KEY ? '1' : 'agreed');
    const { container } = await mount();
    expect(container.querySelector('output')).toHaveTextContent('/course?topic=2');
    expect(logClick).not.toHaveBeenCalledWith('notification_prompt_view');
  });

  it('경로 상태 없이 열면 안내 후 학습 홈으로 간다', async () => {
    const { container, click } = await mount(null);
    await click('나중에');
    expect(container.querySelector('output')).toHaveTextContent('/course');
  });
});
