import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAppContext } from '../context/AppContext';
import { useAuth } from '../hooks/useAuth';
import { buildQuizItem, lessonChecks, buildCustomQuizItem } from '../lib/quiz';
import { Storage } from '../lib/storage';
import { supabase, getGuestClient } from '../lib/supabase';
import { useLearningWordDetail } from '../lib/useLearningWordDetail';
import type { Course, Word } from '../types';

type StudyCourse = Pick<Course, 'id' | 'title' | 'category'> & { words: Pick<Word, 'id' | 'word'>[] };
type Progress = { completed: number[] };
const normalize = (s: string) => s.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, '');
const bubble = 'rounded-2xl bg-[var(--color-card)] p-4 leading-relaxed whitespace-pre-wrap break-words';
const button = 'rounded-button border border-[var(--color-ink-3)] px-4 py-3 text-left min-h-[44px]';
export default function DialogueStudyScreen() {
  const { courses } = useAppContext();
  const { user, guestToken } = useAuth();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  type CatalogItem = { id: string; title: string; category: string; word_count: number };
  const [liveCatalog, setLiveCatalog] = useState<CatalogItem[] | null>(null);
  const [catalogStatus, setCatalogStatus] = useState<'loading' | 'ready' | 'fallback'>('loading');
  const [retry, setRetry] = useState(0);
  const courseId = params.get('course');
  const [detailResult, setDetailResult] = useState<{ id: string; course: StudyCourse | null; failed: boolean; retry: number } | null>(null);
  const fallbackCatalog = useMemo(() => courses.filter(c => c.level.toUpperCase() === 'TESAT'), [courses]);

  useEffect(() => {
    if (courseId) return;
    let active = true;
    const controller = new AbortController();
    const load = async () => {
      try {
        const { data, error } = await supabase.rpc('get_tesat_course_catalog', {}, { get: true }).abortSignal(controller.signal);
        if (error || !data) throw new Error('catalog');
        if (active) { setLiveCatalog(data); setCatalogStatus('ready'); }
      } catch { if (active) setCatalogStatus('fallback'); }
    };
    void load();
    return () => { active = false; controller.abort(); };
  }, [retry, courseId]);

  useEffect(() => {
    if (!courseId) return;
    let active = true;
    const controller = new AbortController();
    const load = async () => {
      try {
        const { data, error } = await supabase.rpc('get_learning_course_word_index', { p_course_id: courseId }, { get: true }).abortSignal(controller.signal);
        if (error) throw error;
        if (data === null) {
          if (active) setDetailResult({ id: courseId, course: null, failed: false, retry });
          return;
        }
        if (typeof data !== 'object' || Array.isArray(data) || !data.course || !Array.isArray(data.words)) throw new Error('invalid course');
        const payload = data as unknown as { course: StudyCourse & { level: string }; words: StudyCourse['words'] };
        if (payload.course.id !== courseId || payload.course.level !== 'TESAT' || !payload.words.every(w => Number.isInteger(w.id) && typeof w.word === 'string')) throw new Error('invalid course');
        if (active) setDetailResult({ id: courseId, course: { ...payload.course, words: payload.words }, failed: false, retry });
      } catch { if (active) setDetailResult({ id: courseId, course: null, failed: true, retry }); }
    };
    void load();
    return () => { active = false; controller.abort(); };
  }, [courseId, retry]);

  const tesat = catalogStatus === 'ready' && liveCatalog ? liveCatalog : fallbackCatalog.map(c => ({ id: c.id, title: c.title, category: c.category, word_count: c.words.length }));
  const detail = detailResult?.id === courseId && detailResult.retry === retry ? detailResult : null;
  const course = courseId && detail ? detail.failed ? fallbackCatalog.find(c => c.id === courseId) : detail.course : null;
  if (courseId && !detail || !courseId && catalogStatus === 'loading') return <p className="p-5" role="status">최신 학습 내용을 불러오는 중이야.</p>;
  if (courseId && !course) return <div className="p-5 flex flex-col gap-3">
    <p role="alert">{detail?.failed ? '코스 내용을 불러오지 못했어.' : '해당 TESAT 코스가 없어.'}</p>
    <button className={button} onClick={() => setRetry(v => v + 1)}>다시 시도</button>
    <button className={button} onClick={() => setParams({})}>코스 목록</button>
  </div>;
  if (!course) return <div className="flex flex-col gap-3 overflow-y-auto p-5">
    <h1 className="text-xl font-bold">TESAT 대화형 학습</h1>
    <p>개념을 이해하고 한 문제씩 풀어 봐. AI 호출 없이 진행해.</p>
    <p role="status">{catalogStatus === 'ready' ? '최신 DB 코스 목록' : '기기 내 기본 코스 목록 (연결 실패)'}</p>
    <button className={button} onClick={() => { setCatalogStatus('loading'); setRetry(v => v + 1); }}>최신 콘텐츠 다시 불러오기</button>
    {tesat.map(c => <button className={button} key={c.id} onClick={() => setParams({ course: c.id })}>{c.title} · {c.word_count}개</button>)}
    {!tesat.length && <p>학습 가능한 TESAT 코스가 없어.</p>}
    <button className={button} onClick={() => navigate('/course/topics')}>주제 목록</button>
  </div>;
  return <Study key={JSON.stringify([user?.id, course.id])} course={course} fallbackWords={fallbackCatalog.find(c => c.id === course.id)?.words} contentFallback={detail?.failed ?? false} userId={user?.id ?? null} guestToken={guestToken} storageKey={'dialogue-study-v1:' + (user?.id ?? 'guest') + ':' + course.id} onExit={() => setParams({})} />;
}

function Study({ course, storageKey, onExit, userId, guestToken, contentFallback, fallbackWords }: { fallbackWords?: Word[]; contentFallback: boolean; userId: string | null; guestToken: string | null; course: StudyCourse; storageKey: string; onExit: () => void }) {
  const [progress, setProgress] = useState<Progress | null>(null);
  const [phase, setPhase] = useState<'concept' | 'question' | 'correct' | 'wrong'>('concept');
  const [detail, setDetail] = useState(false);
  const [answer, setAnswer] = useState('');
  const [picked, setPicked] = useState('');
  const [showOptions, setShowOptions] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [syncStatus, setSyncStatus] = useState<'local' | 'synced' | 'pending'>('local');
  const db = useMemo(() => guestToken ? getGuestClient(guestToken) : supabase, [guestToken]);
  useEffect(() => {
    let active = true;
    Storage.getItem(storageKey).then(async raw => {
      if (!active) return;
      const parsed: unknown = raw ? JSON.parse(raw) : null;
      const ids = parsed && typeof parsed === 'object' && 'completed' in parsed && Array.isArray(parsed.completed) ? parsed.completed.filter((id): id is number => typeof id === 'number') : [];
      let completed = ids;
      if (userId && guestToken) {
        try {
          const { data, error } = await db.from('dialogue_study_progress').select('word_id').eq('user_id', userId).eq('course_id', course.id);
          if (error) throw error;
          const remote = new Set((data ?? []).map(r => r.word_id));
          completed = [...new Set([...ids, ...remote])];
          const valid = new Set(course.words.map(w => w.id));
          const pending = ids.filter(id => valid.has(id) && !remote.has(id));
          if (pending.length) {
            const { error: writeError } = await db.from('dialogue_study_progress').upsert(pending.map(word_id => ({ user_id: userId, course_id: course.id, word_id })), { onConflict: 'user_id,course_id,word_id', ignoreDuplicates: true });
            if (writeError) throw writeError;
          }
          if (active) setSyncStatus('synced');
        } catch { if (active) setSyncStatus('pending'); }
      }
      if (!active) return;
      setProgress({ completed });
      void Storage.setItem(storageKey, JSON.stringify({ completed })).catch(() => {});
    }).catch(() => { if (active) setError('진도를 불러오지 못했어. 화면을 다시 열어 줘.'); });
    return () => { active = false; if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel(); };
  }, [storageKey, userId, guestToken, db, course]);
  const words = useMemo(() => [...new Map(course.words.map(w => [w.id, w])).values()], [course.words]);
  const activeWord = progress ? words.find(w => !progress.completed.includes(w.id)) : undefined;
  const wordDetail = useLearningWordDetail(activeWord?.id, fallbackWords?.find(w => w.id === activeWord?.id));
  const word = wordDetail.word;
  const quiz = useMemo(() => {
    if (!word) return null;
    const custom = lessonChecks([word])[0];
    return custom ? buildCustomQuizItem(custom.quiz) : buildQuizItem('meaning_to_word', word, [], words.map(w => ({ ...word, id: w.id, word: w.word })));
  }, [word, words]);
  const done = progress ? words.filter(w => progress.completed.includes(w.id)).length : 0;
  const speak = (value: string) => {
    if (typeof speechSynthesis === 'undefined' || typeof SpeechSynthesisUtterance === 'undefined') { setError('이 기기에서는 음성 읽기를 지원하지 않아.'); return; }
    speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(value);
    utterance.lang = 'ko-KR';
    utterance.rate = 0.9;
    utterance.onerror = e => { if (e.error !== 'canceled' && e.error !== 'interrupted') setError('음성 읽기를 사용할 수 없어.'); };
    speechSynthesis.speak(utterance);
  };
  const grade = (value: string) => {
    if (!quiz || phase !== 'question') return;
    const choice = quiz.options.find(o => normalize(o.label) === normalize(value));
    if (!choice) { setError('자동 채점할 수 없는 답변이야. 보기를 선택하거나 정답 용어를 입력해 줘.'); setShowOptions(true); return; }
    setError(''); setPicked(value); setPhase(choice.isCorrect ? 'correct' : 'wrong');
  };
  const next = async () => {
    if (!word || !progress || phase !== 'correct' || saving) return;
    const updated = { completed: [...progress.completed, word.id] };
    setSaving(true);
    try {
      await Storage.setItem(storageKey, JSON.stringify(updated));
      if (userId && guestToken) {
        try {
          const { error: syncError } = await db.from('dialogue_study_progress').upsert({ user_id: userId, course_id: course.id, word_id: word.id }, { onConflict: 'user_id,course_id,word_id', ignoreDuplicates: true });
          if (syncError) throw syncError;
          setSyncStatus(prev => prev === 'pending' ? 'pending' : 'synced');
        } catch { setSyncStatus('pending'); }
      }
      setProgress(updated); setPhase('concept'); setDetail(false); setAnswer(''); setPicked(''); setShowOptions(false); setError('');
    } catch { setError('진도 저장에 실패했어. 다시 시도해 줘.'); }
    finally { setSaving(false); }
  };
  return <div className="app-soft-screen flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-5 pb-nav">
    <button className={button} onClick={onExit}>다른 TESAT 코스</button>
    <h1 className="text-lg font-bold">{course.title}</h1>
    {contentFallback && <p role="status">연결 실패 · 기기 내 기본 콘텐츠로 학습 중</p>}
    <p aria-live="polite">{done} / {words.length} 완료 · {syncStatus === 'synced' ? '서버 동기화 완료' : syncStatus === 'pending' ? '기기 저장 · 재접속 시 동기화' : '이 기기에 저장'}</p>
    <progress className="w-full" value={done} max={Math.max(1, words.length)} />
    {error && <p role="alert">{error}</p>}
    {!progress ? <p>{error ? '진도 확인 필요' : '진도 불러오는 중'}</p> : !activeWord ? <p>모든 개념을 완료했어.</p> : wordDetail.loading ? <p role="status">용어를 불러오는 중이야.</p> : !word || !quiz ? <><p role="alert">용어 상세를 불러오지 못했어.</p><button className={button} onClick={wordDetail.retry}>다시 시도</button></> : <>
      {wordDetail.failed && <p role="status">기기 내 기본 용어 상세</p>}
      <div className={bubble}><strong>{word.word}</strong><p>{word.meaning}</p>{word.learningExample && <p className="mt-3">{word.learningExample}</p>}{detail && <p className="mt-3">{word.detailedMeaning}</p>}</div>
      <div className="flex flex-wrap gap-2"><button className={button} onClick={() => speak([word.word, word.meaning, word.learningExample, detail ? word.detailedMeaning : ''].filter(Boolean).join('. '))}>개념 읽기</button><button className={button} onClick={() => setDetail(v => !v)}>{detail ? '간단히 보기' : '추가 설명'}</button></div>
      {phase === 'concept' ? <button className={button} onClick={() => setPhase('question')}>이해됐어 · 문제 내줘</button> : <>
        <div className="self-end rounded-2xl border px-4 py-3">이해됐어</div>
        <div className={bubble}><strong>{quiz.promptLabel}</strong><p>{quiz.promptMain}</p>{quiz.promptSub && <p>{quiz.promptSub}</p>}</div>
        <button className={button} onClick={() => speak([quiz.promptMain, quiz.promptSub].filter(Boolean).join('. '))}>문제만 읽기</button>
        {phase === 'question' ? <>
          <form className="flex gap-2" onSubmit={e => { e.preventDefault(); grade(answer); }}>
            <input aria-label="답변" className="min-w-0 flex-1 rounded-button border p-3" value={answer} onChange={e => setAnswer(e.target.value)} placeholder="답변 입력 또는 받아쓰기" />
            <button className={button} disabled={!answer.trim()}>제출</button>
          </form>
          <button className={button} onClick={() => setShowOptions(v => !v)}>{showOptions ? '보기 숨기기' : '보기 표시'}</button>
          {showOptions && quiz.options.map(o => <button key={o.label} className={button} onClick={() => grade(o.label)}>{o.label}</button>)}
        </> : <>
          <div className="self-end rounded-2xl border px-4 py-3">{picked}</div>
          <div role="status" className={bubble}><strong>{phase === 'correct' ? '정답이야.' : '다시 확인해 보자.'}</strong><p>{quiz.explanation || word.meaning}</p><p>정답: {quiz.options.find(o => o.isCorrect)?.label}</p></div>
          {phase === 'correct' ? <button className={button} disabled={saving} onClick={() => void next()}>완료 · 다음 개념</button> : <button className={button} onClick={() => { setPhase('question'); setAnswer(''); setPicked(''); }}>다시 풀기</button>}
        </>}
      </>}
    </>}
  </div>;
}
