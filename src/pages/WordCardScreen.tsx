import React, { useRef, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ExternalLink, X } from '../components/ui/OtterIcons';
import { ArrowRight, ChevronLeft, ChevronRight } from '../components/ui/ControlIcons';
import { showModal } from '../components/AlertModal';
import type { Word } from '../types';
import { useAppContext } from '../context/AppContext';
import { logClick } from '../lib/analytics';
import { openExternalUrl } from '../lib/external';
import { claimPromotion } from '../lib/promotion';
import { useNews, type NaverNewsItem } from '../hooks/useNews';
import { navigateAfterLearning } from '../lib/dailyAlarmPrompt';
import { feedbackLearned, feedbackLessonComplete } from '../lib/feedback';
import { StreakCelebration } from '../components/StreakCelebration';
import { Card } from '../components/ui/Card';
import { ActionButton } from '../components/ui/ActionButton';
import { StudyChatMessage } from '../components/learning/StudyChatMessage';
import { WordMeaningCard } from '../components/learning/WordMeaningCard';
import { StudyText } from '../components/learning/StudyText';
import { WordQuickCheck } from '../components/learning/WordQuickCheck';
import type { WordResource } from '../components/learning/WordResourcesDialog';
import { additionalMeaning, spokenDefinition } from '../lib/learningText';
import { buildWordLessonCheck, wordLessonVisuals } from '../lib/wordLesson';
import { WordVisuals, type Terms } from '../components/WordVisuals';
import { lessonChecks, termPattern } from '../lib/quiz';
import { selectLessonQuizWords } from '../lib/lessonQuiz';
import { buildWordLookup, relatedWordNames, type WordLookup } from '../lib/wordLookup';
import './WordCardScreen.css';


const SOURCE_NAMES: Record<string, string> = { bok800: '한국은행 경제금융용어 800선', tesat: 'TESAT', sgsg: '한경 생글생글 경제 퀴즈' };
const EMPTY_WORDS: Word[] = [];

const stripHtml = (s: string) => {
  const tmp = document.createElement('div');
  tmp.innerHTML = s.replace(/<[^>]*>/g, '');
  return tmp.textContent ?? '';
};

// 키워드(뉴스) 또는 정규식(자세히 본문의 용어)을 주황 형광으로. 캡처 그룹으로 나누면 홀수 인덱스가 매치다.
const Highlight = ({ text, keyword, pattern }: { text: string; keyword: string; pattern?: RegExp }) => {
  const source = pattern ? pattern.source : keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (!source) return <>{text}</>;
  const parts = text.split(new RegExp(`(${source})`, pattern ? 'g' : 'gi'));
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1
          ? <mark key={i} className="study-keyword type-emphasis">{part}</mark>
          : <span key={i}>{part}</span>
      )}
    </>
  );
};

// ── 단어 카드 본문 ────────────────────────────────────────────────
// 한 페이지에 단어+뜻 → 그래프·표 → 뉴스 → 관련 용어를 보여주고, 자세히 알아보기는 시트로 연다

// 자세히 알아보기 본문(요약과 겹치는 첫 문장 제외)과 유효한 관련 용어
const wordExtras = (word: Word, lookup: WordLookup) => {
  const detail = additionalMeaning(word.meaning, word.detailedMeaning);
  const related = relatedWordNames(word, lookup);
  return { detail, related };
};

// 본문이 500자 안팎의 한 덩어리라 문장 2개씩 문단으로 나눈다
const toParagraphs = (text: string) => {
  const sentences = text.split(/(?<=[.!?])\s+/);
  const out: string[] = [];
  for (let i = 0; i < sentences.length; i += 2) out.push(sentences.slice(i, i + 2).join(' '));
  return out;
};

const WordCard = ({
  word,
  onDetail,
  validRelated,
  onRelatedClick,
  newsItems,
  newsLoading,
  keyword,
  visualTerms,
  detailContent,
  section,
}: {
  word: Word;
  onDetail?: () => void;
  validRelated: string[];
  onRelatedClick: (name: string) => void;
  newsItems: NaverNewsItem[];
  newsLoading: boolean;
  keyword: string;
  visualTerms: Terms;
  detailContent?: React.ReactNode;
  section?: 'definition' | 'example' | 'references';
}) => {
  const visuals = section === 'references' ? [] : (word.visuals ?? []).filter(visual => visual.type !== 'text');
  if (section === 'definition' || section === 'example') return (
    <div className="word-study-dialogue">
      <WordMeaningCard word={word} section={section} onDetail={onDetail} />
    </div>
  );
  return (
  <div className={`flex flex-col gap-3${section === 'references' ? '' : ' px-5 pb-6'}`}>

    {!section && <WordMeaningCard word={word} sources={(word.sources ?? []).map(source => SOURCE_NAMES[source] ?? source)} onDetail={onDetail} />}

    {detailContent}

    {/* 비슷한 개념 목록에서만 현재 단어를 빼고, 두 개념을 비교하는 표는 제목과 내용을 유지한다. */}
    {visuals.length > 0 && <WordVisuals visuals={visuals.map(v => v.type !== 'table' || !v.title.endsWith('비슷한 개념') ? v : {
      ...v,
      title: [`${word.word}와 `, `${word.word}과 `].reduce((t, p) => t.startsWith(p) ? t.slice(p.length) : t, v.title),
      rows: v.rows.filter(row => row[0] !== word.word),
    })} terms={visualTerms} />}

    {/* 뉴스 — '이 용어가 기사에서 어떻게 쓰였는지'가 보이게 제목·요약 목록. 불러온 뒤 기사가 없으면 섹션째 숨긴다 */}
    {(newsLoading || newsItems.length > 0) && (
    <Card pad="md" className="flex flex-col">
      {section !== 'references' && <h3 className="type-section-title pb-1 break-keep">뉴스에선 이렇게 쓰지. 알아두면 폼 나지.</h3>}
      {newsLoading ? (
        [1, 2, 3].map(i => (
          <div key={i} className="flex gap-3 py-3">
            <div className="flex-1 flex flex-col gap-1">
              <div className="h-3.5 bg-[var(--color-surface)] rounded-chip animate-pulse" style={{ width: '90%' }} />
              <div className="h-3.5 bg-[var(--color-surface)] rounded-chip animate-pulse" style={{ width: '60%' }} />
            </div>
          </div>
        ))
      ) : newsItems.map((item, i) => (
        <button
          key={i}
          type="button"
          onClick={() => { logClick('news_link_click', { word: word.word }); openExternalUrl(item.link); }}
          className="flex items-start gap-3 py-3 border-b border-[var(--color-line)] last:border-0 active:opacity-60 text-left"
        >
          <div className="min-w-0 flex-1">
            <p className="type-item-title break-keep line-clamp-2">
              <Highlight text={stripHtml(item.title)} keyword={keyword} />
            </p>
            {/* 기사 본문 발췌는 원문 그대로라 싣지 않고 헤드라인과 링크만 둔다 */}
            <p className="type-supporting mt-1!">
              {new Date(item.pubDate).toLocaleDateString('ko-KR', { month: 'short', day: 'numeric' })} · 네이버 뉴스
            </p>
          </div>
          <ExternalLink size={16} className="text-[var(--color-ink-3)] shrink-0 mt-1" />
        </button>
      ))}
    </Card>
    )}

    {/* 관련 용어 */}
    {validRelated.length > 0 && (
      <Card pad="md" className="word-related-terms flex flex-col gap-2">
        {section !== 'references' && <h3 className="type-section-title">관련 용어</h3>}
        <div className="flex flex-col">
          {validRelated.map(tag => (
            <button
              key={tag}
              onClick={() => onRelatedClick(tag)}
              className="flex items-center gap-3 py-3 border-b border-[var(--color-surface)] last:border-0 active:opacity-60 text-left"
            >
              <p className="type-item-title break-keep flex-1">{tag}</p>
              <ChevronRight size={16} className="text-[var(--color-ink-4)] shrink-0" />
            </button>
          ))}
        </div>
      </Card>
    )}
  </div>
  );
};

// 학습 화면은 유지하고 용어만 읽는다. 경로·진도·보상은 변경하지 않는다.
const RelatedWordPreviewContent = ({ word, lookup, onRelatedClick }: {
  word: Word;
  lookup: WordLookup;
  onRelatedClick: (name: string) => void;
}) => {
  const previewWords = React.useMemo(() => [word], [word]);
  const { newsItems, newsStatus } = useNews(previewWords, 0);
  const { detail, related } = wordExtras(word, lookup);
  const visualTerms = React.useMemo(() => ({
    names: [...lookup.byName.keys()].filter(name => name !== word.word),
    meaningOf: (name: string) => lookup.byName.get(name)?.meaning,
    exampleOf: (name: string) => lookup.byName.get(name)?.learningExample?.replace(/^학습용 가정:\s*/, ''),
    onClick: onRelatedClick,
  }), [lookup, onRelatedClick, word.word]);
  return <WordCard
    word={word}
    validRelated={related}
    onRelatedClick={onRelatedClick}
    newsItems={newsItems}
    newsLoading={newsStatus === 'loading'}
    keyword={word.word}
    visualTerms={visualTerms}
    detailContent={detail ? <details className="rounded-card bg-[var(--color-card)] p-5">
      <summary className="type-item-title cursor-pointer">자세히 보기</summary>
      <div className="mt-3 flex flex-col gap-4">
        {toParagraphs(detail).map((para, i) => <p key={i} className="type-body break-keep">
          <Highlight text={para} keyword={word.word} pattern={termPattern(word.word) ?? undefined} />
        </p>)}
      </div>
    </details> : undefined}
  />;
};

const RelatedWordPreview = ({ initialWord, lookup, onClose }: {
  initialWord: Word;
  lookup: WordLookup;
  onClose: () => void;
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const previousStackRef = useRef<Word[] | null>(null);
  const titleId = React.useId();
  const descriptionId = React.useId();
  const [stack, setStack] = React.useState([initialWord]);
  const word = stack[stack.length - 1];
  useEffect(() => {
    const dialog = dialogRef.current;
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog?.showModal();
    dialog?.querySelector<HTMLElement>('button')?.focus();
    return () => {
      dialog?.close();
      if (trigger?.isConnected) trigger.focus();
    };
  }, []);
  useEffect(() => {
    if (dialogRef.current) dialogRef.current.scrollTop = 0;
    if (previousStackRef.current && previousStackRef.current !== stack) titleRef.current?.focus();
    previousStackRef.current = stack;
  }, [stack]);
  const openRelated = React.useCallback((name: string) => {
    const target = lookup.byName.get(name);
    if (target) setStack(previous => [...previous, target]);
  }, [lookup]);
  return <dialog
    role="dialog"
    data-related-word-preview
    ref={dialogRef}
    aria-labelledby={titleId}
    aria-describedby={descriptionId}
    aria-modal="true"
    onCancel={event => { event.preventDefault(); onClose(); }}
    onKeyDown={event => {
      if (event.key !== 'Tab') return;
      const items = [...event.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled]), summary, a[href], [tabindex="0"]')]
        .filter(element => element.getClientRects().length > 0);
      const first = items[0], last = items[items.length - 1];
      if (!first || !last) return;
      const active = event.currentTarget.ownerDocument.activeElement;
      if (event.shiftKey && (active === first || active === titleRef.current)) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault(); first.focus();
      }
    }}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}
    className="m-auto max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-card border-0 bg-[var(--color-card)] p-0 text-[var(--color-ink)] backdrop:bg-black/40"
  >
    <div>
      <header className="sticky top-0 z-10 flex flex-col gap-2 bg-[var(--color-card)] px-5 py-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id={titleId} ref={titleRef} tabIndex={-1} className="type-section-title">{word.word} 미리보기</h2>
          <button type="button" onClick={onClose} aria-label="미리보기 닫기" className="word-resources-close press-fade"><X size={24} aria-hidden="true" /></button>
        </div>
        <p id={descriptionId} className="type-supporting">잠깐 알아두면 더 당당해지지. 닫으면 보던 곳으로 돌아가.</p>
        {stack.length > 1 && <button type="button" onClick={() => setStack(previous => previous.slice(0, -1))} className="self-start py-2 text-sm font-semibold">이전 미리보기</button>}
      </header>
      <div key={stack.length + ':' + word.id} className="pt-4">
        <RelatedWordPreviewContent word={word} lookup={lookup} onRelatedClick={openRelated} />
      </div>
    </div>
  </dialog>;
};

// ── 메인 ─────────────────────────────────────────────────────────
const WordCardScreen = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { courses, allWords, knownWords, knownIds, hydrated, setKnownWords, claimPromotionReward } = useAppContext();
  const wordLookup = React.useMemo(() => buildWordLookup(allWords, courses), [allWords, courses]);
  const scrollRef = useRef<HTMLDivElement>(null);

  const state = location.state as {
    words: Word[];
    index: number;
    backPath?: string;
    backState?: unknown;
    autoAdvance?: boolean;
    continueWords?: Word[];
    courseTitle?: string;
    courseId?: string;
    nodeId?: string;
  } | null;

  // 콜드 딥링크(state 없음) 진입 시: 미완료 코스 우선으로 기본 단어 로드
  const isDeepLink = !state?.words?.length;
  // 딥링크 코스는 한 번 정하면 고정한다. knownIds를 따라가면 마지막 단어를 체크한 순간 코스가 바뀌어 index가 어긋난다.
  const [deepWords, setDeepWords] = React.useState<Word[] | null>(null);
  useEffect(() => {
    if (state?.words?.length || deepWords || !hydrated) return;
    const course = courses.find(c => c.words.some(w => !knownIds.has(w.id))) ?? courses[0];
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (course) setDeepWords(course.words);
  }, [state?.words?.length, deepWords, hydrated, courses, knownIds]);
  const words = state?.words?.length ? state.words : deepWords ?? EMPTY_WORDS;
  const backPath = state?.backPath ?? (isDeepLink ? '/home' : '/course');
  const backState = state?.backState;
  const autoAdvance = state?.autoAdvance ?? false;

  const [wordIndex, setWordIndex] = React.useState(state?.index ?? 0);
  const [pageIndex, setPageIndex] = React.useState(0);
  const [previewWord, setPreviewWord] = React.useState<Word | null>(null);
  const [selectedAnswer, setSelectedAnswer] = React.useState<number | null>(null);
  const [answerRevealed, setAnswerRevealed] = React.useState(false);
  const [resourcePage, setResourcePage] = React.useState<number | null>(null);


  // 로딩이 끝났는데도 보여줄 단어가 없으면 돌아간다. 렌더 중 navigate는 안 된다.
  const noWords = words.length === 0 && !(isDeepLink && (courses.length === 0 || !hydrated));
  useEffect(() => { if (noWords) navigate(backPath, { replace: true }); }, [backPath, navigate, noWords]);

  // 대화가 진행되면 새 메시지가 보이도록 마지막까지 스크롤한다.
  useEffect(() => {
    const content = scrollRef.current;
    if (!content) return;
    const message = content.querySelector(resourcePage === pageIndex ? '[data-resource-chat]' : '[data-study-unit]');
    const messageTop = message ? message.getBoundingClientRect().top - content.getBoundingClientRect().top + content.scrollTop : content.scrollHeight;
    const top = Math.max(0, Math.min(messageTop, content.scrollHeight - content.clientHeight));
    const firstMessage = pageIndex === 0 && resourcePage !== pageIndex;
    content.scrollTo({ top: firstMessage ? 0 : top, behavior: firstMessage ? 'auto' : 'smooth' });
    if (resourcePage === pageIndex && message instanceof HTMLElement) message.focus({ preventScroll: true });
  }, [wordIndex, pageIndex, resourcePage]);

  // 뉴스 (현재 단어 로드 + 다음 단어 prefetch)
  const { newsItems, newsStatus } = useNews(words, wordIndex);
  const newsLoading = newsStatus === 'loading';

  // autoAdvance 완료 토스트. 잔고·XP 갱신은 word_progress 저장(2초 디바운스)이 끝난 뒤 AppContext가 한다.
  // 같은 완료에 effect가 다시 돌아도(단어 목록 참조 변경, dev StrictMode) 토스트는 한 번만
  const completedRef = useRef(false);
  // 연속 클릭으로 대화 단계가 건너뛰어지지 않도록 전환 중에는 버튼을 잠근다.
  const [sliding, setSliding] = React.useState(false);
  useEffect(() => {
    const done = autoAdvance && words.length > 0 && wordIndex >= words.length;
    if (!done) { completedRef.current = false; return; }
    if (completedRef.current) return;
    completedRef.current = true;
    logClick('lesson_view_complete', { course_id: state?.courseId, node_id: state?.nodeId, total: words.length });
    feedbackLessonComplete();
    if (!state?.nodeId) navigate(backPath, { replace: true, state: { ...(backState as object | undefined), openFocus: true } });
  }, [wordIndex, words.length, autoAdvance, state?.courseId, state?.nodeId, navigate, backPath, backState]);

  // 설명 글에서 강조할 다른 용어들(지금 단어는 빼고)
  const curName = words[wordIndex]?.word;
  const allTermNames = React.useMemo(() => allWords.map(w => w.word), [allWords]);
  const termNames = React.useMemo(() => allTermNames.filter(n => n !== curName), [allTermNames, curName]);
  const meaningOf = React.useCallback((name: string) => wordLookup.byName.get(name)?.meaning, [wordLookup]);
  const exampleOf = React.useCallback((name: string) => wordLookup.byName.get(name)?.learningExample?.replace(/^학습용 가정:\s*/, ''), [wordLookup]);
  const lessonQuizWords = React.useMemo(() => selectLessonQuizWords(words, knownIds), [knownIds, words]);
  const handleRelatedWordClick = React.useCallback((rawName: string) => {
    const wordName = rawName.replace(/["""'']/g, '').trim();
    const targetWord = words.find(word => word.word === wordName) ?? wordLookup.byName.get(wordName);
    if (!targetWord) {
      showModal('이 용어는 아직 준비 중이야', 'error');
      return;
    }
    setPreviewWord(targetWord);
  }, [words, wordLookup]);
  const visualTerms = React.useMemo(
    () => ({ names: termNames, meaningOf, exampleOf, onClick: handleRelatedWordClick }),
    [handleRelatedWordClick, meaningOf, exampleOf, termNames],
  );
  const currentWord = words[wordIndex];
  const question = React.useMemo(() => currentWord
    ? buildWordLessonCheck(currentWord, knownWords, [...words, ...allWords])
    : null, [currentWord, knownWords, words, allWords]);

  // autoAdvance 완료 화면
  if (autoAdvance && words.length > 0 && wordIndex >= words.length) {
    if (!state?.nodeId) return null;
    return (
      <div className="word-lesson-complete-screen app-soft-screen flex h-full flex-col" data-result-theme="learning">
        {/* 결과와 축하가 작은 화면에서 넘칠 수 있어 이 영역만 스크롤 */}
        <div className="flex-1 min-h-0 overflow-y-auto [&::-webkit-scrollbar]:hidden flex flex-col items-center justify-center-safe gap-5 p-8">
          <div className="w-full flex flex-col items-center gap-4 text-center anim-fade-up" style={{ '--i': 1 } as React.CSSProperties}>
              <h2 className="text-xl font-bold text-[var(--color-ink)]">오늘 용어? 내가 접수했지.</h2>
              {/* 끝 화면의 핵심 숫자 하나를 크게(피크엔드) */}
              <p className="text-4xl font-bold text-[var(--color-ink)] tabular-nums">{words.length}<span className="ml-1 text-base font-semibold text-[var(--color-ink-3)]">개 용어</span></p>
          </div>
          <div className="w-full text-center anim-fade-up" style={{ '--i': 2 } as React.CSSProperties}>
            <div className="flex flex-wrap justify-center gap-1">
              {words.slice(0, 5).map(w => (
                <span key={w.id} className="text-xs px-2 py-1 rounded-chip border border-[var(--color-line)] text-[var(--color-ink-2)]">{w.word}</span>
              ))}
            </div>
          </div>
          <StreakCelebration />
        </div>
        <div className="px-5 pb-12 flex flex-col gap-2">
          {(() => {
            const remaining = state?.continueWords?.filter(w => !knownIds.has(w.id)) ?? [];
            if (remaining.length > 0) {
              return (
                <ActionButton
                  fullWidth
                  onClick={() => {
                    logClick('continue_after_first');
                    const idx = state!.continueWords!.findIndex(w => !knownIds.has(w.id));
                    void navigateAfterLearning(navigate, '/word-card', { words: state!.continueWords, index: idx, backPath, autoAdvance: true });
                  }}
                >
                  다음 용어 계속 보기 <ChevronRight size={20} />
                </ActionButton>
              );
            }
            return (
              <ActionButton
                fullWidth
                onClick={() => { void navigateAfterLearning(navigate, backPath, { ...(backState as object | undefined), openFocus: true }); }}
              >
                코스로 돌아가기
              </ActionButton>
            );
          })()}
          <ActionButton tone="soft" fullWidth onClick={() => lessonChecks(words).length > 0
            ? navigate('/lesson-check', { replace: true, state: { words, backPath, courseId: state?.courseId } })
            : navigate('/quiz', { replace: true, state: { quizQueue: lessonQuizWords, backPath, reviewMode: true, mode: 'lesson_recall', courseId: state?.courseId, lessonId: state?.nodeId } })}>
            더 연습하기
          </ActionButton>
        </div>
      </div>
    );
  }

  if (!words.length) return null;

  const word = words[wordIndex];
  const { detail, related } = wordExtras(word, wordLookup);
  const textVisuals = word.visuals?.filter(v => v.type === 'text') ?? [];
  const { primary, more } = wordLessonVisuals(word);
  const hasCheck = question !== null && question.options.length > 1;
  const lastWord = wordIndex === words.length - 1;
  const example = word.learningExample?.replace(/^\s*학습용 가정\s*:\s*/, '').trim();
  const pages = [
    { id: 'meaning', label: '뜻', reply: '뜻을 알려주세요' },
    ...(example ? [{ id: 'example', label: '생활 속 예시', reply: '예시도 알려주세요' }] : []),
    ...(primary ? [{ id: 'concept', label: '한눈에 이해', reply: '핵심을 더 설명해 주세요' }] : []),
    ...(hasCheck ? [{ id: 'check', label: '확인 문제', reply: '문제를 풀어볼게요' }, { id: 'feedback', label: '해설', reply: '답변 보내기' }] : []),
  ];
  const resources: WordResource[] = [
    ...textVisuals.map((visual, index) => ({ id: `text-${index}`, label: visual.title, content: <WordVisuals visuals={[visual]} terms={visualTerms} emphasisWord={word.word} showTitle={false} /> })),
    ...(!textVisuals.length && detail.trim() ? [{
      id: 'detail', label: '자세히 보기', content: <div className="word-resource-explanation">{toParagraphs(detail).filter(Boolean).map((paragraph, index) => <p key={index} className="type-reading"><StudyText text={paragraph} word={word.word} /></p>)}</div>,
    }] : []),
    ...more.map((visual, index) => ({ id: `visual-${index}`, label: visual.title, content: <WordVisuals visuals={[visual]} terms={visualTerms} emphasisWord={word.word} showTitle={false} /> })),
    ...(related.length ? [{ id: 'related', label: '관련 용어', content: <WordCard word={word} section="references" validRelated={related} onRelatedClick={handleRelatedWordClick} newsItems={[]} newsLoading={false} keyword={word.word} visualTerms={visualTerms} /> }] : []),
    ...(newsItems.length ? [{ id: 'news', label: '뉴스', content: <WordCard word={word} section="references" validRelated={[]} onRelatedClick={handleRelatedWordClick} newsItems={newsItems} newsLoading={false} keyword={word.word} visualTerms={visualTerms} /> }] : []),
    ...(word.sources?.length ? [{ id: 'sources', label: '출처', content: <p className="word-resource-sources">{[...new Set(word.sources)].map(source => SOURCE_NAMES[source] ?? source).join(' · ')}</p> }] : []),
  ];
  const page = pages[pageIndex];
  const lastPage = pageIndex === pages.length - 1;
  const hasResourceChat = resourcePage !== null && resourcePage <= pageIndex;
  const resourceChat = hasResourceChat && (
    <div className="study-chat-resources" data-resource-chat tabIndex={-1} role="region" aria-label="더 알아보기">
      <StudyChatMessage sender="user">더 알아보기</StudyChatMessage>
      {resources.map(resource => <StudyChatMessage key={resource.id} className="study-chat-resource" data-resource-unit={resource.id}>
        <h2 className="study-chat-label">{resource.label}</h2>
        <div className="word-resource-content">{resource.content}</div>
      </StudyChatMessage>)}
    </div>
  );
  const reply = page.id === 'check'
    ? selectedAnswer === null ? '답을 선택해 주세요' : '답변 보내기'
    : lastPage ? lastWord ? '학습 마치기' : '다음 용어로' : pages[pageIndex + 1].reply;

  const goNext = () => {
    if (page.id === 'check') {
      if (selectedAnswer === null) return;
      setAnswerRevealed(true);
    }
    if (!lastPage) { setPageIndex(i => i + 1); return; }
    if (hasCheck && !answerRevealed) return;
    if (autoAdvance) {
      if (knownWords.length === 0) {
        logClick('activation_first_card');
        claimPromotion().then(amount => { if (amount) claimPromotionReward(amount); });
      }
      setKnownWords(prev => prev.some(w => w.id === word.id) ? prev : [...prev, word]);
      if (lastWord) { setWordIndex(words.length); return; }
      feedbackLearned();
    }
    if (lastWord) {
      navigate(backPath, { replace: true, state: { ...(backState as object | undefined), openFocus: true } });
      return;
    }
    setPageIndex(0);
    setSelectedAnswer(null);
    setAnswerRevealed(false);
    setResourcePage(null);
    setWordIndex(i => i + 1);
  };

  const goPrev = () => {
    if (pageIndex > 0) setPageIndex(i => i - 1);
  };

  const canPrev = pageIndex > 0;
  const slide = (dir: 1 | -1) => {
    if (sliding || (dir === -1 && !canPrev)) return;
    setSliding(true);
    setTimeout(() => {
      if (dir === 1) goNext(); else goPrev();
      setSliding(false);
    }, 220);
  };


  return (
    <>
    <div className="word-study-screen app-soft-screen flex flex-col h-full overflow-hidden">
      <header className="study-chat-header">
        <button type="button" className="study-chat-header-back" aria-label="학습 화면 나가기" onClick={() => navigate(backPath, { replace: true, state: { ...(backState as object | undefined), openFocus: true } })}>
          <ChevronLeft size={24} aria-hidden="true" />
        </button>
        <h1>{word.word}</h1>
      </header>

      <div className="sr-only" role="progressbar" aria-label={`${word.word} 페이지 진행률`} aria-valuemin={0} aria-valuemax={pages.length} aria-valuenow={pageIndex + 1} aria-valuetext={`${pageIndex + 1}/${pages.length} ${page.label}`}>
        <span aria-hidden="true" data-study-page-count>{pageIndex + 1}/{pages.length}</span>
      </div>

      <div className="word-study-layout">
      {/* 현재 용어의 대화 기록을 유지하고 새 메시지를 아래에 추가한다. */}
      <div
        ref={scrollRef}
        className="word-study-content word-study-chat [&::-webkit-scrollbar]:hidden"
      >
        {pages.slice(0, pageIndex).map((previous, index) => (
          <React.Fragment key={`${word.id}:${previous.id}:history`}>
            <StudyChatMessage className="study-chat-history" data-study-history={previous.id}>
            {previous.id === 'meaning' && <p className="type-reading"><StudyText text={spokenDefinition(word.meaning)} word={word.word} /></p>}
            {previous.id === 'example' && <p className="type-reading"><StudyText text={example ?? ''} word={word.word} /></p>}
            {previous.id === 'concept' && primary && <><p className="study-chat-label">한눈에 이해하기</p><WordVisuals visuals={[primary]} terms={visualTerms} emphasisWord={word.word} /></>}
            {previous.id === 'check' && question && <p className="type-reading">{question.type === 'word_to_meaning' ? `${question.promptMain}의 뜻은?` : question.promptMain}</p>}
            </StudyChatMessage>
          {resourcePage === index && resourceChat}
          {pages[index + 1].id !== 'feedback' && <StudyChatMessage sender="user">{pages[index + 1].reply}</StudyChatMessage>}
          </React.Fragment>
        ))}
        {page.id === 'feedback' && selectedAnswer !== null && question && (
          <StudyChatMessage sender="user" aria-label="내가 선택한 답">{question.options[selectedAnswer].label}</StudyChatMessage>
        )}
        <StudyChatMessage key={`${word.id}:${page.id}`} className="study-chat-current" data-study-unit={page.id}>
            {(page.id === 'meaning' || page.id === 'example') && <WordCard
              word={word}
              section={page.id === 'meaning' ? 'definition' : 'example'}
              onDetail={resources.length && !hasResourceChat ? () => setResourcePage(pageIndex) : undefined}
              validRelated={related}
              onRelatedClick={handleRelatedWordClick}
              newsItems={newsItems}
              newsLoading={newsLoading}
              keyword={word.word}
              visualTerms={visualTerms}
            />}
            {page.id === 'concept' && primary && <>
              <h1 className="type-page-title mb-6!">{word.word}, 한눈에 이해하기</h1>
              <div className="word-concept-content">
              <div className="word-concept-body">
              <WordVisuals visuals={[primary]} terms={visualTerms} emphasisWord={word.word} />
              {resources.length > 0 && !hasResourceChat && <button type="button" className="word-resource-entry" aria-label="더 알아보기" onClick={() => setResourcePage(pageIndex)}>더 알아보기<ChevronRight size={16} aria-hidden="true" /></button>}
              </div>
              </div>
            </>}
            {(page.id === 'check' || page.id === 'feedback') && question && <WordQuickCheck
              question={question}
              meaning={word.meaning}
              selected={selectedAnswer}
              revealed={answerRevealed}
              feedbackOnly={page.id === 'feedback'}
              onSelect={setSelectedAnswer}
            />}

        </StudyChatMessage>
        {resourcePage === pageIndex && resourceChat}
      </div>

      {/* 하단: 이전 · 다음 */}
      <div className="word-study-controls">
        <div className="study-chat-composer">
          {canPrev && <button type="button" onClick={() => slide(-1)} disabled={sliding} className="study-chat-back" aria-label="이전">
            <ChevronLeft size={20} /> <span className="sr-only">이전</span>
          </button>}
          <button type="button"
            data-word-next
            onClick={() => slide(1)}
            disabled={sliding || (page.id === 'check' && selectedAnswer === null)}
            className="study-chat-send"
          >
            <span>{reply}</span><span className="study-chat-send-icon"><ArrowRight size={20} aria-hidden="true" /></span>
          </button>
        </div>
      </div>
      </div>
    </div>

    {previewWord && <RelatedWordPreview initialWord={previewWord} lookup={wordLookup} onClose={() => setPreviewWord(null)} />}

    </>
  );
};

export default WordCardScreen;
