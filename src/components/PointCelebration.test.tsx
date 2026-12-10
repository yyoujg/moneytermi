import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PointCelebration, type PointReward } from './PointCelebration';
import { logClick } from '../lib/analytics';

vi.mock('../lib/analytics', () => ({ logClick: vi.fn() }));
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { value: true, configurable: true });
let cleanup = () => {};
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const mount = (reward: PointReward) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const onClose = vi.fn();
  act(() => root.render(<PointCelebration reward={reward} onClose={onClose} />));
  cleanup = () => { act(() => root.unmount()); container.remove(); };
  return { container, onClose };
};

describe('수달과 미션 보상 안내', () => {
  it('미션으로 받은 실제 경험치만 보여준다', async () => {
    const { container, onClose } = mount({ xp: 10 });
    await act(async () => {});
    expect(container).toHaveTextContent('미션? 내가 또 끝냈지.');
    expect(container).toHaveTextContent('돈 공부도 했고, XP도 챙겼고. 나 좀 하지?');
    expect(container).toHaveTextContent('+10 XP');
    expect(container.querySelector('[role="dialog"]')).toHaveAttribute('aria-label', '미션 완료');
    expect(container.querySelector('[role="dialog"]')).toHaveAttribute('aria-modal', 'true');
    expect(container).not.toHaveTextContent(/코인|포인트/);
    expect(container.querySelector('img[data-otter="reward"]')).toHaveAttribute('src', '/otter/poses/otter-reward.svg');
    expect(container.querySelector('.celebration-confirm')).toHaveTextContent('확인');
    expect(container.querySelector('[role="dialog"]')).toHaveFocus();
    act(() => container.querySelector<HTMLButtonElement>('.celebration-confirm')!.click());
    expect(onClose).toHaveBeenCalledOnce();
    expect(logClick).toHaveBeenCalledWith('point_celebration_close', { xp: 10 });
  });
  it('키보드 초점을 유지하고 Escape로 닫을 수 있다', async () => {
    const { container, onClose } = mount({ xp: 20 });
    await act(async () => {});
    const button = container.querySelector('.celebration-confirm')!;
    const [image, link] = container.querySelectorAll('.achievement-share-trigger');
    const dialog = container.querySelector('[role="dialog"]')!;
    act(() => dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })));
    expect(image).toHaveFocus();
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    act(() => image.dispatchEvent(tab));
    expect(tab.defaultPrevented).toBe(true);
    expect(link).toHaveFocus();
    act(() => link.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })));
    expect(button).toHaveFocus();
    // 확인 -> 이미지 공유 -> 친구에게 공유 -> 다시 확인으로 돈다
    for (let i = 0; i < 3; i++) act(() => (document.activeElement as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })));
    expect(button).toHaveFocus();
    act(() => button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
