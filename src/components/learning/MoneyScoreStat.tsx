import { useMemo, useState } from 'react';
import { BottomSheet } from '@toss/tds-mobile';
import { useAppContext } from '../../context/AppContext';
import { MONEY_SCORE_BANDS, MONEY_SCORE_MAX, moneyScore } from '../../lib/moneyScore';
import './MoneyScoreStat.css';

export const MoneyScoreStat = () => {
  const { courses, knownIds } = useAppContext();
  const [open, setOpen] = useState(false);
  const { score, band, next } = useMemo(() => moneyScore(courses, knownIds), [courses, knownIds]);
  const end = next?.from ?? MONEY_SCORE_MAX;

  return (
    <>
      <button type="button" className="course-home-stat-button" aria-label={`머니 스코어 ${score}점, 설명 보기`} onClick={() => setOpen(true)}>
        <img src="/icons/stat/icon-score.svg" alt="" aria-hidden="true" width={20} height={20} data-stat-icon="score" />
        <strong aria-hidden="true">{score}</strong>
      </button>
      <BottomSheet open={open} onDimmerClick={() => setOpen(false)} header={<span className="sheet-title">머니 스코어</span>}>
        <div className="px-5 pb-6">
          <p className="money-score-value"><strong>{score}</strong><span>{band.name}</span></p>
          <p className="money-score-ability">{band.ability}</p>
          <div className="money-score-track" role="progressbar" aria-label="다음 단계까지 진행률" aria-valuemin={band.from} aria-valuemax={end} aria-valuenow={score}>
            <span style={{ width: `${(score - band.from) / (end - band.from) * 100}%` }} />
          </div>
          <p className="money-score-next">{next ? `${next.name}까지 ${next.from - score}` : score < MONEY_SCORE_MAX ? `만점까지 ${MONEY_SCORE_MAX - score}` : '모든 용어 완료.'}</p>
          <ol className="money-score-bands">
            {MONEY_SCORE_BANDS.map(item => (
              <li key={item.from} aria-current={item === band ? 'step' : undefined}>
                <span className="money-score-range">{item.from}~{item.to}</span>
                <div><strong>{item.name}</strong><p>{item.ability}</p></div>
              </li>
            ))}
          </ol>
        </div>
      </BottomSheet>
    </>
  );
};
