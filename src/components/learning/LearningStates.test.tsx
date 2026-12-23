import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LearningCompletionScreen } from './LearningCompletionScreen';

vi.mock('../celebration/StreakCelebration', () => ({ StreakCelebration: () => <div>출석 안내</div> }));
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { value: true, configurable: true });
let cleanup = () => {};
afterEach(() => cleanup());

const mount = (element: ReactNode) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => root.render(element));
  cleanup = () => { act(() => root.unmount()); container.remove(); };
  return container;
};

describe('학습 완료 후 안내', () => {
  it.each(['bottom', 'inline'] as const)('완료 화면 %s 배치에서도 결과와 동작은 유지하고 보상을 약속하지 않는다', actionPlacement => {
    const onAction = vi.fn();
    const container = mount(<LearningCompletionScreen title="퀴즈 끝. 점수는 거짓말 안 하지." subtitle="3문제 완료" actionLabel="주제로 돌아가기" onAction={onAction} actionPlacement={actionPlacement}><div>획득 포인트 +0P · 첫 시도 정답률 67%</div></LearningCompletionScreen>);
    expect(container).toHaveTextContent('퀴즈 끝. 점수는 거짓말 안 하지.');
    expect(container).toHaveTextContent('3문제 완료');
    expect(container).toHaveTextContent('획득 포인트 +0P · 첫 시도 정답률 67%');
    expect(container).not.toHaveTextContent('수달');
    // 완료 화면 그림은 장식용 기쁨 수달 하나뿐이다
    expect(container.querySelectorAll('img')).toHaveLength(1);
    expect(container.querySelector('img')).toHaveAttribute('src', '/otter/poses/otter-complete.svg');
    expect(container.querySelector('img')).toHaveAttribute('aria-hidden', 'true');
    expect(container).not.toHaveTextContent('포인트를 받았어요');
    expect(container.querySelector('.learning-completion-character source')).toHaveAttribute('srcset', '/celebration/otter-reward.webp');
    expect(container.querySelector('.learning-completion-character source')).toHaveAttribute('media', '(prefers-reduced-motion: no-preference)');
    expect(container).not.toHaveTextContent('꾸준함? 내일도 보여줄까?');
    expect(container).toHaveTextContent('출석 안내');
    const button = container.querySelector('button')!;
    expect(button).toHaveTextContent('주제로 돌아가기');
    act(() => button.click());
    expect(onAction).toHaveBeenCalledOnce();
  });
});
