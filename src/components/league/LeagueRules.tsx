import { GROWTH_STAGES, LEAGUE_DEMOTE_BOTTOM, LEAGUE_DEMOTE_MIN_PLAYERS, LEAGUE_PROMOTE_TOP } from '../../constants';

// 리그 안내 항목. XP·티어 규칙은 여기 한 곳에만 둔다(앱 사용법 시트는 이 화면으로 연결).
// 에너지 규칙은 에너지 시트(EnergyShopContent)에만 둔다.
// 티어 이름·기준은 리그 화면과 같은 GROWTH_STAGES에서 만든다(이름이 따로 놀지 않게)
const RULES = [
  { title: '주간 순위', desc: '이번 주에 얻은 XP로 같은 등급끼리 겨루는 거야. 매주 월요일 0시에 끝나고 새 판이 열려. 내 자리, 올려봐야지.' },
  { title: '승급', desc: `한 주가 끝났을 때 내 등급 리그에서 ${LEAGUE_PROMOTE_TOP}위 안에 들면 다음 주에 다음 등급 리그로 올라가. 올라가면 앱에 들어올 때 알려줄게. 자랑할 타이밍이지.` },
  { title: '강등', desc: `내 등급 리그 참여자가 ${LEAGUE_DEMOTE_MIN_PLAYERS}명 이상이면 하위 ${LEAGUE_DEMOTE_BOTTOM}명은 다음 주에 한 단계 내려가. 그 주에 XP를 얻지 않으면 순위에 들지 않아 등급이 그대로야.` },
  { title: '리그 티어', desc: `${GROWTH_STAGES.map(s => s.name).join(' → ')}. 시작은 모두 ${GROWTH_STAGES[0].name}. 지금 등급은 리그 화면의 컬러 그림이야. 위로 갈 자리는 많지.` },
  { title: 'XP 획득', desc: '새 용어 1 · 퀴즈 정답 2 · 출석 3 · 미션 보상 수령 5 XP. 학습으로만 쌓여. 내 기록은 공부로 쌓지.' },
];

export const LeagueRules = () => (
  // 같은 카드 3개 대신 제목 + 본문을 구분선으로 나눈다
  <div className="flex flex-col">
    {RULES.map((item, i) => (
      <div key={item.title} className="border-b border-[var(--color-line)] py-4 last:border-0 anim-fade-up" style={{ '--i': i } as React.CSSProperties}>
        <p className="text-sm font-bold text-[var(--color-ink)] mb-1!">{item.title}</p>
        <p className="text-sm text-[var(--color-ink-3)] leading-relaxed break-keep">{item.desc}</p>
      </div>
    ))}
  </div>
);
