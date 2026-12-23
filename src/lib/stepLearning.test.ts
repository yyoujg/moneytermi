import { describe, expect, it } from 'vitest';
import content from '../content/content.json';
import { buildCourseContent } from './courseContent';
import { additionalMeaning } from './learningText';
import { buildWordLessonCheck } from './wordLesson';

describe('스텝형 학습 데이터 호환', () => {
  const { courses, allWords } = buildCourseContent(content.words, content.courseWords, content.courses);

  it('모든 코스의 모든 단어가 설명(핵심 뜻·쉬운 설명·예시)과 확인 문제를 갖는다', () => {
    expect(courses).toHaveLength(156);
    expect(allWords).toHaveLength(content.words.length);
    expect(new Set(courses.flatMap(course => course.words.map(word => word.id))).size).toBe(content.words.length);
    for (const course of courses) {
      expect(course.words.length).toBeGreaterThan(0);
      for (const word of course.words) {
        expect(word.meaning.trim(), word.word).not.toBe('');
        expect(additionalMeaning(word.meaning, word.detailedMeaning).trim(), word.word).not.toBe('');
        const example = word.learningExample?.replace(/^\s*학습용 가정\s*:\s*/, '').trim();
        expect(example, word.word).toBeTruthy();
        const question = buildWordLessonCheck(word, [], allWords);
        expect(question.promptMain.trim(), word.word).not.toBe('');
        expect(question.options.length, word.word).toBeGreaterThanOrEqual(2);
        expect(question.options.filter(option => option.isCorrect), word.word).toHaveLength(1);
        expect(question.options.every(option => option.label.trim().length > 0), word.word).toBe(true);
        expect(new Set(question.options.map(option => option.label)).size, word.word).toBe(question.options.length);
      }
    }
  });
});
