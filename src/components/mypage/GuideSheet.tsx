import { BottomSheet } from '@toss/tds-mobile';
import { useNavigate } from 'react-router-dom';

// 규칙(XP·티어·에너지 수치)은 여기 적지 않는다. 리그 안내·에너지 시트 한 곳에만 두고 이곳은 어디서 보는지만 알려준다
const FAQ_ITEMS: { q: string; a: string; link?: { label: string; to: string } }[] = [
  { q: '아는 척, 어디서부터 시작해?', a: '주제를 고르고 용어 하나부터 접수해. 퀴즈로 실력을 보이고, 헷갈린 건 복습으로 잡으면 되지.' },
  { q: '에너지는 어디에 써?', a: '코스의 단계를 하나 끝낼 때마다 1씩 써. 0이 되면 새로 시작할 수 없어. 남은 양과 충전 방법은 주제 화면 위쪽 에너지를 눌러봐.' },
  { q: '리그 순위, 어떻게 올라가?', a: '이번 주에 모은 XP로 내 순위가 정해져. 내 자리 올리는 법과 등급 기준은 리그 안내에서 확인해 봐.', link: { label: '리그 안내 보기', to: '/league/rules' } },
  { q: '복습은 언제 다시 나와?', a: '헷갈린 용어부터 다시 잡아보자. 맞힌 용어는 점점 긴 간격으로 나와. 아는 건 오래 가져가야지.' },
  { q: '내 학습 기록은 어디에 있어?', a: '내 기록은 토스 계정에 저장돼. 앱을 다시 깔거나 기기를 바꿔도 이어서 배울 수 있어.' },
];

export const GuideSheet = ({ open, onClose }: { open: boolean; onClose: () => void }) => {
  const navigate = useNavigate();
  return (
    <BottomSheet open={open} onDimmerClick={onClose} header={<span className="sheet-title">앱 사용법</span>}>
      <div className="px-5 pb-6 flex flex-col">
        {FAQ_ITEMS.map((item, i) => (
          <div key={item.q} className="py-4 border-b border-[var(--color-line)] last:border-0 anim-fade-up" style={{ '--i': i } as React.CSSProperties}>
            <p className="text-sm font-bold text-[var(--color-ink)] mb-1!">{item.q}</p>
            <p className="text-sm text-[var(--color-ink-3)] leading-relaxed break-keep">{item.a}</p>
            {item.link && (
              <button type="button" onClick={() => { onClose(); navigate(item.link!.to); }}
                className="mt-2 min-h-[44px] text-sm font-semibold text-[var(--color-accent-foreground)] active:opacity-60">
                {item.link.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </BottomSheet>
  );
};
