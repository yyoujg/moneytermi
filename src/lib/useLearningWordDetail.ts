import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { toWord } from './courseContent';
import type { Word } from '../types';
import { Storage } from './storage';
const cacheKey = (id: number) => 'learning-word-detail-v1:' + id;

type Result = { id: number; word: Word | null; failed: boolean; attempt: number };
// Only the active word is requested. Never fetch a queue's full bodies.
export function useLearningWordDetail(id: number | undefined, fallback?: Word) {
  const [result, setResult] = useState<Result | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (id === undefined) return;
    let active = true;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    void (async () => {
      try {
        const { data, error } = await supabase.rpc('get_learning_word_detail', { p_word_id: id }, { get: true }).abortSignal(controller.signal);
        if (error) throw error;
        if (data === null) {
          if (active) setResult({ id, word: null, failed: false, attempt });
          return;
        }
        if (typeof data !== 'object' || Array.isArray(data) || data.id !== id || typeof data.word !== 'string' || typeof data.meaning !== 'string') throw new Error('invalid word');
        const word = toWord(data as unknown as Parameters<typeof toWord>[0]);
        if (active) setResult({ id, word, failed: false, attempt });
        void Storage.setItem(cacheKey(id), JSON.stringify(word)).catch(() => {});
      } catch {
        if (!active) return;
        let cached: Word | null = null;
        try {
          const raw = await Storage.getItem(cacheKey(id));
          const value = raw ? JSON.parse(raw) as Word : null;
          if (value?.id === id && typeof value.meaning === 'string' && value.meaning.trim() && !value.isSummary) cached = value;
        } catch { /* unavailable */ }
        if (active) setResult({ id, word: cached, failed: true, attempt });
      } finally { clearTimeout(timer); }
    })();
    return () => { active = false; clearTimeout(timer); controller.abort(); };
  }, [id, attempt]);
  const current = result && result.id === id && result.attempt === attempt ? result : null;
  return {
    word: current?.word ?? (current?.failed && fallback && fallback.id === id && !fallback.isSummary && !!fallback.meaning.trim() ? fallback : undefined),
    loading: id !== undefined && !current,
    failed: current?.failed ?? false,
    missing: !!current && !current.failed && !current.word,
    retry: () => setAttempt(n => n + 1),
  };
}
