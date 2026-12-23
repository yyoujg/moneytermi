import { XpIcon } from '../ui/StatIcons';
import { logClick } from '../../lib/analytics';
import { useModalTurn } from '../../lib/modalTurn';
import { m, useReducedMotion } from 'motion/react';
import { CelebrationScreen } from './CelebrationScreen';
import { questShareCard } from '../../lib/achievementImage';

export type PointReward = { xp: number; title?: string };

export const PointCelebration = ({ reward, onClose }: { reward: PointReward; onClose: () => void }) => {
  const close = () => { logClick('point_celebration_close', { xp: reward.xp }); onClose(); };
  const myTurn = useModalTurn(true);
  const reduceMotion = useReducedMotion();
  if (!myTurn) return null;
  return (
    <CelebrationScreen
      label="미션 완료"
      title="미션 완료, 역시 나야!"
      subtitle="마음먹은 건 해내는 편이지"
      art={<picture>
        <source media="(prefers-reduced-motion: no-preference)" srcSet="/celebration/otter-reward.webp" type="image/webp" />
        <img src="/otter/poses/otter-reward.svg" alt="" aria-hidden="true" width={172} height={192} data-otter="reward" />
      </picture>}
      record={(
        <m.div initial={reduceMotion ? false : { scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 20, delay: 0.15 }} className="celebration-record">
          <XpIcon size={24} />+{reward.xp} XP
        </m.div>
      )}
      description="이 기세로 다음 미션도 가볼까?"
      shareCard={questShareCard(reward.title ?? '오늘의 돈 공부도 내가 접수!', reward.xp)}
      onClose={close}
    />
  );
};
