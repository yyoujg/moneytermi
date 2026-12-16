import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { supabase } from '../../lib/supabase';
import { adminErrorMessage, difficultyLabel, sanitizeSearchInput } from '../../lib/admin';
import { AdminEmpty, AdminError, AdminLoading, ConfirmDialog } from './AdminUI';

type CourseOption = {
  id: string;
  title: string;
  level: string;
  category: string;
  sort_order: number;
};

type MappingItem = {
  word_id: number;
  position: number;
  word: string;
  meaning: string;
  difficulty: number;
};

type WordSearchResult = {
  id: number;
  word: string;
  meaning: string;
  difficulty: number;
};

export default function CourseWordPanel() {
  const [courses, setCourses] = useState<CourseOption[]>([]);
  const [coursesLoading, setCoursesLoading] = useState(true);
  const [coursesError, setCoursesError] = useState<string | null>(null);
  const [coursesReloadKey, setCoursesReloadKey] = useState(0);
  const [selectedCourseId, setSelectedCourseId] = useState('');

  const [mappings, setMappings] = useState<MappingItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mappingReloadKey, setMappingReloadKey] = useState(0);

  const [addQuery, setAddQuery] = useState('');
  const [debouncedAddQuery, setDebouncedAddQuery] = useState('');
  const [searchResults, setSearchResults] = useState<WordSearchResult[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [addingId, setAddingId] = useState<number | null>(null);

  const [reordering, setReordering] = useState(false);
  const [removing, setRemoving] = useState<MappingItem | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const loadCourses = async () => {
      setCoursesLoading(true);
      setCoursesError(null);
      try {
        const { data, error: fetchError } = await supabase
          .from('courses')
          .select('id, title, level, category, sort_order')
          .order('sort_order', { ascending: true })
          .order('id', { ascending: true });
        if (fetchError) throw fetchError;
        if (cancelled) return;
        const list = data ?? [];
        setCourses(list);
        setSelectedCourseId(current => current || list[0]?.id || '');
      } catch (loadError) {
        if (!cancelled) setCoursesError(adminErrorMessage(loadError));
      } finally {
        if (!cancelled) setCoursesLoading(false);
      }
    };
    void loadCourses();
    return () => { cancelled = true; };
  }, [coursesReloadKey]);

  useEffect(() => {
    if (!selectedCourseId) {
      setMappings([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    const loadMappings = async () => {
      setLoading(true);
      setError(null);
      try {
        const { data: links, error: linkError } = await supabase
          .from('course_words')
          .select('course_id, word_id, position')
          .eq('course_id', selectedCourseId)
          .order('position', { ascending: true });
        if (linkError) throw linkError;
        const wordIds = (links ?? []).map(link => link.word_id);
        if (wordIds.length === 0) {
          if (!cancelled) setMappings([]);
          return;
        }
        const { data: wordRows, error: wordError } = await supabase
          .from('words')
          .select('id, word, meaning, difficulty')
          .in('id', wordIds);
        if (wordError) throw wordError;
        const wordById = new Map((wordRows ?? []).map(word => [word.id, word]));
        if (!cancelled) {
          setMappings((links ?? []).map(link => {
            const word = wordById.get(link.word_id);
            return {
              word_id: link.word_id,
              position: link.position,
              word: word?.word ?? `#${link.word_id}`,
              meaning: word?.meaning ?? '단어 정보를 불러오지 못했어요.',
              difficulty: word?.difficulty ?? 2,
            };
          }));
        }
      } catch (loadError) {
        if (!cancelled) setError(adminErrorMessage(loadError));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void loadMappings();
    return () => { cancelled = true; };
  }, [selectedCourseId, mappingReloadKey]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedAddQuery(addQuery), 250);
    return () => window.clearTimeout(timer);
  }, [addQuery]);

  useEffect(() => {
    const term = sanitizeSearchInput(debouncedAddQuery);
    setSearchError(null);
    if (!term) {
      setSearchResults([]);
      setSearchLoading(false);
      return;
    }
    let cancelled = false;
    const searchWords = async () => {
      setSearchLoading(true);
      try {
        const { data, error: searchFetchError } = await supabase
          .from('words')
          .select('id, word, meaning, difficulty')
          .or(`word.ilike.%${term}%,meaning.ilike.%${term}%`)
          .order('word', { ascending: true })
          .limit(12);
        if (searchFetchError) throw searchFetchError;
        if (!cancelled) setSearchResults(data ?? []);
      } catch (searchLoadError) {
        if (!cancelled) {
          setSearchResults([]);
          setSearchError(adminErrorMessage(searchLoadError));
        }
      } finally {
        if (!cancelled) setSearchLoading(false);
      }
    };
    void searchWords();
    return () => { cancelled = true; };
  }, [debouncedAddQuery]);

  const selectedCourse = useMemo(
    () => courses.find(course => course.id === selectedCourseId) ?? null,
    [courses, selectedCourseId],
  );
  const mappedWordIds = useMemo(() => new Set(mappings.map(mapping => mapping.word_id)), [mappings]);

  const addWord = async (word: WordSearchResult) => {
    if (!selectedCourseId || addingId !== null || loading || error) return;
    setAddingId(word.id);
    try {
      const nextPosition = mappings.reduce((max, mapping) => Math.max(max, mapping.position), 0) + 1;
      const { data, error: insertError } = await supabase
        .from('course_words')
        .insert({ course_id: selectedCourseId, word_id: word.id, position: nextPosition })
        .select('word_id');
      if (insertError) throw insertError;
      if (!data?.length) throw new Error('코스에 단어가 추가되지 않았어요.');
      toast.success(`“${word.word}” 단어를 코스에 추가했어요.`);
      setAddQuery('');
      setDebouncedAddQuery('');
      setSearchResults([]);
      setMappingReloadKey(key => key + 1);
    } catch (addError) {
      toast.error(adminErrorMessage(addError));
    } finally {
      setAddingId(null);
    }
  };

  const moveMapping = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (!selectedCourseId || reordering || targetIndex < 0 || targetIndex >= mappings.length) return;
    const current = mappings[index];
    const neighbor = mappings[targetIndex];
    const courseId = selectedCourseId;
    const tempPosition = mappings.reduce((max, mapping) => Math.max(max, mapping.position), 0) + 1;
    setReordering(true);
    try {
      const steps = [
        { wordId: current.word_id, position: tempPosition },
        { wordId: neighbor.word_id, position: current.position },
        { wordId: current.word_id, position: neighbor.position },
      ];
      for (const step of steps) {
        const { data, error: updateError } = await supabase
          .from('course_words')
          .update({ position: step.position })
          .eq('course_id', courseId)
          .eq('word_id', step.wordId)
          .select('word_id');
        if (updateError) throw updateError;
        if (!data?.length) throw new Error('순서를 바꿀 매핑을 찾지 못했어요.');
      }
      toast.success('순서를 바꿨어요.');
    } catch (moveError) {
      toast.error(adminErrorMessage(moveError));
    } finally {
      setReordering(false);
      setMappingReloadKey(key => key + 1);
    }
  };

  const removeMapping = async () => {
    if (!removing || !selectedCourseId) return;
    setRemoveBusy(true);
    try {
      const { data, error: deleteError } = await supabase
        .from('course_words')
        .delete()
        .eq('course_id', selectedCourseId)
        .eq('word_id', removing.word_id)
        .select('word_id');
      if (deleteError) throw deleteError;
      if (!data?.length) throw new Error('제거할 매핑을 찾지 못했어요.');
      toast.success(`“${removing.word}” 단어를 코스에서 제거했어요.`);
      setRemoving(null);
      setMappingReloadKey(key => key + 1);
    } catch (deleteError) {
      toast.error(adminErrorMessage(deleteError));
    } finally {
      setRemoveBusy(false);
    }
  };

  if (coursesLoading) return <AdminLoading label="코스를 불러오는 중…" />;
  if (coursesError) return <AdminError message={coursesError} onRetry={() => setCoursesReloadKey(key => key + 1)} />;

  return (
    <section className="admin-panel" aria-label="코스-단어 매핑 관리">
      <div className="admin-panel-head">
        <div>
          <h2 className="admin-panel-title">코스-단어 매핑</h2>
          <p className="admin-panel-subtitle">코스에 들어갈 단어를 추가·제거하고 학습 순서(position)를 바꿀 수 있어요.</p>
        </div>
      </div>

      {courses.length === 0 ? (
        <AdminEmpty title="등록된 코스가 없어요" detail="코스 관리에서 코스를 먼저 등록해 주세요." />
      ) : (
        <>
          <div className="admin-mapping-top">
            <label className="admin-field admin-course-picker">
              <span className="admin-label">코스 선택</span>
              <select
                className="admin-select admin-course-select"
                value={selectedCourseId}
                onChange={event => {
                  setSelectedCourseId(event.target.value);
                  setMappings([]);
                  setError(null);
                  setRemoving(null);
                  setAddQuery('');
                  setSearchResults([]);
                }}
              >
                {courses.map(course => (
                  <option key={course.id} value={course.id}>
                    {course.sort_order}. [{course.level}] {course.title} · {course.id}
                  </option>
                ))}
              </select>
            </label>
            {selectedCourse && (
              <div className="admin-course-summary">
                <span className="admin-badge admin-badge-level">{selectedCourse.level}</span>
                <span>{selectedCourse.category}</span>
                <span>· 단어 {mappings.length}개</span>
              </div>
            )}
          </div>

          <div className="admin-mapping-grid">
            <div className="admin-subpanel">
              <div className="admin-subpanel-head">
                <h3 className="admin-subpanel-title">코스 구성</h3>
                <span className="admin-count">{mappings.length}개</span>
              </div>

              {loading ? (
                <AdminLoading label="코스 단어를 불러오는 중…" />
              ) : error ? (
                <AdminError message={error} onRetry={() => setMappingReloadKey(key => key + 1)} />
              ) : mappings.length === 0 ? (
                <AdminEmpty title="아직 이 코스에 단어가 없어요" detail="오른쪽에서 단어를 검색해 추가해 보세요." />
              ) : (
                <ol className="admin-mapping-list">
                  {mappings.map((mapping, index) => (
                    <li key={mapping.word_id} className="admin-mapping-item">
                      <span className="admin-mapping-position" aria-label={`순서 ${mapping.position}`}>
                        {mapping.position}
                      </span>
                      <div className="admin-mapping-copy">
                        <div className="admin-mapping-word-line">
                          <strong className="admin-mapping-word">{mapping.word}</strong>
                          <span className="admin-badge" data-difficulty={mapping.difficulty}>
                            {difficultyLabel(mapping.difficulty)}
                          </span>
                          <span className="admin-mapping-id">#{mapping.word_id}</span>
                        </div>
                        <p className="admin-mapping-meaning">{mapping.meaning}</p>
                      </div>
                      <div className="admin-mapping-actions">
                        <button
                          type="button"
                          className="admin-icon-button"
                          aria-label={`${mapping.word} 위로 이동`}
                          title="위로 이동"
                          disabled={index === 0 || reordering}
                          onClick={() => void moveMapping(index, -1)}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className="admin-icon-button"
                          aria-label={`${mapping.word} 아래로 이동`}
                          title="아래로 이동"
                          disabled={index === mappings.length - 1 || reordering}
                          onClick={() => void moveMapping(index, 1)}
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          className="admin-button admin-button-small admin-button-danger-ghost"
                          onClick={() => setRemoving(mapping)}
                        >
                          제거
                        </button>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </div>

            <aside className="admin-subpanel admin-add-panel" aria-label="코스에 단어 추가">
              <div className="admin-subpanel-head">
                <h3 className="admin-subpanel-title">단어 추가</h3>
              </div>
              <label className="admin-field">
                <span className="admin-label">단어명·뜻 검색</span>
                <input
                  type="search"
                  className="admin-input"
                  placeholder="예: 가산금리"
                  value={addQuery}
                  onChange={event => setAddQuery(event.target.value)}
                />
              </label>
              <p className="admin-help-text">검색 결과에서 추가하면 코스 맨 뒤에 붙어요.</p>

              {!debouncedAddQuery.trim() ? (
                <p className="admin-help-text">단어를 검색해 주세요.</p>
              ) : searchLoading ? (
                <AdminLoading label="단어를 검색하는 중…" />
              ) : searchError ? (
                <p className="admin-form-error" role="alert">{searchError}</p>
              ) : searchResults.length === 0 ? (
                <p className="admin-help-text">검색 결과가 없어요.</p>
              ) : (
                <ul className="admin-search-results">
                  {searchResults.map(word => {
                    const alreadyAdded = mappedWordIds.has(word.id);
                    return (
                      <li key={word.id} className="admin-search-result">
                        <div className="admin-search-result-copy">
                          <strong>{word.word}</strong>
                          <span>{word.meaning}</span>
                        </div>
                        <button
                          type="button"
                          className="admin-button admin-button-small admin-button-primary"
                          disabled={alreadyAdded || addingId !== null || loading || Boolean(error)}
                          onClick={() => void addWord(word)}
                        >
                          {alreadyAdded ? '추가됨' : addingId === word.id ? '추가 중…' : '추가'}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </aside>
          </div>
        </>
      )}

      <ConfirmDialog
        open={Boolean(removing)}
        title="코스에서 단어 제거"
        description={removing && selectedCourse ? `“${selectedCourse.title}” 코스에서 “${removing.word}” 단어를 제거할까요? 단어 자체는 삭제되지 않아요.` : ''}
        confirmLabel="코스에서 제거"
        busy={removeBusy}
        onConfirm={() => void removeMapping()}
        onClose={() => { if (!removeBusy) setRemoving(null); }}
      />
    </section>
  );
}
