import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ScenarioQuiz } from './ScenarioQuiz';
import type { Scenario } from '../../lib/scenario';

vi.mock('../../lib/feedback', () => ({ feedbackCorrect: vi.fn(), feedbackWrong: vi.fn() }));
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { value: true, configurable: true });

const scenario: Scenario = {
  setting: '서연이는 캔들 공방을 해.',
  steps: [
    { word: '매출원가', type: 'blank', q: '빈칸을 채워 줘.', sentence: '팔린 [[1]]개분만 잡고, 남은 건 [[2]]으로 남겨.', blanks: [{ answer: '1000', accept: [] }, { answer: '재고자산', accept: ['재고 자산'] }], feedback: '맞아. 팔린 것만 비용이야.', hint: '창고에 남은 건 가진 거야.' },
    { word: '매출총이익', type: 'numeric', q: '매출총이익은?', answer: 1100, unit: '만 원', feedback: '맞아. 1,500 - 400이야.', hint: '매출액부터 구해 봐.' },
    { word: '감가상각', type: 'choice', q: '어떻게 비용으로 잡을까?', options: ['한 번에', '5년에 나눠'], answer: 1, feedback: '맞아. 나눠 잡아.', hint: '쓰는 기간을 생각해 봐.' },
  ],
};

let cleanup = () => {};
afterEach(() => cleanup());

const mount = () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const onAnswer = vi.fn();
  const onDone = vi.fn();
  act(() => root.render(<ScenarioQuiz scenario={scenario} onAnswer={onAnswer} onDone={onDone} />));
  cleanup = () => { act(() => root.unmount()); container.remove(); };
  const type = (label: string, value: string) => {
    const input = container.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`) ?? container.querySelector<HTMLInputElement>('input')!;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    act(() => { setter.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })); });
  };
  const click = (text: string) => {
    const button = [...container.querySelectorAll('button')].find(el => el.textContent?.includes(text))!;
    expect(button, text).toBeDefined();
    act(() => button.click());
  };
  return { container, onAnswer, onDone, type, click };
};

describe('ScenarioQuiz', () => {
  it('빈칸은 한 번 틀리면 실마리를 주고, 두 번째도 틀리면 정답과 이유를 보여준다', () => {
    const { container, onAnswer, type, click } = mount();
    expect(container).toHaveTextContent('서연이는 캔들 공방을 해.');
    type('빈칸 1', '1200');
    type('빈칸 2', '재고 자산');
    click('확인');
    expect(container).toHaveTextContent('아깝다! 창고에 남은 건 가진 거야.');
    click('확인');
    expect(onAnswer).toHaveBeenLastCalledWith('매출원가', false, 2);
    expect(container).toHaveTextContent('정답: 1000, 재고자산');
    expect(container).toHaveTextContent('팔린 것만 비용이야.');
    expect(container).not.toHaveTextContent('맞아.');
  });

  it('숫자는 단위를 붙여 써도 맞히고, 끝나면 첫 시도 정답 수를 넘긴다', () => {
    const { container, onDone, type, click } = mount();
    type('빈칸 1', '1,000');
    type('빈칸 2', '재고자산');
    click('확인');
    expect(container).toHaveTextContent('맞아. 팔린 것만 비용이야.');
    click('다음 문제');
    type('', '1,100만');
    click('확인');
    expect(container).toHaveTextContent('맞아. 1,500 - 400이야.');
    click('다음 문제');
    click('한 번에');
    expect(container).toHaveTextContent('아깝다! 쓰는 기간을 생각해 봐.');
    click('5년에 나눠');
    expect(container.querySelector('.choice-button[data-state="correct"]')).toHaveTextContent('5년에 나눠');
    click('결과 보기');
    expect(onDone).toHaveBeenCalledWith(2, 3);
  });
});
