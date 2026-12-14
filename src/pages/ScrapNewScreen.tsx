import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Device } from '@apps-in-toss/web-framework';
import { useAppContext } from '../context/AppContext';
import { useAuth } from '../hooks/useAuth';
import { getGuestClient, supabase } from '../lib/supabase';
import { toDateStr } from '../lib/date';
import { fetchDayScrap, fetchScrapDates, findWordsInText, MAX_IMAGES, saveScrap, shrinkImage } from '../lib/scraps';
import { ActionButton } from '../components/ui/ActionButton';
import { PinchImage } from '../components/PinchImage';
import { Plus, X } from '../components/ui/OtterIcons';

const FIELDS = [
  ['what', 'WHAT', '무슨 일이 있었어?'],
  ['why', 'WHY', '왜 그런 일이 생겼을까?'],
  ['so_what', 'SO WHAT', '나와 경제에 어떤 영향이 있을까?'],
] as const;
type FieldKey = typeof FIELDS[number][0];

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
  const [searchParams] = useSearchParams();
  const editDate = searchParams.get('edit');
  const { allWords, viewedIds, setUnknownWords } = useAppContext();
  const { profileId, guestToken } = useAuth();
  const db = useMemo(() => guestToken ? getGuestClient(guestToken) : supabase, [guestToken]);
  const today = toDateStr();
  const fileRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<'photo' | 'text'>('photo');
  const [images, setImages] = useState<string[]>([]);
  const [articleTitle, setArticleTitle] = useState('');
  const [articleText, setArticleText] = useState('');
  const [text, setText] = useState<Record<FieldKey, string>>({ what: '', why: '', so_what: '' });
  // 단어는 id로 들고 있는다. 수정 모드에서 콘텐츠가 늦게 로드돼도 다시 불러오지 않게
  const [wordIds, setWordIds] = useState<number[]>([]);
  const wordById = useMemo(() => new Map(allWords.map(w => [w.id, w])), [allWords]);
  const words = wordIds.map(id => wordById.get(id)).filter(w => w !== undefined);
  const [requests, setRequests] = useState<string[]>([]);
  const [editId, setEditId] = useState<string | null>(null);
  const [editFailed, setEditFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [doneToday, setDoneToday] = useState(false);

  useEffect(() => {
    if (!profileId || editDate) return;
    let cancelled = false;
    fetchScrapDates(db, profileId, today, today).then(list => { if (!cancelled) setDoneToday(list.length > 0); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [db, profileId, today, editDate]);

  // 수정: 그날 스크랩을 불러와 칸을 채운다
  useEffect(() => {
    if (!profileId || !editDate) return;
    let cancelled = false;
    fetchDayScrap(db, profileId, editDate)
      .then(scrap => {
        if (cancelled) return;
        if (!scrap) return setEditFailed(true);
        setEditId(scrap.id);
        setImages(scrap.images);
        setArticleTitle(scrap.article_title);
        setArticleText(scrap.article_text);
        setMode(scrap.images.length > 0 ? 'photo' : 'text');
        setText({ what: scrap.what, why: scrap.why, so_what: scrap.so_what });
        setWordIds(scrap.word_ids);
      })
      .catch(() => { if (!cancelled) setEditFailed(true); });
    return () => { cancelled = true; };
  }, [db, profileId, editDate]);

  const q = norm(query);
  // 글로 넣으면 본문에 나온 앱 용어를 찾아 바로 고를 수 있게 띄운다
  const deferredText = useDeferredValue(`${articleTitle}\n${mode === 'text' ? articleText : ''}`);
  const foundInText = useMemo(() => findWordsInText(allWords, deferredText), [allWords, deferredText]);
  const suggestions = foundInText.filter(w => !wordIds.includes(w.id));
  const addWords = (ids: number[]) => setWordIds(prev => [...prev, ...ids.filter(id => !prev.includes(id))].slice(0, 30));
  const results = q ? allWords.filter(word => norm(word.word).includes(q)).slice(0, 5) : [];
  const canRequest = !!q && !allWords.some(word => norm(word.word) === q) && !requests.some(r => norm(r) === q) && requests.length < 10;
  const hasArticle = mode === 'photo' ? images.length > 0 : !!articleText.trim();
  const canSave = hasArticle && FIELDS.every(([key]) => text[key].trim())
    && !!profileId && !saving && !doneToday && (!editDate || !!editId);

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
        p_images: mode === 'photo' ? images : [],
        p_article_title: articleTitle.trim(),
        p_article_text: mode === 'text' ? articleText.trim() : '',
        p_what: text.what.trim(),
        p_why: text.why.trim(),
        p_so_what: text.so_what.trim(),
        p_word_ids: wordIds,
        p_requests: requests,
        ...(editId ? { p_scrap_id: editId } : {}),
      });
      // 새 단어는 '모르는 단어'로 단어장에 넣는다. AppContext가 word_progress 저장과 SRS 시드(내일 복습)를 맡는다
      const fresh = words.filter(w => !viewedIds.has(w.id));
      if (fresh.length > 0) setUnknownWords(prev => [...prev, ...fresh.filter(w => !prev.some(p => p.id === w.id))]);
      navigate(`/scrap?date=${editDate ?? today}`, { replace: true });
    } catch (e) {
      const duplicate = (e as { code?: string } | null)?.code === '23505';
      setError(duplicate ? '오늘은 이미 스크랩했어. 내일 또 만나' : '저장하지 못했어. 잠시 후 다시 눌러 줘');
      if (duplicate) setDoneToday(true);
      setSaving(false);
    }
  };

  if (editDate && (editFailed || !editId)) {
    return (
      <div className="scrap-screen flex flex-col h-full">
        <header className="scrap-header">
          <h1 className="type-page-title">스크랩 수정하기</h1>
          <p className="type-supporting" role={editFailed ? 'alert' : 'status'}>{editFailed ? '스크랩을 불러오지 못했어. 잠시 후 다시 열어 줘' : '불러오는 중'}</p>
        </header>
      </div>
    );
  }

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
        <h1 className="type-page-title">{editId ? '스크랩 수정하기' : '기사 스크랩하기'}</h1>
        <p className="type-supporting">표시를 끝낸 캡처를 올리거나 기사 본문을 붙여 넣어 줘</p>
      </header>

      <section className="scrap-form-section" aria-labelledby="scrap-image-title">
        <h2 id="scrap-image-title" className="type-section-title">기사</h2>
        <input className="scrap-title-input" value={articleTitle} maxLength={200} placeholder="기사 제목" aria-label="기사 제목"
          onChange={event => setArticleTitle(event.target.value)} />
        <div className="scrap-mode" role="group" aria-label="기사 넣는 방법">
          {([['photo', '사진'], ['text', '본문']] as const).map(([value, label]) => (
            <button key={value} type="button" aria-pressed={mode === value} onClick={() => setMode(value)}>{label}</button>
          ))}
        </div>
        <input ref={fileRef} type="file" accept="image/*" multiple hidden aria-label="기사 사진 파일"
          onChange={event => {
            const files = [...(event.target.files ?? [])].slice(0, MAX_IMAGES - images.length);
            event.target.value = '';
            if (files.length) void Promise.all(files.map(readFile)).then(addImages);
          }} />
        {mode === 'text' ? null : images.length === 0 ? (
          <button type="button" className="scrap-upload" onClick={() => void pickImages()}>
            <span className="scrap-upload-icon"><Plus size={22} aria-hidden="true" /></span>
            <span className="scrap-upload-title">사진첩에서 캡처 고르기</span>
            <span className="scrap-upload-hint">표시를 끝낸 사진을 3장까지 올릴 수 있어</span>
          </button>
        ) : (
          <div className="scrap-thumbs-row">
            <ul className="scrap-thumbs" aria-label="고른 사진">
              {images.map((src, i) => (
                <li key={i}>
                  <img src={src} alt="" />
                  <button type="button" aria-label={`${i + 1}번째 사진 빼기`} onClick={() => setImages(prev => prev.filter((_, j) => j !== i))}><X size={12} aria-hidden="true" /></button>
                </li>
              ))}
              {images.length < MAX_IMAGES && (
                <li>
                  <button type="button" className="scrap-thumb-add" aria-label="사진 더 고르기" onClick={() => void pickImages()}><Plus size={20} aria-hidden="true" /></button>
                </li>
              )}
            </ul>
            <span className="scrap-count">{images.length}/{MAX_IMAGES}</span>
          </div>
        )}
      </section>
      {/* 단어와 세 줄을 쓰는 동안 기사를 계속 보도록 화면 위에 붙여 둔다(섹션 밖이어야 끝까지 붙는다) */}
      {mode === 'text' && (
        <textarea className="scrap-article-text scrap-images-sticky" value={articleText} maxLength={20000} aria-label="기사 본문"
          placeholder="기사 본문을 붙여 넣어 줘" onChange={event => setArticleText(event.target.value)} />
      )}
      {mode === 'photo' && images.length > 0 && (
        <div className="scrap-images scrap-images-sticky">
          {images.map((src, i) => <PinchImage key={i} src={src} alt={`기사 캡처 ${i + 1}`} />)}
        </div>
      )}

      <section className="scrap-form-section" aria-labelledby="scrap-word-title">
        <h2 id="scrap-word-title" className="type-section-title">모르는 단어</h2>
        {(words.length > 0 || requests.length > 0) && (
          <ul className="scrap-chips" aria-label="추가한 단어">
            {words.map(word => (
              <li key={word.id}>
                <button type="button" className="scrap-chip" aria-label={`${word.word} 빼기`}
                  onClick={() => setWordIds(prev => prev.filter(id => id !== word.id))}>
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
        {suggestions.length > 0 && (
          <div className="scrap-found">
            <div className="scrap-section-head">
              <p className="scrap-found-title">기사에 나온 용어 {suggestions.length}개</p>
              <button type="button" className="scrap-found-all" onClick={() => addWords(suggestions.map(w => w.id))}>모두 추가</button>
            </div>
            <ul className="scrap-chips" aria-label="기사에 나온 용어">
              {suggestions.map(word => (
                <li key={word.id}>
                  <button type="button" className="scrap-chip" data-suggestion aria-label={`${word.word} 추가`} onClick={() => addWords([word.id])}>
                    <Plus size={14} aria-hidden="true" />{word.word}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="용어 검색" aria-label="용어 검색" enterKeyHint="search" className="course-word-search" />
        <ul className="course-word-results scrap-word-results">
          {results.map(word => {
            const added = wordIds.includes(word.id);
            return (
              <li key={word.id}>
                <button type="button" className="course-word-result" disabled={added || wordIds.length >= 30}
                  onClick={() => { setWordIds(prev => [...prev, word.id]); setQuery(''); }}>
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
        <h2 id="scrap-text-title" className="type-section-title">세 줄 정리</h2>
        <div className="scrap-chain">
          {FIELDS.map(([key, label, hint]) => (
            <label key={key} className="scrap-field scrap-chain-step" data-filled={text[key].trim() !== '' || undefined}>
              <span className="scrap-chain-label"><b>{label}</b><span>{hint}</span></span>
              <textarea value={text[key]} maxLength={1000} rows={2}
                onChange={event => setText(prev => ({ ...prev, [key]: event.target.value }))} />
            </label>
          ))}
        </div>
      </section>

      <div className="scrap-save">
        {!canSave && !error && <p className="scrap-save-hint">{!hasArticle ? (mode === 'photo' ? '기사 캡처를 올려 줘' : '기사 본문을 붙여 넣어 줘') : '세 줄을 모두 채우면 저장할 수 있어'}</p>}
        {error && <p className="scrap-error" role="alert">{error}</p>}
        <ActionButton fullWidth size="lg" disabled={!canSave} onClick={() => void save()}>{saving ? '저장하는 중' : editId ? '수정 저장하기' : '스크랩 저장하기'}</ActionButton>
      </div>
    </div>
  );
};

export default ScrapNewScreen;
