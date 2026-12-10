import scenarios from '../content/scenarios.json';

// 레슨(코스 노드) 하나를 상황 하나로 잇는 연속 문제. 원본은 supabase/content/maekyung-management-20261127/scenarios_unit*.json
export type ScenarioBlank = { answer: string; accept: string[] };
export type ScenarioStep = {
  word: string;
  type: 'choice' | 'blank' | 'numeric';
  q: string;
  feedback: string;
  hint: string;
  options?: string[];
  answer?: number;
  unit?: string;
  sentence?: string;
  blanks?: ScenarioBlank[];
};
export type Scenario = { setting: string; steps: ScenarioStep[] };

export const scenarioFor = (nodeId?: string): Scenario | undefined =>
  nodeId ? (scenarios as Record<string, Scenario>)[nodeId] : undefined;

const normalize = (text: string) => text.replace(/[\s,]/g, '').toLowerCase();

export const isBlankCorrect = (blank: ScenarioBlank, input: string) =>
  [blank.answer, ...blank.accept].some(candidate => normalize(candidate) === normalize(input));

// "1,100", "1100만 원"처럼 단위를 붙여 써도 숫자만 읽는다
export const parseNumberInput = (input: string): number | null => {
  const digits = input.replace(/[^0-9.-]/g, '');
  if (!digits) return null;
  const value = Number(digits);
  return Number.isFinite(value) ? value : null;
};

export const isNumericCorrect = (answer: number, input: string) => {
  const value = parseNumberInput(input);
  return value !== null && Math.abs(value - answer) < 1e-9;
};

// 숫자 칸 입력 정리: 맨 앞 마이너스(음수 답), 숫자, 소수점 하나만 남긴다
export const digitsOnly = (input: string) => {
  const negative = input.trim().startsWith('-');
  return (negative ? '-' : '') + input.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1');
};

export const isNumberBlank = (blank: ScenarioBlank) => /^[0-9.]+$/.test(blank.answer);

export const sentenceParts = (sentence: string) => sentence.split(/\[\[(\d+)\]\]/);

// 오답 뒤 피드백은 "맞아."로 시작하지 않게 한다
export const feedbackText = (step: ScenarioStep, correct: boolean) =>
  correct ? step.feedback : step.feedback.replace(/^맞아\.\s*/, '');

export const answerText = (step: ScenarioStep) => {
  if (step.type === 'choice') return step.options?.[step.answer ?? 0] ?? '';
  if (step.type === 'numeric') return `${(step.answer ?? 0).toLocaleString('ko-KR')}${step.unit ?? ''}`;
  return (step.blanks ?? []).map(blank => blank.answer).join(', ');
};
