import { describe, expect, it } from 'vitest';
import type { Word } from '../types';
import { MONEY_SCORE_BANDS, MONEY_SCORE_MAX, moneyScore } from './moneyScore';

const words = (from: number, count: number) => Array.from({ length: count }, (_, i) => ({ id: from + i }) as Word);
const courses = [
  { level: '기초', words: words(1, 30) },
  { level: '중급', words: words(101, 50) },
  { level: '고급', words: words(201, 50) },
  { level: '심화', words: words(301, 30) },
  { level: 'TESAT', words: words(1, 30) },
];
const ids = (...groups: Word[][]) => new Set(groups.flat().map(word => word.id));

describe('머니 스코어', () => {
  it('구간이 0점부터 만점까지 빈틈없이 이어진다', () => {
    expect(MONEY_SCORE_BANDS[0].from).toBe(0);
    expect(MONEY_SCORE_BANDS.at(-1)!.to).toBe(MONEY_SCORE_MAX);
    MONEY_SCORE_BANDS.slice(1).forEach((band, i) => expect(band.from).toBe(MONEY_SCORE_BANDS[i].to + 1));
  });

  it('난이도를 차례로 끝내면 다음 난이도 구간에 닿는다', () => {
    const at = (known: Set<number>) => { const { score, band } = moneyScore(courses, known); return [score, band.name]; };
    expect(at(new Set())).toEqual([0, '기초 1']);
    expect(at(ids(courses[0].words))).toEqual([30, '중급 1']);
    expect(at(ids(courses[0].words, courses[1].words))).toEqual([80, '고급 1']);
    expect(at(ids(courses[0].words, courses[1].words, courses[2].words))).toEqual([130, '심화']);
    expect(at(ids(...courses.map(course => course.words)))).toEqual([160, '심화']);
  });

  it('소수점은 버리고, 여러 코스에 겹친 용어는 한 번만 세며, 최고 구간에는 다음 단계가 없다', () => {
    const shared = words(1, 40);
    expect(moneyScore([{ level: '기초', words: shared }, { level: '기초', words: shared }], new Set([1])).score).toBe(0);
    expect(moneyScore([{ level: '기초', words: shared }, { level: '기초', words: shared }], new Set([1, 2])).score).toBe(1);
    expect(moneyScore(courses, new Set([1])).next?.from).toBe(10);
    expect(moneyScore(courses, ids(...courses.map(course => course.words))).next).toBeNull();
    expect(moneyScore([], new Set([1])).score).toBe(0);
  });
});
