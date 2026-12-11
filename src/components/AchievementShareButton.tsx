import { useEffect, useRef, useState } from 'react';
import { ShareNetwork, LinkSimple, CircleNotch } from '@phosphor-icons/react';
import { showModal } from './AlertModal';
import { createAchievementImage, shareAchievementImage, type AchievementCard, type AchievementImage } from '../lib/achievementImage';
import { logClick } from '../lib/analytics';
import { achievementShareMessage, shareTossLink } from '../lib/share';
import './AchievementShareButton.css';

// 클릭 안에서 바로 공유할 수 있도록 이미지를 미리 준비한다.
export const AchievementShareButton = ({ card, label = '이미지로 공유', className = '', linkMessage }: {
  card: AchievementCard; label?: string; className?: string; linkMessage?: string;
}) => {
  const [prepared, setPrepared] = useState<{ card: AchievementCard; image: AchievementImage | null } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState<'image' | 'link' | null>(null);
  const sharing = useRef(false);
  const current = prepared?.card === card ? prepared : null;
  const image = current?.image;
  const message = linkMessage ?? achievementShareMessage(card);

  useEffect(() => {
    let cancelled = false;
    createAchievementImage(card).then(image => {
      if (!cancelled) setPrepared({ card, image });
    }).catch(() => {
      if (!cancelled) setPrepared({ card, image: null });
    });
    return () => { cancelled = true; };
  }, [card, attempt]);

  const run = async (mode: 'image' | 'link', task: () => Promise<void>) => {
    if (sharing.current) return;
    sharing.current = true;
    setBusy(mode);
    try { await task(); }
    catch { showModal('공유하지 못했어. 다시 시도해 줘.', 'error'); }
    finally { sharing.current = false; setBusy(null); }
  };

  return <span className={`achievement-share-row ${className}`}>
    <button type="button" className="achievement-share-trigger" aria-label={label} title={label} disabled={!current || busy !== null} aria-busy={!current || busy === 'image'} onClick={() => {
      if (sharing.current) return;
      if (!image) {
        setPrepared(null);
        setAttempt(value => value + 1);
        showModal('이미지를 준비하지 못했어. 잠시 후 다시 눌러줘.', 'error');
        return;
      }
      void run('image', async () => {
        const result = await shareAchievementImage(image, message);
        if (result === 'unsupported') await shareTossLink(card.kind, message);
        if (result !== 'cancelled') logClick('achievement_image_share', { kind: card.kind, method: result === 'unsupported' ? 'link' : 'image' });
      });
    }}>{!current || busy === 'image' ? <CircleNotch size={22} className="achievement-share-spinner" aria-hidden="true" /> : <ShareNetwork size={22} aria-hidden="true" />}</button>
    <button type="button" className="achievement-share-trigger" aria-label="친구에게 공유" title="친구에게 공유" disabled={busy !== null} aria-busy={busy === 'link'} onClick={() => {
      void run('link', async () => {
        logClick('achievement_link_share', { kind: card.kind });
        await shareTossLink(card.kind, message);
      });
    }}>{busy === 'link' ? <CircleNotch size={22} className="achievement-share-spinner" aria-hidden="true" /> : <LinkSimple size={22} aria-hidden="true" />}</button>
  </span>;
};
