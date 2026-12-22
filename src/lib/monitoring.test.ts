import { describe, expect, it, vi } from 'vitest';
import { safeError, screenName, vitalReporter } from './monitoring';

const sample = { name: 'CLS', id: 'first', value: 0, navigationType: 'navigate', rating: 'good' } as const;

describe('웹 성능 지표', () => {
  it('화면 밀림이 0이어도 보내고 측정 원본·문서 주소·식별자는 전송하지 않는다', () => {
    const record = vi.fn();
    const report = vitalReporter('/course', record);
    const input = { ...sample, entries: [{ name: 'private' }], navigationURL: '/course?token=private' };
    report(input);
    expect(record).toHaveBeenCalledWith('moneytermi.web_vital.cls', 0, {
      unit: 'none', attributes: { entry: '/course', navigation: 'navigate', rating: 'good' },
    });
  });

  it.each(['LCP', 'INP'] as const)('%s는 밀리초 단위를 유지한다', name => {
    const record = vi.fn();
    vitalReporter('/home', record)({ ...sample, name, value: 140 });
    expect(record).toHaveBeenCalledWith(`moneytermi.web_vital.${name.toLowerCase()}`, 140,
      expect.objectContaining({ unit: 'millisecond' }));
  });

  it('같은 문서의 반복 보고는 제외하고 뒤로 가기 캐시 복원의 새 표본은 받는다', () => {
    const record = vi.fn();
    const report = vitalReporter('/course', record);
    report(sample);
    report({ ...sample, value: 0.1 });
    report({ ...sample, navigationType: 'back-forward-cache', id: 'restored' });
    expect(record).toHaveBeenCalledTimes(2);
  });

  it('관리자와 지원 범위 밖의 지표, 잘못된 값은 보내지 않는다', () => {
    const record = vi.fn();
    vitalReporter('/admin/users', record)(sample);
    const report = vitalReporter('/course', record);
    for (const value of [-1, NaN, Infinity]) report({ ...sample, value });
    report({ ...sample, name: 'FCP' });
    expect(record).not.toHaveBeenCalled();
  });
});

describe('오류 정보 보호', () => {
  it('경로는 허용 목록으로 한정한다', () => {
    expect(screenName('/course/topics')).toBe('/course/topics');
    expect(screenName('/other/private')).toBe('other');
    expect(screenName('/admin/private')).toBe('admin');
    expect(screenName('/home?private')).toBe('other');
  });

  it('진입 화면과 오류 발생 화면을 분리하고 빌드 위치만 남긴다', () => {
    const cleaned = safeError({
      type: undefined, tags: { source: 'react_boundary', raw: 'private' },
      request: { url: '/?private' }, extra: { componentStack: 'private' }, user: { email: 'private' },
      message: 'private', contexts: { input: { raw: 'private' } }, breadcrumbs: [{ message: 'private' }],
      exception: { values: [{ type: 'TypeError', value: 'private', stacktrace: { frames: [{
        filename: 'https://private/assets/lesson-123.js?private', lineno: 12, colno: 8,
        function: 'private', vars: { email: 'private' },
      }] } }] },
    }, '/course', '/step-learning');
    expect(JSON.stringify(cleaned)).not.toContain('private');
    expect(cleaned.tags).toEqual({ entry: '/course', screen: '/step-learning', source: 'react_boundary' });
    expect(cleaned.exception?.values?.[0]).toMatchObject({ type: 'TypeError', stacktrace: {
      frames: [{ filename: '/assets/lesson-123.js', lineno: 12, colno: 8 }],
    } });
  });

  it('알 수 없는 오류명이나 외부 파일 경로를 그대로 쓰지 않는다', () => {
    const cleaned = safeError({ type: undefined, exception: { values: [{ type: 'private',
      stacktrace: { frames: [{ filename: '/private' }] },
    }] } }, '/private', '/admin/private');
    expect(JSON.stringify(cleaned)).not.toContain('private');
    expect(cleaned.tags).toEqual({ entry: 'other', screen: 'admin', source: 'runtime' });
  });
});
