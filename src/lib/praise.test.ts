import { describe, expect, it } from 'vitest';
import { praiseForAnswer, praiseForQuiz } from './praise';

describe('praise copy', () => {
  it('praises perfect quiz results', () => {
    expect(praiseForQuiz({ accuracy: 100, maxCombo: 5, total: 3 })).toContain('올클');
  });

  it('uses a light retry message for missed quiz results', () => {
    expect(praiseForQuiz({ accuracy: 40, maxCombo: 1, total: 5 })).toBe('이번 판은 몸풀기. 해설 보고 다시 보여주자.');
  });

  it('uses a clear correct-answer message', () => {
    expect(praiseForAnswer(1)).toBe('정답. 이 정도쯤이야.');
  });
});
