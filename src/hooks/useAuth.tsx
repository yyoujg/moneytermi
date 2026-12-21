/* eslint-disable react-refresh/only-export-components */
import { useState, useEffect, useContext, useRef, useCallback, createContext } from 'react';
import { closeView, getAnonymousKey, getSchemeUri } from '@apps-in-toss/web-framework';
import type { AuthState, AuthUser } from '../types';
import { randomNickname } from '../lib/nickname';
import { GROWTH_STAGES, isDefaultNickname } from '../constants';
import { supabase, getGuestClient } from '../lib/supabase';
import { Storage } from '../lib/storage';
import { parseReferrer } from '../lib/landing';

const STORAGE_KEY = 'moneytermi_auth';

// crypto.randomUUID는 secure context(HTTPS/localhost)에서만 동작.
// iOS 샌드박스는 http LAN IP로 로드되어 비보안 컨텍스트라 undefined → 폴백 필요.
const uuid = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
};

type StoredProfile = {
  profileId: string;
  guestToken: string;
  nickname: string;
  isGuest: boolean;
  leagueTier: string;
  tossAnonymousKey?: string;
};

// 토스 익명 키(getAnonymousKey hash) 조회. undefined(구 앱버전) / 'ERROR' / 예외 전부 null 폴백.
// 브라우저(localhost)엔 브리지가 없어 null → 기존 게스트 생성 경로로 흐른다.
const fetchTossKey = async (): Promise<string | null> => {
  if (!(window as Window & { ReactNativeWebView?: unknown }).ReactNativeWebView) return null;
  try {
    const r = await getAnonymousKey();
    if (!r || typeof r === 'string') return null;
    return r.type === 'HASH' && r.hash ? r.hash : null;
  } catch {
    return null;
  }
};

export const loadStoredProfile = async (): Promise<StoredProfile | null> => {
  try {
    const s = await Storage.getItem(STORAGE_KEY);
    if (!s) return null;
    const p = JSON.parse(s);
    // 구버전 포맷 호환
    if (p.user) {
      return {
        profileId: p.user.id,
        guestToken: p._guestToken ?? uuid(),
        nickname: p.user.nickname,
        isGuest: p.user.isGuest,
        leagueTier: p.user.leagueTier ?? 'bronze',
      };
    }
    return p as StoredProfile;
  } catch {
    return null;
  }
};

type AuthContextValue = {
  user: AuthUser | null;
  isGuest: boolean;
  isAuthenticated: boolean;
  guestToken: string | null;
  profileId: string | null;
  updateNickname: (newNickname: string) => Promise<{ error: string | null }>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [authState, setAuthState] = useState<AuthState>({
    user: null, accessToken: null, refreshToken: null, isAuthenticated: false,
  });
  const [guestToken, setGuestToken] = useState<string | null>(null);
  const [profileId, setProfileId] = useState<string | null>(null);
  const activeProfileIdRef = useRef<string | null>(null);
  const nicknameVersionRef = useRef(0);

  // 캐시를 즉시 복원한 후, 인증된 본인의 서버 값으로 이름만 보정한다.
  // 이전 캐시 저장이 실패했어도 다음 부팅에 오래된 이름이 남지 않도록 한다.
  const refreshStoredNickname = useCallback(async (sp: StoredProfile) => {
    if (!sp.profileId || !sp.guestToken) return;
    const version = nicknameVersionRef.current;
    try {
      const { data: profile, error } = await getGuestClient(sp.guestToken)
        .from('profiles')
        .select('nickname')
        .eq('id', sp.profileId)
        .single();
      if (error || typeof profile?.nickname !== 'string' || !profile.nickname) return;
      // 늦은 부팅 응답이 다른 프로필이나 수동 변경 성공 후 이름을 덮지 않게 한다.
      if (activeProfileIdRef.current !== sp.profileId || nicknameVersionRef.current !== version) return;
      setAuthState(prev => {
        if (prev.user?.id !== sp.profileId) return prev;
        return { ...prev, user: { ...prev.user, nickname: profile.nickname } };
      });
    } catch {
      // 오프라인·권한·통신 오류면 즉시 복원한 캐시를 그대로 사용한다.
    }
  }, []);

  const initAuth = useCallback(async () => {
    const restoreStored = (sp: StoredProfile) => {
      activeProfileIdRef.current = sp.profileId;
      setProfileId(sp.profileId);
      setGuestToken(sp.guestToken);
      setAuthState({
        user: { id: sp.profileId, nickname: sp.nickname, isGuest: sp.isGuest, leagueTier: sp.leagueTier },
        accessToken: null, refreshToken: null, isAuthenticated: true,
      });
    };

    const stored = await loadStoredProfile();

    // 토스 익명 키 조회 (로컬 브리지, 네트워크 없음)
    const tossKey = await fetchTossKey();

    // 저장된 프로필이 이미 이 토스 키로 확정돼 있으면 RPC 없이 즉시 복원 (부팅 성능 유지)
    if (stored?.tossAnonymousKey && stored.tossAnonymousKey === tossKey) {
      restoreStored(stored);
      void refreshStoredNickname(stored);
      return;
    }

    // 토스 키가 있으면 서버에서 프로필 조회(기존)/승격/생성. 재설치·기기변경해도 같은 프로필로 복구.
    if (tossKey) {
      try {
        let schemeUri = '';
        try { schemeUri = getSchemeUri(); } catch { schemeUri = ''; }
        const { data, error } = await supabase.rpc('resolve_profile_by_toss_key', {
          p_toss_key: tossKey,
          p_guest_token: stored?.guestToken ?? null,
          p_referrer: parseReferrer(schemeUri),
        });
        const row = data?.[0];
        if (!error && row) {
          const toStore: StoredProfile = {
            profileId: row.out_id,
            guestToken: row.out_guest_token,
            nickname: row.out_nickname,
            isGuest: row.out_is_guest,
            leagueTier: row.out_league_tier,
            tossAnonymousKey: tossKey,
          };
          try {
            await Storage.setItem(STORAGE_KEY, JSON.stringify(toStore));
          } catch (err) {
            console.warn('토스 키 프로필 저장 실패:', err);
          }
          restoreStored(toStore);
          return;
        }
        console.warn('resolve_profile_by_toss_key 실패, 게스트 경로로 폴백:', error);
      } catch (err) {
        console.warn('resolve_profile_by_toss_key 예외, 게스트 경로로 폴백:', err);
      }
    }

    // 토스 키 없음(브라우저/구버전) 또는 RPC 실패 → 기존 게스트 로직
    // 1. 저장된 프로필 있으면 복원
    if (stored) {
      restoreStored(stored);
      void refreshStoredNickname(stored);
      return;
    }

    // 2. 첫 방문: Supabase에 게스트 프로필 생성
    try {
      const newGuestToken = uuid();
      const guestClient = getGuestClient(newGuestToken);
      const { error: insertError } = await guestClient
        .from('profiles')
        .insert({ guest_token: newGuestToken });
      if (insertError) throw insertError;

      const { data: profile, error } = await guestClient
        .from('profiles')
        .select('id, nickname, league_tier')
        .single();

      if (!error && profile) {
        const toStore: StoredProfile = {
          profileId: profile.id,
          guestToken: newGuestToken,
          nickname: profile.nickname,
          isGuest: true,
          leagueTier: profile.league_tier,
        };
        await Storage.setItem(STORAGE_KEY, JSON.stringify(toStore));
        activeProfileIdRef.current = profile.id;
        setProfileId(profile.id);
        setGuestToken(newGuestToken);
        setAuthState({
          user: { id: profile.id, nickname: profile.nickname, isGuest: true, leagueTier: profile.league_tier },
          accessToken: null, refreshToken: null, isAuthenticated: true,
        });
        return;
      }
      if (error) console.error('[Auth] 게스트 프로필 생성 실패:', error);
    } catch (err) {
      console.warn('Supabase 게스트 생성 실패, 오프라인 모드로 전환:', err);
    }

    // 3. 오프라인 폴백
    const id = uuid();
    const offlineNickname = randomNickname();
    const token = uuid();
    const toStore: StoredProfile = {
      profileId: id, guestToken: token,
      nickname: offlineNickname, isGuest: true, leagueTier: 'bronze',
    };
    try {
      await Storage.setItem(STORAGE_KEY, JSON.stringify(toStore));
    } catch (err) {
      console.warn('오프라인 프로필 저장 실패:', err);
    }
    activeProfileIdRef.current = id;
    setProfileId(id);
    setGuestToken(token);
    setAuthState({
      user: { id, nickname: offlineNickname, isGuest: true, leagueTier: 'bronze' },
      accessToken: null, refreshToken: null, isAuthenticated: true,
    });
  }, [refreshStoredNickname]);

  useEffect(() => { void initAuth(); }, [initAuth]);

  const updateNickname = async (newNickname: string): Promise<{ error: string | null }> => {
    const trimmed = newNickname.trim();
    if (!trimmed) return { error: '리그에서 사용할 닉네임을 입력해 주세요.' };
    if (trimmed.length > 10) return { error: '닉네임은 10자 이내로 입력해 주세요.' };
    if (trimmed === authState.user?.nickname) return { error: '현재 사용 중인 닉네임이에요.' };
    if (isDefaultNickname(trimmed)) return { error: '다른 닉네임을 선택해 주세요.' };
    // 티어 이름과 같으면 '회장님 · 개미'처럼 닉네임과 등급이 뒤섞여 읽힌다. '개미'·'짠돌이'처럼 일상어가 많아 포함이 아니라 같을 때만 막는다
    if (GROWTH_STAGES.some(stage => trimmed === stage.name)) return { error: '등급 이름은 닉네임으로 사용할 수 없어요.' };

    // 서버 프로필이 없으면 로컬 상태만 바꿔 성공으로 처리하지 않는다.
    if (!profileId || !authState.user) return { error: '닉네임을 변경하지 못했어요. 다시 시도해 주세요.' };

    const { data: taken } = await supabase.rpc('is_nickname_taken', {
      p_nickname: trimmed, p_exclude_id: profileId,
    });

    if (taken) return { error: '이미 사용 중인 닉네임이에요. 다른 이름을 입력해 주세요.' };

    // profiles_update 정책은 x-guest-token 헤더로 본인 행을 찾는다. 기본 클라이언트면 0행 갱신인데
    // PostgREST는 이를 에러로 주지 않아 서버는 그대로고 내 기기만 바뀐다(다른 사람 리그에 옛 닉네임).
    const db = guestToken ? getGuestClient(guestToken) : supabase;
    const { data: updated, error: updateError } = await db
      .from('profiles')
      .update({ nickname: trimmed })
      .eq('id', profileId)
      .select('id');

    if (updateError || !updated?.length) return { error: '닉네임을 변경하지 못했어요. 다시 시도해 주세요.' };
    if (activeProfileIdRef.current !== profileId) return { error: '프로필이 변경됐어요. 현재 프로필에서 다시 시도해 주세요.' };

    // 서버에서 실제 행 갱신이 확인됐으므로 필수 닉네임 게이트도 즉시 해제한다.
    // 기기 캐시는 보조 저장소다. 캐시 오류를 서버 변경 실패로 반환하거나 서버 쓰기를 재시도하지 않는다.
    nicknameVersionRef.current += 1;
    setAuthState(prev => {
      if (prev.user?.id !== profileId) return prev;
      return { ...prev, user: { ...prev.user, nickname: trimmed } };
    });

    try {
      const stored = await loadStoredProfile();
      if (stored?.profileId === profileId) {
        await Storage.setItem(STORAGE_KEY, JSON.stringify({ ...stored, nickname: trimmed }));
      }
    } catch (err) {
      console.warn('닉네임 서버 변경 완료, 기기 캐시 저장 실패:', err);
    }

    return { error: null };
  };

  const logout = async () => {
    await Storage.removeItem(STORAGE_KEY);
    await supabase.auth.signOut();
    closeView();
  };

  return (
    <AuthContext.Provider value={{
      user: authState.user,
      isGuest: authState.user?.isGuest ?? true,
      isAuthenticated: authState.isAuthenticated,
      guestToken,
      profileId,
      updateNickname,
      logout,
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextValue => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
