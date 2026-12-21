import type { HTMLAttributes } from 'react';
import { ProfileAvatar } from '../ProfileAvatar';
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
      <ProfileAvatar name="달리" avatar="otter:basic" size={36} />
      <span className="study-chat-speaker">달리</span>
      <div {...props} className={`study-chat-message ${className}`.trim()}>{children}</div>
    </div>
  );
};
