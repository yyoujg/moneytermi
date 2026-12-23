import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { StageGlyph, StageIcon } from './StageGlyph';

Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { value: true, configurable: true });
let cleanup = () => {};
afterEach(() => cleanup());
const mount = (children: ReactNode) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => root.render(children));
  cleanup = () => { act(() => root.unmount()); container.remove(); };
  return container;
};

describe('리그 등급 표식', () => {
  it('승급은 입체 수달로 표시하고, 못 간 등급은 회색으로 보여준다', () => {
    const container = mount(<StageGlyph id={3} size={40} className="scale-125" />);
    const glyph = container.querySelector('.stage-glyph')!;
    expect(glyph.tagName.toLowerCase()).toBe('img');
    expect(glyph).toHaveAttribute('src', '/otter/poses/otter-league.svg');
    expect(glyph).toHaveAttribute('data-stage-id', '3');
    expect(glyph).toHaveAttribute('aria-hidden', 'true');
    expect(glyph).toHaveClass('scale-125');
    expect(glyph).toHaveStyle({ width: '40px', height: '40px' });
    expect(glyph).not.toHaveStyle({ filter: 'grayscale(1)' });
    expect(mount(<StageGlyph id={10} size={76} />).querySelector('img')).toHaveAttribute('src', '/otter/poses/otter-league.svg');
    expect(mount(<StageGlyph id={4} size={28} locked />).querySelector('img')).toHaveStyle({ filter: 'grayscale(1)' });
  });
});

describe('리그 등급 작은 아이콘', () => {
  it('등급마다 사물 아이콘 파일을 쓴다', () => {
    expect(mount(<StageIcon id={3} />).querySelector('img')).toHaveAttribute('src', '/league/icons/league-icon-03-saver.svg');
  });
});
