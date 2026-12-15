import { describe, expect, it, vi } from 'vitest';
import { createApiInterceptor, classifyHttpStatus, getRequestTimeout } from './apiInterceptor';

describe('API interceptor', () => {
  it('preserves response body and HTTP error status for SDK parsing', async () => {
    const observer = vi.fn();
    const response = new Response('{"message":"denied"}', { status: 403 });
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response);
    const result = await createApiInterceptor({ fetchImpl, onHttpError: observer })('https://example.test/rest/v1/words');
    expect(result).toBe(response);
    expect(await result.json()).toEqual({ message: 'denied' });
    expect(observer).toHaveBeenCalledWith('forbidden', 403);
  });
  it('preserves headers and does not retry a mutation', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 503 }));
    const headers = { Authorization: 'Bearer example', 'x-guest-token': 'example' };
    await createApiInterceptor({ fetchImpl })('https://example.test/rest/v1/rpc/submit_quiz_answer', { method: 'POST', headers });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0][1]?.headers).toEqual(headers);
  });
  it('cancels even when a transport ignores the abort signal', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockImplementation(() => new Promise<Response>(() => {}));
    const controller = new AbortController();
    const request = createApiInterceptor({ fetchImpl })('https://example.test', { signal: controller.signal });
    controller.abort();
    await expect(request).rejects.toMatchObject({ kind: 'cancelled' });
  });
  it('times out without relying on transport rejection', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockImplementation(() => new Promise<Response>(() => {}));
    await expect(createApiInterceptor({ fetchImpl, timeout: () => 1 })('https://example.test')).rejects.toMatchObject({ kind: 'timeout' });
  });
  it('classifies network errors without leaking transport details', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('network'));
    await expect(createApiInterceptor({ fetchImpl })('https://example.test')).rejects.toMatchObject({ kind: 'network' });
  });
  it('selects timeout by method and endpoint', () => {
    expect(getRequestTimeout('https://example.test/rest/v1/rpc/get_learning_word_detail')).toBe(10000);
    expect(getRequestTimeout('https://example.test/rest/v1/words?select=id')).toBe(8000);
    expect(getRequestTimeout('https://example.test/rest/v1/words', { method: 'POST' })).toBe(15000);
    expect(classifyHttpStatus(429)).toBe('rate-limit');
    expect(classifyHttpStatus(200)).toBeUndefined();
  });
});
