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
