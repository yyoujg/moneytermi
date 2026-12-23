import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AchievementShareButton } from './AchievementShareButton';
import { createAchievementImage, shareAchievementImage } from '../../lib/achievementImage';
import { shareTossLink } from '../../lib/share';
import { showModal } from '../ui/AlertModal';
import { logClick } from '../../lib/analytics';
import type { AchievementCard } from '../../lib/achievementImage';

vi.mock('../../lib/achievementImage', () => ({ createAchievementImage: vi.fn(), shareAchievementImage: vi.fn() }));
vi.mock('../../lib/share', () => ({ shareTossLink: vi.fn(() => Promise.resolve()), achievementShareMessage: () => '퀘스트 메시지' }));
vi.mock('../../lib/analytics', () => ({ logClick: vi.fn() }));
vi.mock('../ui/AlertModal', () => ({ showModal: vi.fn() }));
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { value: true, configurable: true });
let cleanup = () => {};
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(createAchievementImage).mockResolvedValue(prepared);
  vi.mocked(shareAchievementImage).mockResolvedValue('shared');
  vi.mocked(shareTossLink).mockResolvedValue(undefined);
});
afterEach(() => cleanup());
const card: AchievementCard = { kind: 'quest', title: '퀘스트 클리어!', value: '+17', unit: 'XP 획득', description: '단어 3개 배우기' };
const prepared = { dataUrl: 'data:image/png;base64,aGVsbG8=', file: new File(['png'], 'card.png', { type: 'image/png' }) };
const mount = (message?: string) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const render = (value: AchievementCard) => act(() => root.render(<AchievementShareButton card={value} linkMessage={message} />));
  render(card);
  cleanup = () => { act(() => root.unmount()); container.remove(); };
  return {
    button: container.querySelector<HTMLButtonElement>('button[aria-label="이미지로 공유"]')!,
    link: container.querySelector<HTMLButtonElement>('button[aria-label="친구에게 공유"]')!,
    render,
  };
};
const ready = () => act(async () => {});

describe('성과 바로 공유', () => {
  it('이미지를 미리 준비하고 클릭 안에서 미리보기 없이 바로 공유한다', async () => {
    const { button, link } = mount();
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(link).toBeEnabled();
    await ready();
    expect(createAchievementImage).toHaveBeenCalledWith(card);
    expect(button).toHaveAccessibleName('이미지로 공유');
    expect(link).toHaveAccessibleName('친구에게 공유');
    expect(button.textContent).toBe('');
    expect(link.textContent).toBe('');
    act(() => {
      button.click();
      expect(shareAchievementImage).toHaveBeenCalledWith(prepared, '퀘스트 메시지');
    });
    await ready();
    expect(document.querySelector('dialog')).toBeNull();
    expect(document.querySelector('[data-achievement-share-modal]')).toBeNull();
    expect(shareTossLink).not.toHaveBeenCalled();
    expect(logClick).toHaveBeenCalledWith('achievement_image_share', { kind: 'quest', method: 'image' });
  });

  it('공유 중 이미지나 친구 버튼을 연속 눌러도 공유창은 한 번만 연다', async () => {
    let finish!: (value: 'shared') => void;
    vi.mocked(shareAchievementImage).mockReturnValue(new Promise(resolve => { finish = resolve; }));
    const { button, link } = mount();
    await ready();
    act(() => { button.click(); button.click(); link.click(); });
    expect(shareAchievementImage).toHaveBeenCalledTimes(1);
    expect(shareTossLink).not.toHaveBeenCalled();
    expect(button).toBeDisabled();
    expect(link).toBeDisabled();
    await act(async () => finish('shared'));
    expect(button).toBeEnabled();
    expect(link).toBeEnabled();
  });

  it('이미지 공유 미지원 환경에서는 기존 링크 공유로 바로 이어진다', async () => {
    vi.mocked(shareAchievementImage).mockResolvedValue('unsupported');
    const { button } = mount();
    await ready();
    await act(async () => button.click());
    expect(shareTossLink).toHaveBeenCalledWith('quest', '퀘스트 메시지');
    expect(logClick).toHaveBeenCalledWith('achievement_image_share', { kind: 'quest', method: 'link' });
    expect(document.querySelector('dialog')).toBeNull();
  });

  it('공유 취소는 오류로 안내하거나 링크를 추가로 공유하지 않는다', async () => {
    vi.mocked(shareAchievementImage).mockResolvedValue('cancelled');
    const { button } = mount();
    await ready();
    await act(async () => button.click());
    expect(showModal).not.toHaveBeenCalled();
    expect(shareTossLink).not.toHaveBeenCalled();
    expect(logClick).not.toHaveBeenCalled();
    expect(button).toBeEnabled();
  });

  it('공유 오류를 알리고 같은 이미지로 다시 시도할 수 있다', async () => {
    vi.mocked(shareAchievementImage).mockRejectedValueOnce(new Error('share failed')).mockResolvedValueOnce('shared');
    const { button } = mount();
    await ready();
    await act(async () => button.click());
    expect(showModal).toHaveBeenCalledWith('공유하지 못했어. 다시 시도해 줘.', 'error');
    expect(button).toBeEnabled();
    await act(async () => button.click());
    expect(shareAchievementImage).toHaveBeenCalledTimes(2);
    expect(createAchievementImage).toHaveBeenCalledTimes(1);
  });

  it('이미지 준비 실패 시 다시 준비한 뒤 공유를 재시도할 수 있다', async () => {
    vi.mocked(createAchievementImage).mockRejectedValueOnce(new Error('image failed')).mockResolvedValueOnce(prepared);
    const { button } = mount();
    await ready();
    await act(async () => button.click());
    expect(showModal).toHaveBeenCalledWith('이미지를 준비하지 못했어. 잠시 후 다시 눌러줘.', 'error');
    expect(shareAchievementImage).not.toHaveBeenCalled();
    expect(createAchievementImage).toHaveBeenCalledTimes(2);
    await act(async () => button.click());
    expect(shareAchievementImage).toHaveBeenCalledWith(prepared, '퀘스트 메시지');
  });

  it('친구 공유는 이미지 준비를 기다리지 않으며 중복 호출을 막는다', async () => {
    vi.mocked(createAchievementImage).mockReturnValue(new Promise(() => {}));
    let finish!: () => void;
    vi.mocked(shareTossLink).mockReturnValueOnce(new Promise<void>(resolve => { finish = resolve; }));
    const { link } = mount();
    act(() => { link.click(); link.click(); });
    expect(shareTossLink).toHaveBeenCalledTimes(1);
    expect(shareTossLink).toHaveBeenCalledWith('quest', '퀘스트 메시지');
    await act(async () => finish());
    expect(link).toBeEnabled();
  });

  it('변경되기 전 이미지 준비가 늦게 끝나도 최신 성과만 공유한다', async () => {
    let first!: (value: typeof prepared) => void;
    let second!: (value: typeof prepared) => void;
    vi.mocked(createAchievementImage).mockReturnValueOnce(new Promise(resolve => { first = resolve; })).mockReturnValueOnce(new Promise(resolve => { second = resolve; }));
    const { button, render } = mount();
    const latest = { ...card, value: '+30' };
    render(latest);
    await act(async () => first(prepared));
    expect(button).toBeDisabled();
    const newImage = { ...prepared, file: new File(['new'], 'new.png', { type: 'image/png' }) };
    await act(async () => second(newImage));
    act(() => button.click());
    expect(shareAchievementImage).toHaveBeenCalledWith(newImage, '퀘스트 메시지');
    await ready();
  });

  it('퀴즈에서 지정한 메시지는 이미지와 친구 공유에 모두 사용한다', async () => {
    const { button, link } = mount('퀴즈 전용 메시지');
    await ready();
    await act(async () => button.click());
    await act(async () => link.click());
    expect(shareAchievementImage).toHaveBeenCalledWith(prepared, '퀴즈 전용 메시지');
    expect(shareTossLink).toHaveBeenCalledWith('quest', '퀴즈 전용 메시지');
  });
});
