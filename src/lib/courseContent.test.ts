import { describe, expect, it } from 'vitest';
import { buildCourseContent, buildNavigationContent, parseContentIndex, parseNavigationIndex } from './courseContent';

const wordRow = (id: number, difficulty: number) => ({
  id,
  word: `term-${id}`,
  meaning: `meaning-${id}`,
  detailed_meaning: `detail-${id}`,
  news_example: `news-${id}`,
  learning_example: null,
  hint: `hint-${id}`,
  difficulty,
  related_words: null,
  visuals: null,
  sources: null,
});

describe('buildCourseContent', () => {
  it('preserves course_words position instead of word id or difficulty', () => {
    const content = buildCourseContent(
      [wordRow(1, 3), wordRow(2, 1), wordRow(3, 2)],
      [
        { course_id: 'c1', word_id: 2, position: 3 },
        { course_id: 'c1', word_id: 1, position: 1 },
        { course_id: 'c1', word_id: 3, position: 2 },
        { course_id: 'c1', word_id: 999, position: 4 },
      ],
      [{ id: 'c1', level: 'L1', title: 'Course 1', description: '', category: 'Basics' }],
    );

    expect(content.courses[0]!.words.map(word => word.id)).toEqual([1, 3, 2]);
    expect(content.allWords.map(word => word.id)).toEqual([1, 2, 3]);
  });
});

describe('parseContentIndex', () => {
  const compressed = {
    courses: [{ id: 'c1', level: 'L1', title: 'Course 1', description: '', category: 'Basics' }],
    courseWords: [['c1', 1, 1] as [string, number, number]],
    words: [[1, 'term-1', 2, true] as [number, string, number, boolean]],
  };

  it('새 압축 포맷은 그대로 읽는다', () => {
    expect(parseContentIndex(compressed)).toEqual(compressed);
    expect(parseNavigationIndex(compressed)).toEqual(compressed);
  });

  it('번들에 남아 있는 옛 object 포맷도 같은 인덱스로 바꾼다', () => {
    const index = parseContentIndex({
      courses: [{ id: 'c1', level: 'L1', title: 'Course 1', description: '설명', category: '기초', sort_order: 1 }],
      courseWords: [{ course_id: 'c1', word_id: 1, position: 2 }],
      words: [
        { id: 1, word: 'term-1', meaning: '뜻', detailed_meaning: '', news_example: '', hint: '', difficulty: 3 },
        { id: 2, word: 'term-2' },
      ],
    });
    expect(index.words).toEqual([[1, 'term-1', 3, false], [2, 'term-2', 1, false]]);
    expect(index.courseWords).toEqual([['c1', 1, 2]]);
    expect(index.courses).toEqual([{ id: 'c1', level: 'L1', title: 'Course 1', description: '설명', category: '기초' }]);

    const content = buildNavigationContent(index);
    expect(content.courses[0]!.words.map(word => word.id)).toEqual([1]);
    expect(content.allWords.map(word => word.word)).toEqual(['term-1', 'term-2']);
    expect(content.allWords.every(word => word.isSummary && word.meaning === '')).toBe(true);
  });

  it('어느 포맷에도 맞지 않으면 던진다', () => {
    expect(() => parseContentIndex(null)).toThrow('Invalid learning index');
    expect(() => parseContentIndex({ words: [{ id: 'x', word: 1 }] })).toThrow('Invalid learning index');
    expect(() => parseContentIndex({ words: [{ id: 1, word: 'term' }], courses: [{ id: 1 }] })).toThrow('Invalid learning index');
    expect(() => parseContentIndex({ courses: [], courseWords: [], words: [] })).toThrow('Invalid learning index');
  });
});
