import { describe, it, expect } from 'vitest';
import { chunkWords, buildPath, nodeOffsetX, sectionColor, connectorD, SPAN, ROW, NODE } from './path';
import type { Course, Word } from '../types';

const makeWords = (n: number): Word[] =>
  Array.from({ length: n }, (_, i) => ({
    id: i + 1,
    word: `단어${i + 1}`,
    meaning: '',
    detailedMeaning: '',
    newsExample: '',
    hint: '',
    difficulty: 1 as const,
  }));

const makeCourse = (id: string, n: number): Course => ({
  id,
  level: 'Lv.1',
  title: id,
  description: '',
  category: '경제',
  words: makeWords(n),
});

describe('chunkWords', () => {
  it('빈 배열', () => {
    expect(chunkWords([])).toEqual([]);
  });

  it('단어를 잃거나 중복하지 않는다 (n=1~30)', () => {
    for (let n = 1; n <= 30; n++) {
      const ws = makeWords(n);
      const flat = chunkWords(ws).flat();
      expect(flat.map(w => w.id)).toEqual(ws.map(w => w.id));
    }
  });

  it('n>=3이면 모든 묶음이 3~5개', () => {
    for (let n = 3; n <= 30; n++) {
      for (const g of chunkWords(makeWords(n))) {
        expect(g.length).toBeGreaterThanOrEqual(3);
        expect(g.length).toBeLessThanOrEqual(5);
      }
    }
  });

  it('알려진 분배', () => {
    const sizes = (n: number) => chunkWords(makeWords(n)).map(g => g.length);
    expect(sizes(6)).toEqual([3, 3]);
    expect(sizes(7)).toEqual([4, 3]);
    expect(sizes(10)).toEqual([4, 3, 3]);
    expect(sizes(23)).toEqual([4, 4, 4, 4, 4, 3]);
  });

  it('3개 미만 코스는 한 묶음으로 둔다', () => {
    expect(chunkWords(makeWords(2)).map(g => g.length)).toEqual([2]);
  });
});

describe('buildPath', () => {
  const course = makeCourse('c1', 16); // 4레슨

  it('중간 복습 없이 레슨과 퀴즈 뒤 유닛 마지막 총복습을 둔다', () => {
    const [sec] = buildPath([course], new Set());
    expect(sec.nodes.map(n => n.type)).toEqual(['lesson', 'lesson', 'lesson', 'quiz', 'lesson', 'quiz', 'review']);
  });

  it('짧은 유닛도 마지막 퀴즈 뒤 총복습 하나를 둔다', () => {
    const [sec] = buildPath([makeCourse('c2', 12)], new Set());
    expect(sec.nodes.map(n => n.type)).toEqual(['lesson', 'lesson', 'lesson', 'quiz', 'review']);
  });

  it('진도 0: 첫 레슨이 current, 나머지 locked', () => {
    const [sec] = buildPath([course], new Set());
    const lessons = sec.nodes.filter(n => n.type === 'lesson');
    expect(lessons.map(n => n.state)).toEqual(['current', 'locked', 'locked', 'locked']);
    expect(sec.nodes.filter(n => n.type !== 'lesson').every(n => n.state === 'locked')).toBe(true);
    expect(sec.knownCount).toBe(0);
  });

  it('첫 레슨 완료: 두 번째가 current', () => {
    const known = new Set(course.words.slice(0, 4).map(w => w.id));
    const [sec] = buildPath([course], known);
    const lessons = sec.nodes.filter(n => n.type === 'lesson');
    expect(lessons.map(n => n.state)).toEqual(['done', 'current', 'locked', 'locked']);
    expect(sec.knownCount).toBe(4);
  });

  it('앞선 레슨을 다 끝내면 퀴즈가 available', () => {
    const known = new Set(course.words.slice(0, 12).map(w => w.id));
    const [sec] = buildPath([course], known);
    const quizzes = sec.nodes.filter(n => n.type === 'quiz');
    expect(quizzes[0].state).toBe('available');
    expect(quizzes[1].state).toBe('locked');
  });

  it('전부 완료하면 current가 없다', () => {
    const known = new Set(course.words.map(w => w.id));
    const [sec] = buildPath([course], known);
    expect(sec.nodes.some(n => n.state === 'current')).toBe(false);
    expect(sec.nodes.filter(n => n.type !== 'lesson').every(n => n.state === 'available')).toBe(true);
    expect(sec.knownCount).toBe(16);
  });

  it('퀴즈 노드는 앞선 레슨의 단어를 모두 담는다', () => {
    const [sec] = buildPath([course], new Set());
    const quizzes = sec.nodes.filter(n => n.type === 'quiz');
    expect(quizzes[0].words).toHaveLength(12);
    expect(quizzes[1].words).toHaveLength(16);
  });

  it('단어 없는 코스는 노드도 없다', () => {
    const [sec] = buildPath([makeCourse('empty', 0)], new Set());
    expect(sec.nodes).toEqual([]);
  });

  it('코스 순서를 그대로 유지한다', () => {
    const secs = buildPath([makeCourse('a', 4), makeCourse('b', 4)], new Set());
    expect(secs.map(s => s.course.id)).toEqual(['a', 'b']);
  });

  it('다른 주제는 열고 같은 주제의 다음 코스만 잠근다', () => {
    const a = makeCourse('a', 4);
    const b = { ...makeCourse('b', 4), category: '주거' };
    const c = makeCourse('c', 4);
    const sections = buildPath([a, b, c], new Set());
    expect(sections.map(section => section.nodes[0].state)).toEqual(['current', 'current', 'locked']);
    expect(sections[1].nodes.at(-1)?.words).toHaveLength(4);
  });
});

describe('기하', () => {
  it('오프셋은 왼쪽-오른쪽을 교대하고 폭은 일정하지 않다', () => {
    expect(nodeOffsetX(0)).toBeLessThan(0);
    for (let i = 0; i < 64; i++) expect(Math.sign(nodeOffsetX(i))).toBe(-Math.sign(nodeOffsetX(i + 1)));
    expect(new Set(Array.from({ length: 12 }, (_, i) => Math.abs(nodeOffsetX(i)))).size).toBeGreaterThan(1);
  });

  it('오프셋이 화면 밖으로 나가지 않는다 (320px 기준 한계 ±128, svg 반폭 안)', () => {
    for (let i = 0; i < 64; i++) {
      expect(Math.abs(nodeOffsetX(i))).toBeLessThanOrEqual(112);
      expect(Math.abs(nodeOffsetX(i))).toBeLessThan(SPAN);
    }
  });

  it('커넥터 양 끝 접선이 수직이다 — 조각을 이어도 이음새가 안 보이는 조건', () => {
    const d = connectorD(-48, 68);
    const [sx, , c1x, , c2x, , ex] = d.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
    expect(sx).toBe(SPAN - 48);
    expect(c1x).toBe(sx);      // 시작 제어점 x == 시작 x
    expect(ex).toBe(SPAN + 68);
    expect(c2x).toBe(ex);      // 끝 제어점 x == 끝 x
  });
});

describe('커넥터가 노드를 침범하지 않는다', () => {
  it('시작/끝 y가 노드 반지름 밖에 있다', () => {
    const n = connectorD(0, 48).match(/-?\d+(?:\.\d+)?/g)!.map(Number);
    const startY = n[1], endY = n[7];
    expect(startY).toBeGreaterThan(NODE / 2);       // 이전 노드 아래쪽 밖
    expect(endY).toBeLessThan(ROW - NODE / 2);      // 다음 노드 위쪽 밖
  });
});

describe('sectionColor', () => {
  it('코스 순서와 관계없이 같은 시맨틱 팔레트를 순환한다', () => {
    const palette = {
      face: 'var(--color-brand-action)',
      shadow: 'var(--color-brand-ink)',
      ink: 'var(--color-on-brand)',
    };
    for (let index = 0; index < 64; index++) {
      expect(sectionColor(index)).toEqual(palette);
      expect(sectionColor(index)).toEqual(sectionColor(0));
    }
  });
});

describe('복습 단계 통합', () => {
  it.each([4, 8, 12, 16, 32])('%i개 용어는 유닛 마지막에 총복습 하나만 둔다', size => {
    const [section] = buildPath([makeCourse('course', size)], new Set());
    expect(section.nodes.filter(node => node.type === 'review')).toHaveLength(1);
    expect(section.nodes.at(-1)).toMatchObject({ id: 'course-r', type: 'review' });
    expect(section.nodes.at(-1)?.words).toEqual(section.course.words);
  });

  it('앞 유닛의 단어를 섞지 않고 해당 유닛의 전체 단어만 담는다', () => {
    const a = makeCourse('a', 8);
    const b = { ...makeCourse('b', 16), words: makeWords(16).map(word => ({ ...word, id: word.id + 100 })) };
    const [, section] = buildPath([a, b], new Set());
    expect(section.nodes.at(-1)?.words.map(word => word.id)).toEqual(b.words.map(word => word.id));
    expect(section.nodes.some(node => node.id === 'b-r2')).toBe(false);
  });

  it('기존 퀴즈 완료 ID를 유지해 저장된 진도를 보존한다', () => {
    const [section] = buildPath([makeCourse('c1', 16)], new Set());
    expect(section.nodes.filter(node => node.type === 'quiz').map(node => node.id)).toEqual(['c1-q4', 'c1-q6']);
  });
});
