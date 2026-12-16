import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { supabase } from '../../lib/supabase';
import {
  adminErrorMessage,
  buildCourseInsert,
  buildCourseUpdate,
  courseToForm,
  emptyCourseForm,
  type CourseFormState,
  type CourseRow,
  type CourseUpdate,
} from '../../lib/admin';
import { AdminEmpty, AdminError, AdminLoading, AdminModal, ConfirmDialog } from './AdminUI';

export default function CourseAdminPanel() {
  const [courses, setCourses] = useState<CourseRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [query, setQuery] = useState('');
  const [levelFilter, setLevelFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');

  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [editing, setEditing] = useState<CourseRow | null>(null);
  const [form, setForm] = useState<CourseFormState>(() => emptyCourseForm(1));
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleting, setDeleting] = useState<CourseRow | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const loadCourses = async () => {
      setLoading(true);
      setError(null);
      try {
        const { data, error: fetchError } = await supabase
          .from('courses')
          .select('*')
          .order('sort_order', { ascending: true })
          .order('id', { ascending: true });
        if (fetchError) throw fetchError;
        if (!cancelled) setCourses(data ?? []);
      } catch (loadError) {
        if (!cancelled) setError(adminErrorMessage(loadError));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void loadCourses();
    return () => { cancelled = true; };
  }, [reloadKey]);

  const levels = useMemo(() => [...new Set(courses.map(course => course.level))], [courses]);
  const categories = useMemo(() => [...new Set(courses.map(course => course.category))], [courses]);

  const filteredCourses = useMemo(() => {
    const term = query.trim().toLowerCase();
    return courses.filter(course => {
      if (levelFilter && course.level !== levelFilter) return false;
      if (categoryFilter && course.category !== categoryFilter) return false;
      if (!term) return true;
      return [course.id, course.title, course.category, course.description, course.level]
        .some(value => value.toLowerCase().includes(term));
    });
  }, [courses, query, levelFilter, categoryFilter]);

  const openCreate = () => {
    const nextSortOrder = courses.reduce((max, course) => Math.max(max, course.sort_order), 0) + 1;
    setEditing(null);
    setForm(emptyCourseForm(nextSortOrder));
    setFormError(null);
    setCourseModalOpen(true);
  };

  const openEdit = (course: CourseRow) => {
    setEditing(course);
    setForm(courseToForm(course));
    setFormError(null);
    setCourseModalOpen(true);
  };

  const closeCourseModal = () => {
    if (saving) return;
    setCourseModalOpen(false);
  };

  const saveCourse = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      if (editing) {
        const built = buildCourseUpdate(form);
        if (!built.ok) {
          setFormError(built.error);
          return;
        }
        const { data, error: updateError } = await supabase
          .from('courses')
          .update(built.value as CourseUpdate)
          .eq('id', editing.id)
          .select('id');
        if (updateError) throw updateError;
        if (!data?.length) throw new Error('수정할 코스를 찾지 못했거나 권한이 없어요.');
        toast.success('코스를 수정했어요.');
      } else {
        const built = buildCourseInsert(form);
        if (!built.ok) {
          setFormError(built.error);
          return;
        }
        const { data, error: insertError } = await supabase
          .from('courses')
          .insert(built.value)
          .select('id');
        if (insertError) throw insertError;
        if (!data?.length) throw new Error('코스가 저장되지 않았어요.');
        toast.success('새 코스를 등록했어요.');
      }
      setCourseModalOpen(false);
      setReloadKey(key => key + 1);
    } catch (saveError) {
      const message = adminErrorMessage(saveError);
      setFormError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const deleteCourse = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      const { data, error: deleteError } = await supabase
        .from('courses')
        .delete()
        .eq('id', deleting.id)
        .select('id');
      if (deleteError) throw deleteError;
      if (!data?.length) throw new Error('삭제할 코스를 찾지 못했어요.');
      toast.success('코스를 삭제했어요.');
      setDeleting(null);
      setReloadKey(key => key + 1);
    } catch (deleteError) {
      toast.error(adminErrorMessage(deleteError));
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <section className="admin-panel" aria-label="코스 관리">
      <div className="admin-panel-head">
        <div>
          <h2 className="admin-panel-title">코스 관리</h2>
          <p className="admin-panel-subtitle">코스를 카테고리·레벨·정렬순으로 확인하고 등록·수정·삭제할 수 있어요.</p>
        </div>
        <button type="button" className="admin-button admin-button-primary" onClick={openCreate}>
          + 새 코스 등록
        </button>
      </div>

      <div className="admin-toolbar">
        <label className="admin-search-field">
          <span className="sr-only">코스 검색</span>
          <input
            type="search"
            className="admin-input"
            placeholder="코스명·ID·카테고리 검색"
            value={query}
            onChange={event => setQuery(event.target.value)}
          />
        </label>
        <label className="admin-filter-field">
          <span className="sr-only">레벨 필터</span>
          <select className="admin-select" value={levelFilter} onChange={event => setLevelFilter(event.target.value)}>
            <option value="">전체 레벨</option>
            {levels.map(level => <option key={level} value={level}>{level}</option>)}
          </select>
        </label>
        <label className="admin-filter-field">
          <span className="sr-only">카테고리 필터</span>
          <select className="admin-select" value={categoryFilter} onChange={event => setCategoryFilter(event.target.value)}>
            <option value="">전체 카테고리</option>
            {categories.map(category => <option key={category} value={category}>{category}</option>)}
          </select>
        </label>
        <span className="admin-count">
          {filteredCourses.length.toLocaleString('ko-KR')} / {courses.length.toLocaleString('ko-KR')}개
        </span>
      </div>

      {loading ? (
        <AdminLoading label="코스를 불러오는 중…" />
      ) : error ? (
        <AdminError message={error} onRetry={() => setReloadKey(key => key + 1)} />
      ) : filteredCourses.length === 0 ? (
        <AdminEmpty
          title="조건에 맞는 코스가 없어요"
          detail={query || levelFilter || categoryFilter ? '검색어나 필터를 바꿔 보세요.' : '새 코스를 등록해 보세요.'}
        />
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col" className="admin-col-order">정렬</th>
                <th scope="col" className="admin-col-id">코스 ID</th>
                <th scope="col" className="admin-col-level">레벨</th>
                <th scope="col">코스</th>
                <th scope="col" className="admin-col-actions">작업</th>
              </tr>
            </thead>
            <tbody>
              {filteredCourses.map(course => (
                <tr key={course.id}>
                  <td data-label="정렬" className="admin-cell-num"><span className="admin-cell-value">{course.sort_order}</span></td>
                  <td data-label="코스 ID" className="admin-cell-id"><span className="admin-cell-value">{course.id}</span></td>
                  <td data-label="레벨">
                    <span className="admin-cell-value">
                      <span className="admin-badge admin-badge-level">{course.level}</span>
                    </span>
                  </td>
                  <td data-label="코스" className="admin-cell-course">
                    <div className="admin-cell-value">
                      <strong className="admin-course-title">{course.title}</strong>
                      <span className="admin-course-category">{course.category}</span>
                      <span className="admin-course-description">{course.description}</span>
                    </div>
                  </td>
                  <td data-label="작업" className="admin-cell-actions">
                    <div className="admin-cell-value admin-cell-actions-inner">
                      <button type="button" className="admin-button admin-button-small admin-button-secondary" onClick={() => openEdit(course)}>
                        수정
                      </button>
                      <button type="button" className="admin-button admin-button-small admin-button-danger-ghost" onClick={() => setDeleting(course)}>
                        삭제
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <AdminModal
        open={courseModalOpen}
        title={editing ? `코스 수정 · ${editing.id}` : '새 코스 등록'}
        description={editing ? '코스 정보를 바꾸면 저장 후 앱 콘텐츠 빌드에 반영돼요.' : '코스 정보를 입력해 주세요.'}
        size="md"
        dismissible={!saving}
        onClose={closeCourseModal}
      >
        <form className="admin-form" onSubmit={saveCourse}>
          <div className="admin-form-grid admin-form-grid-2">
            <label className="admin-field">
              <span className="admin-label">코스 ID {editing && <span className="admin-label-hint">변경 불가</span>}</span>
              <input
                className="admin-input"
                value={form.id}
                disabled={Boolean(editing)}
                onChange={event => setForm(prev => ({ ...prev, id: event.target.value }))}
                placeholder="예: l1_t01_2"
              />
            </label>
            <label className="admin-field">
              <span className="admin-label">정렬순</span>
              <input
                className="admin-input"
                inputMode="numeric"
                value={form.sort_order}
                onChange={event => setForm(prev => ({ ...prev, sort_order: event.target.value }))}
              />
            </label>
          </div>

          <div className="admin-form-grid admin-form-grid-2">
            <label className="admin-field">
              <span className="admin-label">레벨</span>
              <input
                className="admin-input"
                list="admin-course-levels"
                value={form.level}
                onChange={event => setForm(prev => ({ ...prev, level: event.target.value }))}
                placeholder="기초 · 중급 · 고급 · 심화 · TESAT"
              />
            </label>
            <label className="admin-field">
              <span className="admin-label">카테고리</span>
              <input
                className="admin-input"
                list="admin-course-categories"
                value={form.category}
                onChange={event => setForm(prev => ({ ...prev, category: event.target.value }))}
              />
            </label>
            <datalist id="admin-course-levels">
              {levels.map(level => <option key={level} value={level} />)}
            </datalist>
            <datalist id="admin-course-categories">
              {categories.map(category => <option key={category} value={category} />)}
            </datalist>
          </div>

          <label className="admin-field">
            <span className="admin-label">코스 제목</span>
            <input
              className="admin-input"
              value={form.title}
              onChange={event => setForm(prev => ({ ...prev, title: event.target.value }))}
              placeholder="예: 경제 기초 개념 1"
            />
          </label>

          <label className="admin-field">
            <span className="admin-label">코스 설명</span>
            <textarea
              className="admin-textarea"
              rows={4}
              value={form.description}
              onChange={event => setForm(prev => ({ ...prev, description: event.target.value }))}
              placeholder="예: 21개 용어"
            />
          </label>

          {formError && <p className="admin-form-error" role="alert">{formError}</p>}

          <div className="admin-modal-actions">
            <button type="button" className="admin-button admin-button-secondary" disabled={saving} onClick={closeCourseModal}>
              취소
            </button>
            <button type="submit" className="admin-button admin-button-primary" disabled={saving}>
              {saving ? '저장 중…' : editing ? '수정 저장' : '코스 등록'}
            </button>
          </div>
        </form>
      </AdminModal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="코스 삭제"
        description={deleting ? `“${deleting.title}” (${deleting.id}) 코스를 삭제할까요? 이 코스에 연결된 코스-단어 매핑도 함께 삭제돼요.` : ''}
        confirmLabel="코스 삭제"
        busy={deleteBusy}
        onConfirm={() => void deleteCourse()}
        onClose={() => { if (!deleteBusy) setDeleting(null); }}
      />
    </section>
  );
}
