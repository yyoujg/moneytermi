/* eslint-disable react-refresh/only-export-components */
type Props = { size?: number; className?: string };
// 숫자도 아이콘과 같은 색으로 칠할 수 있게 밖으로 꺼내 둔다
// 숫자는 강조 중립색(neutral-strong) 볼드
export const STAT_COLOR = { streak: 'var(--color-neutral-strong)', xp: 'var(--color-neutral-strong)', points: 'var(--color-neutral-strong)', words: 'var(--color-neutral-strong)' } as const;

const StatIcon = ({ icon, name, size = 16, className = '' }: Props & { icon: string; name: string }) => (
  <img src={`/icons/stat/icon-${icon}.svg`} width={size} height={size} alt="" aria-hidden="true" data-icon={name} data-stat-icon={icon} className={`shrink-0 ${className}`} />
);

export const StreakIcon = (p: Props) => <StatIcon {...p} icon="streak" name="Streak" />;
export const XpIcon = (p: Props) => <StatIcon {...p} icon="xp" name="Xp" />;
export const PointIcon = (p: Props) => <StatIcon {...p} icon="point" name="Point" />;
export const WordsIcon = (p: Props) => <StatIcon {...p} icon="terms" name="Words" />;

export const EnergyIcon = (p: Props) => <StatIcon {...p} icon="energy" name="Energy" />;
