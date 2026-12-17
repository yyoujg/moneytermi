export type AuthUser = {
  id: string;
  nickname: string;
  email?: string;
  isGuest: boolean;
  leagueTier: string;
};

export type AuthState = {
  user: AuthUser | null;
  accessToken: string | null;
  refreshToken: string | null;
  isAuthenticated: boolean;
};


export type Word = {
  id: number;
  word: string;
  meaning: string;
  detailedMeaning: string;
  newsExample: string;
  learningExample?: string;
  difficulty: 1 | 2 | 3;
  relatedWords?: string[];
  visuals?: WordVisual[];
  sources?: string[];
};

// 단어 설명용 그래프·표 (words.visuals jsonb). ecos는 한국은행 통계를 ecos-series 함수로 불러온다.
export type WordVisual =
  | { type: 'line'; title: string; caption?: string; unit?: string; x: string[]; series: { name: string; values: number[] }[] }
  | { type: 'table'; title: string; caption?: string; columns: string[]; rows: string[][] }
  // series가 있으면 여러 통계를 한 그래프에 겹친다(stat·item은 무시). scale은 표시 단위 환산(예: 십억 원 -> 조 원이면 0.001)
  | { type: 'ecos'; title: string; caption?: string; stat: string; item: string; cycle: 'M'; unit: string; months?: number; scale?: number;
      series?: { name: string; stat: string; item: string }[] }
  | { type: 'flow'; title: string; caption?: string; steps: string[] }
  | { type: 'text'; title: string; caption?: string; body: string }
  // 단어 카드에는 안 보이고 퀴즈에서만 쓰는 객관식 문제. answer는 options의 정답 번호(0부터)
  | { type: 'quiz'; q: string; options: string[]; answer: number; explanation?: string; lessonCheck?: true }
  // 스텝 학습 설명을 한 문장씩 이해 확인하며 보여 주는 튜터 단계. 없으면 detailed_meaning을 문장별로 쪼갠다
  | { type: 'tutor'; steps: TutorStep[]; flow?: string }
  // 법으로 정한 값처럼 통계 API가 없는 수치. 경제 수치 페이지에 근거 링크와 함께 보인다
  | { type: 'fact'; title: string; value: string; caption?: string; source?: { label: string; url: string } };

// easier: 모르겠어요를 누르면 보이는 쉬운 설명이나 숫자 예시. terms: 그 자리에서 푸는 용어 [용어, 풀이]
// check: 오개념 바로잡기나 표 뒤 확인 질문. 고르면 explanation을 보여 준다
export type TutorStep = {
  text: string;
  easier?: string;
  terms?: [string, string][];
  table?: { columns: string[]; rows: string[][] };
  check?: { q: string; options: string[]; answer: number; explanation: string };
};

export type Course = {
  id: string;
  level: string;
  title: string;
  description: string;
  category: string;
  words: Word[];
};

type MissionBase = {
  id: string;
  title: string;
  reward: number;
  current: number;
  target: number;
  isRewarded: boolean;
};

// 미션 종류는 서버 mission_defs가 정한다(고정 키 아님).
export type Mission = MissionBase & { sortOrder: number };
export type Missions = Record<string, Mission>;
