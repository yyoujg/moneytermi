import type { HTMLAttributes } from 'react';
import './StudyChatMessage.css';

type Props = HTMLAttributes<HTMLDivElement> & {
  sender?: 'dally' | 'user';
};

export const StudyChatMessage = ({ sender = 'dally', className = '', children, ...props }: Props) => {
  if (sender === 'user') return (
    <div {...props} className={`study-chat-message study-chat-answer ${className}`.trim()}>{children}</div>
  );

  return (
    <div className="study-chat-turn">
      <img src="/profile/profile-happy-small.svg" alt="" aria-hidden="true" width={36} height={36} className="profile-avatar shrink-0 bg-[var(--color-accent-soft)]" />
      <span className="study-chat-speaker">달리</span>
      <div {...props} className={`study-chat-message ${className}`.trim()}>{children}</div>
    </div>
  );
};
