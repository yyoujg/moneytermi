import { describe, it, expect, vi } from 'vitest';
vi.mock('./supabase', () => ({ supabase: {} }));
import { fetchAll, parseLearningContent } from './runtimeContent';
describe('runtime learning content', () => {
  it('reads every page beyond the REST limit', async () => {
    const input = Array.from({ length: 1538 }, (_, i) => i);
    const getPage = vi.fn(async (from: number, to: number) => ({ data: input.slice(from, to + 1), error: null }));
    expect(await fetchAll(getPage)).toEqual(input);
    expect(getPage).toHaveBeenCalledTimes(4);
  });
  it('does not accept partial content when a later request fails', async () => {
    const getPage = vi.fn(async (from: number) => from === 0 ? { data: Array(500).fill(1), error: null } : { data: null, error: { message: 'network' } });
    await expect(fetchAll(getPage)).rejects.toThrow('network');
  });
  it('reads edited welcome and title data and rejects malformed questions', () => {
    const welcome = { question: '새 문제', options: ['A','B'], answer: 'B', explain: '새 해설' };
    const content = parseLearningContent([{ kind: 'welcome', content_key: 'default', payload: welcome }, { kind: 'course_title', content_key: 'course-1', payload: { title: '수정된 제목' } }]);
    expect(content.welcomeQuiz).toEqual(welcome);
    expect(content.courseTitles['course-1']).toBe('수정된 제목');
    expect(() => parseLearningContent([{ kind: 'welcome', content_key: 'default', payload: { ...welcome, answer: 'C' } }])).toThrow();
  });
});
