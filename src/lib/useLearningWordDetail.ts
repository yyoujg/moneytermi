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
      }
    })();
    return () => { active = false; controller.abort(); };
  }, [id, attempt]);
  const current = result && result.id === id && result.attempt === attempt ? result : null;
  // 이미 본문을 가진 단어(진도 행 등)를 손에 쥐고 있으면 응답을 기다리지 않고 그대로 보여 준다.
  // 서버 응답이 오면 그 값이 우선하고, 응답이 실패했을 때도 같은 값으로 버틴다.
  const usableFallback = fallback && fallback.id === id && !fallback.isSummary && !!fallback.meaning.trim() ? fallback : undefined;
  return {
    word: current ? (current.word ?? (current.failed ? usableFallback : undefined)) : usableFallback,
    loading: id !== undefined && !current,
    failed: current?.failed ?? false,
    missing: !!current && !current.failed && !current.word,
    retry: () => setAttempt(n => n + 1),
  };
}
