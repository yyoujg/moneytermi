import * as Sentry from '@sentry/react';
import { onCLS, onINP, onLCP, type Metric } from 'web-vitals';

const routes = new Set([
  '/', '/welcome', '/home', '/course', '/course/topics', '/league', '/league/rules',
  '/review', '/my', '/my/badges', '/word-card', '/quiz', '/lesson-check',
  '/lesson-intro', '/step-learning',
]);

export function screenName(path: string) {
  if (path === '/admin' || path.startsWith('/admin/')) return 'admin';
  return routes.has(path) ? path : 'other';
}

// 오류 메시지와 요청 본문 대신 오류 종류와 빌드 파일의 위치를 남긴다.
export function safeError(event: Sentry.ErrorEvent, entry: string, path: string): Sentry.ErrorEvent {
  const screen = screenName(path);
  const source = event.tags?.source === 'react_boundary' ? 'react_boundary' : 'runtime';
  return {
    type: event.type, event_id: event.event_id, timestamp: event.timestamp, level: event.level,
    environment: event.environment, release: event.release, platform: event.platform, sdk: event.sdk,
    tags: { entry: screenName(entry), screen, source },
    transaction: screen,
    exception: {
      values: event.exception?.values?.map(({ type, stacktrace, mechanism }) => ({
        type: type && /^(Error|TypeError|RangeError|ReferenceError|SyntaxError|URIError|ChunkLoadError|DOMException)$/.test(type) ? type : 'Error',
        value: source === 'react_boundary' ? 'React render failure' : 'Runtime failure',
        mechanism: mechanism && { type: 'generic', handled: mechanism.handled },
        stacktrace: stacktrace && {
          frames: stacktrace.frames?.map(({ filename, lineno, colno, in_app }) => ({
            filename: filename?.split(/[?#]/)[0].match(/\/assets\/[a-zA-Z0-9_.-]+\.js$/)?.[0] ?? '<external>',
            lineno, colno, in_app,
          })),
        },
      })) ?? [{ type: 'Error', value: 'Runtime failure' }],
    },
  };
}

type Vital = Pick<Metric, 'name' | 'id' | 'value' | 'navigationType' | 'rating'>;

export function vitalReporter(entry: string, record: typeof Sentry.metrics.distribution) {
  // 백그라운드에 여러 번 가더라도 같은 표본이 분포에 중복 반영되지 않게 한다.
  const lastId = new Map<string, string>();
  const route = screenName(entry);
  return ({ name, id, value, navigationType, rating }: Vital) => {
    if (route === 'admin' || !['CLS', 'LCP', 'INP'].includes(name)) return;
    if (!Number.isFinite(value) || value < 0 || lastId.get(name) === id) return;
    lastId.set(name, id);
    record(`moneytermi.web_vital.${name.toLowerCase()}`, value, {
      unit: name === 'CLS' ? 'none' : 'millisecond',
      attributes: { entry: route, navigation: navigationType, rating },
    });
  };
}

export function startMonitoring() {
  const dsn = import.meta.env.VITE_SENTRY_DSN;
  if (!import.meta.env.PROD || !dsn) return;
  const entry = window.location.pathname;
  const rum = import.meta.env.VITE_RUM_ENABLED === 'true' && screenName(entry) !== 'admin';
  const revision = import.meta.env.VITE_SENTRY_RELEASE;
  Sentry.init({
    dsn,
    environment: import.meta.env.MODE,
    release: /^[a-f0-9]{40}$/.test(revision ?? '') ? `moneytermi@${revision}` : undefined,
    tracesSampleRate: 1.0,
    sendDefaultPii: false,
    enableMetrics: rum,
    beforeSend: event => safeError(event, entry, window.location.pathname),
    beforeSendMetric: metric => {
      const attrs = metric.attributes ?? {};
      return { ...metric, attributes: {
        entry: attrs.entry, navigation: attrs.navigation, rating: attrs.rating,
        'sentry.environment': attrs['sentry.environment'], 'sentry.release': attrs['sentry.release'],
      } };
    },
  });
  if (!rum || typeof PerformanceObserver === 'undefined') return;
  const report = vitalReporter(entry, Sentry.metrics.distribution);
  onCLS(report);
  onLCP(report);
  onINP(report);
}
