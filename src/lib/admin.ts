import type { Database } from './database.types';
import type { WordVisual } from '../types';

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

export const LESSON_CHECK_OPTION_COUNT = 4;

export type LessonCheckFormState = {
  enabled: boolean;
  q: string;
  options: string[];
  answer: number;
  explanation: string;
};

export function emptyLessonCheckForm(): LessonCheckFormState {
  return {
    enabled: false,
    q: '',
    options: Array.from({ length: LESSON_CHECK_OPTION_COUNT }, () => ''),
    answer: 0,
    explanation: '',
  };
}

type LessonCheckQuiz = Extract<WordVisual, { type: 'quiz' }>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isLessonCheckVisual = (value: unknown): value is LessonCheckQuiz =>
  isRecord(value) && value.type === 'quiz' && value.lessonCheck === true;

export function extractLessonCheck(visuals: unknown): LessonCheckFormState {
  const empty = emptyLessonCheckForm();
  if (!Array.isArray(visuals)) return empty;
  // Array.isArray는 unknown을 any[]로 좁히므로, find가 unknown 항목을 돌려주도록 한 번 더 좁힌다.
  const items: unknown[] = visuals;
  const quiz = items.find(isLessonCheckVisual);
  if (!quiz) return empty;

  const rawOptions = Array.isArray(quiz.options)
    ? quiz.options.map(option => (typeof option === 'string' ? option : ''))
    : [];
  const options = Array.from(
    { length: LESSON_CHECK_OPTION_COUNT },
    (_, index) => rawOptions[index] ?? '',
  );
  const rawAnswer = quiz.answer;
  const answer = Number.isInteger(rawAnswer) && (rawAnswer as number) >= 0 && (rawAnswer as number) < LESSON_CHECK_OPTION_COUNT
    ? (rawAnswer as number)
    : 0;

  return {
    enabled: true,
    q: typeof quiz.q === 'string' ? quiz.q : '',
    options,
    answer,
    explanation: typeof quiz.explanation === 'string' ? quiz.explanation : '',
  };
}

// Step 2 폼 값을 저장 가능한 전용 이해 확인 문제로 검증한다.
function validateLessonCheck(check: LessonCheckFormState): ParseResult<LessonCheckQuiz> {
  const q = check.q.trim();
  if (!q) return { ok: false, error: '이해 확인 문제의 질문을 입력해 주세요.' };

  const slots = Array.from(
    { length: LESSON_CHECK_OPTION_COUNT },
    (_, index) => (check.options[index] ?? '').trim(),
  );
  const options = slots.filter(Boolean);
  if (options.length < 2) return { ok: false, error: '이해 확인 문제의 보기를 2개 이상 입력해 주세요.' };

  const keys = options.map(option => option.normalize('NFKC').replace(/\s+/gu, '').toLowerCase());
  if (new Set(keys).size !== options.length) {
    return { ok: false, error: '이해 확인 문제의 보기 내용이 서로 달라야 해요.' };
  }

  const answer = check.answer;
  if (!Number.isInteger(answer) || answer < 0 || answer >= slots.length || !slots[answer]) {
    return { ok: false, error: '이해 확인 문제의 정답 보기를 선택해 주세요.' };
  }
  const compactAnswer = slots.slice(0, answer).filter(Boolean).length;

  const explanation = check.explanation.trim();
  return {
    ok: true,
    value: {
      type: 'quiz',
      lessonCheck: true,
      q,
      options,
      answer: compactAnswer,
      ...(explanation ? { explanation } : {}),
    },
  };
}

// 기본 visuals의 그래프·표·일반 퀴즈 등은 그대로 두고 lessonCheck 퀴즈만 갱신·추가·제거한다.
export function mergeLessonCheckIntoVisuals(
  baseVisuals: unknown,
  check: LessonCheckFormState,
): WordRow['visuals'] {
  const base = Array.isArray(baseVisuals) ? baseVisuals : [];
  const quiz = check.enabled ? validateLessonCheck(check) : null;
  if (check.enabled && quiz && !quiz.ok) return (base.length > 0 ? base : null) as WordRow['visuals'];

  const merged: unknown[] = [];
  let inserted = false;
  for (const item of base) {
    if (isLessonCheckVisual(item)) {
      if (quiz?.ok && !inserted) {
        merged.push(quiz.value);
        inserted = true;
      }
      continue;
    }
    merged.push(item);
  }
  if (quiz?.ok && !inserted) merged.push(quiz.value);

  return (merged.length > 0 ? merged : null) as WordRow['visuals'];
}

// 고급 visuals JSON 입력란에는 전용 이해 확인 문제를 빼고 보여 준다. 저장할 때 Step 2 값과 합친다.
export function stripLessonCheckVisuals(visuals: unknown): unknown {
  if (visuals === null || visuals === undefined) return null;
  if (!Array.isArray(visuals)) return visuals;
  return visuals.filter(item => !isLessonCheckVisual(item));
}

export function hasActiveLessonCheck(visuals: unknown): boolean {
  const check = extractLessonCheck(visuals);
  return check.enabled && check.explanation.trim() !== '' && validateLessonCheck(check).ok;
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
  lessonCheck: LessonCheckFormState;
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
    lessonCheck: emptyLessonCheckForm(),
  };
}

export function wordToForm(row: WordRow): WordFormState {
  const difficulty = row.difficulty === 1 || row.difficulty === 3 ? String(row.difficulty) : '2';
  const baseVisuals = stripLessonCheckVisuals(row.visuals);
  const hasBaseVisuals = Array.isArray(baseVisuals) ? baseVisuals.length > 0 : baseVisuals !== null && baseVisuals !== undefined;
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
    visuals: hasBaseVisuals ? formatVisualsForEdit(baseVisuals) : '',
    lessonCheck: extractLessonCheck(row.visuals),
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
  if (form.lessonCheck.enabled) {
    const lessonCheck = validateLessonCheck(form.lessonCheck);
    if (!lessonCheck.ok) return lessonCheck;
  }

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
      visuals: mergeLessonCheckIntoVisuals(visuals.value, form.lessonCheck),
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
