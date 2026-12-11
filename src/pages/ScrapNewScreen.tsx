import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Device } from '@apps-in-toss/web-framework';
import { useAppContext } from '../context/AppContext';
import { useAuth } from '../hooks/useAuth';
import { getGuestClient, supabase } from '../lib/supabase';
import { toDateStr } from '../lib/date';
import { fetchScrapDates, MAX_IMAGES, saveScrap, shrinkImage } from '../lib/scraps';
import { ActionButton } from '../components/ui/ActionButton';
import { PinchImage } from '../components/PinchImage';
import { X } from '../components/ui/OtterIcons';
import type { Word } from '../types';

const FIELDS = [
  ['what', 'WHAT', '무슨 일이 있었어?'],
  ['why', 'WHY', '왜 그런 일이 생겼을까?'],
  ['so_what', 'SO WHAT', '나와 경제에 어떤 영향이 있을까?'],
] as const;
type FieldKey = typeof FIELDS[number][0];
const CHECKS = [
  'WHAT에 기사 속 사실만 한 문장으로 적었어',
  'WHY에 기사에 나온 원인을 적었어',
  'SO WHAT에 나와 경제에 미칠 영향을 내 말로 적었어',
];
const PRESSES = ['매일경제', '한국경제', '서울경제', '머니투데이', '이데일리', '파이낸셜뉴스', '헤럴드경제', '아시아경제'];

const isTossApp = () => !!(window as Window & { ReactNativeWebView?: unknown }).ReactNativeWebView;
const readFile = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(file);
});
const norm = (s: string) => s.replace(/\s/g, '').toLowerCase();

const ScrapNewScreen = () => {
  const navigate = useNavigate();
  const { allWords, viewedIds, setUnknownWords } = useAppContext();
  const { profileId, guestToken } = useAuth();
  const db = useMemo(() => guestToken ? getGuestClient(guestToken) : supabase, [guestToken]);
  const today = toDateStr();
  const fileRef = useRef<HTMLInputElement>(null);
  const [images, setImages] = useState<string[]>([]);
  const [press, setPress] = useState('');
  const [editionDate, setEditionDate] = useState(today);
  const [page, setPage] = useState('');
  const [text, setText] = useState<Record<FieldKey, string>>({ what: '', why: '', so_what: '' });
  const [words, setWords] = useState<Word[]>([]);
  const [requests, setRequests] = useState<string[]>([]);
  const [checks, setChecks] = useState(CHECKS.map(() => false));
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [doneToday, setDoneToday] = useState(false);

  useEffect(() => {
    if (!profileId) return;
    let cancelled = false;
    fetchScrapDates(db, profileId, today, today).then(list => { if (!cancelled) setDoneToday(list.length > 0); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [db, profileId, today]);

  const q = norm(query);
  const results = q ? allWords.filter(word => norm(word.word).includes(q)).slice(0, 8) : [];
  const canRequest = !!q && !allWords.some(word => norm(word.word) === q) && !requests.some(r => norm(r) === q) && requests.length < 10;
  const canSave = images.length > 0 && !!press.trim() && !!editionDate && FIELDS.every(([key]) => text[key].trim())
    && checks.every(Boolean) && !!profileId && !saving && !doneToday;

  const addImages = async (sources: string[]) => {
    try {
      const shrunk = await Promise.all(sources.map(shrinkImage));
      setImages(prev => [...prev, ...shrunk].slice(0, MAX_IMAGES));
      setError('');
    } catch {
      setError('사진을 읽지 못했어. 다른 사진을 골라 줘');
    }
  };

  const pickImages = async () => {
    if (!isTossApp()) return fileRef.current?.click();
    try {
      const photos = await Device.getPhotos({ maxCount: MAX_IMAGES - images.length, maxWidth: 1080, base64: true });
      await addImages(photos.map(p => p.dataUri.startsWith('data:') ? p.dataUri : `data:image/jpeg;base64,${p.dataUri}`));
    } catch {
      setError('사진첩 권한을 허용해야 기사를 올릴 수 있어');
    }
  };

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      await saveScrap(db, {
        p_press: press.trim(),
        p_edition_date: editionDate,
        p_page: page.trim(),
        p_images: images,
        p_what: text.what.trim(),
        p_why: text.why.trim(),
        p_so_what: text.so_what.trim(),
        p_word_ids: words.map(w => w.id),
        p_requests: requests,
      });
      // 새 단어는 '모르는 단어'로 단어장에 넣는다. AppContext가 word_progress 저장과 SRS 시드(내일 복습)를 맡는다
      const fresh = words.filter(w => !viewedIds.has(w.id));
      if (fresh.length > 0) setUnknownWords(prev => [...prev, ...fresh.filter(w => !prev.some(p => p.id === w.id))]);
      navigate(`/scrap?date=${today}`, { replace: true });
    } catch (e) {
      const duplicate = (e as { code?: string } | null)?.code === '23505';
      setError(duplicate ? '오늘은 이미 스크랩했어. 내일 또 만나' : '저장하지 못했어. 잠시 후 다시 눌러 줘');
      if (duplicate) setDoneToday(true);
      setSaving(false);
    }
  };

  if (doneToday && !saving) {
    return (
      <div className="scrap-screen flex flex-col h-full">
        <header className="scrap-header">
          <h1 className="type-page-title">기사 스크랩하기</h1>
          <p className="type-supporting">스크랩은 하루에 하나야. 오늘 스크랩은 이미 끝났어</p>
        </header>
        <ActionButton fullWidth size="lg" onClick={() => navigate(`/scrap?date=${today}`, { replace: true })}>오늘 스크랩 보기</ActionButton>
      </div>
    );
  }

  return (
    <div className="scrap-screen flex flex-col h-full overflow-y-auto [&::-webkit-scrollbar]:hidden">
      <header className="scrap-header">
        <h1 className="type-page-title">기사 스크랩하기</h1>
        <p className="type-supporting">박스와 밑줄 표시를 끝낸 캡처를 올려 줘</p>
      </header>

      <section className="scrap-form-section" aria-labelledby="scrap-image-title">
        <h2 id="scrap-image-title" className="type-section-title">1. 기사 캡처 ({images.length}/{MAX_IMAGES})</h2>
        <input ref={fileRef} type="file" accept="image/*" multiple hidden aria-label="기사 사진 파일"
          onChange={event => {
            const files = [...(event.target.files ?? [])].slice(0, MAX_IMAGES - images.length);
            event.target.value = '';
            if (files.length) void Promise.all(files.map(readFile)).then(addImages);
          }} />
        {images.length > 0 && (
          <ul className="scrap-thumbs" aria-label="고른 사진">
            {images.map((src, i) => (
              <li key={i}>
                <img src={src} alt={`고른 기사 캡처 ${i + 1}`} />
                <button type="button" aria-label={`${i + 1}번째 사진 빼기`} onClick={() => setImages(prev => prev.filter((_, j) => j !== i))}><X size={14} aria-hidden="true" /></button>
              </li>
            ))}
          </ul>
        )}
        {images.length < MAX_IMAGES && (
          <ActionButton tone="secondary" fullWidth onClick={() => void pickImages()}>사진첩에서 고르기</ActionButton>
        )}
        <div className="scrap-meta-fields">
          <label className="scrap-field">
            <span className="scrap-field-label">신문사</span>
            <input value={press} onChange={e => setPress(e.target.value)} list="scrap-presses" maxLength={40} placeholder="예: 매일경제" />
            <datalist id="scrap-presses">{PRESSES.map(p => <option key={p} value={p} />)}</datalist>
          </label>
          <label className="scrap-field">
            <span className="scrap-field-label">발행일</span>
            <input type="date" value={editionDate} max={today} onChange={e => setEditionDate(e.target.value)} />
          </label>
          <label className="scrap-field">
            <span className="scrap-field-label">면</span>
            <input value={page} onChange={e => setPage(e.target.value)} maxLength={20} placeholder="예: A1" />
          </label>
        </div>
      </section>

      <section className="scrap-form-section" aria-labelledby="scrap-word-title">
        <h2 id="scrap-word-title" className="type-section-title">2. 모르는 단어</h2>
        {(words.length > 0 || requests.length > 0) && (
          <ul className="scrap-chips" aria-label="추가한 단어">
            {words.map(word => (
              <li key={word.id}>
                <button type="button" className="scrap-chip" aria-label={`${word.word} 빼기`}
                  onClick={() => setWords(prev => prev.filter(w => w.id !== word.id))}>
                  {word.word}<X size={14} aria-hidden="true" />
                </button>
              </li>
            ))}
            {requests.map(term => (
              <li key={term}>
                <button type="button" className="scrap-chip" data-request aria-label={`${term} 추가 요청 빼기`}
                  onClick={() => setRequests(prev => prev.filter(r => r !== term))}>
                  {term} 요청<X size={14} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="용어 검색" aria-label="용어 검색" enterKeyHint="search" className="course-word-search" />
        <ul className="course-word-results">
          {results.map(word => {
            const added = words.some(w => w.id === word.id);
            return (
              <li key={word.id}>
                <button type="button" className="course-word-result" disabled={added || words.length >= 30}
                  onClick={() => { setWords(prev => [...prev, word]); setQuery(''); }}>
                  <span className="course-word-result-body">
                    <span className="course-word-result-title">{word.word}</span>
                    <span className="course-word-result-meaning">{word.meaning}</span>
                  </span>
                  <span className="scrap-add-label">{added ? '추가됨' : '추가'}</span>
                </button>
              </li>
            );
          })}
          {canRequest && (
            <li>
              <button type="button" className="course-word-result" onClick={() => { setRequests(prev => [...prev, query.trim()]); setQuery(''); }}>
                <span className="course-word-result-body">
                  <span className="course-word-result-title">{query.trim()}</span>
                  <span className="course-word-result-meaning">{results.length ? '찾는 용어가 없으면 추가를 요청해 줘' : '아직 없는 용어야. 추가를 요청해 줘'}</span>
                </span>
                <span className="scrap-add-label">추가 요청</span>
              </button>
            </li>
          )}
        </ul>
      </section>

      <section className="scrap-form-section" aria-labelledby="scrap-text-title">
        <h2 id="scrap-text-title" className="type-section-title">3. 세 줄 정리</h2>
        {images.length > 0 && (
          <div className="scrap-images scrap-images-sticky">
            {images.map((src, i) => <PinchImage key={i} src={src} alt={`보면서 쓰는 기사 캡처 ${i + 1}`} />)}
          </div>
        )}
        {FIELDS.map(([key, label, hint]) => (
          <label key={key} className="scrap-field">
            <span className="scrap-field-label">{label}</span>
            <textarea value={text[key]} maxLength={1000} rows={3} placeholder={hint}
              onChange={event => setText(prev => ({ ...prev, [key]: event.target.value }))} />
          </label>
        ))}
      </section>

      <section className="scrap-form-section" aria-labelledby="scrap-check-title">
        <h2 id="scrap-check-title" className="type-section-title">4. 자기 점검</h2>
        {CHECKS.map((label, i) => (
          <label key={label} className="scrap-check">
            <input type="checkbox" checked={checks[i]} onChange={e => setChecks(prev => prev.map((c, j) => j === i ? e.target.checked : c))} />
            <span>{label}</span>
          </label>
        ))}
      </section>

      <div className="scrap-save">
        {error && <p className="scrap-error" role="alert">{error}</p>}
        <ActionButton fullWidth size="lg" disabled={!canSave} onClick={() => void save()}>{saving ? '저장하는 중' : '스크랩 저장하기'}</ActionButton>
      </div>
    </div>
  );
};

export default ScrapNewScreen;
