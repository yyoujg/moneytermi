import { useCallback, useEffect, useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type { Missions } from '../types';
import type { PointReward } from '../components/celebration/PointCelebration';
import { supabase } from '../lib/supabase';
import { logClick } from '../lib/analytics';
import { missionSlot, msUntilNextSlot, toDateStr } from '../lib/date';
import { MISSION_XP } from '../constants';
import { feedbackClaim } from '../lib/feedback';
import { monthStart, periodMissions, weekStart } from '../lib/periodMissions';

// mission_defs 테이블을 아직 적용하지 않은 환경용 폴백. 서버에서 정의를 받으면 대체된다.
const DEFAULT_MISSIONS: Missions = {
  m1: { id: 'm1', title: '앱 출석하기',         reward: 10, current: 0, target: 1, isRewarded: false, sortOrder: 10 },
  m3: { id: 'm3', title: '퀴즈 정답 3회 맞히기', reward: 30, current: 0, target: 3, isRewarded: false, sortOrder: 30 },
};

// 미션 진행도와 보상, 출석. 지갑(포인트, 경험치)은 AppContext가 갖고 여기서는 서버가 준 값을 넘겨준다
export const useMissions = ({ ready, contentRetryKey, profileIdRef, dbRef, xp, setPoints, setXp }: {
  ready: boolean;
  contentRetryKey: number;
  profileIdRef: MutableRefObject<string | null>;
  dbRef: MutableRefObject<typeof supabase>;
  xp: number;
  setPoints: Dispatch<SetStateAction<number>>;
  setXp: Dispatch<SetStateAction<number>>;
}) => {
  const [missions, setMissions] = useState<Missions>(DEFAULT_MISSIONS);
  const [attendanceDates, setAttendanceDates] = useState<string[]>([]);
  const autoCheckedRef  = useRef(false);
  const missionBaseRef  = useRef<Missions>(DEFAULT_MISSIONS);
  // 진행도 행이 정의보다 먼저 도착하면 모르는 미션 id가 버려진다. 정의가 오면 다시 합치도록 보관.
  const missionRowsRef  = useRef<{ mission_id: string; current: number; is_rewarded: boolean }[]>([]);
  const claimingRef     = useRef<Set<string>>(new Set());
  const [claimingMissionIds, setClaimingMissionIds] = useState<Set<string>>(new Set());

  // ── 미션 정의 (콘텐츠를 다시 받을 때 같이 다시 받는다) ─────────
  useEffect(() => {
    const loadMissionDefs = async () => {
      // 미션 정의는 공개 데이터라 프로필이 없어도 받을 수 있다.
      const { data: defs } = await supabase
        .from('mission_defs')
        .select('mission_id, title, target, reward, sort_order')
        .eq('active', true)
        .order('sort_order');
      if (defs && defs.length > 0) {
        const base: Missions = Object.fromEntries(defs.map(d => [
          d.mission_id,
          { id: d.mission_id, title: d.title, target: d.target, reward: d.reward, current: 0, isRewarded: false, sortOrder: d.sort_order },
        ]));
        missionBaseRef.current = base;
        // load()와 순서가 뒤바뀌어도 정의는 서버 것, 진행도는 이미 받은 것을 유지한다.
        setMissions(prev => Object.fromEntries(Object.entries(base).map(([k, m]) => {
          const row = missionRowsRef.current.find(r => r.mission_id === k);
          return [k, {
            ...m,
            current: Math.max(prev[k]?.current ?? 0, row?.current ?? 0),
            isRewarded: (prev[k]?.isRewarded ?? false) || (row?.is_rewarded ?? false),
          }];
        })));
      }
    };
    loadMissionDefs().catch(e => console.error('[useMissions] 미션 정의 로드 실패:', e));
  }, [contentRetryKey]);

  // ── 미션 진행도 다시 읽기 ─────────────────────────────────────
  // m2/m4/m5는 서버 트리거·RPC가 올리므로 클라가 스스로 알 수 없다. 시작·슬롯 리셋·단어 저장 뒤·퀴즈 끝에 부른다.
  const refreshMissions = useCallback(async () => {
    const profileId = profileIdRef.current;
    if (!profileId) return;
    const db = dbRef.current;
    const today = toDateStr(new Date());
    const slot = missionSlot();
    const base = missionBaseRef.current;

    // slot 컬럼이 아직 없는 DB에서도 동작하도록 실패하면 날짜만으로 다시 조회한다.
    let dm = (await db.from('daily_missions')
      .select('mission_id, current, is_rewarded')
      .eq('user_id', profileId).eq('date', today).eq('slot', slot)).data;
    if (!dm) {
      dm = (await db.from('daily_missions')
        .select('mission_id, current, is_rewarded')
        .eq('user_id', profileId).eq('date', today)).data;
    }

    missionRowsRef.current = dm ?? [];
    const merged = { ...base };
    (dm ?? []).forEach(row => {
      const m = merged[row.mission_id];
      if (m) merged[row.mission_id] = {
        ...m,
        current: Math.max(m.current, row.current),
        isRewarded: m.isRewarded || row.is_rewarded,
      };
    });
    setMissions(merged);
  }, [dbRef, profileIdRef]);

  // 서버에서만 생기는 변화(새 단어 XP, 50XP 보너스, 출석 XP, 미션 진행도)를 한 번에 다시 읽는다.
  const refreshWallet = async () => {
    const profileId = profileIdRef.current;
    if (!profileId) return;
    const { data } = await dbRef.current.from('profiles').select('points, xp').eq('id', profileId).single();
    if (data) {
      setPoints(data.points);
      setXp(data.xp ?? 0);
    }
    await refreshMissions();
  };

  // ── checkIn — 출석 버튼 클릭 시 ────────────────────────────────
  const checkIn = async () => {
    const today = toDateStr(new Date());

    // UI 먼저 업데이트 (profileId 유무와 무관)
    setAttendanceDates(prev => prev.includes(today) ? prev : [today, ...prev]);
    setMissions(prev => ({
      ...prev,
      m1: { ...prev.m1, current: 1 },
    }));

    const profileId = profileIdRef.current;
    if (!profileId) return;

    const { error } = await dbRef.current.rpc('checkin', { p_date: today });
    if (error) console.error('[checkIn] checkin RPC 실패:', error);
    else await refreshWallet();   // 출석 +3 XP(하루 1회)·m1 서버 진행도 반영
  };

  // 예약된 작업도 최신 사용자와 지갑 갱신 함수를 사용한다.
  const checkInRef = useRef(checkIn);
  useEffect(() => { checkInRef.current = checkIn; });

  // ── 앱 진입 시 자동 출석 (세션 1회 래치) ──────────────────────
  useEffect(() => {
    if (!ready || !profileIdRef.current || autoCheckedRef.current) return;
    autoCheckedRef.current = true;
    // 출석은 서버가 하루 1회로 막지만 m1 미션은 8시간 슬롯마다 다시 채워야 하므로 매번 부른다.
    if (!attendanceDates.includes(toDateStr(new Date()))) logClick('checkin_auto');
    void checkInRef.current();
  }, [ready, attendanceDates, profileIdRef]);

  // ── 8시간마다 미션 초기화 (KST 0/8/16시) ──────────────────────
  useEffect(() => {
    if (!ready) return;

    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const scheduleReset = () => {
      timer = setTimeout(() => {
        if (stopped) return;
        slotKey = `${toDateStr(new Date())}#${missionSlot()}`;
        setMissions(missionBaseRef.current);
        void checkInRef.current();
        scheduleReset();
      }, msUntilNextSlot() + 1000);
    };

    scheduleReset();
    // 기기가 잠들면 타이머가 멈춘다. 다시 보일 때 슬롯이 바뀌었으면 타이머와 같은 초기화를 바로 하고 다시 예약한다
    let slotKey = `${toDateStr(new Date())}#${missionSlot()}`;
    const onVisible = () => {
      if (stopped || document.visibilityState !== 'visible') return;
      const key = `${toDateStr(new Date())}#${missionSlot()}`;
      if (key === slotKey) return;
      slotKey = key;
      setMissions(missionBaseRef.current);
      void checkInRef.current();
      if (timer !== undefined) clearTimeout(timer);
      scheduleReset();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => { stopped = true; if (timer !== undefined) clearTimeout(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, [ready]);

  // ── claimReward — 서버가 자격 검증 후 적립 ─────────────────────
  // 성공 여부를 돌려줘 화면이 토스트/햅틱을 결정한다
  // 같은 틱에 여러 미션을 받으면 렌더 시점 xp가 옛 값이라 지급량이 겹쳐 보인다. 최신 잔고는 ref로 따로 들고 간다
  const latestXpRef = useRef(xp);
  useEffect(() => { latestXpRef.current = xp; }, [xp]);
  const claimReward = async (missionId: keyof Missions): Promise<{ xpGained: number } | 'pending' | null> => {
    if (claimingRef.current.has(missionId)) return 'pending';
    const mission = missions[missionId];
    if (!mission || mission.current < mission.target || mission.isRewarded) return null;
    claimingRef.current.add(missionId);
    setClaimingMissionIds(new Set(claimingRef.current));
    const today = toDateStr(new Date());
    try {
      const { data, error } = await dbRef.current.rpc('claim_mission_reward', { p_mission_id: missionId, p_date: today });
      if (error || !data) { console.error('[claimReward] 실패:', error); return null; }
      // 기존 서버 최종 잔고와 지급 규칙을 그대로 사용한다.
      const xpGained = typeof data.xp === 'number' ? Math.max(data.xp - latestXpRef.current, 0) : MISSION_XP;
      if (typeof data.xp === 'number') latestXpRef.current = data.xp; else latestXpRef.current += MISSION_XP;
      setPoints(data.points);
      if (typeof data.xp === 'number') setXp(data.xp); else setXp(x => x + MISSION_XP);
      setMissions(prev => ({ ...prev, [missionId]: { ...prev[missionId], isRewarded: true } }));
      logClick('mission_reward_claim', { mission_id: missionId, reward: mission.reward });
      return { xpGained };
    } catch (error) {
      console.error('[claimReward] 저장 확인 실패:', error);
      return null;
    } finally {
      claimingRef.current.delete(missionId);
      setClaimingMissionIds(new Set(claimingRef.current));
    }
  };

  // ── 미션 자동 수령: 달성하는 순간 받는다 (받기 버튼 없음) ──────────
  // 동시에 여러 개 달성하면 모달을 차례로 하나씩 띄운다
  const [missionRewards, setMissionRewards] = useState<PointReward[]>([]);
  // claimReward가 claimingRef로 중복을 막는다. 실패(서버가 아직 진행도를 반영 전 등)는 다음 미션 갱신 때 다시 시도된다.
  useEffect(() => {
    if (!ready || !profileIdRef.current) return;
    Object.values(missions).forEach(m => {
      if (m.current < m.target || m.isRewarded) return;
      claimReward(m.id).then(res => {
        if (!res || res === 'pending') return;
        feedbackClaim();
        setMissionRewards(q => [...q, { xp: res.xpGained, title: m.title }]);
      });
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missions, ready]);

  // ── 주간·월간 미션도 달성하면 자동으로 받는다(서버가 출석·XP 기록으로 다시 세서 기간마다 한 번만 준다) ──
  const [periodClaimed, setPeriodClaimed] = useState<Set<string> | null>(null);
  const periodClaimingRef = useRef(new Set<string>());
  useEffect(() => {
    if (!ready || !profileIdRef.current) return;
    const since = [weekStart(), monthStart()].sort()[0]!;
    Promise.resolve().then(() => dbRef.current.from('period_mission_rewards').select('mission_id, period_start').gte('period_start', since))
      .then(({ data, error }) => setPeriodClaimed(error ? null : new Set((data ?? []).map(row => `${row.mission_id}:${row.period_start}`))))
      .catch(() => setPeriodClaimed(null));
  }, [ready, dbRef, profileIdRef]);
  useEffect(() => {
    if (!ready || !periodClaimed) return;
    const pending = (weeklyXp: number) => {
      const { weekly, monthly } = periodMissions(attendanceDates, weeklyXp);
      return [...weekly, ...monthly].filter(m => m.current >= m.target && !periodClaimed.has(`${m.id}:${m.periodStart}`) && !periodClaimingRef.current.has(m.id));
    };
    // 출석만으로 판정되는 미션이 없고 XP 미션도 이미 받았으면 순위 조회 없이 끝낸다
    if (pending(Number.MAX_SAFE_INTEGER).length === 0) return;
    // 퀴즈마다 XP가 바뀌므로 잠깐 모아서 한 번만 확인한다
    const timer = setTimeout(async () => {
      const db = dbRef.current;
      const { data: rank } = await db.rpc('my_league_rank').then(res => res, () => ({ data: null }));
      for (const mission of pending((rank as { points?: number } | null)?.points ?? 0)) {
        periodClaimingRef.current.add(mission.id);
        const { data } = await db.rpc('claim_period_mission', { p_mission_id: mission.id }).then(res => res, () => ({ data: null }));
        periodClaimingRef.current.delete(mission.id);
        if (!data) continue;
        setPeriodClaimed(prev => new Set(prev).add(`${mission.id}:${data.period_start}`));
        setXp(data.xp);
        feedbackClaim();
        setMissionRewards(q => [...q, { xp: data.reward, title: mission.title }]);
      }
    }, 1500);
    return () => clearTimeout(timer);
  }, [ready, periodClaimed, attendanceDates, xp, dbRef, setXp]);

  const dismissMissionReward = () => setMissionRewards(q => q.slice(1));

  return {
    missions, setMissions, refreshMissions, refreshWallet, attendanceDates, setAttendanceDates,
    claimReward, claimingMissionIds, missionRewards, dismissMissionReward, periodClaimed,
  };
};
