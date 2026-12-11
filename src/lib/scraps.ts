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
    .select('id, scrap_date, images, article_title, article_text, what, why, so_what')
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

// 기사 글에 나온 앱 용어.
// - 낱말 첫머리에서만 잡는다(띄어쓰기, 문장부호 뒤). 발주가 속 주가 같은 오탐을 막는다
// - 괄호 별칭도 본다: 예대금리차(예대마진) -> 예대금리차, 예대마진. 영문 별칭은 3자 이상
// - 더 긴 용어 안에 들어간 짧은 용어(주가지수 속 주가)는 그 자리에서는 빼고, 따로 나오면 잡는다
// ponytail: 용어 수(약 1500) x indexOf 스캔. 용어가 수만 개로 늘면 Aho-Corasick으로
const norm = (s: string) => s.replace(/\s/g, '').toLowerCase();
const wordKeys = (word: string) => {
  const m = word.match(/^(.+?)\s*\((.+)\)$/);
  // 영문 별칭은 3자 이상만(AI 한 단어로 생성형 인공지능(AI)을 잡지 않게)
  const aliases = m ? [m[1], m[2]].filter(k => !/^[a-z&]+$/i.test(k) || k.length >= 3) : [];
  return [word, ...aliases].map(norm).filter(k => k.length >= 2);
};
type Hit = { w: number; start: number; end: number };
// 본문에서 용어가 나온 자리(원문 기준 start, end). 더 긴 용어 안에 들어간 자리는 뺀다
const scanWords = (words: { word: string }[], text: string): Hit[] => {
  const chars: string[] = [];
  const origin: number[] = [];
  const starts = new Set<number>();
  let afterSpace = true;
  let at = 0;
  for (const ch of text.toLowerCase()) {
    if (/\s/.test(ch)) { afterSpace = true; at += ch.length; continue; }
    if (afterSpace || !/[\p{L}\p{N}]/u.test(chars[chars.length - 1])) starts.add(chars.length);
    chars.push(ch);
    origin.push(at);
    at += ch.length;
    afterSpace = false;
  }
  const body = chars.join('');
  if (!body) return [];
  const hits: { w: number; s: number; e: number }[] = [];
  words.forEach((word, w) => {
    for (const key of wordKeys(word.word)) {
      for (let s = body.indexOf(key); s !== -1; s = body.indexOf(key, s + 1)) {
        if (starts.has(s)) hits.push({ w, s, e: s + key.length });
      }
    }
  });
  const inside = (a: typeof hits[number]) => hits.some(b => b.e - b.s > a.e - a.s && b.s <= a.s && a.e <= b.e);
  return hits.filter(h => !inside(h))
    .map(h => ({ w: h.w, start: origin[h.s], end: origin[h.e - 1] + chars[h.e - 1].length }));
};

export const findWordsInText = <W extends { word: string }>(words: W[], text: string): W[] => {
  const kept = new Set(scanWords(words, text).map(h => h.w));
  return words.filter((_, w) => kept.has(w));
};

// 본문을 [일반 글, 용어] 조각으로 나눈다. 같은 자리에 겹치면 앞에서 시작한 것 하나만
export const splitByWords = <W extends { word: string }>(words: W[], text: string): { text: string; word?: W }[] => {
  const hits = scanWords(words, text).sort((a, b) => a.start - b.start || b.end - a.end);
  const parts: { text: string; word?: W }[] = [];
  let at = 0;
  for (const h of hits) {
    if (h.start < at) continue;
    if (h.start > at) parts.push({ text: text.slice(at, h.start) });
    parts.push({ text: text.slice(h.start, h.end), word: words[h.w] });
    at = h.end;
  }
  if (at < text.length) parts.push({ text: text.slice(at) });
  return parts;
};
