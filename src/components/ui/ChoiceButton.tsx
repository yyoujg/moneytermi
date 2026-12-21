import type { ButtonHTMLAttributes } from 'react';

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  state?: 'default' | 'selected' | 'correct' | 'wrong' | 'muted';
};

export const ChoiceButton = ({ state = 'default', type = 'button', className = '', children, ...props }: Props) => (
  <button {...props} type={type} data-state={state} className={`choice-button ${className}`.trim()}>
    {children}
  </button>
);
