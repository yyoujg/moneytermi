import { describe, expect, it } from 'vitest';
import scenarios from '../content/scenarios.json';
import { answerText, feedbackText, isBlankCorrect, isNumericCorrect, parseNumberInput, scenarioFor, sentenceParts, type Scenario } from './scenario';

describe('scenario grading', () => {
  it('빈칸은 띄어쓰기·쉼표·대소문자와 accept 표기를 맞게 본다', () => {
    const blank = { answer: '원가우위', accept: ['원가 우위'] };
    expect(isBlankCorrect(blank, ' 원가 우위 ')).toBe(true);
    expect(isBlankCorrect(blank, '원가우위')).toBe(true);
    expect(isBlankCorrect(blank, '차별화')).toBe(false);
    expect(isBlankCorrect({ answer: '1000', accept: [] }, '1,000')).toBe(true);
    expect(isBlankCorrect({ answer: 'ROA', accept: [] }, 'roa')).toBe(true);
  });

  it('숫자는 쉼표·단위를 붙여 써도 읽고, 비거나 다르면 틀린다', () => {
    expect(parseNumberInput('1,100만 원')).toBe(1100);
    expect(parseNumberInput('')).toBeNull();
    expect(isNumericCorrect(10.5, '10.5%')).toBe(true);
    expect(isNumericCorrect(1100, '1100')).toBe(true);
    expect(isNumericCorrect(1100, '110')).toBe(false);
  });

  it('빈칸 문장을 나누고, 오답 피드백에서 "맞아."를 뗀다', () => {
    expect(sentenceParts('팔린 [[1]]개, 남은 건 [[2]]으로')).toEqual(['팔린 ', '1', '개, 남은 건 ', '2', '으로']);
    const step = { word: 'x', type: 'numeric' as const, q: '', feedback: '맞아. 이유야.', hint: '', answer: 1100, unit: '만 원' };
    expect(feedbackText(step, true)).toBe('맞아. 이유야.');
    expect(feedbackText(step, false)).toBe('이유야.');
    expect(answerText(step)).toBe('1,100만 원');
  });

  it('번들된 모든 연속 문제가 화면이 기대하는 형식을 지킨다', () => {
    for (const [nodeId, scenario] of Object.entries(scenarios as Record<string, Scenario>)) {
      expect(scenarioFor(nodeId, scenarios as Record<string, Scenario>)).toBe(scenario);
      for (const step of scenario.steps) {
        if (step.type === 'choice') expect(step.options?.[step.answer ?? -1]).toBeTruthy();
        if (step.type === 'numeric') expect(typeof step.answer).toBe('number');
        if (step.type === 'blank') expect(sentenceParts(step.sentence ?? '').length).toBe((step.blanks?.length ?? 0) * 2 + 1);
      }
    }
    expect(scenarioFor('없는-노드', scenarios as Record<string, Scenario>)).toBeUndefined();
  });
});

describe('숫자 칸 입력 정리', () => {
  it('숫자와 소수점 하나만 남긴다', async () => {
    const { digitsOnly, isNumberBlank } = await import('./scenario');
    expect(digitsOnly('1,100만 원')).toBe('1100');
    expect(digitsOnly('abc')).toBe('');
    expect(digitsOnly('10.5.2%')).toBe('10.52');
    expect(digitsOnly('-10조')).toBe('-10');
    expect(digitsOnly('1-0')).toBe('10');
    expect(isNumberBlank({ answer: '1000', accept: [] })).toBe(true);
    expect(isNumberBlank({ answer: '재고자산', accept: [] })).toBe(false);
  });
});
