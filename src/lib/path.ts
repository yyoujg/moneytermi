import type { Course, Word } from '../types';

// 코스(유닛)를 레슨과 퀴즈로 나누고 마지막에 해당 유닛 총복습을 둔다.
// 진도 판정은 기존 규칙 그대로 — 단어가 knownIds에 있으면 완료, 코스별로 첫 미완료 레슨이 현재 위치.
export type PathNodeType = 'lesson' | 'quiz' | 'review';
export type PathNodeState = 'done' | 'current' | 'available' | 'locked';

export type PathNode = {
  id: string;
  type: PathNodeType;
  courseId: string;
  words: Word[];
  state: PathNodeState;
};

export type PathSection = {
  course: Course;
  nodes: PathNode[];
  knownCount: number;
};

const LESSONS_PER_QUIZ = 3;
const LESSONS_PER_REVIEW = 2;

// 균등 분배. n=6 -> 3,3 / n=7 -> 4,3 / n=10 -> 4,3,3 / n=23 -> 4,4,4,4,4,3
export const chunkWords = (words: Word[], target = 4): Word[][] => {
  const n = words.length;
  if (n === 0) return [];
  const groups = Math.max(1, Math.round(n / target));
  const base = Math.floor(n / groups);
  const rem = n % groups;
  const out: Word[][] = [];
  let i = 0;
  for (let g = 0; g < groups; g++) {
    const size = base + (g < rem ? 1 : 0);
    out.push(words.slice(i, i + size));
    i += size;
  }
  return out;
};

// 누적 복습 노드에 담을 단어. 앞 코스들 + 이 코스에서 지금까지 배운 단어.
// gated: 앞 코스를 다 끝내지 않았으면 이 코스는 전부 잠근다. 패스는 순서대로만 진행한다.
const buildSection = (course: Course, knownIds: Set<number>, carried: Word[], gated: boolean): PathSection => {
  const lessons = chunkWords(course.words);
  const doneFlags = lessons.map(ws => ws.every(w => knownIds.has(w.id)));
  const currentIdx = gated ? -1 : doneFlags.findIndex(d => !d);

  const nodes: PathNode[] = [];
  const pushQuiz = (upto: number) => {
    const words = lessons.slice(0, upto + 1).flat();
    // 앞선 레슨을 다 끝냈을 때만 열린다. 퀴즈 완료를 기록할 곳이 없어 진행은 막지 않는다.
    nodes.push({
      id: `${course.id}-q${nodes.length}`,
      type: 'quiz',
      courseId: course.id,
      words,
      state: !gated && doneFlags.slice(0, upto + 1).every(Boolean) ? 'available' : 'locked',
    });
  };
  const pushReview = (upto: number, final = false) => {
    nodes.push({
      id: final ? `${course.id}-r` : `${course.id}-r${upto + 1}`,
      type: 'review',
      courseId: course.id,
      words: final ? course.words : [...carried, ...lessons.slice(0, upto + 1).flat()],
      state: !gated && doneFlags.slice(0, upto + 1).every(Boolean) ? 'available' : 'locked',
    });
  };

  lessons.forEach((words, i) => {
    nodes.push({
      id: `${course.id}-l${i}`,
      type: 'lesson',
      courseId: course.id,
      words,
      state: !gated && doneFlags[i] ? 'done' : i === currentIdx ? 'current' : 'locked',
    });
    if ((i + 1) % LESSONS_PER_REVIEW === 0 && i < lessons.length - 1) pushReview(i);
    if ((i + 1) % LESSONS_PER_QUIZ === 0 && i < lessons.length - 1) pushQuiz(i);
  });
  if (lessons.length > 0) pushQuiz(lessons.length - 1);

  // 유닛 마지막에는 이 유닛의 전체 용어를 복습한다.
  if (lessons.length > 0) pushReview(lessons.length - 1, true);

  return {
    course,
    // 기존 퀴즈 완료 ID를 유지하면서 마지막 총복습만 노출한다.
    nodes: nodes.filter(node => node.type !== 'review' || node.id === `${course.id}-r`),
    knownCount: course.words.filter(w => knownIds.has(w.id)).length,
  };
};

export const buildPath = (courses: Course[], knownIds: Set<number>): PathSection[] => {
  const topics = new Map<string, { carried: Word[]; gated: boolean }>();
  return courses.map(c => {
    const key = `${c.level}|${c.category}`;
    const topic = topics.get(key) ?? { carried: [], gated: false };
    const sec = buildSection(c, knownIds, [...topic.carried], topic.gated);
    topic.carried.push(...c.words);
    topic.gated = topic.gated || !c.words.every(w => knownIds.has(w.id));
    topics.set(key, topic);
    return sec;
  });
};
