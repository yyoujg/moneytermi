import { expect, it } from 'vitest';
import { plainContent, plainText } from './plain-style.mjs';

it.each([
  ['돈을 나누는 방식이야.', '돈을 나누는 방식.'],
  ['두 값의 차이야.', '두 값의 차이.'],
  ['생산이 늘어나. 그래서 가격이 낮아져.', '생산이 늘어남. 그래서 가격이 낮아짐.'],
  ['맞아. 100은 50의 2배야.', '정답. 100은 50의 2배.'],
  ['주식을 팔아.', '주식을 파는 것.'],
  ['돌려받을 수 있지.', '돌려받을 수 있음.'],
  ['미리 샀거든.', '미리 샀기 때문.'],
  ['다른 것을 포기해야 해(기회비용).', '다른 것을 포기해야 함(기회비용).'],
  ['값이 오른대.', '값이 오른다고 함.'],
])('반말 말끝을 명사형으로 바꾼다: %s', (before, after) => expect(plainText(before)).toBe(after));

it.each(['몇 켤레일까?', '가격이 오른다.', '두 회사 사이의 거래.', '경제 분야.'])('반말이 아닌 말은 그대로 둔다: %s', text => expect(plainText(text)).toBe(text));

it('문제와 힌트의 부탁하는 말은 행동 이름으로 바꾼다', () => {
  expect(plainText('알맞은 답을 골라 줘.', true)).toBe('알맞은 답을 고르기.');
});

it('채점에 쓰는 값과 원본 객체는 바꾸지 않는다', () => {
  const source = { word: '모아.', visuals: [{ type: 'blank', sentence: '[[1]]야.', options: ['팔아.'], blanks: [{ answer: '줄어.', accept: ['늘어.'] }] }, { type: 'quiz', options: ['가격이 내려가.'] }] };
  const result = plainContent(source);
  expect(result.word).toBe('모아.');
  expect(result.visuals[0]).toEqual({ ...source.visuals[0], sentence: '[[1]].' });
  expect(result.visuals[1].options).toEqual(['가격이 내려감.']);
  expect(source.visuals[1].options).toEqual(['가격이 내려가.']);
});
