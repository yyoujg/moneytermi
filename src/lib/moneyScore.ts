import type { Course } from '../types';

export const MONEY_SCORE_MAX = 160;

// 난이도마다 익힌 용어 비율만큼 점수를 준다(합 160). TESAT 코스는 다른 난이도에 있는 용어라 따로 세지 않는다.
const LEVEL_POINTS: Record<string, number> = { 기초: 30, 중급: 50, 고급: 50, 심화: 30 };

export const MONEY_SCORE_BANDS = [
  { from: 0, to: 9, name: '기초 1', ability: '자주 듣는 경제 용어.' },
  { from: 10, to: 19, name: '기초 2', ability: '물가, 금리 같은 기본 용어의 뜻.' },
  { from: 20, to: 29, name: '기초 3', ability: '생활 속 돈 이야기에 쓰이는 용어.' },
  { from: 30, to: 59, name: '중급 1', ability: '경제 뉴스 제목의 의미.' },
  { from: 60, to: 79, name: '중급 2', ability: '경제 기사의 원인과 결과.' },
  { from: 80, to: 99, name: '고급 1', ability: '정책과 시장이 움직이는 이유.' },
  { from: 100, to: 114, name: '고급 2', ability: '경제 지표 해석과 의견.' },
  { from: 115, to: 129, name: '고급 3', ability: '깊이 있는 경제 기사 대부분.' },
  { from: 130, to: 160, name: '심화', ability: '전문 용어와 이론의 미묘한 차이.' },
];

export const moneyScore = (courses: Pick<Course, 'level' | 'words'>[], knownIds: Set<number>) => {
  let raw = 0;
  for (const [level, points] of Object.entries(LEVEL_POINTS)) {
    const ids = new Set(courses.filter(course => course.level === level).flatMap(course => course.words.map(word => word.id)));
    if (ids.size > 0) raw += points * [...ids].filter(id => knownIds.has(id)).length / ids.size;
  }
  const score = Math.floor(raw + 1e-9);
  const index = MONEY_SCORE_BANDS.findIndex(band => score <= band.to);
  return { score, band: MONEY_SCORE_BANDS[index], next: MONEY_SCORE_BANDS[index + 1] ?? null };
};
