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
