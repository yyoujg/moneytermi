import { useEffect, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { supabase } from '../../lib/supabase';
import {
  adminErrorMessage,
  buildWordInsert,
  buildWordUpdate,
  difficultyLabel,
  emptyWordForm,
  extractLessonCheck,
  hasActiveLessonCheck,
  LESSON_CHECK_OPTION_COUNT,
  sanitizeSearchInput,
  wordToForm,
  type LessonCheckFormState,
  type WordFormState,
  type WordInsert,
  type WordRow,
  type WordUpdate,
} from '../../lib/admin';
import { additionalMeaning } from '../../lib/learningText';
import { AdminEmpty, AdminError, AdminLoading, AdminModal, ConfirmDialog } from './AdminUI';

const PAGE_SIZE = 20;

type CourseOption = {
  id: string;
  title: string;
  level: string;
  sort_order: number;
};

function LessonCheckPreview({ form }: { form: WordFormState }) {
  const word = form.word.trim();
  const meaning = form.meaning.trim();
  const detailed = form.detailed_meaning.trim();
  const detail = meaning ? additionalMeaning(meaning, detailed) : '';
  const rawExample = form.learning_example.trim();
  const hypothetical = /^학습용 가정\s*:/.test(rawExample);
  const example = rawExample.replace(/^학습용 가정\s*:\s*/, '').trim();

  const check = form.lessonCheck;
  const slots = Array.from({ length: LESSON_CHECK_OPTION_COUNT }, (_, index) => (check.options[index] ?? '').trim());
  const options = slots.map((label, index) => ({ label, index })).filter(option => option.label);
  const answerFilled = Number.isInteger(check.answer) && Boolean(slots[check.answer]);
  const explanation = check.explanation.trim();

  return (
    <div className="admin-preview" data-step-preview>
      <div className="admin-preview-screen" data-preview="explain">
        <div className="admin-preview-head">
          <span>스텝 1 / 1</span>
          <span>설명</span>
        </div>
        <p className="admin-preview-eyebrow">스텝 1 · 오늘의 용어</p>
        <h4 className="admin-preview-word">{word || '단어명'}</h4>
        <div className="admin-preview-section" data-preview-section="meaning">
          <span className="admin-preview-section-title">핵심 뜻</span>
          <p>{meaning || '한 줄 뜻을 입력하면 여기에 보여요.'}</p>
        </div>
        {detail && (
          <div className="admin-preview-section" data-preview-section="detail">
            <span className="admin-preview-section-title">쉬운 설명</span>
            <p>{detail}</p>
          </div>
        )}
        {example && (
          <div className="admin-preview-section admin-preview-section-soft" data-preview-section="example">
            <div className="admin-preview-section-row">
              <span className="admin-preview-section-title">생활 속 예시</span>
              {hypothetical && <span className="admin-preview-tag">학습용 가정</span>}
            </div>
            <p>
              <strong className="admin-preview-example-intro">{hypothetical ? '이런 상황이라고 해보자. ' : '예를 들면 이런 거야. '}</strong>
              {example}
            </p>
          </div>
        )}
      </div>

      <div className="admin-preview-screen" data-preview="check">
        <p className="admin-preview-eyebrow">스텝 1 · 이해 확인</p>
        {check.enabled ? (
          <>
            <h4 className="admin-preview-question">{check.q.trim() || '이해 확인 문제의 질문을 입력하면 여기에 보여요.'}</h4>
            <p className="admin-preview-guide">알맞은 답을 하나 골라줘.</p>
            {options.length >= 2 ? (
              <ol className="admin-preview-options" aria-label="미리보기 보기">
                {options.map((option, displayIndex) => {
                  const isCorrect = answerFilled && option.index === check.answer;
                  return (
                    <li key={option.index} data-result={isCorrect ? 'correct' : undefined}>
                      <span className="admin-preview-option-number" aria-hidden="true">
                        {displayIndex + 1}
                      </span>
                      <span className="admin-preview-option-label">{option.label}</span>
                      {isCorrect && <span className="admin-preview-option-result">정답</span>}
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p className="admin-preview-placeholder">보기를 2개 이상 입력하면 문제 보기가 여기에 보여요.</p>
            )}
            {explanation ? (
              <div className="admin-preview-feedback">
                <strong>해설</strong>
                <p>{explanation}</p>
              </div>
            ) : (
              <p className="admin-preview-warn">
                해설을 비우면 앱에서는 이 전용 문제 대신 자동 4지선다 문제가 출제돼요.
              </p>
            )}
          </>
        ) : (
          <>
            <h4 className="admin-preview-question">{word || '단어'}의 뜻은?</h4>
            <p className="admin-preview-guide">전용 문제를 사용하지 않아 자동 4지선다 문제로 출제돼요.</p>
            <p className="admin-preview-placeholder">보기 4개는 다른 단어들로 자동 생성돼요.</p>
          </>
        )}
      </div>

      <div className="admin-preview-screen" data-preview="summary">
        <h4 className="admin-preview-summary-title">🎯 오늘 배운 내용 총정리</h4>
        <ul className="admin-preview-summary-list" aria-label="미리보기 총정리">
          <li>
            <strong>{word || '단어명'}</strong>
            <span>{meaning || '한 줄 뜻을 입력하면 총정리에 함께 보여요.'}</span>
          </li>
        </ul>
        <p className="admin-preview-guide">코스의 모든 스텝을 마치면 이렇게 총정리 카드로 모여요.</p>
      </div>
    </div>
  );
}

export default function WordAdminPanel() {
  const [rows, setRows] = useState<WordRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [difficulty, setDifficulty] = useState('');
  const [courseFilter, setCourseFilter] = useState('');
  const [page, setPage] = useState(1);
  const [courses, setCourses] = useState<CourseOption[]>([]);

  const [wordModalOpen, setWordModalOpen] = useState(false);
  const [editing, setEditing] = useState<WordRow | null>(null);
  const [form, setForm] = useState<WordFormState>(() => emptyWordForm());
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleting, setDeleting] = useState<WordRow | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query), 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    let active = true;
    const loadCourses = async () => {
      const { data } = await supabase
        .from('courses')
        .select('id, title, level, sort_order')
        .order('sort_order', { ascending: true })
        .order('id', { ascending: true });
      if (active) setCourses(data ?? []);
    };
    void loadCourses();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadWords = async () => {
      setLoading(true);
      setError(null);
      try {
        let wordIds: number[] | null = null;
        if (courseFilter) {
          const { data: links, error: linkError } = await supabase
            .from('course_words')
            .select('word_id')
            .eq('course_id', courseFilter);
          if (linkError) throw linkError;
          wordIds = (links ?? []).map(link => link.word_id);
          if (wordIds.length === 0) {
            if (!cancelled) {
              setRows([]);
              setTotal(0);
            }
            return;
          }
        }

        const term = sanitizeSearchInput(debouncedQuery);
        let request = supabase.from('words').select('*', { count: 'exact' });
        if (term) request = request.or(`word.ilike.%${term}%,meaning.ilike.%${term}%`);
        if (difficulty) request = request.eq('difficulty', Number(difficulty));
        if (wordIds) request = request.in('id', wordIds);

        const from = (page - 1) * PAGE_SIZE;
        const { data, error: fetchError, count } = await request
          .order('id', { ascending: true })
          .range(from, from + PAGE_SIZE - 1);
        if (fetchError) throw fetchError;
        if (!cancelled) {
          setRows(data ?? []);
          setTotal(count ?? 0);
        }
      } catch (loadError) {
        if (!cancelled) setError(adminErrorMessage(loadError));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void loadWords();
    return () => { cancelled = true; };
  }, [page, debouncedQuery, difficulty, courseFilter, reloadKey]);

  const openCreate = async () => {
    setEditing(null);
    setFormError(null);
    setForm(emptyWordForm());
    try {
      const { data, error: maxError } = await supabase
        .from('words')
        .select('id')
        .order('id', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (maxError) throw maxError;
      setForm(emptyWordForm((data?.id ?? 0) + 1));
    } catch (maxError) {
      toast.error(`다음 ID를 불러오지 못했어요. 직접 입력해 주세요. (${adminErrorMessage(maxError)})`);
    }
    setWordModalOpen(true);
  };

  const openEdit = (row: WordRow) => {
    setEditing(row);
    setForm(wordToForm(row));
    setFormError(null);
    setWordModalOpen(true);
  };

  const closeWordModal = () => {
    if (saving) return;
    setWordModalOpen(false);
  };

  const updateLessonCheck = (patch: Partial<LessonCheckFormState>) => {
    setForm(prev => ({ ...prev, lessonCheck: { ...prev.lessonCheck, ...patch } }));
  };

  const updateLessonOption = (index: number, value: string) => {
    setForm(prev => ({
      ...prev,
      lessonCheck: {
        ...prev.lessonCheck,
        options: Array.from(
          { length: LESSON_CHECK_OPTION_COUNT },
          (_, optionIndex) => (optionIndex === index ? value : prev.lessonCheck.options[optionIndex] ?? ''),
        ),
      },
    }));
  };

  const saveWord = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      if (editing) {
        const built = buildWordUpdate(form);
        if (!built.ok) {
          setFormError(built.error);
          return;
        }
        const { data, error: updateError } = await supabase
          .from('words')
          .update(built.value as WordUpdate)
          .eq('id', editing.id)
          .select('id');
        if (updateError) throw updateError;
        if (!data?.length) throw new Error('수정할 단어를 찾지 못했거나 권한이 없어요.');
        toast.success('단어를 수정했어요.');
      } else {
        const built = buildWordInsert(form);
        if (!built.ok) {
          setFormError(built.error);
          return;
        }
        const { data, error: insertError } = await supabase
          .from('words')
          .insert(built.value as WordInsert)
          .select('id');
        if (insertError) throw insertError;
        if (!data?.length) throw new Error('단어가 저장되지 않았어요.');
        toast.success('새 단어를 등록했어요.');
      }
      setWordModalOpen(false);
      setReloadKey(key => key + 1);
    } catch (saveError) {
      const message = adminErrorMessage(saveError);
      setFormError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const deleteWord = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      const { data, error: deleteError } = await supabase
        .from('words')
        .delete()
        .eq('id', deleting.id)
        .select('id');
      if (deleteError) throw deleteError;
      if (!data?.length) throw new Error('삭제할 단어를 찾지 못했어요.');
      toast.success('단어를 삭제했어요.');
      setDeleting(null);
      if (rows.length === 1 && page > 1) setPage(current => current - 1);
      else setReloadKey(key => key + 1);
    } catch (deleteError) {
      toast.error(adminErrorMessage(deleteError));
    } finally {
      setDeleteBusy(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const rangeStart = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(total, page * PAGE_SIZE);

  return (
    <section className="admin-panel" aria-label="단어 관리">
      <div className="admin-panel-head">
        <div>
          <h2 className="admin-panel-title">단어 관리</h2>
          <p className="admin-panel-subtitle">단어를 스텝형 학습 3단계(개념 설명·이해 확인 문제·총정리) 구조로 편집할 수 있어요.</p>
        </div>
        <button type="button" className="admin-button admin-button-primary" onClick={() => void openCreate()}>
          + 새 단어 등록
        </button>
      </div>

      <div className="admin-toolbar">
        <label className="admin-search-field">
          <span className="sr-only">단어 검색</span>
          <input
            type="search"
            className="admin-input"
            placeholder="단어명·뜻 검색"
            value={query}
            onChange={event => {
              setQuery(event.target.value);
              setPage(1);
            }}
          />
        </label>
        <label className="admin-filter-field">
          <span className="sr-only">난이도 필터</span>
          <select
            className="admin-select"
            value={difficulty}
            onChange={event => {
              setDifficulty(event.target.value);
              setPage(1);
            }}
          >
            <option value="">전체 난이도</option>
            <option value="1">1 · 기초</option>
            <option value="2">2 · 중급</option>
            <option value="3">3 · 심화</option>
          </select>
        </label>
        <label className="admin-filter-field">
          <span className="sr-only">코스 필터</span>
          <select
            className="admin-select"
            value={courseFilter}
            onChange={event => {
              setCourseFilter(event.target.value);
              setPage(1);
            }}
          >
            <option value="">전체 코스</option>
            {courses.map(course => (
              <option key={course.id} value={course.id}>
                {course.title} · {course.id}
              </option>
            ))}
          </select>
        </label>
        <span className="admin-count">
          전체 {total.toLocaleString('ko-KR')}개
        </span>
      </div>

      {loading ? (
        <AdminLoading label="단어를 불러오는 중…" />
      ) : error ? (
        <AdminError message={error} onRetry={() => setReloadKey(key => key + 1)} />
      ) : rows.length === 0 ? (
        <AdminEmpty
          title="조건에 맞는 단어가 없어요"
          detail={query || difficulty || courseFilter ? '검색어나 필터를 바꿔 보세요.' : '새 단어를 등록해 보세요.'}
        />
      ) : (
        <>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th scope="col" className="admin-col-id">ID</th>
                  <th scope="col" className="admin-col-word">단어</th>
                  <th scope="col">한 줄 뜻</th>
                  <th scope="col" className="admin-col-level">난이도</th>
                  <th scope="col" className="admin-col-check">확인 문제</th>
                  <th scope="col" className="admin-col-actions">작업</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(row => {
                  const activeCheck = hasActiveLessonCheck(row.visuals);
                  const hasCheck = extractLessonCheck(row.visuals).enabled;
                  const checkTitle = activeCheck
                    ? '이 단어 전용 이해 확인 문제를 출제해요.'
                    : hasCheck
                      ? '전용 문제에 해설이 비어 있어 자동 문제로 출제돼요.'
                      : '전용 문제가 없어 자동 4지선다 문제로 출제돼요.';
                  return (
                    <tr key={row.id}>
                      <td data-label="ID" className="admin-cell-id"><span className="admin-cell-value">{row.id}</span></td>
                      <td data-label="단어" className="admin-cell-word"><span className="admin-cell-value">{row.word}</span></td>
                      <td data-label="한 줄 뜻" className="admin-cell-meaning" title={row.meaning}><span className="admin-cell-value">{row.meaning}</span></td>
                      <td data-label="난이도">
                        <span className="admin-cell-value">
                          <span className="admin-badge" data-difficulty={row.difficulty}>
                            {difficultyLabel(row.difficulty)}
                          </span>
                        </span>
                      </td>
                      <td data-label="확인 문제">
                        <span className="admin-cell-value">
                          <span className="admin-badge admin-badge-check" data-active={activeCheck} title={checkTitle}>
                            {activeCheck ? '전용 문제' : '자동 생성'}
                          </span>
                        </span>
                      </td>
                      <td data-label="작업" className="admin-cell-actions">
                        <div className="admin-cell-value admin-cell-actions-inner">
                          <button type="button" className="admin-button admin-button-small admin-button-secondary" onClick={() => openEdit(row)}>
                            수정
                          </button>
                          <button type="button" className="admin-button admin-button-small admin-button-danger-ghost" onClick={() => setDeleting(row)}>
                            삭제
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="admin-pagination">
            <span className="admin-pagination-info">
              {rangeStart.toLocaleString('ko-KR')}–{rangeEnd.toLocaleString('ko-KR')} / {total.toLocaleString('ko-KR')}
            </span>
            <div className="admin-pagination-buttons">
              <button
                type="button"
                className="admin-button admin-button-small admin-button-secondary"
                disabled={page <= 1 || loading}
                onClick={() => setPage(current => Math.max(1, current - 1))}
              >
                이전
              </button>
              <span className="admin-pagination-page">{page} / {totalPages}</span>
              <button
                type="button"
                className="admin-button admin-button-small admin-button-secondary"
                disabled={page >= totalPages || loading}
                onClick={() => setPage(current => Math.min(totalPages, current + 1))}
              >
                다음
              </button>
            </div>
          </div>
        </>
      )}

      <AdminModal
        open={wordModalOpen}
        title={editing ? `단어 수정 #${editing.id}` : '새 단어 등록'}
        description={editing ? '수정한 내용은 저장 후 앱 콘텐츠 빌드에 반영돼요.' : '필수 항목을 채우고 저장해 주세요.'}
        size="lg"
        dismissible={!saving}
        onClose={closeWordModal}
      >
        <form className="admin-form" onSubmit={saveWord}>
          <div className="admin-form-grid admin-form-grid-3">
            <label className="admin-field">
              <span className="admin-label">ID {editing && <span className="admin-label-hint">변경 불가</span>}</span>
              <input
                className="admin-input"
                inputMode="numeric"
                value={form.id}
                disabled={Boolean(editing)}
                onChange={event => setForm(prev => ({ ...prev, id: event.target.value }))}
              />
            </label>
            <label className="admin-field">
              <span className="admin-label">난이도</span>
              <select
                className="admin-select"
                value={form.difficulty}
                onChange={event => setForm(prev => ({ ...prev, difficulty: event.target.value as WordFormState['difficulty'] }))}
              >
                <option value="1">1 · 기초</option>
                <option value="2">2 · 중급</option>
                <option value="3">3 · 심화</option>
              </select>
            </label>
            <label className="admin-field">
              <span className="admin-label">초성 힌트</span>
              <input
                className="admin-input"
                value={form.hint}
                onChange={event => setForm(prev => ({ ...prev, hint: event.target.value }))}
                placeholder="예: ㄱㅅㅈㅅ"
              />
            </label>
          </div>

          <label className="admin-field">
            <span className="admin-label">단어명</span>
            <input
              className="admin-input"
              value={form.word}
              onChange={event => setForm(prev => ({ ...prev, word: event.target.value }))}
              placeholder="예: 가산금리"
            />
          </label>

          <section className="admin-step-card" aria-labelledby="admin-step1-title">
            <div className="admin-step-card-head">
              <span className="admin-step-chip">Step 1</span>
              <div>
                <h3 id="admin-step1-title" className="admin-step-title">개념 설명</h3>
                <p className="admin-step-desc">스텝형 학습 첫 화면과 총정리에 보여요.</p>
              </div>
            </div>

            <label className="admin-field">
              <span className="admin-label">한 줄 뜻 <span className="admin-label-hint">총정리에도 표시</span></span>
              <textarea
                className="admin-textarea"
                rows={2}
                value={form.meaning}
                onChange={event => setForm(prev => ({ ...prev, meaning: event.target.value }))}
              />
            </label>

            <label className="admin-field">
              <span className="admin-label">상세 설명 <span className="admin-label-hint">쉬운 설명으로 표시</span></span>
              <textarea
                className="admin-textarea"
                rows={5}
                value={form.detailed_meaning}
                onChange={event => setForm(prev => ({ ...prev, detailed_meaning: event.target.value }))}
              />
            </label>

            <label className="admin-field">
              <span className="admin-label">학습 예시 <span className="admin-label-hint">선택 · 생활 속 예시</span></span>
              <textarea
                className="admin-textarea"
                rows={3}
                value={form.learning_example}
                onChange={event => setForm(prev => ({ ...prev, learning_example: event.target.value }))}
              />
            </label>

            <label className="admin-field">
              <span className="admin-label">뉴스 예문</span>
              <textarea
                className="admin-textarea"
                rows={3}
                value={form.news_example}
                onChange={event => setForm(prev => ({ ...prev, news_example: event.target.value }))}
              />
            </label>
          </section>

          <section className="admin-step-card" aria-labelledby="admin-step2-title">
            <div className="admin-step-card-head">
              <span className="admin-step-chip">Step 2</span>
              <div>
                <h3 id="admin-step2-title" className="admin-step-title">이해 확인 문제</h3>
                <p className="admin-step-desc">설명을 본 바로 뒤에 나오는 확인 문제예요.</p>
              </div>
            </div>

            <label className="admin-check-toggle">
              <input
                type="checkbox"
                checked={form.lessonCheck.enabled}
                onChange={event => updateLessonCheck({ enabled: event.target.checked })}
              />
              <span>이 단어 전용 이해 확인 문제 사용</span>
            </label>

            {form.lessonCheck.enabled ? (
              <div className="admin-lesson-check-body">
                <label className="admin-field">
                  <span className="admin-label">질문</span>
                  <textarea
                    className="admin-textarea"
                    rows={2}
                    value={form.lessonCheck.q}
                    onChange={event => updateLessonCheck({ q: event.target.value })}
                    placeholder="예: 한 달 수입이 300만 원, 지출이 250만 원이야. 가계수지는?"
                  />
                </label>

                <fieldset className="admin-lesson-options">
                  <legend className="admin-label">보기 <span className="admin-label-hint">2개 이상 입력 · 정답 하나 선택</span></legend>
                  {Array.from({ length: LESSON_CHECK_OPTION_COUNT }, (_, index) => (
                    <div className="admin-lesson-option-row" key={index}>
                      <span className="admin-lesson-option-num" aria-hidden="true">{index + 1}</span>
                      <input
                        className="admin-input"
                        aria-label={`보기 ${index + 1}`}
                        placeholder={`보기 ${index + 1}`}
                        value={form.lessonCheck.options[index] ?? ''}
                        onChange={event => updateLessonOption(index, event.target.value)}
                      />
                      <label className="admin-lesson-answer">
                        <input
                          type="radio"
                          name="lesson-check-answer"
                          aria-label={`보기 ${index + 1} 정답`}
                          checked={form.lessonCheck.answer === index}
                          onChange={() => updateLessonCheck({ answer: index })}
                        />
                        <span>정답</span>
                      </label>
                    </div>
                  ))}
                </fieldset>

                <label className="admin-field">
                  <span className="admin-label">해설 <span className="admin-label-hint">선택 · 비우면 앱에서 자동 문제로 출제</span></span>
                  <textarea
                    className="admin-textarea"
                    rows={2}
                    value={form.lessonCheck.explanation}
                    onChange={event => updateLessonCheck({ explanation: event.target.value })}
                  />
                </label>
              </div>
            ) : (
              <p className="admin-help-text admin-lesson-check-off">
                전용 문제를 끄면 이 단어는 자동 4지선다 문제(예: “단어의 뜻은?”)로 출제돼요.
              </p>
            )}
          </section>

          <section className="admin-step-card" aria-labelledby="admin-step3-title">
            <div className="admin-step-card-head">
              <span className="admin-step-chip">Step 3</span>
              <div>
                <h3 id="admin-step3-title" className="admin-step-title">스텝형 학습 미리보기</h3>
                <p className="admin-step-desc">지금 입력한 값으로 1단계 설명 → 2단계 이해 확인 문제 → 3단계 총정리가 이렇게 보여요.</p>
              </div>
            </div>

            <details className="admin-preview-details">
              <summary>미리보기 펼치기</summary>
              <LessonCheckPreview form={form} />
            </details>
          </section>

          <details className="admin-more-details">
            <summary>보조 정보 · 관련 용어 · 출처 · 고급 visuals JSON</summary>
            <div className="admin-more-details-body">
              <div className="admin-form-grid admin-form-grid-2">
                <label className="admin-field">
                  <span className="admin-label">관련 용어 <span className="admin-label-hint">쉼표 또는 줄바꿈</span></span>
                  <textarea
                    className="admin-textarea"
                    rows={3}
                    value={form.related_words}
                    onChange={event => setForm(prev => ({ ...prev, related_words: event.target.value }))}
                    placeholder="가산금리, 신용스프레드"
                  />
                </label>
                <label className="admin-field">
                  <span className="admin-label">출처 <span className="admin-label-hint">쉼표 또는 줄바꿈</span></span>
                  <textarea
                    className="admin-textarea"
                    rows={3}
                    value={form.sources}
                    onChange={event => setForm(prev => ({ ...prev, sources: event.target.value }))}
                    placeholder="bok800, sgsg"
                  />
                </label>
              </div>

              <label className="admin-field">
                <span className="admin-label">고급 visuals JSON <span className="admin-label-hint">그래프·표·기타 · JSON 배열 · 비우면 null</span></span>
                <textarea
                  className="admin-textarea admin-code-textarea"
                  rows={8}
                  spellCheck={false}
                  value={form.visuals}
                  onChange={event => setForm(prev => ({ ...prev, visuals: event.target.value }))}
                  placeholder='[] 또는 [{"type":"text","title":"제목","body":"본문"}]'
                />
                <span className="admin-help-text">
                  전용 이해 확인 문제는 Step 2에서 편집해요. 여기에는 Step 2를 뺀 나머지 visuals만 보이고, 저장할 때 Step 2 값과 합쳐져요.
                </span>
              </label>
            </div>
          </details>

          {formError && <p className="admin-form-error" role="alert">{formError}</p>}

          <div className="admin-modal-actions">
            <button type="button" className="admin-button admin-button-secondary" disabled={saving} onClick={closeWordModal}>
              취소
            </button>
            <button type="submit" className="admin-button admin-button-primary" disabled={saving}>
              {saving ? '저장 중…' : editing ? '수정 저장' : '단어 등록'}
            </button>
          </div>
        </form>
      </AdminModal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="단어 삭제"
        description={deleting ? `“${deleting.word}” (#${deleting.id}) 단어를 삭제할까요? 이 단어가 들어간 코스-단어 매핑도 함께 삭제돼요.` : ''}
        confirmLabel="단어 삭제"
        busy={deleteBusy}
        onConfirm={() => void deleteWord()}
        onClose={() => { if (!deleteBusy) setDeleting(null); }}
      />
    </section>
  );
}
