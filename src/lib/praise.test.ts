import { describe, expect, it } from 'vitest';
import { praiseForAnswer, praiseForMission, praiseForQuiz, praiseForReview } from './praise';

describe('praise copy', () => {
  it('connects claimable mission rewards to XP without promising extra rewards', () => {
    expect(praiseForMission({ ready: 2, completed: 3 })).toBe('보상 2개 대기 중. 내가 또 해냈지.');
    expect(praiseForMission({ ready: 0, completed: 3 })).toBe('미션 3개 접수. 내가 좀 꾸준하지.');
    expect(praiseForMission({ ready: 0, completed: 0 })).toBe('미션 하나쯤? 내 실력 좀 보여줄까.');
  });

  it('praises perfect quiz results', () => {
    expect(praiseForQuiz({ accuracy: 100, maxCombo: 5, total: 3 })).toContain('올클');
  });

  it('uses a light retry message for missed quiz results', () => {
    expect(praiseForQuiz({ accuracy: 40, maxCombo: 1, total: 5 })).toBe('이번 판은 몸풀기. 해설 보고 다시 보여주자.');
  });

  it('uses a clear correct-answer message', () => {
    expect(praiseForAnswer(1)).toBe('정답. 이 정도쯤이야.');
  });

  it('praises review recall separately from new quizzes', () => {
    expect(praiseForReview(2, 3)).toContain('다시 챙겼어');
  });
});
