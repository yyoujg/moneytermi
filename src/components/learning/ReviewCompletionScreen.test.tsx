import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReviewCompletionScreen } from './ReviewCompletionScreen';

vi.mock('../StreakCelebration', () => ({ StreakCelebration: () => <div>출석 안내</div> }));
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { value: true, configurable: true });
let cleanup = () => {};
afterEach(() => cleanup());
const mount = (firstCorrect: number) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const onAction = vi.fn();
  act(() => root.render(<ReviewCompletionScreen initialTotal={2} firstCorrect={firstCorrect} note="기존 복습 안내" onAction={onAction} />));
  cleanup = () => { act(() => root.unmount()); container.remove(); };
  return { container, onAction };
};

describe('복습 완료 전용 화면', () => {
  it.each([0, 1, 2])('첫 시도 %i개 정답도 실제 최초 문제 수와 분리해 그대로 표시한다', correct => {
    const { container } = mount(correct);
    expect(container.querySelector('[data-review-total]')).toHaveTextContent('2문제');
    expect(container.querySelector('[data-review-correct]')).toHaveTextContent(`${correct}개`);
    expect(container.querySelector('.review-complete-summary')).toHaveAttribute('aria-label', `첫 시도 2문제 중 ${correct}개 정답`);
    expect(container).toHaveTextContent('기존 복습 안내');
  });
  it('보유 코인 영역 없이 복습 기록만 보여준다', () => {
    const { container } = mount(1);
    expect(container.querySelector('.review-complete-wallet')).toBeNull();
    expect(container).not.toHaveTextContent('코인');
    expect(container).not.toHaveTextContent('획득');
    expect(container).not.toHaveTextContent('보너스');
  });
  it('장식 수달과 말풍선을 보여주며 출석 안내와 제목 초점을 유지한다', () => {
    const { container } = mount(0);
    expect(container.querySelectorAll('img[src^="/otter/"]')).toHaveLength(1);
    expect(container.querySelector('img[data-otter="complete"]')).toHaveAttribute('aria-hidden', 'true');
    expect(container.querySelector('[data-speech-bubble]')).toHaveTextContent('복습도 접수. 기억력 좀 봐.');
    expect(container).not.toHaveTextContent('꾸준함? 내일도 보여줄까?');
    expect(container).toHaveTextContent('출석 안내');
    expect(document.activeElement).toBe(container.querySelector('h1'));
  });
  it('하단 행동은 전달받은 이동을 한 번만 실행한다', () => {
    const { container, onAction } = mount(2);
    const button = container.querySelector('footer button')!;
    expect(button).toHaveTextContent('학습 홈으로');
    act(() => (button as HTMLButtonElement).click());
    expect(onAction).toHaveBeenCalledOnce();
  });
});
