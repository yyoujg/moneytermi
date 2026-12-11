import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './database.types';

type Db = SupabaseClient<Database>;
type Row = Database['public']['Tables']['news_scraps']['Row'];
export type Scrap = Omit<Row, 'user_id' | 'image_data'>;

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

const MAX_DATA_URL = 950_000; // apply.sql CHECK(1,000,000자)보다 작게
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

export const fetchMonthScraps = async (db: Db, userId: string, from: string, to: string): Promise<Scrap[]> => {
  const { data, error } = await db.from('news_scraps')
    .select('id, scrap_date, what, why, so_what, word_ids, created_at')
    .eq('user_id', userId).gte('scrap_date', from).lte('scrap_date', to)
    .order('created_at');
  if (error) throw error;
  return data ?? [];
};

export const fetchDayImages = async (db: Db, userId: string, date: string): Promise<Record<string, string>> => {
  const { data, error } = await db.from('news_scraps').select('id, image_data').eq('user_id', userId).eq('scrap_date', date);
  if (error) throw error;
  return Object.fromEntries((data ?? []).map(r => [r.id, r.image_data]));
};

export const insertScrap = async (db: Db, row: Database['public']['Tables']['news_scraps']['Insert']) => {
  const { error } = await db.from('news_scraps').insert(row);
  if (error) throw error;
};
