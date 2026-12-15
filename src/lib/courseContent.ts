import type { Course, Word } from '../types';

type WordRow = {
  id: number;
  word: string;
  meaning: string;
  detailed_meaning: string;
  news_example: string;
  learning_example?: string | null;
  hint: string;
  difficulty: number;
  related_words?: string[] | null;
  visuals?: unknown;
  sources?: string[] | null;
};

type CourseWordRow = {
  course_id: string;
  word_id: number;
  position: number;
};

type CourseRow = {
  id: string;
  level: string;
  title: string;
  description: string;
  category: string;
};

export const toWord = (row: WordRow): Word => ({
  id: row.id,
  word: row.word,
  meaning: row.meaning,
  detailedMeaning: row.detailed_meaning,
  newsExample: row.news_example,
  learningExample: row.learning_example ?? undefined,
  hint: row.hint,
  difficulty: row.difficulty as Word['difficulty'],
  relatedWords: row.related_words ?? [],
  visuals: (row.visuals as Word['visuals']) ?? undefined,
  sources: row.sources ?? [],
});

export const buildCourseContent = (
  wordRows: WordRow[],
  courseWordRows: CourseWordRow[],
  courseRows: CourseRow[],
): { courses: Course[]; allWords: Word[] } => {
  const allWords = wordRows.map(toWord);
  const wordMap = new Map(allWords.map(word => [word.id, word]));
  const courseWordMap = new Map<string, CourseWordRow[]>();

  for (const row of courseWordRows) {
    const rows = courseWordMap.get(row.course_id);
    if (rows) rows.push(row);
    else courseWordMap.set(row.course_id, [row]);
  }

  const courses = courseRows.map(row => ({
    id: row.id,
    level: row.level,
    title: row.title,
    description: row.description,
    category: row.category,
    words: [...(courseWordMap.get(row.id) ?? [])]
      .sort((a, b) => a.position - b.position)
      .map(courseWord => wordMap.get(courseWord.word_id))
      .filter((word): word is Word => Boolean(word)),
  }));

  return { courses, allWords };
};

export type NavigationIndex = {
  courses: CourseRow[];
  courseWords: [string, number, number][];
  words: [number, string, number, boolean][];
};
export const buildNavigationContent = (index: NavigationIndex): { courses: Course[]; allWords: Word[] } => {
  const allWords: Word[] = index.words.map(([id, word, difficulty, hasLessonCheck]) => ({
    id, word, difficulty: difficulty as Word['difficulty'], hasLessonCheck, isSummary: true,
    meaning: '', detailedMeaning: '', newsExample: '', hint: '',
  }));
  const byId = new Map(allWords.map(w => [w.id, w]));
  const links = new Map<string, { id: number; position: number }[]>();
  for (const [courseId, id, position] of index.courseWords) {
    const list = links.get(courseId) ?? [];
    list.push({ id, position });
    links.set(courseId, list);
  }
  return { allWords, courses: index.courses.map(c => ({ ...c, words: (links.get(c.id) ?? []).sort((a,b) => a.position-b.position || a.id-b.id).flatMap(link => {
    const word = byId.get(link.id); return word ? [word] : [];
  }) })) };
};
export function parseNavigationIndex(value: unknown): NavigationIndex {
  if (!value || typeof value !== 'object') throw new Error('Invalid learning index');
  const index = value as NavigationIndex;
  if (!Array.isArray(index.courses) || !Array.isArray(index.courseWords) || !Array.isArray(index.words) || !index.courses.length || !index.words.length ||
      !index.words.every(w => Array.isArray(w) && Number.isInteger(w[0]) && typeof w[1] === 'string' && typeof w[3] === 'boolean') ||
      !index.courseWords.every(w => Array.isArray(w) && typeof w[0] === 'string' && Number.isInteger(w[1]) && Number.isInteger(w[2])) ||
      !index.courses.every(c => c && typeof c.id === 'string' && typeof c.title === 'string' && typeof c.level === 'string')) throw new Error('Invalid learning index');
  return index;
}

// 기기에 함께 넣는 content.json은 새 압축 포맷으로 다시 만들기 전까지 옛 포맷(object 배열)이다.
// 서버 인덱스 조회가 실패해 번들로 넘어갈 때 두 포맷을 모두 받아 준다.
type LegacyContent = {
  words: { id: number; word: string; difficulty?: unknown; hasLessonCheck?: unknown }[];
  courseWords?: { course_id: string; word_id: number; position: number }[];
  courses?: { id: string; level?: unknown; title: string; description?: unknown; category?: unknown }[];
};
const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const isLegacyWordArray = (value: unknown): value is LegacyContent['words'] =>
  Array.isArray(value) && value.length > 0 && value.every(w => isObject(w) && Number.isInteger(w.id) && typeof w.word === 'string');

function toNavigationIndexFromLegacy(value: LegacyContent): NavigationIndex {
  const courseWords = value.courseWords ?? [];
  const courses = value.courses ?? [];
  if (!Array.isArray(courseWords) || !Array.isArray(courses) ||
      !courseWords.every(w => isObject(w) && typeof w.course_id === 'string' && Number.isInteger(w.word_id) && Number.isInteger(w.position)) ||
      !courses.every(c => isObject(c) && typeof c.id === 'string' && typeof c.title === 'string')) throw new Error('Invalid learning index');
  return {
    courses: courses.map(c => ({
      id: c.id as string,
      level: typeof c.level === 'string' ? c.level : '',
      title: c.title as string,
      description: typeof c.description === 'string' ? c.description : '',
      category: typeof c.category === 'string' ? c.category : '',
    })),
    courseWords: courseWords.map(w => [w.course_id, w.word_id, w.position] as [string, number, number]),
    words: value.words.map(w => [
      w.id,
      w.word,
      typeof w.difficulty === 'number' && Number.isFinite(w.difficulty) ? w.difficulty : 1,
      w.hasLessonCheck === true,
    ] as [number, string, number, boolean]),
  };
}

export function parseContentIndex(value: unknown): NavigationIndex {
  if (!value || typeof value !== 'object') throw new Error('Invalid learning index');
  const words = (value as { words?: unknown }).words;
  return isLegacyWordArray(words) ? toNavigationIndexFromLegacy(value as LegacyContent) : parseNavigationIndex(value);
}
