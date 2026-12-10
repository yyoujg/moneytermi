// 목표마다 다른 입체 배지. 미획득은 회색, 40px 이하는 작은 그림을 쓴다.
const STAT: Record<string, string> = { w: 'words', s: 'streak', x: 'xp' };
const FILE: Record<string, string> = {
  w1: 'word1', w10: 'word10', w50: 'word50', w100: 'word100', w200: 'word200', w500: 'word500', w1000: 'word1000',
  s3: 'streak3', s7: 'streak7', s14: 'streak14', s30: 'streak30', s60: 'streak60', s100: 'streak100',
  x100: 'xp100', x500: 'xp500', x1000: 'xp1000', x2000: 'xp2000', x5000: 'xp5000', x10000: 'xp10000',
};

export const BadgeGlyph = ({ id, size = 22, className = '', earned = true }: {
  id: string; size?: number; className?: string; earned?: boolean;
}) => {
  const variant = !earned ? '-locked' : size <= 40 ? '-small' : '';
  return (
    <span aria-hidden="true" data-badge-id={id} data-earned={earned} data-badge-stat={STAT[id[0]]}
      className={`badge-glyph shrink-0 ${earned ? '' : 'is-locked'} ${className}`} style={{ width: size, height: size }}>
      <img src={`/badges/v3/badge-${FILE[id] ?? 'word1'}${variant}.svg`} alt="" width={size} height={size} />
    </span>
  );
};
