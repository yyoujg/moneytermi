import type { ButtonHTMLAttributes } from 'react';

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  state?: 'default' | 'selected' | 'correct' | 'wrong' | 'muted';
};

// 모든 문제의 답 보기. 채점하면 오른쪽에 정답·내 답을 글자로도 알려 색만으로 구분하지 않는다
export const ChoiceButton = ({ state = 'default', type = 'button', className = '', children, ...props }: Props) => (
  <button {...props} type={type} data-state={state} className={`choice-button ${className}`.trim()}>
    <span className="choice-button-label">{children}</span>
    {(state === 'correct' || state === 'wrong') && <span className="choice-button-tag">{state === 'correct' ? '정답' : '내 답'}</span>}
  </button>
);
