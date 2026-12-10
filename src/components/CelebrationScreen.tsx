import { useEffect, useRef, type ReactNode } from 'react';
import { AchievementShareButton } from './AchievementShareButton';
import type { AchievementCard } from '../lib/achievementImage';
import { startCelebrationBgm } from '../lib/feedback';
import './CelebrationScreen.css';
import './AchievementScene.css';

// 축하 화면 공통 틀(퀘스트 완료 기준): 제목 · 부제 · 그림 · 기록 한 줄 · 설명 · 확인 · 공유.
// 연속 출석·퀘스트·리그 승급·배지 획득이 같은 배치를 쓴다. 화면 빈 곳을 눌러도 닫힌다
export const CelebrationScreen = ({ label, title, subtitle, art, record, description, shareCard, theme = shareCard?.kind, onClose }: {
  label: string;
  title: ReactNode;
  subtitle: ReactNode;
  art: ReactNode;
  record: ReactNode;
  description: ReactNode;
  shareCard?: AchievementCard;
  theme?: AchievementCard['kind'];
  onClose: () => void;
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    const restoreBgm = startCelebrationBgm();
    dialogRef.current?.focus({ preventScroll: true });
    return () => { restoreBgm(); previousFocus?.focus(); };
  }, []);
  return (
    <div className="original-modal celebration-screen achievement-scene" data-result-theme={theme} onClick={onClose} onKeyDown={event => {
      if (event.key === 'Escape') { event.stopPropagation(); onClose(); }
      if (event.key === 'Tab') {
        const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
        const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
        event.preventDefault();
        const next = index < 0 ? (event.shiftKey ? buttons.length - 1 : 0) : (index + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length;
        buttons[next]?.focus();
      }
    }}>
      <div ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={label} aria-describedby="celebration-description" onClick={e => e.stopPropagation()} className="celebration-content anim-pop-in">
        <p className="celebration-label">{label}</p>
        <h2>{title}</h2>
        {subtitle !== label && <p className="celebration-subtitle">{subtitle}</p>}
        <div className="celebration-art">{art}</div>
        {record}
        <p id="celebration-description" className="celebration-description">{description}</p>
        <div className="celebration-actions">
          {shareCard && <AchievementShareButton card={shareCard} />}
          <button type="button" onClick={onClose} className="action-button celebration-confirm">확인</button>
        </div>
      </div>
    </div>
  );
};
