import { BottomSheet } from '@toss/tds-mobile';
import { useNavigate } from 'react-router-dom';

// 규칙(XP·티어·에너지 수치)은 여기 적지 않는다. 리그 안내·에너지 시트 한 곳에만 두고 이곳은 어디서 보는지만 알려준다
const FAQ_ITEMS: { q: string; a: string; link?: { label: string; to: string } }[] = [
  { q: '학습 시작', a: '주제 고르기, 용어 학습, 퀴즈, 복습 순서로 진행.' },
  { q: '에너지', a: '단계를 하나 끝낼 때마다 1 사용. 0이면 새 단계 시작 불가. 충전은 주제 화면 위쪽 에너지에서 가능.' },
  { q: '리그 순위', a: '이번 주에 모은 XP 기준.', link: { label: '리그 안내 보기', to: '/league/rules' } },
  { q: '복습 시기', a: '틀린 용어는 빨리, 맞힌 용어는 점점 긴 간격으로 다시 출제.' },
  { q: '학습 기록 저장', a: '토스 계정에 저장. 앱을 다시 설치하거나 기기를 바꿔도 유지.' },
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
