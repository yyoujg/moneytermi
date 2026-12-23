import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CelebrationScreen } from './CelebrationScreen';

const music = vi.hoisted(() => ({ restore: vi.fn(), start: vi.fn() }));
vi.mock('../../lib/feedback', () => ({ startCelebrationBgm: () => { music.start(); return music.restore; } }));
vi.mock('./AchievementShareButton', () => ({ AchievementShareButton: () => <button>공유</button> }));
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { value: true, configurable: true });
let cleanup = () => {};
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('축하 화면 미디어', () => {
  it('기존 그림만 표시하고 화면을 닫으면 음악을 정리한다', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const close = vi.fn();
    act(() => root.render(<CelebrationScreen label="배지 획득" title="새 배지 획득!" subtitle="컬렉션에 추가!" art={<span data-existing-art>배지</span>} record="100 XP" description="기록" shareCard={{ kind: 'badge', title: '배지', value: '1', unit: '개', description: '기록' }} onClose={close} />));
    cleanup = () => { act(() => root.unmount()); container.remove(); };
    expect(container.querySelector('.celebration-art')?.children).toHaveLength(1);
    expect(container.querySelector('[data-existing-art]')).toHaveTextContent('배지');
    expect(container.querySelector('img, video')).toBeNull();
    expect(container.querySelector('.celebration-screen')).toHaveClass('achievement-scene');
    expect(container.querySelector('.anim-confetti')).toBeNull();
    expect(music.start).toHaveBeenCalledOnce();
    const dialog = container.querySelector('[role="dialog"]')!;
    expect(dialog).toHaveFocus();
    act(() => dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true })));
    expect([...container.querySelectorAll('button')].at(-1)).toHaveFocus();
    act(() => container.querySelector<HTMLButtonElement>('.celebration-confirm')!.click());
    expect(close).toHaveBeenCalledOnce();
    cleanup();
    cleanup = () => {};
    expect(music.restore).toHaveBeenCalledOnce();
  });
});
