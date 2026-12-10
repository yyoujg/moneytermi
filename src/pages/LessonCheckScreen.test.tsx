import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Word } from '../types';
import { lessonChecks } from '../lib/quiz';
import { feedbackCorrect, feedbackWrong } from '../lib/feedback';
import { logClick } from '../lib/analytics';
import LessonCheckScreen from './LessonCheckScreen';
import expandedChecks from '../../supabase/content/lesson-checks-20261016.json';
import type { CustomQuiz } from '../lib/quiz';

vi.mock('../lib/feedback', () => ({ feedbackCorrect: vi.fn(), feedbackWrong: vi.fn() }));
vi.mock('../lib/analytics', () => ({ logClick: vi.fn() }));
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { value: true, configurable: true });

const word = (id: number, visuals?: Word['visuals']): Word => ({
  id, word: `용어${id}`, meaning: '뜻', detailedMeaning: '', newsExample: '', hint: '', difficulty: 1, visuals,
});

const check = { type: 'quiz' as const, lessonCheck: true as const, q: '이 상황에서 어떤 변화가 생길까요?', options: ['오른다', '내린다', '같다', '모른다'], answer: 0, explanation: '수요가 늘었으므로 가격이 올라요.' };

let cleanup = () => {};
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const CourseDestination = () => {
  const location = useLocation();
  return <div>코스 화면 {location.pathname}{location.search}</div>;
};

const mount = (entry: string | { pathname: string; state: unknown }) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => root.render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/lesson-check" element={<LessonCheckScreen />} />
        <Route path="/course" element={<CourseDestination />} />
      </Routes>
    </MemoryRouter>
  ));
  cleanup = () => { act(() => root.unmount()); container.remove(); };
  const click = (label: string) => {
    const button = [...container.querySelectorAll('button')].find(el => {
      const choiceLabel = el.querySelector('[data-lesson-check-label]')?.textContent;
      const text = (choiceLabel ?? [...el.childNodes].filter(node => node.nodeType === Node.TEXT_NODE).map(node => node.textContent).join('')).replace(/\u00a0/g, ' ').trim();
      return text === label;
    });
    expect(button, `버튼: ${label}`).toBeDefined();
    act(() => button!.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  };
  return { container, click };
};

describe('레슨 이해 확인', () => {
  it('답변 전에는 문제 옆 설명 수달만 두고 정답은 노출하지 않으며 선택·채점·로그·복귀를 유지한다', () => {
    const { container, click } = mount({ pathname: '/lesson-check', state: { words: [word(1, [check])], backPath: '/course', courseId: 'example-course', nodeId: 'example-node' } });
    expect([...container.querySelectorAll('img:not([data-num-icon])')].map(img => img.getAttribute('data-otter'))).toEqual(['quiz']);
    expect(container.querySelector('[data-lesson-check-result]')).toBeNull();
    expect(container.querySelectorAll('button[data-own-sfx]')).toHaveLength(4);
    expect(logClick).toHaveBeenCalledWith('lesson_check_start', { course_id: 'example-course', node_id: 'example-node', total: 1 });
    click('내린다');
    expect(feedbackWrong).toHaveBeenCalledTimes(1);
    expect(feedbackCorrect).not.toHaveBeenCalled();
    expect(logClick).toHaveBeenCalledWith('lesson_check_answer', { course_id: 'example-course', node_id: 'example-node', word_id: 1, correct: false, attempt: 1 });
    click('다음 문제');
    expect(container.querySelector('[data-lesson-check-complete]')).toBeNull();
    click('오른다'); click('결과 보기');
    expect(logClick).toHaveBeenCalledWith('lesson_check_complete', { course_id: 'example-course', node_id: 'example-node', total: 1, correct: 0, attempts: 2, attempt: 2 });
    expect(container.querySelector('[data-lesson-check-complete]')).not.toBeNull();
    click('코스에서 이어 하기');
    expect(container.textContent).toContain('코스 화면');
  });

  it.each([0, 1, 2, 173, 220])('신규 문항 %i의 정답과 해설을 표시하고 완료한다', index => {
    const entry = expandedChecks[index];
    const quiz = entry.quiz as CustomQuiz;
    const { container, click } = mount({ pathname: '/lesson-check', state: { words: [word(entry.wordId, [quiz])] } });
    expect(container.textContent?.replace(/\u00a0/g, ' ')).toContain(quiz.q);
    click(quiz.options[quiz.answer]);
    expect(container.textContent).toContain('정답. 이 정도쯤이야.');
    expect(container.textContent?.replace(/\u00a0/g, ' ')).toContain(quiz.explanation);
    click('계속하기');
    expect(container.querySelector('[data-lesson-check-complete]')).toBeNull();
    expect(container.textContent).toContain('코스 화면');
  });

  it('정답 수달과 말풍선을 보여주고 완료 행동은 기존 주황으로 구분한다', () => {
    const { container, click } = mount({ pathname: '/lesson-check', state: { nodeId: 'lesson-node', words: [word(1, [check]), word(2, [check])] } });
    click('오른다');
    const correct = container.querySelector('[data-lesson-check-result="correct"]');
    expect(correct).toHaveClass('lesson-feedback-answer');
    expect(container.querySelector('.lesson-feedback-intro img[data-otter="correct"]')).toHaveAttribute('aria-hidden', 'true');
    expect(container.querySelector('.lesson-feedback-intro h1')).toHaveTextContent('정답. 이 정도쯤이야.');
    expect(container.querySelector('.lesson-feedback-status-icon')).toBeNull();
    expect(container.querySelector('.lesson-feedback-answer :is(svg, img[data-icon])')).toBeNull();
    expect(container.querySelector('[class*="answer-soft"]')).toBeNull();
    expect(correct).toHaveAttribute('aria-label', '오른다, 정답');
    expect(correct).toHaveTextContent('정답');
    expect(container.querySelector('[data-lesson-check-feedback="correct"]')).toHaveClass('lesson-feedback-card');
    expect(container.querySelector('.lesson-feedback-reason')).toHaveTextContent(check.explanation);
    expect(container.querySelector('[class*="success-"]')).toBeNull();
    click('다음 문제');
    click('오른다');
    click('결과 보기');
    expect(container.querySelector('[data-lesson-check-complete]')).toHaveClass('lesson-complete-screen');
    expect(container.querySelector('.lesson-complete-hero img[data-otter="complete"]')).toHaveAttribute('aria-hidden', 'true');
    expect([...container.querySelectorAll('button')].find(button => button.textContent?.includes('코스에서 이어 하기'))).toHaveAttribute('data-tone', 'primary');
    expect(container.querySelector('[class*="success-"]')).toBeNull();
  });

  it('오답 수달과 말풍선, 중성 내 선택과 정답으로 알려준다', () => {
    const { container, click } = mount({ pathname: '/lesson-check', state: { words: [word(1, [check])] } });
    click('내린다');
    expect(container.querySelector('.lesson-feedback-intro img[data-otter="retry"]')).toHaveAttribute('aria-hidden', 'true');
    expect(container.querySelector('.lesson-feedback-intro h1')).toHaveTextContent('첫 판은 몸풀기. 정답 보자.');
    expect(container.querySelector('[data-lesson-check-result="wrong"]')).toHaveClass('lesson-feedback-my-answer');
    expect(container.querySelector('[class*="danger-"], [class*="answer-soft"], [class*="success-"]')).toBeNull();
    expect(container.querySelector('.lesson-feedback-my-answer :is(svg, img[data-icon])')).toBeNull();
    expect(container.querySelector('[data-lesson-check-result="wrong"]')).toHaveTextContent('내 선택');
    expect(container.querySelector('[data-lesson-check-result="correct"]')).toHaveTextContent('정답');
    expect(container.querySelector('[data-lesson-check-feedback="wrong"]')).toHaveClass('lesson-feedback-card');
    expect(container.querySelectorAll('button[data-own-sfx]')).toHaveLength(0);
    expect(container.querySelector('.lesson-feedback-reason')).toHaveTextContent(check.explanation);
    expect([...container.querySelectorAll('button')].map(button => button.textContent)).toEqual(['다음 문제']);
  });

  it('한 문제 정답 뒤에는 상황과 해설을 보여주고 결과 없이 복귀한다', () => {
    const { container, click } = mount({ pathname: '/lesson-check', state: { words: [word(1, [check])] } });
    click('오른다');
    expect(container.querySelector('.lesson-feedback-intro h1')).toHaveTextContent('정답. 이 정도쯤이야.');
    expect(document.activeElement).toBe(container.querySelector('.lesson-feedback-intro h1'));
    expect(container.querySelector('.lesson-feedback-question')).toHaveTextContent(check.q);
    expect(container.querySelector('.lesson-feedback-reason')).toHaveTextContent('핵심? 내가 짚어줄게');
    expect([...container.querySelectorAll('button')].map(button => button.textContent)).toEqual(['계속하기']);
    click('계속하기');
    expect(container.querySelector('[data-lesson-check-complete]')).toBeNull();
    expect(container.textContent).toContain('코스 화면');
  });

  it('여러 문제의 추가 연습도 노드 완료가 아니면 결과 없이 복귀한다', () => {
    const { container, click } = mount({ pathname: '/lesson-check', state: { words: [word(1, [check]), word(2, [check])] } });
    click('오른다'); click('다음 문제'); click('오른다'); click('계속하기');
    expect(container).toHaveTextContent('코스 화면');
    expect(container.querySelector('[data-lesson-check-complete]')).toBeNull();
  });

  it('오답을 다른 문제 뒤에 자동으로 붙이고 별도 복습 화면을 열지 않는다', () => {
    const second = { ...check, q: '두 번째 상황' };
    const { container, click } = mount({ pathname: '/lesson-check', state: { nodeId: 'lesson-node', words: [word(1, [check]), word(2, [second])] } });
    click('내린다'); click('다음 문제');
    expect(container).toHaveTextContent('두 번째 상황');
    click('오른다'); click('다음 문제');
    expect(container).toHaveTextContent(check.q);
    expect(container.querySelector('[data-lesson-check-complete]')).toBeNull();
    click('오른다'); click('결과 보기');
    expect(container.querySelector('[data-lesson-check-summary]')).toHaveTextContent('1/ 2');
    expect([...container.querySelectorAll('button')].some(button => button.textContent?.includes('틀린 문제 다시 풀기'))).toBe(false);
  });

  it('마지막 문제의 오답도 바로 다시 풀고 첫 시도 성적을 유지한다', () => {
    const second = { ...check, q: '두 번째 상황', options: ['확대', '축소'] };
    const { container, click } = mount({ pathname: '/lesson-check', state: { nodeId: 'lesson-node', words: [word(1, [check]), word(2, [second])] } });
    click('오른다'); click('다음 문제'); click('축소'); click('다음 문제');
    expect(container.querySelector('h1')).toHaveTextContent('틀린 문제 다시 풀기');
    expect(container).toHaveTextContent('두 번째 상황');
    click('확대'); click('결과 보기');
    expect(container.querySelector('.lesson-complete-score')).toHaveTextContent('1/ 2');
    expect(container.querySelector('[data-lesson-check-summary]')).toHaveAttribute('aria-label', '첫 풀이 결과');
  });


  it('다시 틀린 문제를 현재 맨 뒤에 붙이고 중간 완료 없이 한 번만 기록한다', () => {
    const { container, click } = mount({ pathname: '/lesson-check', state: { words: [word(1, [check]), word(2, [{ ...check, q: '두 번째 상황' }])], courseId: 'course', nodeId: 'node', backPath: '/course?topic=2' } });
    click('내린다'); click('다음 문제'); click('내린다'); click('다음 문제');
    click('내린다'); click('다음 문제');
    expect(container).toHaveTextContent('두 번째 상황');
    click('오른다'); click('다음 문제');
    expect(container).toHaveTextContent(check.q);
    click('오른다'); click('결과 보기');
    expect(container.querySelector('.lesson-complete-score')).toHaveTextContent('0/ 2');
    expect(vi.mocked(logClick).mock.calls.filter(([event]) => event === 'lesson_check_complete')).toHaveLength(1);
    expect(logClick).toHaveBeenCalledWith('lesson_check_complete', expect.objectContaining({ total: 2, correct: 0, attempts: 5 }));
    expect(vi.mocked(logClick).mock.calls.filter(([event]) => event === 'lesson_check_answer').map(([, data]) => [data?.word_id, data?.correct, data?.attempt])).toEqual([[1, false, 1], [2, false, 1], [1, false, 2], [2, true, 2], [1, true, 3]]);
    click('코스에서 이어 하기'); expect(container).toHaveTextContent('/course?topic=2');
  });

  it('한 문제만 맞히면 결과 없이 원래 코스 주제로 복귀한다', () => {
    const { container, click } = mount({ pathname: '/lesson-check', state: { words: [word(1, [check])], backPath: '/course?topic=3' } });
    click('오른다'); click('계속하기');
    expect(container.querySelector('[data-lesson-check-complete]')).toBeNull();
    expect(container.querySelector('[data-lesson-check-first-result]')).toBeNull();
    expect(container.querySelector('[aria-label="이전 재도전 결과"]')).toBeNull();
    expect(container.textContent).toContain('코스 화면 /course?topic=3');
  });

  it('한 문제의 오답도 다시 맞힌 후 원래 코스 주제로 돌아간다', () => {
    const { container, click } = mount({ pathname: '/lesson-check', state: { words: [word(1, [check])], backPath: '/course?topic=1' } });
    click('내린다'); click('다음 문제'); click('오른다'); click('계속하기');
    expect(container).toHaveTextContent('/course?topic=1');
  });

  it('문제가 없는 레슨도 다음 학습 선택 시 원래 코스 주제로 복귀한다', () => {
    const { container, click } = mount({ pathname: '/lesson-check', state: { words: [word(1)], backPath: '/course?topic=4' } });
    click('다음 학습 선택하기');
    expect(container.textContent).toContain('코스 화면 /course?topic=4');
    expect(logClick).not.toHaveBeenCalled();
  });

  it('해설이 있는 전용 문항만 용어당 하나 고른다', () => {
    const words = [
      word(1, [{ type: 'quiz', q: '일반 퀴즈', options: ['a'], answer: 0 }, check, { ...check, q: '두 번째' }]),
      word(2, [{ ...check, explanation: '' }]),
      word(3),
    ];
    expect(lessonChecks(words).map(({ word: w, quiz }) => [w.id, quiz.q])).toEqual([[1, check.q]]);
  });

  it('같은 이벤트 묶음의 중복 선택도 오답을 한 번만 붙인다', () => {
    const { container, click } = mount({ pathname: '/lesson-check', state: { nodeId: 'node', words: [word(1, [check])] } });
    const wrong = [...container.querySelectorAll<HTMLButtonElement>('.lesson-question-option')].find(button => button.getAttribute('aria-label') === '내린다')!;
    act(() => { wrong.click(); wrong.click(); });
    click('다음 문제'); click('오른다'); click('결과 보기');
    expect(logClick).toHaveBeenCalledWith('lesson_check_complete', expect.objectContaining({ total: 1, correct: 0, attempts: 2 }));
    expect(container.querySelector('[data-lesson-check-complete]')).not.toBeNull();
  });

  it('직접 진입해 문제가 없으면 코스로 돌아간다', () => {
    const { container, click } = mount('/lesson-check');
    expect(container.textContent).toContain('용어 하나쯤, 가볍게 접수하자');
    expect(container.querySelector('.learning-empty-character')).toHaveAttribute('src', '/otter/poses/otter-lesson.svg');
    click('학습 시작하기');
    expect(container.textContent).toContain('코스 화면');
  });

  it('레슨에 이해 확인 문제가 없으면 다음 학습을 안내한다', () => {
    const { container, click } = mount({ pathname: '/lesson-check', state: { words: [word(1)] } });
    expect(container.textContent).toContain('이번 레슨? 용어부터 접수!');
    expect(container.querySelector('.learning-empty-character')).toHaveAttribute('src', '/otter/poses/otter-lesson.svg');
    expect(container.querySelector('[data-speech-bubble]')).toHaveTextContent('이번 레슨? 용어부터 접수!');
    click('다음 학습 선택하기');
    expect(container.textContent).toContain('코스 화면');
  });
});

it('한 문제의 계속하기를 연속 눌러도 완료를 중복 기록하지 않는다', () => {
 const {container,click}=mount({pathname:'/lesson-check',state:{words:[word(1,[check])]}});click('오른다');
 const button=[...container.querySelectorAll('button')].find(el=>el.textContent?.includes('계속하기'))!;
 act(()=>{button.click();button.click();});
 expect(container).toHaveTextContent('코스 화면');
 expect(container.querySelector('[data-lesson-check-complete]')).toBeNull();
 expect(container.querySelector('[data-lesson-check-first-result]')).toBeNull();
 expect(vi.mocked(logClick).mock.calls.filter(([name])=>name==='lesson_check_complete')).toHaveLength(1);
});
