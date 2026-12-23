/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { SplashScreen } from './SplashScreen';

Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { value: true, configurable: true });

let cleanup = () => {};
afterEach(() => cleanup());

const mount = () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => root.render(<SplashScreen />));
  cleanup = () => { act(() => root.unmount()); container.remove(); };
  return container;
};

describe('SplashScreen', () => {
  it('배경은 단색이고 넓은 화면에서도 양옆 색이 갈리지 않는다', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');
    const background = css.match(/\.splash-screen\s*\{([^}]+)\}/)?.[1] ?? '';
    expect(background).toContain('background: var(--color-splash-bg)');
    expect(background).toContain('justify-content: center');
    expect(background).not.toMatch(/gradient|background-image/);
  });

  it('로딩 상태를 접근 가능한 상태 영역으로 보여주고 안내 문구는 두지 않는다', () => {
    const container = mount();
    const status = container.querySelector('[role="status"]');

    expect(status).toHaveAttribute('aria-label', '머니터미 불러오는 중');
    expect(container.textContent).toBe('');
    // 로고 하나만
    expect(container.querySelector('.splash-screen')!.children).toHaveLength(1);
    expect(container.querySelectorAll('img')).toHaveLength(1);
    expect(container.querySelector('img')).toHaveAttribute('src', '/splash/splash.svg');
    expect(container.querySelector('img')).toHaveAttribute('alt', '');
  });
});
