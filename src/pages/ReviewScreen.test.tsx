import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import type { Word } from '../types';
import ReviewScreen from './ReviewScreen';

const state = vi.hoisted(() => ({ dueQueue: [] as Word[] }));
vi.mock('../context/AppContext', () => ({ useAppContext: () => state }));
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { value: true, configurable: true });
let cleanup = () => {};
afterEach(() => cleanup());

it.each([0, 1, 2])('기존 복습 주소도 %i개 문제를 같은 퀴즈로 연결한다', async total => {
  state.dueQueue = Array.from({ length: total }, (_, i) => ({ id: i + 1 } as Word));
  const destination = vi.fn();
  const QuizDestination = () => { destination(useLocation()); return <div>퀴즈 화면</div>; };
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  cleanup = () => { act(() => root.unmount()); container.remove(); };
  await act(async () => root.render(<MemoryRouter initialEntries={['/review']}><Routes>
    <Route path="/review" element={<ReviewScreen />} />
    <Route path="/quiz" element={<QuizDestination />} />
  </Routes></MemoryRouter>));
  expect(container).toHaveTextContent('퀴즈 화면');
  expect(container.querySelector('.review-screen,.review-complete-screen')).toBeNull();
  expect(destination).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/quiz', state: { quizQueue: state.dueQueue, backPath: '/course' } }));
});
