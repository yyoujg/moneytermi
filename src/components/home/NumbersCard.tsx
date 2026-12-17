import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppContext } from '../../context/AppContext';
import { economicNumbers, formatIndicator, useLatestValues, FEATURED_KEYS } from '../../lib/economicNumbers';
import { logClick } from '../../lib/analytics';
import { ChevronRight } from '../ui/OtterIcons';

// 홈에서 대표 지표 세 개를 보여 주고 누르면 경제 수치 페이지로 간다
export const NumbersCard = () => {
  const navigate = useNavigate();
  const { allWords } = useAppContext();
  const featured = useMemo(() => economicNumbers(allWords ?? []).indicators.filter(indicator => FEATURED_KEYS.includes(indicator.key))
    .sort((a, b) => FEATURED_KEYS.indexOf(a.key) - FEATURED_KEYS.indexOf(b.key)), [allWords]);
  const values = useLatestValues(featured);
  return (
    <button type="button" className="home-numbers-card" onClick={() => { logClick('home_numbers_click'); navigate('/numbers'); }}>
      <span className="home-numbers-heading">
        <span className="home-numbers-title">경제 수치 한눈에</span>
        <ChevronRight size={16} aria-hidden="true" />
      </span>
      {featured.length > 0 && (
        <span className="home-numbers-values">
          {featured.map(indicator => {
            const latest = values[indicator.key];
            return (
              <span key={indicator.key} className="home-numbers-item">
                <span className="home-numbers-name">{indicator.name}</span>
                <strong>{latest ? formatIndicator(indicator, latest) : '-'}</strong>
              </span>
            );
          })}
        </span>
      )}
    </button>
  );
};
