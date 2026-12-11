import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Device } from '@apps-in-toss/web-framework';
import { useAppContext } from '../context/AppContext';
import { useAuth } from '../hooks/useAuth';
import { getGuestClient, supabase } from '../lib/supabase';
import { toDateStr } from '../lib/date';
import { insertScrap, shrinkImage } from '../lib/scraps';
import { ActionButton } from '../components/ui/ActionButton';
import { X } from '../components/ui/OtterIcons';
import type { Word } from '../types';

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

const ScrapNewScreen = () => {
  const navigate = useNavigate();
  const { allWords } = useAppContext();
  const { profileId, guestToken } = useAuth();
  const db = useMemo(() => guestToken ? getGuestClient(guestToken) : supabase, [guestToken]);
  const fileRef = useRef<HTMLInputElement>(null);
  const [image, setImage] = useState<string | null>(null);
  const [text, setText] = useState<Record<FieldKey, string>>({ what: '', why: '', so_what: '' });
  const [words, setWords] = useState<Word[]>([]);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const normalizedQuery = query.replace(/\s/g, '').toLowerCase();
  const results = normalizedQuery
    ? allWords.filter(word => word.word.replace(/\s/g, '').toLowerCase().includes(normalizedQuery)).slice(0, 8)
    : [];
  const canSave = !!image && FIELDS.every(([key]) => text[key].trim()) && !!profileId && !saving;

  const applyImage = async (src: string) => {
    try {
      setImage(await shrinkImage(src));
      setError('');
    } catch {
      setError('사진을 읽지 못했어. 다른 사진을 골라 줘');
    }
  };

  const pickImage = async () => {
    if (!isTossApp()) return fileRef.current?.click();
    try {
      const [photo] = await Device.getPhotos({ maxCount: 1, maxWidth: 1080, base64: true });
      if (!photo) return;
      await applyImage(photo.dataUri.startsWith('data:') ? photo.dataUri : `data:image/jpeg;base64,${photo.dataUri}`);
    } catch {
      setError('사진첩 권한을 허용해야 기사를 올릴 수 있어');
    }
  };

  const save = async () => {
    if (!canSave || !image || !profileId) return;
    setSaving(true);
    try {
      await insertScrap(db, {
        user_id: profileId,
        scrap_date: toDateStr(),
        image_data: image,
        what: text.what.trim(),
        why: text.why.trim(),
        so_what: text.so_what.trim(),
        word_ids: words.map(w => w.id),
      });
      navigate(`/scrap?date=${toDateStr()}`, { replace: true });
    } catch {
      setError('저장하지 못했어. 잠시 후 다시 눌러 줘');
      setSaving(false);
    }
  };

  return (
    <div className="scrap-screen flex flex-col h-full overflow-y-auto [&::-webkit-scrollbar]:hidden">
      <header className="scrap-header">
        <h1 className="type-page-title">기사 스크랩하기</h1>
      </header>

      <section className="scrap-form-section" aria-labelledby="scrap-image-title">
        <h2 id="scrap-image-title" className="type-section-title">1. 기사 캡처</h2>
        <input ref={fileRef} type="file" accept="image/*" hidden aria-label="기사 사진 파일"
          onChange={event => { const file = event.target.files?.[0]; if (file) void readFile(file).then(applyImage); event.target.value = ''; }} />
        {image && <img src={image} alt="고른 기사 캡처" className="scrap-item-image" />}
        <ActionButton tone="secondary" fullWidth onClick={() => void pickImage()}>{image ? '다른 사진 고르기' : '사진첩에서 고르기'}</ActionButton>
      </section>

      <section className="scrap-form-section" aria-labelledby="scrap-text-title">
        <h2 id="scrap-text-title" className="type-section-title">2. 세 줄 정리</h2>
        {FIELDS.map(([key, label, hint]) => (
          <label key={key} className="scrap-field">
            <span className="scrap-field-label">{label}</span>
            <textarea value={text[key]} maxLength={1000} rows={3} placeholder={hint}
              onChange={event => setText(prev => ({ ...prev, [key]: event.target.value }))} />
          </label>
        ))}
      </section>

      <section className="scrap-form-section" aria-labelledby="scrap-word-title">
        <h2 id="scrap-word-title" className="type-section-title">3. 모르는 단어</h2>
        {words.length > 0 && (
          <ul className="scrap-chips" aria-label="추가한 단어">
            {words.map(word => (
              <li key={word.id}>
                <button type="button" className="scrap-chip" aria-label={`${word.word} 빼기`}
                  onClick={() => setWords(prev => prev.filter(w => w.id !== word.id))}>
                  {word.word}<X size={14} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="용어 검색" aria-label="용어 검색" enterKeyHint="search" className="course-word-search" />
        {normalizedQuery && results.length === 0 && <p className="type-supporting">찾는 용어가 없어. 다른 말로 찾아볼까?</p>}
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
        </ul>
      </section>

      <div className="scrap-save">
        {error && <p className="scrap-error" role="alert">{error}</p>}
        <ActionButton fullWidth size="lg" disabled={!canSave} onClick={() => void save()}>{saving ? '저장하는 중' : '스크랩 저장하기'}</ActionButton>
      </div>
    </div>
  );
};

export default ScrapNewScreen;
