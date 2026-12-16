import { describe, expect, it } from 'vitest';
import {
  adminErrorMessage,
  buildCourseInsert,
  buildCourseUpdate,
  buildWordInsert,
  buildWordUpdate,
  difficultyLabel,
  emptyCourseForm,
  emptyLessonCheckForm,
  emptyWordForm,
  extractLessonCheck,
  formatListInput,
  formatVisualsForEdit,
  hasActiveLessonCheck,
  isAdminEmail,
  mergeLessonCheckIntoVisuals,
  stripLessonCheckVisuals,
  type LessonCheckFormState,
  normalizeOtpToken,
  parseAdminEmails,
  parseVisualsInput,
  parseWordId,
  sanitizeSearchInput,
  splitListInput,
  wordToForm,
  type WordRow,
} from './admin';

const wordRow: WordRow = {
  id: 7,
  word: '가상자산',
  meaning: '전자적으로 사고팔 수 있는 디지털 증표',
  detailed_meaning: '자세한 설명',
  news_example: '뉴스 예문',
  learning_example: null,
  hint: 'ㄱㅅㅈㅅ',
  difficulty: 2,
  related_words: ['비트코인', '가상자산공개(ICO)'],
  visuals: [{ type: 'text', title: '설명', body: '본문' }],
  sources: ['bok800', 'sgsg'],
};

describe('관리자 이메일', () => {
  it('VITE_ADMIN_EMAILS가 비어 있으면 기본 관리자 이메일을 쓴다', () => {
    expect(parseAdminEmails('')).toEqual(['andn1026@gmail.com']);
    expect(parseAdminEmails(undefined)).toEqual(['andn1026@gmail.com']);
  });

  it('쉼표·공백으로 구분한 이메일을 소문자로 정리한다', () => {
    expect(parseAdminEmails(' A@Example.com, b@example.com\nA@example.com ')).toEqual(['a@example.com', 'b@example.com']);
  });

  it('대소문자와 공백을 무시하고 관리자 여부를 확인한다', () => {
    expect(isAdminEmail(' ANDN1026@gmail.com ', ['andn1026@gmail.com'])).toBe(true);
    expect(isAdminEmail('other@example.com', ['andn1026@gmail.com'])).toBe(false);
    expect(isAdminEmail(null, ['andn1026@gmail.com'])).toBe(false);
  });
});

describe('입력값 정리', () => {
  it('검색어에서 PostgREST 필터 문법 문자를 제거한다', () => {
    expect(sanitizeSearchInput('  금리, (기준)"금리"%  ')).toBe('금리 기준 금리');
    expect(sanitizeSearchInput('a'.repeat(100))).toHaveLength(80);
  });

  it('쉼표와 줄바꿈으로 배열을 만들고 중복과 빈 값을 뺀다', () => {
    expect(splitListInput('가계수지, 경상수지\n재정수지, 가계수지\n\n')).toEqual(['가계수지', '경상수지', '재정수지']);
    expect(formatListInput(['a', 'b'])).toBe('a, b');
    expect(formatListInput(null)).toBe('');
  });

  it('visuals JSON을 읽고 배열이 아닌 값이나 잘못된 JSON을 거부한다', () => {
    expect(parseVisualsInput('')).toEqual({ ok: true, value: null });
    expect(parseVisualsInput('[]')).toEqual({ ok: true, value: [] });
    expect(parseVisualsInput('[{"type":"text","title":"제목"}]')).toEqual({
      ok: true,
      value: [{ type: 'text', title: '제목' }],
    });
    expect(parseVisualsInput('{"type":"text"}').ok).toBe(false);
    expect(parseVisualsInput('[1]').ok).toBe(false);
    expect(parseVisualsInput('[}').ok).toBe(false);
    expect(formatVisualsForEdit(null)).toBe('');
    expect(formatVisualsForEdit([{ type: 'text' }])).toBe('[\n  {\n    "type": "text"\n  }\n]');
  });

  it('단어 ID는 1 이상의 정수만 허용한다', () => {
    expect(parseWordId('1538')).toBe(1538);
    expect(parseWordId('0')).toBeNull();
    expect(parseWordId('1.5')).toBeNull();
    expect(parseWordId('abc')).toBeNull();
  });
});

describe('단어 폼 변환', () => {
  it('기존 단어를 폼 값으로 바꾼다', () => {
    const form = wordToForm(wordRow);
    expect(form).toMatchObject({
      id: '7',
      word: '가상자산',
      difficulty: '2',
      related_words: '비트코인, 가상자산공개(ICO)',
      sources: 'bok800, sgsg',
      learning_example: '',
      visuals: formatVisualsForEdit(wordRow.visuals),
    });
  });

  it('새 단어 등록 값을 검증하고 DB Insert로 만든다', () => {
    const form = {
      ...emptyWordForm(1539),
      word: ' 새 단어 ',
      meaning: '뜻',
      detailed_meaning: '자세한 설명',
      news_example: '예문',
      hint: 'ㅅㄷㅇ',
      related_words: '가, 나, 가',
      sources: 'bok800',
      visuals: '[{"type":"text","title":"제목","body":"본문"}]',
    };
    const result = buildWordInsert(form);
    expect(result).toEqual({
      ok: true,
      value: {
        id: 1539,
        word: '새 단어',
        meaning: '뜻',
        detailed_meaning: '자세한 설명',
        news_example: '예문',
        learning_example: null,
        hint: 'ㅅㄷㅇ',
        difficulty: 2,
        related_words: ['가', '나'],
        sources: ['bok800'],
        visuals: [{ type: 'text', title: '제목', body: '본문' }],
      },
    });
  });

  it('필수 값이나 ID가 잘못되면 이유를 알려준다', () => {
    expect(buildWordInsert(emptyWordForm(1))).toEqual({ ok: false, error: '단어명을 입력해 주세요.' });
    expect(buildWordInsert({ ...emptyWordForm(1), id: 'abc' })).toEqual({ ok: false, error: 'ID는 1 이상의 정수여야 해요.' });
    const base = { ...emptyWordForm(2), word: '단어', meaning: '뜻', detailed_meaning: '설명', news_example: '예문', hint: 'ㄷㅇ' };
    expect(buildWordUpdate({ ...base, visuals: '{bad' }).ok).toBe(false);
    expect(buildWordUpdate(base)).toEqual({
      ok: true,
      value: {
        word: '단어',
        meaning: '뜻',
        detailed_meaning: '설명',
        news_example: '예문',
        learning_example: null,
        hint: 'ㄷㅇ',
        difficulty: 2,
        related_words: [],
        sources: [],
        visuals: null,
      },
    });
  });
});

const lessonCheckQuiz = {
  type: 'quiz' as const,
  lessonCheck: true as const,
  q: '질문?',
  options: ['A', 'B', 'C'],
  answer: 1,
  explanation: '해설',
};

describe('스텝형 학습 이해 확인 문제', () => {
  it('visuals에서 전용 이해 확인 문제를 추출하고 없으면 빈 4칸 폼을 돌려준다', () => {
    expect(extractLessonCheck([
      { type: 'line', title: '그래프', x: ['2020'], series: [{ name: 'a', values: [1] }] },
      lessonCheckQuiz,
      { type: 'quiz', q: '일반 퀴즈', options: ['1', '2'], answer: 0 },
    ])).toEqual({
      enabled: true,
      q: '질문?',
      options: ['A', 'B', 'C', ''],
      answer: 1,
      explanation: '해설',
    });
    expect(extractLessonCheck(null)).toEqual(emptyLessonCheckForm());
    expect(extractLessonCheck('bad')).toEqual(emptyLessonCheckForm());
    expect(extractLessonCheck([{ type: 'quiz', q: '일반', options: ['1', '2'], answer: 0 }])).toEqual(emptyLessonCheckForm());
  });

  it('전용 문제가 여러 개면 첫 번째 것만 읽는다', () => {
    const second = { ...lessonCheckQuiz, q: '두 번째 문제?', options: ['X', 'Y'], answer: 0, explanation: '둘째 해설' };
    expect(extractLessonCheck([lessonCheckQuiz, second])).toMatchObject({ q: '질문?', options: ['A', 'B', 'C', ''] });
  });

  it('켜면 다른 visuals는 그대로 두고 전용 문제를 끝에 추가한다', () => {
    const base = [
      { type: 'line', title: '그래프', x: ['2020'], series: [{ name: 'a', values: [1] }] },
      { type: 'quiz', q: '일반 퀴즈', options: ['a', 'b'], answer: 0 },
      { type: 'text', title: '제목', body: '본문' },
    ];
    const check: LessonCheckFormState = {
      enabled: true,
      q: ' 새 질문? ',
      options: [' 보기1 ', '', '보기3 ', ''],
      answer: 2,
      explanation: ' 새 해설 ',
    };
    expect(mergeLessonCheckIntoVisuals(base, check)).toEqual([
      ...base,
      { type: 'quiz', lessonCheck: true, q: '새 질문?', options: ['보기1', '보기3'], answer: 1, explanation: '새 해설' },
    ]);
  });

  it('끄면 lessonCheck 퀴즈만 제거하고 나머지는 그대로 남긴다', () => {
    const base = [
      { type: 'text', title: '제목', body: '본문' },
      { type: 'quiz', q: '일반 퀴즈', options: ['a', 'b'], answer: 0 },
    ];
    const visuals = [...base, lessonCheckQuiz, { ...lessonCheckQuiz, q: '중복' }];
    expect(mergeLessonCheckIntoVisuals(visuals, emptyLessonCheckForm())).toEqual(base);
    expect(mergeLessonCheckIntoVisuals([lessonCheckQuiz], emptyLessonCheckForm())).toBeNull();
    expect(mergeLessonCheckIntoVisuals(null, emptyLessonCheckForm())).toBeNull();
  });

  it('기존 전용 문제 자리는 유지한 채 내용만 갱신한다', () => {
    const base = [
      { type: 'line', title: '그래프', x: ['2020'], series: [{ name: 'a', values: [1] }] },
      { type: 'quiz', q: '일반 퀴즈', options: ['a', 'b'], answer: 0 },
    ];
    const check: LessonCheckFormState = {
      enabled: true,
      q: '바뀐 질문?',
      options: ['하나', '둘', '', ''],
      answer: 0,
      explanation: '바뀐 해설',
    };
    expect(mergeLessonCheckIntoVisuals([base[0], lessonCheckQuiz, base[1]], check)).toEqual([
      base[0],
      { type: 'quiz', lessonCheck: true, q: '바뀐 질문?', options: ['하나', '둘'], answer: 0, explanation: '바뀐 해설' },
      base[1],
    ]);
  });

  it('고급 JSON 입력용 visuals에서는 전용 문제를 빼고 보여 준다', () => {
    expect(stripLessonCheckVisuals([lessonCheckQuiz, { type: 'text', title: '제목', body: '본문' }])).toEqual([
      { type: 'text', title: '제목', body: '본문' },
    ]);
    expect(stripLessonCheckVisuals(null)).toBeNull();
  });

  it('전용 문제를 켜면 질문·보기 2개 이상·정답을 검증하고 에러를 알려준다', () => {
    const base = {
      ...emptyWordForm(20),
      word: '가계수지',
      meaning: '뜻',
      detailed_meaning: '설명',
      news_example: '예문',
      hint: 'ㄱㄱㅅㅈ',
    };
    const check = (patch: Partial<LessonCheckFormState>): LessonCheckFormState => ({
      enabled: true,
      q: '질문?',
      options: ['A', 'B', '', ''],
      answer: 0,
      explanation: '해설',
      ...patch,
    });

    expect(buildWordUpdate({ ...base, lessonCheck: check({ q: '   ' }) })).toEqual({
      ok: false,
      error: '이해 확인 문제의 질문을 입력해 주세요.',
    });
    expect(buildWordUpdate({ ...base, lessonCheck: check({ options: ['A', '', '', ''] }) })).toEqual({
      ok: false,
      error: '이해 확인 문제의 보기를 2개 이상 입력해 주세요.',
    });
    expect(buildWordUpdate({ ...base, lessonCheck: check({ options: ['A', 'B', '', ''], answer: 2 }) })).toEqual({
      ok: false,
      error: '이해 확인 문제의 정답 보기를 선택해 주세요.',
    });
    expect(buildWordUpdate({ ...base, lessonCheck: check({ answer: 4 }) })).toEqual({
      ok: false,
      error: '이해 확인 문제의 정답 보기를 선택해 주세요.',
    });
    expect(buildWordUpdate({ ...base, lessonCheck: check({ options: ['A', 'a', '', ''] }) })).toEqual({
      ok: false,
      error: '이해 확인 문제의 보기 내용이 서로 달라야 해요.',
    });

    const result = buildWordInsert({
      ...base,
      visuals: '[{"type":"text","title":"제목","body":"본문"}]',
      lessonCheck: check({ options: ['A', 'B', 'C', 'D'], answer: 2, explanation: '' }),
    });
    expect(result).toEqual({
      ok: true,
      value: {
        id: 20,
        word: '가계수지',
        meaning: '뜻',
        detailed_meaning: '설명',
        news_example: '예문',
        learning_example: null,
        hint: 'ㄱㄱㅅㅈ',
        difficulty: 2,
        related_words: [],
        sources: [],
        visuals: [
          { type: 'text', title: '제목', body: '본문' },
          { type: 'quiz', lessonCheck: true, q: '질문?', options: ['A', 'B', 'C', 'D'], answer: 2 },
        ],
      },
    });
  });

  it('wordToForm이 전용 문제를 폼으로 옮기고 visuals JSON에서는 빼며 저장 시 다시 합친다', () => {
    const visuals = [
      { type: 'text', title: '설명', body: '본문' },
      lessonCheckQuiz,
    ];
    const form = wordToForm({ ...wordRow, visuals });
    expect(form.lessonCheck).toEqual({
      enabled: true,
      q: '질문?',
      options: ['A', 'B', 'C', ''],
      answer: 1,
      explanation: '해설',
    });
    expect(form.visuals).toBe(formatVisualsForEdit([{ type: 'text', title: '설명', body: '본문' }]));
    expect(buildWordUpdate(form).ok).toBe(true);
    const rebuilt = buildWordUpdate(form);
    if (rebuilt.ok) expect(rebuilt.value.visuals).toEqual(visuals);

    const checkOnlyForm = wordToForm({ ...wordRow, visuals: [lessonCheckQuiz] });
    expect(checkOnlyForm.visuals).toBe('');
    const rebuiltOnly = buildWordUpdate(checkOnlyForm);
    if (rebuiltOnly.ok) expect(rebuiltOnly.value.visuals).toEqual([lessonCheckQuiz]);
  });

  it('끄고 저장하면 고급 JSON에 들어 있던 lessonCheck 퀴즈도 정리된다', () => {
    const base = {
      ...emptyWordForm(21),
      word: '가계수지',
      meaning: '뜻',
      detailed_meaning: '설명',
      news_example: '예문',
      hint: 'ㄱㄱㅅㅈ',
      visuals: JSON.stringify([{ type: 'text', title: '제목', body: '본문' }, lessonCheckQuiz]),
    };
    const result = buildWordUpdate(base);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.visuals).toEqual([{ type: 'text', title: '제목', body: '본문' }]);
  });

  it('앱에서 실제로 쓰이는 전용 문제인지 확인한다', () => {
    expect(hasActiveLessonCheck([lessonCheckQuiz])).toBe(true);
    expect(hasActiveLessonCheck([{ ...lessonCheckQuiz, explanation: ' ' }])).toBe(false);
    expect(hasActiveLessonCheck([{ ...lessonCheckQuiz, options: ['A', ''], answer: 0, lessonCheck: true }])).toBe(false);
    expect(hasActiveLessonCheck([{ type: 'text', title: '제목', body: '본문' }])).toBe(false);
    expect(hasActiveLessonCheck(null)).toBe(false);
  });
});

describe('코스 폼 변환', () => {
  it('새 코스 등록 값을 검증하고 Insert로 만든다', () => {
    const result = buildCourseInsert({
      id: 'l1_test_1',
      level: '기초',
      title: '테스트 코스',
      description: '설명',
      category: '경제 기초 개념',
      sort_order: '115',
    });
    expect(result).toEqual({
      ok: true,
      value: {
        id: 'l1_test_1',
        level: '기초',
        title: '테스트 코스',
        description: '설명',
        category: '경제 기초 개념',
        sort_order: 115,
      },
    });
  });

  it('코스 ID와 필수 값, 정렬순 검증을 한다', () => {
    expect(buildCourseInsert({ ...emptyCourseForm(1), id: '한글 ID' })).toEqual({
      ok: false,
      error: '코스 ID는 영문·숫자·밑줄·하이픈만 쓸 수 있어요.',
    });
    expect(buildCourseInsert({ ...emptyCourseForm(1), id: 'course1' })).toEqual({ ok: false, error: '코스 제목을 입력해 주세요.' });
    expect(buildCourseUpdate({ ...emptyCourseForm(1), level: '기초', title: '제목', description: '설명', category: '분류', sort_order: 'abc' })).toEqual({
      ok: false,
      error: '정렬순은 정수여야 해요.',
    });
    expect(buildCourseUpdate({ ...emptyCourseForm(999), level: '기초', title: '제목', description: '설명', category: '분류' })).toEqual({
      ok: true,
      value: { level: '기초', title: '제목', description: '설명', category: '분류', sort_order: 999 },
    });
  });
});

describe('OTP 인증번호', () => {
  it('6자리 숫자만 인증번호로 받고 공백은 버린다', () => {
    expect(normalizeOtpToken(' 123 456 ')).toBe('123456');
    expect(normalizeOtpToken('654321')).toBe('654321');
  });

  it('자릿수가 다르거나 숫자가 아니면 거부한다', () => {
    expect(normalizeOtpToken('12345')).toBeNull();
    expect(normalizeOtpToken('1234567')).toBeNull();
    expect(normalizeOtpToken('12a456')).toBeNull();
    expect(normalizeOtpToken('')).toBeNull();
  });
});

describe('표시·오류 도우미', () => {
  it('난이도 숫자를 이름으로 바꾼다', () => {
    expect(difficultyLabel(1)).toBe('기초');
    expect(difficultyLabel(2)).toBe('중급');
    expect(difficultyLabel(3)).toBe('심화');
  });

  it('RLS·중복 키 같은 DB 오류를 관리자에게 설명한다', () => {
    expect(adminErrorMessage({ code: '42501', message: 'new row violates row-level security policy' })).toContain('권한이 없어요');
    expect(adminErrorMessage({ code: '23505', message: 'duplicate key value' })).toContain('이미 같은 값');
    expect(adminErrorMessage(new Error('네트워크 오류'))).toBe('네트워크 오류');
  });

  it('만료된 인증번호와 재전송 한도 오류를 안내 문구로 바꾼다', () => {
    expect(adminErrorMessage({ code: 'otp_expired', message: 'Token has expired or is invalid' })).toContain(
      '인증번호가 올바르지 않거나 만료됐어요',
    );
    expect(
      adminErrorMessage({ code: 'over_email_send_rate_limit', message: 'Email rate limit exceeded' }),
    ).toContain('너무 자주 요청했어요');
  });
});
