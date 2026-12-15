export type ApiFailureKind = 'timeout' | 'cancelled' | 'network' | 'unauthorized' | 'forbidden' | 'rate-limit' | 'server' | 'http';
export class ApiRequestError extends Error {
  readonly kind: ApiFailureKind;
  constructor(kind: ApiFailureKind, message: string) {
    super(message);
    this.name = 'ApiRequestError';
    this.kind = kind;
  }
}

export function classifyHttpStatus(status: number): ApiFailureKind | undefined {
  if (status >= 200 && status < 400) return undefined;
  if (status === 401) return 'unauthorized';
  if (status === 403) return 'forbidden';
  if (status === 429) return 'rate-limit';
  if (status === 408 || status === 504) return 'timeout';
  if (status >= 500) return 'server';
  return 'http';
}

export const API_TIMEOUT_MS = 15_000;

export function getRequestTimeout(input: RequestInfo | URL, init?: RequestInit): number {
  const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
  const url = new URL(input instanceof Request ? input.url : String(input), 'https://local.invalid');
  if (method === 'GET' && url.pathname.endsWith('/rpc/get_learning_word_detail')) return 10_000;
  if (method === 'GET' && url.pathname.endsWith('/words')) return 8_000;
  return API_TIMEOUT_MS;
}

type Options = { fetchImpl?: typeof fetch; timeout?: (input: RequestInfo | URL, init?: RequestInit) => number; onHttpError?: (kind: ApiFailureKind, status: number) => void };

// Do not consume response bodies, alter auth headers or automatically retry mutations.
// Supabase needs the original HTTP response for its own error parsing.
export function createApiInterceptor(options: Options = {}): typeof fetch {
  // 전역 fetch는 호출 시점에 읽는다. 모듈 로드 때 붙잡아 두면 테스트의 전역 대체나
  // 나중에 교체된 구현이 반영되지 않는다.
  const resolveFetch = () => options.fetchImpl ?? globalThis.fetch.bind(globalThis);
  return async (input, init) => {
    const upstream = init?.signal ?? (input instanceof Request ? input.signal : undefined);
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let onAbort: (() => void) | undefined;
    let failure: ApiRequestError | undefined;
    const cancel = (kind: 'timeout' | 'cancelled') => {
      failure = new ApiRequestError(kind, kind === 'timeout' ? 'API request timed out' : 'API request cancelled');
      controller.abort();
      return failure;
    };
    if (upstream?.aborted) throw cancel('cancelled');
    try {
      const interruption = new Promise<never>((_, reject) => {
        onAbort = () => reject(cancel('cancelled'));
        upstream?.addEventListener('abort', onAbort, { once: true });
        timer = setTimeout(() => reject(cancel('timeout')), (options.timeout ?? getRequestTimeout)(input, init));
      });
      const response = await Promise.race([
        interruption,
        Promise.resolve().then(() => resolveFetch()(input, { ...init, signal: controller.signal })),
      ]);
      const kind = classifyHttpStatus(response.status);
      if (kind) {
        try { options.onHttpError?.(kind, response.status); } catch { /* observer must not change response */ }
      }
      return response;
    } catch (error) {
      if (failure) throw failure;
      if (error instanceof ApiRequestError) throw error;
      throw new ApiRequestError('network', 'API network request failed');
    } finally {
      if (timer !== undefined) clearTimeout(timer);
      if (onAbort) upstream?.removeEventListener('abort', onAbort);
    }
  };
}

export const apiFetch = createApiInterceptor();
