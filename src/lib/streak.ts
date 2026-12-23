import { toDateStr } from './date';

// 연속 출석일. 오늘부터 하루씩 거슬러 올라가며 끊기는 날까지 센다(KST 기준, toDateStr).
export const calcStreak = (attendanceDates: string[], today: Date = new Date()): number => {
  const s = new Set(attendanceDates);
  let count = 0;
  for (let i = 0; i < 365; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    if (!s.has(toDateStr(d))) break;
    count++;
  }
  return count;
};

export type WeekDay = {
  label: string;
  dateStr: string;
  attended: boolean;
  isToday: boolean;
  isFuture: boolean;
};

const LABELS = ['월', '화', '수', '목', '금', '토', '일'];

// 이번 주(월~일) 7칸. WeeklyBarChart와 같은 월요일 기준.
export const weekDays = (attendanceDates: string[], today: Date = new Date()): WeekDay[] => {
  const s = new Set(attendanceDates);
  // 요일은 기기 시간대가 아니라 KST로 센다(출석 날짜 문자열이 KST라서)
  const dow = new Date(today.getTime() + 9 * 60 * 60 * 1000).getUTCDay();
  const mondayOffset = dow === 0 ? -6 : 1 - dow;
  const todayIdx = dow === 0 ? 6 : dow - 1;

  return LABELS.map((label, i) => {
    const dateStr = toDateStr(new Date(today.getTime() + (mondayOffset + i) * 24 * 60 * 60 * 1000));
    return { label, dateStr, attended: s.has(dateStr), isToday: i === todayIdx, isFuture: i > todayIdx };
  });
};

// 특별히 크게 축하하는 연속 일수. 정확히 그 날에만 (7일째 하루) 마일스톤 화면을 띄운다.
const MILESTONES: Record<number, string> = {
  7: '일주일? 벌써 접수.', 14: '2주째. 이게 내 루틴.', 30: '한 달째. 꾸준함도 실력이지.', 50: '50일째. 내가 이 정도야.', 100: '100일째. 이쯤 되면 인정이지.',
};
export const streakMilestone = (streak: number): string | null => MILESTONES[streak] ?? null;

export const streakMessage = (streak: number): string => {
  if (streak >= 30) return '한 달을 꽉 채웠어. 이제 습관이라고 불러도 되겠지?';
  if (streak >= 14) return '2주째 이어 가는 중이야. 꾸준함도 실력이지.';
  if (streak >= 7) return '일주일을 꽉 채웠어. 다음 주도 문제없겠는데?';
  if (streak >= 3) return '하루씩 쌓은 기록이 벌써 이만큼이야.';
  if (streak >= 2) return '이틀째 이어졌어. 내일이면 사흘이야.';
  return '첫날을 채웠어. 내일 오면 이틀 연속이야.';
};
