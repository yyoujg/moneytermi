import type { TutorStep, Word } from '../types';
import { additionalMeaning } from './learningText';

// 손으로 쓴 tutor 단계가 있으면 그대로, 없으면 쉬운 설명을 문장 단위로 나누고 생활 예시를 쉬운 설명으로 붙인다
export const tutorSteps = (word: Word): { steps: TutorStep[]; flow?: string } => {
  const tutor = word.visuals?.find(v => v.type === 'tutor');
  if (tutor?.type === 'tutor' && tutor.steps.length > 0) return { steps: tutor.steps, flow: tutor.flow };
  const easier = (word.learningExample ?? '').replace(/^\s*학습용 가정\s*:\s*/, '').trim() || undefined;
  const steps = additionalMeaning(word.meaning, word.detailedMeaning)
    .split(/(?<=[.!?])\s+/)
    .map(text => text.trim())
    .filter(Boolean)
    .map(text => ({ text, easier }));
  return { steps };
};
