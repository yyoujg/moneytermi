// 사용자 프로필 수달 6종 + 배경색. 선택값은 서버 profiles.emoji에 'otter:<그림>' 또는 'otter:<그림>:<배경>'으로 저장한다
export const PROFILE_AVATARS = [
  { id: 'happy', label: '방긋' },
  { id: 'confident', label: '자신만만' },
  { id: 'surprised', label: '깜짝' },
  { id: 'thinking', label: '고민' },
  { id: 'reading', label: '독서' },
  { id: 'star', label: '별' },
] as const;

// 배경색은 기존 토큰만 쓴다(첫 번째가 기본)
export const PROFILE_BGS = [
  { id: 'sage', label: '세이지', color: 'var(--color-accent-soft)' },
  { id: 'sky', label: '하늘', color: 'var(--league-bg-2)' },
  { id: 'mint', label: '민트', color: 'var(--league-bg-3)' },
  { id: 'pink', label: '분홍', color: 'var(--league-bg-4)' },
  { id: 'lavender', label: '라벤더', color: 'var(--league-bg-5)' },
  { id: 'cream', label: '크림', color: 'var(--league-bg-8)' },
] as const;

// 예전 캐릭터 값과 뺀 그림(기본, 졸림)을 남은 수달로 보여 준다. 🍊는 서버 기본값이라 고르지 않은 사용자도 방긋이다
const LEGACY_AVATARS: Record<string, string> = { '🍊': 'happy', '🐼': 'happy', '🥰': 'confident', '🦉': 'surprised', 'otter:basic': 'happy', 'otter:sleepy': 'happy' };

export const avatarValue = (id: string, bg?: string | null) => (bg && bg !== PROFILE_BGS[0].id ? `otter:${id}:${bg}` : `otter:${id}`);
export const avatarId = (value?: string | null) => {
  const base = value?.split(':').slice(0, 2).join(':') ?? '';
  const id = LEGACY_AVATARS[base] ?? (base.startsWith('otter:') ? base.slice(6) : null);
  return PROFILE_AVATARS.some(a => a.id === id) ? id : null;
};
export const avatarBg = (value?: string | null) => {
  const bg = value?.startsWith('otter:') ? value.split(':')[2] : undefined;
  return PROFILE_BGS.find(b => b.id === bg) ?? PROFILE_BGS[0];
};
