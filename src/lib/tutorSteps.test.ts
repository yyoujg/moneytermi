import { describe, expect, it } from 'vitest';
import type { Word } from '../types';
import { tutorSteps } from './tutorSteps';

const base: Word = { id: 1, word: '용어', meaning: '핵심 뜻', detailedMeaning: '핵심 뜻이야. 첫 문장. 둘째 문장!', learningExample: '학습용 가정: 예시', newsExample: '', difficulty: 1 };

describe('tutorSteps', () => {
  it('tutor 콘텐츠가 없으면 핵심 뜻과 겹치는 첫 문장을 빼고 문장마다 한 단계로 나눈다', () => {
    expect(tutorSteps(base)).toEqual({ steps: [{ text: '첫 문장.', easier: '예시' }, { text: '둘째 문장!', easier: '예시' }] });
  });

  it('tutor 콘텐츠가 있으면 그대로 쓴다', () => {
    const steps = [{ text: '하나', easier: '쉽게' }];
    expect(tutorSteps({ ...base, visuals: [{ type: 'tutor', steps, flow: 'A -> B' }] })).toEqual({ steps, flow: 'A -> B' });
  });
});
