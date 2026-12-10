import React, { createContext, useContext, useState, useEffect, useRef, useMemo, useCallback } from 'react';
import type { Word, Course, Missions } from '../types';
import { supabase, getGuestClient } from '../lib/supabase';
import { loadStoredProfile } from '../hooks/useAuth';
import { useDebouncedEffect } from '../hooks/useDebouncedEffect';
import { Storage } from '../lib/storage';
import { claimPromotion } from '../lib/promotion';
import { logClick } from '../lib/analytics';
import { missionSlot, msUntilNextSlot, toDateStr } from '../lib/date';
import { nextSrs, gradeFromResult, addDays } from '../lib/srs';
import { DAILY_REVIEW_CAP, ENERGY_AD_REWARD, ENERGY_MAX, ENERGY_REFILL_COST, MISSION_XP } from '../constants';
import type { PointReward } from '../components/PointCelebration';
import { feedbackClaim } from '../lib/feedback';
import { addEnergyState, fillEnergyState, nextEnergyAt as calcNextEnergyAt, normalizeEnergy, spendEnergyState, spendEnergyOnce, type EnergyState } from '../lib/energy';
import { runEnergyRefill, type EnergyRefillResult } from '../lib/energyRefill';
import { nextReviewDateFromRows, selectDueReviewWords, selectRecallWords, type ReviewProgressRow } from '../lib/review';
import { buildCourseContent } from '../lib/courseContent';
import { monthStart, periodMissions, weekStart } from '../lib/periodMissions';
import { createQuizRequestId, parseQuizAnswerResult, withStudyRequestTimeout, type QuizAnswerResult } from '../lib/quizSubmission';

type WpRow = ReviewProgressRow & { ease: number; interval_d: number; reps: number; due_date: string };
type ShopReason = 'lesson' | 'energy';

type AppContextValue = {
  ready: boolean;
  hydrated: boolean;
  contentStatus: 'loading' | 'ready' | 'error';
  retryContent: () => void;
  points: number;
  setPoints: React.Dispatch<React.SetStateAction<number>>;
  xp: number;
  leagueStage: number | null;   // null = 서버 등급을 아직 못 읽음(화면은 1단계로 보여 준다)
  boostUntil: number | null;
  buyBoost: () => Promise<'ok' | 'active' | 'points' | 'pending' | 'fail'>;
  energy: number;
  energyMax: number;
  nextEnergyAt: number | null;
  spendEnergy: (amount: number, reason: string, accessKey?: string) => Promise<boolean>;
  claimEnergyAd: (amount?: number) => Promise<number | null>;
  earnEnergy: (amount: number, reason: string) => void;
  buyEnergyRefill: () => Promise<EnergyRefillResult | 'full'>;
  spendPoints: (amount: number, reason: string) => Promise<boolean>;
  claimFirstLesson: (courseId: string) => Promise<'free' | 'ineligible' | 'error'>;
  refreshWallet: () => Promise<void>;
  shopReason: ShopReason | null;
  shopOpen: boolean;
  openShop: (reason?: ShopReason) => void;
  closeShop: () => void;
  knownWords: Word[];
  knownIds: Set<number>;
  viewedIds: Set<number>;
  setKnownWords: React.Dispatch<React.SetStateAction<Word[]>>;
  unknownWords: Word[];
  setUnknownWords: React.Dispatch<React.SetStateAction<Word[]>>;
  missions: Missions;
  setMissions: React.Dispatch<React.SetStateAction<Missions>>;
  claimReward: (missionId: keyof Missions) => Promise<{ xpGained: number } | 'pending' | null>;
  claimingMissionIds: Set<string>;
  claimAdReward: (amount: number, unit: string) => Promise<number | null>;
  claimPromotionReward: (amount: number) => Promise<number | null>;
  submitQuizAnswer: (
    wordId: number, answer: string, mode: 'mc' | 'typed',
    usedHint: boolean, sessionStart: boolean, requestId?: string,
  ) => Promise<QuizAnswerResult | null>;
  toggleKnown: (word: Word) => void;
  attendanceDates: string[];
  checkIn: () => Promise<void>;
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

// mission_defs 테이블을 아직 적용하지 않은 환경용 폴백. 서버에서 정의를 받으면 대체된다.
const DEFAULT_MISSIONS: Missions = {
  m1: { id: 'm1', title: '앱 출석하기',         reward: 10, current: 0, target: 1, isRewarded: false, sortOrder: 10 },
  m3: { id: 'm3', title: '퀴즈 정답 3회 맞히기', reward: 30, current: 0, target: 3, isRewarded: false, sortOrder: 30 },
};
const ENERGY_KEY = 'moneytermi_energy_v1';
const energyKeyFor = (profileId: string | null) => `${ENERGY_KEY}:${profileId ?? 'anonymous'}`;

export const AppProvider = ({ children }: { children: React.ReactNode }) => {
  const [points, setPoints]               = useState(0);
  const [xp, setXp]                       = useState(0);
  const [leagueStage, setLeagueStage]     = useState<number | null>(null);
  const [boostUntil, setBoostUntil]       = useState<number | null>(null);
  const [energyState, setEnergyState]     = useState<EnergyState>(() => ({ current: ENERGY_MAX, updatedAt: Date.now() }));
  const energyStateRef                    = useRef(energyState);
  const energyKeyRef                      = useRef(energyKeyFor(null));
  const [shopOpen, setShopOpen]           = useState(false);
  const [shopReason, setShopReason]       = useState<ShopReason | null>(null);
  const [knownWords, setKnownWords]       = useState<Word[]>([]);
  const [unknownWords, setUnknownWords]   = useState<Word[]>([]);
  const [missions, setMissions]           = useState<Missions>(DEFAULT_MISSIONS);
  const [attendanceDates, setAttendanceDates] = useState<string[]>([]);
  const [courses, setCourses]             = useState<Course[]>([]);
  const [allWords, setAllWords]           = useState<Word[]>([]);
  const [wpRows, setWpRows]               = useState<WpRow[]>([]);
  const [myEmoji, setMyEmoji]             = useState<string>('🍊');
  const [ready, setReady]                 = useState(false);
  const [hydrated, setHydrated]           = useState(false);
  const [contentStatus, setContentStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [contentRetryKey, setContentRetryKey] = useState(0);
  const pendingKnownIds   = useRef<Set<number> | null>(null);
  const pendingUnknownIds = useRef<Set<number> | null>(null);

  const knownIds = useMemo(() => new Set(knownWords.map(w => w.id)), [knownWords]);
  const viewedIds = useMemo(() => new Set([...knownWords, ...unknownWords].map(w => w.id).concat(wpRows.map(row => row.word_id))), [knownWords, unknownWords, wpRows]);
  const normalizedEnergy = useMemo(() => normalizeEnergy(energyState), [energyState]);
  const energy = normalizedEnergy.current;
  const nextEnergyAt = calcNextEnergyAt(energyState);
  const saveEnergy = useCallback(async (state: EnergyState, key = energyKeyRef.current) => {
    try {
      await Storage.setItem(key, JSON.stringify(state));
      return true;
    } catch {
      return false;
    }
  }, []);
  const persistEnergy = useCallback(async (state: EnergyState) => {
    for (let i = 0; i < 3; i++) {
      if (await saveEnergy(state)) return true;
    }
    return false;
  }, [saveEnergy]);
  const loadEnergyForProfile = useCallback(async (profileId: string) => {
    const key = energyKeyFor(profileId);
    energyKeyRef.current = key;
    let raw = await Storage.getItem(key).catch(() => null);
    let usedLegacyKey = false;
    if (!raw) {
      raw = await Storage.getItem(ENERGY_KEY).catch(() => null);
      usedLegacyKey = raw !== null;
    }
    let next: EnergyState = { current: ENERGY_MAX, updatedAt: Date.now() };
    if (raw) {
      try {
        next = normalizeEnergy(JSON.parse(raw) as EnergyState);
      } catch {
        await Storage.removeItem(key).catch(() => {});
      }
    }
    energyStateRef.current = next;
    setEnergyState(next);
    void saveEnergy(next, key);
    if (usedLegacyKey) void Storage.removeItem(ENERGY_KEY).catch(() => {});
  }, [saveEnergy]);

  useEffect(() => {
    energyStateRef.current = energyState;
  }, [energyState]);

  // ── Storage는 초기 로드 시 한 번만 읽고 ref에 캐싱 ────────────
  const profileIdRef    = useRef<string | null>(null);
  const dbRef           = useRef<typeof supabase>(supabase);
  const lastMissionDate = useRef<string>(toDateStr(new Date()));
  const autoCheckedRef  = useRef(false);
  const missionBaseRef  = useRef<Missions>(DEFAULT_MISSIONS);
  // 진행도 행이 정의보다 먼저 도착하면 모르는 미션 id가 버려진다. 정의가 오면 다시 합치도록 보관.
  const missionRowsRef  = useRef<{ mission_id: string; current: number; is_rewarded: boolean }[]>([]);
  const claimingRef     = useRef<Set<string>>(new Set());
  const [claimingMissionIds, setClaimingMissionIds] = useState<Set<string>>(new Set());
  const boostingRef     = useRef(false);
  const energyRefillingRef = useRef(false);

  const persistFilledEnergy = useCallback(async () => {
    const next = fillEnergyState(energyStateRef.current);
    energyStateRef.current = next;
    setEnergyState(next);
    return persistEnergy(next);
  }, [persistEnergy]);

  const recoverEnergyRefill = useCallback(async (profileId: string, pendingOnly = false) => runEnergyRefill({
    profileId,
    pendingOnly,
    storage: Storage,
    rpc: async idempotencyKey => {
      const { data, error } = await dbRef.current.rpc('buy_energy_refill_once', { p_idempotency_key: idempotencyKey });
      return { data: data ?? null, error };
    },
    persistFilledEnergy,
    applyPoints: setPoints,
  }), [persistFilledEnergy]);

  useEffect(() => {
    const t = setInterval(() => {
      setEnergyState(prev => {
        const next = normalizeEnergy(prev);
        const changed = next.current !== prev.current || (next.current < ENERGY_MAX && next.updatedAt !== prev.updatedAt);
        if (changed) void persistEnergy(next);
        if (changed) energyStateRef.current = next;
        return changed ? next : prev;
      });
    }, 30_000);
    return () => clearInterval(t);
  }, [persistEnergy]);

  // ── 콘텐츠 로드 (courses + words) ─────────────────────────────
  useEffect(() => {
    const loadContent = async () => {
      try {
      // 콘텐츠는 빌드 때 scripts/sync-content.mjs가 받아 둔 JSON을 쓴다(Supabase egress 절감).
      // 1.6MB라 첫 번들에서 빼서 따로 받는다(첫 화면 JS 파싱 시간 절감). 미션 정의 요청은 기다리지 않고 같이 보낸다
      const contentLoaded = import('../content/content.json').then(({ default: content }) => {
        const built = buildCourseContent(content.words, content.courseWords, content.courses);
        setCourses(built.courses);
        setAllWords(built.allWords);
        setContentStatus('ready');
      }).catch(e => {
        // 여기서 바로 잡지 않으면 미션 정의를 기다리는 동안 unhandledrejection으로 잡혀 index.html 오류 화면이 뜬다
        console.error('[AppContext] 콘텐츠 로드 실패:', e);
        setContentStatus('error');
      });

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
      await contentLoaded;
      } catch (e) {
        console.error('[AppContext] 콘텐츠 로드 실패:', e);
        setContentStatus('error');
      }
    };
    loadContent();
  }, [contentRetryKey]);

  // ── 미션 진행도 다시 읽기 ─────────────────────────────────────
  // m2/m4/m5는 서버 트리거·RPC가 올리므로 클라가 스스로 알 수 없다. 시작·슬롯 리셋·단어 저장 뒤·퀴즈 끝에 부른다.
  const refreshMissions = async () => {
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
  };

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
      await recoverEnergyRefill(profileId, true);

      try {
      // 1. points — DB값과 로컬값 중 큰 값 유지 (로딩 중 적립 포인트 보존)
      const { data: profile, error: profileErr } = await db
        .from('profiles')
        .select('points, xp, boost_until')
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
        setBoostUntil(profile.boost_until ? new Date(profile.boost_until).getTime() : null);
      } else if (profileErr) {
        // migration_xp 적용 전에는 xp/boost_until 컬럼이 없어 위 조회가 통째로 실패한다.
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
  }, [loadEnergyForProfile, recoverEnergyRefill]);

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
  }, [ready, attendanceDates]);

  // ── 8시간마다 미션 초기화 (KST 0/8/16시) ──────────────────────
  useEffect(() => {
    if (!ready) return;

    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const scheduleReset = () => {
      timer = setTimeout(() => {
        if (stopped) return;
        lastMissionDate.current = slotKey = `${toDateStr(new Date())}#${missionSlot()}`;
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
      lastMissionDate.current = key;
      setMissions(missionBaseRef.current);
      void checkInRef.current();
      if (timer !== undefined) clearTimeout(timer);
      scheduleReset();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => { stopped = true; if (timer !== undefined) clearTimeout(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, [ready]);

  // ── toggleKnown ───────────────────────────────────────────────
  const toggleKnown = (word: Word) => {
    const isKnown = knownWords.some(w => w.id === word.id);
    if (isKnown) {
      setKnownWords(prev => prev.filter(w => w.id !== word.id));
      setUnknownWords(prev => prev.some(w => w.id === word.id) ? prev : [...prev, word]);
    } else {
      if (knownWords.length === 0) {
        logClick('activation_first_card');
        claimPromotion().then(amount => { if (amount) claimPromotionReward(amount); });
      }
      setKnownWords(prev => prev.some(w => w.id === word.id) ? prev : [...prev, word]);
      setUnknownWords(prev => prev.filter(w => w.id !== word.id));
    }
  };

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
  }, [ready]);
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
  }, [ready, periodClaimed, attendanceDates, xp]);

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

  // ── claimAdReward — 리워드 광고(loadFullScreenAd/showFullScreenAd), 서버가 상한 적용 후 적립 ──
  const claimAdReward = async (amount: number, unit: string) => {
    const { data, error } = await dbRef.current.rpc('claim_ad_reward', {
      p_reward_amount: amount, p_reward_unit: unit,
    });
    if (error || !data) { console.error('[claimAdReward] 실패:', error); return null; }
    setPoints(data.points);
    logClick('ad_reward_claim', { amount: data.credited });
    return data.credited as number;
  };

  // ── earnEnergy — 연속 정답 같은 학습 보상으로 이 기기 에너지를 채운다(최대치까지) ──
  const earnEnergy = (amount: number, reason: string) => {
    const normalized = normalizeEnergy(energyStateRef.current);
    const next = addEnergyState(normalized, amount);
    if (next.current <= normalized.current) return;
    energyStateRef.current = next;
    setEnergyState(next);
    void persistEnergy(next);
    logClick('energy_earn', { reason, amount: next.current - normalized.current, energy: next.current });
  };

  // ── claimEnergyAd — 광고 보상으로 이 기기 에너지를 충전한다 ──
  const claimEnergyAd = async (amount = ENERGY_AD_REWARD) => {
    const normalized = normalizeEnergy(energyStateRef.current);
    const next = addEnergyState(normalized, amount);
    const credited = Math.max(0, next.current - normalized.current);
    energyStateRef.current = credited > 0 ? next : normalized;
    setEnergyState(energyStateRef.current);
    if (credited > 0) void persistEnergy(next);
    if (credited > 0) logClick('energy_ad_claim', { amount: credited });
    return credited > 0 ? credited : null;
  };

  // ── buyEnergyRefill — 서버가 고정 600P를 한 번만 차감하고 이 기기 에너지를 완충한다 ──
  const buyEnergyRefill = async (): Promise<EnergyRefillResult | 'full'> => {
    if (energyRefillingRef.current) return 'fail';
    if (normalizeEnergy(energyStateRef.current).current >= ENERGY_MAX) return 'full';
    if (points < ENERGY_REFILL_COST) return 'points';
    const profileId = profileIdRef.current;
    if (!profileId) return 'fail';

    energyRefillingRef.current = true;
    try {
      const result = await recoverEnergyRefill(profileId);
      if (result === 'ok' || result === 'pending') logClick('energy_refill_buy', { result });
      return result;
    } finally {
      energyRefillingRef.current = false;
    }
  };

  // ── spendEnergy — 학습/퀴즈/복습 시작 1회당 에너지를 쓴다 ───────
  const spendEnergy = async (amount: number, reason: string, accessKey?: string) => {
    const prev = energyStateRef.current;
    if (accessKey && prev.startedNodeKeys?.includes(accessKey)) return true;
    const next = accessKey ? spendEnergyOnce(prev, amount, accessKey) : spendEnergyState(prev, amount);
    if (!next) {
      const normalized = normalizeEnergy(prev);
      energyStateRef.current = normalized;
      setEnergyState(normalized);
      if (normalized.current !== prev.current || normalized.updatedAt !== prev.updatedAt) void persistEnergy(normalized);
      return false;
    }
    energyStateRef.current = next;
    setEnergyState(next);
    void persistEnergy(next);
    logClick('energy_spend', { reason, amount, energy: next.current });
    return true;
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

  // ── 상점 — 부스트 구매 (서버가 차감·검증) ──────────────────────
  const buyBoost = async (): Promise<'ok' | 'active' | 'points' | 'pending' | 'fail'> => {
    if (boostingRef.current) return 'pending';
    boostingRef.current = true;
    try {
      const { data, error } = await dbRef.current.rpc('buy_boost');
      if (error || !data) {
        console.error('[buyBoost] 실패:', error);
        if (error?.message?.includes('boost already active')) return 'active';
        if (error?.message?.includes('insufficient points')) return 'points';
        return 'fail';
      }
      const until = typeof data.boost_until === 'string' ? Date.parse(data.boost_until) : NaN;
      if (!Number.isSafeInteger(data.points) || data.points < 0 || !Number.isFinite(until)) return 'fail';
      setPoints(data.points);
      setBoostUntil(until);
      logClick('boost_buy');
      return 'ok';
    } catch (error) {
      console.error('[buyBoost] 저장 확인 실패:', error);
      return 'fail';
    } finally { boostingRef.current = false; }
  };

  // ── 포인트 소모 (레슨 시작) — 서버가 잔고를 검증한다 ─────────────
  const spendPoints = async (amount: number, reason: string): Promise<boolean> => {
    if (!profileIdRef.current) { setPoints(p => p - amount); return true; }   // 오프라인 폴백: 로컬만
    const { data, error } = await dbRef.current.rpc('spend_points', { p_amount: amount, p_reason: reason });
    if (error || !data) { console.error('[spendPoints] 실패:', error); return false; }
    setPoints(data.points);
    logClick('points_spend', { reason, amount });
    return true;
  };

  const claimFirstLesson = async (courseId: string): Promise<'free' | 'ineligible' | 'error'> => {
    if (!profileIdRef.current) return 'error';
    const { data, error } = await dbRef.current.rpc('claim_first_lesson', { p_course_id: courseId });
    if (error) { console.error('[claimFirstLesson] 실패:', error); return 'error'; }
    if (data) logClick('first_lesson_free_start', { course_id: courseId });
    return data === true ? 'free' : 'ineligible';
  };

  // 서버에서만 생기는 변화(새 단어 XP, 50XP 보너스, 출석 XP, 미션 진행도)를 한 번에 다시 읽는다.
  const refreshWallet = async () => {
    const profileId = profileIdRef.current;
    if (!profileId) return;
    const { data } = await dbRef.current.from('profiles').select('points, xp, boost_until').eq('id', profileId).single();
    if (data) {
      setPoints(data.points);
      setXp(data.xp ?? 0);
      setBoostUntil(data.boost_until ? new Date(data.boost_until).getTime() : null);
    }
    await refreshMissions();
  };

  const openShop = (reason?: ShopReason) => { setShopReason(reason ?? null); setShopOpen(true); };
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
      contentStatus, retryContent: () => { setContentStatus('loading'); setContentRetryKey(key => key + 1); },
      points, setPoints,
      knownWords, knownIds, viewedIds, setKnownWords,
      unknownWords, setUnknownWords,
      xp, leagueStage, boostUntil, buyBoost,
      energy, energyMax: ENERGY_MAX, nextEnergyAt, spendEnergy, claimEnergyAd, earnEnergy, buyEnergyRefill,
      spendPoints, claimFirstLesson, refreshWallet, shopReason, shopOpen, openShop, closeShop,
      missions, setMissions,
      claimReward, claimingMissionIds,
      claimAdReward,
      claimPromotionReward,
      submitQuizAnswer,
      toggleKnown,
      checkIn,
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
      dismissMissionReward: () => setMissionRewards(q => q.slice(1)),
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
