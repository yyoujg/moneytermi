import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAppContext } from '../context/AppContext';
import { useAuth } from '../hooks/useAuth';
import { getGuestClient, supabase } from '../lib/supabase';
import { toDateStr } from '../lib/date';
import { fetchDayImages, fetchMonthScraps, monthGrid, type Scrap } from '../lib/scraps';
import { ChevronLeft, ChevronRight } from '../components/ui/OtterIcons';
import { ActionButton } from '../components/ui/ActionButton';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const FIELDS = [['WHAT', 'what'], ['WHY', 'why'], ['SO WHAT', 'so_what']] as const;

const ScrapScreen = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { allWords } = useAppContext();
  const { profileId, guestToken } = useAuth();
  const db = useMemo(() => guestToken ? getGuestClient(guestToken) : supabase, [guestToken]);
  const today = toDateStr();
  const selected = searchParams.get('date') ?? today;
  const [month, setMonth] = useState(() => ({ y: Number(selected.slice(0, 4)), m: Number(selected.slice(5, 7)) - 1 }));
  const [loaded, setLoaded] = useState<{ key: string; rows: Scrap[]; failed: boolean } | null>(null);
  const [images, setImages] = useState<Record<string, string>>({});

  const grid = monthGrid(month.y, month.m);
  const days = grid.filter((d): d is string => d !== null);
  const from = days[0];
  const to = days[days.length - 1];

  useEffect(() => {
    if (!profileId) return;
    let cancelled = false;
    fetchMonthScraps(db, profileId, from, to)
      .then(rows => { if (!cancelled) setLoaded({ key: from, rows, failed: false }); })
      .catch(() => { if (!cancelled) setLoaded({ key: from, rows: [], failed: true }); });
    return () => { cancelled = true; };
  }, [db, profileId, from, to]);

  const scraps = loaded?.key === from ? loaded.rows : null;
  const failed = loaded?.key === from && loaded.failed;
  const dayScraps = (scraps ?? []).filter(s => s.scrap_date === selected);
  const hasDay = dayScraps.length > 0;
  useEffect(() => {
    if (!profileId || !hasDay) return;
    let cancelled = false;
    fetchDayImages(db, profileId, selected)
      .then(map => { if (!cancelled) setImages(prev => ({ ...prev, ...map })); })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [db, profileId, selected, hasDay]);

  const scrapDates = new Set((scraps ?? []).map(s => s.scrap_date));
  const wordById = useMemo(() => new Map(allWords.map(w => [w.id, w])), [allWords]);
  const isThisMonth = `${month.y}-${String(month.m + 1).padStart(2, '0')}` === today.slice(0, 7);
  const shiftMonth = (delta: number) => setMonth(({ y, m }) => ({ y: m + delta < 0 ? y - 1 : m + delta > 11 ? y + 1 : y, m: (m + delta + 12) % 12 }));
  const [, sm, sd] = selected.split('-').map(Number);

  return (
    <div className="scrap-screen flex flex-col h-full pb-nav overflow-y-auto [&::-webkit-scrollbar]:hidden">
      <header className="scrap-header">
        <h1 className="type-page-title">경제신문 스크랩</h1>
        <p className="type-supporting">기사 하나를 골라 WHAT, WHY, SO WHAT으로 정리해</p>
      </header>

      <section className="scrap-calendar card-surface" aria-label="스크랩 달력">
        <div className="scrap-calendar-head">
          <button type="button" aria-label="이전 달" className="scrap-month-button" onClick={() => shiftMonth(-1)}><ChevronLeft size={20} aria-hidden="true" /></button>
          <h2 className="type-section-title">{month.y}년 {month.m + 1}월</h2>
          <button type="button" aria-label="다음 달" className="scrap-month-button" disabled={isThisMonth} onClick={() => shiftMonth(1)}><ChevronRight size={20} aria-hidden="true" /></button>
        </div>
        <div className="scrap-calendar-grid" aria-hidden="true">
          {WEEKDAYS.map(w => <span key={w} className="scrap-weekday">{w}</span>)}
        </div>
        <div className="scrap-calendar-grid">
          {grid.map((date, i) => date === null ? <span key={`blank-${i}`} /> : (
            <button
              key={date}
              type="button"
              className="scrap-day"
              data-scrapped={scrapDates.has(date) || undefined}
              data-today={date === today || undefined}
              aria-pressed={date === selected}
              aria-label={`${Number(date.slice(8))}일${scrapDates.has(date) ? ', 스크랩 있음' : ''}`}
              disabled={date > today}
              onClick={() => setSearchParams({ date }, { replace: true })}
            >
              {Number(date.slice(8))}
            </button>
          ))}
        </div>
      </section>

      <section className="scrap-day-section" aria-label={`${sm}월 ${sd}일 스크랩`}>
        <h2 className="type-section-title">{sm}월 {sd}일</h2>
        {scraps === null && <p className="type-supporting" role="status">불러오는 중</p>}
        {failed && <p className="type-supporting" role="alert">스크랩을 불러오지 못했어. 잠시 후 다시 열어 줘</p>}
        {scraps !== null && !failed && !hasDay && (
          <p className="scrap-empty type-supporting">{selected === today ? '오늘은 아직 스크랩이 없어' : '이날은 스크랩이 없어'}</p>
        )}
        {dayScraps.map(scrap => (
          <article key={scrap.id} className="scrap-item card-surface">
            {images[scrap.id]
              ? <img src={images[scrap.id]} alt="스크랩한 기사 캡처" className="scrap-item-image" />
              : <div className="scrap-item-image scrap-item-image-empty" aria-hidden="true" />}
            <dl className="scrap-item-fields">
              {FIELDS.map(([label, key]) => (
                <div key={key}>
                  <dt>{label}</dt>
                  <dd>{scrap[key]}</dd>
                </div>
              ))}
            </dl>
            {scrap.word_ids.length > 0 && (
              <ul className="scrap-chips" aria-label="모르는 단어">
                {scrap.word_ids.map(id => wordById.get(id)).filter(w => !!w).map(word => (
                  <li key={word.id}>
                    <button type="button" className="scrap-chip" onClick={() => navigate('/word-card', { state: { words: [word], index: 0, backPath: `/scrap?date=${selected}` } })}>{word.word}</button>
                  </li>
                ))}
              </ul>
            )}
          </article>
        ))}
        <ActionButton fullWidth size="lg" onClick={() => navigate('/scrap/new')}>오늘 기사 스크랩하기</ActionButton>
      </section>
    </div>
  );
};

export default ScrapScreen;
