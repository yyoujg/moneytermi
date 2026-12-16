import type { Database } from './database.types';

export type WordRow = Database['public']['Tables']['words']['Row'];
export type WordInsert = Database['public']['Tables']['words']['Insert'];
export type WordUpdate = Database['public']['Tables']['words']['Update'];
export type CourseRow = Database['public']['Tables']['courses']['Row'];
export type CourseInsert = Database['public']['Tables']['courses']['Insert'];
export type CourseUpdate = Database['public']['Tables']['courses']['Update'];
export type CourseWordRow = Database['public']['Tables']['course_words']['Row'];

export const DEFAULT_ADMIN_EMAIL = 'andn1026@gmail.com';

export function parseAdminEmails(raw: string | null | undefined): string[] {
  const values = (raw ?? '')
    .split(/[,\s;]+/)
    .map(email => email.trim().toLowerCase())
    .filter(Boolean);
  return [...new Set(values.length > 0 ? values : [DEFAULT_ADMIN_EMAIL])];
}

export const ADMIN_EMAILS = parseAdminEmails(import.meta.env.VITE_ADMIN_EMAILS);

export function isAdminEmail(email: string | null | undefined, allowed: string[] = ADMIN_EMAILS): boolean {
  if (!email) return false;
  return allowed.includes(email.trim().toLowerCase());
}

export const OTP_CODE_LENGTH = 6;

// 6자리 인증번호만 로그인에 쓴다. 공백이나 문자가 섞이면 null.
export function normalizeOtpToken(value: string): string | null {
  const token = value.replace(/\s+/g, '');
  return new RegExp(`^\\d{${OTP_CODE_LENGTH}}$`).test(token) ? token : null;
}

// PostgREST or() 필터 문법에 들어가는 문자를 제거한다.
export function sanitizeSearchInput(value: string): string {
  return value
    .replace(/[%(),"'\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

export function splitListInput(value: string): string[] {
  const seen = new Set<string>();
  const items: string[] = [];
  for (const part of value.split(/[\n,]+/)) {
    const item = part.trim();
    if (!item || seen.has(item)) continue;
    seen.add(item);
    items.push(item);
  }
  return items;
}

export function formatListInput(items: string[] | null | undefined): string {
  return (items ?? []).join(', ');
}

export function formatVisualsForEdit(visuals: unknown): string {
  if (visuals === null || visuals === undefined) return '';
  return JSON.stringify(visuals, null, 2);
}

type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string };

export function parseVisualsInput(text: string): ParseResult<WordRow['visuals']> {
  if (!text.trim()) return { ok: true, value: null };
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    return {
      ok: false,
      error: `visuals JSON을 해석하지 못했어요: ${error instanceof Error ? error.message : '형식 오류'}`,
    };
  }
  if (!Array.isArray(parsed)) {
    return { ok: false, error: 'visuals는 JSON 배열이어야 해요. 예: [] 또는 [{ "type": "text", ... }]' };
  }
  if (parsed.some(item => !item || typeof item !== 'object' || Array.isArray(item))) {
    return { ok: false, error: 'visuals 배열의 각 항목은 JSON 객체여야 해요.' };
  }
  return { ok: true, value: parsed as WordRow['visuals'] };
}

export type WordFormState = {
  id: string;
  word: string;
  meaning: string;
  detailed_meaning: string;
  news_example: string;
  learning_example: string;
  hint: string;
  difficulty: '1' | '2' | '3';
  related_words: string;
  sources: string;
  visuals: string;
};

export function emptyWordForm(nextId?: number): WordFormState {
  return {
    id: nextId ? String(nextId) : '',
    word: '',
    meaning: '',
    detailed_meaning: '',
    news_example: '',
    learning_example: '',
    hint: '',
    difficulty: '2',
    related_words: '',
    sources: '',
    visuals: '',
  };
}

export function wordToForm(row: WordRow): WordFormState {
  const difficulty = row.difficulty === 1 || row.difficulty === 3 ? String(row.difficulty) : '2';
  return {
    id: String(row.id),
    word: row.word,
    meaning: row.meaning,
    detailed_meaning: row.detailed_meaning,
    news_example: row.news_example,
    learning_example: row.learning_example ?? '',
    hint: row.hint,
    difficulty: difficulty as WordFormState['difficulty'],
    related_words: formatListInput(row.related_words),
    sources: formatListInput(row.sources),
    visuals: formatVisualsForEdit(row.visuals),
  };
}

export function parseWordId(raw: string): number | null {
  if (!/^\d+$/.test(raw.trim())) return null;
  const id = Number(raw.trim());
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

type WordFields = Omit<WordInsert, 'id'>;

function buildWordFields(form: WordFormState): ParseResult<WordFields> {
  const word = form.word.trim();
  const meaning = form.meaning.trim();
  const detailedMeaning = form.detailed_meaning.trim();
  const newsExample = form.news_example.trim();
  const hint = form.hint.trim();
  if (!word) return { ok: false, error: '단어명을 입력해 주세요.' };
  if (!meaning) return { ok: false, error: '한 줄 뜻을 입력해 주세요.' };
  if (!detailedMeaning) return { ok: false, error: '상세 설명을 입력해 주세요.' };
  if (!newsExample) return { ok: false, error: '뉴스 예문을 입력해 주세요.' };
  if (!hint) return { ok: false, error: '초성 힌트를 입력해 주세요.' };
  if (!['1', '2', '3'].includes(form.difficulty)) return { ok: false, error: '난이도는 1~3 중 하나여야 해요.' };

  const visuals = parseVisualsInput(form.visuals);
  if (!visuals.ok) return visuals;

  return {
    ok: true,
    value: {
      word,
      meaning,
      detailed_meaning: detailedMeaning,
      news_example: newsExample,
      learning_example: form.learning_example.trim() || null,
      hint,
      difficulty: Number(form.difficulty),
      related_words: splitListInput(form.related_words),
      sources: splitListInput(form.sources),
      visuals: visuals.value,
    },
  };
}

export function buildWordInsert(form: WordFormState): ParseResult<WordInsert> {
  const id = parseWordId(form.id);
  if (id === null) return { ok: false, error: 'ID는 1 이상의 정수여야 해요.' };
  const fields = buildWordFields(form);
  if (!fields.ok) return fields;
  return { ok: true, value: { id, ...fields.value } };
}

export function buildWordUpdate(form: WordFormState): ParseResult<WordUpdate> {
  const fields = buildWordFields(form);
  if (!fields.ok) return fields;
  return { ok: true, value: fields.value };
}

export type CourseFormState = {
  id: string;
  level: string;
  title: string;
  description: string;
  category: string;
  sort_order: string;
};

export function emptyCourseForm(nextSortOrder: number): CourseFormState {
  return {
    id: '',
    level: '기초',
    title: '',
    description: '',
    category: '',
    sort_order: String(nextSortOrder),
  };
}

export function courseToForm(row: CourseRow): CourseFormState {
  return {
    id: row.id,
    level: row.level,
    title: row.title,
    description: row.description,
    category: row.category,
    sort_order: String(row.sort_order),
  };
}

type CourseFields = Omit<CourseInsert, 'id'>;

function buildCourseFields(form: CourseFormState): ParseResult<CourseFields> {
  const level = form.level.trim();
  const title = form.title.trim();
  const description = form.description.trim();
  const category = form.category.trim();
  if (!level) return { ok: false, error: '레벨을 입력해 주세요.' };
  if (!title) return { ok: false, error: '코스 제목을 입력해 주세요.' };
  if (!description) return { ok: false, error: '코스 설명을 입력해 주세요.' };
  if (!category) return { ok: false, error: '카테고리를 입력해 주세요.' };
  if (!/^-?\d+$/.test(form.sort_order.trim())) {
    return { ok: false, error: '정렬순은 정수여야 해요.' };
  }
  return {
    ok: true,
    value: { level, title, description, category, sort_order: Number(form.sort_order.trim()) },
  };
}

export function buildCourseInsert(form: CourseFormState): ParseResult<CourseInsert> {
  const id = form.id.trim();
  if (!id) return { ok: false, error: '코스 ID를 입력해 주세요.' };
  if (!/^[A-Za-z0-9_-]+$/.test(id)) {
    return { ok: false, error: '코스 ID는 영문·숫자·밑줄·하이픈만 쓸 수 있어요.' };
  }
  const fields = buildCourseFields(form);
  if (!fields.ok) return fields;
  return { ok: true, value: { id, ...fields.value } };
}

export function buildCourseUpdate(form: CourseFormState): ParseResult<CourseUpdate> {
  const fields = buildCourseFields(form);
  if (!fields.ok) return fields;
  return { ok: true, value: fields.value };
}

export function difficultyLabel(value: number): string {
  if (value === 1) return '기초';
  if (value === 3) return '심화';
  return '중급';
}

export function adminErrorMessage(error: unknown): string {
  const raw = error && typeof error === 'object' && 'message' in error
    ? String((error as { message: unknown }).message)
    : String(error ?? '알 수 없는 오류');
  const code = error && typeof error === 'object' && 'code' in error
    ? String((error as { code: unknown }).code)
    : '';
  if (code === '23505' || /duplicate key/i.test(raw)) {
    return '이미 같은 값이 있어요. ID나 코스-단어 매핑을 확인해 주세요.';
  }
  if (code === '23503' || /foreign key/i.test(raw)) {
    return '연결된 데이터가 없거나 아직 남아 있어서 처리하지 못했어요.';
  }
  if (code === '42501' || /row-level security|permission denied/i.test(raw)) {
    return '권한이 없어요. 관리자 계정인지, Supabase SQL 마이그레이션을 실행했는지 확인해 주세요.';
  }
  if (code === 'PGRST116') {
    return '대상 데이터를 찾지 못했어요. 이미 삭제됐는지 확인해 주세요.';
  }
  if (code === 'otp_expired' || /token has expired or is invalid/i.test(raw)) {
    return '인증번호가 올바르지 않거나 만료됐어요. 새 인증번호를 받아 다시 시도해 주세요.';
  }
  if (code === 'over_email_send_rate_limit' || /email rate limit|only request this after/i.test(raw)) {
    return '인증 메일을 너무 자주 요청했어요. 잠시 뒤에 다시 시도해 주세요.';
  }
  return raw || '요청을 처리하지 못했어요.';
}
