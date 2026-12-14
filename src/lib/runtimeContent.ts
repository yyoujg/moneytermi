import { supabase } from './supabase';
import { buildCourseContent } from './courseContent';
import type { Scenario } from './scenario';
import type { Json } from './database.types';

export type WelcomeQuiz = { question: string; options: string[]; answer: string; explain: string };
export type LearningContent = {
  scenarios: Record<string, Scenario>;
  courseTitles: Record<string, string>;
  welcomeQuiz: WelcomeQuiz | null;
};
export const emptyLearningContent = (): LearningContent => ({ scenarios: {}, courseTitles: {}, welcomeQuiz: null });
type ContentRow = { kind: string; content_key: string; payload: Json };
const isObject = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;

export function parseLearningContent(rows: ContentRow[]): LearningContent {
  const content = emptyLearningContent();
  for (const { kind, content_key, payload } of rows) {
    if (!isObject(payload)) throw new Error('콘텐츠 형식 오류: ' + content_key);
    if (kind === 'course_title') {
      if (!isText(payload.title)) throw new Error('코스 제목 오류: ' + content_key);
      content.courseTitles[content_key] = payload.title;
    } else if (kind === 'welcome') {
      const { question, options, answer, explain } = payload;
      if (!isText(question) || !isText(answer) || !isText(explain) || !Array.isArray(options) || options.length < 2 || !options.every(isText) || new Set(options).size !== options.length || !options.includes(answer)) throw new Error('첫 퀴즈 형식 오류');
      content.welcomeQuiz = { question, options, answer, explain };
    } else if (kind === 'scenario') {
      if (!isText(payload.setting) || !Array.isArray(payload.steps) || !payload.steps.length || !payload.steps.every(step => {
        if (!isObject(step) || !isText(step.word) || !isText(step.q) || !isText(step.feedback) || !isText(step.hint)) return false;
        if (step.type === 'choice') return Array.isArray(step.options) && step.options.length >= 2 && step.options.every(isText) && Number.isInteger(step.answer) && typeof step.answer === 'number' && step.answer >= 0 && step.answer < step.options.length;
        if (step.type === 'numeric') return typeof step.answer === 'number' && Number.isFinite(step.answer);
        if (step.type === 'blank') return isText(step.sentence) && Array.isArray(step.blanks) && step.blanks.length > 0 && step.blanks.every(blank => isObject(blank) && isText(blank.answer) && Array.isArray(blank.accept) && blank.accept.every(isText));
        return false;
      })) throw new Error('상황 퀴즈 형식 오류: ' + content_key);
      content.scenarios[content_key] = payload as unknown as Scenario;
    }
  }
  return content;
}

const PAGE = 500;
export async function fetchAll<T>(getPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await getPage(from, from + PAGE - 1);
    if (error || !data) throw new Error(error?.message ?? '콘텐츠 응답 없음');
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}

// 모든 콘텐츠는 GET 전용. 실행 중 한 번 읽은 스냅샷을 사용해 문제 풀이 도중 내용이 바뀌지 않도록 한다.
export async function loadRuntimeContent(signal: AbortSignal) {
  const [words, courseWords, courses, rows] = await Promise.all([
    fetchAll((from, to) => supabase.from('words').select('*').order('id').range(from, to).abortSignal(signal)),
    fetchAll((from, to) => supabase.from('course_words').select('course_id,word_id,position').order('course_id').order('position').order('word_id').range(from, to).abortSignal(signal)),
    fetchAll((from, to) => supabase.from('courses').select('*').order('sort_order').order('id').range(from, to).abortSignal(signal)),
    fetchAll((from, to) => supabase.from('learning_content').select('kind,content_key,payload').order('kind').order('content_key').range(from, to).abortSignal(signal)),
  ]);
  if (!words.length || !courseWords.length || !courses.length) throw new Error('빈 콘텐츠 응답');
  const content = parseLearningContent(rows);
  if (!content.welcomeQuiz) throw new Error('첫 퀴즈 누락');
  const built = buildCourseContent(words, courseWords, courses);
  return { ...built, courses: built.courses.map(course => ({ ...course, displayTitle: content.courseTitles[course.id] })), learningContent: content };
}
