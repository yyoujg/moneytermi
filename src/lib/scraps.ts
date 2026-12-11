import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './database.types';

type Db = SupabaseClient<Database>;
export type Scrap = Omit<Database['public']['Tables']['user_scraps']['Row'], 'user_id' | 'created_at'> & { word_ids: number[] };
export const SCRAP_GOAL = 30;
export const MAX_IMAGES = 3;

const pad = (n: number) => String(n).padStart(2, '0');

// 달력 한 달 칸: 앞쪽 빈칸(null) + 'YYYY-MM-DD'. 일요일 시작
export const monthGrid = (year: number, month: number): (string | null)[] => {
  const lead = new Date(Date.UTC(year, month, 1)).getUTCDay();
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return [
    ...Array<null>(lead).fill(null),
    ...Array.from({ length: days }, (_, i) => `${year}-${pad(month + 1)}-${pad(i + 1)}`),
  ];
};

const MAX_DATA_URL = 950_000; // 3장 합계 CHECK(3,000,000자) 안에 들게 장당 상한
// 기사 캡처는 세로로 길어 긴 변 기준으로 줄이면 글자가 안 읽힌다. 폭 1080, 높이 3240까지
export const shrinkImage = (src: string): Promise<string> => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => {
    const scale = Math.min(1, 1080 / img.width, 3240 / img.height);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return reject(new Error('canvas'));
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const q of [0.8, 0.65, 0.5, 0.35]) {
      const url = canvas.toDataURL('image/jpeg', q);
      if (url.length <= MAX_DATA_URL || q === 0.35) return resolve(url);
    }
  };
  img.onerror = () => reject(new Error('image'));
  img.src = src;
});

export const fetchScrapDates = async (db: Db, userId: string, from: string, to: string): Promise<string[]> => {
  const { data, error } = await db.from('user_scraps').select('scrap_date')
    .eq('user_id', userId).gte('scrap_date', from).lte('scrap_date', to);
  if (error) throw error;
  return (data ?? []).map(r => r.scrap_date);
};

export const fetchScrapCount = async (db: Db, userId: string): Promise<number> => {
  const { count, error } = await db.from('user_scraps').select('id', { count: 'exact', head: true }).eq('user_id', userId);
  if (error) throw error;
  return count ?? 0;
};

export const fetchDayScrap = async (db: Db, userId: string, date: string): Promise<Scrap | null> => {
  const { data, error } = await db.from('user_scraps')
    .select('id, scrap_date, images, article_text, what, why, so_what')
    .eq('user_id', userId).eq('scrap_date', date).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const words = await db.from('user_scrap_words').select('word_id').eq('scrap_id', data.id);
  if (words.error) throw words.error;
  return { ...data, word_ids: (words.data ?? []).map(w => w.word_id) };
};

export const saveScrap = async (db: Db, args: Database['public']['Functions']['save_user_scrap']['Args']) => {
  const { error } = await db.rpc('save_user_scrap', args);
  if (error) throw error;
};

export const deleteScrap = async (db: Db, userId: string, id: string) => {
  const { error } = await db.from('user_scraps').delete().eq('user_id', userId).eq('id', id);
  if (error) throw error;
};

// 기사 글에 나온 앱 용어. 긴 용어 안에 들어 있는 짧은 용어(기준금리 속 금리)는 뺀다
// ponytail: 용어 수(약 1500) x 본문 길이 includes 스캔. 용어가 수만 개로 늘면 Aho-Corasick으로
export const findWordsInText = <W extends { word: string }>(words: W[], text: string): W[] => {
  const body = text.replace(/\s/g, '').toLowerCase();
  if (!body) return [];
  const hits = words.filter(w => {
    const key = w.word.replace(/\s/g, '').toLowerCase();
    return key.length >= 2 && body.includes(key);
  });
  const keys = hits.map(w => w.word.replace(/\s/g, '').toLowerCase());
  return hits.filter((_, i) => !keys.some((k, j) => j !== i && k.length > keys[i].length && k.includes(keys[i])));
};
