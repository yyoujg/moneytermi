import type { ReactNode } from 'react';
import { Flame } from '../ui/OtterIcons';
import './PracticeScreen.css';

export const QuizProgressHeader = ({
  label,
  progress,
  streakText,
  right,
  durationClass = 'duration-300',
}: {
  label: ReactNode;
  progress: number;
  streakText?: string | null;
  right?: ReactNode;
  durationClass?: string;
}) => (
  <div className="px-5 pt-3 pb-3 flex flex-col gap-3">
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span className="min-w-0 text-sm font-semibold leading-relaxed text-[var(--color-brand-text)]">{label}</span>
      {streakText && (
        <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-[var(--color-brand-text)]">
          <Flame size={16} />{streakText}
        </span>
      )}
      {right}
    </div>
    <div
      role="progressbar"
      aria-label={`${label} 진행률`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.max(0, Math.min(100, Math.round(progress)))}
      className="h-2 rounded-full bg-[var(--color-surface)] overflow-hidden"
    >
      <div className={`h-full rounded-full bg-[var(--color-progress)] transition-all ${durationClass}`} style={{ width: `${progress}%` }} />
    </div>
  </div>
);
