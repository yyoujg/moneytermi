import React, { createContext, useContext, useState, useEffect, useRef, useMemo, useCallback } from 'react';
import type { Word, Course, Missions } from '../types';
import { supabase, getGuestClient } from '../lib/supabase';
import { loadStoredProfile } from '../hooks/useAuth';
import { useDebouncedEffect } from '../hooks/useDebouncedEffect';
import { Storage } from '../lib/storage';
import { logClick } from '../lib/analytics';
import { toDateStr } from '../lib/date';
import { nextSrs, gradeFromResult, addDays } from '../lib/srs';
import { DAILY_REVIEW_CAP, ENERGY_MAX } from '../constants';
import type { PointReward } from '../components/celebration/PointCelebration';
import { nextReviewDateFromRows, selectDueReviewWords, selectRecallWords, type ReviewProgressRow } from '../lib/review';
import { useEnergy } from './useEnergy';
import { useLearningContent } from './useLearningContent';
import { useMissions } from './useMissions';
import { createQuizRequestId, parseQuizAnswerResult, withStudyRequestTimeout, type QuizAnswerResult } from '../lib/quizSubmission';

type WpRow = ReviewProgressRow & { ease: number; interval_d: number; reps: number; due_date: string };

type AppContextValue = {
  ready: boolean;
  hydrated: boolean;
  contentStatus: 'loading' | 'ready' | 'error';
  retryContent: () => void;
  points: number;
  xp: number;
  leagueStage: number | null;   // null = 서버 등급을 아직 못 읽음(화면은 1단계로 보여 준다)
  energy: number;
  energyMax: number;
  nextEnergyAt: number | null;
  spendEnergy: (amount: number, reason: string, accessKey?: string) => Promise<boolean>;
  claimEnergyAd: (amount?: number) => Promise<number | null>;
  earnEnergy: (amount: number, reason: string) => void;
  refreshWallet: () => Promise<void>;
  shopOpen: boolean;
  openShop: () => void;
  closeShop: () => void;
  knownWords: Word[];
  knownIds: Set<number>;
  viewedIds: Set<number>;
  setKnownWords: React.Dispatch<React.SetStateAction<Word[]>>;
  unknownWords: Word[];
  missions: Missions;
  claimReward: (missionId: keyof Missions) => Promise<{ xpGained: number } | 'pending' | null>;
  claimingMissionIds: Set<string>;
  claimPromotionReward: (amount: number) => Promise<number | null>;
  submitQuizAnswer: (
    wordId: number, answer: string, mode: 'mc' | 'typed',
    usedHint: boolean, sessionStart: boolean, requestId?: string,
  ) => Promise<QuizAnswerResult | null>;
  attendanceDates: string[];
  courses: Course[];
  allWords: Word[];
  dueQueue: Word[];
  nextReviewDate: string | null;
  pickRecallWords: (options?: { candidates?: Word[]; excludeIds?: Iterable<number>; count?: number }) => Word[];
  recordReview: (wordId: number, correct: boolean, usedHint: boolean) => Promise<boolean>;
  myEmoji: string;
  updateMyEmoji: (emoji: string) => Promise<boolean>;
  // 자동 수령한 미션 보상 축하 대기열. 학습 화면 중엔 Layout이 보류했다가 나가면 보여준다
  missionRewards: PointReward[];
  // 받은 주간·월간 보상('미션id:기간 시작일'). null이면 서버에 보상 기능이 없어 진행도만 보여준다
  periodClaimed: Set<string> | null;
  dismissMissionReward: () => void;
};

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider = ({ children }: { children: React.ReactNode }) => {
  const [points, setPoints]               = useState(0);
  const [xp, setXp]                       = useState(0);
  const [leagueStage, setLeagueStage]     = useState<number | null>(null);
  const [shopOpen, setShopOpen]           = useState(false);
  const [knownWords, setKnownWords]       = useState<Word[]>([]);
  const [unknownWords, setUnknownWords]   = useState<Word[]>([]);
  const [wpRows, setWpRows]               = useState<WpRow[]>([]);
  const [myEmoji, setMyEmoji]             = useState<string>('🍊');
  const { courses, allWords, contentStatus, contentRetryKey, retryContent } = useLearningContent();
  const [ready, setReady]                 = useState(false);
  const [hydrated, setHydrated]           = useState(false);
  const pendingKnownIds   = useRef<Set<number> | null>(null);
  const pendingUnknownIds = useRef<Set<number> | null>(null);

  const knownIds = useMemo(() => new Set(knownWords.map(w => w.id)), [knownWords]);
  const viewedIds = useMemo(() => new Set([...knownWords, ...unknownWords].map(w => w.id).concat(wpRows.map(row => row.word_id))), [knownWords, unknownWords, wpRows]);

  // ── Storage는 초기 로드 시 한 번만 읽고 ref에 캐싱 ────────────
  const profileIdRef    = useRef<string | null>(null);
  const dbRef           = useRef<typeof supabase>(supabase);
  const { energy, nextEnergyAt, loadEnergyForProfile, recoverEnergyRefill, earnEnergy, claimEnergyAd, spendEnergy } = useEnergy(dbRef, setPoints);

  const {
    missions, setMissions, refreshMissions, refreshWallet, attendanceDates, setAttendanceDates,
    claimReward, claimingMissionIds, missionRewards, dismissMissionReward, periodClaimed,
  } = useMissions({ ready, contentRetryKey, profileIdRef, dbRef, xp, setPoints, setXp });

  // ── 초기 로드 (profileId 준비될 때까지 재시도) ────────────────
  useEffect(() => {
    let cancelled = false;
    let attempt = 0;

    const load = async () => {
      if (cancelled) return;

      const p = await loadStoredProfile();
      const profileId = p?.profileId ?? null;

      // profileId가 없으면 useAuth.initAuth()가 아직 실행 중 — 재시도
      if (!profileId) {
        if (attempt++ < 12) {
          setTimeout(load, 500);
        } else {
          console.error('[AppContext] profileId 로드 실패 — 콘텐츠만 표시합니다.');
          if (!cancelled) setReady(true);
        }
        return;
      }

      // ref에 캐싱 — 이후 sync 이펙트들은 Storage를 다시 읽지 않음
      profileIdRef.current = profileId;
      dbRef.current = p?.guestToken ? getGuestClient(p.guestToken) : supabase;
      const db = dbRef.current;
      await loadEnergyForProfile(profileId);
      // 실행 시엔 결제가 끝나지 않은 충전만 마무리한다(대기 키가 없으면 새 충전을 시작하지 않는다)
      await recoverEnergyRefill(profileId);

      try {
      // 1. points — DB값과 로컬값 중 큰 값 유지 (로딩 중 적립 포인트 보존)
      const { data: profile, error: profileErr } = await db
        .from('profiles')
        .select('points, xp')
        .eq('id', profileId)
        .single();

      // profileId가 Supabase에 없으면 (오프라인 폴백 UUID 등) localStorage 초기화 후 재시도
      if (profileErr?.code === 'PGRST116') {
        await Storage.removeItem('moneytermi_auth');
        profileIdRef.current = null;
        dbRef.current = supabase;
        attempt = 0;
        setTimeout(load, 300);
        return;
      }
      if (profileErr) console.error('[load] profiles fetch 실패:', profileErr);
      // 리그 등급: 지난주 순위 정산(주 1회, 서버가 중복을 막는다) 뒤 읽는다. 기다리지 않고, SQL 적용 전이면 1단계로 둔다
      void (async () => {
        try {
          await db.rpc('settle_league');
          const { data: stageRow } = await db.from('profiles').select('league_stage').eq('id', profileId).single();
          if (profileIdRef.current === profileId && stageRow?.league_stage) setLeagueStage(stageRow.league_stage);
        } catch { /* 정산 실패해도 학습은 계속된다 */ }
      })();
      if (profile) {
        setPoints(profile.points);  // 서버 단일 진실원
        setXp(profile.xp ?? 0);
      } else if (profileErr) {
        // migration_xp 적용 전에는 xp 컬럼이 없어 위 조회가 통째로 실패한다.
        // 포인트만이라도 읽어 앱이 멈추지 않게 한다.
        const { data: basic } = await db.from('profiles').select('points').eq('id', profileId).single();
        if (basic) setPoints(basic.points);
      }

      // 2. word_progress → 실제 Word 객체 복원
      const { data: progress } = await db
        .from('word_progress')
        .select('word_id, status, ease, interval_d, reps, due_date, last_grade')
        .eq('user_id', profileId);

      if (progress && progress.length > 0) {
        const knownIdSet   = new Set(progress.filter(p => p.status === 'known').map(p => p.word_id));
        const unknownIdSet = new Set(progress.filter(p => p.status === 'unknown').map(p => p.word_id));
        pendingKnownIds.current   = knownIdSet;
        pendingUnknownIds.current = unknownIdSet;
        setWpRows(progress.map(p => ({
          word_id: p.word_id, ease: p.ease, interval_d: p.interval_d,
          reps: p.reps, due_date: p.due_date, status: p.status, last_grade: p.last_grade,
        })));
      }

      // 3. 현재 슬롯 진행도 (미션 정의는 loadContent에서 이미 받아 둔다)
      await refreshMissions();

      // 4. attendance
      const { data: att, error: attLoadErr } = await db
        .from('attendance')
        .select('date')
        .eq('user_id', profileId)
        .order('date', { ascending: false })
        .limit(60);
      if (attLoadErr) console.error('[load] attendance fetch 실패:', attLoadErr);

      const dates = att ? att.map(a => a.date) : [];
      setAttendanceDates(dates);

      // 5. 내 프로필 이모지 로드
      const { data: myProfile } = await db
        .from('profiles')
        .select('emoji')
        .eq('id', profileId)
        .single();
      if (myProfile?.emoji) setMyEmoji(myProfile.emoji);

      } catch (e) {
        console.error('[AppContext] 초기 로드 실패:', e);
      } finally {
        if (!cancelled && profileIdRef.current !== null) setReady(true);
      }
    };

    load();
    return () => { cancelled = true; };
  }, [loadEnergyForProfile, recoverEnergyRefill, refreshMissions, setAttendanceDates]);

  // ── allWords 로드 후 pending word IDs 해소 ────────────────────
  useEffect(() => {
    if (allWords.length === 0) return;
    if (pendingKnownIds.current) {
      setKnownWords(allWords.filter(w => pendingKnownIds.current!.has(w.id)));
      pendingKnownIds.current = null;
    }
    if (pendingUnknownIds.current) {
      setUnknownWords(allWords.filter(w => pendingUnknownIds.current!.has(w.id)));
      pendingUnknownIds.current = null;
    }
    setHydrated(true);
  }, [allWords, ready]);

  // ── 첫 학습 단어 초기 SRS 시드 (wpRows에 없는 단어만, due = 내일) ──
  const seedInitialSrs = async (words: Word[], status: 'known' | 'unknown', profileId: string) => {
    const fresh = words.filter(w => !wpRows.some(r => r.word_id === w.id));
    if (fresh.length === 0) return;
    const due = addDays(new Date(), 1);
    const seed = fresh.map(w => ({ user_id: profileId, word_id: w.id, status, ease: 2.5, interval_d: 1, reps: 0, due_date: due }));
    const { error } = await dbRef.current.from('word_progress').upsert(seed, { onConflict: 'user_id,word_id' });
    if (error) { console.error('[sync] 초기 SRS 시드 실패:', error); return; }
    setWpRows(prev => [...prev, ...fresh.map(w => ({ word_id: w.id, ease: 2.5, interval_d: 1, reps: 0, due_date: due, status, last_grade: null }))]);
  };

  // ── knownWords → word_progress upsert (2초 디바운스) ──────────
  useDebouncedEffect(async () => {
    if (!ready || knownWords.length === 0) return;
    const profileId = profileIdRef.current;
    if (!profileId) return;
    const fresh = knownWords.filter(w => !wpRows.some(r => r.word_id === w.id));
    if (fresh.length > 0) {
      const rows = fresh.map(w => ({ user_id: profileId, word_id: w.id, status: 'known' as const }));
      const { error } = await dbRef.current.from('word_progress').upsert(rows, { onConflict: 'user_id,word_id' });
      if (error) console.error('[sync] word_progress(known) 저장 실패:', error);
    }
    await seedInitialSrs(knownWords, 'known', profileId);
    await refreshWallet();   // 새 단어 XP(트리거)·50XP 보너스·m2/m5는 이 저장이 끝나야 서버에 생긴다
  }, [knownWords, ready], 2000);

  // ── unknownWords → word_progress upsert ───────────────────────
  useDebouncedEffect(async () => {
    if (!ready || unknownWords.length === 0) return;
    const profileId = profileIdRef.current;
    if (!profileId) return;
    const rows = unknownWords.map(w => ({ user_id: profileId, word_id: w.id, status: 'unknown' as const }));
    const { error } = await dbRef.current.from('word_progress').upsert(rows, { onConflict: 'user_id,word_id' });
    if (error) console.error('[sync] word_progress(unknown) 저장 실패:', error);
    await seedInitialSrs(unknownWords, 'unknown', profileId);
  }, [unknownWords, ready], 2000);

  // ── updateMyEmoji ─────────────────────────────────────────────
  const updateMyEmoji = async (emoji: string): Promise<boolean> => {
    const profileId = profileIdRef.current;
    if (!profileId) return false;
    try {
      // 0행 갱신(RLS 등)도 성공으로 보이지 않도록 실제 반영을 확인한다.
      const { data, error } = await dbRef.current.from('profiles').update({ emoji }).eq('id', profileId).select('id');
      if (error || !data?.length || profileIdRef.current !== profileId) return false;
      setMyEmoji(emoji);
      return true;
    } catch {
      return false;
    }
  };

  // ── claimPromotionReward — 프로모션(grantPromotionReward), 유저당 1회만 서버가 적립 ──
  const claimPromotionReward = async (amount: number) => {
    const { data, error } = await dbRef.current.rpc('claim_promotion_reward', {
      p_reward_amount: amount,
    });
    if (error || !data) { console.error('[claimPromotionReward] 실패:', error); return null; }
    setPoints(data.points);
    logClick('promotion_reward_claim', { amount: data.credited });
    return data.credited as number;
  };

  // ── submitQuizAnswer — 서버 채점 (포인트·콤보·m3 서버 소유) ────
  const submitQuizAnswer = async (
    wordId: number, answer: string, mode: 'mc' | 'typed',
    usedHint: boolean, sessionStart: boolean, requestId = createQuizRequestId(),
  ): Promise<QuizAnswerResult | null> => {
    const profileId = profileIdRef.current;
    if (!profileId) return null;
    const db = dbRef.current;
    try {
      const { data, error } = await withStudyRequestTimeout(signal => db.rpc('submit_quiz_answer_once', {
        p_word_id: wordId, p_answer: answer, p_mode: mode,
        p_used_hint: usedHint, p_session_start: sessionStart, p_request_id: requestId,
      }).abortSignal(signal));
      const result = error ? null : parseQuizAnswerResult(data);
      if (!result) { console.error('[submitQuizAnswer] 저장 확인 실패:', error); return null; }
      if (profileIdRef.current !== profileId) return null;
      setPoints(result.points);
      setXp(result.xp);
      setMissions(prev => ({ ...prev, m3: { ...prev.m3, current: result.m3Current } }));
      return result;
    } catch (error) {
      console.error('[submitQuizAnswer] 저장 확인 실패:', error);
      return null;
    }
  };

  const openShop = () => setShopOpen(true);
  const closeShop = () => setShopOpen(false);

  // ── 오늘 복습 큐 (due_date <= 오늘) ────────────────────────────
  const dueQueue = useMemo(() => {
    return selectDueReviewWords(wpRows, allWords, DAILY_REVIEW_CAP);
  }, [wpRows, allWords]);
  const nextReviewDate = useMemo(() => {
    return nextReviewDateFromRows(wpRows);
  }, [wpRows]);
  const pickRecallWords = useCallback(({ candidates, excludeIds, count = 3 }: { candidates?: Word[]; excludeIds?: Iterable<number>; count?: number } = {}) =>
    selectRecallWords({
      candidates: candidates ?? knownWords,
      knownIds,
      progressRows: wpRows,
      courses,
      excludeIds,
      count,
    }), [knownWords, knownIds, wpRows, courses]);

  // ── recordReview — SRS 일정만 갱신 (포인트는 submitQuizAnswer가 담당) ─
  const recordReview = async (wordId: number, correct: boolean, usedHint: boolean): Promise<boolean> => {
    const profileId = profileIdRef.current;
    if (!profileId) return false;
    const existing = wpRows.find(r => r.word_id === wordId);
    // 아직 복습할 때가 안 된 단어를 맞히면 일정을 당겨 늘리지 않는다(10일 뒤 단어를 오늘 맞혀 25일로 뛰는 것 방지). 틀리면 그대로 리셋
    if (correct && existing && existing.status === 'known' && existing.last_grade !== 0 && existing.due_date > toDateStr(new Date())) return true;
    const base = existing ?? { ease: 2.5, interval_d: 0, reps: 0 };
    const grade = gradeFromResult(correct, usedHint);
    const ns = nextSrs(base, grade);
    const due = addDays(new Date(), ns.interval_d);
    const progress = {
      word_id: wordId, ease: ns.ease, interval_d: ns.interval_d, reps: ns.reps,
      due_date: due, status: correct ? 'known' : 'unknown', last_grade: grade,
    } satisfies WpRow;
    const db = dbRef.current;
    try {
      const { error } = await withStudyRequestTimeout(signal => db.from('word_progress').upsert({
        user_id: profileId, ...progress,
      }, { onConflict: 'user_id,word_id' }).abortSignal(signal));
      if (error) { console.error('[recordReview] word_progress 저장 실패:', error); return false; }
      if (profileIdRef.current !== profileId) return false;
      setWpRows(prev => [...prev.filter(r => r.word_id !== wordId), progress]);
      return true;
    } catch (error) {
      console.error('[recordReview] word_progress 저장 실패:', error);
      return false;
    }
  };

  return (
    <AppContext.Provider value={{
      ready,
      hydrated,
      contentStatus, retryContent,
      points,
      knownWords, knownIds, viewedIds, setKnownWords,
      unknownWords,
      xp, leagueStage,
      energy, energyMax: ENERGY_MAX, nextEnergyAt, spendEnergy, claimEnergyAd, earnEnergy,
      refreshWallet, shopOpen, openShop, closeShop,
      missions,
      claimReward, claimingMissionIds,
      claimPromotionReward,
      submitQuizAnswer,
      attendanceDates,
      courses,
      allWords,
      dueQueue,
      nextReviewDate,
      pickRecallWords,
      recordReview,
      myEmoji,
      updateMyEmoji,
      missionRewards,
      periodClaimed,
      dismissMissionReward,
    }}>
      {children}
    </AppContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export function useAppContext() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppContext must be used within AppProvider');
  return ctx;
}
