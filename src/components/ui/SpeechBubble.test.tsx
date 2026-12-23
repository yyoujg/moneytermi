import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { SpeechBubble } from './SpeechBubble';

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

it('자료 제목과 연결된 영역 및 내부 버튼 동작을 유지한다', () => {
  const detail = vi.fn();
  const container = mount(<SpeechBubble as="section" tail="top" aria-labelledby="speech-title"><h2 id="speech-title">생활 예시</h2><button onClick={detail}>더 알아보기</button></SpeechBubble>);
  expect(container.querySelector('section')).toHaveAttribute('aria-labelledby', container.querySelector('h2')!.id);
  act(() => container.querySelector('button')!.click());
  expect(detail).toHaveBeenCalledOnce();
});
