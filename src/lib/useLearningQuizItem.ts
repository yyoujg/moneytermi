import { useEffect, useMemo, useState } from 'react';
import type { Word } from '../types';
import { supabase } from './supabase';
import { buildCustomQuizItem, buildQuizItem, getDistractors, lessonChecks, pickQuizType, type CategoryOf } from './quiz';

// Word names are enough for most quiz types. Reverse questions fetch only the
// three selected distractor definitions, not the course or the global bodies.
export function useLearningQuizItem(word: Word | undefined, known: Word[], all: Word[], categoryOf?: CategoryOf, lesson = false) {
  const custom = useMemo(() => word && lesson ? lessonChecks([word])[0] : undefined, [word, lesson]);
  const type = useMemo(() => word ? (lesson ? 'word_to_meaning' : pickQuizType(word)) : null, [word, lesson]);
  const candidates = useMemo(() => word && type === 'word_to_meaning' && !custom ? getDistractors(word, known, all, categoryOf) : [], [word, type, custom, known, all, categoryOf]);
  const ids = candidates.filter(w => w.isSummary || !w.meaning.trim()).map(w => w.id).sort((a,b) => a-b).join(',');
  const requestKey = word && ids ? word.id + ':' + ids : '';
  const [loaded, setLoaded] = useState<{ key: string; meanings: Record<number,string> } | null>(null);
  useEffect(() => {
    if (!requestKey || !ids) return;
    let active = true;
    const controller = new AbortController();
    void (async () => {
      try {
        const { data, error } = await supabase.from('words').select('id,meaning').in('id', ids.split(',').map(Number)).abortSignal(controller.signal);
        if (error) throw error;
        if (active) setLoaded({ key: requestKey, meanings: Object.fromEntries((data ?? []).map(row => [row.id, row.meaning])) });
      } catch { if (active) setLoaded({ key: requestKey, meanings: {} }); }
    })();
    return () => { active = false; controller.abort(); };
  }, [requestKey, ids]);
  const loading = !!requestKey && loaded?.key !== requestKey;
  const item = useMemo(() => {
    if (!word || !type || loading) return null;
    if (custom) return buildCustomQuizItem(custom.quiz);
    if (type !== 'word_to_meaning') return buildQuizItem(type, word, known, all, categoryOf);
    const meanings = loaded?.key === requestKey ? loaded.meanings : {};
    const options = candidates.map(w => ({ ...w, meaning: meanings[w.id] ?? w.meaning })).filter(w => w.meaning.trim());
    if (options.length < 2) return buildQuizItem('meaning_to_word', word, known, all, categoryOf);
    const result = buildQuizItem(type, word, [], options, categoryOf);
    return result.options.length > 1 ? result : buildQuizItem('meaning_to_word', word, known, all, categoryOf);
  }, [word, type, loading, custom, known, all, categoryOf, candidates, loaded, requestKey]);
  return { item, loading };
}
