import type { HTMLAttributes } from 'react';
import './SpeechBubble.css';

export const SpeechBubble = ({ as: Tag = 'div', tail = 'left', tone = 'cream', className = '', children, ...props }: HTMLAttributes<HTMLElement> & {
  as?: 'div' | 'section';
  tail?: 'left' | 'top' | 'bottom';
  tone?: 'cream' | 'orange';
}) => (
  <Tag {...props} data-speech-bubble data-tail={tail} data-speech-tone={tone} className={`speech-bubble ${className}`.trim()}><div className="speech-bubble-content">{children}</div></Tag>
);

export const CharacterDialogue = ({ pose, layout = 'row', className = '', children, ...props }: HTMLAttributes<HTMLDivElement> & {
  pose: string;
  layout?: 'row' | 'stacked';
}) => (
  <div {...props} data-character-dialogue data-layout={layout} className={`character-dialogue ${className}`.trim()}>
    <img className="character-dialogue-character" src={`/otter/poses/otter-${pose}.svg`} data-otter={pose} alt="" aria-hidden="true" width={80} height={80} />
    {children}
  </div>
);
