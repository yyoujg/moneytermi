import React, { useRef, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ExternalLink } from '../components/ui/OtterIcons';
import { ArrowRight, ChevronLeft, ChevronRight } from '../components/ui/ControlIcons';
import type { Word, WordVisual } from '../types';
import { useAppContext } from '../context/AppContext';
import { logClick } from '../lib/analytics';
import { openExternalUrl } from '../lib/external';
import { claimPromotion } from '../lib/promotion';
import { useNews, type NaverNewsItem } from '../hooks/useNews';
import { navigateAfterLearning } from '../lib/dailyAlarmPrompt';
import { ENERGY_ACTION_COST } from '../constants';
import { feedbackLearned, feedbackLessonComplete } from '../lib/feedback';
import { Card } from '../components/ui/Card';
import { LearningCompletionScreen } from '../components/learning/LearningCompletionScreen';
import { StudyChatMessage } from '../components/learning/StudyChatMessage';
import { WordMeaningCard } from '../components/learning/WordMeaningCard';
import { StudyText } from '../components/learning/StudyText';
import { WordQuickCheck } from '../components/learning/WordQuickCheck';
import { additionalMeaning, spokenDefinition } from '../lib/learningText';
import { buildWordLessonCheck, wordLessonVisuals } from '../lib/wordLesson';
import { WordVisuals } from '../components/learning/WordVisuals';
import { buildWordLookup, relatedWordNames, type WordLookup } from '../lib/wordLookup';
import './WordCardScreen.css';


const EMPTY_WORDS: Word[] = [];

const stripHtml = (s: string) => {
  const tmp = document.createElement('div');
  tmp.innerHTML = s.replace(/<[^>]*>/g, '');
  return tmp.textContent ?? '';
};

// 뉴스 제목 속 용어를 주황 형광으로. 캡처 그룹으로 나누면 홀수 인덱스가 매치다.
const Highlight = ({ text, keyword }: { text: string; keyword: string }) => {
  const source = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (!source) return <>{text}</>;
  const parts = text.split(new RegExp(`(${source})`, 'gi'));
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

// 추가 자료의 뉴스 목록: 이 용어가 기사에서 어떻게 쓰였는지 제목과 링크만 보여준다
const NewsList = ({ word, items }: { word: Word; items: NaverNewsItem[] }) => (
  <Card pad="md" className="flex flex-col">
    {items.map((item, i) => (
      <button
        key={i}
        type="button"
        onClick={() => { logClick('news_link_click', { word: word.word }); openExternalUrl(item.link); }}
        className="flex items-start gap-3 py-3 border-b border-[var(--color-line)] last:border-0 active:opacity-60 text-left"
      >
        <div className="min-w-0 flex-1">
          <p className="type-item-title break-keep line-clamp-2">
            <Highlight text={stripHtml(item.title)} keyword={word.word} />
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
);

// 관련 용어는 누르면 그 자리에서 뜻만 펼친다. 다른 용어를 누르면 앞의 것은 접힌다
const RelatedTerms = ({ names, meaningOf }: { names: string[]; meaningOf: (name: string) => string | undefined }) => (
  <Card pad="md" className="word-related-terms flex flex-col">
    {names.map(name => (
      <details key={name} name="related-term" onToggle={event => { if (event.currentTarget.open) event.currentTarget.scrollIntoView?.({ block: 'nearest' }); }}>
        <summary className="type-item-title">{name}<ChevronRight size={16} aria-hidden="true" /></summary>
        <p className="type-body">{meaningOf(name)}</p>
      </details>
    ))}
  </Card>
);

// ── 메인 ─────────────────────────────────────────────────────────
const WordCardScreen = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { courses, allWords, knownWords, knownIds, viewedIds, hydrated, setKnownWords, claimPromotionReward, spendEnergy } = useAppContext();
  const wordLookup = React.useMemo(() => buildWordLookup(allWords, courses), [allWords, courses]);
  const scrollRef = useRef<HTMLDivElement>(null);

  const state = location.state as {
    words: Word[];
    index: number;
    backPath?: string;
    backState?: unknown;
    autoAdvance?: boolean;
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
  const [selectedAnswer, setSelectedAnswer] = React.useState<number | null>(null);
  const [answerRevealed, setAnswerRevealed] = React.useState(false);
  const [openedResources, setOpenedResources] = React.useState<{ id: string; page: number }[]>([]);


  // 로딩이 끝났는데도 보여줄 단어가 없으면 돌아간다. 렌더 중 navigate는 안 된다.
  const noWords = words.length === 0 && !(isDeepLink && (courses.length === 0 || !hydrated));
  useEffect(() => { if (noWords) navigate(backPath, { replace: true }); }, [backPath, navigate, noWords]);

  // 대화가 진행되면 새 메시지가 보이도록 마지막까지 스크롤한다.
  useEffect(() => {
    const content = scrollRef.current;
    if (!content) return;
    const lastResource = openedResources.at(-1);
    const showsResource = lastResource?.page === pageIndex;
    const message = content.querySelector(showsResource ? `[data-resource-unit="${lastResource.id}"]` : '[data-study-unit]');
    // 말풍선 위에 놓인 달리 프로필까지 보이도록 프로필을 포함한 묶음의 위치에 맞춘다.
    const turn = message?.closest('.study-chat-turn') ?? message;
    const messageTop = turn ? turn.getBoundingClientRect().top - content.getBoundingClientRect().top + content.scrollTop - 12 : content.scrollHeight;
    const top = Math.max(0, Math.min(messageTop, content.scrollHeight - content.clientHeight));
    const firstMessage = pageIndex === 0 && !showsResource;
    content.scrollTo({ top: firstMessage ? 0 : top, behavior: firstMessage ? 'auto' : 'smooth' });
    if (showsResource && message instanceof HTMLElement) message.focus({ preventScroll: true });
  }, [wordIndex, pageIndex, openedResources]);

  // 뉴스 (현재 단어 로드 + 다음 단어 prefetch)
  const { newsItems } = useNews(words, wordIndex);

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
    // 코스 단계(노드)를 끝낼 때마다 에너지 1. 퀴즈·유닛 총복습은 QuizScreen이 쓴다
    if (state?.nodeId) void spendEnergy(ENERGY_ACTION_COST, 'lesson_complete');
    if (!state?.nodeId) navigate(backPath, { replace: true, state: { ...(backState as object | undefined), openFocus: true } });
  }, [wordIndex, words.length, autoAdvance, state?.courseId, state?.nodeId, navigate, backPath, backState, spendEnergy]);

  // 설명 글에서 강조할 다른 용어들(지금 단어는 빼고)
  const curName = words[wordIndex]?.word;
  const allTermNames = React.useMemo(() => allWords.map(w => w.word), [allWords]);
  const termNames = React.useMemo(() => allTermNames.filter(n => n !== curName), [allTermNames, curName]);
  const meaningOf = React.useCallback((name: string) => wordLookup.byName.get(name)?.meaning, [wordLookup]);
  const visualTerms = React.useMemo(
    () => ({ names: termNames, meaningOf }),
    [meaningOf, termNames],
  );
  const currentWord = words[wordIndex];
  const question = React.useMemo(() => currentWord
    ? buildWordLessonCheck(currentWord, knownWords, [...words, ...allWords])
    : null, [currentWord, knownWords, words, allWords]);

  // autoAdvance 완료 화면
  if (autoAdvance && words.length > 0 && wordIndex >= words.length) {
    if (!state?.nodeId) return null;
    const learnedTotal = new Set([...viewedIds, ...words.map(item => item.id)]).size;
    return (
      <LearningCompletionScreen
        theme="lesson"
        title={<>용어 <strong>{words.length}개</strong>, 이제 내 거야!</>}
        subtitle={learnedTotal > words.length ? <>지금까지 <strong>{learnedTotal.toLocaleString()}개</strong>나 살펴봤어</> : '첫 학습부터 끝까지 해냈어.'}
        actionLabel="확인"
        onAction={() => void navigateAfterLearning(navigate, backPath, { ...(backState as object | undefined), openFocus: true })}
      >
        <ul className="lesson-complete-words" aria-label="이번에 해낸 용어">
          {words.map(item => <li key={item.id}>{item.word}</li>)}
        </ul>
      </LearningCompletionScreen>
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
    { id: 'meaning', label: '뜻', reply: '뜻을 알려줘' },
    ...(example ? [{ id: 'example', label: '생활 속 예시', reply: '예시도 알려줘' }] : []),
    ...(primary ? [{ id: 'concept', label: '한눈에 이해', reply: '핵심을 더 설명해 줘' }] : []),
    ...(hasCheck ? [{ id: 'check', label: '확인 문제', reply: '문제를 풀어볼게' }, { id: 'feedback', label: '해설', reply: '답변 보내기' }] : []),
  ];
  const visualPart = (visual: WordVisual) => ({ title: visual.type === 'quiz' || visual.type === 'tutor' ? '' : visual.title, content: <WordVisuals visuals={[visual]} terms={visualTerms} emphasisWord={word.word} showTitle={false} /> });
  const explanations = textVisuals.length ? textVisuals.map(visualPart) : detail.trim() ? [{
    title: '자세히 보기', content: <div className="word-resource-explanation">{toParagraphs(detail).filter(Boolean).map((paragraph, index) => <p key={index} className="type-reading"><StudyText text={paragraph} word={word.word} /></p>)}</div>,
  }] : [];
  const charts = more.map(visualPart);
  const references = [
    ...(related.length ? [{ title: '관련 용어', content: <RelatedTerms names={related} meaningOf={meaningOf} /> }] : []),
    ...(newsItems.length ? [{ title: '뉴스', content: <NewsList word={word} items={newsItems} /> }] : []),
  ];
  // 버튼은 최대 세 개로 묶는다. 자료가 하나뿐인 묶음은 그 자료 이름을 버튼에 쓴다.
  const resources = [
    { id: 'explanation', label: '쉽게 설명', parts: explanations },
    { id: 'charts', label: '표와 그래프', parts: charts },
    { id: 'references', label: '관련 용어와 뉴스', parts: references },
  ].filter(group => group.parts.length > 0).map(group => ({
    ...group,
    label: group.parts.length === 1 ? group.parts[0].title : group.label,
  }));
  const page = pages[pageIndex];
  const lastPage = pageIndex === pages.length - 1;
  // 이전 단계로 돌아가면 뒤 단계에서 연 자료는 대화에서 빠지므로 버튼도 다시 보인다.
  const remainingResources = resources.filter(resource => !openedResources.some(opened => opened.id === resource.id && opened.page <= pageIndex));
  const openResource = (id: string) => setOpenedResources(previous => [...previous.filter(opened => opened.id !== id), { id, page: pageIndex }]);
  const resourceChat = (index: number) => openedResources.filter(opened => opened.page === index).map(({ id }) => {
    const resource = resources.find(item => item.id === id);
    return resource && (
      <div key={id} className="study-chat-resources" data-resource-unit={id} tabIndex={-1} role="region" aria-label={resource.label}>
        <StudyChatMessage sender="user">{resource.label}</StudyChatMessage>
        {resource.parts.map(part => <StudyChatMessage key={part.title} className="study-chat-resource anim-fade-up" data-resource-part>
          {resource.parts.length > 1 && <h2 className="study-chat-label">{part.title}</h2>}
          <div className="word-resource-content">{part.content}</div>
        </StudyChatMessage>)}
      </div>
    );
  });
  const reply = page.id === 'check'
    ? selectedAnswer === null ? '답을 골라줘' : '답변 보내기'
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
    setOpenedResources([]);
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
    <main className="word-study-screen app-soft-screen flex flex-col h-full overflow-hidden">
      <header className="study-chat-header">
        <h1>{word.word}</h1>
        <div className="sr-only" role="progressbar" aria-label={`${word.word} 페이지 진행률`} aria-valuemin={0} aria-valuemax={pages.length} aria-valuenow={pageIndex + 1} aria-valuetext={`${pageIndex + 1}/${pages.length} ${page.label}`}>
          <span aria-hidden="true" data-study-page-count>{pageIndex + 1}/{pages.length}</span>
        </div>
      </header>

      <div className="word-study-layout">
      {/* 현재 용어의 대화 기록을 유지하고 새 메시지를 아래에 추가한다. */}
      <div
        ref={scrollRef}
        className="word-study-content word-study-chat [&::-webkit-scrollbar]:hidden"
      >
        {pages.slice(0, pageIndex).map((previous, index) => (
          <React.Fragment key={`${word.id}:${previous.id}:history`}>
            <StudyChatMessage className="study-chat-history" data-study-history={previous.id}>
            {previous.id === 'meaning' && <p className="type-reading study-key-definition"><StudyText text={spokenDefinition(word.meaning)} word={word.word} /></p>}
            {previous.id === 'example' && <p className="type-reading"><StudyText text={example ?? ''} word={word.word} /></p>}
            {previous.id === 'concept' && primary && <WordVisuals visuals={[primary]} terms={visualTerms} emphasisWord={word.word} />}
            {previous.id === 'check' && question && <p className="type-reading">{question.type === 'word_to_meaning' ? `${question.promptMain}의 뜻은?` : question.promptMain}</p>}
            </StudyChatMessage>
          {resourceChat(index)}
          {pages[index + 1].id !== 'feedback' && <StudyChatMessage sender="user">{pages[index + 1].reply}</StudyChatMessage>}
          </React.Fragment>
        ))}
        {page.id === 'feedback' && selectedAnswer !== null && question && (
          <StudyChatMessage sender="user" aria-label="내가 선택한 답">{question.options[selectedAnswer].label}</StudyChatMessage>
        )}
        <StudyChatMessage key={`${word.id}:${page.id}`} className="study-chat-current anim-fade-up" data-study-unit={page.id}>
            {(page.id === 'meaning' || page.id === 'example') && <div className="word-study-dialogue">
              <WordMeaningCard word={word} section={page.id === 'meaning' ? 'definition' : 'example'} />
            </div>}
            {page.id === 'concept' && primary && <>
              <h2 className="sr-only">{word.word}, 한눈에 이해하기</h2>
              <div className="word-concept-content">
              <div className="word-concept-body">
              <WordVisuals visuals={[primary]} terms={visualTerms} emphasisWord={word.word} />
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
        {resourceChat(pageIndex)}
        {page.id !== 'check' && page.id !== 'feedback' && remainingResources.length > 0 && (
          <div className="study-chat-suggestions" role="group" aria-label="더 알아보기">
            {remainingResources.map(resource => <button key={resource.id} type="button" onClick={() => openResource(resource.id)}>{resource.label}</button>)}
          </div>
        )}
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
    </main>

    </>
  );
};

export default WordCardScreen;
