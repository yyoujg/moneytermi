import { expect, it } from 'vitest';
import { praiseForAnswer } from './praise';

it('정답은 짧게, 세 번 연속부터 연속 횟수를 붙인다', () => {
  expect(praiseForAnswer(1)).toBe('정답');
  expect(praiseForAnswer(3)).toBe('3연속 정답');
});
