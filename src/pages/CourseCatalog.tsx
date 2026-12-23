import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Search, Check, LockKeyhole } from '../components/ui/OtterIcons';
import { ChevronRight } from '../components/ui/ControlIcons';
import { levelLabel } from '../constants';
import { useAppContext } from '../context/AppContext';
import type { PathNode, buildPath } from '../lib/path';
import { courseName } from '../lib/topicImages';
import './CourseCatalog.css';

type CourseTopic = {
  category: string;
  level: string;
  index: number;   // 난이도와 상관없는 전체 순번. /course?topic= 값이다
  locked: boolean;
  parts: { section: ReturnType<typeof buildPath>[number] }[];
};

// 전체 탭은 같은 주제명이 난이도마다 반복돼 두지 않는다. 처음엔 지금 배우는 주제의 난이도를 연다
const LEVEL_TABS = ['기초', '중급', '고급', '심화'];
// 주제 고르기에서 주제를 묶는 분야. 목록에 없는 주제는 마지막 묶음에 넣는다
const TOPIC_GROUPS: { name: string; categories: string[] }[] = [
  { name: '경제의 기본', categories: ['경제 기초 개념', '가계·소비·부동산', '물가·인플레이션', '경기·성장·국민소득', '고용·노동·분배'] },
  { name: '돈과 은행', categories: ['금리·통화정책·중앙은행', '은행·금융제도', '금융안정·건전성 규제', '지급결제·화폐', '핀테크·디지털·신산업'] },
  { name: '투자', categories: ['주식·채권시장', '파생상품·펀드·투자', '외환·환율'] },
  { name: '나라와 세계', categories: ['재정·조세·사회보장', '국제수지·무역·통상', '국제기구·세계경제'] },
  { name: '회사와 경영', categories: ['기업·산업·회계', '재무제표·재무관리', '경영일반·인사조직', '경영전략·마케팅'] },
  { name: '그 밖의 주제', categories: [] },
];
const topicGroup = (category: string) => (TOPIC_GROUPS.find(group => group.categories.includes(category)) ?? TOPIC_GROUPS.at(-1)!).name;
// 좁은 타일에서 가운뎃점 뒤로만 줄을 바꾼다
const breakAtDots = (text: string) => text.replaceAll('·', '\u2060·\u200b');

// 주제 고르기(/course/topics). 단계 진행은 코스 화면과 같은 계산을 쓰도록 CourseScreen에서 받는다
export const CourseCatalog = ({ topics, focusTopic, isDone }: {
  topics: CourseTopic[];
  focusTopic: CourseTopic | null | undefined;
  isDone: (node: PathNode) => boolean;
}) => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { allWords } = useAppContext();
  const topicSteps = (topic: CourseTopic) => topic.parts.reduce((acc, part) => { const steps = part.section.nodes; return { done: acc.done + steps.filter(isDone).length, total: acc.total + steps.length }; }, { done: 0, total: 0 });
  const topicStepsDone = (topic: CourseTopic) => { const steps = topicSteps(topic); return steps.total > 0 && steps.done >= steps.total; };
  const requestedLevel = searchParams.get('level') ?? '';
  const selectedLevel = LEVEL_TABS.includes(requestedLevel) ? requestedLevel : focusTopic?.level ?? LEVEL_TABS[0];
  const setSelectedLevel = (level: string) => {
    setSearchParams({ level }, { replace: true });
    document.querySelector('.course-screen')?.scrollTo({ top: 0 });
  };
  const [wordQuery, setWordQuery] = useState('');
  const normalizedQuery = wordQuery.replace(/\s/g, '').toLowerCase();
  // ponytail: 용어명 부분 일치만 본다. 뜻까지 찾을 일이 생기면 meaning도 넣는다
  const wordResults = normalizedQuery
    ? allWords.filter(word => word.word.replace(/\s/g, '').toLowerCase().includes(normalizedQuery)).slice(0, 30)
    : [];
  const visibleTopics = topics.filter(topic => topic.level === selectedLevel);

  return (
    <>
      <header className="course-catalog-hero">
        <h1 id="course-catalog-title" tabIndex={-1} className="type-page-title">주제 고르기</h1>
      </header>
      <div className="course-catalog-controls">
        <label className="course-catalog-search">
          <Search size={18} aria-hidden="true" />
          <input type="search" value={wordQuery} onChange={event => setWordQuery(event.target.value)} placeholder="용어 검색" aria-label="용어 검색" enterKeyHint="search" className="course-word-search" />
        </label>
        {!normalizedQuery && <div role="tablist" aria-label="학습 난이도" className="course-home-filters">
          {LEVEL_TABS.map((level, index) => <button
            key={level}
            id={`course-level-${index}`}
            type="button"
            role="tab"
            aria-selected={selectedLevel === level}
            aria-controls="course-level-panel"
            tabIndex={selectedLevel === level ? 0 : -1}
            onClick={() => setSelectedLevel(level)}
            onKeyDown={event => {
              const next = event.key === 'ArrowRight' ? (index + 1) % LEVEL_TABS.length
                : event.key === 'ArrowLeft' ? (index + LEVEL_TABS.length - 1) % LEVEL_TABS.length
                : event.key === 'Home' ? 0 : event.key === 'End' ? LEVEL_TABS.length - 1 : null;
              if (next === null) return;
              event.preventDefault();
              setSelectedLevel(LEVEL_TABS[next]);
              event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
            }}
            className="course-home-filter"
          >{levelLabel(level)}</button>)}
        </div>}
      </div>
      {normalizedQuery && <section aria-label="검색 결과" className="course-home-catalog">
        {wordResults.length === 0 && <p className="type-supporting py-5 text-center">찾는 용어가 없어. 다른 말로 찾아볼까?</p>}
        <ul className="course-word-results">
          {wordResults.map(word => <li key={word.id}>
            <button type="button" className="course-word-result" onClick={() => navigate('/word-card', { state: { words: [word], index: 0, backPath: '/course/topics' } })}>
              <span className="course-word-result-body">
                <span className="course-word-result-title">{word.word}</span>
                <span className="course-word-result-meaning">{word.meaning}</span>
              </span>
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </li>)}
        </ul>
      </section>}
      {!normalizedQuery && <section id="course-level-panel" role="tabpanel" aria-labelledby={`course-level-${LEVEL_TABS.indexOf(selectedLevel)}`} tabIndex={0} className="course-home-catalog">
        <div className="course-home-catalog-heading">
          <h2>{`${levelLabel(selectedLevel)} 주제`}</h2><span>{visibleTopics.length}개 주제</span>
        </div>

        {visibleTopics.length === 0 && <p className="type-supporting py-5 text-center">이 난이도는 준비 중. 다른 주제부터 접수하자.</p>}
        {/* 지금 배울 주제는 분야와 상관없이 맨 위에 크게 둔다 */}
        {visibleTopics.filter(topic => topic.index === focusTopic?.index).map(topic => {
          const steps = topicSteps(topic);
          const part = topic.parts.find(item => item.section.nodes.some(node => !isDone(node))) ?? topic.parts[0]!;
          return <button key={topic.index} type="button" data-topic-index={topic.index} data-current aria-current="step" className="topic-hero" onClick={() => navigate(`/course?topic=${topic.index}`)}>
            <img className="topic-hero-otter" src="/otter/poses/otter-lesson.svg" alt="" aria-hidden="true" />
            <span className="sr-only">{levelLabel(topic.level)} </span>
            <span className="topic-hero-copy">
              <span className="topic-hero-eyebrow">{steps.done > 0 ? '이어 배우기' : '여기부터 시작'} </span>
              <span className="topic-hero-title">{breakAtDots(topic.category)} </span>
              <span className="topic-hero-course">{courseName(part.section.course)} </span>
            </span>
            <span className="topic-hero-progress">
              <span className="topic-bar" aria-hidden="true"><span style={{ width: `${steps.done / steps.total * 100}%` }} /></span>
              <span>{steps.done}/{steps.total}<span className="sr-only">단계 완료</span></span>
            </span>
          </button>;
        })}
        {/* 버튼은 TDS 대신 직접 그린다(TDS 버튼의 가운데 정렬이 iOS 웹뷰에서 내용을 가운데로 몰았다) */}
        {TOPIC_GROUPS.map(group => {
          const items = visibleTopics.filter(topic => topic.index !== focusTopic?.index && topicGroup(topic.category) === group.name);
          return items.length > 0 && <section key={group.name} className="topic-group" aria-label={group.name}>
            <h3>{group.name}</h3>
            <div className="topic-tiles">
              {items.map(topic => {
                const steps = topicSteps(topic);
                const done = topicStepsDone(topic);
                return <button key={topic.index} type="button" disabled={topic.locked} data-topic-index={topic.index} data-complete={done || undefined} className="topic-tile" onClick={() => navigate(`/course?topic=${topic.index}`)}>
                  <span className="sr-only">{levelLabel(topic.level)} </span>
                  <span className="topic-tile-title">{breakAtDots(topic.category)} </span>
                  <span className="topic-tile-meta">
                    {topic.locked ? <><LockKeyhole size={14} aria-hidden="true" />잠김</>
                      : done ? <><Check size={16} aria-hidden="true" />완료</>
                      : steps.done > 0 ? <><span className="topic-bar" aria-hidden="true"><span style={{ width: `${steps.done / steps.total * 100}%` }} /></span><span>{steps.done}/{steps.total}<span className="sr-only">단계 완료</span></span></>
                      : `${steps.total}단계`}
                  </span>
                </button>;
              })}
            </div>
          </section>;
        })}
      </section>}
    </>
  );
};
