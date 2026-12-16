import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import WordAdminPanel from './WordAdminPanel';

type QueryOp = { method: string; args: unknown[] };

const db = vi.hoisted(() => ({
  from: vi.fn(),
  rows: [] as Array<Record<string, unknown>>,
  saved: [] as Array<{ op: string; payload: unknown }>,
}));

vi.mock('../../lib/supabase', () => ({ supabase: db }));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { value: true, configurable: true });

let root: Root;
let container: HTMLDivElement;

const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
};

const handle = (table: string, ops: QueryOp[]) => {
  if (table === 'courses') return { data: [], error: null };
  if (table === 'words') {
    const write = ops.find(op => op.method === 'update' || op.method === 'insert' || op.method === 'delete');
    if (write?.method === 'update' || write?.method === 'insert') {
      db.saved.push({ op: write.method, payload: write.args[0] });
      return { data: [{ id: 1 }], error: null };
    }
    if (write?.method === 'delete') return { data: [{ id: 1 }], error: null };
    if (ops.some(op => op.method === 'maybeSingle')) return { data: { id: 100 }, error: null };
    return { data: db.rows, count: db.rows.length, error: null };
  }
  return { data: [], error: null };
};

const makeBuilder = (table: string) => {
  const ops: QueryOp[] = [];
  const target: Record<string, unknown> = {
    then(onFulfilled: (value: unknown) => unknown, onRejected?: (reason: unknown) => unknown) {
      return Promise.resolve(handle(table, ops)).then(onFulfilled, onRejected);
    },
  };
  for (const method of ['select', 'order', 'range', 'limit', 'maybeSingle', 'or', 'eq', 'in', 'update', 'insert', 'delete']) {
    target[method] = (...args: unknown[]) => {
      ops.push({ method, args });
      return target;
    };
  }
  return target;
};

const mount = async () => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => { root.render(<WordAdminPanel />); });
  await flush();
  await flush();
};

const findButton = (label: string, scope: ParentNode = document.body): HTMLButtonElement => {
  const button = Array.from(scope.querySelectorAll('button')).find(item => item.textContent?.trim() === label);
  if (!button) throw new Error(`버튼을 찾지 못했어요: ${label}`);
  return button;
};

const click = async (element: HTMLElement) => {
  await act(async () => { element.click(); });
  await flush();
};

const fieldByLabel = (scope: ParentNode, label: string): HTMLInputElement | HTMLTextAreaElement => {
  const labelElement = Array.from(scope.querySelectorAll('label')).find(item => item.textContent?.includes(label));
  const field = labelElement?.querySelector<HTMLInputElement | HTMLTextAreaElement>('input, textarea');
  if (!field) throw new Error(`입력칸을 찾지 못했어요: ${label}`);
  return field;
};

const setValue = async (field: HTMLInputElement | HTMLTextAreaElement, value: string) => {
  const prototype = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set;
  await act(async () => {
    setter?.call(field, value);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

const fillRequired = async (dialog: HTMLElement) => {
  await setValue(fieldByLabel(dialog, '단어명'), '가계수지');
  await setValue(fieldByLabel(dialog, '초성 힌트'), 'ㄱㄱㅅㅈ');
  await setValue(fieldByLabel(dialog, '한 줄 뜻'), '살림 결산');
  await setValue(fieldByLabel(dialog, '상세 설명'), '수입과 지출을 비교해 남았는지 보는 결산이야.');
  await setValue(fieldByLabel(dialog, '뉴스 예문'), '가계수지 흑자 폭이 줄었다.');
};

const submit = async (dialog: HTMLElement) => {
  const form = dialog.querySelector('form');
  if (!form) throw new Error('모달 폼을 찾지 못했어요');
  await act(async () => {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  await flush();
};

beforeEach(() => {
  vi.clearAllMocks();
  db.saved = [];
  db.rows = [
    {
      id: 1,
      word: '가계수지',
      meaning: '살림 결산',
      detailed_meaning: '수입과 지출을 비교하는 결산이야.',
      news_example: '가계수지 흑자 폭이 줄었다.',
      learning_example: '학습용 가정: 이번 달 수입과 지출을 비교해 보자.',
      hint: 'ㄱㄱㅅㅈ',
      difficulty: 2,
      related_words: ['경상수지'],
      visuals: [
        { type: 'text', title: '설명', body: '본문' },
        { type: 'quiz', lessonCheck: true, q: '한 달 수입과 지출을 비교했어. 가계수지는?', options: ['흑자', '적자', '그대로'], answer: 0, explanation: '남으면 흑자야.' },
      ],
      sources: ['bok800'],
    },
    {
      id: 2,
      word: '가산금리',
      meaning: '기준금리에 더하는 금리',
      detailed_meaning: '신용도에 따라 더 붙는 금리야.',
      news_example: '가산금리가 올랐다.',
      learning_example: null,
      hint: 'ㄱㅅㄱㄹ',
      difficulty: 1,
      related_words: null,
      visuals: [{ type: 'text', title: '설명', body: '본문' }],
      sources: null,
    },
  ];
  db.from.mockImplementation((table: string) => makeBuilder(table));
});

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  document.body.replaceChildren();
});

describe('단어 관리 스텝형 학습 편집', () => {
  it('단어 목록 각 행에 전용 문제·자동 생성 배지를 보여준다', async () => {
    await mount();
    const rows = container.querySelectorAll('tbody tr');
    expect(rows).toHaveLength(2);
    expect(rows[0].querySelector('.admin-badge-check')).toHaveTextContent('전용 문제');
    expect(rows[0].querySelector('.admin-badge-check')).toHaveAttribute('data-active', 'true');
    expect(rows[1].querySelector('.admin-badge-check')).toHaveTextContent('자동 생성');
    expect(rows[1].querySelector('.admin-badge-check')).toHaveAttribute('data-active', 'false');
  });

  it('수정 모달을 스텝형 3단계 구조로 열고 기존 전용 문제를 폼에 채운다', async () => {
    await mount();
    await click(findButton('수정', container.querySelectorAll('tbody tr')[0]));

    const dialog = document.body.querySelector<HTMLElement>('[role="dialog"]');
    expect(dialog).not.toBeNull();
    if (!dialog) return;

    expect(dialog).toHaveTextContent('Step 1');
    expect(dialog).toHaveTextContent('개념 설명');
    expect(dialog).toHaveTextContent('Step 2');
    expect(dialog).toHaveTextContent('이해 확인 문제');
    expect(dialog).toHaveTextContent('Step 3');
    expect(dialog).toHaveTextContent('스텝형 학습 미리보기');

    const toggle = dialog.querySelector<HTMLInputElement>('.admin-check-toggle input');
    expect(toggle?.checked).toBe(true);
    expect(fieldByLabel(dialog, '질문')).toHaveValue('한 달 수입과 지출을 비교했어. 가계수지는?');
    expect(dialog.querySelector<HTMLInputElement>('input[aria-label="보기 1"]')).toHaveValue('흑자');
    expect(dialog.querySelector<HTMLInputElement>('input[aria-label="보기 2"]')).toHaveValue('적자');
    expect(dialog.querySelector<HTMLInputElement>('input[aria-label="보기 3"]')).toHaveValue('그대로');
    expect(dialog.querySelector<HTMLInputElement>('input[aria-label="보기 4"]')).toHaveValue('');
    expect(dialog.querySelector<HTMLInputElement>('input[aria-label="보기 1 정답"]')?.checked).toBe(true);
    expect(fieldByLabel(dialog, '해설')).toHaveValue('남으면 흑자야.');

    const visualsField = dialog.querySelector<HTMLTextAreaElement>('.admin-code-textarea');
    expect(visualsField?.value).toContain('"type": "text"');
    expect(visualsField?.value).not.toContain('lessonCheck');
  });

  it('전용 문제를 켜고 입력한 값이 미리보기와 저장 값에 바로 반영된다', async () => {
    await mount();
    await click(findButton('+ 새 단어 등록'));

    const dialog = document.body.querySelector<HTMLElement>('[role="dialog"]');
    if (!dialog) throw new Error('모달을 찾지 못했어요');
    await fillRequired(dialog);

    const toggle = dialog.querySelector<HTMLInputElement>('.admin-check-toggle input');
    expect(toggle?.checked).toBe(false);
    expect(dialog).toHaveTextContent('자동 4지선다');
    if (toggle) await click(toggle);
    expect(toggle?.checked).toBe(true);

    await setValue(fieldByLabel(dialog, '질문'), '수입 300만 원, 지출 250만 원이면 가계수지는?');
    await setValue(dialog.querySelector<HTMLInputElement>('input[aria-label="보기 1"]')!, '흑자');
    await setValue(dialog.querySelector<HTMLInputElement>('input[aria-label="보기 2"]')!, '적자');
    await setValue(dialog.querySelector<HTMLInputElement>('input[aria-label="보기 3"]')!, '그대로');
    await setValue(fieldByLabel(dialog, '해설'), '수입이 더 많으니 흑자야.');
    await click(dialog.querySelector<HTMLInputElement>('input[aria-label="보기 1 정답"]')!);

    const preview = dialog.querySelector<HTMLElement>('[data-step-preview]');
    expect(preview).not.toBeNull();
    if (!preview) return;
    const explain = preview.querySelector('[data-preview="explain"]');
    const check = preview.querySelector('[data-preview="check"]');
    const summary = preview.querySelector('[data-preview="summary"]');
    expect(explain).toHaveTextContent('가계수지');
    expect(explain).toHaveTextContent('살림 결산');
    expect(explain).toHaveTextContent('수입과 지출을 비교해 남았는지 보는 결산이야.');
    expect(check).toHaveTextContent('수입 300만 원, 지출 250만 원이면 가계수지는?');
    expect(check).toHaveTextContent('흑자');
    expect(check?.querySelector('li[data-result="correct"]')).toHaveTextContent('흑자');
    expect(check).toHaveTextContent('수입이 더 많으니 흑자야.');
    expect(summary).toHaveTextContent('가계수지');
    expect(summary).toHaveTextContent('살림 결산');

    await submit(dialog);
    expect(db.saved).toHaveLength(1);
    expect(db.saved[0]).toEqual({
      op: 'insert',
      payload: expect.objectContaining({
        id: 101,
        word: '가계수지',
        visuals: [
          {
            type: 'quiz',
            lessonCheck: true,
            q: '수입 300만 원, 지출 250만 원이면 가계수지는?',
            options: ['흑자', '적자', '그대로'],
            answer: 0,
            explanation: '수입이 더 많으니 흑자야.',
          },
        ],
      }),
    });
  });

  it('전용 문제를 켰는데 질문이 비면 저장하지 않고 안내한다', async () => {
    await mount();
    await click(findButton('+ 새 단어 등록'));
    const dialog = document.body.querySelector<HTMLElement>('[role="dialog"]');
    if (!dialog) throw new Error('모달을 찾지 못했어요');
    await fillRequired(dialog);

    const toggle = dialog.querySelector<HTMLInputElement>('.admin-check-toggle input');
    if (toggle) await click(toggle);
    await submit(dialog);

    expect(db.saved).toHaveLength(0);
    expect(dialog.querySelector('[role="alert"]')).toHaveTextContent('이해 확인 문제의 질문을 입력해 주세요.');
  });

  it('전용 문제를 끄고 수정 저장하면 기존 lessonCheck 퀴즈만 빠지고 나머지 visuals는 남는다', async () => {
    await mount();
    await click(findButton('수정', container.querySelectorAll('tbody tr')[0]));
    const dialog = document.body.querySelector<HTMLElement>('[role="dialog"]');
    if (!dialog) throw new Error('모달을 찾지 못했어요');

    const toggle = dialog.querySelector<HTMLInputElement>('.admin-check-toggle input');
    if (!toggle) throw new Error('토글을 찾지 못했어요');
    await click(toggle);
    expect(dialog).toHaveTextContent('자동 4지선다');

    await submit(dialog);
    expect(db.saved).toHaveLength(1);
    expect(db.saved[0]).toEqual({
      op: 'update',
      payload: expect.objectContaining({
        visuals: [{ type: 'text', title: '설명', body: '본문' }],
      }),
    });
  });
});
