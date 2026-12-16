import { describe, expect, it } from 'vitest';
import {
  adminErrorMessage,
  buildCourseInsert,
  buildCourseUpdate,
  buildWordInsert,
  buildWordUpdate,
  difficultyLabel,
  emptyCourseForm,
  emptyWordForm,
  formatListInput,
  formatVisualsForEdit,
  isAdminEmail,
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
