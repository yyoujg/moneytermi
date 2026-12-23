const STAGE_FILE: Record<number, string> = {
  1: '01-empty', 2: '02-ledger', 3: '03-saver', 4: '04-savings', 5: '05-routine',
  6: '06-news', 7: '07-investor', 8: '08-holder', 9: '09-rich', 10: '10-master',
};

export const StageGlyph = ({ id, size = 20, className = '', locked = false }: { id: number; size?: number; className?: string; locked?: boolean }) => {
  return (
    <img src="/otter/poses/otter-league.svg" alt="" aria-hidden="true" data-stage-id={id}
      width={size} height={size} className={`stage-glyph shrink-0 ${className}`} style={{ width: size, height: size, filter: locked ? 'grayscale(1)' : undefined }} />
  );
};

// 수달 없이 사물 하나로 그린 등급 아이콘(public/league/icons). 마이 통계·리그 등급 길에 쓴다. 아직 못 간 등급은 회색 잠김본
export const StageIcon = ({ id, size = 24, locked = false }: { id: number; size?: number; locked?: boolean }) => (
  <img src={`/league/icons/league-icon-${STAGE_FILE[id] ?? STAGE_FILE[1]}${locked ? '-locked' : ''}.svg`} alt="" aria-hidden="true" data-stage-icon={id} width={size} height={size} />
);
