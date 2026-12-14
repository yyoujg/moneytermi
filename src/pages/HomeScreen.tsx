import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MissionRewardStatus } from '../components/home/MissionRewardStatus';
import { ActionButton } from '../components/ui/ActionButton';
import { showModal } from '../components/AlertModal';
import { feedbackClaim, feedbackError } from '../lib/feedback';
import { MISSION_XP } from '../constants';
import { useAppContext } from '../context/AppContext';
import { msUntilNextSlot } from '../lib/date';
import { PointCelebration, type PointReward } from '../components/PointCelebration';
import type { Mission } from '../types';
import { XpIcon } from '../components/StatIcons';
import { Check, ChevronRight } from '../components/ui/OtterIcons';
import { useAuth } from '../hooks/useAuth';
import { m } from 'motion/react';
import { supabase, getGuestClient } from '../lib/supabase';
import { daysLeftInMonth, daysLeftInWeek, periodMissions, type PeriodMission } from '../lib/periodMissions';
import './HomeScreen.css';

const HomeScreen = () => {
  const { missions, claimReward, claimingMissionIds, attendanceDates, periodClaimed } = useAppContext();
  const { guestToken } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState<'now' | 'rewards'>('now');
  const screenRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (screenRef.current) screenRef.current.scrollTop = 0;
  }, [tab]);
  const [weeklyXp, setWeeklyXp] = useState(0);
  useEffect(() => {
    const db = guestToken ? getGuestClient(guestToken) : supabase;
    db.rpc('my_league_rank').then(({ data }) => setWeeklyXp((data as { points?: number } | null)?.points ?? 0), () => {});
  }, [guestToken]);
  const period = periodMissions(attendanceDates, weeklyXp);
  const maxPeriodXp = Math.max(...period.weekly.map(mission => mission.xp), ...period.monthly.map(mission => mission.xp));
  const weeklyRewardXp = period.weekly.reduce((sum, mission) => sum + mission.xp, 0);
  const weeklyRewarded = period.weekly.filter(mission => periodClaimed?.has(`${mission.id}:${mission.periodStart}`)).length;

  const missionRank = (m: Mission) => (m.isRewarded ? 2 : m.current >= m.target ? 0 : 1);
  const missionList = Object.values(missions).sort((a, b) => missionRank(a) - missionRank(b) || a.sortOrder - b.sortOrder);
  const readyMissions = missionList.filter(m => !m.isRewarded && m.current >= m.target).length;
  const completedMissions = missionList.filter(m => m.isRewarded).length;
  const doneMissions = readyMissions + completedMissions;
  const allMissionsDone = missionList.length > 0 && completedMissions === missionList.length;

  const [celebration, setCelebration] = useState<PointReward | null>(null);
  const handleClaim = async (missionId: string) => {
    const res = await claimReward(missionId);
    if (res === 'pending') return;
    if (res) {
      feedbackClaim();
      setCelebration({ xp: res.xpGained, title: missions[missionId]?.title });
    } else {
      feedbackError();
      showModal('보상을 받지 못했어. 잠시 후 다시 눌러줘.', 'error');
    }
  };
  const resetLabel = `${Math.ceil(msUntilNextSlot() / 3600000)}시간 뒤 새 미션`;

  return (
    <div ref={screenRef} className="quest-screen flex flex-col h-full pb-nav overflow-y-auto [&::-webkit-scrollbar]:hidden">
      <h2 className="sr-only">퀘스트</h2>
      <div ref={tabsRef} className="quest-tabs" role="tablist" aria-label="미션 종류" onKeyDown={event => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const next = event.key === 'Home' ? 'now' : event.key === 'End' ? 'rewards' : tab === 'now' ? 'rewards' : 'now';
        setTab(next);
        tabsRef.current?.querySelector<HTMLButtonElement>(`#quest-tab-${next}`)?.focus();
      }}>
        <button type="button" id="quest-tab-now" role="tab" aria-selected={tab === 'now'} aria-controls="quest-panel-now" tabIndex={tab === 'now' ? 0 : -1} onClick={() => setTab('now')}>
          <img src={`/icons/nav/quest${tab === 'now' ? '' : '-inactive'}.svg`} width={20} height={20} alt="" aria-hidden="true" />
          <span>데일리</span>
          {readyMissions > 0 && <span className="quest-tab-dot" aria-label={`받을 보상 ${readyMissions}개`} />}
        </button>
        <button type="button" id="quest-tab-rewards" role="tab" aria-selected={tab === 'rewards'} aria-controls="quest-panel-rewards" tabIndex={tab === 'rewards' ? 0 : -1} onClick={() => setTab('rewards')}>
          <img src={`/icons/stat/icon-point${tab === 'rewards' ? '' : '-inactive'}.svg`} width={20} height={20} alt="" aria-hidden="true" />
          <span>주간·월간</span>
        </button>
      </div>

      <div id="quest-panel-now" role="tabpanel" aria-labelledby="quest-tab-now" hidden={tab !== 'now'} className="quest-panel">
        {missionList.length > 0 ? <section className="quest-daily-card" aria-labelledby="quest-daily-title">
          <div className="quest-card-heading">
            <h2 id="quest-daily-title">데일리 미션</h2>
            <span className="quest-reset">{resetLabel}</span>
          </div>
          <div className="quest-daily-progress">
            <ProgressBar label="데일리 미션 완료" current={doneMissions} target={missionList.length} />
            <span><strong>{doneMissions}</strong> / {missionList.length}</span>
          </div>
          <p className="quest-daily-caption" aria-live="polite">{allMissionsDone ? '데일리 미션 올클. 역시 나지!' : readyMissions > 0 ? `받을 수 있는 보상 ${readyMissions}개` : '미션 하나쯤? 가볍게 접수하지.'}</p>
          <div className="quest-mission-list">
            {missionList.map(mission => {
              const done = mission.current >= mission.target;
              // 왼쪽 고리가 미션 진행만큼 차오른다(주제 고르기의 진행 고리와 같은 모양). 끝내면 채운 원 + 체크
              const body = <>
                <span className="quest-mission-icon" data-done={done || undefined} aria-hidden="true"
                  style={{ '--p': Math.round(Math.min(mission.current / mission.target, 1) * 100) } as React.CSSProperties}>
                  {done && <Check size={18} />}
                </span>
                <div className="quest-mission-info">
                  <p className="quest-mission-title">{mission.title}</p>
                  <p className="quest-mission-meta"><span><XpIcon size={14} />+{MISSION_XP} XP</span>{!done && <span>{mission.current}/{mission.target}</span>}</p>
                </div>
              </>;
              return (
                <m.div layout="position" transition={{ type: 'spring', stiffness: 420, damping: 36 }} key={mission.id} className="quest-mission-row" data-rewarded={mission.isRewarded || undefined}>
                  {mission.isRewarded || done
                    ? <>{body}<MissionRewardStatus isRewarded={mission.isRewarded} pending={claimingMissionIds?.has(mission.id)} onClaim={() => handleClaim(mission.id)} /></>
                    : <button type="button" className="quest-mission-link" aria-label={`${mission.title} 도전`} onClick={() => navigate('/course')}>
                        {body}<ChevronRight size={18} aria-hidden="true" />
                      </button>}
                </m.div>
              );
            })}
          </div>
        </section> : <div className="quest-empty"><p>새 미션은 준비 중. 그동안 실력 좀 쌓아둘까?</p><button type="button" className="quest-go" onClick={() => navigate('/course')}>학습하기</button></div>}

        <button type="button" className="quest-rewards-link" onClick={() => setTab('rewards')}>
          <span className="quest-link-icon"><img src="/icons/stat/icon-point.svg" width={20} height={20} alt="" aria-hidden="true" /></span>
          <span><strong>보상도 큰 게 내 취향이지</strong><span>미션당 최대 {maxPeriodXp} XP · 데일리 미션의 {maxPeriodXp / MISSION_XP}배</span></span>
          <ChevronRight size={18} />
        </button>
        <p className="quest-footnote">데일리 미션은 매일 0시·8시·16시에 새 판이 열려</p>
      </div>

      <div id="quest-panel-rewards" role="tabpanel" aria-labelledby="quest-tab-rewards" hidden={tab !== 'rewards'} className="quest-panel">
        {tab === 'rewards' && (
          <header className="quest-header">
            <div className="quest-rewards-heading">
              <div className="quest-rewards-intro">
                <div>
                  <p className="quest-eyebrow">이번 주 보상</p>
                  <h2>목표를 채우면<br /><strong>최대 {weeklyRewardXp} XP</strong></h2>
                  <p>{periodClaimed ? '출석과 XP 목표를 채우면 XP가 자동으로 쌓여' : '출석과 XP, 두 가지 목표를 확인해 봐.'}</p>
                </div>
                <img className="quest-intro-character" src="/otter/poses/otter-reward.svg" data-otter="reward" alt="" aria-hidden="true" width={96} height={96} />
              </div>
              {periodClaimed && <p className="quest-rewards-collected">이번 주 받은 보상 <strong>{weeklyRewarded}<span> / {period.weekly.length}개</span></strong></p>}
              {!periodClaimed && <p className="quest-reward-unavailable" role="status">아래는 보상 기준이야. 현재 지급 상태는 확인할 수 없어.</p>}
            </div>
          </header>
        )}
        <div className="quest-reward-cards">
          <section className="quest-reward-group" aria-labelledby="quest-weekly-title">
            <div className="quest-reward-group-heading"><h2 id="quest-weekly-title">이번 주 미션</h2><span>{daysLeftInWeek()}일 남음</span></div>
            {period.weekly.map(mission => <PeriodMissionCard key={mission.id} mission={mission} claimed={periodClaimed} period="week" />)}
          </section>
          <section className="quest-reward-group" aria-labelledby="quest-monthly-title">
            <div className="quest-reward-group-heading"><h2 id="quest-monthly-title">이번 달 미션</h2><span>{daysLeftInMonth()}일 남음</span></div>
            {period.monthly.map(mission => <PeriodMissionCard key={mission.id} mission={mission} claimed={periodClaimed} period="month" />)}
          </section>
        </div>
        <ActionButton fullWidth className="quest-rewards-continue" onClick={() => navigate('/course')}>학습 이어가기<ChevronRight size={18} aria-hidden="true" /></ActionButton>
      </div>
      {celebration && <PointCelebration reward={celebration} onClose={() => setCelebration(null)} />}
    </div>
  );
};

const PeriodMissionCard = ({ mission, claimed, period }: {
  mission: PeriodMission; claimed: Set<string> | null; period: 'week' | 'month';
}) => {
  const done = mission.current >= mission.target;
  const rewarded = claimed?.has(`${mission.id}:${mission.periodStart}`) ?? false;
  return (
    <section className="quest-reward-card" data-period={period} data-mission={mission.id} aria-labelledby={`reward-${mission.id}`}>
      <div className="quest-reward-card-body">
        <h3 id={`reward-${mission.id}`}>{mission.title}</h3>
        <p className="quest-reward-amount" aria-label={`보상 기준 ${mission.xp} XP`}><strong>+{mission.xp}</strong><span>XP</span></p>
      </div>
      <div className="quest-reward-progress">{mission.id === 'w-xp'
        ? <ProgressBar label={mission.title} current={mission.current} target={mission.target} />
        : <DayStamps label={mission.title} current={mission.current} target={mission.target} />}<span>{mission.current}/{mission.target}{mission.id === 'w-xp' ? ' XP' : '일'}</span></div>
      <div className="quest-reward-action">
        <p className="quest-reward-delivery" role="status" data-state={!claimed ? 'unknown' : rewarded ? 'claimed' : done ? 'pending' : 'ongoing'}>
          {!claimed ? '지급 상태 확인 불가' : rewarded ? <><Check size={14} aria-hidden="true" />보상 적립 완료</> : done ? <span aria-busy="true">적립 중</span> : `${mission.target - mission.current}${mission.id === 'w-xp' ? ' XP 더 모으면' : '일 더 출석하면'} 달성`}
        </p>
      </div>
    </section>
  );
};

// 출석 목표는 하루 한 칸씩 도장처럼 채운다(주 5칸, 달 20칸)
const DayStamps = ({ label, current, target }: { label: string; current: number; target: number }) => (
  <div className="quest-day-stamps" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={target} aria-valuenow={Math.min(current, target)}
    style={{ gridTemplateColumns: `repeat(${target}, minmax(0, 1fr))` }}>
    {Array.from({ length: target }, (_, i) => <span key={i} data-on={i < current || undefined} />)}
  </div>
);

const ProgressBar = ({ label, current, target }: { label: string; current: number; target: number }) => (
  <div className="quest-progress-track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={target} aria-valuenow={Math.min(current, target)}>
    <span style={{ width: `${Math.min(current / target, 1) * 100}%` }} />
  </div>
);

export default HomeScreen;
