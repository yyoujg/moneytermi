// 학습 본문의 문장 끝 반말을 명사형으로 바꾼다(방식이야 -> 방식, 늘어나 -> 늘어남, 살펴봐 -> 살펴보기).
// DB 원문은 그대로 두고 번들에 넣을 때만 바꾼다. 채점에 쓰는 값(answer, accept, 빈칸 보기)은 건드리지 않는다.
const BASE = 0xac00;
const split = ch => { const n = ch.charCodeAt(0) - BASE; return [Math.floor(n / 588), Math.floor(n / 28) % 21, n % 28]; };
const join = (a, b, c) => String.fromCharCode(BASE + a * 588 + b * 28 + c);
const V = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ';
const v = ch => V.indexOf(ch);
const L = 8, M = 16, SS = 20;

// 규칙으로 어간을 찾을 수 없는 말
const STEMS = { 늘어: '늘어나', 줄어: '줄어들', 따라: '따르', 치러: '치르', 들러: '들르', 놀라: '놀라', 이어: '잇', 지어: '짓', 그어: '긋', 도와: '도우' };
// ㄹ 받침 용언은 '팖, 엶'이 낯설어 풀어 쓴다
const LONG = {
  팔아: '파는 것', 사고팔아: '사고파는 것', 되팔아: '되파는 것', 열어: '여는 것', 알아: '아는 것', 벌어: '버는 것', 돌아: '도는 것', 맴돌아: '맴도는 것',
  끌어: '끄는 것', 이끌어: '이끄는 것', 풀어: '푸는 것', 물어: '묻는 것', 길어: '긴 편', 멀어: '먼 편', 이르러: '도달함', 마: '말기',
  이어: '이음', 지어: '지음', 그어: '그음', 아니야: '아님', 아니지: '아님', 뭐야: '무엇', 거야: '것', 거지: '것', 가정할게: '가정함',
  재: '재는 것', 사: '사는 것', 내: '내는 것', 펴: '펴는 것', 빗대: '빗댐', 늘지: '늘어남', 줄지: '줄어듦', 가깝지: '가까움', 자연스럽지: '자연스러움', 사람들이지: '사람들',
};
// 용언처럼 보이는 명사(그대로 둔다)
const NOUNS = /(?:상태|재화|세|효과|문제|주체|하나|거래|비자|업자|투자|재|변화|행태|형태|용어|부채|구매|평가|대가|단체|통화|중개|계좌|대|공개|부여|항공사|행사|기대|네|그래|이래|나|가|구하라|라서|분야|가지|이미지|여지|복지|토지|유지|방지|정지|중지|거고)$/;
const VERBS_NA_GA = /(?:^나|^가|타나|어나|아나|끝나|드러나|떠나|만나|지나|바닥나|들어가|려가|라가|아가|어가|나가|오가|져가|겨가|늘어나)$/;
const NOUN_JI = /(?:단계|구조|방세|국세|접세|여세|동기|문서|기회|집중화|목표|쇠퇴기|숫자|장치|원리|효과|신호|팔로어|반대)지$/;
const VERB_I = /(?:쓰이|벌이|움직이|망설이|줄이|높이|보이|쌓이|모이|섞이|붙이|들이)지$/;
const NOUN_I = /(?:높|넓|길|깊|풀|놀|벌|씀씀|손잡|먹)이야$/;

// 해체 용언('늘어나', '쓰여')의 어간. 용언으로 볼 수 없으면 null
export const verbStem = word => {
  for (const key in STEMS) if (word === key || (['늘어', '줄어', '도와'].includes(key) && word.endsWith(key))) return word.slice(0, -key.length) + STEMS[key];
  const last = word.at(-1), head = word.slice(0, -1), prev = head.at(-1);
  const [a, b, c] = split(last);
  if (c !== 0) return null;
  if (last === '해') return `${head}하`;
  if (last === '돼') return `${head}되`;
  if (last === '아' || last === '어') {
    if (!prev) return null;
    const [, pv, pc] = split(prev);
    if (pc === 0 && last === '어' && [v('ㅟ'), v('ㅢ'), v('ㅚ')].includes(pv)) return head;
    if (pc === 0 && last === '아') return `${head}으`;   // 모아 -> 모으
    return head;
  }
  if ((last === '라' || last === '러') && prev && split(prev)[2] === L) {
    const [pa, pb] = split(prev);
    return `${head.slice(0, -1)}${join(pa, pb, 0)}르`;
  }
  if (last === '워') return `${head}우`;
  if (b === v('ㅕ')) return head + join(a, v('ㅣ'), 0);
  if (b === v('ㅘ')) return head + join(a, v('ㅗ'), 0);
  if (b === v('ㅝ')) return head + join(a, v('ㅜ'), 0);
  if (b === v('ㅓ')) return last === '서' ? word : head + join(a, v('ㅡ'), 0);
  if (b === v('ㅏ') || b === v('ㅐ') || b === v('ㅔ')) return ['빠', '파'].includes(last) ? head + join(a, v('ㅡ'), 0) : word;
  return null;
};
export const toNoun = stem => {
  const [a, b, c] = split(stem.at(-1));
  if (c === 0) return stem.slice(0, -1) + join(a, b, M);
  if (c === L) return stem.slice(0, -1) + join(a, b, 10);   // ㄹ 받침 -> ㄻ (만듦)
  return `${stem}음`;
};
// 문장 끝 낱말 하나를 바꾼다. ask: 물음표로 끝남, order: 문제나 힌트처럼 사용자에게 시키는 글
const plainWord = (word, before, ask, order) => {
  if (word === '맞아' && !before.trim()) return '정답';
  if (Object.hasOwn(LONG, word)) return LONG[word];
  if (word === '야' || word === '지') return '';
  if (ask || /[다까요]$/.test(word)) return word;
  if (/^[이그저]거야$/.test(word)) return `${word[0]}것`;
  if (word.length > 2 && word.endsWith('거든')) return `${word.slice(0, -2)}기 때문`;
  if (/[는은인한된]지$/.test(word)) return word;
  if (word.endsWith('분야')) return word;
  if (word.endsWith('이야')) return NOUN_I.test(word) || (word.length > 2 && split(word.at(-3))[2] === 0) ? word.slice(0, -1) : word.slice(0, -2);
  if (word.endsWith('야')) return word.slice(0, -1);
  if (/잖아$/.test(word)) return toNoun(word.slice(0, -2));
  if (/(?:이래|러래|서래)$/.test(word)) return `${word.slice(0, -1)}라고 함`;
  if (/대$/.test(word) && word.length > 1 && [4, SS].includes(split(word.at(-2))[2])) return `${word.slice(0, -1)}다고 함`;
  if (/(?:보|하|주)자$/.test(word)) return `${word.slice(0, -1)}기`;
  if (word.endsWith('지') && word.length > 1) {
    if (NOUNS.test(word) && !/^(?:나|돌아|들어|올라|내려)가지$/.test(word)) return word;
    if (NOUN_JI.test(word)) return word.slice(0, -1);
    if (word.endsWith('이지') && !VERB_I.test(word)) return word.slice(0, -2);
    if (split(word.at(-2))[2] === 0 && !/[하되기리치키내보주쓰나가오뀌지이누]지$/.test(word)) return word;
    return toNoun(word.slice(0, -1));
  }
  if (NOUNS.test(word) && !VERBS_NA_GA.test(word)) return word;
  const stem = verbStem(word);
  if (!stem) return word;
  if (word.endsWith('봐')) return order || !/[로고]\s*$/.test(before) ? `${stem}기` : toNoun(stem);
  if (word.endsWith('줘') && order) return `${stem}기`;
  return toNoun(stem);
};

export const plainText = (text, order = false) => text
  .replace(/([가-힣]+)((?:\([^()\n]*\))?[.!?]+)(?=["'”’)\]]*(?:\s|$))/g, (all, word, mark, at) => {
    const before = text.slice(text.lastIndexOf('\n', at) + 1, at).split(/[.!?]\s+/).at(-1);
    return plainWord(word, before, mark.endsWith('?'), order) + mark;
  })
  // 골라 줘 -> 고르기
  .replace(/([가-힣]+) (주기|보기)(?=[.!])/g, (all, verb, tail) => { const stem = order && tail === '주기' ? verbStem(verb) : null; return stem ? `${stem}기` : all; });

const RAW = new Set(['answer', 'accept', 'word', 'meaning', 'related_words', 'sources', 'type', 'id', 'title']);
export const plainContent = (value, key = '', type = '') => {
  if (typeof value === 'string') return RAW.has(key) || (key === 'options' && type !== 'quiz') ? value : plainText(value, key === 'q' || key === 'hint');
  if (Array.isArray(value)) return value.map(item => plainContent(item, key, type));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, item]) => [k, plainContent(item, k, value.type ?? type)]));
  return value;
};
