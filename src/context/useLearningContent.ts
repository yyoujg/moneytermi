import { useCallback, useEffect, useState } from 'react';
import type { Course, Word } from '../types';
import { buildCourseContent } from '../lib/courseContent';

// 콘텐츠는 빌드 때 scripts/sync-content.mjs가 받아 둔 JSON을 쓴다(Supabase egress 절감).
// 용량이 커서 첫 번들에서 빼서 따로 받는다(첫 화면 JS 파싱 시간 절감)
export const useLearningContent = () => {
  const [courses, setCourses] = useState<Course[]>([]);
  const [allWords, setAllWords] = useState<Word[]>([]);
  const [contentStatus, setContentStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [contentRetryKey, setContentRetryKey] = useState(0);

  useEffect(() => {
    import('../content/content.json').then(({ default: content }) => {
      const built = buildCourseContent(content.words, content.courseWords, content.courses);
      setCourses(built.courses);
      setAllWords(built.allWords);
      setContentStatus('ready');
    }).catch(e => {
      console.error('[useLearningContent] 콘텐츠 로드 실패:', e);
      setContentStatus('error');
    });
  }, [contentRetryKey]);

  const retryContent = useCallback(() => {
    setContentStatus('loading');
    setContentRetryKey(key => key + 1);
  }, []);

  return { courses, allWords, contentStatus, contentRetryKey, retryContent };
};
