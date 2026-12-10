export const praiseForMission = ({ ready, completed }: { ready: number; completed: number }) => {
  if (ready > 0) return `보상 ${ready}개 대기 중. 내가 또 해냈지.`;
  if (completed > 0) return `미션 ${completed}개 접수. 내가 좀 꾸준하지.`;
  return '미션 하나쯤? 내 실력 좀 보여줄까.';
};

export const praiseForQuiz = ({ accuracy, maxCombo, total }: { accuracy: number; maxCombo: number; total: number }) => {
  if (total === 0) return '퀴즈가 열리면, 내 실력도 기록으로 남기지.';
  if (accuracy === 100) return `${total}문제 올클. 내가 괜히 당당하겠어?`;
  if (accuracy >= 80) return `정답률 ${accuracy}%. 남은 것까지 접수해 볼까.`;
  if (maxCombo >= 3) return `${maxCombo}문제 연속 정답. 내 흐름 좀 봐.`;
  return '이번 판은 몸풀기. 해설 보고 다시 보여주자.';
};

export const praiseForAnswer = (combo: number) => {
  if (combo >= 5) return `${combo}연속 정답. 이게 내 실력이야.`;
  if (combo >= 3) return '연속 정답. 내가 좀 하지?';
  return '정답. 이 정도쯤이야.';
};

export const praiseForReview = (correct: number, total: number) => {
  if (total === 0) return '복습할 용어가 생기면, 내가 다시 불러줄게.';
  if (correct === total) return '복습 올클. 기억력도 내가 좀 하지.';
  if (correct > 0) return `${correct}개 다시 챙겼어. 남은 것도 접수해 보자.`;
  return '오늘은 몸풀기. 다음 복습에서 보여주자.';
};
