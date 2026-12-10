import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { CharacterDialogue, SpeechBubble } from './SpeechBubble';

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

it.each(['row', 'stacked'] as const)('%s 배치에서도 캐릭터는 장식으로만 표시하고 학습 내용과 동작을 유지한다', layout => {
  const next = vi.fn();
  const container = mount(<CharacterDialogue pose="lesson" layout={layout}><SpeechBubble tail={layout === 'row' ? 'left' : 'bottom'}><h1>경기종합지수</h1><button onClick={next}>다음</button></SpeechBubble></CharacterDialogue>);
  expect(container.querySelectorAll('img')).toHaveLength(1);
  expect(container.querySelector('img')).toHaveAttribute('src', '/otter/poses/otter-lesson.svg');
  expect(container.querySelector('img')).toHaveAttribute('alt', '');
  expect(container.querySelector('img')).toHaveAttribute('aria-hidden', 'true');
  expect(container.querySelector('h1')).toHaveTextContent('경기종합지수');
  act(() => container.querySelector('button')!.click());
  expect(next).toHaveBeenCalledOnce();
});
