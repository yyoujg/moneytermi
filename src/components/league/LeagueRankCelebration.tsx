import { ArrowRight } from '../ui/ControlIcons';
import { CelebrationScreen } from '../celebration/CelebrationScreen';
import { useEffect, useState } from 'react';
import { useAppContext } from '../../context/AppContext';
import { useAuth } from '../../hooks/useAuth';
import { feedbackCelebrate } from '../../lib/feedback';
import { logClick } from '../../lib/analytics';
import { weekStart } from '../../lib/league';
import { Storage } from '../../lib/storage';
import { getGuestClient, supabase } from '../../lib/supabase';
import { leagueRankSeenKey } from '../../lib/leagueRankStorage';
import { useModalTurn } from '../../lib/modalTurn';

type MyRank = { rank: number | null; total: number; points: number };
type RankUp = { fromRank: number; toRank: number; total: number; points: number };

const normalizeRank = (data: unknown): MyRank | null => {
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row !== 'object') return null;
  const rank = (row as MyRank).rank;
  if (typeof rank !== 'number' || rank < 1) return null;
  return {
    rank,
    total: Math.max(0, Number((row as MyRank).total) || 0),
    points: Math.max(0, Number((row as MyRank).points) || 0),
  };
};

export const LeagueRankCelebration = () => {
  const { hydrated, xp } = useAppContext();
  const { user, guestToken } = useAuth();
  const [rankUp, setRankUp] = useState<RankUp | null>(null);

  useEffect(() => {
    if (!hydrated || !user) return;
    // 주가 바뀐 뒤에도 앱을 켜 둔 채면 지난주 키와 비교하지 않게 매번 이번 주 키를 계산한다
    const storageKey = leagueRankSeenKey(user.id, weekStart());
    let cancelled = false;
    const db = guestToken ? getGuestClient(guestToken) : supabase;

    Promise.resolve(db.rpc('my_league_rank'))
      .then(async ({ data, error }) => {
        if (cancelled || error) return;
        const current = normalizeRank(data);
        if (!current?.rank) return;

        const raw = await Storage.getItem(storageKey).catch(() => null);
        if (cancelled) return;
        const previousRank = raw === null ? null : Number(raw);
        await Storage.setItem(storageKey, String(current.rank)).catch(() => {});

        if (!previousRank || current.rank >= previousRank) return;
        setRankUp({
          fromRank: previousRank,
          toRank: current.rank,
          total: current.total,
          points: current.points,
        });
        feedbackCelebrate();
        logClick('league_rank_up_modal_view', {
          from: previousRank,
          to: current.rank,
          total: current.total,
          weekly_xp: current.points,
        });
      })
      .catch(() => {});

    return () => { cancelled = true; };
  }, [guestToken, hydrated, user, xp]);

  const myTurn = useModalTurn(!!rankUp);
  if (!rankUp || !myTurn) return null;

  const close = () => {
    logClick('league_rank_up_modal_close', { to: rankUp.toRank, weekly_xp: rankUp.points });
    setRankUp(null);
  };

  return (
    <CelebrationScreen
      label="주간 순위 상승"
      title={<>순위가 <strong>{rankUp.fromRank - rankUp.toRank}계단</strong> 올랐어!</>}
      subtitle="이번 주도 치고 올라가는 중이야"
      theme="league"
      art={(
        <img src="/league/icons/league-icon-07-investor.svg" alt="" aria-hidden="true" width={200} height={200} data-icon="rank-up" data-rank-up-icon />
      )}
      record={<div className="flex flex-col gap-4">
        <div role="img" aria-label={`${rankUp.fromRank}위에서 ${rankUp.toRank}위로 상승`} className="celebration-rank">
          <span className="text-[var(--color-ink-3)]">{rankUp.fromRank}위</span>
          <ArrowRight size={24} aria-hidden="true" className="text-[var(--color-ink-3)]" />
          <strong className="text-[length:var(--font-size-display)]">{rankUp.toRank}위</strong>
        </div>
        <p className="celebration-record">이번 주 {rankUp.points.toLocaleString()} XP</p>
      </div>}
      description={`${rankUp.total.toLocaleString()}명 중 ${rankUp.toRank}위야. 더 위도 노려볼 만하지?`}
      onClose={close}
    />
  );
};
