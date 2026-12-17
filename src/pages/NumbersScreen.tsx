import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Word } from '../types';
import { useAppContext } from '../context/AppContext';
import { economicNumbers, formatIndicator, formatMonth, useLatestValues, FEATURED_KEYS } from '../lib/economicNumbers';
import { openExternalUrl } from '../lib/external';
import { logClick } from '../lib/analytics';
import { ChevronRight } from '../components/ui/OtterIcons';
import './NumbersScreen.css';

const NumbersScreen = () => {
  const navigate = useNavigate();
  const { allWords } = useAppContext();
  const { indicators, facts } = useMemo(() => {
    const all = economicNumbers(allWords);
    const rank = (key: string) => { const i = FEATURED_KEYS.indexOf(key); return i < 0 ? FEATURED_KEYS.length : i; };
    return { ...all, indicators: [...all.indicators].sort((a, b) => rank(a.key) - rank(b.key)) };
  }, [allWords]);
  const values = useLatestValues(indicators);
  const loaded = indicators.filter(indicator => indicator.key in values);
  const shown = indicators.filter(indicator => values[indicator.key] !== null);

  const openWord = (word: Word) => {
    logClick('numbers_word_click', { word_id: word.id });
    navigate('/word-card', { state: { words: [word], index: 0, backPath: '/numbers' } });
  };

  return (
    <div className="numbers-screen flex h-full flex-col overflow-y-auto pb-nav [&::-webkit-scrollbar]:hidden">
      <header className="numbers-header">
        <h1 className="type-page-title">경제 수치 한눈에</h1>
        <p className="type-supporting">숫자를 누르면 그 용어를 배울 수 있어요.</p>
      </header>

      {facts.length > 0 && (
        <section className="numbers-section" aria-labelledby="numbers-facts-title">
          <h2 id="numbers-facts-title" className="numbers-section-title">법으로 정한 값</h2>
          {facts.map(fact => (
            <div key={fact.title} className="numbers-fact" data-numbers-fact>
              <button type="button" className="numbers-row" onClick={() => openWord(fact.word)}>
                <span className="numbers-name">{fact.title}</span>
                <strong className="numbers-value">{fact.value}</strong>
                <ChevronRight size={16} aria-hidden="true" />
              </button>
              {fact.caption && <p className="type-caption numbers-fact-caption">{fact.caption}</p>}
              {fact.source && (
                <button type="button" className="numbers-source" onClick={() => { logClick('numbers_source_click', { word_id: fact.word.id }); void openExternalUrl(fact.source!.url); }}>
                  근거 보기: {fact.source.label}
                </button>
              )}
            </div>
          ))}
        </section>
      )}

      {indicators.length > 0 && (
        <section className="numbers-section" aria-labelledby="numbers-stats-title" aria-busy={loaded.length < indicators.length}>
          <h2 id="numbers-stats-title" className="numbers-section-title">한국은행 최신 발표</h2>
          <ul className="numbers-list">
            {shown.map(indicator => {
              const latest = values[indicator.key];
              return (
                <li key={indicator.key}>
                  <button type="button" className="numbers-row" onClick={() => openWord(indicator.word)}>
                    <span className="numbers-name">{indicator.name}</span>
                    <span className="numbers-figure">
                      {latest
                        ? <><strong className="numbers-value">{formatIndicator(indicator, latest)}</strong><span className="type-caption">{formatMonth(latest.time)} 기준</span></>
                        : <span className="numbers-loading" aria-label="불러오는 중" />}
                    </span>
                    <ChevronRight size={16} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
          {loaded.length === indicators.length && shown.length === 0 && (
            <p className="type-supporting">통계를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.</p>
          )}
          <p className="type-caption">출처: 한국은행 경제통계시스템(ECOS)</p>
        </section>
      )}
    </div>
  );
};

export default NumbersScreen;
