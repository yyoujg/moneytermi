import { existsSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { ProfileAvatar } from './ProfileAvatar';
import { PROFILE_AVATARS } from '../../lib/profileAvatars';

Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { value: true, configurable: true });
let cleanup = () => {};
afterEach(() => cleanup());
const mount = (avatar: string | undefined, size = 64) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => root.render(<ProfileAvatar name="예시" size={size} avatar={avatar} />));
  cleanup = () => { act(() => root.unmount()); container.remove(); };
  return container;
};

describe('사용자 프로필 그림', () => {
  it('고른 수달은 그림으로, 40px 이하는 단순화본으로 보여준다', () => {
    expect(mount('otter:happy').querySelector('img')).toHaveAttribute('src', '/profile/profile-happy.svg');
    expect(mount('otter:happy', 32).querySelector('img')).toHaveAttribute('src', '/profile/profile-happy-small.svg');
  });

  it('고를 수 있는 모든 수달은 두 크기의 그림 파일이 있다', () => {
    for (const { id } of PROFILE_AVATARS) for (const size of ['', '-small']) {
      expect(existsSync(`public/profile/profile-${id}${size}.svg`), `${id}${size}`).toBe(true);
    }
  });

  it('예전 캐릭터와 뺀 그림은 남은 수달로, 배경색은 그대로 보여준다', () => {
    expect(mount('🍊').querySelector('img')).toHaveAttribute('src', '/profile/profile-happy.svg');
    expect(mount('otter:basic').querySelector('img')).toHaveAttribute('src', '/profile/profile-happy.svg');
    expect(mount('otter:sleepy:pink').querySelector('img')).toHaveAttribute('src', '/profile/profile-happy.svg');
    expect(mount('otter:sleepy:pink').querySelector('img')).toHaveAttribute('data-avatar-bg', 'pink');
    expect(mount('🐼').querySelector('img')).toHaveAttribute('src', '/profile/profile-happy.svg');
    expect(mount('🥰').querySelector('img')).toHaveAttribute('src', '/profile/profile-confident.svg');
    expect(mount('🦉').querySelector('img')).toHaveAttribute('src', '/profile/profile-surprised.svg');
  });

  it('고른 배경색을 그림 뒤에 칠하고, 없으면 기본(세이지)', () => {
    expect(mount('otter:happy:pink').querySelector('img')).toHaveAttribute('data-avatar-bg', 'pink');
    expect(mount('otter:happy').querySelector('img')).toHaveAttribute('data-avatar-bg', 'sage');
    expect(mount('🐼').querySelector('img')).toHaveAttribute('data-avatar-bg', 'sage');
  });

  it('값이 없거나 모르는 값이면 닉네임 첫 글자', () => {
    for (const value of [undefined, '', '🙂', 'otter:unknown']) {
      const container = mount(value);
      expect(container.querySelector('img')).toBeNull();
      expect(container.querySelector('[data-avatar-initial]')).toHaveTextContent('예');
    }
  });
});
