import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { BottomSheet } from '@toss/tds-mobile';
import { useAppContext } from '../context/AppContext';
import { useAuth } from '../hooks/useAuth';
import { getGuestClient, supabase } from '../lib/supabase';
import { toDateStr } from '../lib/date';
import { deleteScrap, fetchDayScrap, fetchScrapCount, fetchScrapDates, monthGrid, SCRAP_GOAL, splitByWords, type Scrap } from '../lib/scraps';
import { Check, ChevronLeft, ChevronRight } from '../components/ui/OtterIcons';
import { ActionButton } from '../components/ui/ActionButton';
import { PinchImage } from '../components/PinchImage';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const FIELDS = [
  ['WHAT', 'what', '무슨 일이 있었어?'],
  ['WHY', 'why', '왜 그런 일이 생겼을까?'],
  ['SO WHAT', 'so_what', '나와 경제에 어떤 영향이 있을까?'],
] as const;
// ponytail: 글자 수로 접기 여부를 정한다. 실제 줄 수 측정은 필요해지면
const LONG_ARTICLE = 180;

const ScrapScreen = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { allWords } = useAppContext();
  const { profileId, guestToken } = useAuth();
  const db = useMemo(() => guestToken ? getGuestClient(guestToken) : supabase, [guestToken]);
  const today = toDateStr();
  const selected = searchParams.get('date') ?? today;
  const [month, setMonth] = useState(() => ({ y: Number(selected.slice(0, 4)), m: Number(selected.slice(5, 7)) - 1 }));
  const [dates, setDates] = useState<{ key: string; list: string[]; failed: boolean } | null>(null);
  const [day, setDay] = useState<{ key: string; scrap: Scrap | null } | null>(null);
  const [count, setCount] = useState<number | null>(null);
  const [reload, setReload] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(false);
  const [expandedDate, setExpandedDate] = useState('');

  const grid = monthGrid(month.y, month.m);
  const days = grid.filter((d): d is string => d !== null);
  const from = days[0];
  const to = days[days.length - 1];

  useEffect(() => {
    if (!profileId) return;
    let cancelled = false;
    fetchScrapCount(db, profileId).then(n => { if (!cancelled) setCount(n); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [db, profileId, reload]);

  useEffect(() => {
    if (!profileId) return;
    let cancelled = false;
    fetchScrapDates(db, profileId, from, to)
      .then(list => { if (!cancelled) setDates({ key: from, list, failed: false }); })
      .catch(() => { if (!cancelled) setDates({ key: from, list: [], failed: true }); });
    return () => { cancelled = true; };
  }, [db, profileId, from, to, reload]);

  const monthDates = dates?.key === from ? dates.list : null;
  const failed = dates?.key === from && dates.failed;
  const scrapDates = new Set(monthDates ?? []);
  const selectedInMonth = selected >= from && selected <= to;
  const hasDay = selectedInMonth && scrapDates.has(selected);

  useEffect(() => {
    if (!profileId || !hasDay) return;
    let cancelled = false;
    fetchDayScrap(db, profileId, selected)
      .then(scrap => { if (!cancelled) setDay({ key: selected, scrap }); })
      .catch(() => { if (!cancelled) setDay({ key: selected, scrap: null }); });
    return () => { cancelled = true; };
  }, [db, profileId, selected, hasDay]);

  const scrap = hasDay && day?.key === selected ? day.scrap : null;
  const wordById = useMemo(() => new Map(allWords.map(w => [w.id, w])), [allWords]);
  const scrapWords = useMemo(() => (scrap?.word_ids ?? []).map(id => wordById.get(id)).filter(w => w !== undefined), [scrap, wordById]);
  const openWord = (word: (typeof allWords)[number]) => navigate('/word-card', { state: { words: [word], index: 0, backPath: `/scrap?date=${selected}` } });
  const isThisMonth = `${month.y}-${String(month.m + 1).padStart(2, '0')}` === today.slice(0, 7);
  const shiftMonth = (delta: number) => setMonth(({ y, m }) => ({ y: m + delta < 0 ? y - 1 : m + delta > 11 ? y + 1 : y, m: (m + delta + 12) % 12 }));
  const [, sm, sd] = selected.split('-').map(Number);
  const removeScrap = async () => {
    if (!scrap || !profileId) return;
    setDeleting(true);
    try {
      await deleteScrap(db, profileId, scrap.id);
      setConfirmDelete(false);
      setDeleteFailed(false);
      setReload(n => n + 1);
    } catch {
      setDeleteFailed(true);
    }
    setDeleting(false);
  };
  const doneToday = today.slice(0, 7) === from.slice(0, 7) && scrapDates.has(today);
  const isLong = (scrap?.article_text.length ?? 0) > LONG_ARTICLE;
  const expanded = expandedDate === selected;

  return (
    <div className="scrap-screen flex flex-col h-full pb-nav overflow-y-auto [&::-webkit-scrollbar]:hidden">
      <header className="scrap-header">
        <h1 className="type-page-title">경제신문 스크랩</h1>
        <p className="type-supporting">하루 기사 하나를 WHAT, WHY, SO WHAT으로 정리해</p>
      </header>

      <section className="scrap-archive card-surface" aria-label="스크랩 아카이브">
        {count !== null && (
          <>
            <div className="scrap-archive-head">
              <span>아카이브</span>
              <strong>{Math.min(count, SCRAP_GOAL)}/{SCRAP_GOAL}</strong>
            </div>
            <div className="scrap-archive-bar" role="progressbar" aria-valuemin={0} aria-valuemax={SCRAP_GOAL} aria-valuenow={Math.min(count, SCRAP_GOAL)} aria-label="30개 모으기">
              <span style={{ width: `${Math.min(count, SCRAP_GOAL) / SCRAP_GOAL * 100}%` }} />
            </div>
          </>
        )}
        {doneToday ? (
          <p className="scrap-archive-done"><Check size={16} aria-hidden="true" />오늘 스크랩 완료. 내일 기사도 내가 접수하지</p>
        ) : (
          <ActionButton fullWidth size="lg" onClick={() => navigate('/scrap/new')}>오늘 기사 스크랩하기</ActionButton>
        )}
      </section>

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
        <div className="scrap-day-head">
          <h2 className="type-section-title">{sm}월 {sd}일</h2>
          {scrap && (
            <div className="scrap-day-actions">
              <button type="button" onClick={() => navigate(`/scrap/new?edit=${selected}`)}>수정</button>
              <button type="button" onClick={() => { setDeleteFailed(false); setConfirmDelete(true); }}>삭제</button>
            </div>
          )}
        </div>
        {failed && <p className="type-supporting" role="alert">스크랩을 불러오지 못했어. 잠시 후 다시 열어 줘</p>}
        {selectedInMonth && monthDates === null && !failed && <p className="type-supporting" role="status">불러오는 중</p>}
        {selectedInMonth && monthDates !== null && !hasDay && !failed && (
          <p className="scrap-empty type-supporting">{selected === today ? '오늘은 아직 스크랩이 없어' : '이날은 스크랩이 없어'}</p>
        )}
        {hasDay && !scrap && <p className="type-supporting" role="status">불러오는 중</p>}
        {scrap && (
          <article className="scrap-item card-surface">
            {scrap.article_title && (
              <h3 className="scrap-article-title">
                {splitByWords(scrapWords, scrap.article_title).map((part, i) => part.word
                  ? <button key={i} type="button" className="scrap-article-link" onClick={() => openWord(part.word!)}>{part.text}</button>
                  : part.text)}
              </h3>
            )}
            {scrap.images.length > 0 && (
              <div className="scrap-images">
                {scrap.images.map((src, i) => <PinchImage key={i} src={src} alt={`스크랩한 기사 캡처 ${i + 1}`} />)}
              </div>
            )}
            {/* 모르는 단어로 넣은 용어는 본문에 밑줄, 누르면 그 단어 카드 */}
            {scrap.article_text && (
              <div className="scrap-article">
                <p className="scrap-article-view" data-collapsed={(isLong && !expanded) || undefined}>
                  {splitByWords(scrapWords, scrap.article_text).map((part, i) => part.word
                    ? <button key={i} type="button" className="scrap-article-link" onClick={() => openWord(part.word!)}>{part.text}</button>
                    : part.text)}
                </p>
                {isLong && (
                  <button type="button" className="scrap-article-toggle" aria-expanded={expanded} onClick={() => setExpandedDate(expanded ? '' : selected)}>
                    {expanded ? '본문 접기' : '본문 펼치기'}
                  </button>
                )}
              </div>
            )}
            <dl className="scrap-chain">
              {FIELDS.map(([label, key, question]) => (
                <div key={key} className="scrap-chain-step" data-filled>
                  <dt className="scrap-chain-label"><b>{label}</b><span>{question}</span></dt>
                  <dd>{scrap[key]}</dd>
                </div>
              ))}
            </dl>
            {scrapWords.length > 0 && (
              <div className="scrap-words">
                <p className="scrap-words-title">모르는 단어 {scrapWords.length}개</p>
                <ul className="scrap-chips" aria-label="모르는 단어">
                  {scrapWords.map(word => (
                    <li key={word.id}>
                      <button type="button" className="scrap-chip" onClick={() => openWord(word)}>{word.word}</button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </article>
        )}
        <BottomSheet open={confirmDelete} onDimmerClick={() => !deleting && setConfirmDelete(false)}
          header={<span className="sheet-title">이 스크랩을 삭제할까?</span>}>
          <div className="scrap-sheet-body">
            <p className="type-supporting">사진, 세 줄 정리, 단어가 모두 지워지고 되돌릴 수 없어. 단어장에 넣은 단어는 그대로 남아</p>
            {deleteFailed && <p className="scrap-error" role="alert">삭제하지 못했어. 잠시 후 다시 눌러 줘</p>}
            <div className="scrap-item-actions">
              <ActionButton tone="secondary" size="lg" disabled={deleting} onClick={() => setConfirmDelete(false)}>취소</ActionButton>
              <ActionButton size="lg" disabled={deleting} onClick={() => void removeScrap()}>{deleting ? '삭제하는 중' : '삭제하기'}</ActionButton>
            </div>
          </div>
        </BottomSheet>
      </section>
    </div>
  );
};

export default ScrapScreen;
