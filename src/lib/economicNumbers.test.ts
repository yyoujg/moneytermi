import { describe, expect, it } from 'vitest';
import type { Word } from '../types';
import { economicNumbers, formatIndicator, formatMonth } from './economicNumbers';

const word = (id: number, visuals: Word['visuals']): Word => ({ id, word: `용어${id}`, meaning: '', detailedMeaning: '', newsExample: '', difficulty: 1, visuals });

describe('economicNumbers', () => {
  it('ecos 그래프는 통계마다 한 번만, 여러 통계 그래프는 통계별로, fact는 그대로 모은다', () => {
    const { indicators, facts } = economicNumbers([
      word(1, [{ type: 'ecos', title: '한국은행 기준금리 최근 5년', stat: '722Y001', item: '0101000', cycle: 'M', unit: '%' }]),
      word(2, [{ type: 'ecos', title: '기준금리와 시장금리', stat: '722Y001', item: '0101000', cycle: 'M', unit: '%',
        series: [{ name: '기준금리', stat: '722Y001', item: '0101000' }, { name: '국고채 3년', stat: '721Y001', item: '5020000' }] }]),
      word(3, [{ type: 'fact', title: '부가가치세율', value: '10%' }]),
    ]);
    expect(indicators.map(i => [i.name, i.word.id])).toEqual([['한국은행 기준금리', 1], ['국고채 3년', 2]]);
    expect(facts).toEqual([expect.objectContaining({ title: '부가가치세율', value: '10%' })]);
  });

  it('값은 단위와 배율을 적용하고 월은 점으로 나눈다', () => {
    const { indicators: [rate, money] } = economicNumbers([word(1, [
      { type: 'ecos', title: '기준금리', stat: '722Y001', item: '0101000', cycle: 'M', unit: '%' },
      { type: 'ecos', title: 'M2', stat: '161Y006', item: 'BBHA00', cycle: 'M', unit: '조 원', scale: 0.001 },
    ])]);
    expect(formatIndicator(rate, { value: 2.5, time: '202611' })).toBe('2.5%');
    expect(formatIndicator(money, { value: 4123456, time: '202611' })).toBe('4,123.5 조 원');
    expect(formatIndicator(rate, { value: 3.625, time: '202611' })).toBe('3.625%');
    expect(formatMonth('202611')).toBe('2026.11');
  });
});
