import { describe, it, expect } from 'vitest';
import { maskTerm } from '../lib/quiz';
import { calcEarned, getOptions, getDistractors, buildQuizItem, pickQuizType, clozeText, scenarioText, termPattern, buildCustomQuizItem, lessonChecks, type CustomQuiz } from '../lib/quiz';
import type { Word } from '../types';

// ── calcEarned ────────────────────────────────────────────────
describe('calcEarned', () => {
  it('콤보 1~2: 10P', () => {
    expect(calcEarned(1)).toBe(10);
    expect(calcEarned(2)).toBe(10);
  });

  it('콤보 3~4: 15P', () => {
    expect(calcEarned(3)).toBe(15);
    expect(calcEarned(4)).toBe(15);
  });

  it('콤보 5 이상: 20P', () => {
    expect(calcEarned(5)).toBe(20);
    expect(calcEarned(10)).toBe(20);
  });
});

// ── getOptions ────────────────────────────────────────────────
const makeWord = (id: number): Word => ({
  id,
  word: `단어${id}`,
  meaning: `뜻${id}`,
  detailedMeaning: '',
  newsExample: '',
  hint: '',
  difficulty: 1,
  relatedWords: [],
});

const allWords = Array.from({ length: 10 }, (_, i) => makeWord(i + 1));
const correctWord = allWords[0]; // 단어1

describe('getOptions', () => {
  it('항상 4개의 선택지를 반환', () => {
    const opts = getOptions(correctWord, allWords, allWords);
    expect(opts).toHaveLength(4);
  });

  it('정답 단어가 반드시 포함', () => {
    for (let i = 0; i < 10; i++) {
      const opts = getOptions(correctWord, allWords, allWords);
      expect(opts).toContain(correctWord.word);
    }
  });

  it('중복 선택지 없음', () => {
    for (let i = 0; i < 10; i++) {
      const opts = getOptions(correctWord, allWords, allWords);
      expect(new Set(opts).size).toBe(4);
    }
  });

  it('knownWords < 4이면 allWords pool 사용', () => {
    const fewKnown = allWords.slice(0, 2); // 2개만 알고있음
    const opts = getOptions(correctWord, fewKnown, allWords);
    expect(opts).toHaveLength(4);
    expect(opts).toContain(correctWord.word);
  });

  it('knownWords >= 4이면 knownWords pool 사용', () => {
    const knownWords = allWords.slice(0, 5); // 5개 알고있음
    // knownWords 밖의 단어는 포함되지 않아야 함
    const knownWordSet = new Set(knownWords.map(w => w.word));
    for (let i = 0; i < 20; i++) {
      const opts = getOptions(correctWord, knownWords, allWords);
      opts.forEach(opt => {
        expect(knownWordSet.has(opt)).toBe(true);
      });
    }
  });
});

// ── 퀴즈 유형 (코드 C) ─────────────────────────────────────────
const clozeWord: Word = {
  id: 99, word: '핀테크', meaning: '금융과 기술의 결합', detailedMeaning: '상세',
  newsExample: '핀테크 기업이 은행을 위협한다.', hint: '', difficulty: 1, relatedWords: [],
};

describe('clozeText', () => {
  it('예문에 단어가 있으면 빈칸 처리', () => {
    expect(clozeText(clozeWord)).toBe('____ 기업이 은행을 위협한다.');
  });
  it('예문에 단어가 없으면 null', () => {
    expect(clozeText({ ...clozeWord, newsExample: '관련 없는 문장' })).toBeNull();
    expect(clozeText({ ...clozeWord, newsExample: '' })).toBeNull();
  });
});

describe('scenarioText', () => {
  it('쉬운 예시를 상황형 문제 본문으로 바꾼다', () => {
    expect(scenarioText({ ...clozeWord, learningExample: '학습용 가정: 핀테크 앱으로 송금한다.' }))
      .toBe('____ 앱으로 송금한다.');
  });

  it('쉬운 예시가 없으면 null', () => {
    expect(scenarioText({ ...clozeWord, learningExample: '' })).toBeNull();
  });
});

describe('pickQuizType', () => {
  it('cloze 불가 단어는 cloze를 고르지 않음', () => {
    const noCloze = { ...clozeWord, newsExample: '' };
    for (let i = 0; i < 30; i++) {
      expect(pickQuizType(noCloze)).not.toBe('cloze');
    }
  });
  it('rand 주입으로 유형 결정 가능', () => {
    expect(pickQuizType(clozeWord, () => 0)).toBe('meaning_to_word');
  });
  it('쉬운 예시가 있으면 상황형 문제도 고를 수 있음', () => {
    const scenarioOnly = { ...clozeWord, newsExample: '', learningExample: '핀테크 앱으로 송금한다.' };
    expect(pickQuizType(scenarioOnly, () => 0.99)).toBe('scenario_to_word');
  });
});

describe('buildQuizItem', () => {
  it('모든 유형: 보기 4개 + 정답 정확히 1개, 정답 answer는 정답 단어', () => {
    (['meaning_to_word', 'word_to_meaning', 'cloze'] as const).forEach(type => {
      const item = buildQuizItem(type, clozeWord, allWords, allWords);
      expect(item.options).toHaveLength(4);
      const correct = item.options.filter(o => o.isCorrect);
      expect(correct).toHaveLength(1);
      expect(correct[0].answer).toBe(clozeWord.word); // 서버 mc 채점 정합
    });
  });
  it('word_to_meaning: 보기 label은 뜻, 제출 answer는 단어', () => {
    const item = buildQuizItem('word_to_meaning', clozeWord, allWords, allWords);
    expect(item.promptMain).toBe(clozeWord.word);
    const correct = item.options.find(o => o.isCorrect)!;
    expect(correct.label).toBe(clozeWord.meaning);
    expect(correct.answer).toBe(clozeWord.word);
  });
  it('meaning_to_word: 제출 answer가 모두 서로 다른 단어', () => {
    const item = buildQuizItem('meaning_to_word', clozeWord, allWords, allWords);
    expect(new Set(item.options.map(o => o.answer)).size).toBe(4);
  });
  it('scenario_to_word: 쉬운 예시를 상황 판단 문제로 낸다', () => {
    const word = { ...clozeWord, learningExample: '학습용 가정: 핀테크 앱으로 송금한다.' };
    const item = buildQuizItem('scenario_to_word', word, allWords, allWords);
    expect(item.promptLabel).toBe('이 상황에 딱 맞는 용어는?');
    expect(item.promptMain).toBe('____ 앱으로 송금한다.');
    expect(item.promptSub).toBe(word.meaning);
    expect(item.options.filter(o => o.isCorrect)[0].answer).toBe(word.word);
  });
});

// ── 코드 B: 같은 카테고리 오답 우선 ────────────────────────────
describe('getDistractors 카테고리 우선', () => {
  // 1~4는 '경제', 5~10은 '금융' 이라고 가정
  const categoryOf = (id: number) => (id <= 4 ? '경제' : '금융');

  it('같은 카테고리 단어가 충분하면 오답 3개 모두 같은 카테고리', () => {
    const correct = allWords[0]; // id1, 경제 (경제: id1~4 → 오답 후보 3개)
    for (let i = 0; i < 20; i++) {
      const d = getDistractors(correct, allWords, allWords, categoryOf);
      expect(d).toHaveLength(3);
      d.forEach(w => expect(categoryOf(w.id)).toBe('경제'));
    }
  });

  it('같은 카테고리가 부족하면 다른 카테고리로 채움(항상 3개)', () => {
    const soloCat = (id: number) => (id === 1 ? 'A' : 'B'); // 정답만 A
    const d = getDistractors(allWords[0], allWords, allWords, soloCat);
    expect(d).toHaveLength(3);
  });

  it('categoryOf 없으면 기존 동작(3개 반환)', () => {
    expect(getDistractors(allWords[0], allWords, allWords)).toHaveLength(3);
  });

  it('정답과 기본형 앞 3글자가 같은 용어는 오답에서 뺀다', () => {
    const pool = [
      { ...makeWord(1), word: '통화정책수단' },
      { ...makeWord(2), word: '통화정책체계' },
      { ...makeWord(3), word: '통화정책 운영체제' },
      { ...makeWord(4), word: '기준금리' },
      { ...makeWord(5), word: '공개시장운영' },
      { ...makeWord(6), word: '지급준비제도' },
    ];
    for (let i = 0; i < 20; i++) {
      const d = getDistractors(pool[0], pool, pool).map(w => w.word);
      expect(d).toHaveLength(3);
      expect(d).not.toContain('통화정책체계');
      expect(d).not.toContain('통화정책 운영체제');
    }
  });
});

describe('maskTerm', () => {
  it('용어와 바로 뒤 영문 괄호를 가린다', () => {
    expect(maskTerm('가정의 수입과 지출을 표시한 것을 가계수지(Household Income)라 한다.', '가계수지'))
      .toBe('가정의 수입과 지출을 표시한 것을 ____라 한다.');
  });
  it('괄호/슬래시가 붙은 단어는 기본형도 가린다', () => {
    expect(maskTerm('공급사용표는 산업연관표의 기초다.', '공급사용표(SUT)')).toBe('____는 산업연관표의 기초다.');
    expect(maskTerm('중개무역과 중계무역은 다르다.', '중개무역/중계무역')).toBe('____과 ____은 다르다.');
  });
  it('용어가 없으면 그대로', () => {
    expect(maskTerm('아무 관련 없는 문장', '가계수지')).toBe('아무 관련 없는 문장');
  });
  it('괄호 안 약어와 슬래시 뒷조각도 가린다', () => {
    expect(maskTerm('GDP 대비 총부채 비율의 하락으로 측정된다.', '국내총생산(GDP)')).toBe('____ 대비 총부채 비율의 하락으로 측정된다.');
    expect(maskTerm('명목금리에서 물가상승률을 뺀 것이 실질금리다.', '명목금리/실질금리')).toBe('____에서 물가상승률을 뺀 것이 ____다.');
  });
  it('termPattern: 약어·띄어쓰기 변형에 매치하고 부분 문자열에는 안 맞는다', () => {
    const p = termPattern('국내총생산(GDP)')!;
    expect('GDP 대비'.match(p)).toEqual(['GDP']);
    expect('국내 총생산의'.match(p)).toEqual(['국내 총생산']);
    expect('생산'.match(p)).toBeNull();
    expect(termPattern('a')).toBeNull();
  });
  it('한글은 띄어쓰기가 달라도 가린다', () => {
    expect(maskTerm('한국은행이 구축한 전산망을 국고 전산망이라고 말하며', '국고전산망')).toBe('한국은행이 구축한 전산망을 ____이라고 말하며');
  });
});

const w = (id: number, word: string, extra: Partial<Word> = {}) => ({ id, word, meaning: `${word} 뜻`, ...extra }) as Word;

describe('custom quiz', () => {
  it('정답 보기만 단어로 제출되고, 나머지는 오답', () => {
    const word = w(1, '기회비용', { visuals: [{ type: 'quiz', q: '옳은 것은?', options: ['A', 'B', 'C', 'D'], answer: 2 }] });
    expect(pickQuizType(word)).toBe('custom');
    const item = buildQuizItem('custom', word, [], [word, w(2, '매몰비용')]);
    expect(item.promptMain).toBe('옳은 것은?');
    const right = item.options.filter(o => o.isCorrect);
    expect(right).toEqual([{ label: 'C', answer: '기회비용', isCorrect: true }]);
    expect(item.options.filter(o => o.answer === '기회비용')).toHaveLength(1);
  });
  it('객관식이 없으면 기존 유형', () => {
    expect(pickQuizType(w(3, '금리'))).not.toBe('custom');
  });
});


describe('자동 보기 품질 회귀', () => {
  const key = (label: string) => label.normalize('NFKC').replace(/\s+/gu, '').toLowerCase();

  it('정답과 오답의 공백·대소문자·유니코드 표기 중복을 제외하고 전체 자료로 보충한다', () => {
    const correct = w(101, 'ＧＤＰ');
    const known = [correct, w(102, 'GDP'), w(103, 'g d p'), w(104, '가계수지')];
    const pool = [...known, w(105, '가계수지'.normalize('NFD')), w(106, '물가'), w(107, '환율')];
    for (let i = 0; i < 20; i++) {
      const options = getOptions(correct, known, pool);
      expect(options).toHaveLength(4);
      expect(options).toContain(correct.word);
      expect(new Set(options.map(key)).size).toBe(4);
    }
  });

  it('같은 식별자와 같은 이름을 반복해서 오답으로 쓰지 않는다', () => {
    const correct = w(201, '금리');
    const pool = [correct, w(202, '물가'), w(202, '환율'), w(203, ' 물 가 '), w(204, '세금'), w(205, '투자')];
    const wrong = getDistractors(correct, pool, pool);
    expect(wrong).toHaveLength(3);
    expect(new Set(wrong.map(word => word.id)).size).toBe(3);
    expect(new Set(wrong.map(word => key(word.word))).size).toBe(3);
  });

  it('자료가 부족하면 가짜 보기나 표기만 바꾼 보기를 만들지 않는다', () => {
    const correct = w(301, 'GDP', { meaning: '국내에서 생산한 가치의 합' });
    const pool = [correct, w(302, 'ＧＤＰ'), w(303, '기준 금리'), w(304, '기준금리')];
    for (const type of ['meaning_to_word', 'word_to_meaning', 'cloze', 'scenario_to_word'] as const) {
      const item = buildQuizItem(type, correct, pool, pool);
      expect(item.options).toHaveLength(2);
      expect(item.options.filter(option => option.isCorrect)).toEqual([
        expect.objectContaining({ answer: correct.word }),
      ]);
    }
    expect(getOptions(correct, pool, pool)).toHaveLength(2);
    expect(getDistractors(correct, [correct], [correct])).toEqual([]);
  });

  it('뜻 보기의 마스킹 이후 중복도 제거하고 다른 후보를 끝까지 보충한다', () => {
    const correct = w(401, '기준금리', { meaning: '기준금리: Ａ' });
    const known = [correct, w(402, '통화량', { meaning: '통화량: a' }),
      w(403, '소득', { meaning: '소득: A' }), w(404, '자산', { meaning: '자산: a' })];
    const pool = [...known, w(405, '물가', { meaning: '가격의 수준' }),
      w(406, '환율', { meaning: '통화 교환 비율' }), w(407, '세금', { meaning: '정부에 내는 돈' })];
    for (let i = 0; i < 20; i++) {
      const item = buildQuizItem('word_to_meaning', correct, known, pool);
      expect(item.options).toHaveLength(4);
      expect(new Set(item.options.map(option => key(option.label))).size).toBe(4);
      expect(item.options.filter(option => option.isCorrect)).toEqual([
        { label: '____: Ａ', answer: correct.word, isCorrect: true },
      ]);
      expect(item.options.filter(option => !option.isCorrect).every(option => option.answer !== correct.word)).toBe(true);
    }
  });

  it('뜻 후보가 전부 같은 문구이거나 비어 있으면 정답만 남긴다', () => {
    const correct = w(501, '기준금리');
    const pool = [correct, w(502, '물가'), w(503, '환율'), w(504, '세금', { meaning: '  ' })];
    const item = buildQuizItem('word_to_meaning', correct, pool, pool);
    expect(item.options).toEqual([{ label: '____ 뜻', answer: correct.word, isCorrect: true }]);
  });
});

describe('직접 작성 문제 검증 회귀', () => {
  const valid: CustomQuiz = { type: 'quiz', q: '올바른 선택은?', options: ['첫째', '둘째', '셋째'], answer: 1, lessonCheck: true, explanation: '둘째가 정답이다.' };
  const invalid: CustomQuiz[] = [
    { ...valid, q: ' \n ' },
    { ...valid, options: [] },
    { ...valid, options: new Array<string>(3) },
    { ...valid, options: ['하나'] },
    { ...valid, options: ['첫째', '  '] },
    { ...valid, options: ['첫째', '첫째'] },
    { ...valid, options: ['ＧＤＰ', 'g d p'] },
    { ...valid, options: ['가계수지', '가계수지'.normalize('NFD')] },
    ...[-1, 3, 0.5, NaN, Infinity].map(answer => ({ ...valid, answer })),
  ];

  it.each(invalid)('잘못된 직접 작성 문제는 모든 선택 경로에서 제외한다: %#', quiz => {
    const word = w(601, '기회비용', { visuals: [quiz], newsExample: '' });
    expect(pickQuizType(word, () => 0)).toBe('meaning_to_word');
    const item = buildQuizItem('custom', word, allWords, allWords);
    expect(item.type).toBe('meaning_to_word');
    expect(item.options).toHaveLength(4);
    expect(item.options.filter(option => option.isCorrect)).toEqual([
      expect.objectContaining({ answer: word.word }),
    ]);
    expect(lessonChecks([word])).toEqual([]);
  });

  it('무효 문제와 섞여 있어도 유효한 직접 작성 문제만 고른다', () => {
    const word = w(602, '기회비용', { visuals: [invalid[0], valid, invalid[1]] });
    expect(pickQuizType(word)).toBe('custom');
    for (let i = 0; i < 20; i++) {
      const item = buildQuizItem('custom', word, [], [word]);
      expect(item.promptMain).toBe(valid.q);
      expect(item.options.filter(option => option.isCorrect)).toEqual([
        { label: '둘째', answer: word.word, isCorrect: true },
      ]);
    }
    expect(lessonChecks([word])).toEqual([{ word, quiz: valid }]);
  });

  it('이해 확인은 유효한 문제 중 해설이 있는 첫 문제만 사용한다', () => {
    const word = w(603, '금리', { visuals: [invalid[0], { ...valid, explanation: ' ' }, valid, { ...valid, q: '다음 문제' }] });
    expect(lessonChecks([word])).toEqual([{ word, quiz: valid }]);
  });

  it('독립 호출은 정답 용어 주입 없이 기존 보기 글자 answer와 3개 보기를 유지한다', () => {
    const item = buildCustomQuizItem(valid);
    expect(item.type).toBe('custom');
    expect(item.options).toHaveLength(3);
    expect(item.options.filter(option => option.isCorrect)).toEqual([
      { label: '둘째', answer: '둘째', isCorrect: true },
    ]);
    expect(item.options.every(option => option.answer === option.label)).toBe(true);
  });
});


describe('직접 작성 문제 제출값 충돌 방지', () => {
  it.each(['기회비용', ' 기회 비용 '])('오답 문구가 정답 용어인 문제는 기본 문제로 대체한다: %s', label => {
    const quiz: CustomQuiz = { type: 'quiz', q: '올바른 것은?', options: ['정답 설명', label, '다른 설명'], answer: 0, lessonCheck: true, explanation: '해설' };
    const word = w(701, '기회비용', { visuals: [quiz], newsExample: '' });
    expect(pickQuizType(word, () => 0)).toBe('meaning_to_word');
    expect(lessonChecks([word])).toEqual([]);
    const item = buildQuizItem('custom', word, allWords, allWords);
    expect(item.type).toBe('meaning_to_word');
    expect(item.options.filter(option => option.answer === word.word)).toHaveLength(1);
  });

  it('정답 보기 자체가 정답 용어인 문제는 기존대로 사용할 수 있다', () => {
    const quiz: CustomQuiz = { type: 'quiz', q: '알맞은 용어는?', options: ['기회비용', '매몰비용'], answer: 0 };
    const word = w(702, '기회비용', { visuals: [quiz] });
    expect(pickQuizType(word)).toBe('custom');
    const item = buildQuizItem('custom', word, [], [word]);
    expect(item.options.filter(option => option.answer === word.word)).toEqual([
      { label: '기회비용', answer: word.word, isCorrect: true },
    ]);
  });
});
