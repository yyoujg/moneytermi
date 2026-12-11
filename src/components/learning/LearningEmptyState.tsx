import { ActionButton } from '../ui/ActionButton';
import { SpeechBubble } from '../ui/SpeechBubble';
import '../StartScreen.css';

export const LearningEmptyState = ({
  title,
  description,
  actionLabel,
  onAction,
  character,
}: {
  title: string;
  description: string;
  actionLabel: string;
  onAction: () => void;
  character?: 'lesson' | 'quiz' | 'review';
}) => {
  const copy = <>
    <h2 className="text-xl font-bold text-[var(--color-ink)]">{title}</h2>
    <p className={character ? 'type-reading break-keep' : 'text-sm text-[var(--color-ink-4)] break-keep'}>{description}</p>
  </>;
  return (
    <div className={`learning-empty-screen app-soft-screen flex h-full min-h-0 flex-col${character ? ' start-scene' : ''}`}>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="flex min-h-full flex-col items-center justify-center gap-3 px-8 py-6 text-center">
          {character ? <SpeechBubble tail="bottom" className="w-full max-w-sm">{copy}</SpeechBubble> : copy}
          {character && <div className="start-character-stage"><img src={`/otter/poses/otter-${character}.svg`} alt="" aria-hidden="true" className="learning-empty-character" /></div>}
        </div>
      </div>
      <footer className="learning-empty-footer">
        <ActionButton fullWidth className="max-w-sm" onClick={onAction}>{actionLabel}</ActionButton>
      </footer>
    </div>
  );
};
